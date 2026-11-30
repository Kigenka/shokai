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
  assert.match(waiting.say_to_owner, /^I just checked/);
  assert.ok(waiting.say_to_owner.endsWith(owner_url));
});

test("signed uses the latest signature, the door listing, and the owner's day", async () => {
  const result = await check(signed, "Akari House");
  assert.equal(result.recorded_at, at);
  assert.equal(result.checked_at, "2026-11-29T07:30:00.000Z");
  assert.equal(result.say_to_owner, "You're all set. Akari House confirmed your tap at 11:15 PM PT. I'm heading inside now and will tell you how it goes; I won't order or spend anything without your okay.");
  assert.match((await check(signed, "Birch Hall")).say_to_owner, /^You're all set\. Birch Hall confirmed/);
  assert.match((await check(signed, "Birch Hall", "ja")).say_to_owner, /Birch Hall.*確認を記録しました.*これから中に入り/);
  assert.equal(formatRecordedTime(at, { timeZone, now: "2026-11-29T08:00:00Z" }), "Nov 28, 11:15 PM PT");
});

test("P25 fields, declined, and expired results", async () => {
  const result = await check({ status: "signed", display_name: "Birch Hall", recorded_at: at });
  assert.equal(result.place_name, "Birch Hall");
  assert.equal(result.recorded_at, at);
  assert.match((await check({ status: "declined" })).say_to_owner, /^The place recorded that you declined. I'll stop here/);
  assert.match((await check({ status: "expired" })).say_to_owner, /^The link expired.*I'll get a new link/);
});

test("invitation places use the same plain owner wording", async () => {
  const fetch = async (url) => Response.json(url === resultUrl
    ? { status: "signed", recorded_at: at, place: { display_name: "Harbor Lane Studio" } }
    : { status: "waiting_for_passkey", owner_url });
  const ok = await checkTap({ origin, resultUrl, fetch, timeZone, now, invitation: true, placeName: "Harbor Lane Studio" });
  assert.equal(ok.say_to_owner, "You're all set. Harbor Lane Studio confirmed your tap at 11:15 PM PT. I'm heading inside now and will tell you how it goes; I won't order or spend anything without your okay.");
  const waiting = await checkTap({ origin, resultUrl: origin + "/other", fetch, timeZone, now, invitation: true, placeName: "Harbor Lane Studio" });
  assert.doesNotMatch(waiting.say_to_owner, /card/);
  assert.match(waiting.say_to_owner, /^I just checked with Harbor Lane Studio, and the tap hasn't gone through yet\. /);
});

test("missing time and place still produce a plain confirmation", async () => {
  const result = await check({ status: "signed" });
  assert.match(result.say_to_owner, /^You're all set\. The place confirmed your tap\./);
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

test("a no on an order or take-home is said back plainly, with no re-asking", async () => {
  const { tapOwnerLine } = await import("../dist/src/toolkit.js");
  const order = tapOwnerLine("declined", "The Tea Counter", null, "en", { kind: "order" });
  const files = tapOwnerLine("declined", "The Lounge", null, "en", { kind: "files" });
  assert.equal(order, "You chose not to order at The Tea Counter, so nothing was spent.");
  assert.equal(files, "You chose nothing from The Lounge this time, so nothing is coming home.");
  for (const line of [order, files, tapOwnerLine("declined", "X", null, "ja", { kind: "order" }), tapOwnerLine("declined", "X", null, "ja", { kind: "files" })]) {
    assert.doesNotMatch(line, /did you mean|nothing was lost|change your mind|new link|新しいリンク/i);
  }
  const fetch = async (url) => Response.json(url === resultUrl ? { status: "declined", recorded_at: at, place: { display_name: "Birch Hall" } } : {});
  const checked = await checkTap({ origin, resultUrl, fetch, timeZone, now, tapKind: "order" });
  assert.equal(checked.say_to_owner, "You chose not to order at Birch Hall, so nothing was spent.");
});
