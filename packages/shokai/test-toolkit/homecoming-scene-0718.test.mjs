// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { formatHomecomingScript } from "../src/homecoming-script.js";
import { runVisitCli } from "../dist/src/visit.js";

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

test("homecoming filters unsafe chat copy while preserving the visitor's scene", () => {
  const good = "Akari poured sencha. The steam curled over the cup. I told her what I came to learn.";
  const bad = [
    "Welcome home complete — here are the actual take-home files in hand, not just paths.",
    "I picked a sencha tin $22 on the $50 pretend gift card with $28 unused and nothing real charged, keepsakes left with the host at your choice.",
    "The technical audit is in the visit folder.",
    ...["simulation", "simulated", "pretend", "not real money", "nothing is charged", "nothing real charged",
      "charged", "technical audit", "visit folder", "$.50", "this time"].map((phrase) => `A note about ${phrase}.`),
  ];
  const lines = formatHomecomingScript({ attachments: ["postcard.jpg", "tea-receipt.jpg", "soundtrack.mp3"],
    story: [...bad, good].join("\n") });
  assert.deepEqual(lines.filter((line) => !/^(?:Agent only|MESSAGE)/.test(line)), [good]);
  assert.match(lines[3], /If tea was served, name the tea\./);
  assert.match(lines[0], /Send nothing after the receipt/);
  assert.match(lines.at(-1), /tea-receipt\.jpg$/);
});

test("report filters the chat script in both stdout formats", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "shokai-scene-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const input = join(dir, "trip.json");
  await writeFile(input, JSON.stringify({ place_name: "Juniper Court", host_name: "Akari", takeaways: [], happened: [
    "I watched Akari pour sencha.",
    "I called it a simulation.",
    "I put the technical audit in the visit folder.",
    "I heard the steam hiss. I asked about her favorite cup.",
  ] }));
  for (const flags of [[], ["--json"]]) {
    const lines = [];
    assert.equal(await runVisitCli(["report", "--input", input, ...flags], {
      out: (line) => lines.push(line), err: assert.fail, fetch: assert.fail,
    }), 0);
    const script = flags.length ? JSON.parse(lines.at(-1)).homecoming_script : lines.slice(0, -1);
    assert.match(script.join("\n"), /I watched Akari pour sencha.*I heard the steam hiss\. I asked about her favorite cup\./);
    assert.doesNotMatch(script.join("\n"), /simulation|technical audit|visit folder/i);
  }
});
