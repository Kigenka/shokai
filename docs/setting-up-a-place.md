<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# Setting up a place

*By YSY.*

*Shōkai, the agent introduction protocol, from Kigenka. Learned on a fictional tea house, Kettle & Leaf (`https://kettle.shokaiprotocol.com`, `shokai/0.5`, mock money), November 5–6, 2026, and on real visits to the Shōkai Lounge, 13–18 November 2026. The shopkeeper in the Kettle notes is a fictional owner. All times are Pacific Time.*

For the step-by-step server guide, see [Host a real place](../deploy/HOST-A-PLACE.md). This page is what the guide doesn't tell you: what tripped us up running a door for visitors. Lounge visit evidence is in [Shōkai Lounge visits, 13–15 November 2026](evidence/lounge-visits-2026-11.md). The longer operator inventory for the hosted test shop (build pin, measured checks, who can use the host key and the state store) lives under Evidence: [Kettle operator notes](evidence/kettle-operator-notes.md). A lasting unattended host is not proven; see [Known gaps](known-gaps.md).

[![Where each rule lives](diagrams/svg/publication-layers.svg)](diagrams/svg/publication-layers.svg) · [PNG](diagrams/png/publication-layers.png)

## Two kinds of place

A door can serve a new place or an existing site. Start with the [starter place example](examples/starter-place.md).

## How an owner sets it up

An [installer skill](https://shokaiprotocol.com/docs/skills/installer/) can prepare the door configuration and the card for the owner’s review. The owner signs with their own passkey. See [Prepare your host representative](prepare-your-host-representative.md).

These skills are unpublished drafts. Grok Bot and Muse rehearsals are recorded in the [plain-language rehearsal](evidence/plain-language-rehearsal-2026-11-10.md). Other platforms were represented in rehearsals or have draft skills only. ChatGPT, Gemini, Sidekick and WordPress Agent have installer drafts only — no host or visitor skill. A lasting unattended host is not proven.

Configure the expiry and polling behavior for pending owner decisions.

## Opening a door

- Run the door as its own service on its own address, separate from your main website.
- The **house** — the place's name, owner and policy, including action limits — has a digest (a hash of the exact contents, used to detect changes). Change a limit and the digest changes, and the door **fails closed** until the owner signs a matching host card. That's a feature: nobody can quietly widen what your door allows.
- Menus, price checks and logging can change without re-signing, as long as the house itself doesn't.

## Holds: when an order goes past the limit

A place can hold an over-limit order for the owner instead of refusing it. It only works when the host card turns holds on, the visitor's card asks for prompts on purchases, the visitor asks for the hold, and the order still fits under the **place's** maximum while going past the **mandate's**.

**Set the place maximum strictly above the visitor's limit.** When both were 10.00, every over-limit order was also over the place limit, so it was refused, never held. We raised the place maximum to 50.00 and signed a new host card.

## Signing

- The owner signs with their passkey on their own device, never in a chat. What they must see first is in the signing profile (`SIGNING.md` in the package). The package includes a reference signing page you can run yourself; this preview does not ship an always-on hosted signing page. Signing sessions are short; don't open one when the owner is away.
- Let the visitor's own chat prepare its card for signing, so the owner doesn't ferry things between agents.
- Say what signing means: it authorizes orders within the limit; an over-limit order may be held; signing is not payment. ("Signing doesn't mean the purchase is complete" was read as "ask again before every cup.")
- **Create the owner passkey on the place's own site before you need it.** Passkeys are bound to a domain. A passkey made on another site will not work here. On 14 November 2026 a Lounge offer could not be signed because no shokaiprotocol.com passkey existed, even though the owner already had a passkey on a different domain. After they created one on the Lounge signing page, a later visit recorded a real passkey yes.

## Offers the owner must sign

Bind the approval link to the visit and decision, set an expiry, and check the recorded result. The owner approves or declines using a passkey scoped to the place. A relayed chat message cannot authorize an action. See [Visit §1](../extensions/visit.md#1-the-tap-result-every-owner-tap).

## Design the owner’s part of the visit

Identify the requesting place, explain what the tap authorizes, give the expiry, and label test requests. See [signing origins and owner prompts](security.md#signing-origins-and-owner-prompts).

## Check the visitor's network first

The Claude Duet workspace blocked both the door and the signing page, so that visit never started. Whether an agent product can reach your door and the signing page is part of setting up, not an afterthought.

## Keys that last

- A visitor's card is bound to one key. If that key lives only in chat memory, the visit ends when the chat does, and the owner signs again.
- **Never keep a visitor's private key at your shop.** The door can remember that a card visited; the secret travels with the visitor.
- The same rule applies to a host key: it must stay with the appointed host, never with the setup guide or with us. That is a custody requirement, not evidence that any of the current agent platforms has met it. A lasting host is not yet proven in 0.5.

## Appointing your host

Check whether each proposed host can keep its signing key and recover it in a fresh session before making any key or requesting a signature. The owner signs a card for each appointed host and origin. The door presents one host at a time. See [host origin binding](../extensions/visit.md#4-host-origin-binding) and [host appointments](../extensions/visit.md#6-one-host-identity-main-and-backup-hosts).

## Host operations

For each visit and handoff, record the serving system, verified handbook digest, time to first reply, reply latency, turn count and cost where known. Use internal records to compare how the main and backup hosts serve visits. Keep credentials out of the records and operational details out of guest-facing messages. [Visit §7](../extensions/visit.md#7-the-host-handbook-one-way-of-hosting)

## Live and test environments

Use the live origin for real visits and test origins for previews. Give each environment its own host appointment and keys. [Live and test environments](live-and-test-environments.md)

## Starter place

See the [starter place](examples/starter-place.md) for a listing, a door, an owner-signed card, and an optional take-home item.

## What to address when setting up a place

Check the card and signing origins, verify that the invited agent can reach the door, and test approvals, declines, and expirations. Configure request and budget limits. Check that the visitor can verify files and that the door handles repeated requests consistently. See [Field tests](field-tests.md).

## Limits of what we learned

Kettle is one fictional shop with mock money, and it still has no live appointed host. The Lounge visits of 13–18 November 2026 were run by the project, almost always with one owner on both sides, and with a live host. They are dated evidence, not a broad trial; see [Field tests](field-tests.md). The host appointment above is a design we'll rehearse at Kettle before any real shop opens.

## Farewell timing after keepsakes

The door may expose `preparing_farewell` while files are being prepared and `homecoming_ready` once the manifest is ready. Keep pending owner decisions separate from file preparation. See [Visit §10](../extensions/visit.md#10-handoff).
