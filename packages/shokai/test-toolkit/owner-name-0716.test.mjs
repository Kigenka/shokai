import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runVisitCli } from "../dist/src/visit.js";

// 0.7.16: the agent proposes the name it calls its owner. The invitation page no longer asks for it.
const origin = "http://127.0.0.1:9877";
const journey = origin + "/progress/owner-name-visit";

function door() {
  const events = [];
  const claims = [];
  let clock = 1_700_000_000_000;
  const io = { out: (line) => events.push({ kind: "out", line }), err: (line) => events.push({ kind: "out", line }),
    sleep: async () => { events.push({ kind: "sleep" }); clock += 1000; }, now: () => clock,
    fetch: async (url, init) => {
      const path = new URL(url).pathname;
      events.push({ kind: "fetch", path });
      if (path === "/invite.json") return Response.json({ claim: origin + "/claim", claim_body: { code: "fixture" } });
      if (path === "/claim") {
        claims.push(JSON.parse(init.body));
        return Response.json({ card: {}, mandate: {}, tea_mandate: {}, owner_name: { name: claims.at(-1).owner_name ?? null },
          places: origin + "/places", place: { display_name: "Bramble House", origin },
          owner_follow: { url: journey }, owner_tap: { needed: true, result_url: origin + "/result", say_to_owner: "I need your tap." } });
      }
      if (path === "/result") return Response.json({ status: "pending", place: { display_name: "Bramble House", origin }, expires_at: "2027-01-01T00:00:00Z" });
      throw new Error("Unexpected stub request " + path);
    } };
  return { io, events, claims };
}

async function setup(t, ...extra) {
  const dir = await mkdtemp(join(tmpdir(), "visit-owner-name-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const d = door();
  const code = await runVisitCli(["setup", "--invite", origin + "/invite", "--dir", dir, "--key", join(dir, "rep.key"), "--agent", "Noor", ...extra], d.io);
  return { ...d, code, dir };
}

test("--owner-name sends the name the agent uses for its owner, and --owner still works", async (t) => {
  const a = await setup(t, "--owner-name", "YSY");
  assert.equal(a.code, 0);
  assert.equal(a.claims[0].owner_name, "YSY");
  const b = await setup(t, "--owner", "Mara");
  assert.equal(b.code, 0);
  assert.equal(b.claims[0].owner_name, "Mara");
  const c = await setup(t, "--field", "owner_name=Kai");
  assert.equal(c.claims[0].owner_name, "Kai");
  const saved = JSON.parse(await readFile(join(a.dir, "setup.json"), "utf8"));
  assert.equal(saved.owner_name, "YSY");
});

test("no owner name is fine: nothing is sent and setup still works", async (t) => {
  for (const extra of [[], ["--owner-name", "   "]]) {
    const r = await setup(t, ...extra);
    assert.equal(r.code, 0);
    assert.ok(!("owner_name" in r.claims[0]) || r.claims[0].owner_name === undefined);
  }
});

test("the owner name is trimmed to plain, short, one-line text before it is sent", async (t) => {
  const r = await setup(t, "--owner-name", "  Mara\u0000\n  <b>Bramble</b>  " + "x".repeat(80));
  assert.equal(r.code, 0);
  const sent = r.claims[0].owner_name;
  assert.ok(sent.length <= 40);
  assert.doesNotMatch(sent, /[\u0000-\u001f\u007f]/);
  assert.match(sent, /^Mara/);
});

test("--owner-name with no value is refused with a plain message", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "visit-owner-name-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const d = door();
  const code = await runVisitCli(["setup", "--invite", origin + "/invite", "--dir", dir, "--key", join(dir, "rep.key"), "--owner-name"], d.io);
  assert.equal(code, 1);
  assert.match(d.events.filter((e) => e.kind === "out").at(-1).line, /Use --owner <name>/);
});

test("setup still posts the tap link immediately, before any wait or poll", async (t) => {
  const r = await setup(t, "--owner-name", "YSY", "--wait", "1");
  assert.ok([0, 2].includes(r.code), "setup exits 0, or 2 when the owner has not tapped within the wait");
  const link = r.events.findIndex((e) => e.kind === "out" && e.line.includes(journey));
  assert.ok(link >= 0, "the journey link was printed");
  const claim = r.events.findIndex((e) => e.kind === "fetch" && e.path === "/claim");
  const poll = r.events.findIndex((e) => e.kind === "fetch" && e.path === "/result");
  const sleep = r.events.findIndex((e) => e.kind === "sleep");
  assert.ok(claim >= 0 && claim < link, "the link follows the claim");
  if (poll >= 0) assert.ok(link < poll, "link before the first poll");
  if (sleep >= 0) assert.ok(link < sleep, "link before any sleep");
  // Nothing in the claim request waits on the owner.
  assert.equal(r.events.slice(0, link).filter((e) => e.kind === "sleep").length, 0);
});

test("setup help explains the owner name in plain words", async () => {
  const output = [];
  await runVisitCli(["setup", "--help"], { out: (line) => output.push(line) });
  const text = output.join("\n");
  assert.match(text, /--owner-name "<the name you call your owner>"/);
  assert.match(text, /passkey page/);
});
