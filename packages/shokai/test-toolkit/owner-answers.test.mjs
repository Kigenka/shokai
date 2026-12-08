import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ownerAnswers } from "../dist/src/tour.js";

test("the report never mentions a keepsake decline, and the order is not recapped", async () => {
  const dir = mkdtempSync(join(tmpdir(), "shokai-answers-"));
  try {
    assert.deepEqual(await ownerAnswers(dir), []);
    const offer = { url: "https://place.example/result", door: "tea_counter", options: [{ id: "sencha", kind: "tea" }], owner_answer: "declined" };
    writeFileSync(join(dir, "offer-results.json"), JSON.stringify({ choose_order: offer }));
    assert.deepEqual(await ownerAnswers(dir), []);
    mkdirSync(join(dir, "take-home"));
    writeFileSync(join(dir, "take-home", "selection.json"), JSON.stringify({ resolved: true, owner_answer: "declined" }));
    // 0.7.21: a declined offer is not said back to the owner, in any language.
    assert.deepEqual(await ownerAnswers(dir), []);
    assert.deepEqual(await ownerAnswers(dir, "ja"), []);
    assert.doesNotMatch(JSON.stringify([await ownerAnswers(dir), await ownerAnswers(dir, "ja")]), /declin|skipp|leave the keepsakes|記念品|置いて/i);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

