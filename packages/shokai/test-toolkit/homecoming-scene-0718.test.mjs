// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { formatHomecomingScript } from "../src/homecoming-script.js";

const banned = /\b(?:pretend|simulated|simulation|not real money|nothing is charged|this time)\b/i;
const root = new URL("../../../", import.meta.url);

test("0.7.18: the packaged visitor skill and its sources ask for a short scene, not a recap", () => {
  for (const file of [
    "packages/shokai/agent-install/visitor/SKILL.md",
    "docs/platforms/shokai-representative/SKILL.md",
    "drafts/package-0.6/visitor-skills/VISITOR-CORE.md",
  ]) {
    const text = readFileSync(new URL(file, root), "utf8");
    assert.match(text, /The greeting is one short line, not a recap\./, file);
    assert.match(text, /The story is a short scene for your owner: a moment you liked, what you learned, who signed your card\./, file);
    assert.match(text, /Do not list rooms or steps, say how the visit ran, or compare it with other visits\./, file);
    assert.match(text, /Keep receipt numbers and prices out of chat\./, file);
    assert.doesNotMatch(text, banned, file);
    // The order is unchanged: greeting, postcard, story, keepsakes, receipt last.
    const g = text.indexOf("Greet your owner in one line");
    assert.ok(g >= 0 && text.indexOf("postcard image as its own message", g) > g && text.indexOf("the receipt last", g) > g, file);
  }
});

test("0.7.18: the homecoming script keeps its order and asks for a short scene", () => {
  const lines = formatHomecomingScript({
    attachments: ["/tmp/visit/postcard.jpg", "/tmp/visit/sencha-receipt.jpg"],
    story: "The host poured tea.",
    delivery: "Attach the first file.",
  });
  const messages = lines.filter((line) => line.startsWith("MESSAGE"));
  assert.deepEqual(messages.map((line) => line.split(":")[0]), [1, 2, 3, 4].map((n) => `MESSAGE ${n} of 4`));
  const story = messages[2];
  assert.match(story, /story only\. Tell the visit in 3–5 sentences/);
  assert.match(story, /short scene .*not a recap/);
  assert.match(story, /Do not list rooms or steps, say how the visit ran, or compare it with other visits\./);
  assert.match(story, /No technical notes for the owner.*visit feedback/);
  assert.doesNotMatch(lines.join("\n"), banned);
});
