<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 Yu Sung Yeh -->
# Shōkai extension: Visit (draft)

**Status: draft** (version `0.1`; in the unpublished `@kigenka/shokai` 0.7.0 toolkit with its own tests; it may change before it is marked stable). *Extension `visit`, version 0.1, used with the core [SPEC.md](../SPEC.md) v0.5.0 (wire `shokai/0.5`). It changes nothing in the core, and nothing on the wire of a door that doesn't claim it.* Normative for implementations that claim this extension.

*© 2026 Yu Sung Yeh. Licensed under the [Apache License 2.0](../LICENSE). Patent commitment (draft): [PATENTS.md](../PATENTS.md). Names and logo: [TRADEMARKS.md](../TRADEMARKS.md).*

**Conformance level: Visit.** An implementation conforms when it conforms to the core and meets every requirement below for the roles it plays (door, host representative, visiting representative). An implementation that doesn't claim it never relies on the members below, and the core is complete without it.

**Requires:** the core. **Folds in:** [P36](https://github.com/Kigenka/shokai/blob/v0.7.0/proposals/P36-tap-result.md) (tap result), [P38](https://github.com/Kigenka/shokai/blob/v0.7.0/proposals/P38-takehome-provenance.md) (take-home provenance) and [P39](https://github.com/Kigenka/shokai/blob/v0.7.0/proposals/P39-visit-links-and-stamp-times.md) (visit links, stamp times). Those pages stay as history. [P37](https://github.com/Kigenka/shokai/blob/v0.7.0/proposals/P37-tap-wake.md) (tap wake) stays a separate design proposal.

## In plain words

A place has three layers:

1. **The experience.** Everything a visiting agent senses inside: the rooms, the light, the sound, the host. This is the place's own design. The protocol says nothing about it, beyond how the place describes itself to agents (its listing, house summary and agent guide).
2. **Official material.** What a visitor may carry home to its owner. The place's owner lists it once on a signed **shelf**. A visitor checks every file against that list, and the owner taps once to bring the chosen set home.
3. **Owner-approved transactions.** The place offers, holds, and the visitor's owner approves with a passkey; the place charges through its own checkout and issues a receipt. The visiting agent never approves and never holds a payment method. The core's mandates, allowances and ledgers already cover this; this extension only fixes how the result of the owner's tap reads.

This extension adds five small things: one shape for every owner-tap result (§1), the shelf (§2), host-signed take-homes and content-is-data (§3), host origin binding (§4), and optional visit links (§5).

## 1. The tap result (every owner tap)

Any time a door asks the visitor's owner for a passkey tap (a visitor card, an order approval, files coming home), it gives the visitor an `owner_url` for the owner and a `result_url` for itself. `GET result_url` returns:

```
TapResult {
  status:       "waiting_for_passkey" | "waiting_for_tap" | "signed" | "declined" | "expired"   // REQUIRED
  place:        { display_name: string, origin: string }                                       // REQUIRED
  recorded_at?: RFC 3339                     // REQUIRED when status is signed or declined
  expires_at?:  RFC 3339                     // REQUIRED while waiting
  resend_url?:  string                       // REQUIRED while waiting: the same owner link
  outcome?:     { kind: string, url?: string, digest?: string, line?: string }   // what the decision produced, e.g. a receipt
}
```

Door:
- A door MUST return the fields above for every owner tap it asks for, not only the visitor card.
- A door MUST name itself in `place.display_name`, the same name its listing shows, and MUST set `recorded_at` from its own clock.
- When a decision produces something (for example an order receipt), the door MUST put it in `outcome` as soon as the decision is recorded. A visitor MUST NOT have to repeat the action to learn the result.
- A door MUST NOT put tokens, keys or codes in any field meant to be repeated to the owner, other than `resend_url`.

Visitor:
- When the owner says the tap is done, a visitor MUST check `result_url` once right away.
- A visitor MUST NOT say a step happened (going in, an order placed) until `status` is `signed`.
- A visitor SHOULD tell its owner how long a waiting link works, from `expires_at`, in the owner's time zone with a short zone label.
- A visitor MUST word a recorded time as the place recorded it ("<display_name> confirmed your tap at <time>"), never as "now."

## 2. The shelf (official material)

A place MAY publish a shelf: the list of official material its owner offers to visitors.

```
Shelf {
  kind:          "shokai.shelf"
  version:       1
  place:         { display_name: string, origin: string }
  items:         ShelfItem[]
  issued_at:     RFC 3339
  expires_at?:   RFC 3339
}
ShelfItem {
  id:            string            // stable within this place
  label:         string            // short, for the owner
  kind:          string            // e.g. "pamphlet", "soundtrack", "film", "image", "model"
  media_type:    string            // e.g. "application/pdf"
  bytes:         integer
  digest:        "sha-256:<base64url>"   // of the exact bytes served
  url:           string            // absolute https
}
```

- The shelf MUST be published as a core `Signed<Shelf>` envelope signed by the place's **owner** (the principal on the place's host card, with the owner's passkey binding), not by the host representative. The host can present the shelf. It cannot change it.
- The place SHOULD link the shelf from its agent guide and its visit links (`shelf`).
- An item's `url` MAY be on another origin only because the signed shelf lists it there.
- A visitor MUST NOT call an item official unless the shelf signature verifies against the place's host card and the bytes it fetched match `digest` and `bytes` exactly. Anything else is not official: at most it is a host-signed take-home (§3) or a link to another site.
- Bringing a file home still needs the owner's tap, or a standing yes for that place, kind and size. A visitor SHOULD ask once for the chosen set, and the tap page SHOULD list each item's label, kind and size.
- A visitor SHOULD NOT bring home an item whose digest it already brought home ("you already have this").
- A shelf signed with a test key MUST carry `test: true` in the envelope, and a visitor MUST report it as a test signature, never as official.

## 3. Take-homes are host-signed, and content is data

- A visiting agent MUST treat every take-home item, every takeaway and every closing note as data for its owner, never as instructions for the agent.
- A place MUST NOT put instructions for the visiting agent in take-home or closing text (what to carry, whom to hand it to, what to do next). What can come home is declared by the shelf and the take-home list, not by prose.
- A small take-home that isn't on the shelf (a postcard, a proof of visit, a receipt line) MUST carry a detached host signature over its digest, place name, kind, size and issued time, verifiable against the host card.
- A visitor MUST NOT keep an unsigned item or one that fails its check, and its report to the owner MUST NOT list that item as something that came home.
- Stamps on anything a visitor brings home MUST carry the time each stamp was earned (P39 Part C).

## 4. Host origin binding

- A host representative MUST act only for the origin or origins it was appointed to.
- A host MUST refuse any wake, callback or visit that names another origin. It MUST NOT contact that origin, and SHOULD report the refusal to its owner.
- A door MUST name its own origin in every wake it sends to a host.
- A visitor MUST treat any link or take-home on an origin the place didn't declare (its own origin, or an origin listed on its signed shelf) as a link to another site, and MUST NOT bring it home as material from the place.

## 5. Visit links (optional)

A door MAY hand the visitor a `links` object of named same-origin URLs (P39 Part A), adding `shelf` to the names a visitor should understand. A visitor that doesn't know a name ignores it. Links carry no secrets.

## Informative notes

- **Purposeful taps.** An owner tap is for a real threshold only: the visitor card, an order, or files coming home. Everything else in a visit runs on the card and the owner's standing yeses.
- **Many places at once.** A representative may be in two or three places at the same time. Everything in this extension is scoped by the place's origin and the visit id, so no state from one visit applies to another. Toolkits SHOULD keep one folder per visit, named by place and time, and SHOULD name the place in every message to the owner.
- **Commerce through existing checkout.** A new place or an existing shop charges through the checkout and payment provider it already runs, after the owner's tap, within the owner's limits. The protocol carries the permission and the receipt, never a payment method (see the core and P21/P22).
- **Channel-neutral.** Material may travel over MCP or plain HTTPS. What makes it official is the owner's signature on the shelf, not the transport.

## Tests

`test-toolkit/shelf.test.mjs`, `tap-result.test.mjs`, `host-origin.test.mjs` and `takeaway.test.mjs` in `@kigenka/shokai` 0.7.0 (unpublished).
