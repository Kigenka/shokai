// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runVisitCli } from "../dist/src/visit.js";

test("setup emits the owner link before optional listing enrichment and skips the invitation image", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "early-link-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const origin = "https://early.test";
  let listingStarted, releaseListing;
  const started = new Promise((resolve) => { listingStarted = resolve; });
  const listing = new Promise((resolve) => { releaseListing = resolve; });
  const output = [];
  const calls = [];
  const run = runVisitCli(["setup", "--invite", origin + "/invite", "--dir", dir], {
    out: (line) => output.push(line), err: (line) => assert.fail(line),
    fetch: async (url) => {
      const { pathname } = new URL(url);
      calls.push(pathname);
      if (pathname === "/invite.json") return Response.json({ claim: "/claim", places: "/places",
        claim_body: { code: "private" }, image_url: origin + "/large-card.png" });
      if (pathname === "/claim") return Response.json({ card: {}, mandate: {}, owner_follow: { url: "/journey" },
        owner_tap: { needed: true, result_url: "/result" } });
      assert.equal(pathname, "/places");
      listingStarted();
      return listing;
    },
  });
  await started;
  const early = output.slice();
  releaseListing(Response.json({ environment: "test" }));
  assert.equal(await run, 0);
  assert.deepEqual(early[0]?.split("\n"), ["SEND THIS TO YOUR OWNER NOW", "Here's the link for my visit:", origin + "/journey"]);
  assert.deepEqual(calls, ["/invite.json", "/claim", "/places"]);
});

const { v078: { at_door } } = JSON.parse(await readFile(new URL("../conformance-data/test-vectors.json", import.meta.url)));
const link = at_door.owner_follow.url;
const origin = new URL(link).origin;
const code = "K9Up3W7a";
const INVITATION_CODE_PATTERN = "(?:[0-9A-HJ-NP-Za-km-z]{6,12}|lounge-test-[A-Za-z0-9_-]{24})";

for (const [language, url, expected] of [
  [at_door.language, link, at_door.say_to_owner_at_door],
  ["ja-JP", "/journey", "入ります。こちらでご覧ください：" + link],
  ["es", link, "Voy a entrar. Sígueme desde aquí: " + link],
  ["en", "https://other.example/progress/owner", null],
  ["en", link.replace("://", "://fixture@"), null],
  ["en", "javascript:alert(1)", null],
  ["en", origin + "/i/" + code, null],
  ["en", link + "?invitation_code=" + code, null],
  ["en", link + "/" + code, null],
  ["en", undefined, null],
]) {
  test("setup authors the departure line for " + JSON.stringify([language, url]), async (t) => {
    const dir = await mkdtemp(join(tmpdir(), "visit-owner-at-door-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const output = [];
    const io = {
      out: (line) => output.push(line),
      err: () => assert.fail("setup returned an error"),
      fetch: async (input) => {
        switch (new URL(input).pathname) {
          case "/invite.json":
            return Response.json({ origin, claim: origin + "/claim", claim_body: { code } });
          case "/claim":
            return Response.json({ card: {}, mandate: {}, environment: "live",
              owner_follow: { url, message: "a place-written sentence" } });
          default:
            assert.fail("unexpected stub request");
        }
      },
    };
    assert.equal(await runVisitCli(["setup", "--invite", origin + "/invite", "--language", language,
      "--dir", dir, "--key", join(dir, "rep.key")], io), 0);
    const setup = JSON.parse(output.at(-1));
    assert.equal(setup.say_to_owner_at_door, expected);
    assert.match(setup.note, /your owner only needs the journey link/);
    assert.doesNotMatch(setup.note, /Do not repeat this to your owner|to yourself|Keep this in your agent instructions/i);
    assert.match(code, new RegExp(`^${INVITATION_CODE_PATTERN}$`));
    for (const line of Object.entries(setup).filter(([name]) => name.startsWith("say_to_owner")).map(([, line]) => line).filter(Boolean)) {
      assert.ok(!line.includes(code));
      assert.ok((line.match(/https?:\/\/\S+/g) ?? []).every((url) => url === link));
      assert.doesNotMatch(line.replace(link, ""), /\b(?:[a-z][a-z0-9]*_[a-z0-9_]+|mandate|protocol|passkey|bearer|token)\b/i);
    }
    assert.doesNotMatch(output.join("\n"), /place-written sentence/);
    if (expected) {
      assert.match(setup.note, /send say_to_owner_at_door.*one warm line in your own words.*once before you knock/);
      assert.match(setup.note, /chat can rest until you come home, without confirmations of their tap or tool steps or waits\./);
      // Added Dec 7 (rerun 1343): the old sentence's order is still required, link first and then the chat-rest sentence.
      const doorLine = setup.note.indexOf("At the door, send say_to_owner_at_door");
      assert.ok(doorLine >= 0 && doorLine < setup.note.indexOf("chat can rest until you come home"), "door link line comes before the chat-rest sentence");
    }
  });
}
