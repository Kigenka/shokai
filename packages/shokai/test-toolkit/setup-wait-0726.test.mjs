// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
// setup --wait (Dec 7, 2026): 1800-second default, knock once signed, and a homecoming-style note when the wait ends.
// Checks only add.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runVisitCli } from "../dist/src/visit.js";

globalThis.fetch = () => { throw new Error("Network disabled"); };
const origin = "http://127.0.0.1:9876";
const place = { display_name: "Bramble House", origin };

async function run(t, { wait, signedAfter = Infinity, expiresAt, clockStep = 60_000 } = {}) {
  const dir = await mkdtemp(join(tmpdir(), "setup-wait-0726-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const output = [];
  const paths = [];
  let clock = Date.parse("2026-12-07T20:00:00Z");
  let checks = 0;
  const io = {
    out: (line) => output.push(line), err: (line) => output.push(line),
    sleep: async (ms) => { clock += Math.max(ms, clockStep); }, now: () => clock,
    fetch: async (url) => {
      const p = new URL(url).pathname;
      paths.push(p);
      switch (p) {
        case "/invite.json": return Response.json({ claim: origin + "/claim", claim_body: { code: "K9Up3W7a" }, door: origin + "/door" });
        case "/claim": return Response.json({ card: {}, mandate: {}, places: origin + "/places", place,
          owner_follow: { url: origin + "/progress/my-visit" },
          owner_tap: { needed: true, result_url: origin + "/result", say_to_owner: "Please tap.", owner_url: origin + "/tap",
            ...(expiresAt && { expires_at: expiresAt }) } });
        case "/result":
          checks += 1;
          return Response.json({ status: checks >= signedAfter ? "signed" : "waiting_for_passkey", place,
            recorded_at: "2026-12-07T20:00:00Z", ...(expiresAt && { expires_at: expiresAt }) });
        default: return Response.json({ why: "stub" }, { status: 404 });
      }
    },
  };
  const args = ["setup", "--invite", origin + "/invite", "--owner", "YSY", "--agent", "Noor", "--wait",
    ...(wait === undefined ? [] : [String(wait)]), "--dir", dir, "--key", join(dir, "rep.key")];
  if (wait === undefined) args.splice(args.indexOf("--wait") + 1, 0, "");
  const clean = args.filter((a) => a !== "");
  const code = await runVisitCli(clean, io);
  return { code, text: output.join("\n"), paths };
}

const s_text_lines = (a) => a;
const s_last = (a, v) => a.lastIndexOf(v);
const polling = (text) => JSON.parse(text.split("\n").find((l) => l.startsWith('{"polling_every_seconds"')));

test("setup --wait with no number waits up to 1800 seconds", async (t) => {
  const { text } = await run(t, { signedAfter: 2 });
  assert.equal(polling(text).timeout_seconds, 1800);
});

test("setup --wait <seconds> keeps the number the agent gave", async (t) => {
  const { text } = await run(t, { wait: 20, signedAfter: 2 });
  assert.equal(polling(text).timeout_seconds, 20);
});

test("setup --wait knocks once the owner has signed", async (t) => {
  const { paths } = await run(t, { signedAfter: 2 });
  // The stub has no place listing, so the knock stops there; it must still have been attempted after the signature.
  const signedAt = s_last(s_text_lines(paths), "/result");
  assert.ok(paths.slice(signedAt + 1).includes("/places"), "knock attempted after signed: " + paths.join(","));
});

test("when the wait ends with no tap, the agent gets a warm line for the owner and the visit stays open", async (t) => {
  const { code, text } = await run(t, { wait: 120 });
  assert.equal(code, 2);
  assert.match(text, /I waited 2 minutes for your passkey tap and didn't see it, so I've come home\. Send me the invitation again whenever you're ready\./);
  assert.match(text, /the visit is not closed/);
  assert.match(text, /"wait_ended": "wait_time_reached"/);
  const note = text.slice(text.indexOf("Agent only. Suggested line"));
  assert.ok(note.length > 20);
  assert.doesNotMatch(note, /simulat|pretend|not real money|nothing is charged|this time|\bdone\b/i);
});

test("an owner link that ends before the wait caps the wait and says so", async (t) => {
  const { code, text } = await run(t, { expiresAt: "2026-12-07T20:10:00Z" });
  assert.equal(polling(text).timeout_seconds, 600);
  assert.equal(code, 2);
  assert.match(text, /"wait_ended": "owner_link_expired"/);
  assert.match(text, /journey link has reached its end/);
});

test("a late tap after the wait ended is still caught when the waiting step is started again", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "setup-wait-late-0726-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  let clock = Date.parse("2026-12-07T20:00:00Z");
  let signed = false;
  const paths = [];
  const output = [];
  const io = {
    out: (line) => output.push(line), err: (line) => output.push(line),
    sleep: async (ms) => { clock += Math.max(ms, 60_000); }, now: () => clock,
    fetch: async (url) => {
      const p = new URL(url).pathname;
      paths.push(p);
      switch (p) {
        case "/invite.json": return Response.json({ claim: origin + "/claim", claim_body: { code: "K9Up3W7a" }, door: origin + "/door" });
        case "/claim": return Response.json({ card: {}, mandate: {}, places: origin + "/places", place,
          owner_follow: { url: origin + "/progress/my-visit" },
          owner_tap: { needed: true, result_url: origin + "/result", say_to_owner: "Please tap.", owner_url: origin + "/tap" } });
        case "/result": return Response.json({ status: signed ? "signed" : "waiting_for_passkey", place, recorded_at: "2026-12-07T20:00:00Z" });
        default: return Response.json({ why: "stub" }, { status: 404 });
      }
    },
  };
  const first = await runVisitCli(["setup", "--invite", origin + "/invite", "--owner", "YSY", "--agent", "Noor", "--wait", "120",
    "--dir", dir, "--key", join(dir, "rep.key")], io);
  assert.equal(first, 2);
  assert.match(output.join("\n"), /the visit is not closed/);
  const { readdir } = await import("node:fs/promises");
  assert.ok(!(await readdir(dir)).includes("grant.json"));
  // The owner's tap lands after the wait ended. Starting setup --wait again sees it and knocks.
  signed = true;
  paths.length = 0;
  await runVisitCli(["setup", "--invite", origin + "/invite", "--owner", "YSY", "--agent", "Noor", "--wait", "60",
    "--dir", dir, "--key", join(dir, "rep.key")], io);
  const signedAt = paths.lastIndexOf("/result");
  assert.ok(signedAt !== -1, "checked the tap result: " + paths.join(","));
  assert.ok(paths.slice(signedAt + 1).includes("/places"), "knock attempted after the late signature: " + paths.join(","));
});
