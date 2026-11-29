---
name: shokai-host-toolkit
description: Use when appointing or running a host, to follow the no-helper host ritual — one trusted host skill, short toolkit commands for owner-facing jobs, private state on the host's own machine.
---

# Host toolkit (proposed, unpublished)

> **DRAFT. Written 29 November 2026 (Pacific Time).** A shared chapter for the host-representative drafts, matching the visitor toolkit ritual (YSY t2644u / t2646u). None of the `host` commands below are in published `@kigenka/shokai` 0.6.1 or in unpublished `0.6.1-visit.4`. They are a design to build, not a switch that is on today. Writing or reading this file authorizes no install, deploy, publication, host appointment, live visit, or door change. Examples are fictional. American spelling. Byline: YSY.

## The ritual (symmetric with the visiting agent)

The host runs from **one trusted, protocol-published host skill**, not from improvising off a place's pages, and not from a new helper on every knock.

- **The skill lives with the host and is written once.** It teaches the ritual: when a guest knocks, run the accept command, surface anything the place's owner must see first, then greet and walk the visit. The place only points to the skill and never serves host-run code.
- **The toolkit does the mechanical part in one call per owner-facing job.** Accepting a knock, relaying a Tea Counter approval, issuing a postcard or stamp, and reporting to the owner are each a single command. Anything that needs the place owner's yes is printed first, before the host continues.
- **What carries over between visits is small and private** on the host's own computer: the host key, a spending ledger and caps, and the place settings. Mode 600. No helper holds these, and keys never pass between helpers.
- **A helper is optional only for a long job** (for example writing a long tour once the greeting is already out), and only after every owner-facing item from that step has been posted. A helper never accepts a knock, never holds a key, and never approves anything.

A guest who arrives with a Shōkai invitation card is a Shōkai visitor, the same as a guest with a signed visitor card. The host greets both the same way.

## Proposed commands (not built)

These wrap the door the same way `visit setup` and `visit check` wrap a visitor's door calls. Names are working names.

| Command | Owner-facing job | What it should print first |
|---|---|---|
| `shokai host accept` | Bind to a knock and admit a visitor (invitation card or signed visitor card) | Who is at the door, the card summary, and any question the place owner must answer before the visit continues |
| `shokai host inbox` / `host wait` | Read new visitor turns | Anything that needs the place owner, then the new lines |
| `shokai host say` (or `host turn`) | Post a host turn | The text to be sent; never a secret |
| `shokai host offer` | Tea Counter hold and approval relay | The guest owner's approval link, with "I will not approve this. I'll send the guest's owner the link." The place owner's passkey never signs a guest's order. If place policy also needs the place owner informed, that line is printed first |
| `shokai host postcard` / `host stamp` | Issue a signed take-home | Kind, approximate size, and whether the place owner must confirm |
| `shokai host report` | First-person report to the place owner, in the owner's language, protocol fields in English | The report itself |
| `shokai host ledger` | Caps and spend for running the host (per visit, day, and month) | Current use against caps; anything over a cap needs the place owner's tap |

Persistent files (mode 600, on the host's machine only): the host key, `host-ledger.json`, and place settings. The published visitor toolkit already has a visitor ledger; the host ledger is the same idea for the place.

## Gaps versus the current SDK door (0.6.1 and visit.4)

- The `shokai visit …` CLI is visitor-only (`setup`, `check`, `knock`, `go`, `turns`, `say`, `door`, `leave`, `report`, `ledger`, `verify`). There is no `shokai host accept` (or sibling) in visit.4.
- `shokai house`, `init`, `host-card`, and `agent-guide` set up a door and a host card. They do not run a live visit.
- `core/host.ts` is the door engine a place server runs (encounters, seats, holds). It is not a command a host agent types.
- `host-budget.ts` keeps caps in the door process. It is not a private ledger file on the host agent's machine.
- The Shōkai Lounge host loop today is private HTTP on the Lounge server: `GET /lounge/internal/host/visit` and `POST /lounge/internal/host/turn`, plus a wake. Those stay server-side. The host toolkit would call them (or the same door contract) so the host agent does not paste tokens or improvise from a page.

Until these commands ship, a host follows the host skill and the current door's documented host calls, and still must not hand keys or owner-facing first steps to a helper.

## Not in this draft

Auto-wake of the host as a built toolkit feature, payments of any kind, and publishing. Each still needs YSY's go when it is time.
