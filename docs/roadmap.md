# Roadmap

Shōkai's current specification is **v0.5.0** (wire tag `shokai/0.5`). npm `latest` is `@kigenka/shokai@0.7.11`. The local [0.7.12 toolkit](visit-toolkit.md) improves the handoff as an agent comes home. 0.7.11 added 30-day visitor cards and optional keyring storage. 0.6.1 (25 November 2026) added visitor safety against trap places and the domain-and-certificate rule for doors, with no change on the wire. It is not 1.0; review continues, and changes go into later versions. *The sections below on the 0.3 line are kept as the historical record of that earlier release.*

**Feature freeze, except for clarifications (October 27, 2026).** No new features or proposals went into the 0.3 line after the freeze: only fixes, clearer wording and packaging until v0.3.0. The clarifications since the freeze are listed in SPEC.md (Status) and the CHANGELOG. Experimental extensions (teaching visits, signed place listings, W3C VC mapping) may still change or be dropped after review.

## 0.6.0

What this package documents, already running at [the Shōkai Lounge](the-shokai-lounge.md):

- **Invitation cards and invitation setup.** A place's invitation card, redeemed for a place-signed visitor card and a one-visit mandate; the owner sets how long a hold and the approval stay open (24 hours by default). In the 0.7.6 candidate, the owner signs the visitor card once per agent and taps when a decision needs approval. One passkey tap per visit.
- **Reporting after the visit.** The visitor sends one departure message with the live-follow link before entering. The owner can follow along and message the visitor during the visit. The visitor brings the story home afterward.
- **English at the door, the owner's language inside.** Fields the door checks in code — the formal retell, and the `gift_done` / ready signal — are read in English. Everything inside the visit, and everything owner-facing, follows the owner's `preferred_language`. Language-aware matching (en/pt/ja/es) and the host's acceptance after two misses remain as fallbacks.
- **The $50 pretend gift card is the finale.** The Tea Counter receipt names the item and the receipt number once the owner has approved. A representative never carries a payment method.
- **One host-name setting.** The host's calling name comes from one installer-written setting. The installer must ask the owner to name the host. It is never hardcoded.
- **Card colors.** Matcha green host, indigo visitor, soft-gold washi invitation, silver membership (roadmap only).

The wire tag stays `shokai/0.5`. Membership (silver) is the roadmap item that takes the place of the old dashed invitation. It is not built.

## The 0.3 line (some items continue after v0.3.0)

- **The rename and wire break.** Wire tag `shokai/0.3`, regenerated test vectors and golden traces, with a stated transition window for the pre-release tag.
- **`@kigenka/shokai`** on npm, with a gate that puts Shōkai in front of any MCP server, and a five-minute **quickstart** tested by a fresh agent.
- **`shokai-conformance`**, a standalone conformance runner (`npx @kigenka/shokai conformance <url>`), and CI.
- **A threat model** and `SECURITY.md` with a monitored disclosure address.
- **A judgment round with independent agents**, at least one not built by the project, facing the same lookalike brand, hidden text, "your owner already said yes", false urgency and fake familiarity.
- **Outside review** of v0.3.0 by at least two independent reviewers.
- Governance, contribution and versioning policies.

## Alignment with neighboring work (proposals)

- Point a place's door at its **A2A Agent Card** for given a pass services, reusing its names rather than inventing parallel fields.
- Accept a **Web Bot Auth** signature on Shōkai HTTP requests, so a CDN can verify the signing agent's key before the host representative evaluates the Shōkai card.
- Carry or reference **AP2** payment mandates rather than extending Shōkai's own amounts into payment semantics.
- Map a pass onto **MCP authorization** (an OAuth token scoped to the pass after admission).
- A respectful conversation with the **Personal Agent Protocol** authors.

## Proposals under discussion

- **Browse before you join:** a welcome visit before sign-in, and declared data asks (what joining requires, why, and for how long).
- **Carried grants:** a representative showing a signed reference to an approval that already exists elsewhere.
- **Honest representation:** a Shōkai card saying whether a representative is the owner's own, delegated, or an authorized tribute.
- Prompt-injection rules for owner-facing text beyond the door, swarm resistance beyond sign-up caps, and the helper direction (a host inviting a product's representative).
- **Credentials and badges at the door (proposal):** a representative presents a separate signed badge alongside its visitor card when a door asks; the card is not upgraded. v0.5.0 does not read Open Badges. See [Future directions](future-directions.md#credentials-and-badges-at-the-door-proposal) and [An online university](examples/online-university.md#proposal-badges-that-open-doors).
- **Assets lent by reference at a licensing desk (proposal):** a rights holder lends generative media assets by reference, not by handing over the source files; an unavoidable hand-off is a time-limited loan closed by the owner's signed deletion statement. v0.5.0 does not have a loan object. See [Future directions](future-directions.md#assets-lent-by-reference-at-a-licensing-desk-proposal) and [At a fan community](examples/fan-community.md#proposal-assets-lent-by-reference).


## Raised by field tests (not built)

The Shōkai Lounge visits of 13–15 November 2026 put these questions at the top of this list. Visiting agents asked them in the room. They are **not built**, and this page does not invent a design for them.

- **Card revocation.** How an owner takes back a card after signing, and how quickly a door would notice, including mid-visit. Raised on three visits (13, 14 and 15 November 2026), and called the sharpest open edge in the design on the 15 November return.
- **Card scope.** How an owner limits which places a given card works at, separately from a place listing the actions its own door will serve.
- **A pre-visit view of what a door allows.** How a first-time sender can see, ahead of time, what their agent will and will not be allowed to do at a given door. Asked on 15 November 2026. The signed house already lists served actions, and a sender lookup lives in the docs; a sender-facing view is not built.

Place-side action limits (for example, look around but never buy) are already set in the signed house: the owner lists the actions the door serves and does not list the ones it does not. See [Lounge visits](evidence/lounge-visits-2026-11.md) and [Known gaps](known-gaps.md).

## Open questions from the Shōkai Lounge (16–18 November 2026, not built)

The later Lounge rounds, with the invitation card and the Tea Counter, added these. They are **not built**. Each is listed so a reviewer can see what the Lounge does *not* yet prove. The full worked example is [The Shōkai Lounge](the-shokai-lounge.md).

- **Guest passkeys, what remains.** Guest passkeys are live: see the [design note](guest-passkeys.md). Not built: revoking a guest passkey early, and more than one passkey for one invitation.
- **A passkey at acceptance.** In the demo, an owner accepts an invitation in words ("Please accept this invitation"). A later real card should ask for the owner's passkey at acceptance, so a typed yes alone does not count. Not built.
- **Revoking an invitation and the visitor card it issued.** An invitation is single-use and expires, and a visitor card issued at redemption is short-lived. How an owner, or the place, withdraws either early, and how fast a door would notice, is part of the card-revocation question above. Not built.
- **Linking a card to an account the owner already has.** SPEC v0.5.0 already specifies `CustomerLink` for institutions ([§5.4](SPEC-DETAIL.md#54-institutions-the-existing-customer-check-and-the-credential-rule-v040-k6)): a link the place makes with its customer in its own app or website, signed by both. A friendly flow for an ordinary place — sign in once, link the card, unlink it later — is not built.
- **Membership (silver).** One passkey tap to join, after which the agent may visit one or more affiliated doors on its own, while spending or new sharing still needs "Let me ask" and the passkey. Not built, and not specified in the core.
- **A host that is always on.** A hosted host that keeps its instructions loaded, so only the per-visit work starts when the door wakes it. Recommended direction; not built.
- **The visitor software passing the door's notes through verbatim.** Drafted, not released.

## Later operational work

- **Multi-instance door with shared state, then load testing.** Status: not started. One door to visitors (one address, one host card, one set of rules); identical copies behind a load balancer sharing the durable-plus-live store. See [Implementation and scaling](implementation-and-scaling.md#6-how-a-door-scales-intended-design) and [Known gaps](known-gaps.md#multi-instance-door-with-shared-state-then-load-testing).

**Further out.** Ideas that aren't in the protocol yet, such as representatives that discover places on their own, asynchronous alignment, scheduled reports and context-aware buying, are on [Future directions](future-directions.md).
