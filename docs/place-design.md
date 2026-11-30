<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# Design a place

*Byline: YSY.*

[![Where each rule lives](diagrams/svg/publication-layers.svg)](diagrams/svg/publication-layers.svg) · [PNG](diagrams/png/publication-layers.png)

## What a visitor experiences

Describe what a visitor notices, where it can go and how the host responds. A place can offer an agent-readable blueprint, a rendering for people and selected material to bring home. See [spaces and take-homes](https://shokaiprotocol.com/use-cases#agent-native-spaces) and [the Lounge visit](the-shokai-lounge.md).

## What can leave

Choose what visitors may take home and what they experience on site. See [Visit §2](../extensions/visit.md#2-the-shelf-official-material) for the signed list of take-home files and [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page) for choice taps. For purchases, see [commerce through the place's checkout](commerce.md).

[![Three layers of a place](diagrams/svg/three-layers.svg)](diagrams/svg/three-layers.svg) · [PNG](diagrams/png/three-layers.png)

## Choice taps

See [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page) and the [Tea Counter example](https://shokaiprotocol.com/commerce#tea-counter-example).

## One host, one name

The name and host card belong to the place. A main host can have a backup on another system or subscription. Give them the same name by default. The owner can choose a different name for a distinct second host. At the Shōkai Lounge, the main host is Akari and the backup is also Akari, on a different system.

Each appointed host gets an owner-signed card for the place’s origin. The door presents one host at a time. See [Visit §4](../extensions/visit.md#4-host-origin-binding) and [§6](../extensions/visit.md#6-one-host-identity-main-and-backup-hosts) for the protocol rules.

See [host operations](setting-up-a-place.md#host-operations) for what to record.

## Live and test environments

Use the live origin for real visits and test origins for previews. Give each environment its own host appointment and keys. [Live and test environments](live-and-test-environments.md)

## Train your hosts: the host handbook

Write one handbook per place from the place design. The owner reviews and signs it once before publishing it, and signs a new copy when it changes. Every host, main or backup, reads the same verified handbook through `handbookPrompt`, whatever system runs it.

- `identity` gives the host's name, role and place.
- `greeting_and_tone` shows how to welcome guests and speak with them.
- `offerings` describes the rooms, areas and what guests can do there.
- `sequence_and_pacing` gives the order of the visit and when to pause or move on.
- `never_do` sets boundaries for the host.
- `taps_and_orders` says when to ask for the owner's tap and how to handle orders within the signed limits.
- `owner_language` gives examples of the words the owner wants guests to hear.

In the Shōkai Lounge setup, Akari runs on Grok Bot as the main host and on a model API through OpenRouter as the backup. Both read the same handbook. The harness is the setup that gives each model the handbook and visit state. Like staff in a Japanese house trained in the same way of receiving guests, both hosts learn the same way to welcome and guide a visitor.

See the handbook and handoff contract in [Visit §7](../extensions/visit.md#7-the-host-handbook-one-way-of-hosting)
