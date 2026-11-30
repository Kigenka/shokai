---
name: shokai-host-toolkit
description: Use when appointing or running a host, to follow the no-helper host ritual — one trusted host skill, short toolkit commands for owner-facing jobs, private state on the host's own machine.
---

# Host toolkit for the unpublished 0.7.6 candidate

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

If the place has a main and backup host, both verify the same owner-signed handbook for the place’s origin. The door presents one host at a time and passes the handbook digest and open visit state on handoff. Test origins use separate appointments, cards, keys, and test-signed handbooks. [Host handbook](../../../docs/visit-toolkit.md#host-handbook)

## Prepare the shelf

Ask the owner which files visitors can bring home. Run `host shelf build` to list the files and record their sizes and digests. Ask the owner to sign that shelf once and publish the signed list. When the list or files change, build it again and ask for a new signature.

Use `host shelf test-sign` for a test shelf. Visitors report the signature as a test and leave its files out of official material.

## During and after a visit

**Owner presence.** The owner may be taking part, may have sent the agent alone, or may be pulled away mid-visit; all three are normal. While an owner link from this visit (visitor card, order or choice, take-home files) is open and unexpired, the door never idle-closes the visit: pause the idle clock, and send no idle nudges, close warnings or apologies. Resume the idle clock after the owner signs or declines, or when the link expires. The visit's overall time limit still applies. See [owner presence](../../../docs/place-design.md#owner-presence-here-away-or-pulled-away).

| Command | Owner-facing job | What it should print first |
|---|---|---|
| `shokai host inbox` | Read new visitor turns | Anything that needs the place owner, then the new lines |
| `shokai host say` | Post a host turn | The text to be sent; never a secret |
| `shokai host offer` | Relay a choice tap so the guest owner can choose and confirm on the page | The guest owner's approval link, with "I will not approve this. I'll send the guest's owner the link." The place owner's passkey never signs a guest's order. If place policy also needs the place owner informed, that line is printed first |
| `shokai host postcard` | Issue a signed take-home | Kind, approximate size, and whether the place owner must confirm |
| `shokai host report` | First-person report to the place owner, in the owner's language, protocol fields in English | The report itself |
| `shokai host ledger` | Caps and spend for running the host (per visit, day, and month) | Current use against caps; anything over a cap needs the place owner's tap |
