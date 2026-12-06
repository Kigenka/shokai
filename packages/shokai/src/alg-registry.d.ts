import type { verifySigned, Verification } from "./index.js";

export interface AgileSignature {
  alg: string;
  key_id: string;
  signer: string;
  signed_at: string;
  value: string;
  [key: string]: unknown;
}
export type AlgorithmVerifyOptions = NonNullable<Parameters<typeof verifySigned>[1]>;
/** Check algorithm-specific bytes and bind the resolved key to the named signer and key ID. */
export type AlgorithmVerifier = (signature: AgileSignature, digest: string, options: AlgorithmVerifyOptions) => boolean;
export function validateSignatureShape(signature: unknown): signature is AgileSignature;
export function createAlgorithmRegistry(): {
  register(alg: string, verifier: AlgorithmVerifier): void;
  verify(envelope: unknown, options?: AlgorithmVerifyOptions): Verification;
};
