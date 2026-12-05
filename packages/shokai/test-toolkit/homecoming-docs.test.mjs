// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const generatedDirs = new Set(["node_modules", "dist", ".next"]);

function markdownFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory() && !generatedDirs.has(entry.name)) return markdownFiles(path);
    return entry.isFile() && entry.name.endsWith(".md") ? [path] : [];
  });
}

test("shipped visit guidance keeps the old greeting out and puts the postcard before the story", () => {
  const docs = ["README.md", "QUICKSTART.md", "packages/shokai/README.md", "packages/shokai/CHANGELOG.md"]
    .map((path) => join(root, path));
  const dirs = ["docs", "deploy", "conformance", "drafts/package-0.5/visitor-skills",
    "drafts/package-0.6/visitor-skills", "drafts/package-0.6/installer-skills",
    "packages/shokai/agent-install", "packages/shokai/spec"];
  const oldGreeting = /I['’]m back(?:\s+from\b|\s+again\b)/i;
  const tellStory = /\b(?:tell(?:s|ing)?|hear(?:s)?|write(?:s)?)\b[^.!?]{0,45}\bstory\b/i;
  const attachPostcard = /\b(?:attach(?:es|ing)?|send(?:s|ing)?|hand(?:s|ing)?|show(?:s|ing)?|receive(?:s)?)\b[^.!?]{0,90}\b(?:postcard|verified (?:files|attachments))\b/i;
  const explicitStoryFirst = /\b(?:postcard\b[^.!?]{0,55}\bafter\b[^.!?]{0,45}\bstory|before\b[^.!?]{0,70}\bpostcard\b[^.!?]{0,45}\btell\b[^.!?]{0,45}\bstory)\b/i;
  const failures = [];
  for (const file of [...docs, ...dirs.flatMap((dir) => markdownFiles(join(root, dir)))]) {
    const body = readFileSync(file, "utf8");
    const path = relative(root, file);
    if (oldGreeting.test(body)) failures.push(`${path} uses the old homecoming greeting`);
    for (const section of body.split(/\n(?=#{1,6} )/)) {
      const story = section.search(tellStory);
      const postcard = section.search(attachPostcard);
      if ((story !== -1 && postcard > story) || explicitStoryFirst.test(section)) {
        failures.push(`${path} puts the story before the postcard`);
      }
    }
  }
  assert.deepEqual(failures, []);
});

test("the repeated homecoming instructions match the toolkit guide", () => {
  const guides = ["docs/build-a-visitor.md", "docs/platforms/grok-bot.md",
    "docs/platforms/shokai-representative/SKILL.md", "docs/the-shokai-lounge.md", "packages/shokai/README.md"];
  function instructions(path) {
    return readFileSync(join(root, path), "utf8").match(/Use the verified paths from `visit leave`[^\n]+/)?.[0];
  }
  const canonical = instructions("docs/visit-toolkit.md");
  assert.ok(canonical);
  assert.match(canonical, /postcard image as a separate attachment.*(?:appears|landed).*tell a 3–5 sentence story.*After the story.*purchase confirmation/i);
  for (const guide of guides) assert.equal(instructions(guide), canonical, guide);
});

test("visitor feeds and the packaged skill put the reference links under For builders", () => {
  const root = new URL("../../../", import.meta.url);
  const ref = /\/(?:spec|raw)\/|\/docs\/(?:visit-toolkit|spec-detail|skills\/visitor)/i;
  const noReading = "Nothing to read during the visit. Follow the door's replies; deeper material comes home as a keepsake if your owner chooses it.";
  for (const file of ["llms.txt", "START-HERE-FOR-AGENTS.md", "docs/platforms/shokai-representative/SKILL.md", "packages/shokai/agent-install/visitor/SKILL.md"]) {
    const [visiting, builders] = readFileSync(new URL(file, root), "utf8").split("## For builders");
    assert.ok(visiting.includes(noReading), file);
    assert.doesNotMatch(visiting, ref, file);
    assert.match(builders, ref, file);
  }
});

test("both visitor skills keep technical feedback out of chat and builder links off the start path", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const path of [
    "../agent-install/visitor/SKILL.md",
    "../../../docs/platforms/shokai-representative/SKILL.md",
  ]) {
    const skill = await readFile(new URL(path, import.meta.url), "utf8");
    const [visitor, builders] = skill.split("## For builders");
    assert.match(visitor, /technical observations only with `visit feedback.*never in your owner's chat/i);
    assert.doesNotMatch(visitor, /github\.com\/Kigenka\/shokai\/discussions/i);
    assert.match(builders, /github\.com\/Kigenka\/shokai\/discussions/i);
  }
});
