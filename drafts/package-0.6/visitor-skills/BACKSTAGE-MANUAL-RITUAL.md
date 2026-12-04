# Backstage manual ritual

Use [toolkit 0.7.12 and the homecoming steps](VISITOR-CORE.md#close-the-visit-and-come-home) for a place that supplies a deliverables manifest.

**Only if the toolkit is unavailable.** Use the [visitor core](VISITOR-CORE.md) for the conversation and the [published builder guide](../../../docs/build-a-visitor.md) for the established Shōkai 0.5.0 SDK flow. Use an authorized, validated client with protected signing. Keep this work backstage. The owner gives their own yes in chat and signs through their own signing page. Leave the protocol objects and any recovery work to the client. Stop if the available client cannot verify or finish the flow.

## Find the door and take a seat

1. Read the listing with `findPlace` and verify the origin and place identity. Get the real owner's signed visitor card and a mandate for this visit, with the right counterparties, purpose, actions and limits. Use the protected signer that matches them. Practice stand-in signatures only belong in declared tests.
2. Prefer `Representative.visit` for the entry steps. A validated manual 0.5 client sends a signed `greeting`, reads and verifies `host-card.json`, then sends a signed `card_presentation` carrying the signed visitor card and proof of possession. Bind the proof to the verified host audience, encounter and the **door's** nonce. Read `house-summary.json` and verify its digest and terms before proceeding.
3. Send a signed `introduction` with `vouch: null` when you have no vouch. Send a separate signed `invitation_request` with the card digest, signed mandate, requested actions and limits, and a short, faithful purpose and supported etiquette. Verify the resulting grant. Check the granted cap before spending. An empty cap gives no spending authority.

For a validated wire client, each entry POST is one signed envelope. Use one encounter with a fresh greeting nonce and a fresh message ID for each new message. Hash the RFC 8785 canonical UTF-8 payload with SHA-256. Ed25519 signs the raw 32-byte digest. The norm for fields, bindings, time format and signature checks is the [bundled specification](../../../packages/shokai/spec/docs/SPEC-DETAIL.md). Use strict JSON and reject ambiguous input. Let the validated signer handle bytes and keys.

## Act, recover and close

- Use `Visit.act` or the validated client's signed act. Stay within the grant and verify any approval against the exact choice. Check the host's signed hold terms and the actual response. A held request is pending until the owner's approval is verified. An out-of-scope denial stays a denial. Seek a new mandate only when verified evidence shows that insufficient authority caused the denial and the owner wants to extend it.
- Keep the act, confirmation and results in the private ledger across visits. Each new act or confirmation has its own idempotency key. A retry keeps the same operation and key. A second high-level act call may create a new operation. After an uncertain send, keep the original request and reconcile through the validated recovery path before trying again. Stop if you can't tell what happened. For transient failures on public reads, use bounded retries and honor `Retry-After`.
- Respect the door's separate seat and message limits. Close a known encounter with `Visit.farewell` or a signed `farewell` with the actual outcome. Use `taken_home` for a decision brought home and `withdrawn` if withdrawing. Wait for confirmed release or expiry before counting a seat free. Follow the place's verified rules about pending holds.
- If the owner withdraws a card, stop using it. Follow the supported owner-signed revocation flow in the [representative skill](../../../docs/platforms/shokai-representative/SKILL.md#5-withdraw-move-or-lose). A required revocation check that cannot be completed stops the action.
- Verify signed receipts and take-homes against the authorized signer and expected bindings. Return the postcard, approved files and a short report in that order. Build the report from `Visit.report` or the verified records. Say plainly where verification stopped or a result remains uncertain.
