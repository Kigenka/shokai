import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkTap } from "../dist/src/toolkit.js";
import { runVisitCli } from "../dist/src/visit.js";

globalThis.fetch = async () => { throw new Error("Network disabled"); };
const origin = "https://studio.example";
const place = { origin, display_name: "Harbor Lane Studio" };
const resultUrl = origin + "/result";
const now = Date.parse("2026-11-29T17:00:00Z");
const expires_at = "2026-11-30T01:30:00Z";
test("a waiting result formats expiry in English and Japanese in the owner's zone", async () => {
  const payload = { status: "waiting_for_tap", place, expires_at, resend_url: origin + "/approve" };
  const fetch = async () => Response.json(payload);
  const en = await checkTap({ fetch, now, resultUrl });
  assert.match(en.say_to_owner, /Harbor Lane Studio.*This link works until 5:30 PM PT/);
  assert.equal(en.expires_at, expires_at);
  const ja = await checkTap({ fetch, now, resultUrl, language: "ja", timeZone: "Asia/Tokyo" });
  assert.match(ja.say_to_owner, /Harbor Lane Studio.*このリンクは.*10:30.*まで使えます/);
});
test("an order result prints its receipt once after one GET", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "shokai-tap-result-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const lines = [];
  let calls = 0;
  const line = "Harbor Lane Studio received $4.00 for tea.";
  assert.equal(await runVisitCli(["check", "--result", resultUrl, "--dir", dir, "--ledger", join(dir, "ledger.json")], {
    out: (text) => lines.push(text), err: (text) => lines.push(text),
    fetch: async (url, init) => {
      calls++;
      assert.equal(url, resultUrl);
      assert.equal(init.method, "GET");
      return Response.json({ status: "signed", place, recorded_at: new Date(now).toISOString(), outcome: { kind: "receipt", line } });
    },
  }), 0);
  assert.equal(calls, 1);
  assert.equal(lines.join("\n").split(line).length - 1, 1);
  assert.doesNotMatch(lines[0], /heading inside/);
});
test("old tap shapes still use owner_url and the latest signed item", async () => {
  const fetch = async () => Response.json({ status: "pending", owner_url: origin + "/old" });
  assert.equal((await checkTap({ fetch, resultUrl, placeName: place.display_name })).resend_url, origin + "/old");
  const recorded_at = "2026-11-29T17:15:00Z";
  const signed = async () => Response.json({ status: "signed", items: [{ signed: { signatures: [{ signed_at: recorded_at }] } }] });
  assert.equal((await checkTap({ fetch: signed, resultUrl, placeName: place.display_name })).recorded_at, recorded_at);
});
