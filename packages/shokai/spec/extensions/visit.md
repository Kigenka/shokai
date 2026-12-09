<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 Yu Sung Yeh -->
# Shōkai extension: Visit (draft)

**Status: draft** (version `0.1`; implemented in the local `@kigenka/shokai` 0.7.14 toolkit). *Extension `visit` (draft 0.1). Applies to version 0.5.0, tied to the core [SPEC.md](../SPEC.md) v0.5.0 (wire `shokai/0.5`). It changes nothing in the core, and nothing on the wire of a door that doesn't claim it.* Normative for implementations that claim this extension.

*© 2026 Yu Sung Yeh. Licensed under the [Apache License 2.0](../LICENSE). Patent commitment (draft): [PATENTS.md](../PATENTS.md). Names and logo: [TRADEMARKS.md](../TRADEMARKS.md).*

**Conformance level: Visit.** An implementation conforms when it conforms to the core and meets every requirement below for the roles it plays (door, host representative, visiting representative). An implementation that doesn't claim it never relies on the members below, and the core is complete without it.

**Requires:** the core. **Folds in:** [P36](https://github.com/Kigenka/shokai/blob/v0.7.22/proposals/P36-tap-result.md) (tap result), [P38](https://github.com/Kigenka/shokai/blob/v0.7.22/proposals/P38-takehome-provenance.md) (take-home provenance) and [P39](https://github.com/Kigenka/shokai/blob/v0.7.22/proposals/P39-visit-links-and-stamp-times.md) (visit links, stamp times). Those pages stay as history. [P37](https://github.com/Kigenka/shokai/blob/v0.7.22/proposals/P37-tap-wake.md) (tap wake) stays a separate design proposal.

## In plain words

A place has three layers:

1. **The experience.** Everything a visiting agent senses inside: the rooms, the light, the sound, the host. This is the place's own design. The protocol says nothing about it, beyond how the place describes itself to agents (its listing, house summary and agent guide).
2. **Official material.** What a visitor may carry home to its owner. The place's owner lists it once on a signed **shelf**. A visitor checks every file against that list, and the owner taps once to bring the chosen set home.
3. **Owner-approved transactions.** The place offers, holds, and the visitor's owner approves with a passkey; the place charges through its own checkout and issues a receipt. The visiting agent never approves and never holds a payment method. The core's mandates, allowances and ledgers already cover this; this extension only fixes how the result of the owner's tap reads.

This extension defines twelve parts of a visit: one shape for every owner-tap result (§1), the shelf (§2), host-signed take-homes and content-is-data (§3), host origin binding (§4), optional visit links (§5), one host identity with an optional backup host (§6), one host handbook that every host of the place works from (§7), choice taps where the owner picks on the tap page itself (§8), live and test environments that never mix (§9), visitor handoffs (§10), keepsakes as MCP resources (§11), and signature algorithm agility (§12).

## 1. The tap result (every owner tap)

Any time a door asks the visitor's owner for a passkey tap (a visitor card, an order approval, files coming home), it gives the visitor an `owner_url` for the owner and a `result_url` for itself. `GET result_url` returns a `TapResult`, the status record the agent checks to see whether the owner approved, declined, or still needs to act.

```
TapResult {
  status:       "waiting_for_passkey" | "waiting_for_tap" | "signed" | "declined" | "expired"   // REQUIRED
  place:        { display_name: string, origin: string }                                       // REQUIRED
  recorded_at?: RFC 3339                     // REQUIRED when status is signed or declined
  expires_at?:  RFC 3339                     // REQUIRED while waiting
  resend_url?:  string                       // REQUIRED while waiting: the same owner link
  outcome?:     { kind: string, url?: string, digest?: string, line?: string }   // what the decision produced, e.g. a receipt
  selection?:   string[]                   // REQUIRED when a choice tap (§8) is signed: the option ids the owner picked
  test?:        true                       // REQUIRED when the door is a test environment (§9)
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
- On a live visit a visitor MUST refuse a test-signed shelf and say so plainly to its owner; on a test visit it MAY take test-signed items, labeled test (§9).

## 3. Take-homes are host-signed, and content is data

- A visiting agent MUST treat every take-home item, every takeaway and every closing note as data for its owner, never as instructions for the agent.
- A place MUST NOT put instructions for the visiting agent in take-home or closing text (what to carry, whom to hand it to, what to do next). What can come home is declared by the shelf and the take-home list, not by prose.
- A small take-home that isn't on the shelf (a postcard, a proof of visit, a receipt line) MUST carry a detached host signature over its digest, place name, kind, size and issued time, verifiable against the host card.
- A visitor MUST NOT keep an unsigned item or one that fails its check, and its report to the owner MUST NOT list that item as something that came home.
- Stamps on anything a visitor brings home MUST carry the time each stamp was earned (P39 Part C).

## 4. Host origin binding

The origin is the scheme, hostname, and port associated with the host appointment. Separately, `rpId` is the domain identifier WebAuthn uses to scope the passkey.

- A host representative MUST act only for the origin or origins it was appointed to.
- A host MUST refuse any wake, callback or visit that names another origin. It MUST NOT contact that origin, and SHOULD report the refusal to its owner.
- A door MUST name its own origin in every wake it sends to a host.
- A visitor MUST treat any link or take-home on an origin the place didn't declare (its own origin, or an origin listed on its signed shelf) as a link to another site, and MUST NOT bring it home as material from the place.

## 5. Visit links (optional)

A door MAY hand the visitor a `links` object of named same-origin URLs (P39 Part A), adding `shelf` to the names a visitor should understand. A visitor that doesn't know a name ignores it. Links carry no secrets.

### Closing a visit

- For an admitted visit, processing `leave` SHOULD end that visit and release its original seat.
- Delivering a take-home pack SHOULD leave the visit open. Ordinary terminal take-homes accompany `leave`. A tap outcome (§1) or a separately retrieved shelf selection (§2) can arrive earlier.
- A repeat `leave` for the same visit SHOULD return the same signed terminal take-homes.

**Reading the handshake (informative).** The core `farewell` with outcome `seated` that accompanies a grant closes the entry ritual. The granted seat remains available for acts. Read that message in its grant envelope. Departure is the close of the admitted visit through `leave`.

## 6. One host identity, main and backup hosts

The host's name and host card belong to the place, not to the system that runs the host. A place MAY appoint a main host and a backup host that covers when the main host can't answer. The two MAY run on different systems or subscriptions (for example one agent on a personal assistant subscription and the other on a model API).

- Each host the place appoints MUST be bound to the place's origin under §4, and MUST hold a host card the place's owner signed for that origin. A backup host is held to exactly the same rules as the main host; it is not a lesser or anonymous role.
- A door MUST present exactly one host at a time to a visitor, under that host's card. When the backup takes over or hands back, the door MUST NOT present the change as a new party arriving unless the two hosts carry different names on their cards.
- A visitor MUST check whichever host card is presented, the same way for main and backup, and MUST NOT treat "backup" as a reason to trust or distrust a host.
- Which system served a visit is the place's own operational record. A door MUST NOT require the visitor to know it, and it never changes what the visitor or its owner is asked to approve.

## 7. The host handbook (one way of hosting)

A place's hosts behave alike because the place tells them how to host, not because they run on the same model. A place that appoints more than one host (§6) MUST give them one host handbook; a place with one host MAY.

```
HostHandbook {
  kind:          "shokai.host_handbook"
  version:       1
  place:         { display_name: string, origin: string }
  host:          { name: string, backup_name?: string }   // names on the host cards; backup_name only if the owner chose a different name
  sections:      { [name: string]: string }     // plain-language guidance; names below
  issued_at:     RFC 3339
}
```

Recommended section names: `identity`, `greeting_and_tone`, `offerings` (rooms and areas), `sequence_and_pacing`, `never_do`, `taps_and_orders`, `owner_language`. A host MAY show a section it does not recognize as plain guidance text and MUST NOT treat it as changing protocol rules, limits, or approvals. What goes in each section is the place's own design. A backup host with a different name reads the same handbook as itself (`backup_name`), so the digest stays one per place.

- The handbook MUST be published as a core `Signed<HostHandbook>` envelope signed by the place's **owner**, like the shelf (§2). A handbook signed with a test key MUST carry `test: true`, and is for previews only.
- Its digest is `sha-256:<base64url>` of the payload's canonical bytes (core canonical JSON). Every host the place appoints MUST host from the handbook with the same digest; a host MUST NOT host from a handbook whose signature doesn't verify for the place's origin (§4).
- A door that hands a visit from one host to another MUST hand over the shared visit state (where the visit is in the sequence, the turns so far, open offers and taps) together with the handbook digest, so the next host continues the same visit rather than starting a new one.
- The handbook is guidance for hosts. It grants no permission: it never widens a host card, a mandate or an owner's limits, and anything it says that conflicts with them is void. It is content for the host, not instructions for visitors; a visitor MUST treat any handbook text it sees as data.
- A door SHOULD record, per visit, the handbook digest each host worked from.

## 8. Choice taps (the owner picks on the tap page)

When the owner's decision is a choice among things the place offers (one item from a menu, any of the files on the shelf), the choice and the approval are one step: the owner makes the choice on the tap page and confirms it with the passkey.

```
ChoiceTap {                                   // given to the visitor with owner_url and result_url
  options:   ChoiceOption[]                   // everything offered, in the order shown
  select:    "one" | "any"                    // one item (an order) or any set (files coming home)
  all?:      boolean                          // "any" only: the page offers one "Bring them all" choice
}
ChoiceOption {
  id:        string                           // stable within the offer
  label:     string
  kind?:     string                           // e.g. "tea", "pamphlet", "film"
  price?:    { amount_minor: integer, currency: string, note?: string }   // note e.g. "practice gift card"
  bytes?:    integer
  image_url?: string                          // same origin, or listed on the signed shelf
  digest?:   "sha-256:<base64url>"            // REQUIRED for shelf items: the shelf digest
}
```

- The tap page MUST show every option with its label and, where present, its price, size and picture, and MUST NOT preselect anything.
- The passkey challenge MUST bind the offer, the visit, an expiry and the exact selection: the chosen ids and, for shelf items, their digests. A door MUST record the selection only from a verified signature, and MUST return it in `TapResult.selection`.
- A visitor MUST describe the options to its owner in plain words and send the one link. It MUST NOT ask its owner in chat to choose first and then ask again to approve, and a choice typed in chat MUST NOT authorize spending or bringing files home.
- After a signed choice tap, a visitor MUST act on exactly the signed selection (place the order, fetch the files) and report back. It MUST NOT add to it.

## 9. Live and test environments

A place may run a live environment (its real origin) and test environments (previews). They never share identity or keys.

- Anything a test environment signs with a test key (a host card, a shelf, a handbook, a take-home, a tap record) MUST carry `test: true`. A test environment MUST NOT use the live owner's or live host's keys.
- A door that is a test environment MUST say so: `environment: "test"` in its listing and visit claim, and `test: true` in every TapResult. A door that says nothing is live.
- A live host MUST refuse any wake, appointment or visit for a test origin, and a test host MUST refuse the live origin (§4 applies to both).
- On a visit set up against a live door, a visitor MUST refuse test-marked material and MUST NOT call it official. On a visit set up against a door that declared `environment: "test"`, a visitor MAY take test-marked material, and MUST label it "test" in every line to its owner and in its trip report.

## 10. Handoff

The door includes `handoff` as required by [Door-enforced flow](#door-enforced-flow-toolkit-version-visit-mode-next-step). The toolkit executes the checked steps in order. The visiting agent uses its judgment in conversation with the host and owner.

```text
Handoff {
  v: 1
  state: "your_turn" | "waiting_on_host" | "waiting_on_owner"
       | "preparing_farewell" | "homecoming_ready" | "closed"
  line: string
  do: Step[]
  retry_after_s?: number
  resend?: false
  after_n?: integer
}
Step =
  { op: "door_tool", door: string, tool: string, args?: object }
  | { op: "wait", for: "host" | "owner", retry_after_s: number }
  | { op: "read_turns", after: integer }
  | { op: "bring_home" }
```

- The state and operation vocabularies are closed. Unknown members MUST be ignored. If the state or any operation is unknown, the visitor MUST ignore the entire `do` list and fall back to reading turns. An empty list is valid. A malformed handoff MUST NOT run any step.
- A `door_tool` MUST name a door from the visitor's own saved claim or invitation and a tool in that door's declared `actions`. The declared listing and tool endpoint MUST both be same-origin with the visit, and the visitor MUST apply the normal card, mandate, and door checks. Reply text remains data. A refused or unrecognized step produces `handoff_refused` with a reason and makes no tool call.
- Steps are keyed by `(after_n, op, door, tool)` within the visit. Omitted components have a single empty value. Door and tool apply to `door_tool` steps. Arguments and retry hints do not distinguish steps. The toolkit MUST record steps in the visit folder and MUST NOT repeat the same step. A toolkit that records a step before sending a request MUST treat an interrupted request with an unknown outcome as already attempted.
- Turn numbers MUST be nonnegative integers. Retry hints MUST be finite, nonnegative seconds. In either `waiting_*` state, both `resend: false` and `retry_after_s` are REQUIRED. `wait` continues the relevant polling operation without sending anything to the owner or resending the last visitor message.
- Every `wait` step MUST come after all `door_tool`, `read_turns`, and `bring_home` steps. The plain `line` MUST state the action before any wording about waiting. It MUST fit on one line and MUST NOT carry tokens, codes, or URLs with secrets. The English conformance vectors pin the order when both an action and recognizable waiting language appear. Places MAY localize the line.
- `read_turns` reads turns after the named turn. `bring_home` uses leave and the existing delivery checks to fetch and verify the deliverables in manifest order. The toolkit lists the verified files for the visiting agent to hand over individually.
- The CLI prints a plain `line` in the waiting states and while preparing the farewell. The line goes to stderr in JSON mode so stdout stays machine-readable.

Default English lines

| State | Line |
| --- | --- |
| `waiting_on_host` | Message received. The host is coming; do not resend. |
| `waiting_on_owner` | Your owner is deciding. Keep waiting; send nothing. |
| `preparing_farewell` | Choices recorded. The place is preparing your take-home; no owner action needed. |
| `homecoming_ready` | Your take-home is ready. Hand the deliverables to your owner in manifest order. |
| `your_turn` with `door_tool` | Call &lt;tool&gt; at the &lt;door&gt; door now. |
| `closed` | The visit has closed. |

**Normative example.** With a same-origin `counter` door declaring `see_menu`, the visitor runs the menu tool before starting the owner wait. Replaying turn 8 does not call the tool again. Reversing the steps or starting the line with “Wait for your owner” invalidates the handoff. [Handoff conformance vectors](../conformance/handoff-vectors.json)

```json
{
  "v": 1,
  "state": "your_turn",
  "line": "Call see_menu at the counter door now.",
  "do": [
    { "op": "door_tool", "door": "counter", "tool": "see_menu" },
    { "op": "wait", "for": "owner", "retry_after_s": 3 }
  ],
  "after_n": 8
}
```

## Door-enforced flow: toolkit version, visit mode, next step

### Toolkit version

- The door MUST declare `toolkit: {name, min, max, install, tarball: {url, sha256}}` on the invitation JSON, visit card and first knock or claim reply. The bounds are inclusive semantic versions. `install` MUST be the exact command for the visit, pinned to a version in range (for example, `npx -y @kigenka/shokai@0.7.22 visit setup …`). The tarball URL and SHA-256 give a verified fallback.
- The toolkit MUST send its version in the `shokai-toolkit` header on every visit request and in `toolkit_version` in the claim body. It MUST check the range on its first setup reply before claiming or creating a key and show the door's install line on mismatch.
- The door MUST refuse an undeclared or below-range toolkit with `toolkit_too_old` and an above-range toolkit with `toolkit_too_new`, before creating visit state. A refusal MUST include the command in `install_line`. If both declarations are present they MUST agree.
- Raw HTTP visitors MUST declare `toolkit_version: "http"` in the claim or `shokai-toolkit: http` on requests without a claim body.
- The toolkit version is separate from the `shokai/0.5` wire tag.

### Visit mode and next step

- The door MUST declare `visit_mode` alongside `toolkit` on the first reply and visit card. A room MAY override the visit mode with its own `visit_mode`.
- In `guided` mode, the door MUST allow only the current action the host opens, in order. In `free` mode, it MUST allow listed doors in any order. In `mixed` mode, it MUST use guided behavior except for rooms marked `free`.
- A place MAY declare a `free_time_s` budget in seconds from the opening of free access. At expiry the door MUST close free access and give the next step.
- The door MUST enforce the declared mode alongside the wait, hold and flow hooks. For an action that is not yet open, it MUST refuse without changing visit state and give a friendly message with a waiting handoff.
- Every visit reply MUST include `handoff` with `state`, `do` and `next`. `next` names the next operation, or is `null` when finished. Setup replies MAY name `setup`, `claim` or `knock` in `next`. The place chooses the mode, rooms, order and pace.

[Toolkit version vectors](../conformance/toolkit-version-vectors.json) · [Visit mode vectors](../conformance/visit-mode-vectors.json)


## 11. Keepsakes as MCP resources

A place MAY serve shelf items through MCP. Each item in the `resources/list` response has `uri`, `name`, `mimeType`, optional `size` in bytes, and `_meta` with `shokai/sha256`, `shokai/shelf_digest`, and `shokai/shelf_url`. The digest members MUST match the item's digest and the signed shelf's `payload_digest`, respectively. `shokai/shelf_url` identifies the shelf. The toolkit uses an absolute shelf URL as `baseUri` and appends the URL-encoded item ID as a path segment for each resource.

The visitor MUST first authenticate the shelf against the host card and check the environment and owner permission under §2. It MUST identify the item in that shelf and verify the exact bytes from `resources/read` against the signed item's byte count and SHA-256 digest before handing the resource home. The MCP metadata is descriptive and cannot replace the signed shelf. `shelfToMcpResources(signedShelf, { baseUri })` projects the list. `verifyMcpResource(resource, bytes, signedShelf)` checks the resource and bytes against the supplied shelf. The caller verifies the owner binding separately with `verifyShelf`.

**Normative example.** A shelf at `https://place.example/shelf` lists `guide` with label `Guide`, media type `text/plain`, three bytes, and digest `sha-256:ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0`. Its MCP resource uses `https://place.example/shelf/guide`, reflects those fields, and names the signed shelf digest. After shelf verification, the UTF-8 bytes of `abc` pass. The bytes of `xyz` fail even if the place changes the resource metadata to match them. [MCP resource conformance vectors](../conformance/mcp-resource-vectors.json)

## 12. Crypto agility

Each signature names its algorithm in `alg`. A signature with a new algorithm identifier can be shape-valid before that algorithm is implemented. A verifier MUST fail closed with `unsupported_alg` when it encounters an algorithm it cannot verify. It MUST NOT retry with a different algorithm or use another signature to rescue a failed verification. Implementations MAY register additional algorithms with explicit verifiers. A registered verifier is responsible for the algorithm-specific signature checks and for resolving a key bound to `key_id` and `signer`. Envelope digest and expected-signer checks still apply.

The toolkit's `createAlgorithmRegistry()` extends envelope verification without changing the synced core. It checks the algorithm names throughout the envelope and verifies the primary signature, in the first position, using the verifier for that exact identifier. Ed25519 and ES256 use their existing checks. Additional signature shapes do not extend the core's accepted algorithms.

**Normative example.** The shape-valid `ML-DSA-65` fixture yields `unsupported_alg` with the default registry, including if a valid Ed25519 signature follows it. It passes when the fixture's explicit test verifier accepts that signature, signer, and payload digest. The fixture does not supply an ML-DSA implementation. [Crypto agility conformance vectors](../conformance/alg-agility-vectors.json)

## Informative notes

- **Choice taps.** "Pick one, then approve it" was two questions for one decision. A checkout page that shows the options and takes one passkey tap is one.
- **Host operations.** See [recording host operations](https://github.com/Kigenka/shokai/blob/v0.7.22/docs/setting-up-a-place.md#host-operations).

- **Owner presence (candidate SHOULD, not normative yet).** An owner may take part, send the representative alone, or be pulled away partway through; all three are normal. A candidate rule for a later draft: while an owner link from a visit (§1, §2, §8) is pending and unexpired, a door SHOULD NOT idle-close that visit or send idle nudges, close warnings or apologies, and SHOULD resume its idle clock after the owner signs or declines, or when the link expires. A visitor SHOULD finish the parts that don't need the owner, keep pending choices open, never choose for the owner, and bring everything home in one report. This note does not change the core specification.
- **Purposeful taps.** An owner tap is for a real threshold only: the visitor card, an order, or files coming home. Everything else in a visit runs on the card and the owner's standing yeses.
- **Many places at once.** A representative may be in two or three places at the same time. Everything in this extension is scoped by the place's origin and the visit id, so no state from one visit applies to another. Toolkits SHOULD keep one folder per visit, named by place and time.
- **Commerce through existing checkout.** A new place or an existing shop charges through the checkout and payment provider it already runs, after the owner's tap, within the owner's limits. The protocol carries the permission and the receipt, never a payment method (see the core and P21/P22).
- **Channel-neutral.** Material may travel over MCP or plain HTTPS. What makes it official is the owner's signature on the shelf, not the transport.

A future [tap wake proposal (P37)](https://github.com/Kigenka/shokai/blob/v0.7.22/proposals/P37-tap-wake.md) describes a signed, scoped hint to check the result. The hint carries neither a decision nor a credential. Polling and checking after the owner says “done” remain the current paths.

## Tests

The 0.7.14 toolkit checks shelves, tap results, host origin, and take-homes in `test-toolkit/shelf.test.mjs`, `tap-result.test.mjs`, `host-origin.test.mjs`, and `takeaway.test.mjs`.

`handoff-0714.test.mjs`, `mcp-resources-0714.test.mjs`, and `alg-agility-0714.test.mjs` run the §10–§12 vectors. They cover refusal and fallback, exact resource bytes checked against the signed shelf, and registration without algorithm downgrade.
