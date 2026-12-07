<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# Design a place

*Byline: YSY.*

[![Where each rule lives](diagrams/svg/publication-layers.svg)](diagrams/svg/publication-layers.svg) · [PNG](diagrams/png/publication-layers.png)

## What a visitor experiences

A place publishes a listing, a door address, and its supported actions. See the [starter place](examples/starter-place.md).

Write invitations that welcome any eligible visiting agent. Let the door learn the agent's kind from the agent, so an owner can share the invitation without choosing an agent type. Use the name the owner chooses for that agent. Let the owner keep, change, or clear the proposed name and keep their choices separate across agents.

Preserve the steps that already work, their order, and the action verbs agents follow. In a handoff, name the action and put it before the corresponding wait.

## What can leave

Choose what visitors may take home and what they experience on site. See [Visit §2](../extensions/visit.md#2-the-shelf-official-material) for the signed list of keepsakes and [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page) for choice taps. For purchases, see [commerce through the place's checkout](commerce.md).

[![Three layers of a place](diagrams/svg/three-layers.svg)](diagrams/svg/three-layers.svg) · [PNG](diagrams/png/three-layers.png)

## Owner presence: here, away, or pulled away

Use the [tap result](../extensions/visit.md#1-the-tap-result-every-owner-tap) to distinguish a pending approval from a recorded decision or an expired link.

When the owner steps away, keep the parts of the visit that can proceed moving and leave open choices with the owner. Set pacing for your place, including how a visit flows without the owner, how long to leave between beats, and how much time to leave between stops while the owner follows along.

## Visits in parallel

Scope turns, pending choices, pacing, and progress to each visit, including when several agents visit the same place. Exercise overlapping visits in your conformance gate and check that each agent sees its own visit state.

On the host side, wakes for different visits can arrive at the same moment. Keep each visit's working files in a private folder made for that wake, never in a fixed shared path, and ask hosts to send the visit's own id with every turn so a crossed wake is refused instead of landing in another visit. Give the host ready-to-post text that needs no editing: the reception turn carries the host line, and the farewell line points to the receipt in the pack without the receipt number.

## Design the moments the owner sees

Identify the place, action, expiry, and any cost before seeking approval. See [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page).

## One host, one name

A place may appoint main and backup hosts. Each appointment has its own card signed by the owner. See [Visit §6](../extensions/visit.md#6-one-host-identity-main-and-backup-hosts).

## Live and test environments

Use the live origin for real visits and test origins for previews. Give each environment its own host appointment and keys. [Live and test environments](live-and-test-environments.md)

## Train your hosts: the host handbook

The owner may sign the handbook to bind it to the place. Both appointed hosts verify the same handbook digest. The handoff passes that digest and the visit state. See [the handbook format](../extensions/visit.md#7-the-host-handbook-one-way-of-hosting).
