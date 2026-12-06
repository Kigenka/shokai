// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { handoffKey, planHandoff, validateHandoff } from "../dist/src/handoff.js";

const vectors = JSON.parse(await readFile(new URL("../conformance-data/handoff-vectors.json", import.meta.url)));

for (const vector of vectors.cases) {
  test(vector.id, () => {
    const verdict = validateHandoff(vector.handoff);
    assert.equal(verdict.ok, vector.valid);
    const plan = planHandoff(vector.handoff, { ...vectors.context, ...vector.context });
    assert.deepEqual(plan.run.map(({ op }) => op), vector.run);
    assert.deepEqual(plan.refused.map(({ reason }) => reason), vector.refused);
  });
}

test("handoff identity includes the turn and excludes action arguments", () => {
  const step = { op: "door_tool", door: "counter", tool: "see_menu" };
  assert.equal(handoffKey({ after_n: 1 }, step), handoffKey({ after_n: 1 }, { ...step, args: { page: 2 } }));
  assert.notEqual(handoffKey({ after_n: 1 }, step), handoffKey({ after_n: 2 }, step));
  const { handoff } = vectors.cases[0];
  const plan = planHandoff(handoff, { ...vectors.context, done: [handoffKey(handoff, step)] });
  assert.equal(plan.run.some(({ op }) => op === "door_tool"), false);
});

async function savedVisit(fetch, { claim, ...links } = {}) {
  const { mkdtemp, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { runVisitCli } = await import("../dist/src/visit.js");
  const dir = await mkdtemp(join(tmpdir(), "shokai-handoff-"));
  const origin = vectors.context.origin;
  const token = "visit-access-fixture";
  const save = async (name, data) => writeFile(join(dir, name), JSON.stringify(data), { mode: 0o600 });
  await save("setup.json", { flow: "invite", origin, key_path: join(dir, "rep.key") });
  await save("grant.json", { origin, token, visit_id: "fixture", place_name: "The Place",
    links: { turns: origin + "/turns", say: origin + "/say", leave: origin + "/leave", visit: origin + "/visit", ...links } });
  if (claim) await save("claim.json", claim);
  const stdout = [], stderr = [];
  let time = Date.now();
  const run = (...argv) => runVisitCli([...argv, "--dir", dir, "--json"], {
    fetch, now: () => time, sleep: async (ms) => { time += ms; },
    out: (line) => {
      assert.equal(line.includes(token), false);
      stdout.push(JSON.parse(line));
    },
    err: (line) => {
      assert.equal(line.includes(token), false);
      stderr.push(line);
    },
  });
  return { dir, origin, token, stdout, stderr, run, save };
}

test("say carries a structured wait through a 409 and reads turns without resending", async () => {
  const requests = [];
  const visit = await savedVisit(async (input, init) => {
    const url = new URL(input);
    requests.push([init.method, url.pathname, url.searchParams.get("after")]);
    if (url.pathname === "/say") return Response.json({ handoff: {
      v: 1, state: "waiting_on_host", line: "Message received. The host is coming; do not resend.",
      do: [{ op: "wait", for: "host", retry_after_s: 0 }], resend: false, retry_after_s: 0, after_n: 0,
    } }, { status: 409 });
    assert.equal(url.pathname, "/turns");
    if (url.searchParams.get("after") === "1") return Response.json({ turns: [] });
    return Response.json({ turns: [{ n: 1, role: "host", text: "Welcome." }], handoff: {
      v: 1, state: "your_turn", line: "Read the conversation.", do: [{ op: "read_turns", after: 1 }], after_n: 1,
    } });
  });
  assert.equal(await visit.run("say", "Hello."), 0, visit.stderr.join("\n"));
  assert.deepEqual(requests, [["POST", "/say", null], ["GET", "/turns", "0"], ["GET", "/turns", "1"]]);
  assert.deepEqual(visit.stderr, ["Message received. The host is coming; do not resend."]);
});

test("turns refuses an unknown handoff and falls back to one turn read", async () => {
  let calls = 0;
  const visit = await savedVisit(async (input) => {
    assert.equal(new URL(input).pathname, "/turns");
    calls++;
    return Response.json({ turns: [], handoff: {
      v: 1, state: "your_turn", line: "Open a tool.", do: [{ op: "future_step" }],
    } });
  });
  assert.equal(await visit.run("turns"), 0, visit.stderr.join("\n"));
  assert.equal(calls, 2);
  assert.ok(visit.stdout.some(({ event, reason }) => event === "handoff_refused" && reason === "unknown_op"));
});

test("turns checks and calls a declared door tool once across concurrent CLI sessions", async () => {
  const { stat } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const { createDoor, developmentPasskey, generateRepresentativeKey, signCard, signMandate } = await import("../dist/src/index.js");
  const { saveRepresentativeKey } = await import("../dist/src/visit.js");
  const { ShokaiGate } = await import("../dist/src/mcp.js");
  const { origin } = vectors.context;
  const purpose = "refreshments";
  const rep = generateRepresentativeKey();
  const owner = developmentPasskey();
  const card = signCard(rep, owner, { displayName: "Visitor", purposes: [purpose], actions: ["see_menu"] });
  const counterMandate = signMandate(rep, owner, card, { purpose, actions: ["see_menu"], limits: { max_operations: 3 } });
  const claim = { card, counterMandate,
    doors: { counter: { places: "/directory", mcp: "/mcp", actions: ["see_menu"], mandate: "counterMandate" } } };
  const door = createDoor({ testProfile: true, baseUrl: origin + "/counter", name: "counter", displayName: "Counter",
    approvedBy: { name: "Owner", role: "Owner" }, category: "community",
    purposes: [{ code: purpose, statement: "Read the menu." }],
    actions: [{ action: "see_menu", purposes: [purpose], level: "act_on_behalf", data_asks: [] }] });
  const gate = new ShokaiGate(door);
  const resultToken = "tool-access-fixture";
  let calls = 0;
  let tool = "see_menu";
  const visit = await savedVisit(async (input, init) => {
    const url = new URL(input);
    assert.equal(url.origin, origin);
    if (url.pathname === "/turns") return Response.json({ turns: [], handoff: {
      v: 1, state: "your_turn", line: "Knock and read the menu.", after_n: 3,
      do: [{ op: "door_tool", door: "counter", tool, args: { page: 2 } }],
    } });
    if (url.pathname === "/directory") return Response.json(door.listing());
    if (url.pathname === "/mcp") {
      const body = JSON.parse(init.body);
      const verdict = gate.check(body, Object.fromEntries(new Headers(init.headers)));
      assert.equal(verdict.allow, true);
      assert.deepEqual([verdict.tool, verdict.arguments], ["see_menu", { page: 2 }]);
      calls++;
      return Response.json({ jsonrpc: "2.0", id: 1,
        result: { structuredContent: { menu: ["Green tea"], token: resultToken, note: "Session " + resultToken } } });
    }
    const reply = await door.respond(init.method, url.pathname + url.search, async () => init.body ?? "");
    assert.ok(reply);
    return new Response(reply.body, { status: reply.status });
  }, { claim });
  await saveRepresentativeKey(rep, join(visit.dir, "rep.key"));
  assert.deepEqual(await Promise.all([visit.run("turns"), visit.run("turns")]), [0, 0], visit.stderr.join("\n"));
  assert.deepEqual(visit.stderr, []);
  assert.equal(calls, 1);
  const executed = visit.stdout.filter(({ event }) => event === "handoff_executed");
  assert.equal(executed.length, 1);
  assert.deepEqual([executed[0].door, executed[0].tool, executed[0].result_summary.result.menu], ["counter", "see_menu", ["Green tea"]]);
  assert.equal(JSON.stringify(visit.stdout).includes(resultToken), false);
  const done = join(visit.dir, "handoff-done.json");
  assert.equal((await stat(done)).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(await readFile(done, "utf8")), [handoffKey({ after_n: 3 }, { op: "door_tool", door: "counter", tool })]);
  tool = "unlisted_tool";
  assert.equal(await visit.run("turns"), 0, visit.stderr.join("\n"));
  assert.equal(calls, 1);
  assert.ok(visit.stdout.some(({ event, reason }) => event === "handoff_refused" && reason === "tool_not_in_actions"));
});

for (const command of ["wait", "leave"]) {
  test(command + " processes bring_home and lists verified files in manifest order", async () => {
    const { createHash } = await import("node:crypto");
    const { basename } = await import("node:path");
    const pairs = [["z-guide.txt", "guide"], ["a-summary.txt", "summary"]];
    const deliverables = pairs.map(([name, bytes]) => ({
      name, label: name, url: "/files/" + name, media_type: "text/plain", bytes: bytes.length,
      sha256: "sha-256:" + createHash("sha256").update(bytes).digest("base64url"), hand_to: "owner", required: true,
    }));
    let left = 0;
    let checks = 0;
    const ready = { v: 1, state: "homecoming_ready", line: "Your take-home is ready. Hand the deliverables to your owner in manifest order.",
      do: [{ op: "bring_home" }], after_n: 4 };
    const visit = await savedVisit(async (input, init) => {
      const path = new URL(input).pathname;
      if (path === "/visit") {
        if (checks++ === 0) return Response.json({ handoff: {
          v: 1, state: "preparing_farewell", line: "Choices recorded. The place is preparing your take-home; no owner action needed.",
          do: [{ op: "wait", for: "owner", retry_after_s: 0 }], after_n: 3,
        } });
        return Response.json({ handoff: ready });
      }
      if (path === "/turns") return Response.json({ turns: [] });
      if (path === "/leave") {
        assert.equal(init.method, "POST");
        left++;
        return Response.json({ deliverables, handoff: ready });
      }
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer " + visit.token);
      const file = pairs.find(([name]) => path === "/files/" + name);
      assert.ok(file);
      return new Response(file[1], { headers: { "content-type": "text/plain" } });
    });
    assert.equal(await visit.run(command), 0, JSON.stringify({ stderr: visit.stderr, events: visit.stdout.map(({ event, reason, status }) => ({ event, reason, status })) }).slice(0, 850));
    assert.equal(left, 1);
    if (command === "wait") {
      assert.equal(checks, 2);
      assert.ok(visit.stderr.includes("Choices recorded. The place is preparing your take-home; no owner action needed."));
    }
    const executed = visit.stdout.filter(({ event }) => event === "handoff_executed");
    assert.equal(executed.length, 1);
    assert.equal(executed[0].op, "bring_home");
    assert.deepEqual(executed[0].files.map((file) => basename(file)), pairs.map(([name]) => name));
    assert.deepEqual(await Promise.all(executed[0].files.map((path) => readFile(path, "utf8"))), pairs.map(([, bytes]) => bytes));
  });
}
