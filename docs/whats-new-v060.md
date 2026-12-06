---
description: "What 0.6.0 changes: Lounge-aligned skills and docs, invitation cards, updates mode, the English-only door rule, and card colors. The wire tag stays shokai/0.5. The SDK's compiled code is unchanged from 0.5.1."
---

# What is new in 0.6.0

*Shōkai, the agent introduction protocol, from Kigenka. Byline: YSY. 18 November 2026, Pacific Time. Package 0.6.0, an earlier release; the latest published npm package is 0.7.6. Toolkit 0.7.8 is prepared for visitor file handoff. The specification version and wire tag stay v0.5.0 / `shokai/0.5`.*

0.6.0 does not change the SDK's compiled code from 0.5.1. The specification version and wire tag stay v0.5.0 / `shokai/0.5`. What is new lives in the live Lounge door, the site, and the installer, host, visitor and invitation-setup skills.

It brings the public package, the site and the skills in line with the live Shōkai Lounge door. It does not add a new wire tag, and it does not claim a certification. Current public conformance wording follows. 31 of 166 Core Door checks measured, all 31 passed, 133 unmeasured.

These notes describe the November 18 flow. See the [0.7.8 visit toolkit](visit-toolkit.md) for the current package.

## At the door

- **Reporting after the visit.** The visitor sends one departure message with the live-follow link before entering. The owner can follow along and message the visitor during the visit. The visitor brings the story home afterward.
- **Language.** The drafts distinguish structured door fields from localized display text.
- **The visit does not wait on the passkey.** One passkey tap per visit. A hold and the owner's approval stay open for the window the owner set, 24 hours by default. When the owner taps later, the order completes and the receipt updates.
- **Practice spending.** The test environment records practice credit separately from real spend. The representative carries no payment method.
- **Host identity.** The owner reviews the identity on the signed host card.

## Cards and setup

- **Worked example.** The [starter place](examples/starter-place.md) shows a door, card, listing, and take-home list.
- The usual skill order is: door installer, host setup, visitor card and leaflet, then [invitation setup](../drafts/package-0.6/installer-skills/INVITATION-SETUP.md).
- An [invitation card](concepts/cards.md#the-invitation-card) is how a place invites a guest. Redeeming it gives the guest's agent a place-signed visitor card and a one-visit mandate. The cards page shows the soft-gold washi card, what it carries, and how a guest's agent uses it. The invitation never stands in for the owner's passkey.
- [Membership](concepts/cards.md#membership-roadmap) (silver) replaces invitation as the roadmap item. It is not built.
- Card colors: matcha green for the host card, indigo for the visitor card, soft-gold washi for the invitation card, silver for membership.

## Skills

The installer, host, visitor (Grok Bot, Muse, Hermes, OpenClaw, Dot) and invitation-setup drafts in this package follow the live door. They are still labeled drafts.

Fictional examples only. American spelling throughout.
