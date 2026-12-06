// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createAlgorithmRegistry, validateSignatureShape } from "../dist/src/alg-registry.js";

const vector = JSON.parse(await readFile(new URL("../conformance-data/alg-agility-vectors.json", import.meta.url)));

test("the additional algorithm has a valid signature shape and requires its own verifier", () => {
  const registry = createAlgorithmRegistry();
  assert.equal(validateSignatureShape(vector.envelope.signatures[0]), vector.expected.shape_valid);
  assert.deepEqual(registry.verify(vector.envelope), vector.expected.unregistered);
  registry.register("ML-DSA-65", (signature, digest) => signature.signer === vector.envelope.signatures[0].signer &&
    signature.value === vector.envelope.signatures[0].value && digest === vector.envelope.payload_digest);
  assert.deepEqual(registry.verify(vector.envelope), vector.expected.registered);
  assert.equal(registry.verify({ ...vector.envelope, payload: { note: "altered" } }).ok, false);
  assert.equal(registry.verify(vector.envelope, { expectSigner: "did:example:wrong" }).ok, false);
  assert.throws(() => registry.register("Ed25519", () => true));
});

test("an unsupported signature cannot fall back to Ed25519", () => {
  const registry = createAlgorithmRegistry();
  const { noDowngradeEnvelope } = vector;
  assert.equal(registry.verify({ ...noDowngradeEnvelope, signatures: noDowngradeEnvelope.signatures.slice(1) }).ok, true);
  assert.deepEqual(registry.verify(noDowngradeEnvelope), vector.expected.no_downgrade);
  registry.register("ML-DSA-65", () => { throw new Error("verification failed"); });
  assert.deepEqual(registry.verify(noDowngradeEnvelope), { ok: false, why: "bad signature" });
});
