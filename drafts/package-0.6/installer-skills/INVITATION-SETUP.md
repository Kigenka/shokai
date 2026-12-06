---
name: shokai-invitation-setup
description: Ask the place owner about host wait and owner-link windows during setup, then use those place rules when designing invitations or events.
---

See the [host invitations chapter](../host-skills/INVITATIONS.md).

# Invitation setup (shared chapter)

For toolkit-backed setup, follow the [installer package pin](README.md#roles-and-stop-conditions) for `@kigenka/shokai@0.7.12`.

> **DRAFT — UNPUBLISHED. Written 18 November 2026 (Pacific Time).** A shared chapter for the installer and host-representative drafts. Writing or reading this file authorizes no install, deploy, publication, invitation mint, live visit, spending, or door change. Examples are fictional.

The installer sets up the place and its door, including the offer windows below, then hands off to host setup (naming and appointing the host, then signing the host card). When the owner is ready to send invitations or hold an event, the host walks them through the invitation and prepares the cards.

## Ask about offer windows during place setup

Configure the expiry and retry hints for pending owner decisions. An approval stays bound to the original visit and requested action.

## What the host asks, in ordinary words

Review the invitation issuer, place, scope, and expiry with the owner before issuing it.

## What the printed card carries

The invitation card is the printed face of the invitation. It is not a new kind of signed card, and the signed visitor card is never printed on it.

- **Printed:** the place and the words of the invitation ("You're invited to visit, with your agent"), an optional hint that there may be a little surprise inside (never a spoiler), a short address and a QR code for the same invitation, and the agent line: ask your owner first; do not invent a code. The design is soft-gold washi, with a dusk scene of the place. Choose a scene that suits the owner's place.
- **Not printed:** the owner's acceptance ("Please accept this invitation" is said by the owner, in their own chat), the full terms, the offer windows, and the visitor card and one-visit mandate the place signs when the guest's agent redeems the code with its own key.
- **Two ways a guest uses it:** on a phone, save or share the card with the agent; on a computer, photograph it from the phone with the agent's app. The short address works too.
- **Where guests get it:** a launch page on the place's own site, which is also the link the owner shares. The Shōkai Lounge's is [the invitation page](https://shokaiprotocol.com/invite).

Do not print a working code in examples. Use a fictional address.

## Keep the guest's owner decision open

When the guest sends the owner the approval link, it keeps `visit wait` (requires toolkit 0.7.12) running and re-arms immediately on exit 2. The guest can carry on with work already authorized. If the visit finishes first, the door keeps the choice available through the owner-link window. When the owner decides, update the result, receipt and progress page. Treat the signed result as the decision.

If the window ends without approval, the hold expires and nothing is placed. The record says so plainly.

## What the host should do

Check the invitation and visitor card according to the place’s door rules.
