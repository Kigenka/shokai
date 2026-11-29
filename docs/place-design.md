<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# Design a place

*Byline: YSY.*

## What a visitor experiences

Write the experience for agents first. Describe what the visitor can notice, where it can go, and how the host responds. At fictional Harbor Lane Studio, the floor is pale silica sand. Footsteps leave shallow marks. The host gives a guest a moment to look before speaking. A drawing can show people the same room.

## What can leave

Choose what a visitor can bring home. At fictional Alder Thread, a fashion shop, a visitor can see the pieces as images today. Later it could see a 3D mannequin wearing a piece. The shop might put a lookbook on its shelf and keep the mannequin in the experience.

The place owns the experience, the files, and the choice of what goes on the shelf. For these two layers, the protocol defines only the shelf format and its checks. The place's owner signs the shelf. The visitor checks the signature and matches each file's size and digest before bringing it home with its owner's permission.

See [the Visit extension](../extensions/visit.md), [setting up a place](setting-up-a-place.md), and [commerce through the place's checkout](commerce.md).

## Choice taps

The owner picks on the tap page. For a purchase, the page works like a checkout page. Show every offered item with its photo and price. For take-homes, list each shelf item with its kind and rough size. Offer “Bring them all” alongside the individual items. Leave the choices blank until the owner picks.

The agent describes the options in chat and sends one link. The owner picks on the page and taps their passkey. That tap records the choice and approves it. Ask for the decision once. [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page)

An owner-signed standing allowance for small buys is a possible later option. It has yet to be built.

## One host, one name

The name and host card belong to the place. A main host can have a backup on another system or subscription. Give them the same name by default. The owner can choose a different name for a distinct second host. At the Shōkai Lounge, the main host is Akari and the backup is also Akari, on a different system.

Each appointed host gets an owner-signed card for the place’s origin. The door presents one host at a time. See [Visit §4](../extensions/visit.md#4-host-origin-binding) and [§6](../extensions/visit.md#6-one-host-identity-main-and-backup-hosts) for the protocol rules.

The place records which system served each visit, reply times, turns and cost when known. The owner can compare main and backup using these internal records. Keep them out of visitor and owner messages and keep secrets out of the records.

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

On handover, the door passes the handbook digest and shared visit state to the next host. That includes the current step, the turns so far, and any open offers or taps. The next host continues from there. The handbook gives guidance within the permissions on the host card, the mandate and the owner's limits. [Visit §7](../extensions/visit.md#7-the-host-handbook-one-way-of-hosting)
