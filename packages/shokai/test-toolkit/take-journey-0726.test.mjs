// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
// 0726 (audit issue 2b): visit take on a journey-page visit gets a plain explanation for 409 and 410 instead of a generic HTTP error.
// Checks only add.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { developmentPasskey, sign } from "../dist/src/index.js";
import { runVisitCli } from "../dist/src/visit.js";
import { createHash } from "node:crypto";

globalThis.fetch = async () => { throw new Error("Network disabled"); };
const origin = "https://studio.example";
const place = { origin, display_name: "Harbor Lane Studio" };
const owner = developmentPasskey();
const hostCard = { payload: { principal: { principal_id: owner.id }, owner_binding: { rp_id: owner.rpId } } };
const digest = (data) => "sha-256:" + createHash("sha256").update(data).digest("base64url");

async function takeWith(t, status) {
  const dir = await mkdtemp(join(tmpdir(), "take-0726-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const grant = { origin, token: "seat", place_name: place.display_name, host_card: hostCard, links: { shelf: "/shelf", take_home_tap: "/take" } };
  await writeFile(join(dir, "grant.json"), JSON.stringify(grant));
  const signed = sign({ kind: "shokai.shelf", version: 1, place, issued_at: "2026-11-29T12:00:00Z", items: [
    { id: "guide", label: "Studio guide", kind: "pamphlet", media_type: "text/plain", bytes: 3, digest: digest("abc"), url: origin + "/guide" },
  ] }, owner);
  const output = [];
  const fetch = async (url) => {
    if (url === origin + "/shelf") return Response.json(signed);
    if (url === origin + "/take") return Response.json({ error: "owner_chooses_on_journey_page" }, { status });
    return Response.json({}, { status: 404 });
  };
  const code = await runVisitCli(["take", "--dir", dir, "--ledger", join(dir, "ledger.json")], {
    fetch, out: (line) => output.push(line), err: (line) => output.push(line),
  });
  return { code, text: output.join("\n") };
}

test("visit take explains a 409: the owner chooses keepsakes on the journey page", async (t) => {
  const { code, text } = await takeWith(t, 409);
  assert.equal(code, 2);
  assert.match(text, /Your owner chooses keepsakes on their journey page/);
  assert.match(text, /"status": ?"owner_chooses_on_journey_page"/);
  assert.doesNotMatch(text, /HTTP 409/);
});

test("visit take explains a 410: the visit has ended and the pack is in the visit folder", async (t) => {
  const { code, text } = await takeWith(t, 410);
  assert.equal(code, 2);
  assert.match(text, /This visit has ended\. Your pack is in the visit folder/);
  assert.match(text, /"status": ?"visit_ended"/);
  assert.doesNotMatch(text, /HTTP 410/);
});
