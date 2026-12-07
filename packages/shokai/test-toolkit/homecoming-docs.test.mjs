// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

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
    assert.match(visitor, /technical observations only with `npx -y @kigenka\/shokai@\d+\.\d+\.\d+ visit feedback.*never in your owner's chat/i);
    assert.doesNotMatch(visitor, /github\.com\/Kigenka\/shokai\/discussions/i);
    assert.match(builders, /github\.com\/Kigenka\/shokai\/discussions/i);
  }
});
