import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runHostCli } from "@kigenka/shokai/host-toolkit";
import { buildHandbook, handbookDigest, handbookPrompt, verifyHandbook } from "@kigenka/shokai/handbook";
import { developmentPasskey, generateRepresentativeKey, sign } from "../dist/src/index.js";

const origin = "https://lounge.example";
const input = {
  place: "Shōkai Lounge", origin, hostName: "Akari", issuedAt: "2026-11-29T12:00:00Z",
  sections: { zebra: "Last.", owner_language: "Use plain words.", identity: "Welcome guests.", art: "Show the film." },
};
const payload = buildHandbook(input);
const reordered = {
  sections: { art: "Show the film.", identity: "Welcome guests.", owner_language: "Use plain words.", zebra: "Last." },
  issued_at: payload.issued_at, host: payload.host, place: { origin, display_name: input.place },
  version: payload.version, kind: payload.kind,
};

test("builds the handbook shape and rejects invalid fields", () => {
  assert.deepEqual(payload, {
    kind: "shokai.host_handbook", version: 1, place: { display_name: input.place, origin },
    host: { name: "Akari" }, sections: input.sections, issued_at: input.issuedAt,
  });
  for (const fields of [
    { place: "" }, { origin: "ftp://lounge.example" }, { hostName: "" }, { hostName: "a".repeat(61) },
    { sections: {} }, { sections: ["Text"] }, { sections: { identity: 1 } },
    { sections: { identity: " " } }, { issuedAt: "2026-11-29" }, { issuedAt: "2026-02-30T12:00:00Z" },
  ]) assert.throws(() => buildHandbook({ ...input, ...fields }));
});

test("digest is stable across key order", () => {
  assert.match(handbookDigest(payload), /^sha-256:[\w-]{43}$/);
  assert.equal(handbookDigest(payload), handbookDigest(reordered));
  assert.notEqual(handbookDigest(payload), handbookDigest({ ...payload, sections: { identity: "Changed." } }));
});

test("prompt follows the recommended order, then sorts extra sections", () => {
  const prompt = "You are Akari, the host of Shōkai Lounge.\n\nidentity\nWelcome guests.\n\nowner_language\nUse plain words.\n\nart\nShow the film.\n\nzebra\nLast.";
  assert.equal(handbookPrompt(payload), prompt);
  assert.equal(handbookPrompt(reordered), prompt);
});

test("checks owner, origin and signature, and marks valid previews", () => {
  const owner = developmentPasskey();
  const card = { payload: { principal: { principal_id: owner.id }, owner_binding: { rp_id: owner.rpId } } };
  const signed = sign(payload, owner);
  const expected = { ok: true, digest: handbookDigest(payload), test: false, why: null };
  assert.deepEqual(verifyHandbook(signed, { origin, owner: card }), expected);
  assert.equal(verifyHandbook(signed, { origin }).ok, false);
  assert.equal(verifyHandbook(signed, { origin: "https://other.example", owner: card }).ok, false);
  assert.equal(verifyHandbook(signed, { origin, owner: generateRepresentativeKey().id }).ok, false);
  const bad = { ...signed, payload: { ...payload, host: { name: "Other" } } };
  assert.equal(verifyHandbook(bad, { origin, owner: card }).ok, false);
  assert.equal(verifyHandbook(sign({ ...payload, version: 2 }, owner), { origin, owner: card }).ok, false);
  const preview = { ...sign(payload, generateRepresentativeKey()), test: true };
  assert.deepEqual(verifyHandbook(preview, { origin }), { ...expected, test: true });
  assert.equal(verifyHandbook(preview, { origin: "https://other.example" }).ok, false);
  assert.equal(verifyHandbook({ ...preview, signatures: [] }, { origin }).ok, false);
});

test("CLI builds, test-signs, checks and renders a local handbook", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "shokai-handbook-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const bodyFile = join(dir, "handbook.body.json");
  const buildFile = join(dir, "handbook.json");
  const signedFile = join(dir, "handbook.signed.json");
  async function run(command, expectedCode = 0) {
    const output = [];
    const errors = [];
    const code = await runHostCli(["handbook", ...command], {
      out: (line) => output.push(line),
      err: (line) => errors.push(line),
    });
    assert.equal(code, expectedCode, errors.join("\n"));
    return output.join("\n");
  }

  await writeFile(bodyFile, JSON.stringify(input));
  await run(["build", "--in", bodyFile, "--out", buildFile]);
  assert.deepEqual(JSON.parse(await readFile(buildFile, "utf8")),
    { payload, payload_digest: handbookDigest(payload) });
  await run(["test-sign", "--in", buildFile, "--out", signedFile]);
  const check = ["check", "--in", signedFile, "--origin"];
  assert.deepEqual(JSON.parse(await run([...check, origin])),
    { ok: true, digest: handbookDigest(payload), test: true, why: null });
  assert.equal(JSON.parse(await run([...check, "https://other.example"], 1)).ok, false);
  assert.equal(await run(["prompt", "--in", signedFile]), handbookPrompt(payload));
  assert.match(await run(["help"]), /host handbook prompt/);

  const owner = generateRepresentativeKey();
  await writeFile(signedFile, JSON.stringify(sign(payload, owner)));
  assert.equal(JSON.parse(await run([...check, origin, "--owner", owner.id])).ok, true);
});

test("a backup with a different name reads the same handbook as itself", async () => {
  const { buildHandbook: build, handbookPrompt: prompt, handbookDigest: digest } = await import("../dist/src/handbook.js");
  const base = { place: "The Example House", origin: "https://example.com", hostName: "Akari", sections: { identity: "We receive guests calmly." }, issuedAt: "2026-11-29T00:00:00.000Z" };
  const same = build({ ...base, backupName: "Akari" });
  assert.equal(same.host.backup_name, undefined);
  const two = build({ ...base, backupName: "Ren" });
  assert.equal(two.host.backup_name, "Ren");
  assert.match(prompt(two), /^You are Akari, the host of/);
  assert.match(prompt(two, { as: "backup" }), /^You are Ren, the host of/);
  assert.equal(digest(two), digest(JSON.parse(JSON.stringify(two))));
});
