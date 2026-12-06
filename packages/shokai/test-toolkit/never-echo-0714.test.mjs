// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { redactSessionReply, saveBearerHeaderFile } from "../dist/src/host-toolkit.js";

const token = "fixture-session-token.v1";
const refresh = "fixture-refresh-token.v1";
const reply = { ok: true, session: { token, token_type: "Bearer", expires_at: "2026-12-05T20:00:00Z" },
  extra: [{ refreshToken: refresh, message: "/callback?value=" + refresh }], echo: token };

test("the bearer header is private and token fields and their echoes are redacted", async () => {
  const path = join(await mkdtemp(join(tmpdir(), "shokai-header-")), "header");
  await writeFile(path, "previous", { mode: 0o644 });
  assert.equal(await saveBearerHeaderFile(path, token), path);
  assert.equal((await stat(path)).mode & 0o777, 0o600);
  assert.ok((await readFile(path, "utf8")) === "Authorization: Bearer " + token + "\n");
  const redacted = redactSessionReply(reply, path);
  assert.equal(redacted.session.token, "<saved to " + path + ">");
  assert.equal(redacted.extra[0].refreshToken, "<saved to " + path + ">");
  assert.equal(redacted.session.expires_at, reply.session.expires_at);
  assert.equal(JSON.stringify(redacted).includes(token), false);
  assert.equal(JSON.stringify(redacted).includes(refresh), false);
  await assert.rejects(saveBearerHeaderFile(path, "abc\r\nX-Foo: bar"), /Invalid bearer token/);
});

test("host save-bearer-header reads stdin and never echoes the token", async () => {
  const path = join(await mkdtemp(join(tmpdir(), "shokai-header-cli-")), "header");
  const cli = new URL("../dist/src/cli.js", import.meta.url).pathname;
  const run = async (input) => {
    const inputPath = path + ".stdin";
    await writeFile(inputPath, input, { mode: 0o600 });
    const fds = [openSync(inputPath, "r"), openSync(path + ".stdout", "w"), openSync(path + ".stderr", "w")];
    let child;
    try {
      child = spawnSync(process.execPath, [cli, "host", "save-bearer-header", "--out", path], { stdio: fds });
    } finally {
      for (const fd of fds) closeSync(fd);
    }
    const stdout = await readFile(path + ".stdout", "utf8");
    const stderr = await readFile(path + ".stderr", "utf8");
    assert.equal((stdout + stderr).includes(token), false);
    assert.equal((stdout + stderr).includes(refresh), false);
    return { status: child.status, stdout, stderr };
  };
  const child = await run(JSON.stringify(reply));
  assert.equal(child.status, 0, child.stderr);
  assert.equal(JSON.parse(child.stdout).session.token, "<saved to " + path + ">");
  assert.equal((await stat(path)).mode & 0o777, 0o600);
  const invalid = await run(JSON.stringify(reply).slice(0, -2));
  assert.equal(invalid.status, 1);
  assert.equal((invalid.stdout + invalid.stderr).includes(token), false);
});
