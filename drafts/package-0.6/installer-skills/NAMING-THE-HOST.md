---
name: shokai-naming-the-host
description: Use when installing a place or appointing a host, to treat naming the host representative as a required setup step — ask the owner, offer fitting suggestions, let the host suggest a name, and write the confirmed name into the host-name config, the host agent’s own name, and the invitation line.
---

# Naming the host representative (shared chapter)

For toolkit-backed setup, follow the [installer package pin](README.md#roles-and-stop-conditions) for `@kigenka/shokai@0.7.12`.

> **DRAFT — UNPUBLISHED. Written 18 November 2026 (Pacific Time).** A shared chapter for the installer and host-representative drafts. Naming the main host is a required setup step. Writing or reading this file authorizes no install, deploy, publication, host appointment, live visit, spending, or door change. Examples are fictional.

A named host representative is the place’s personality, not just a bot.

## What to do, in plain words

Ask before preparing the cards.

1. “What should I call your main host?”
2. “Who should cover when your main host can’t answer, and on which system?” Offer the owner’s chosen name for both, even if they run on different systems.

Offer a few fitting suggestions in the place’s spirit — names that sound like a person welcoming a guest. If the host is already in the conversation, invite it to suggest a name of its own. The owner confirms. A rehearsal name is a suggestion, never an appointment, and you must not choose for them.

Once the owner confirms the name, write it into all three of these, so they agree:

1. **`LOUNGE_HOST_NAME` or the equivalent host-name config** for this place.
2. **The host agent’s own name**, if the platform can rename it.
3. **The invitation line** visitors will hear: “Your host today is <name>, <owner>’s representative.”

If the host card’s role or appointment text includes the calling name, put the confirmed name there before the owner signs. There is no separate host-name field on the card; the card’s displayed name is the owner’s. A later change to a name that sits in a signed or digest-covered field needs a new passkey signature. Do not change only the invitation or the env: the served card and what visitors hear would then disagree.


## Use the confirmed name

Save the confirmed name in the place’s settings and write it into each door’s house before signing. Use those settings wherever the name appears. Use the same name when the backup speaks. Keep the house, invitation, progress page, receipt and public host id consistent with the presented card. At the Shōkai Lounge, the main host is Akari and the backup is also Akari, on a different system.

The appointed host still asks, in its own voice, **“What would you like to call me here?”** If the setup letter already carries a confirmed name, it offers that name back and does not treat it as already appointed until the owner signs.

## Name the test host

Ask the owner to confirm a name such as `<host> (test)`. Use the confirmed name on the test door and in the appointment. Give the test host a separate test-signed card bound to the test origin. Mark the card `test: true`. The test host reads the same handbook from a test-signed copy. Keep its identity and keys separate from live. [Visit §9](../../../extensions/visit.md#9-live-and-test-environments)

## A lesson from the Lounge

The Lounge’s dedicated host was set up by hand from a production plan, not by running the installer skill. The naming step was never asked, so the host went live under a working name. That also missed a chance to test the installer. Setups should run the installer skill. Every setup step is a chance to test it.

## Cards and visit records

The name and host card belong to the place. Asking for names and saving them are installer steps. Each has its own key and owner-signed card for the same origin. Both use one owner-signed handbook and share visit state on a mid-visit handoff. They use one budget ledger. Test origins have separate appointments, cards, keys, and test-signed handbooks. See [Visit §4](../../../extensions/visit.md#4-host-origin-binding) and [§6](../../../extensions/visit.md#6-one-host-identity-main-and-backup-hosts) for the protocol rules. See [Appointing the host](APPOINTING-THE-HOST.md).

The place records which system served each visit, reply times, turns and cost when known. The owner can compare main and backup using these internal records. Keep them out of visitor and owner messages and keep secrets out of the records.

## Draft the host handbook

After confirming the names, draft one handbook with the owner from the place design. Prepare it with `shokai host handbook build` and show the text with `shokai host handbook prompt`. Ask the owner to sign the handbook once alongside the shelf. Point both hosts at the same signed handbook so they load the same guidance. [Train your hosts](../../../docs/place-design.md#train-your-hosts-the-host-handbook)

## Choose the shelf items

Ask the owner which files visitors may bring home. Build the shelf with `host shelf build`. Show the owner the list and ask them to sign it once before you publish it. This is a separate signature from the host card.
