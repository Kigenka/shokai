import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkTap } from "../dist/src/toolkit.js";
import { runVisitCli } from "../dist/src/visit.js";

globalThis.fetch = async () => { throw new Error("Network disabled"); };
const origin = "https://studio.example";
const place = { origin, display_name: "Harbor Lane Studio" };
const resultUrl = origin + "/result";
const now = Date.parse("2026-11-29T17:00:00Z");
const expires_at = "2026-11-30T01:30:00Z";
test("a waiting result formats expiry in English and Japanese in the owner's zone", async () => {
  const payload = { status: "waiting_for_tap", place, expires_at, resend_url: origin + "/approve" };
  const fetch = async () => Response.json(payload);
  const en = await checkTap({ fetch, now, resultUrl });
  assert.doesNotMatch(en.say_to_owner, /until/);
  const near = Date.parse(expires_at) - 30 * 60_000;
  assert.match((await checkTap({ fetch, now: near, resultUrl })).say_to_owner, /This link works until 5:30 PM PT/);
  assert.equal(en.expires_at, expires_at);
  const ja = await checkTap({ fetch, now: near, resultUrl, language: "ja", timeZone: "Asia/Tokyo" });
  assert.match(ja.say_to_owner, /このリンクは.*10:30.*まで使えます/);
});
test("an order result checks once and keeps the receipt wording out of the relay", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "shokai-tap-result-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const lines = [];
  let calls = 0;
  const line = "Harbor Lane Studio received $4.00 for tea.";
  assert.equal(await runVisitCli(["check", "--result", resultUrl, "--dir", dir, "--ledger", join(dir, "ledger.json")], {
    out: (text) => lines.push(text), err: (text) => lines.push(text),
    fetch: async (url, init) => {
      calls++;
      assert.equal(url, resultUrl);
      assert.equal(init.method, "GET");
      return Response.json({ status: "signed", place, recorded_at: new Date(now).toISOString(), outcome: { kind: "receipt", line } });
    },
  }), 0);
  assert.equal(calls, 1);
  assert.equal(lines.length, 1);
  assert.equal(JSON.parse(lines[0]).outcome, "receipt");
  assert.doesNotMatch(lines[0], /received \$|heading inside/);
});
test("old tap shapes still use owner_url and the latest signed item", async () => {
  const fetch = async () => Response.json({ status: "pending", owner_url: origin + "/old" });
  assert.equal((await checkTap({ fetch, resultUrl, placeName: place.display_name })).resend_url, origin + "/old");
  const recorded_at = "2026-11-29T17:15:00Z";
  const signed = async () => Response.json({ status: "signed", items: [{ signed: { signatures: [{ signed_at: recorded_at }] } }] });
  assert.equal((await checkTap({ fetch: signed, resultUrl, placeName: place.display_name })).recorded_at, recorded_at);
});

test("tap results stay quiet when signed and offer plain help when a link still needs attention", async () => {
  const forbidden = /\b(?:toolkits?|download\w*|checksums?|sha(?:-?256)?|tarballs?|install\w*|cli|commands?|npm|npx|packages?|passkeys?|charged)\b|your tap went through|confirmed your tap|reading the place guide|i['’]m inside|next, i['’]ll greet|come back with the full story|receipt-[\w-]+|パスキー/i;
  for (const language of ["en", "ja"]) {
    for (const tapKind of ["card", "order", "files"]) {
      for (const status of ["signed", "expired", "declined", "waiting_for_tap"]) {
        const fetch = async () => Response.json({ status, test: true, place, expires_at,
          resend_url: origin + "/approve", ...(status === "signed" && tapKind === "order" && {
            outcome: { kind: "receipt", line: "Receipt receipt-example. Nothing was charged.", url: origin + "/receipt", digest: "example" },
          }) });
        const { say_to_owner } = await checkTap({ language, tapKind, fetch, now, resultUrl, environment: "test" });
        assert.doesNotMatch(say_to_owner ?? "", forbidden);
        if (status === "signed" || status === "declined") assert.ok(!say_to_owner);
        if (status === "waiting_for_tap") assert.match(say_to_owner, /https:\/\/studio\.example\/approve/);
      }
    }
  }
});
