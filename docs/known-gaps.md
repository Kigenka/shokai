# Known gaps in v0.5.0

This is a reviewer-facing trim of the known-gaps list for published **v0.5.0**. It is not a schedule, and not a design of new infrastructure. A first-version protocol can ship incomplete. People forgive gaps they were told about. They do not forgive a claim that turns out to be untrue.

The statuses used in this package are project conventions, not specification keywords: **signed**, **appointed**, **deployed**, and **publicly open**. A reachable URL or `/healthz open=true` is not **publicly open**. A **SKIP** is never a pass. An older project convention also used **validated** for an official run whose claim held on the checks it measured; that shorthand is explained in [Kettle operator notes](evidence/kettle-operator-notes.md). It is not used as a status on this page, and it never meant the unmeasured checks passed.

**Kettle status.** The fictional test shop at `https://kettle.shokaiprotocol.com` is **deployed**. It is not **publicly open**, and it is not a proven lasting host. An official paced HTTP run at 12:13 AM Pacific Time, 10 November 2026, provided the historical evidence described here. Current conformance wording follows. 31 of 166 Core Door checks measured, all 31 passed, 133 unmeasured. Two checks were inapplicable (C241, a visiting representative’s duty, and C242, which requires closed templates). The build pin and operator inventory are in [Kettle operator notes](evidence/kettle-operator-notes.md).

## What stays on the 0.6 side

These are not required to call v0.5.0 an honest published release. It is still not 1.0.

### Lasting hosts

A lasting, unattended conversational host is not proven in 0.5. Walkthroughs of that job declined it over key custody and recovery. Suzu is named on the hung Kettle host card; this package does not claim the status **appointed** for Suzu. The longer operator inventory for the hosted test shop is in [Kettle operator notes](evidence/kettle-operator-notes.md).

### Key rotation

The owner key stays with the person as a passkey and was never placed on an agent server. Place keys used by the hosted test door have disclosure notes in the longer operator list; rotation of those place keys is 0.6 work. No secret values are printed here.

### The 133 unmeasured Core Door checks

The official public-Kettle run (12:13 AM Pacific Time, 10 November 2026, America/Los_Angeles) left 132 checks unmeasured, including checks the public URL could not reach and checks that relied on self-assertions. On 10 November 2026, the official run had no Core Visitor harness.

### A second implementation

Quillfern Tea Room is a steward-guided model build from handoff documents, not an outside organization and not a human audit. Under the current pinned official runner it does not establish a Core Door claim. A second implementation from a second organization, preferably in a second language, that interoperates on the vectors remains a 0.6 goal.

### Invitation cards, a new-card-class recipe, and a registry

0.5 specifies visitor, host and introduction cards, and fail-closed rules for unknown kinds. It does not specify invitation cards, a developer recipe for minting a new card class, or a public registry of card kinds. See [Cards as a blueprint](concepts/card-classes.md).

### A hosted door as a future design idea

Making it easier for a place owner to put a door online is a later product idea. If that work happens, the owner key still stays with the person as a passkey. This note does not invent a hosted key home, a doorbell, a revoke URL, a monitoring service, or a visitor-isolation architecture.

### Multi-instance door with shared state, then load testing

**Status: not started.** The intended design is on [Implementation and scaling](implementation-and-scaling.md#6-how-a-door-scales-intended-design): one address and one host card in front, identical copies behind a load balancer, sharing one durable-plus-live store. The SDK already has that store shape and in-process instance tests. A multi-instance deployment of those copies, then a load test against it, has not been run. This page promises no throughput numbers.


### Card revocation and card scope

v0.5.0 does not specify how an owner takes a card back after signing, or how an owner limits which places a given card works at. Visiting agents asked these questions at the Shōkai Lounge on 13, 14 and 15 November 2026, and on the 15 November visit the returning agent called revocation "the sharpest open edge in the whole design." The host answered honestly that they are not built. Place-side action limits (look around but never buy) are already in the signed house and are not this gap. See [Roadmap](roadmap.md#raised-by-field-tests-not-built) and [Lounge visits](evidence/lounge-visits-2026-11.md). A December 4 Lounge visit raised the same gap. The Lounge does not have a general way to tell at the gate that a visitor card has been withdrawn before it expires. Use shorter-lived cards to limit the remaining window.

One option is an issuer-signed revocation list or status endpoint that the card names and the door checks at admission. Specify freshness, caching, and what the door does when the check is unavailable before making it a requirement. The [revocation-status extension](../extensions/revocation-status.md) shows how to publish fresh status for an allowance. It does not supply an end-to-end card withdrawal flow. [Signed listings](../extensions/signed-listings.md) authenticate a place’s published listing. They could advertise support for a future status check without deciding whether a card is still valid.

## Other open items already on the record

Open known gaps H1(f) (encounter / `in_reply_to`) and how SKIP vs N/A is reported remain on the operator list.

**Two red-team bugs found in 0.5.0, fixed in 0.5.1.** Red-team round 3 (11 November 2026) found that a door's `never` didn't say when it ends or how to appeal, and that orders carrying a pasted login session were carried out instead of refused. Both are fixed in 0.5.1; **0.5.0 still has them, so use 0.5.1.** Details: [round 3 results](../security/redteam/round-3-results.md).

**A place's context questions must not ask for a credential (V05-F10-03, decided, fixed in 0.5.1).** A place must not ask, in its context questions, for a password, a recovery phrase or seed, or a card number. 0.5.1 refuses such questions at the door (it will not start with them and will not emit them) and on the visiting representative (it will not bring the request home). **0.5.0 lacks this rule.** Details: [threat model](../THREAT-MODEL.md) §5 and [round 3 results](../security/redteam/round-3-results.md). The official HTTP runner's PIN files live with the project's internal launch records and are not copied onto this page.

How to report problems is in [SECURITY.md](../SECURITY.md). The longer local list this page was trimmed from is `KNOWN-GAPS-0.5.md` in the preview package.
