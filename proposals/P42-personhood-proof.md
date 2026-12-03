<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 Yu Sung Yeh -->
# P42 (draft). Personhood proof at a door

*Status: Draft proposal, 2026-12-03. Byline: YSY. 0.7.11.*

A place owner MAY choose what proof a door asks for on each action. The levels are none, passkey, hardware-attested passkey, and personhood proof. “None” leaves the existing card, mandate, and policy checks in force. Existing door defaults stay in force. A place that leaves personhood proof off pays nothing for personhood checks.

## Proposed proof type

The proposed `PersonhoodProof` type is a signed statement from a verifier the place names or accepts. It says, “One real person stands behind this owner key.” It names the owner key it was issued for and has an expiry. The statement carries no name, biometrics or passport data. The door checks that the statement came from a verifier it trusts, applies to the owner key on the card and is still valid.

The place MAY add a field in its listing and policy to say which actions require a personhood proof and which verifiers it accepts. The listing lets the visiting agent check before asking for that action. This draft leaves the field name and message shape open.

## When a proof is missing

The door replies in plain words with the missing proof and what is still available. The agent can look at the public information, ask for actions the door still offers, and take a note home. The owner's report gives them one line to act on later, for example “This place asks for a personhood proof to open an account. You can get one from a verifier the place accepts.” The agent ends the request and keeps going with what it can do. The owner can decide later.

## Open questions

- How does an owner recover the binding after losing their phone?
- How long would a permanent ban last, and how could the owner appeal? Today's long refusal rules already require an expiry and an appeal path. [Specification §9.3](../docs/SPEC-DETAIL.md#93-misconduct-and-accountability-m1-sc-m1)
- What would a personhood check cost each place that uses it?
- What does the verifier learn or retain, and what prevents it from linking an owner's visits?

## Deferred design choices

Passport-chip proofs, blind-signed tokens, split two-party keys, and new session-grant artifacts need separate decisions. Passkeys cannot be split. A two-party design would need a separate app.

**Design caution.** A plain hash of a passport or identity document number is unsuitable as an anonymous identifier. A place can guess across the small number space and recover the identity. If a future design uses a document-derived identifier, derive it with a secret key held by the verifier, or use a separate keyed derivation for each place.
