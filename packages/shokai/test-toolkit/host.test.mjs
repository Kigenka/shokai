import assert from "node:assert/strict";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { digestOf, generateRepresentativeKey, representativePublic, sign } from "../dist/src/index.js";
import { runHostCli } from "../dist/src/host-toolkit.js";

globalThis.fetch = async () => { throw new Error("Network disabled"); };
const origin = "https://rooms.example";
const place = "Birch Hall";
const key = "private-host-key-fixture";
const token = "private-host-session-fixture";
const code = "private-invitation-fixture";

test("host accepts an invited guest, polls, speaks, relays approval, and summarizes a signed keepsake", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "shokai-host-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, "host-settings.json"), JSON.stringify({ origins: [origin] }));
  await writeFile(join(dir, "host.key"), key, { mode: 0o644 });
  const signer = generateRepresentativeKey();
  const host_card = { payload: { representative_id: representativePublic(signer).id } };
  const payload = { place, kind: "postcard", size: "small", digest: digestOf({ art: "private keepsake body" }) };
  const takeaway = { ...payload, source: { place }, data_for_owner: true, body: { art: "private keepsake body" }, provenance: sign(payload, signer) };
  let calls = 0;
  let time = 0;
  let poll = 0;
  let tamper = false;
  let unsafeLink = false;
  const waits = [];
  const output = [];
  const io = {
    out: (line) => output.push(line), err: (line) => output.push(line),
    sleep: async (ms) => { waits.push(ms); time += ms; }, now: () => time,
    fetch: async (input, init) => {
      calls++;
      const url = new URL(input);
      assert.equal(url.origin, origin);
      const isBind = url.pathname === "/host/bind";
      assert.ok(init.headers.authorization === "Bearer " + (isBind ? key : token));
      const body = init.body && JSON.parse(init.body);
      switch (url.pathname) {
        case "/host/bind":
          assert.equal(init.method, "POST");
          assert.deepEqual(body, { visit_id: "pending-1" });
          return Response.json({ token, host_card, display_name: place, guest: { name: "Noor", invited: true, invitation_code: code },
            owner_question: "May I set another place for Noor?",
            links: { inbox: "/inbox", say: "/turn", offer: "/offer", postcard: "/postcard" } });
        case "/inbox":
          if (++poll === 1) throw new TypeError("fetch failed");
          if (poll === 2) return new Response(null, { status: 503 });
          if (poll === 3 || url.searchParams.get("after") === "1") return Response.json({ turns: [], cursor: poll === 3 ? 0 : 1 });
          return Response.json({ cursor: 1, turns: [{ n: 1, text: "Hello from Noor.", owner_question: "May I bring a friend?" }],
            owner_questions: [`Please review ${token} and ${key}.`] });
        case "/turn":
          assert.equal(init.method, "POST");
          assert.deepEqual(body, { text: "Welcome, Noor." });
          return Response.json({ ok: true, token });
        case "/offer":
          assert.equal(init.method, "POST");
          assert.deepEqual(body, unsafeLink ? {} : { offer: "Tea Counter" });
          return Response.json({ approval_url: origin + (unsafeLink ? "/approve/" + token : "/approve/guest") });
        case "/postcard":
          assert.equal(init.method, "GET");
          return Response.json({ takeaway: tamper ? { ...takeaway, body: "altered" } : takeaway, owner_confirmation_needed: true });
        default:
          assert.fail("Unexpected host request");
      }
    },
  };
  const run = async (...args) => {
    output.length = 0;
    const status = await runHostCli([...args, "--dir", dir], io);
    for (const secret of [key, token, code, "private keepsake body"]) assert.ok(!output.join("\n").includes(secret));
    return status;
  };
  assert.equal(await run("accept", "pending-1", "--origin", origin), 0);
  assert.deepEqual(output, ["May I set another place for Noor?", "I'm here to welcome Noor.", "I recognized them as a Shōkai visitor."]);
  for (const name of ["host.key", "host-session.json"]) assert.equal((await stat(join(dir, name))).mode & 0o777, 0o600);

  assert.equal(await run("wait", "--wait", "10"), 0);
  assert.deepEqual(waits, [1000, 2000, 2000]);
  assert.deepEqual(output, ["Please review [redacted] and [redacted].", "May I bring a friend?", "Hello from Noor."]);
  assert.equal(await run("inbox"), 0);
  assert.match(output[0], /haven't heard anything new/);

  const before = calls;
  assert.equal(await run("say", " "), 1);
  assert.equal(await run("say", key), 1);
  assert.equal(calls, before);
  assert.equal(await run("turn", "Welcome, Noor."), 0);
  assert.equal(await run("offer", "Tea Counter"), 0);
  assert.deepEqual(output, ["I will not approve this. I'll send the guest's owner the link.", origin + "/approve/guest"]);
  unsafeLink = true;
  assert.equal(await run("offer"), 1);
  assert.equal(await run("stamp"), 0);
  assert.deepEqual(output, ["I need you to confirm this keepsake.", "postcard (about 31 bytes)"]);
  tamper = true;
  assert.equal(await run("postcard"), 1);
  assert.match(output[0], /couldn't verify/);

  assert.equal(await run("report"), 0);
  assert.match(output[0], /^I welcomed Noor at Birch Hall\./);
  assert.equal(await run("report", "--language", "ja"), 0);
  assert.match(output[0], /^Birch HallでNoorをお迎えしました。/);
});

test("host ledger stays local and applies place spending caps", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "shokai-host-ledger-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const output = [];
  const run = async (...args) => {
    output.length = 0;
    return runHostCli(["ledger", ...args, "--dir", dir], { out: (line) => output.push(line), err: (line) => output.push(line) });
  };
  assert.equal(await run("caps", "--currency", "USD", "--per-visit", "1", "--per-day", "2", "--per-month", "3"), 0);
  assert.equal((await stat(join(dir, "host-ledger.json"))).mode & 0o777, 0o600);
  const scope = ["--place", place, "--scope", "welcome"];
  assert.equal(await run("grant", ...scope, "--via", "owner_words"), 0);
  assert.equal(await run("has", ...scope), 0);
  const spend = ["--visit-id", "visit-one", "--place", place, "--currency", "USD", "--amount", "0.75"];
  assert.equal(await run("record", ...spend), 0);
  assert.equal(await run("check", ...spend), 2);
  assert.match(output[0], /^This would put me over/);
  assert.equal(await run("record", ...spend, "--tapped"), 2);
  assert.equal(await run("show", "--json"), 0);
  assert.equal(JSON.parse(output[0]).today_minor, 75);
});
