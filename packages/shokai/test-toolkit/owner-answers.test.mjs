import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ownerAnswers } from "../dist/src/tour.js";

test("homecoming mentions a keepsake decline without recapping the order", async () => {
  const dir = mkdtempSync(join(tmpdir(), "shokai-answers-"));
  try {
    assert.deepEqual(await ownerAnswers(dir), []);
    const offer = { url: "https://place.example/result", door: "tea_counter", options: [{ id: "sencha", kind: "tea" }], owner_answer: "declined" };
    writeFileSync(join(dir, "offer-results.json"), JSON.stringify({ choose_order: offer }));
    assert.deepEqual(await ownerAnswers(dir), []);
    mkdirSync(join(dir, "take-home"));
    writeFileSync(join(dir, "take-home", "selection.json"), JSON.stringify({ resolved: true, owner_answer: "declined" }));
    assert.deepEqual(await ownerAnswers(dir), ["You chose to leave the keepsakes at the Lounge this time."]);
    assert.deepEqual(await ownerAnswers(dir, "ja"), ["今回は記念品をラウンジに置いておくことにしましたね。"]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
