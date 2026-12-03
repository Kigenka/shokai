import assert from "node:assert/strict";
import test from "node:test";
import { checkTap, formatRecordedTime } from "../dist/src/toolkit.js";

globalThis.fetch = async () => { throw new Error("Network disabled"); };
const origin = "https://rooms.example";
const resultUrl = origin + "/result";
const owner_url = origin + "/sign";
const timeZone = "America/Los_Angeles";
const now = "2026-11-29T07:30:00Z";
const at = "2026-11-29T07:15:00Z";
const signed = { status: "signed", card: { signatures: [{ signed_at: "2026-11-29T07:14:00Z" }] },
  mandate: { signatures: [{ signed_at: at }] } };

async function check(result, place, language) {
  let polls = 0;
  const fetch = async (url, init) => {
    assert.equal(init.method, "GET");
    if (url === resultUrl) {
      polls++;
      return Response.json(result);
    }
    assert.equal(url, origin + "/rooms/place/places");
    return place ? Response.json({ places: [{ payload: { place: { display_name: place } } }] })
      : new Response(null, { status: 404 });
  };
  const info = await checkTap({ origin, resultUrl, fetch, timeZone, now, language });
  assert.equal(polls, 1);
  return info;
}

test("waiting returns the owner link and preserves the door's line", async () => {
  const waiting = await check({ status: "waiting_for_passkey", owner_url, say_to_owner_if_not_signed: "Door text." });
  assert.equal(waiting.resend_url, owner_url);
  assert.equal(waiting.door_line, "Door text.");
  assert.match(waiting.say_to_owner, /^Here's the link for my visit/);
  assert.ok(waiting.say_to_owner.endsWith(owner_url));
});

test("signed uses the latest signature, the door listing, and the owner's day", async () => {
  const result = await check(signed, "Akari House");
  assert.equal(result.recorded_at, at);
  assert.equal(result.checked_at, "2026-11-29T07:30:00.000Z");
  assert.equal(result.say_to_owner, "");
  assert.equal((await check(signed, "Birch Hall")).say_to_owner, "");
  assert.equal((await check(signed, "Birch Hall", "ja")).say_to_owner, "");
  assert.equal(formatRecordedTime(at, { timeZone, now: "2026-11-29T08:00:00Z" }), "Nov 28, 11:15 PM PT");
});

test("P25 fields, declined, and expired results", async () => {
  const result = await check({ status: "signed", display_name: "Birch Hall", recorded_at: at });
  assert.equal(result.place_name, "Birch Hall");
  assert.equal(result.recorded_at, at);
  assert.equal((await check({ status: "declined" })).say_to_owner, "");
  assert.equal((await check({ status: "expired" })).say_to_owner, "");
});

test("invitation places use the same plain owner wording", async () => {
  const fetch = async (url) => Response.json(url === resultUrl
    ? { status: "signed", recorded_at: at, place: { display_name: "Harbor Lane Studio" } }
    : { status: "waiting_for_passkey", owner_url });
  const ok = await checkTap({ origin, resultUrl, fetch, timeZone, now, invitation: true, placeName: "Harbor Lane Studio" });
  assert.equal(ok.say_to_owner, "");
  const waiting = await checkTap({ origin, resultUrl: origin + "/other", fetch, timeZone, now, invitation: true, placeName: "Harbor Lane Studio" });
  assert.doesNotMatch(waiting.say_to_owner, /card/);
  assert.match(waiting.say_to_owner, /^Here's the link for my visit/);
});

test("a signed result with no time or place stays quiet", async () => {
  const result = await check({ status: "signed" });
  assert.equal(result.say_to_owner, "");
  assert.equal(result.recorded_at, null);
});

test("tap check retries a transient failure with backoff, then succeeds", async () => {
  const delays = [];
  let calls = 0;
  const result = await checkTap({ origin, resultUrl, placeName: "Birch Hall",
    retry: { sleep: async (ms) => { delays.push(ms); } },
    fetch: async () => {
      if (++calls === 1) throw new TypeError("fetch failed");
      return Response.json(signed);
    } });
  assert.equal(result.signed, true);
  assert.equal(calls, 2);
  assert.deepEqual(delays, [1000]);
});

test("tap check bounds persistent failures and never retries a 404 or unknown status", async () => {
  const delays = [];
  let calls = 0;
  const options = { origin, resultUrl, placeName: "Birch Hall", retry: { sleep: async (ms) => { delays.push(ms); } } };
  await assert.rejects(checkTap({ ...options, fetch: async () => {
    calls++;
    throw new TypeError("fetch failed");
  } }), /fetch failed/);
  assert.equal(calls, 3);
  assert.deepEqual(delays, [1000, 2000]);
  for (const [response, message] of [
    [new Response(null, { status: 404 }), /404/],
    [Response.json({ status: "mystery" }), /Unrecognized tap status/],
  ]) {
    calls = 0;
    await assert.rejects(checkTap({ ...options, fetch: async () => { calls++; return response; } }), message);
    assert.equal(calls, 1);
  }
});

test("a no on an order or keepsake needs no relay", async () => {
  const { tapOwnerLine } = await import("../dist/src/toolkit.js");
  const order = tapOwnerLine("declined", "The Tea Counter", null, "en", { kind: "order" });
  const files = tapOwnerLine("declined", "The Lounge", null, "en", { kind: "files" });
  assert.equal(order, "");
  assert.equal(files, "");
  for (const line of [order, files, tapOwnerLine("declined", "X", null, "ja", { kind: "order" }), tapOwnerLine("declined", "X", null, "ja", { kind: "files" })]) {
    assert.doesNotMatch(line, /did you mean|nothing was lost|change your mind|new link|新しいリンク/i);
  }
  const fetch = async (url) => Response.json(url === resultUrl ? { status: "declined", recorded_at: at, place: { display_name: "Birch Hall" } } : {});
  const checked = await checkTap({ origin, resultUrl, fetch, timeZone, now, tapKind: "order" });
  assert.equal(checked.say_to_owner, "");
});

test("bare check prefers the newest unconfirmed choice, then returns to the setup tap", async (t) => {
  const { mkdtemp, mkdir, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { runVisitCli } = await import("../dist/src/visit.js");
  const dir = await mkdtemp(join(tmpdir(), "visit-check-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, "take-home"));
  const save = (path, value) => writeFile(join(dir, path), JSON.stringify(value));
  await save("setup.json", { flow: "invite", origin, environment: "test", place: { display_name: "Birch Hall" },
    owner_tap: { needed: true, result_url: origin + "/setup-result" } });
  const older = { url: origin + "/old-choice", opened_at: "2026-11-29T07:10:00Z" };
  const newer = { url: origin + "/new-choice", opened_at: "2026-11-29T07:20:00Z" };
  await save("offer-results.json", { newer, alias: newer, older });
  await save("take-home/selection.json", { result_url: origin + "/keepsakes", opened_at: "2026-11-29T07:25:00Z" });
  await save("grant.json", { token: "visit-only" });
  const calls = [];
  const output = [];
  const run = () => runVisitCli(["check", "--dir", dir], {
    now: () => Date.parse(now), out: (line) => output.push(line), err: assert.fail,
    fetch: async (url, init) => {
      const path = new URL(url).pathname;
      calls.push(path);
      if (path === "/keepsakes") assert.equal(init.headers.authorization, "Bearer visit-only");
      return Response.json({ test: true, status: path === "/old-choice" ? "declined" : "signed" });
    },
  });
  for (const expected of [0, 0, 3, 0]) assert.equal(await run(), expected);
  assert.deepEqual(calls, ["/keepsakes", "/new-choice", "/old-choice", "/setup-result"]);
  assert.doesNotMatch(output.join("\n"), /Test visit\.|visit-only/);
});

test("check --wait polls a chosen result until terminal status or timeout", async () => {
  const { runVisitCli } = await import("../dist/src/visit.js");
  for (const terminal of ["signed", "declined", "expired", null]) {
    let now = new Date(at);
    let polls = 0;
    const delays = [];
    const output = [];
    const exit = await runVisitCli(["check", "--origin", origin, "--result", resultUrl,
      "--wait", ...(terminal ? [] : ["6"])], {
      now: () => now,
      sleep: async (ms) => { delays.push(ms); now = new Date(+now + ms); },
      fetch: async (url) => {
        if (url !== resultUrl) return new Response(null, { status: 404 });
        return Response.json({ status: ++polls > 1 && terminal ? terminal : "pending", place: "Birch Hall" });
      },
      out: (line) => output.push(line), err: (line) => assert.fail(line),
    });
    assert.equal(exit, terminal === "signed" ? 0 : terminal ? 3 : 2);
    assert.deepEqual(delays, terminal ? [5000] : [5000, 1000]);
    assert.equal(JSON.parse(output.at(-1)).status, terminal ?? "pending");
  }
});

test("check resumes an offer after the door asks to wait for the owner", async () => {
  const { runVisitCli } = await import("../dist/src/visit.js");
  const output = [], delays = [];
  const exit = await runVisitCli(["check", "--origin", origin, "--result", resultUrl], {
    fetch: async () => delays.length ? Response.json({ status: "signed", place: "Birch Hall" })
      : Response.json({ owner_pace: "hold_while_watched", retry_after_s: 1.25 }, { status: 409 }),
    sleep: async (ms) => { delays.push(ms); }, now: () => Date.parse(at),
    out: (line) => output.push(line), err: (line) => assert.fail(line),
  });
  assert.equal(exit, 0);
  assert.deepEqual(delays, [1250]);
  assert.match(output[0], /^Agent only.*holding for the owner/i);
  assert.equal(JSON.parse(output.at(-1)).status, "signed");
});
