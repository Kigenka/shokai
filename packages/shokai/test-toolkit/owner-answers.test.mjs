import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ownerAnswers } from "../dist/src/tour.js";

test("the trip report keeps the owner's no's: tea skipped, nothing taken home", async () => {
  const dir = mkdtempSync(join(tmpdir(), "shokai-answers-"));
  try {
    assert.deepEqual(await ownerAnswers(dir), []);
    const offer = { url: "https://place.example/result", door: "tea_counter", options: [{ id: "sencha", kind: "tea" }], owner_answer: "declined" };
    writeFileSync(join(dir, "offer-results.json"), JSON.stringify({ choose_order: offer }));
    mkdirSync(join(dir, "take-home"));
    writeFileSync(join(dir, "take-home", "selection.json"), JSON.stringify({ resolved: true, owner_answer: "declined" }));
    assert.deepEqual(await ownerAnswers(dir), ["My owner skipped the tea, so nothing was spent.", "My owner chose nothing to take home this time."]);
    writeFileSync(join(dir, "offer-results.json"), JSON.stringify({ choose_order: { ...offer, options: [{ id: "mug", kind: "goods" }] } }));
    assert.equal((await ownerAnswers(dir))[0], "My owner chose not to order, so nothing was spent.");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
