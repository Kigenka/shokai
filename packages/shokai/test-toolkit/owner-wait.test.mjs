// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { closeSync, openSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createDoor, developmentPasskey, signCard, signMandate } from "../dist/src/index.js";
import { runVisitCli } from "../dist/src/visit.js";

const origin = "http://127.0.0.1:9876";
const cli = fileURLToPath(new URL("../dist/src/cli.js", import.meta.url));
const banned = /tell me once|(?:once|when) you['’]ve signed|say done|says the tap is done|arm a self-check/i;
const place = { display_name: "Bramble House", origin };
const turnNext = "visit turns --json";
const { "owner-link-wait": vector } = JSON.parse(await readFile(
  new URL("../conformance-data/test-vectors.json", import.meta.url), "utf8"));

// The child runs the built CLI. IPC substitutes for HTTP so nothing opens a socket.
const transport = `let id = 0;
globalThis.fetch = (url, init) => new Promise((resolve) => {
  const request = ++id;
  const receive = ({ id, body, status }) => {
    if (id !== request) return;
    process.off("message", receive);
    process.channel.unref();
    resolve(new Response(body, { status }));
  };
  process.on("message", receive);
  process.channel.ref();
  process.send({ id: request, url: String(url), method: init?.method, body: init?.body });
});
process.channel.unref();`;

async function fixture(t, { journey } = {}) {
  const root = await mkdtemp(join(tmpdir(), "owner-wait-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "visit");
  await mkdir(join(dir, "take-home"), { recursive: true });
  const save = (name, value) => writeFile(join(dir, name), JSON.stringify(value));
  const expires_at = new Date(Date.now() + 3_600_000).toISOString();
  const owner = developmentPasskey();
  const purpose = "introduction";
  const actions = ["welcome"];
  const door = createDoor({ testProfile: true, baseUrl: origin + "/door", name: "bramble",
    displayName: place.display_name, approvedBy: { name: "Mara Bramble", role: "Owner" }, category: "community",
    purposes: [{ code: purpose, statement: "See the house." }],
    actions: actions.map((action) => ({ action, purposes: [purpose], level: "discover", data_asks: [] })) });
  const results = new Map([["/card", { status: "waiting_for_passkey" }]]);
  let credentials;
  let knocks = 0;
  async function mock(input, init) {
    const url = new URL(input);
    assert.equal(url.origin, origin);
    if (url.pathname === "/rooms/sign/session") {
      const { representative } = JSON.parse(init.body);
      const rep = { ...representative, pubRaw: Buffer.from(representative.public_key, "base64url") };
      const card = signCard(rep, owner, { displayName: "Mara Bramble", purposes: [purpose], actions });
      const mandate = signMandate(rep, owner, card, { purpose, actions });
      credentials = { card, mandate };
      return Response.json({ environment: "test", place, owner_url: origin + "/owner", result_url: "/card", expires_at });
    }
    if (url.pathname === "/rooms/place/places") return Response.json(door.listing());
    if (results.has(url.pathname)) {
      const result = results.get(url.pathname);
      return Response.json({ expires_at, place, test: true, ...result,
        ...(url.pathname === "/card" && result.status === "signed" ? credentials : {}) });
    }
    assert.ok(url.pathname.startsWith("/door"), url.pathname);
    if (init.method === "POST" && JSON.parse(init.body)?.payload?.type === "invitation_request") {
      assert.equal(JSON.parse(init.body).owner_follow_sent, true);
      knocks++;
    }
    const reply = await door.respond(init.method, url.pathname + url.search, async () => init.body ?? "");
    assert.ok(reply);
    const body = JSON.parse(reply.body);
    if (journey && body.messages?.some((item) => (item.payload ?? item).decision === "grant")) body.owner_progress = { url: journey };
    return Response.json(body, { status: reply.status });
  }
  let runNumber = 0;
  function processRun(args, cwd = root) {
    return new Promise((resolve, reject) => {
      const stdout = join(root, `stdout-${++runNumber}.log`);
      const stderr = join(root, `stderr-${runNumber}.log`);
      const outFd = openSync(stdout, "w");
      const errFd = openSync(stderr, "w");
      const child = fork(cli, ["visit", ...args], { cwd, stdio: ["ignore", outFd, errFd, "ipc"],
        execArgv: ["--import", "data:text/javascript," + encodeURIComponent(transport)] });
      closeSync(outFd);
      closeSync(errFd);
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error("Visit command did not finish within ten seconds."));
      }, 10000);
      child.on("error", reject);
      child.on("close", (code) => {
        clearTimeout(timer);
        resolve({ code, out: readFileSync(stdout, "utf8"), err: readFileSync(stderr, "utf8") });
      });
      child.on("message", async ({ id, url, method, body }) => {
        try {
          const response = await mock(url, { method, body });
          if (child.connected) child.send({ id, body: await response.text(), status: response.status });
        } catch (error) {
          child.kill();
          reject(error);
        }
      });
    });
  }
  const setup = (...args) => processRun(["setup", "--origin", origin, "--owner", "Mara", ...args]);
  const wait = (...args) => processRun(["wait", "--interval", "0.05", "--dir", dir, ...args]);
  return { dir, root, save, setup, wait, processRun, results, get knocks() { return knocks; } };
}

const jsonLines = (out) => out.split("\n").filter((line) => line.startsWith("{")).flatMap((line) => {
  try { return [JSON.parse(line)]; } catch { return []; }
});

test("a background CLI wakes on signing and knocks once across processes", async (t) => {
  const f = await fixture(t);
  const helper = await f.processRun(["setup", "--origin", origin, "--owner", "Mara", "--dir", f.dir], f.dir);
  assert.equal(helper.code, 0, helper.err);
  assert.match(helper.out, /KEEP WAITING.*visit wait/);
  assert.deepEqual(jsonLines(helper.out).at(-1).next_step, {
    command: `npx -y @kigenka/shokai@${JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8")).version} visit wait --dir '${f.dir}'`, run_in_background_if_your_turn_ends: true,
  });
  assert.match(jsonLines(helper.out).at(-1).say_to_owner_after_link, /I'll notice/);
  const background = f.wait("--timeout", "4");
  const [, passkeyStatus, signedStatus] = vector.statuses_through_signing;
  const passkey = setTimeout(() => f.results.set("/card", { status: passkeyStatus }), 550);
  const signed = setTimeout(() => f.results.set("/card", { status: signedStatus, recorded_at: new Date().toISOString() }), 1100);
  t.after(() => { clearTimeout(passkey); clearTimeout(signed); });
  const wake = await background;
  assert.equal(wake.code, 0, wake.err || wake.out);
  const lines = jsonLines(wake.out);
  assert.equal(lines[0].waiting_for, "card");
  assert.equal(lines[0].polling_every_seconds, 0.05);
  assert.ok(lines.some(({ status }) => status === "waiting_for_tap"));
  for (const [key, value] of Object.entries(vector.continue_on_signed)) assert.equal(lines.at(-1)[key], value);
  assert.equal(lines.at(-1).place_name, place.display_name);
  assert.ok(lines.at(-1).recorded_at_local);
  assert.equal(f.knocks, 1);
  const again = await f.wait("--for", "card");
  assert.equal(again.code, 0, again.err);
  assert.equal(f.knocks, 1);
  assert.equal(banned.test(helper.out + wake.out + again.out), vector.owner_chat_confirmation_required);
});

test("one visit observes saved decisions in order, with collection left to the visitor", async (t) => {
  const f = await fixture(t);
  const helper = await f.setup();
  assert.equal(helper.code, 0, helper.err);
  const start = helper.out.match(/^Visit folder: (.+)$/m)[1];
  f.results.set("/card", { status: "signed" });
  const command = (...args) => f.processRun(["wait", "--interval", "0.05", ...args]);
  const admitted = await command();
  assert.equal(admitted.code, 0, admitted.err || admitted.out);
  assert.equal(jsonLines(admitted.out).at(-1).event, "card_signed");
  const d = join(f.root, start);
  const save = (name, value) => writeFile(join(d, name), JSON.stringify(value));
  await mkdir(join(d, "take-home"), { recursive: true });
  const tea = { url: "/tea", opened_at: "2026-12-02T19:01:00Z", options: [{ id: "t1", label: "Sencha" }] };
  const gift = { url: "/gift", opened_at: "2026-12-02T19:02:00Z", options: [{ id: "g1", label: "Tea sampler" }] };
  await save("offer-results.json", { gift, tea, alias: tea });
  await save("take-home/selection.json", { result_url: "/keepsakes", opened_at: "2026-12-02T19:03:00Z", choose: true });
  for (const [path, id, event, next, label] of [
    ["/tea", "t1", "choice_made", turnNext, "Sencha"],
    ["/gift", "g1", "choice_made", turnNext, "Tea sampler"],
    ["/keepsakes", "k1", "keepsakes_chosen", "visit collect"],
    ["/files", null, "files_ready", "visit collect"],
  ]) {
    if (path === "/files") await save("take-home/selection.json", { result_url: path, item_ids: ["k1"] });
    f.results.set(path, { status: "pending" });
    const timer = setTimeout(() => f.results.set(path, { status: "signed", selection: id ? [id] : undefined }), 200);
    t.after(() => clearTimeout(timer));
    const done = await command();
    assert.equal(done.code, 0, done.err);
    const result = jsonLines(done.out).at(-1);
    assert.equal(result.event, event);
    assert.equal(result.next, next);
    if (label) assert.deepEqual(result.choice, [label]);
    assert.doesNotMatch(done.out, banned);
  }
  assert.equal(f.knocks, 1);
});

test("timeout re-arms, terminal states stop, and no-knock leaves the door alone", async (t) => {
  const f = await fixture(t);
  assert.equal((await f.setup("--dir", f.dir, "--key", join(f.dir, "rep.key"))).code, 0);
  const waiting = await f.wait("--timeout", "0.12");
  const { exit, ...rearm } = vector.timeout_while_open;
  assert.equal(waiting.code, exit, waiting.err);
  assert.deepEqual(jsonLines(waiting.out).at(-1), rearm);
  f.results.set("/card", { status: "signed" });
  const signed = await f.wait("--no-knock");
  assert.equal(signed.code, 0, signed.err);
  assert.equal(jsonLines(signed.out).at(-1).event, "card_signed");
  assert.equal(jsonLines(signed.out).at(-1).knocked, false);
  for (const [status, expiry, event] of [
    ["declined", undefined, "declined"],
    ["expired", undefined, "expired"],
    ["pending", "2000-01-01T00:00:00Z", "expired"],
  ]) {
    f.results.set("/card", { status, ...(expiry && { expires_at: expiry }) });
    const ended = await f.wait("--timeout", "0");
    assert.equal(ended.code, 3, ended.err);
    const result = jsonLines(ended.out).at(-1);
    assert.equal(result.event, event);
    assert.ok(result.say_to_owner);
    assert.ok(ended.err.split("\n").includes(result.say_to_owner));
    for (const line of ended.out.trim().split("\n")) assert.doesNotThrow(() => JSON.parse(line));
    assert.doesNotMatch(result.say_to_owner, /passkey|tap|recorded|link expired|server/i);
  }
  assert.equal(f.knocks, 0);
});

test("simultaneous waiters cannot send two knocks for the same signed card", async (t) => {
  const f = await fixture(t);
  assert.equal((await f.setup("--dir", f.dir)).code, 0);
  f.results.set("/card", { status: "signed" });
  const workers = await Promise.all([f.wait(), f.wait()]);
  assert.ok(workers.some(({ code }) => code === 0), JSON.stringify(workers));
  assert.equal(f.knocks, 1);
  assert.equal((await f.wait("--for", "card")).code, 0);
  assert.equal(f.knocks, 1);
});

test("check --wait seats the visitor after signing and does not knock on expiry", async (t) => {
  const journey = origin + "/journey/live";
  const f = await fixture(t, { journey });
  assert.equal((await f.setup("--dir", f.dir)).code, 0);
  f.results.set("/card", { status: "expired" });
  const check = () => f.processRun(["check", "--wait", "1", "--dir", f.dir]);
  assert.equal((await check()).code, 3);
  assert.equal(f.knocks, 0);
  f.results.set("/card", { status: "signed" });
  const admitted = await check();
  assert.equal(admitted.code, 0, admitted.err);
  assert.equal(f.knocks, 1);
  assert.ok(JSON.parse(await readFile(join(f.dir, "grant.json"))).visit_id);
  assert.deepEqual(jsonLines(admitted.out).filter((line) => line.say_to_owner_at_door).map((line) => line.say_to_owner_at_door),
    ["I'm going in. Watch me here: " + journey]);
  assert.doesNotMatch((await check()).out, /say_to_owner_at_door/);
});

test("visit wait honors a hold from the journey and resumes the original decision", async (t) => {
  const f = await fixture(t);
  await f.save("setup.json", { origin, place, environment: "test" });
  await f.save("grant.json", { origin, links: { visit: "/visit" }, token: "hold-seat" });
  const output = [], delays = [];
  let now = Date.now();
  const exit = await runVisitCli(["wait", "--dir", f.dir], {
    fetch: async (url) => {
      assert.equal(url, origin + "/visit");
      return delays.length ? Response.json({ owner_choice: { tea: { status: "signed", item: "Sencha" } } })
        : Response.json({ error: "wait_for_owner", retry_after_s: 0.75 }, { status: 409 });
    },
    out: (line) => output.push(line), err: (line) => assert.fail(line), now: () => now,
    sleep: async (ms) => { delays.push(ms); now += ms; },
  });
  assert.equal(exit, 0);
  assert.deepEqual(delays, [750]);
  const events = output.map((line) => JSON.parse(line));
  assert.equal(events.filter(({ agent_only }) => /holding for the owner/i.test(agent_only ?? "")).length, 1);
  assert.equal(events.at(-1).event, "choice_made");
  assert.match(events.at(-1).agent_only, /your owner has finished/i);
});

test("journey page choices and manifest readiness wake the visitor without resending the journey link", async (t) => {
  const f = await fixture(t);
  const token = "mock-visit-token";
  await f.save("setup.json", { origin, place, environment: "test" });
  await f.save("grant.json", { origin, token, links: { visit: "/visit" } });
  const page = {
    test: true,
    token,
    place,
    owner_choice: {
      gift: { status: "waiting_for_tap", opened_at: "2026-12-02T19:02:00Z" },
      tea: { status: "pending", opened_at: "2026-12-02T19:01:00Z" },
    },
    keepsake_state: { status: "open", opened_at: "2026-12-02T19:03:00Z" },
    deliverables_pending: true,
  };
  const run = async (decide, ...flags) => {
    const out = [];
    let sleeps = 0;
    assert.equal(await runVisitCli(["wait", "--dir", f.dir, ...flags], {
      out: (line) => out.push(line), err: assert.fail,
      fetch: async (url, init) => {
        assert.equal(url, origin + "/visit");
        assert.equal(init.headers.authorization, "Bearer " + token);
        return Response.json(page);
      },
      sleep: async () => { assert.equal(++sleeps, 1); decide(); },
    }), 0);
    assert.equal(sleeps, 1);
    assert.doesNotMatch(out.join("\n"), /mock-visit-token|https?:|tell me once|say done/);
    return JSON.parse(out.at(-1));
  };
  const tea = await run(() => { Object.assign(page.owner_choice.tea, { status: "ordered", item: "Sencha" }); });
  assert.deepEqual([tea.event, tea.choice, tea.next], ["choice_made", ["Sencha"], turnNext]);
  const gift = await run(() => { Object.assign(page.owner_choice.gift, { status: "chosen", item: "Tea sampler" }); });
  assert.deepEqual([gift.event, gift.choice, gift.next], ["choice_made", ["Tea sampler"], turnNext]);
  assert.equal((await run(() => { page.keepsake_state.status = "picked"; }, "--for", "keepsakes")).event, "keepsakes_chosen");
  const files = await run(() => {
    page.deliverables_pending = false;
    page.deliverables = [{ name: "postcard.jpg" }];
  });
  assert.deepEqual([files.event, files.next], ["files_ready", "visit homecoming"]);
});

test("a keepsake decline is reported once across waits", async (t) => {
  const f = await fixture(t);
  await f.save("grant.json", { origin, place_name: "Juniper Court", links: { visit: "/visit" } });
  const keepsakes = { status: "declined", recorded_at: "2026-12-08T23:51:34Z" };
  const run = async (overrides = {}) => {
    const out = [], err = [];
    let now = Date.parse("2026-12-08T23:52:00Z");
    const code = await runVisitCli(["wait", "--dir", f.dir, "--for", "keepsakes", "--timeout", "5"], {
      out: (line) => out.push(JSON.parse(line)), err: (line) => err.push(line), now: () => now,
      sleep: async (ms) => { now += ms; },
      fetch: async () => Response.json({ owner_choice: { keepsakes: { ...keepsakes, ...overrides } } }),
    });
    return { code, out, err };
  };
  const initial = await run();
  assert.equal(initial.code, 0);
  assert.equal(initial.out.at(-1).event, "declined");
  const retry = await run({ opened_at: "2026-12-08T23:51:00Z" });
  assert.equal(retry.code, 0);
  assert.deepEqual(retry.out, [{ status: "already_seen", waiting_for: "keepsakes", next: turnNext }]);
  assert.deepEqual(retry.err, []);

  const newDecision = await run({ opened_at: "2026-12-08T23:53:00Z", recorded_at: "2026-12-08T23:54:00Z" });
  assert.equal(newDecision.code, 0);
  assert.equal(newDecision.out.at(-1).event, "declined");
});

test("polling bounds, heartbeat, expiry and timeouts follow the local clock", async (t) => {
  const f = await fixture(t);
  await f.save("setup.json", { origin, place, result_url: "/card" });
  const { min, recommended, max } = vector.interval_seconds;
  for (const interval of [min, recommended, max]) {
    const out = [];
    let now = 0;
    const polls = [];
    const opts = interval === recommended ? [] : ["--interval", String(interval)];
    assert.equal(await runVisitCli(["wait", "--dir", f.dir, "--timeout", "61", ...opts], {
      out: (line) => out.push(JSON.parse(line)), err: assert.fail,
      now: () => now,
      fetch: async (url) => {
        assert.equal(url, origin + "/card");
        polls.push(now / 1000);
        return Response.json({ status: "pending", expires_at: "1970-01-01T00:30:00Z" });
      },
      sleep: async (ms) => { now += ms; },
    }), 2);
    assert.equal(out[0].polling_every_seconds, interval);
    assert.equal(out[0].timeout_seconds, 61);
    assert.ok(out.some(({ status }) => status === "still_polling"));
    assert.deepEqual(polls, Array.from({ length: Math.ceil(61 / interval) }, (_, i) => i * interval));
  }
  for (const interval of [0.049, max + 0.01]) {
    assert.equal(await runVisitCli(["wait", "--dir", f.dir, "--interval", String(interval)], {
      out: assert.fail, err: (line) => assert.match(line, /--interval/), fetch: assert.fail,
    }), 1);
  }
});

test("the waiting rule is present in the CLI and principal visitor guides", async () => {
  const root = new URL("../../../", import.meta.url);
  const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  for (const file of [
    "docs/platforms/shokai-representative/SKILL.md",
    "drafts/package-0.6/visitor-skills/VISITOR-CORE.md",
    "drafts/package-0.6/visitor-skills/grok-bot.md",
    "drafts/package-0.6/visitor-skills/muse.md",
  ]) {
    const guide = await readFile(new URL(file, root), "utf8");
    assert.match(guide, /visit wait/, file);
    assert.ok(guide.includes(version), `${file} should name toolkit ${version}`);
    assert.match(guide, /(?:keep .*running|start it again|re-arm)/i, file);
    assert.doesNotMatch(guide, banned, file);
  }
  const output = [];
  await runVisitCli(["wait", "--help"], { out: (line) => output.push(line), err: assert.fail });
  assert.match(output.join("\n"), /visit wait.*--for/);
  assert.doesNotMatch(output.join("\n"), banned);
});
