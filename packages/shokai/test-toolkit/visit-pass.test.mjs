// SPDX-License-Identifier: Apache-2.0
// By YSY
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { digestOf, generateRepresentativeKey, visitPassGrant } from "../dist/src/index.js";
import { buildItems, checkItems } from "../../../reference/signing-page/items.mjs";
import { checkItems as checkServerlessItems } from "../../../deploy/sign-serverless/site/api/_lib/items.mjs";

const counterparty = generateRepresentativeKey().id;
const now = Date.parse("2026-12-03T16:00:00Z");
const options = {
  grantId: "errand", salt: randomBytes(16).toString("base64url"), now,
  counterparty, placeCategory: "store", purpose: "visitation", actions: ["menu.view"],
};

test("a visit pass is a ten-minute, one-place grant with no spend by default", () => {
  const { grant, valid_from, expires_at } = visitPassGrant(options);
  assert.equal(Date.parse(valid_from), now);
  assert.equal(Date.parse(expires_at) - Date.parse(valid_from), 600_000);
  assert.deepEqual(grant.counterparties, [counterparty]);
  assert.deepEqual(grant.place_categories, [options.placeCategory]);
  assert.deepEqual(grant.purposes, [options.purpose]);
  assert.deepEqual(grant.actions, options.actions);
  assert.notEqual(grant.actions, options.actions);
  assert.equal(Object.hasOwn(grant, "spend"), false);
  assert.throws(() => visitPassGrant({ ...options, spend: true }), /purpose/);
  assert.throws(() => visitPassGrant({ ...options, counterparty: "*" }), /verified principal/);
  assert.throws(() => visitPassGrant({ ...options, salt: "short" }), /salt/);
  assert.throws(() => visitPassGrant({ ...options, actions: [] }), /actions/);
});

test("an opted-in $10 spend grant uses equal seat and period caps and fits existing signing items", () => {
  const { grant, ...window } = visitPassGrant({ ...options, purpose: "purchase", actions: ["order.place"], spend: true });
  const usd10 = { currency: "USD", value: "10.00" };
  assert.deepEqual(grant.spend, { per_seat: usd10, per_period: usd10, period: "P1D" });
  const explicit = visitPassGrant({ ...options, purpose: "purchase", spend: { value: "15", currency: "EUR" } });
  assert.deepEqual(explicit.grant.spend.per_period, { value: "15", currency: "EUR" });
  assert.deepEqual(explicit.grant.spend.per_seat, explicit.grant.spend.per_period);
  const payload = { allowance_id: "visit-pass", owner_id: "$OWNER_DID", representative_id: generateRepresentativeKey().id,
    card_id: "visitor-card", grant_digests: [digestOf(grant)], ...window,
    revocation_status: "https://sign.example/allowance-status", shown_to_owner: { text: "A short visit with up to $10.", locale: "en-US" } };
  const session = { owner_display_name: "Owner", items: [
    { name: "visit-pass", title: "Visit pass", summary: ["Ten minutes, one place"], payload, grants: [grant] },
  ] };
  assert.deepEqual(checkItems(session), []);
  assert.deepEqual(checkServerlessItems(session), []);
  const [item] = buildItems(session, "did:jwk:check", "sign.example", now);
  assert.equal(item.own_tap, true);
  assert.equal(item.payload.expires_at, window.expires_at);
});
