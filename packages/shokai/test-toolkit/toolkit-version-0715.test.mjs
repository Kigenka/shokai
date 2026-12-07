// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runVisitCli } from "../dist/src/visit.js";

const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const invite = "https://place.invalid/invitation";
const install = "npx -y @kigenka/shokai@0.7.15 visit setup --invite https://place.invalid/invitation";
const offer = (min, max) => ({ name: "@kigenka/shokai", min, max, install, tarball: {
  url: "https://place.invalid/toolkit.tgz", sha256: "a".repeat(64),
} });

for (const [min, max, code] of [["0.7.17", "0.8.0", "toolkit_too_old"], ["0.7.1", "0.7.14", "toolkit_too_new"]]) {
  test(`setup stops at the first reply for ${code}`, async () => {
    const dir = await mkdtemp(join(tmpdir(), "shokai-version-test-"));
    const messages = [];
    const requests = [];
    const exit = await runVisitCli(["setup", "--json", "--invite", invite, "--dir", dir], {
      out: (line) => messages.push(line), err: (line) => messages.push(line),
      fetch: async (url, init) => {
        requests.push(url);
        assert.equal(new Headers(init.headers).get("shokai-toolkit"), VERSION);
        return Response.json({ toolkit: offer(min, max) });
      },
    });
    assert.equal(exit, 1);
    assert.deepEqual(requests, [invite + ".json"]);
    const reply = JSON.parse(messages.at(-1));
    assert.equal(reply.error, code);
    assert.equal(reply.install_line, install);
    assert.deepEqual(await readdir(dir), []);
  });
}

test("setup declares the version on the invitation and the claim and surfaces a door refusal", async () => {
  const dir = await mkdtemp(join(tmpdir(), "shokai-version-test-"));
  const messages = [];
  const seen = [];
  const exit = await runVisitCli(["setup", "--invite", invite, "--dir", dir], {
    out: (line) => messages.push(line), err: (line) => messages.push(line),
    fetch: async (url, init) => {
      seen.push(init.method);
      assert.equal(new Headers(init.headers).get("shokai-toolkit"), VERSION);
      if (init.method === "GET") return Response.json({ toolkit: offer(VERSION, VERSION),
        claim: "https://place.invalid/claim", claim_body: { code: "fixture-code" } });
      assert.equal(JSON.parse(init.body).toolkit_version, VERSION);
      return Response.json({ error: "toolkit_too_old", install_line: install }, { status: 426 });
    },
  });
  assert.equal(exit, 1);
  assert.deepEqual(seen, ["GET", "POST"]);
  assert.match(messages.at(-1), /Toolkit too old/);
  assert.ok(messages.at(-1).includes(install));
});
