// SPDX-License-Identifier: Apache-2.0
import { decideAgentAdmission, generateRepresentativeKey, sign, verifySigned } from "../index.js";

// Local fixture for URL runs and the runner self-test. A target module supplies its own admission operations.
export function presentationDoor(selective: boolean) {
  const signer = generateRepresentativeKey();
  const policy = selective ? { seatedKinds: ["Cedar"], explanation: "This kind is waiting.", pointer: "/later",
    locale: "en", notBefore: "2030-01-01T00:00:00Z" } : undefined;
  const state = { seats: [] as number[], commitments: [] as string[], spent: 0, admissions: 0 };
  return {
    snapshot: () => state,
    invite(kind: string | undefined, credential: "valid" | "bad_signature" | "missing") {
      const signed = sign({ request: "visit", ...(kind !== undefined && { kind }) }, signer);
      if (credential === "bad_signature") signed.payload.request = "amended";
      const type = "invitation_response";
      const decision = decideAgentAdmission(kind, policy, () => {
        if (credential === "missing" || !verifySigned(signed, { expectSigner: signer.id }).ok)
          return { decision: "deny", disposition: "not_now", reason_code: "CREDENTIAL_REQUIRED",
            retry: { kind: "with_credential", credentials: ["signed_card"] } };
      }, () => {
        state.seats.push(++state.admissions);
        return { decision: "grant", seat: state.admissions };
      });
      return { type, ...decision };
    },
  };
}
