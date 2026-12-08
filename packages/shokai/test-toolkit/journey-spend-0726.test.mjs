// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
// 0726 (audit issue 7): the trip report and ledger record a journey-page order only when the owner actually ordered.
// Shapes copied from the Dec 7 staging packs (Kiran ordered the sencha tin; Student Zero and Rep6 declined tea).
// Checks only add.
import assert from "node:assert/strict";
import test from "node:test";
import { journeyOrderSpend } from "../dist/src/tour.js";

const ordered = {
  bring_home: { receipt: { tea_status: "ordered", item: "Sencha tin", price: { value: "22.00", currency: "USD", text: "$22 (22 US dollars)" }, receipt_id: "receipt-h3n3xWuz" } },
  owner_choice: { tea: { status: "ordered", item: "Sencha tin", receipt_id: "receipt-h3n3xWuz", chosen_on: "journey_page" }, keepsakes: { status: "declined", files: [] } },
  tea_order: { status: "ordered", item: "Sencha tin", item_id: "sencha" },
};
const declined = {
  bring_home: { receipt: { tea_status: "declined" } },
  owner_choice: { tea: { status: "declined", item: null, receipt_id: null }, keepsakes: { status: "declined", files: [] } },
  tea_order: { status: "declined" },
};

test("a journey-page order is recorded with its price", () => {
  assert.deepEqual(journeyOrderSpend(ordered, {}, ordered.tea_order), { amount_minor: 2200, currency: "USD", pretend: true });
});

test("a declined tea order records no spend, even if a menu price is present", () => {
  assert.equal(journeyOrderSpend(declined, {}, declined.tea_order), null);
  const withMenuPrice = { ...declined, bring_home: { receipt: { price: { value: "22.00", currency: "USD" } } } };
  assert.equal(journeyOrderSpend(withMenuPrice, {}, declined.tea_order), null);
});

test("an order without a readable price records no spend", () => {
  const noPrice = { owner_choice: { tea: { status: "ordered" } } };
  assert.equal(journeyOrderSpend(noPrice, {}, undefined), null);
});
