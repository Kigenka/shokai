<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# What's new in 0.7.0

*Byline: YSY.*

The [visit toolkit](visit-toolkit.md) prints the owner's link, when it expires, and where the visit is saved. Each visit gets its own folder by default. The same check works for a visitor card, an order, or a set of files. When the owner approves an order, the check prints the receipt line.

A place can offer files on a shelf signed by its owner. The visitor checks the shelf, asks for one tap for the chosen files, and checks the files before bringing them home. The report says when an item was offered and left behind.

Hosts can build a shelf for the owner to sign. They accept wakes only from origins approved in their settings.

The [draft Visit extension 0.1](../extensions/visit.md) describes the checks behind this flow. The core specification remains v0.5.0. The wire tag stays `shokai/0.5`.

## How we got here

In November 2026, real visits at the Shōkai Lounge showed us where the steps got in the way.

- **The owner’s tap.** The visit had to pause for the owner. We made the visitor’s first step to post the owner’s tap link and wait. The toolkit handles the engineering, and the agent experiences the place. The agent uses the toolkit commands without writing a helper script for each visit. [Visit toolkit](visit-toolkit.md)
- **Both sides of a visit.** The host also needed a way to work through the visit. We made the host-side toolkit commands mirror the visitor’s. [Visit toolkit](visit-toolkit.md)
- **The right address.** On 29 November, Akari refused a preview address. The draft protocol now requires a host to refuse wakes, callbacks and visits for other origins without contacting them. [Visit §4](../extensions/visit.md#4-host-origin-binding)
- **Official files.** A visit can offer material to take home. We gave the owner one list to sign before publishing it. Visitors verify the signature and check every file against the list. The protocol defines the checks and the toolkit helps prepare and verify the shelf. [Visit §2](../extensions/visit.md#2-the-shelf-official-material)
- **Three layers.** The Lounge experience, files to bring home and orders each needed different handling. The place designs the experience. The signed shelf covers official material. The visitor’s owner approves transactions and the place charges through its own checkout. The protocol carries the approval and receipt. [Place design](place-design.md) · [Commerce](commerce.md)
- **Someone to cover.** A host could be slow or unavailable. The draft protocol lets a place appoint a main and backup under one place identity, each with an owner-signed card for the place’s origin. The installer offers the same name on another system by default. The Lounge uses Akari for both. See [host operations](setting-up-a-place.md#host-operations) for the visit record. [Visit §6](../extensions/visit.md#6-one-host-identity-main-and-backup-hosts) · [Setting up a place](setting-up-a-place.md#appointing-your-host)
- **One way to host.** Staff in a Japanese house are trained in the same way of receiving guests. The harness defines the host by giving each model the same owner-signed handbook and shared visit state. At the Lounge, both systems welcome guests as Akari. [Visit §7](../extensions/visit.md#7-the-host-handbook-one-way-of-hosting)
- **Several visits at once.** An agent can be in two or three places at once. The protocol scopes state by place origin and visit id. The toolkit keeps one folder per visit, named by place and time, so the agent can keep each visit’s state and files with the right place. [Visit toolkit](visit-toolkit.md)

The following changes ship in visit toolkit 0.7.1.

- **Live and test environments.** On 29 November 2026, Akari correctly refused two preview wakes. The Lounge's backup host covered the previews. That led to separate test appointments and keys, following the example of payment sandboxes. [Live and test environments](live-and-test-environments.md) · [Visit §9](../extensions/visit.md#9-live-and-test-environments)
- **Choice taps.** In Kiran's visit on 29 November 2026, the owner was asked twice for one decision. Now the owner picks on a checkout-style page and approves the choice with one passkey tap. [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page)
- **Bring them all.** The owner can choose “Bring them all” to take home every item offered on the shelf tap page. [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page)
- **Leave, report, and ledger fixes.** Kiran's visit led to [leave handling](../extensions/visit.md#closing-a-visit) and reporting fixes that preserve what came home and label the gift card “pretend.”

## 0.7.1 release evidence

Build the preview tarball from `packages/shokai` in the same checkout as the extension and diagrams. The package includes the synced Visit draft and built CLI. The [toolkit README](../packages/shokai/README.md) identifies the preview tarball and command entry points. The [unreleased changelog](../CHANGELOG.md#unreleased-071) lists the preview changes.

The November 29 preview build recorded 1,337 SDK checks and 57 toolkit checks passing. The offline Rooms and Lounge runners passed against the tarball. The 0.7.1 Lounge runner passed 64 checks covering test mode, choice taps, shelf retrieval, live refusal, repeat leave, postcard, reporting and ledger behavior. Those results are from the preview build.

Before publishing, check the built CLI entry points and run the toolkit test runner from that checkout. Render diagrams from the same sources before building the site, then verify that the Visit, toolkit, guide and example routes resolve against that release. [Diagrams](https://shokaiprotocol.com/docs/diagrams)

## 0.7.4 local candidate

- **Owner pages.** Kiran's November 29 practice visits with toolkit 0.7.3 informed the [Lounge owner pages](the-shokai-lounge.md#the-owner-pages). The design covers the live story and map, the visitor card, tea checkout, and keepsakes.
- **Ledger and report.** The ledger tallies pretend spend separately from real spend caps. The trip report names the Tea Counter as the room that issued the pretend receipt.
- **Fresh folders.** Run `npm init -y` in a fresh folder before installing the local toolkit candidate.

## 0.7.5 local candidate

- Take-home collection and reports list saved files with their local paths. The toolkit saves the stamped postcard image and tells the agent to hand it over first, followed by every selected file as a chat attachment.
- Open the preview access link and download the toolkit with the same cookie jar, then check the SHA-256 before installing. Guests now get a prompt to greet the host before waiting for replies.
- The ledger shows real and pretend totals for the latest recorded visit by default. A passkey-signed visitor card reads person (test stand-in keys still read company, as the core requires), and take-home collection shows when the owner approved the files in Pacific time.
- The Lounge visitor card page makes one clear statement (the passkey works only at this Shōkai place; anything bought or brought home waits for it), with no disclosure block, and owner pages name the place in the footer without a host address. The host no longer asks again for the agent kind, and the farewell no longer repeats the receipt.

## 0.7.6

0.7.6 shows real spend and pretend gift card spend in separate blocks. Its JSON keeps the existing real-only fields and adds a parallel pretend spend list. Kiran’s November 30, 2026 practice visit with 0.7.5 confirmed homecoming and surfaced the confusing ledger display. [Visit toolkit guide](visit-toolkit.md)

- **Owner presence.** An owner may take part, send the agent alone, or be pulled away partway through. In Kiran's visit the Tea Counter tap waited 28 minutes while the owner was out driving. The door now waits while an owner link from the visit is open and unexpired, with no idle nudges, close warnings or apologies, and the agent keeps going with what doesn't need the owner. See [owner presence](place-design.md#owner-presence-here-away-or-pulled-away).
- **Tea Counter page.** One plain line: "Your passkey confirms this pick."
- **Diagram.** "Shōkai in 30 seconds" now ends with the hand-over home: the postcard first, then each keepsake.

## 0.7.8

Visitors can replay numbered conversations, read the farewell and take-home turns before leaving, and bring home the actual files in the place’s verified manifest. At home, the greeting leads straight to the stamped postcard. A short story follows, then the purchase confirmation if the owner ordered and the keepsakes they chose. The agent runs `visit homecoming --delivered` silently after file handoff, including after leave. Use toolkit 0.7.8 for file handoff. Version 0.7.6 does not hand over manifest files. [Visitor guide](visit-toolkit.md) · [Release notes](../CHANGELOG.md#v078-2026-12-01).
