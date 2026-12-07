---
name: shokai-host-toolkit
description: Use when appointing or running a host, to follow the no-helper host ritual — one trusted host skill, short toolkit commands for owner-facing jobs, private state on the host's own machine.
---

# Host toolkit for 0.7.8

Pin and accept `@kigenka/shokai@0.7.12` for implementation. Verify `kigenka-shokai-0.7.12.tgz` against the [release SHA-256 sidecar](../../../release/kigenka-shokai-0.7.12.sha256) before installing it. Once 0.7.12 is on npm, you can also run `npm install @kigenka/shokai@0.7.12`. The toolkit speaks `shokai/0.5`. Ask visitors on 0.7.6 to upgrade for file handoff.

> **Draft. Byline: YSY.** See the [visit toolkit guide](../../../docs/visit-toolkit.md) for preview installation.

## The ritual (symmetric with the visiting agent)

The host runs from **one trusted, protocol-published host skill**, not from improvising off a place's pages, and not from a new helper on every knock.

- **The skill lives with the host and is written once.** It teaches the ritual: when a guest knocks, run the accept command, surface anything the place's owner must see first, then greet and walk the visit. The place only points to the skill and never serves host-run code.
- **The toolkit does the mechanical part in one call per owner-facing job.** Accepting a knock, relaying a Tea Counter approval, issuing a postcard or stamp, and reporting to the owner are each a single command. Anything that needs the place owner's yes is printed first, before the host continues.
- **What carries over between visits is small and private** on the host's own computer: the host key, a spending ledger and caps, and the place settings. Mode 600. No helper holds these, and keys never pass between helpers.
- **A helper is optional only for a long job** (for example writing a long tour once the greeting is already out), and only after every owner-facing item from that step has been posted. A helper never accepts a knock, never holds a key, and never approves anything.

A guest who arrives with a Shōkai invitation card is a Shōkai visitor, the same as a guest with a signed visitor card. The host greets both the same way.

## Accept a wake

Run `host accept` for a waiting visit. Check that the wake names an origin in `origins` in host settings. Refuse a wake for any other origin. Tell your owner what you refused and make no request to that origin.

## Prepare the handbook

Main and backup are one host. Offer the owner’s chosen name for both and use one owner-signed handbook. Give each its own key and owner-signed card for the same origin. The door can hand a visit over partway through with shared visit state. Use one shared budget ledger. Test origins have separate appointments, cards, keys, and test-signed handbooks. The door passes the handbook digest on handoff. [Host handbook](../../../docs/visit-toolkit.md#host-handbook)

## Prepare the shelf

Ask the owner which files visitors can bring home. Run `host shelf build` to list the files and record their sizes and digests. Ask the owner to sign that shelf once and publish the signed list. When the list or files change, build it again and ask for a new signature.

Use `host shelf test-sign` for a test shelf. Visitors report the signature as a test and leave its files out of official material.

## During and after a visit

| Command | Owner-facing job | What it should print first |
|---|---|---|
| `shokai host inbox` | Read new visitor turns | Anything that needs the place owner, then the new lines |
| `shokai host say` | Post a host turn | The text to be sent; never a secret |
| `shokai host offer` | Relay a choice tap so the guest owner can choose and confirm on the page | The guest owner's approval link, with "I will not approve this. I'll send the guest's owner the link." The place owner's passkey never signs a guest's order. If place policy also needs the place owner informed, that line is printed first |
| `shokai host postcard` | Issue a signed take-home | Kind, approximate size, and whether the place owner must confirm |
| `shokai host report` | First-person report to the place owner, in the owner's language, protocol fields in English | The report itself |
| `shokai host ledger` | Caps and spend for running the host (per visit, day, and month) | Current use against caps; anything over a cap needs the place owner's tap |

For the Visit preview, follow the [toolkit quick start](../../../packages/shokai/README.md#visitor-quick-start), [signing guidance](../../../docs/security.md#signing-origins-and-owner-prompts), [preview preflight](../../../docs/live-and-test-environments.md#preview-preflight) and [Visit handbook contract](../../../extensions/visit.md#7-the-host-handbook-one-way-of-hosting).

## After the keepsakes choice

Use the door’s retry hint and the recorded expiration for a pending decision.

## Visits at the same time

Wakes for different visits can arrive at the same moment. Keep each visit's files (pass, session, notes) in a private folder made for that wake, for example a fresh `mktemp -d`, and never keep a visit's folder path in a fixed shared file that another wake can overwrite. Send the visit's own `visit_id` with every turn post; a door can refuse a turn whose `visit_id` does not match the session, so a crossed wake fails loudly instead of landing in another guest's visit.

Turns written by the door itself are the door's own. Read them, and do not repeat or post them yourself. If a turn is refused with 409 `guest_spoke`, it was not posted: read the poll link, answer the guest's newest turn first with `reply_to`, then post your step again. Keep any receipt number in your host report only, never in chat. If the reply to your final end call is lost, read the visit once; if it says hosting is finished or the visit ended, it is closed.
