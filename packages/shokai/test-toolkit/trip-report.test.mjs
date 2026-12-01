import assert from "node:assert/strict";
import test from "node:test";
import { tripReport } from "../dist/src/toolkit.js";

globalThis.fetch = async () => { throw new Error("Network disabled"); };
const input = { place_name: "Birch Hall", host_name: "Noor", happened: ["I met the host."], takeaways: [
  { kind: "postcard", origin: "Birch Hall", kept: true, report: "from Birch Hall, signed, checked", body: "private" },
  { kind: "letter", report: "unsigned, not kept" },
], spend: { amount_minor: 25, currency: "USD" } };

test("the story stays plain in English and Japanese while the record keeps the details", () => {
  const inputWithDetails = { ...input, happened: [...input.happened,
    "I installed the toolkit.", "I saved the receipt receipt-fixture for $4.00.",
    "I brought home a 5 MB file.", "Your tap went through.", "Nothing was charged."] };
  const en = tripReport(inputWithDetails);
  assert.equal(en.text, "Noor, the host, welcomed me. I met the host.");
  const ja = tripReport({ ...inputWithDetails, language: "ja", happened: ["私はホストに会いました。", "パスキーで確認しました。"] });
  assert.equal(ja.text, "Noorが迎えてくれました。 私はホストに会いました。");
  assert.deepEqual(ja.protocol, en.protocol);
  assert.equal(en.protocol.kind, "shokai.trip-report");
  assert.equal(en.protocol.takeaways[1].kept, false);
  assert.deepEqual(en.protocol.spend, input.spend);
  assert.ok(!JSON.stringify(en.protocol).includes("private"));
});

test("unsigned materials stay in the record with their refusal reason", () => {
  const { protocol, text } = tripReport({ place_name: "Birch Hall", host_name: "Noor", takeaways: [
    { kind: "proof_of_visit", report: "A stamped pass (from Birch Hall, not signed)", kept: false }] });
  assert.equal(protocol.takeaways[0].kept, false);
  assert.match(protocol.takeaways[0].report, /not signed/);
  assert.doesNotMatch(text, /proof of visit|not signed/);
});

test("receipts and both kinds of spending stay in the record", () => {
  const pretend_spend = [{ amount_minor: 1200, currency: "USD" }];
  const spend = { amount_minor: 250, currency: "USD" };
  const result = tripReport({ place_name: "Birch Hall", host_name: "Noor", spend, pretend_spend,
    takeaways: [{ kind: "receipt", report: "Tea sampler from the pretend guest gift card", kept: true }] });
  assert.equal(result.protocol.takeaways[0].kept, true);
  assert.deepEqual(result.protocol.spend, spend);
  assert.deepEqual(result.protocol.pretend_spend, pretend_spend);
  assert.doesNotMatch(result.text, /Tea sampler|gift card|receipt|charged|\$\d/);
});
