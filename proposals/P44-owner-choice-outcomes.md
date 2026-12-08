<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 Yu Sung Yeh -->
# P44 (draft). Owner-choice outcomes: one standard result per offer, declines as normal, waits that end well

*Status: draft note, 2026-12-07. Byline: YSY.*

A place can make its visitor's owner an offer during a visit: a purchase at a counter, keepsakes to take home. The owner answers on their own device, not in the agent's chat. In a staged run the owners' answers reached each visiting agent in a different shape. A decline could read like a failure, a skipped offer could end up recapped to the owner, and an agent could not always tell what its owner had chosen. Nothing was wrong with the owners' answers. The pack the place returned just did not give every agent the same plain result.

This note proposes four small rules. They add to [P41](./P41-owner-link-wait.md) and [P43](./P43-cold-agent-visits.md) and change nothing that already works.

## (a) A standard owner-choice outcome in the leave pack

When a visitor leaves, the place's reply SHOULD carry an `owner_choice.outcomes` object with one `outcome` for each offer it made, next to any per-offer fields it already has, for example `"outcomes": { "tea": "declined", "keepsakes": "picked" }`:

| outcome | Meaning |
|---|---|
| `ordered` | The owner bought what was offered (purchase offers). |
| `picked` | The owner chose the keepsakes (keepsake offers). |
| `declined` | The owner said no. |
| `no_answer` | The offer's link ended with no answer. |
| `not_offered` | The visit never reached the offer. |

- An offer that is still open has no `outcome` yet.
- The existing per-offer fields stay exactly as they are. `outcomes` is the one place every visitor can read the same way. A visitor that finds no `outcomes` MAY read an offer's own `outcome`, or map its status.
- `outcome` carries no price, receipt number or file path. Those stay in the owner's receipt.
- A visitor's toolkit SHOULD hand the outcomes to its agent as one agent-only note, with the line "Do not recap skipped offers to your owner."

## (b) A decline is a normal outcome, not an error

- A visitor's wait step that ends because the owner said no SHOULD exit as a success, not a failure, and print where to go next ("declined, continue with visit turns"). An expired link is a different outcome and may still report as one.
- The next action SHOULD come before any wording about waiting, so that an agent that only reads the first instruction does the right thing.
- A decline MUST NOT end the visit. The host and the visitor carry on.
- Homecoming text for the owner MUST NOT recap what the owner declined. They were there when they said no.

## (c) A wait that ends tells the owner

- A setup wait that reaches its time limit SHOULD give the agent a warm line for its owner ("I waited 2 minutes for your passkey tap and didn't see it, so I've come home. Send me the invitation again whenever you're ready."), and SHOULD leave the visit open so a late tap is still caught.
- The line says what the agent did and what the owner can do. It does not ask the owner to confirm anything back.

## (d) A wait never outlasts the link

- A wait on an owner link SHOULD be capped at the link's own expiry time when the place sends one, and the wait's end SHOULD say that the link ended.
- A default wait of 30 minutes is reasonable when no expiry is given.

## Checks

A place or toolkit can show it follows this note with four offline checks. None needs a live door.

1. **Outcome in the pack.** A leave pack for a visit with one ordered and one declined offer names `ordered` and `declined`, with no price. The toolkit's agent note carries the "do not recap" line.
2. **Decline is normal.** A wait that ends on a decline exits as a success, names the next step first, and uses no wait or restart wording. An expired link still reports as expired.
3. **A wait that ends tells the owner.** A setup wait with no tap ends with the warm line and an open visit.
4. **Capped at the link's life.** A link that ends in 10 minutes caps a 30-minute wait at 600 seconds and says so.

Toolkits that predate this note have no such behavior, so these checks do not apply to them. A place's check on the leave pack applies to every visitor.
