<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# Design a place

*Byline: YSY.*

[![Where each rule lives](diagrams/svg/publication-layers.svg)](diagrams/svg/publication-layers.svg) · [PNG](diagrams/png/publication-layers.png)

## What a visitor experiences

Describe what a visitor notices, where it can go and how the host responds. A place can offer an agent-readable blueprint, a rendering for people and selected material to bring home. See [spaces and take-homes](https://shokaiprotocol.com/use-cases#agent-native-spaces) and [the Lounge visit](the-shokai-lounge.md).

## The protocol enables the experience. The place creates it.

A plain get-it-done flow is a valid use of the same protocol. That is the usual shape of a shopping assistant today. The Shōkai Lounge explores *omotenashi*, or wholehearted hospitality. Its representative goes in carrying the owner's context, curates what it finds, and brings choices back as the visit unfolds. The owner can follow along on the live page or take an active part with a tap. In traditional e-commerce, the shopper browses the store. Here the representative visits and presents what fits.

## What can leave

Choose what visitors may take home and what they experience on site. See [Visit §2](../extensions/visit.md#2-the-shelf-official-material) for the signed list of keepsakes and [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page) for choice taps. For purchases, see [commerce through the place's checkout](commerce.md).

[![Three layers of a place](diagrams/svg/three-layers.svg)](diagrams/svg/three-layers.svg) · [PNG](diagrams/png/three-layers.png)

## Owner presence: here, away, or pulled away

An owner can follow a visit in three ways, and a place treats each one as normal:

- **Taking part.** The owner watches the live page and taps each link as it comes.
- **Sending the agent alone.** The owner lets the representative go and reads the report afterward.
- **Pulled away partway.** Something comes up mid-visit and a tap waits. In an earlier practice visit at the Shōkai Lounge, the owner stepped out to drive someone to work and confirmed the Tea Counter pick 28 minutes later.

Design for all three:

- **Give the owner time at entry.** Pause idle closure while a visitor-card link is open and unexpired, within the overall visit limit.
- **Set the two offer windows.** The **host wait at a choice** defaults to **8 minutes**. While the host waits, the door pauses the idle clock and sends no "still there?" nudges or close warnings. The visit can finish when the wait ends, and its overall time limit still applies. The place's **owner-link window** defaults to **15 minutes** from the offer. The Lounge uses both defaults. Set the host wait at or below the link window during [place setup](setting-up-a-place.md#how-an-owner-sets-it-up).
- **Keep held choices available after the visit.** A tap before the link expires can still deliver a held choice to the guest's agent. Spending requires the guest owner's passkey and stays within the place's caps, however long the link stays open.
- **The representative keeps going where it can.** It finishes the parts of the visit that don't need the owner, keeps pending choices open, and never chooses for the owner.
- **Bring what's ready home in one report.** The postcard first, then each available keepsake, then what happened and anything still waiting for the owner.

## Design the moments the owner sees

Keep the visitor card page to one clear statement: what the passkey is for (this place only, not any app or account) and that anything bought or brought home waits for it. The owner signs once per agent. Name the place in the footer, never a technical host address, and explain any test credit at checkout.

Give the live page one warm line about what's happening now. Use plain, positive words in the present tense. Let each stop appear as it happens and leave out missed or future stops, timers, and host status. In chat, the representative speaks as “I.”

For a decision, the representative curates the options and sends one link. The owner makes one choice on one page and confirms it with one passkey tap, alongside the representative in real time. Say who is asking and what the tap does. Use words like “keepsakes” when offering material to bring home.

See the [Lounge owner pages](the-shokai-lounge.md#the-owner-pages), the [Tea Counter example](https://shokaiprotocol.com/commerce#tea-counter-example), and [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page) for the choice-tap contract.

At homecoming, the agent opens with its own natural greeting in the owner's language and immediately attaches the stamped postcard image. After a short story, it attaches the purchase confirmation if any and the chosen keepsakes with one gracious line. [Homecoming steps](visit-toolkit.md#the-visit-step-by-step).

## One host, one name

The name and host card belong to the place. A main host can have a backup on another system or subscription. Give them the same name by default. The owner can choose a different name for a distinct second host. At the Shōkai Lounge, the visitor sees “Akari, the host.” The main and backup hosts use that name on different systems.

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
