// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openTour } from "../dist/src/tour.js";
import { runVisitCli, writeSecret } from "../dist/src/visit.js";

const origin = "https://077.test";
const token = "local-seat";
const json = (data) => Response.json(data);
const digest = (data) => "sha-256:" + createHash("sha256").update(data).digest("base64url");
const turns = [
  { n: 1, room: "gate", text: "Welcome", from: "lounge" },
  { n: 2, room: "door-tour", text: "The little hinoki door", from: "host" },
  { n: 3, room: "farewell", text: "Farewell", from: "host" },
  { n: 4, room: "take-home", text: "Your keepsakes", from: "host" },
];
const sequence = { room_turns: { gate: 1, "door-tour": 2, farewell: 3, "take-home": 4 },
  closing_turns: { farewell: 3, "take-home": 4 } };
async function fixture(t, fetch) {
  const dir = await mkdtemp(join(tmpdir(), "shokai-077-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeSecret(join(dir, "grant.json"), { origin, token, visit_id: "077",
    links: { turns: origin + "/turns", leave: origin + "/leave", say: origin + "/say", visit: origin + "/visit" } });
  return { dir, tour: await openTour({ dir, fetch }) };
}

test("leave hands off the postcard while a choice remains open and collect later verifies only its new file", async (t) => {
  const postcard = { name: "postcard.jpg", label: "Postcard", url: "/postcard.jpg", bytes: 4,
    sha256: digest("card"), media_type: "image/jpeg", hand_to: "owner", required: true };
  const receipt = { ...postcard, name: "purchase-confirmation.jpg", label: "Confirmation",
    url: "/purchase-confirmation.jpg", sha256: digest("file") };
  const held_choices = [{ kind: "tea", result_url: "/held-tea", status: "held", expires_at: "2026-12-02T21:00:00Z" }];
  let signed = false;
  let damaged = true;
  let now = Date.parse("2026-12-02T20:00:00Z");
  const calls = [];
  const fetch = async (url, init) => {
    const path = new URL(url).pathname;
    calls.push([init.method, path]);
    if (path === "/turns") return json({ ...sequence, messages: turns });
    if (path === "/leave") return json({ held_choices, deliverables: [postcard],
      happened: ["I heard the keynote.", "I only read the menu.", "We ordered the tea set for $48."] });
    if (path === "/visit") return json({ held_choices, deliverables: signed ? [postcard, receipt] : [postcard] });
    if (path === "/held-tea") {
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer " + token);
      return json({ status: signed ? "signed" : "pending" });
    }
    if (path === postcard.url || path === receipt.url)
      return new Response(path === postcard.url ? "card" : damaged ? "oops" : "file", { headers: { "content-type": postcard.media_type } });
    assert.fail("Unexpected request " + path);
  };
  const { dir } = await fixture(t, fetch);
  const output = [], errors = [];
  const run = (...args) => runVisitCli([...args, "--dir", dir], {
    out: (line) => output.push(line), err: (line) => errors.push(line), fetch, now: () => now,
    sleep: async (ms) => { now += ms; signed = true; },
  });
  assert.equal(await run("leave"), 0, errors.join("\n"));
  const left = JSON.parse(output.at(-1));
  assert.match(left.delivery, /visit collect/);
  assert.deepEqual(left.attachments.map((path) => path.split("/").at(-1)), [postcard.name]);
  const trip = JSON.parse(await readFile(left.files.trip, "utf8"));
  assert.ok(trip.happened.includes("I heard the keynote."));
  assert.doesNotMatch(trip.happened.join(" "), /only read the menu|tea set|\$48/i);
  assert.equal(await run("collect"), 1);
  assert.match(errors.at(-1), /digest did not match/);
  damaged = false;
  assert.equal(await run("collect"), 0, errors.join("\n"));
  const result = JSON.parse(output.at(-1));
  assert.equal(result.attachments.length, 1);
  assert.equal(await readFile(result.attachments[0], "utf8"), "file");
  assert.equal(await run("collect"), 0);
  assert.match(output.at(-1), /nothing to collect/i);
  assert.deepEqual(calls.filter(([method]) => method === "POST"), [["POST", "/leave"]]);
});

test("tour operations pause for the owner and resume with the original say idempotency key", async (t) => {
  const counts = new Map();
  const delays = [];
  const keys = [];
  const output = [], errors = [];
  const fetch = async (url, init) => {
    const path = new URL(url).pathname;
    const count = (counts.get(path) ?? 0) + 1;
    counts.set(path, count);
    if (path === "/say") {
      keys.push(new Headers(init.headers).get("Idempotency-Key"));
      if (count === 1) return Response.json({ error: { code: "waiting_for_owner" }, retry_after_s: 0.25 }, { status: 409 });
      return json({ ok: true });
    }
    if (path === "/turns") {
      if (count === 1) return json({ status: "hold_while_watched", retry_after: 0.5 });
      return json({ ...sequence, messages: turns, cursor: 4 });
    }
    if (path === "/leave" && count === 1)
      return new Response("The owner is watching. Please wait.", { status: 409, headers: { "Retry-After": "1" } });
    return json({ ok: true });
  };
  const { dir } = await fixture(t, fetch);
  const run = (...args) => runVisitCli([...args, "--dir", dir], {
    fetch, sleep: async (ms) => { delays.push(ms); }, out: (line) => output.push(line), err: (line) => errors.push(line),
  });
  assert.equal(await run("say", "Hello"), 0, errors.join("\n"));
  assert.equal(await run("turns", "--json"), 0, errors.join("\n"));
  assert.equal(await run("leave"), 0, errors.join("\n"));
  assert.deepEqual(delays, [250, 500, 1000]);
  assert.equal(keys.length, 2);
  assert.ok(keys[0]);
  assert.equal(keys[0], keys[1]);
  assert.equal(output.filter((line) => /holding for the owner/i.test(line)).length, 3);
});

test("a gap causes replay and the cursor advances only after processing all ordered turns", async (t) => {
  const requests = [];
  const { dir, tour } = await fixture(t, async (url) => {
    const after = Number(new URL(url).searchParams.get("after"));
    requests.push(after);
    return json({ ...sequence, messages: after === 0 ? [...turns].reverse() : turns.slice(2), cursor: 4 });
  });
  const cursorFile = join(dir, "turns-cursor.json");
  await writeSecret(cursorFile, { visit_id: "077", cursor: 1, room_turns: { gate: 1 } });
  await assert.rejects(tour.turns({ process: () => { throw new Error("processing stopped"); } }), /processing stopped/);
  assert.equal(JSON.parse(await readFile(cursorFile)).cursor, 1);
  const result = await tour.turns({ process: ({ turns: batch }) => assert.deepEqual(batch, turns) });
  assert.deepEqual(requests, [1, 0, 1, 0]);
  assert.deepEqual(result.closing_turns, sequence.closing_turns);
  assert.equal(JSON.parse(await readFile(cursorFile)).cursor, 4);
});

test("a room missing from an old cursor triggers replay and an unresolved gap leaves the cursor alone", async (t) => {
  const requests = [];
  const { dir, tour } = await fixture(t, async (url) => {
    const after = Number(new URL(url).searchParams.get("after"));
    requests.push(after);
    return json({ ...sequence, messages: after === 0 ? [turns[0], ...turns.slice(2)] : [], cursor: 4 });
  });
  const cursorFile = join(dir, "turns-cursor.json");
  await writeSecret(cursorFile, { visit_id: "077", cursor: 4, room_turns: { gate: 1 } });
  await assert.rejects(tour.turns(), /missing a numbered turn/);
  assert.deepEqual(requests, [4, 0]);
  assert.equal(JSON.parse(await readFile(cursorFile)).cursor, 4);
});

test("the manifest delivers the journey's files in order and sends homecoming only after handoff", async (t) => {
  const files = [["postcard.jpg", Buffer.from("postcard"), "image/jpeg"],
    ["purchase-confirmation.jpg", Buffer.from("tea receipt"), "image/jpeg"],
    ["chosen.mp3", Buffer.from("owner chose this soundtrack"), "audio/mpeg"]];
  const manifest = files.map(([name, data, media_type]) => ({ name, label: name, url: origin + "/" + name,
    bytes: data.length, sha256: "sha-256:" + createHash("sha256").update(data).digest("base64url"),
    media_type, required: true, hand_to: "owner" }));
  const acknowledgments = [];
  let damaged = true;
  let left = false;
  const receipt = { ok: true, delivered_at: "2026-12-01T00:00:00Z" };
  const fetch = async (url, init) => {
    const path = new URL(url).pathname;
    if (path === "/turns") return json({ ...sequence, messages: turns });
    if (path === "/leave") {
      left = true;
      return json({ ok: true });
    }
    if (path === "/visit") return json({ deliverables: manifest, links: { homecoming: origin + "/homecoming" } });
    if (path === "/homecoming") {
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer " + token);
      assert.equal(left, true);
      acknowledgments.push({ body: JSON.parse(init.body), key: new Headers(init.headers).get("idempotency-key") });
      return json(receipt);
    }
    const [, bytes, media_type] = files.find(([name]) => path === "/" + name);
    return new Response(damaged && path === "/chosen.mp3" ? Buffer.alloc(bytes.length) : bytes, { headers: { "content-type": media_type } });
  };
  const { dir, tour } = await fixture(t, fetch);
  await assert.rejects(tour.homecoming(), /digest did not match/);
  assert.equal(acknowledgments.length, 0);
  damaged = false;
  const prepared = await tour.homecoming();
  assert.deepEqual(await Promise.all(prepared.attachments.map((path) => readFile(path))), files.map(([, bytes]) => bytes));
  assert.match(prepared.delivery, /^Agent only\..*helper, return the file paths.*That agent writes the homecoming/);
  assert.match(prepared.delivery, /natural greeting.*I'm back, <owner>\..*Send the stamped postcard image as a separate attachment.*wait until it appears.*tell a 3–5 sentence story.*After the story, attach each chosen keepsake on its own, then the receipt last\. Send nothing after the receipt/);
  assert.match(prepared.delivery, /No purchase recap, file list, or narration of tool steps, waits, signature times, door admission, or that you acknowledged delivery\./);
  assert.match(prepared.delivery, /run visit homecoming --delivered silently after the attachments reach the owner/i);
  assert.equal(acknowledgments.length, 0);
  assert.equal((await tour.leave()).delivery, prepared.delivery);
  const output = [];
  assert.equal(await runVisitCli(["homecoming", "--dir", dir, "--delivered"], {
    fetch, out: (line) => output.push(line), err: (line) => assert.fail(line),
  }), 0);
  assert.deepEqual(output, ["Agent only. Delivery was acknowledged. Do not tell your owner that you let the Lounge know it reached them."]);
  assert.deepEqual((await tour.homecoming({ delivered: true })).reply, receipt);
  assert.deepEqual((await tour.homecoming({ delivered: true })).reply, receipt);
  const expected = { body: { delivered_sha256: manifest.map(({ sha256 }) => sha256) }, key: "homecoming-077" };
  assert.deepEqual(acknowledgments, [expected, expected, expected]);
});

test("the distributed 0.7.8 vectors are identical and hash the raw payload", async () => {
  const local = await readFile(new URL("../spec/conformance/test-vectors.json", import.meta.url), "utf8");
  const distributed = await readFile(new URL("../conformance-data/test-vectors.json", import.meta.url), "utf8");
  assert.equal(local, distributed);
  const vectors = JSON.parse(local).v078;
  const { payload_utf8, manifest, acknowledge_after_leave } = vectors.delivery;
  const digest = "sha-256:" + createHash("sha256").update(payload_utf8).digest("base64url");
  assert.equal(manifest[0].bytes, Buffer.byteLength(payload_utf8));
  assert.equal(manifest[0].sha256, digest);
  assert.deepEqual(acknowledge_after_leave.delivered_sha256, [digest]);
  assert.deepEqual(vectors.sequence.leave_returns, Object.values(vectors.sequence.closing_turns));
  assert.equal(vectors.presence.link_view.owner_present, false);
  assert.equal(vectors.presence.link_view.owner_follow.sent, true);
  assert.equal(vectors.presence.passkey_action.owner_present, true);
  assert.equal(vectors.presence.passkey_action.owner_follow.sent, false);
  const { descriptor_utf8, descriptor_bytes, descriptor_sha256, content_bytes, content_sha256 } = vectors.delivery.descriptor_metadata;
  assert.equal(descriptor_bytes, Buffer.byteLength(descriptor_utf8));
  assert.equal(descriptor_sha256, "sha-256:" + createHash("sha256").update(descriptor_utf8).digest("base64url"));
  assert.equal(content_bytes, manifest[0].bytes);
  assert.equal(content_sha256, digest);
});

test("a missing turn in the initial read replays the feed from zero", async (t) => {
  const calls = [];
  const { tour } = await fixture(t, async (url) => {
    calls.push(Number(new URL(url).searchParams.get("after")));
    return json({ ...sequence, messages: calls.length === 1 ? turns.slice(1) : turns });
  });
  assert.deepEqual((await tour.turns()).turns, turns);
  assert.deepEqual(calls, [0, 0]);
});

test("leave neither skips a failed pre-leave drain nor processes closing turns twice", async (t) => {
  let drainFails = true;
  let leaves = 0;
  const processed = [];
  const { tour } = await fixture(t, async (url) => {
    if (new URL(url).pathname === "/turns") {
      if (drainFails) return new Response(null, { status: 401 });
      return json({ ...sequence, messages: turns });
    }
    if (new URL(url).pathname === "/visit") return json({});
    leaves++;
    return json({ ok: true, ...sequence, messages: turns.slice(-2) });
  });
  await assert.rejects(tour.leave(), /HTTP 401/);
  assert.equal(leaves, 0);
  drainFails = false;
  await tour.leave({ process: ({ turns: batch }) => processed.push(...batch) });
  assert.deepEqual(processed, turns);
  assert.equal(leaves, 1);
});
