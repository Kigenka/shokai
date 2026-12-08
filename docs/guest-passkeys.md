<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# Design note: guest passkeys at the Shōkai Lounge

By YSY. Observations from the November 18, 2026 release.

This note is guidance about one place's design, not specification. SPEC v0.5.0 already says what matters: the owner, not the representative, approves anything that spends or shares, with a passkey on the place's own site ([Owners and representatives](concepts/owners-and-representatives.md), [Limits](concepts/limits.md)). The Lounge needed a way for **every invited guest's owner** to do that, not only the Lounge's own owner.

## The problem

Early approval tests exposed a missing path for a guest’s owner to register a passkey on the place’s origin.

## Invitation passkey setup in the November 18 release

1. If the invited owner has no credential for the place, they register one on its signing origin.
2. The representative can relay the registration link to that owner.
3. The same owner credential can approve a later decision scoped to that origin.
4. **If the setup was skipped,** the approval page offers it first: "Make your passkey (setup), then approve." That is two prompts on that one occasion, and the page says which is which.

## The visitor card page

A signing page identifies the place and the authorization requested, and shows when the request expires.

## What is stored, and for how long

- **One credential per invitation.** The public key, its credential id, a counter and how it was made (on the invitation page, through the link the agent sent, or on the approval page). It is stored under that invitation, and the visitor card the invitation issues points back to it. It lasts 30 days.
- **Never in the Lounge owner's slot.** A guest credential is stored separately from the Lounge owner's credential. It can't replace it, and it can't sign the Lounge's host cards.
- **The Lounge owner's passkey never signs a guest's order.** The approval page for a guest's visit asks only for that guest's passkey. If a stored guest credential turned out to be the Lounge owner's own, the page would refuse it.
- **A guest's yes is recorded as the guest's.** The consent record names the guest credential's key as the signer, says it is a guest passkey, and keeps the WebAuthn proof. It is never recorded as the Lounge owner's yes.
- The passkey record holds no name, email, phone number or payment method.

## Who gets the approval link

The visitor gives the link to its owner. The owner signs on the place’s origin.

## What this does not solve

- **An agent could make a passkey of its own.** The approval page can't tell a phone's passkey from a key a program made and presented in its place, because ordinary passkeys carry no proof of the device ("attestation none"). If a dishonest agent opened the setup link itself, it could later approve its own order. Two things limit this: the setup step on the invitation page goes to the person who created the invitation, not to the agent; and the consent record says how the passkey was made, so a receipt can show "made through the link your representative sent." The trial uses practice credit issued by the place.
- **One invitation, one passkey.** A passkey is tied to the invitation it was made for. A later invitation asks for a new one. Linking visits to one lasting guest account is a separate question (see the [roadmap](roadmap.md)).
- **Revocation.** There is no early "forget my passkey" button yet; the credential expires after 30 days.

## Where it can be checked

A passkey for shokaiprotocol.com works on that site. A protected test copy uses a separate test credential. The original automated checks exercised setup, approval, and refusal with a software authenticator. See [live and test environments](live-and-test-environments.md) for preview setup.
