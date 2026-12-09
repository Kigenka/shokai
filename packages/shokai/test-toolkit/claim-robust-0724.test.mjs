import test from "node:test";
import assert from "node:assert/strict";
import { createPublicKey, randomUUID, verify } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as visit from "../dist/src/visit.js";

const origin = "https://door.example";
const claim = { card: {}, mandate: {}, environment: "live" };

async function setupFixture(t, answerClaim) {
  const dir = await mkdtemp(join(tmpdir(), "visit-claim-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const code = randomUUID();
  const posts = [];
  const delays = [];
  const fetch = async (url, init) => {
    if (url === origin + "/invite.json" && init.method === "GET") {
      return Response.json({ claim: origin + "/claim", claim_body: { code } });
    }
    if (url === origin + "/claim" && init.method === "POST") {
      posts.push(init.body);
      return answerClaim(posts.length, JSON.parse(init.body), code);
    }
    assert.fail("Unexpected request");
  };
  return {
    dir, posts, delays,
    setup: () => visit.visitSetup({
      dir, invite: origin + "/invite", fetch, retry: { sleep: async (ms) => { delays.push(ms); } },
    }),
    savedClaim: async () => JSON.parse(await readFile(join(dir, "claim.json"), "utf8")),
  };
}

test("setup retries two connection errors with the same claim and saves the reply", async (t) => {
  const fixture = await setupFixture(t, (attempt) => {
    if (attempt < 3) throw new TypeError("fetch failed");
    return Response.json(claim);
  });
  await fixture.setup();
  assert.deepEqual(await fixture.savedClaim(), claim);
  assert.equal(fixture.posts.length, 3);
  assert.equal(new Set(fixture.posts).size, 1);
  assert.deepEqual(fixture.delays, [400, 1200]);
});

test("setup proves possession of the same key after the claim reply is lost", async (t) => {
  const nonce = randomUUID();
  const challenge = "  Claim replay\n" + nonce + "\n";
  const saved = { ...claim, visit_id: "saved-visit" };
  let publicKey;
  const fixture = await setupFixture(t, (attempt, body) => {
    if (attempt === 1) {
      publicKey = createPublicKey({
        key: { kty: "OKP", crv: "Ed25519", x: body.representative.public_key }, format: "jwk",
      });
      throw new TypeError("fetch failed");
    }
    if (attempt === 2) {
      return Response.json({ reason_code: "replay_needs_proof", replay_challenge: { nonce, sign: challenge } }, { status: 409 });
    }
    const proof = body.replay_proof;
    if (proof?.nonce !== nonce || !/^[A-Za-z0-9_-]{86}$/.test(proof.signature) ||
        !verify(null, Buffer.from(challenge), publicKey, Buffer.from(proof.signature, "base64url"))) {
      return Response.json({ why: "Invalid replay proof" }, { status: 403 });
    }
    return Response.json(saved);
  });
  await fixture.setup();
  assert.equal(fixture.posts.length, 3);
  assert.ok(fixture.posts[0] === fixture.posts[1], "The retry must send the original body");
  const original = JSON.parse(fixture.posts[0]);
  const { replay_proof, ...body } = JSON.parse(fixture.posts[2]);
  assert.ok(JSON.stringify(body) === JSON.stringify(original), "The proof request must preserve the original fields");
  assert.deepEqual(await fixture.savedClaim(), saved);
  assert.deepEqual(fixture.delays, [400]);
});

test("a replay proof refusal ends setup without revealing the proof", async (t) => {
  const nonce = randomUUID();
  let signature;
  const fixture = await setupFixture(t, (attempt, body) => {
    if (attempt === 1) throw new TypeError("fetch failed");
    if (attempt === 2) {
      return Response.json({ reason_code: "replay_needs_proof", replay_challenge: { nonce, sign: "Claim replay" } }, { status: 409 });
    }
    signature = body.replay_proof.signature;
    return Response.json({ why: `Proof refused: ${nonce} ${signature}` }, { status: 403 });
  });
  await assert.rejects(fixture.setup(), (error) => {
    assert.ok(signature && !error.message.includes(nonce) && !error.message.includes(signature), "The error must omit replay proof data");
    assert.match(error.message, /^Proof refused/);
    return true;
  });
  assert.equal(fixture.posts.length, 3);
  assert.deepEqual(fixture.delays, [400]);
});

test("four failed connections produce one plain error without private request data", async (t) => {
  const token = randomUUID();
  const proxy = "https://user:" + randomUUID() + "@proxy.example";
  let code;
  const fixture = await setupFixture(t, (_attempt, _body, inviteCode) => {
    code = inviteCode;
    throw new TypeError([code, token, proxy].join(" "));
  });
  await assert.rejects(fixture.setup(), (error) => {
    assert.equal(error.constructor, Error);
    assert.equal(error.cause, undefined);
    assert.ok([code, token, proxy].every((value) => !error.message.includes(value)), "The error must omit private request data");
    assert.doesNotMatch(error.message, /[\r\n]/);
    assert.match(error.message, /invitation was read fine/i);
    assert.match(error.message, /nothing was entered, signed or paid/i);
    assert.match(error.message, /invitation stays good until it is used/i);
    assert.match(error.message, /proxy setting/i);
    return true;
  });
  assert.equal(fixture.posts.length, 4);
  assert.deepEqual(fixture.delays, [400, 1200, 2500]);
  await assert.rejects(fixture.savedClaim(), { code: "ENOENT" });
});

for (const [status, data] of [
  [403, {}],
  [409, { reason_code: "another_reason" }],
  [409, { reason_code: "replay_needs_proof", replay_challenge: { nonce: randomUUID(), sign: "Claim replay" } }],
  [503, {}],
]) {
  test(`setup stops at HTTP ${status}${data.reason_code ? " " + data.reason_code : ""}`, async (t) => {
    const fixture = await setupFixture(t, () => Response.json(data, { status }));
    await assert.rejects(fixture.setup(), { message: `Invitation claim failed (HTTP ${status}).` });
    assert.equal(fixture.posts.length, 1);
    assert.deepEqual(fixture.delays, []);
  });
}

test("setup stops when fetch returns a response but reading its body fails", async (t) => {
  const fixture = await setupFixture(t, () => new Response(new ReadableStream({
    start(controller) { controller.error(new TypeError("body read failed")); },
  }), { status: 503 }));
  await assert.rejects(fixture.setup(), Error);
  assert.equal(fixture.posts.length, 1);
  assert.deepEqual(fixture.delays, []);
});

test("claim proxy fallback requires the default fetch, a proxy setting, and an available inactive hook", () => {
  const hook = () => assert.fail("Checking eligibility must not enable the proxy");
  const env = { HTTPS_PROXY: "configured" };
  for (const name of ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"]) {
    assert.equal(visit.canEnableClaimProxy(undefined, { [name]: "configured" }, hook), true);
  }
  assert.equal(visit.canEnableClaimProxy(() => {}, env, hook), false);
  assert.equal(visit.canEnableClaimProxy(undefined, { NO_PROXY: "example" }, hook), false);
  assert.equal(visit.canEnableClaimProxy(undefined, { ...env, NODE_USE_ENV_PROXY: "1" }, hook), false);
  assert.equal(visit.canEnableClaimProxy(undefined, env, null), false);
});
