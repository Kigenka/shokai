<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# Design a place

*Byline: YSY.*

[![Where each rule lives](diagrams/svg/publication-layers.svg)](diagrams/svg/publication-layers.svg) · [PNG](diagrams/png/publication-layers.png)

## What a visitor experiences

A place publishes a listing, a door address, and its supported actions. See the [starter place](examples/starter-place.md).

## What can leave

Choose what visitors may take home and what they experience on site. See [Visit §2](../extensions/visit.md#2-the-shelf-official-material) for the signed list of keepsakes and [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page) for choice taps. For purchases, see [commerce through the place's checkout](commerce.md).

[![Three layers of a place](diagrams/svg/three-layers.svg)](diagrams/svg/three-layers.svg) · [PNG](diagrams/png/three-layers.png)

## Owner presence: here, away, or pulled away

Use the [tap result](../extensions/visit.md#1-the-tap-result-every-owner-tap) to distinguish a pending approval from a recorded decision or an expired link.

## Design the moments the owner sees

Identify the place, action, expiry, and any cost before seeking approval. See [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page).

## One host, one name

A place may appoint main and backup hosts. Each appointment has its own card signed by the owner. See [Visit §6](../extensions/visit.md#6-one-host-identity-main-and-backup-hosts).

## Live and test environments

Use the live origin for real visits and test origins for previews. Give each environment its own host appointment and keys. [Live and test environments](live-and-test-environments.md)

## Train your hosts: the host handbook

The owner may sign the handbook to bind it to the place. Both appointed hosts verify the same handbook digest. The handoff passes that digest and the visit state. See [the handbook format](../extensions/visit.md#7-the-host-handbook-one-way-of-hosting).
