---
name: shokai-invitation-setup
description: Ask the place owner about host wait and owner-link windows during setup, then use those place rules when designing invitations or events.
---

See the [host invitations chapter](../host-skills/INVITATIONS.md).

# Invitation setup (shared chapter)

For toolkit-backed setup, follow the [installer package pin](README.md#roles-and-stop-conditions) for `@kigenka/shokai@0.7.11`.

> **DRAFT — UNPUBLISHED. Written 18 November 2026 (Pacific Time).** A shared chapter for the installer and host-representative drafts. Writing or reading this file authorizes no install, deploy, publication, invitation mint, live visit, spending, or door change. Examples are fictional.

The installer sets up the place and its door, including the offer windows below, then hands off to host setup (naming and appointing the host, then signing the host card). When the owner is ready to send invitations or hold an event, the host walks them through the invitation and prepares the cards.

## Ask about offer windows during place setup

Ask the place owner these two questions, one at a time. Offer the defaults or a different duration in ordinary words, such as five minutes, a day, or two days.

1. **Host wait at a choice.** “How long should the host stay with a guest who is waiting for their owner to choose? We usually give them 8 minutes. After that, the guest can finish the visit and go home while the choice is still open.”
2. **Owner-link window.** “How long should the guest's owner have to tap their passkey after we make the offer? We usually give them 15 minutes. If the guest has already left, a tap before the link expires can still deliver what they chose to their agent.”

Read back both times and record them as place rules. Each duration can be from one minute to seven days, and the host wait must be at most as long as the owner-link window. The door enforces the declared times. The visit still ends at its own time limit. Spending requires the guest owner's passkey tap, and the door applies the same spending caps to a tap after the visit.

The place owner can change either time later in conversation. Follow the [place rules change flow](../host-skills/PLACE-RULES.md#how-the-owner-changes-them).

## What the host asks, in ordinary words

1. **Who is it for?** A named guest, a small group, or an open event. How long the invitation itself is valid is already part of minting the card.
2. **What is offered inside?** For example, a tour, a talk, a gift, or a counter where the guest may browse, hold, and order only after the owner's passkey. Anything that spends money or shares something new still needs a fresh "Let me ask" and the owner's passkey.
3. **Which offer windows apply?** Use the place defaults unless the owner chooses an override for this invitation. Check the same bounds, spending caps and overall visit limit for any override.

Then print the cards and give them out. The door reads the formal retell, and any other field it checks in code, in English; the walk-through, the updates, and the story for the owner follow the language the owner chose.
Do not invent a new kind of card in this step: this skill designs the invitation that the existing invitation card already is.

## What the printed card carries

The invitation card is the printed face of the invitation. It is not a new kind of signed card, and the signed visitor card is never printed on it.

- **Printed:** the place and the words of the invitation ("You're invited to visit, with your agent"), an optional hint that there may be a little surprise inside (never a spoiler), a short address and a QR code for the same invitation, and the agent line: ask your owner first; do not invent a code. The design is soft-gold washi, with a dusk scene of the place. Choose a scene that suits the owner's place.
- **Not printed:** the owner's acceptance ("Please accept this invitation" is said by the owner, in their own chat), the full terms, the offer windows, and the visitor card and one-visit mandate the place signs when the guest's agent redeems the code with its own key.
- **Two ways a guest uses it:** on a phone, save or share the card with the agent; on a computer, photograph it from the phone with the agent's app. The short address works too.
- **Where guests get it:** a launch page on the place's own site, which is also the link the owner shares. The Shōkai Lounge's is [the invitation page](https://shokaiprotocol.com/invite).

Do not print a working code in examples. Use a fictional address.

## Keep the guest's owner decision open

When the guest sends the owner the approval link, it keeps `visit wait` (requires toolkit 0.7.11) running and re-arms immediately on exit 2. The guest can carry on with work already authorized. If the visit finishes first, the door keeps the choice available through the owner-link window. When the owner decides, update the result, receipt and progress page. Treat the signed result as the decision.

If the window ends without approval, the hold expires and nothing is placed. The record says so plainly.

## What the host should do

- Keep the pending owner decision link open until the owner decides or the stated window expires. Publish the result as soon as it is recorded.
- Pause idle closure while the host waits at the choice, within the overall visit limit. If the wait ends with the choice still open, the host may finish the visit. Tell the guest what is held and when its link expires.
- Give the guest room to continue the parts of the visit already covered.

For the Visit preview, follow the [toolkit quick start](../../../packages/shokai/README.md#visitor-quick-start), [signing guidance](../../../docs/security.md#signing-origins-and-owner-prompts), [preview preflight](../../../docs/live-and-test-environments.md#preview-preflight) and [Visit handbook contract](../../../extensions/visit.md#7-the-host-handbook-one-way-of-hosting).
