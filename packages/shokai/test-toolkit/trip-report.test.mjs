import assert from "node:assert/strict";
import test from "node:test";
import { tripReport } from "../dist/src/toolkit.js";

globalThis.fetch = async () => { throw new Error("Network disabled"); };
const input = { place_name: "Birch Hall", host_name: "Noor", happened: ["I met the host."], takeaways: [
  { kind: "postcard", origin: "Birch Hall", kept: true, report: "from Birch Hall, signed, checked", body: "private" },
  { kind: "letter", report: "unsigned, not kept" },
], spend: { amount_minor: 25, currency: "USD" } };

test("reports the visit, checked takeaways and cost in English and Japanese", () => {
  const en = tripReport(input);
  assert.match(en.text, /^I visited Birch Hall. Noor, the host, welcomed me./);
  assert.match(en.text, /- I met the host\./);
  assert.match(en.text, /- I did not keep a letter \(unsigned, not kept\)/);
  assert.match(en.text, /What came home:\n- a postcard \(from Birch Hall, signed, checked\)/);
  assert.match(en.text, /It cost \$0\.25\./);
  assert.doesNotMatch(en.text, /Nothing is waiting for you/);
  const ja = tripReport({ ...input, language: "ja", happened: ["私はホストに会いました。"] });
  assert.match(ja.text, /私はBirch Hallを訪問しました。ホストのNoor/);
  assert.match(ja.text, /from Birch Hall, signed, checked/);
  assert.match(ja.text, /費用は.*0\.25/);
  assert.deepEqual(ja.protocol, en.protocol);
  assert.equal(en.protocol.kind, "shokai.trip-report");
  assert.equal(en.protocol.takeaways[1].kept, false);
  assert.ok(!JSON.stringify(en.protocol).includes("private"));
  assert.match(tripReport({ ...input, spend: null }).text, /It cost nothing\./);
  assert.match(tripReport({ ...input, takeaways: [] }).text, /What came home:\n- Nothing this time\./);
});

test("unsigned materials stay under Offered, not brought home", () => {
  const text = tripReport({ place_name: "Birch Hall", host_name: "Noor", takeaways: [
    { kind: "proof_of_visit", report: "A stamped pass (from Birch Hall, not signed)", kept: false }] }).text;
  assert.match(text, /Offered, not brought home:\n- I did not keep a proof of visit \(A stamped pass \(from Birch Hall, not signed\)/);
});

test("kept receipts stay kept and pretend spend is reported as gift card use", () => {
  const result = tripReport({ place_name: "The Lounge", host_name: "Mara",
    takeaways: [{ kind: "receipt", report: "Tea sampler", kept: true }],
    spend: { amount_minor: 1200, currency: "USD", pretend: true } });
  assert.equal(result.protocol.takeaways[0].kept, true);
  assert.match(result.text, /I used \$12 of the pretend gift card \(nothing was charged\)/);
  assert.doesNotMatch(result.text, /Offered, not brought home|It cost/);
});

test("a trip with real spend also shows its separate pretend gift card tally", () => {
  const pretend_spend = [{ amount_minor: 1200, currency: "USD" }];
  const spend = { amount_minor: 250, currency: "USD" };
  const result = tripReport({ place_name: "The Lounge", host_name: "Mara", spend, pretend_spend,
    takeaways: [{ kind: "receipt", report: "Tea sampler from the pretend guest gift card", kept: true }] });
  assert.deepEqual(result.protocol.spend, spend);
  assert.deepEqual(result.protocol.pretend_spend, pretend_spend);
  assert.match(result.text, /It cost \$2\.50/);
  assert.match(result.text, /I used \$12 of the pretend gift card/);
});
