// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
// One first step (Dec 7, 2026): help and the visitor skills open with the same first action. Checks only add.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { cliHelp } from "./cli-help.js";
const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const FRESH = "Start fresh with this invitation. Do not open earlier visit folders or past-run files. Run setup first, then use only the folder it prints for this visit.";
const FIRST = `npx -y @kigenka/shokai@${VERSION} visit setup --wait --invite `;
const firstCommand = (text) => text.match(/npx -y @kigenka\/shokai@[^\s`'"]+ visit [^\n`]*/)?.[0] ?? "";

for (const args of [["visit", "--help"], ["visit", "setup", "--help"]]) {
  test(`${args.join(" ")} opens with the first action and the tap link`, () => {
    const help = cliHelp(...args);
    assert.ok(help.startsWith(FRESH + "\nFirst action: " + FIRST), help.slice(0, 260));
    assert.match(help.split("\n")[2], /^Run it yourself, with no helper script, and post the tap link to your owner the moment it prints\.$/);
    assert.ok(firstCommand(help).startsWith(FIRST));
    assert.match(firstCommand(help), /--agent-family <family>/);
    assert.match(help, /After the door accepts your retell and posts the next step for the Tea Counter, open the counter yourself\./);
    assert.match(help, /one fixed sequence, approved once by your owner/);
    assert.doesNotMatch(help, /\bsay "?done"?|simulat|pretend|not real money|nothing is charged|this time/i);
  });
}

test("the visitor skills open with the same first action and keep the no-helper rule", () => {
  for (const path of ["../agent-install/visitor/SKILL.md", "../../../docs/platforms/shokai-representative/SKILL.md",
    "../../../drafts/package-0.6/visitor-skills/VISITOR-CORE.md", "../../../START-HERE-FOR-AGENTS.md"]) {
    const text = readFileSync(new URL(path, import.meta.url), "utf8");
    assert.ok(firstCommand(text).startsWith(FIRST), `${path}: ${firstCommand(text)}`);
    assert.ok(text.indexOf(FRESH) >= 0 && text.indexOf(FRESH) < text.indexOf("visit setup"), path);
    assert.match(firstCommand(text), /--agent-family <family>/);
    assert.match(text, /no helper script|don't write a helper script/i, path);
  }
});

test("install and platform setup guidance puts the fresh invitation before setup", () => {
  for (const [path, family] of [["../agent-install/v1/AGENT-INSTALL.md", "<family>"],
    ["../../../drafts/package-0.6/visitor-skills/grok-bot.md", "grok-bot"],
    ["../../../drafts/package-0.6/visitor-skills/muse.md", "muse"]]) {
    const text = readFileSync(new URL(path, import.meta.url), "utf8");
    const setup = text.split("\n").find((line) => line.includes("visit setup --wait"));
    assert.ok(setup && text.indexOf(FRESH) >= 0 && text.indexOf(FRESH) < text.indexOf(setup), path);
    assert.ok(setup.includes("--agent-family " + family), path);
  }
});
