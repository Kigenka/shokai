import assert from "node:assert/strict";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openLedger } from "../dist/src/ledger.js";
import { ledgerCli } from "../dist/src/visit.js";

globalThis.fetch = async () => { throw new Error("Network disabled"); };
const place = "https://rooms.example";
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "shokai-ledger-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "nested", "ledger.json");
  return { dir, path, ledger: openLedger(path, { timeZone: "America/Los_Angeles" }) };
}

test("standing grants match the exact place, scope and size and can be revoked", (t) => {
  const { ledger, path } = fixture(t);
  const scope = "takeaway:postcard";
  const grant = ledger.grant({ place, scope, max_size: 20, granted_via: "owner_words" });
  assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.ok(ledger.hasStanding(place, scope, { size: 20 }));
  assert.ok(!ledger.hasStanding(place, scope, { size: 21 }));
  assert.ok(!ledger.hasStanding(place, scope));
  assert.ok(!ledger.hasStanding(place, "takeaway", { size: 20 }));
  assert.ok(!ledger.hasStanding(place + "/elsewhere", scope, { size: 20 }));
  ledger.revoke(grant.id);
  assert.ok(!ledger.hasStanding(place, scope, { size: 1 }));
  assert.equal(openLedger(path).summary().time_zone, "America/Los_Angeles");
});

test("caps use the ledger's calendar and a tap permits recording", (t) => {
  const { ledger } = fixture(t);
  const spend = { place, visit_id: "1", amount_minor: 290, currency: "USD", at: "2026-12-01T07:59:59Z", what: "Postcard" };
  assert.equal(ledger.checkSpend(spend).cap, "no_caps");
  assert.equal(ledger.recordSpend(spend).needs_tap, true);
  ledger.setCaps({ currency: "USD", per_visit_minor: 300, per_day_minor: 300, per_month_minor: 500 });
  assert.deepEqual(ledger.recordSpend(spend), { ok: true });
  assert.equal(ledger.checkSpend({ ...spend, amount_minor: 25 }).cap, "per_visit");
  const second = { ...spend, visit_id: "2", amount_minor: 25 };
  assert.deepEqual(ledger.checkSpend(second), {
    ok: false, needs_tap: true, cap: "per_day", spent_minor: 290, cap_minor: 300,
    say_to_owner: "This would put me over your $3.00 daily limit for Shōkai visits (I've spent $2.90 today). I need your tap to go ahead.",
  });
  const at = "2026-12-01T08:00:00Z";
  assert.deepEqual(ledger.checkSpend({ ...second, at }), { ok: true });
  assert.equal(ledger.checkSpend({ ...second, currency: "JPY" }).cap, "currency");
  assert.equal(ledger.summary({ at, visit_id: "1" }).visit_minor, 290);
  assert.equal(ledger.summary({ at }).today_minor, 0);
  assert.equal(ledger.summary({ at }).month_minor, 0);
  ledger.setCaps({ currency: "USD", per_visit_minor: 400, per_day_minor: 400, per_month_minor: 300 });
  ledger.recordSpend({ ...second, at, amount_minor: 295 });
  assert.equal(ledger.checkSpend({ ...second, at: "2026-12-02T08:00:00Z" }).cap, "per_month");
  assert.deepEqual(ledger.recordSpend(second, { approved_by_tap: true }), { ok: true });
});

test("payment keys and Luhn-valid strings are refused before writing", (t) => {
  const { ledger, path } = fixture(t);
  const grant = { place, scope: "visit", granted_via: "tap" };
  for (const extra of [
    { extra: { payment_method: "test" } },
    { note: "Reference 4111-1111-1111-1111" },
    { extra: [{ routingNumber: "test" }] },
  ]) assert.throws(() => ledger.grant({ ...grant, ...extra }), { code: "SHOKAI_NO_PAYMENT_METHOD" });
  assert.throws(() => statSync(path), { code: "ENOENT" });
});

test("pretend receipts have their own totals and leave real caps available", (t) => {
  const { ledger } = fixture(t);
  const at = "2026-11-29T17:00:00Z";
  const spend = { place, visit_id: "visit-1", currency: "USD", amount_minor: 100, at };
  ledger.setCaps({ currency: "USD", per_visit_minor: 100, per_day_minor: 100, per_month_minor: 100 });
  const receipt = { ...spend, amount_minor: 1200, item: "Tea sampler", receipt_id: "tea", pretend: true, test: true };
  ledger.recordReceipt(receipt);
  ledger.recordReceipt(receipt);
  ledger.recordReceipt({ ...receipt, receipt_id: "live-practice", visit_id: "visit-2", pretend: true, test: undefined });
  ledger.recordReceipt({ ...receipt, receipt_id: "test-only", pretend: false });
  assert.deepEqual(ledger.recordSpend(spend), { ok: true });
  const summary = ledger.summary({ at, visit_id: spend.visit_id, place });
  assert.deepEqual(summary.by_currency, { USD: { today_minor: 100, month_minor: 100, visit_minor: 100 } });
  assert.deepEqual(summary.pretend.by_currency, { USD: { today_minor: 2400, month_minor: 2400, visit_minor: 1200 } });
  assert.equal(summary.pretend.visit_minor, 1200);
  const later = "2026-11-29T18:00:00Z";
  ledger.recordSpend({ ...spend, visit_id: "visit-2", amount_minor: 25, at: later }, { approved_by_tap: true });
  ledger.recordReceipt({ ...receipt, receipt_id: "older-entry", visit_id: "visit-3" });
  const latest = ledger.summary({ at: later });
  assert.equal(latest.visit_id, "visit-2");
  assert.equal(latest.visit_minor, 25);
  assert.equal(latest.pretend.visit_minor, 1200);
  assert.equal(ledger.summary({ at: later, visit_id: "visit-1" }).visit_minor, 100);
  assert.equal(ledger.checkSpend({ ...spend, amount_minor: 1 }).spent_minor, 100);
});

test("ledger show separates a 4800 USD pretend receipt from real spend", (t) => {
  const { ledger, path } = fixture(t);
  const at = new Date();
  ledger.recordReceipt({ place, visit_id: "practice", item: "Tea", amount_minor: 4800, currency: "USD",
    pretend: true, receipt_id: "tea", at });
  const lines = [];
  assert.equal(ledgerCli("show", { ledger: path }, (line) => lines.push(line)), 0);
  assert.equal(lines[0], "Real spend today 0, month 0, this visit 0 (minor units).");
  assert.match(lines[1], /^Practice gift card spend .*USD minor units\), today 4800, month 4800, this visit 4800\.$/);
  const summary = JSON.parse(lines[2]);
  assert.equal(summary.visit_id, "practice");
  assert.equal(summary.real_only, true);
  assert.deepEqual([summary.today_minor, summary.month_minor, summary.visit_minor], [0, 0, 0]);
  assert.deepEqual(summary.spend, []);
  const totals = { today_minor: 4800, month_minor: 4800, visit_minor: 4800 };
  assert.deepEqual(summary.pretend.by_currency, { USD: totals });
  for (const [key, value] of Object.entries(totals)) assert.equal(summary.pretend[key], value);
  assert.deepEqual(summary.pretend.spend, [{ place, visit_id: "practice", amount_minor: 4800,
    currency: "USD", what: "Tea", at: at.toISOString() }]);
  const json = [];
  assert.equal(ledgerCli("show", { ledger: path, json: true }, (line) => json.push(line)), 0);
  assert.deepEqual(json.map(JSON.parse), [summary]);
});

test("grant generation retries an identifier that the ledger would refuse", async (t) => {
  const { default: crypto } = await import("node:crypto");
  const { syncBuiltinESMExports } = await import("node:module");
  const original = crypto.randomUUID;
  const safe = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
  let draws = 0;
  try {
    crypto.randomUUID = () => draws++ === 0 ? "aa000000-0000-4002-aaaa-aaaaaaaaaaaa" : safe;
    syncBuiltinESMExports();
    const { ledger } = fixture(t);
    const grant = ledger.grant({ place, scope: "visit", granted_via: "tap" });
    assert.equal(grant.id, safe);
    ledger.revoke(grant.id);
    assert.equal(ledger.hasStanding(place, "visit"), false);
  } finally {
    crypto.randomUUID = original;
    syncBuiltinESMExports();
  }
});
