import assert from "node:assert/strict";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openLedger } from "../dist/src/ledger.js";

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
