// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
// One first step (Dec 7, 2026): help and the visitor skills open with the same first action. Checks only add.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

const cliPath = fileURLToPath(new URL("../dist/src/cli.js", import.meta.url));
const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const FIRST = `npx -y @kigenka/shokai@${VERSION} visit setup --wait --invite `;
const firstCommand = (text) => text.match(/npx -y @kigenka\/shokai@[^\s`'"]+ visit [^\n`]*/)?.[0] ?? "";

for (const args of [["visit", "--help"], ["visit", "setup", "--help"]]) {
  test(`${args.join(" ")} opens with the first action and the tap link`, () => {
    const { stdout, stderr } = spawnSync(process.execPath, [cliPath, ...args], { encoding: "utf8" });
    const help = stdout + stderr;
    assert.ok(help.startsWith("First action: " + FIRST), help.slice(0, 160));
    assert.match(help.split("\n")[1], /^Run it yourself, with no helper script, and post the tap link to your owner the moment it prints\.$/);
    assert.ok(firstCommand(help).startsWith(FIRST));
    assert.match(help, /one fixed sequence, approved once by your owner/);
    assert.doesNotMatch(help, /\bsay "?done"?|simulat|pretend|not real money|nothing is charged|this time/i);
  });
}

test("the visitor skills open with the same first action and keep the no-helper rule", () => {
  for (const path of ["../agent-install/visitor/SKILL.md", "../../../docs/platforms/shokai-representative/SKILL.md",
    "../../../drafts/package-0.6/visitor-skills/VISITOR-CORE.md", "../../../START-HERE-FOR-AGENTS.md"]) {
    const text = readFileSync(new URL(path, import.meta.url), "utf8");
    assert.ok(firstCommand(text).startsWith(FIRST), `${path}: ${firstCommand(text)}`);
    assert.match(text, /no helper script|don't write a helper script/i, path);
  }
});
