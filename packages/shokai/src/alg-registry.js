// SPDX-License-Identifier: Apache-2.0
import { digestOf, verifySigned } from "./index.js";
import { canonDid, isTimestamp, sameDid } from "./core/crypto.js";

const builtIn = new Set(["Ed25519", "ES256"]);
const algorithmName = (value) => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(value);
const nonempty = (value) => typeof value === "string" && value.trim().length > 0;
const fail = (why) => ({ ok: false, why });

export function validateSignatureShape(signature) {
  return algorithmName(signature?.alg) && nonempty(signature.key_id) && nonempty(signature.signer) &&
    isTimestamp(signature.signed_at) && typeof signature.value === "string" && /^[A-Za-z0-9_-]+$/.test(signature.value);
}

export function createAlgorithmRegistry() {
  const additional = new Map();
  return {
    register(alg, verifier) {
      if (!algorithmName(alg) || typeof verifier !== "function") throw new TypeError("Use an algorithm name and a verifier function.");
      if (builtIn.has(alg) || additional.has(alg)) throw new Error("This algorithm already has a verifier.");
      additional.set(alg, verifier);
    },
    verify(envelope, options = {}) {
      try {
        if (!envelope || typeof envelope !== "object" || !Object.hasOwn(envelope, "payload")) return fail("not an envelope");
        const signatures = envelope.signatures;
        if (!Array.isArray(signatures) || !signatures.length) return fail("unsigned");
        if (signatures.some((sig) => algorithmName(sig?.alg) && !builtIn.has(sig.alg) && !additional.has(sig.alg))) {
          return fail("unsupported_alg");
        }
        if (!signatures.every(validateSignatureShape)) return fail("invalid signature shape");
        const signature = signatures[0];
        if (builtIn.has(signature.alg)) return verifySigned(envelope, options);
        const digest = digestOf(envelope.payload);
        if (digest !== envelope.payload_digest) return fail("payload_digest mismatch");
        if (options.expectSigner && !sameDid(signature.signer, options.expectSigner)) return fail("unexpected signer");
        return additional.get(signature.alg)(signature, digest, options) === true
          ? { ok: true, signer: canonDid(signature.signer) } : fail("bad signature");
      } catch {
        return fail("bad signature");
      }
    },
  };
}
