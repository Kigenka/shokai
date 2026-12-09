// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
import assert from "node:assert/strict";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cliPath = fileURLToPath(new URL("../dist/src/cli.js", import.meta.url));

export function cliHelp(...args) {
  const dir = mkdtempSync(join(tmpdir(), "shokai-help-"));
  const path = join(dir, "help.txt");
  try {
    const output = openSync(path, "w");
    try {
      const { error, status } = spawnSync(process.execPath, [cliPath, ...args], { stdio: ["ignore", output, output] });
      assert.ifError(error);
      assert.equal(status, 0);
    } finally {
      closeSync(output);
    }
    return readFileSync(path, "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
