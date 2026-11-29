import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { runHostCli } from "../dist/src/host-toolkit.js";

globalThis.fetch = async () => { throw new Error("Network disabled"); };
test("host refuses missing and foreign origins before contacting a place", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "host-origin-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const messages = [];
  const io = { fetch: async () => assert.fail("No fetch expected"), out: (x) => messages.push(x), err: (x) => messages.push(x) };
  const own = "https://studio.example";
  const foreign = "https://outside.example";
  const accept = (origin) => runHostCli(["accept", "visit-1", "--origin", origin, "--dir", dir], io);
  assert.equal(await accept(own), 3);
  assert.match(messages.at(-1), /Add their addresses to origins/);
  await writeFile(join(dir, "host-settings.json"), JSON.stringify({ origins: [own] }));
  assert.equal(await accept(foreign), 3);
  assert.equal(messages.at(-1), `I turned down a visit request from ${foreign} because I only host for ${own}. I didn't contact it.`);
  assert.equal(await runHostCli(["inbox", "--dir", dir, "--wake", foreign + "/wake"], io), 3);
});
