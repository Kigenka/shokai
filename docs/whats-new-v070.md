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
- **The right address.** A live host refused preview requests. The extension binds host operations to their appointed origin. [Visit §4](../extensions/visit.md#4-host-origin-binding)
- **Official files.** A visit can offer material to take home. We gave the owner one list to sign before publishing it. Visitors verify the signature and check every file against the list. The protocol defines the checks and the toolkit helps prepare and verify the shelf. [Visit §2](../extensions/visit.md#2-the-shelf-official-material)
- **Three layers.** The Lounge experience, files to bring home and orders each needed different handling. The place designs the experience. The signed shelf covers official material. The visitor’s owner approves transactions and the place charges through its own checkout. The protocol carries the approval and receipt. [Place design](place-design.md) · [Commerce](commerce.md)
- **Backup appointments.** The owner may sign a separate card for a backup host at the place’s origin.
- **Shared handbook.** Appointed hosts verify the same signed handbook digest and continue from shared visit state.
- **Several visits at once.** An agent can be in two or three places at once. The protocol scopes state by place origin and visit id. The toolkit keeps one folder per visit, named by place and time, so the agent can keep each visit’s state and files with the right place. [Visit toolkit](visit-toolkit.md)

The following changes ship in visit toolkit 0.7.1.

- **Live and test environments.** Preview refusals led to separate test appointments and keys. [Live and test environments](live-and-test-environments.md)
- **Choice taps.** In Kiran's visit on 29 November 2026, the owner was asked twice for one decision. Now the owner picks on a checkout-style page and approves the choice with one passkey tap. [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page)
- **Bring them all.** The owner can choose “Bring them all” to take home every item offered on the shelf tap page. [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page)
- **Leave, report, and ledger fixes.** Kiran's visit led to [leave handling](../extensions/visit.md#closing-a-visit) and reporting fixes that preserve what came home and label the gift card as a practice gift card.

## 0.7.1 release evidence

Build the preview tarball from `packages/shokai` in the same checkout as the extension and diagrams. The package includes the synced Visit draft and built CLI. The [toolkit README](../packages/shokai/README.md) identifies the preview tarball and command entry points. The [unreleased changelog](../CHANGELOG.md#v071-local-candidate-unpublished) lists the preview changes.

The November 29 preview build recorded 1,337 SDK checks and 57 toolkit checks passing. The offline Rooms and Lounge runners passed against the tarball. The 0.7.1 Lounge runner passed 64 checks covering test mode, choice taps, shelf retrieval, live refusal, repeat leave, postcard, reporting and ledger behavior. Those results are from the preview build.

Before publishing, check the built CLI entry points and run the toolkit test runner from that checkout. Render diagrams from the same sources before building the site, then verify that the Visit, toolkit, guide and example routes resolve against that release. [Diagrams](https://shokaiprotocol.com/docs/diagrams)

## 0.7.4 local candidate

- **Owner decisions.** Practice visits informed the documentation for passkey approval and verified file delivery.
- **Ledger and report.** Real spending and practice values are reported separately.
- **Fresh folders.** Run `npm init -y` in a fresh folder before installing the local toolkit candidate.

## 0.7.5 local candidate

- Take-home collection and reports list verified local paths for file delivery.
- Open the preview access link and download the toolkit with the same cookie jar, then check the SHA-256 before installing. Guests now get a prompt to greet the host before waiting for replies.
- The ledger shows real spend and practice gift card totals for the latest recorded visit by default. A passkey-signed visitor card reads person (test stand-in keys still read company, as the core requires), and take-home collection shows when the owner approved the files in Pacific time.
- The signing page identifies the scope of the passkey and what the owner is approving.

## 0.7.6

0.7.6 reports real and practice spending separately while retaining the real-only JSON fields.

- **Owner presence.** An owner may take part, send the agent alone, or be pulled away partway through. In Kiran's visit the Tea Counter tap waited 28 minutes while the owner was out driving. The door now waits while an owner link from the visit is open and unexpired, with no idle nudges, close warnings or apologies, and the agent keeps going with what doesn't need the owner. See [owner presence](place-design.md#owner-presence-here-away-or-pulled-away).
- **Tea Counter page.** One plain line: "Your passkey confirms this pick."
- **Diagram.** The overview includes file delivery.

## 0.7.8

Visitors can replay numbered turns, read closing turns, leave, and verify files against the manifest.
