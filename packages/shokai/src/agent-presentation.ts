// SPDX-License-Identifier: Apache-2.0
import type { DenyDecision } from "./core/shapes.js";

export type PresentationPolicy = {
  seatedKinds: readonly string[];
  explanation: string;
  pointer: string;
  locale: string;
  notBefore: string;
};

type LeafletDecision = Pick<DenyDecision, "decision" | "disposition" | "reason_code" | "context_statement" | "retry">;

/** The host supplies its credential check and its usual admission operation.
 * Return a refusal from checkCredentials, or undefined after verifying every required credential and signature.
 * The caller wraps the decision in its usual invitation_response with courtesy and basis. */
export function decideAgentAdmission<Failure, Admission>(kind: unknown, policy: PresentationPolicy | undefined,
  checkCredentials: () => Failure | undefined, admit: () => Admission): Failure | Admission | LeafletDecision {
  const failure = checkCredentials();
  if (failure !== undefined) return failure;
  if (!policy) return admit();
  const declared = typeof kind === "string" ? kind.trim().toLowerCase() : "";
  if (declared && policy.seatedKinds.some(name => name.trim().toLowerCase() === declared)) return admit();
  return {
    decision: "deny", disposition: "not_now", reason_code: "POLICY_DENY",
    context_statement: { text: policy.explanation + " " + policy.pointer, locale: policy.locale },
    retry: { kind: "after", not_before: policy.notBefore },
  };
}
