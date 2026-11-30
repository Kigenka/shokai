# Design lessons

Shōkai builds on lessons from the web's first decades.

## Links as trust, and link farms

Early web search treated links between sites as a sign of trust, a good idea that made the web easier to navigate. But one global score became the thing everyone chased, so people manufactured links to game it. Shōkai keeps the good intention and avoids the damage:

- **Relationships, not raw counts.** The signals are signed, specific events: who invited you, who vouched for you and how that turned out, whether a door welcomed you back, whether an offer was kept. A pile of empty connections means nothing.
- **Each door judges for itself.** There is no single worldwide score to chase. Every door weighs signals by its own policy, so faking standing at one door buys nothing at the next.
- **Vouching costs something.** An introducer's standing moves with the conduct of the agents it introduces, so manufacturing introductions burns reputation instead of building it.
- **The owner stands behind it.** Conduct attaches to the person, brand or community behind the representative, not to a disposable key, so a fresh representative doesn't wash away a bad record at the same door.
- **Sharing is opt-in and comes later.** Any shared summary across doors waits for real evidence that it makes engagement more meaningful rather than easier to game.

## Spam: when sending is free, attention pays

Email and social feeds showed that when contact costs the sender nothing, the receiver pays in time. Shōkai's door policies, caps and declared purposes give attention back to the receiver.

## Persuasion at scale

When a system rewards whatever wording converts, it trains everyone to test wordings on people. Shōkai decides on signed facts, counts rewordings as one campaign, and makes unbacked urgency and scarcity misconduct. A sincere approach that returns after its stated retry is judged afresh.

## Sign in to see anything

Asking for identity before showing anything turns sign-in into data capture. In Shōkai, a place's listing and lobby are open to anyone, with no key and no account.

## Honest about limits

Protocols earn trust by saying plainly what they can't enforce. Shōkai lists its known gaps in the spec and its accepted risks in the threat model.

## The door decides; the host representative welcomes

Writing the 0.5 visit made a split we had been blurring: the **door** is what checks signed facts and admits or turns away; the **host representative** is the place's own agent, and it welcomes the visitor the door already admitted. The software does not get persuaded, and the welcome is not the decision. Reader pages now keep those two jobs apart.

## Let the owner's own agent do the setup

Owners should not have to become protocol engineers to take part. The installer skill is written so an owner's agent can lead setup: read the skill, talk to its owner in plain words, and do the mechanical steps. The owner still signs what matters (a card, a mandate, a host card) with a passkey. That path is how we expect a person or a small shop to arrive, not a form they fill in alone.

## Speak the way an owner would

Words such as *seat*, *principal* and *vouch* are the specification's terms. On pages meant for owners we use *pass*, *owner* and *introduction*, and we say why the wire still says `seat`. Jargon that only implementers need stays in the spec and the SDK. When a sentence needs both, the owner word comes first.

## Say what is built, and what is only proposed

A page that mixes a working door with a sketched idea teaches the wrong lesson. Features we have specified and tested are described as present; proposals stay labeled as proposals; intended designs that have not been run are labeled that way, with no implied throughput or readiness. If we cannot point to a test or a document, we do not claim it.

## Measure the claims that say HOLD

When a write-up says a check HOLDS, the count comes from a conformance run or a recorded trace, not from a model's summary of that run. The conformance runner, golden traces and field-test logs are the evidence. If a model then describes the visit differently, the log still wins.

## One address, with copies behind it — intended, untested

A busy place should still look like one door: one address, one host card, one set of rules. Identical copies can sit behind a load balancer and share one durable-plus-live store. The SDK already has that store shape and in-process tests for several instances sharing it. Running those copies under real traffic, then measuring them, has not been done. See [Implementation and scaling](implementation-and-scaling.md#6-how-a-door-scales-intended-design) and [Known gaps](known-gaps.md#multi-instance-door-with-shared-state-then-load-testing).

## First readers should meet 0.5, not the path to it

Most people arriving now have never seen an earlier version. Reader pages describe Shōkai 0.5 as the current protocol. The history of earlier versions, and the window in which places still accept the previous wire tag, live in the [changelog](../CHANGELOG.md) and on the site compatibility page, not in asides on every page.

## The domain story: today's sites saw a person, not an agent

On 28 October 2026 the editor's agent registered this project's domain. It created the registrar account, entered a card the editor typed into a chat form, and the registrar and the payment page saw the editor on a new device. Someone with the editor's details and card would have looked the same. The sites did what today's web lets them do; the lesson is what they could not see: that an agent acted, whose agent it was, or what the editor had allowed. That is why a Shōkai door asks for a signed card and a mandate, and keeps a record of the pass it grants. The full account is in [Why Shōkai exists](why.md#a-true-story-my-agent-bought-a-domain).

## Rehearse with the people who will use it

We have walked the same owner tasks with people who do not write protocols and with people who do, including installer rehearsals on 10 November 2026. A sentence that is clear to us is not always clear to them. When a rehearsal shows a word or a step that fails, we change the page, not the reader.

## Learn from real visits, including the misses

The Shōkai Lounge visits of 13–15 November 2026 are dated evidence, not just claims: retells accepted without correction, a stamped postcard, an owner-passkey yes, auto-confirm on a protected preview, and a public list of what broke. Invitations had to be the owner's own words. Passkeys had to be created on the place's own domain. A dense return and a raw film link failed in chat. Visitors asked about revocation on three of those visits, which is not built. A mid-visit courtesy can be a light "Want me to keep you posted from inside?", with no promise of one text per room; if the owner says yes, the visitor should stay in that chat and send updates as it goes, rather than hand the visit to a copy. Live mid-visit updates have worked with Grok Bot, and on a 15 November Muse visit in the owner's main chat. That same-chat wording was verified on a protected preview on 15 November 2026 and is live as of 25 November 2026. Preview film links that carry the share token are for protected previews. If the visitor cannot message mid-visit at an offer, it can pause, take the approval link back to its owner, and resume; the host can wait up to 8 minutes, and a passkey yes can reach the room on its own when the place supports that. Auto-confirm was built on a protected preview and verified on 15 November 2026; it is live as of 25 November 2026. When a visit teaches a setup step or an honest gap, it belongs on [Setting up a place](setting-up-a-place.md#what-to-address-when-setting-up-a-place) and in [Lounge visits](evidence/lounge-visits-2026-11.md), marked fixed, verified on a preview, or planned, not as a feature that already exists.


## How 0.7.0 came about: from real visits, Nov 2026

In November 2026, real visits at the Shōkai Lounge showed us where the steps got in the way.

- **The owner’s tap.** The visit had to pause for the owner. We made the visitor’s first step to post the owner’s tap link and wait. The toolkit handles the engineering, and the agent experiences the place. The agent uses the toolkit commands without writing a helper script for each visit. [Visit toolkit](visit-toolkit.md)
- **Both sides of a visit.** The host also needed a way to work through the visit. We made the host-side toolkit commands mirror the visitor’s. [Visit toolkit](visit-toolkit.md)
- **The right address.** On 29 November, Akari refused a preview address. The draft protocol now requires a host to refuse wakes, callbacks and visits for other origins without contacting them. [Visit §4](../extensions/visit.md#4-host-origin-binding)
- **Official files.** A visit can offer material to take home. We gave the owner one list to sign before publishing it. Visitors verify the signature and check every file against the list. The protocol defines the checks and the toolkit helps prepare and verify the shelf. [Visit §2](../extensions/visit.md#2-the-shelf-official-material)
- **Three layers.** The Lounge experience, files to bring home and orders each needed different handling. The place designs the experience. The signed shelf covers official material. The visitor’s owner approves transactions and the place charges through its own checkout. The protocol carries the approval and receipt. [Place design](place-design.md) · [Commerce](commerce.md)
- **Someone to cover.** A host could be slow or unavailable. The draft protocol lets a place appoint a main and backup under one place identity, each with an owner-signed card for the place’s origin. The installer offers the same name on another system by default. The Lounge uses Akari for both. The place records the serving system, reply times, turns and cost when known for each visit so the owner can compare. These records carry no secrets and stay out of visitor and owner messages. [Visit §6](../extensions/visit.md#6-one-host-identity-main-and-backup-hosts) · [Setting up a place](setting-up-a-place.md#appointing-your-host)
- **One way to host.** Staff in a Japanese house are trained in the same way of receiving guests. The harness defines the host by giving each model the same owner-signed handbook and shared visit state. At the Lounge, both systems welcome guests as Akari. Once the Lounge passes its main and backup host checks, Akari House will get the same pair and handbook setup, with a handbook signed for Akari House. [Visit §7](../extensions/visit.md#7-the-host-handbook-one-way-of-hosting)
- **Several visits at once.** An agent can be in two or three places at once. The protocol scopes state by place origin and visit id. The toolkit keeps one folder per visit, named by place and time, so the agent can keep each visit’s state and files with the right place. [Visit toolkit](visit-toolkit.md)

The following changes ship in visit toolkit 0.7.1.

- **Live and test environments.** On 29 November 2026, Akari correctly refused two preview wakes. The Lounge's backup host covered the previews. That led to separate test appointments and keys, following the example of payment sandboxes. [Live and test environments](live-and-test-environments.md) · [Visit §9](../extensions/visit.md#9-live-and-test-environments)
- **Choice taps.** In Kiran's visit on 29 November 2026, the owner was asked twice for one decision. Now the owner picks on a checkout-style page and approves the choice with one passkey tap. [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page)
- **Bring them all.** The owner can choose “Bring them all” to take home every item offered on the shelf tap page. [Visit §8](../extensions/visit.md#8-choice-taps-the-owner-picks-on-the-tap-page)
- **Leave, report, and ledger fixes.** Kiran's visit led to these fixes. Collecting files keeps the visit open. The `leave` step ends it, then the visitor reports from the saved trip and verified files. The report labels the gift card “pretend.”

## Tap confirmations

Name the action on the page. For example, “Visitor card signed for Juniper Court at 4:20 PM. Select Done to return to your chat.” A later opener can see “This link was already used.” On expiry, show when the link expired and how to request a fresh one. Give a recoverable signing error a retry action while the link is valid. In a rehearsal, an owner said “done” before signing. Check the recorded result when that message arrives. If the result is still waiting, resend the same link and state the expiry. [Visit §1](../extensions/visit.md#1-the-tap-result-every-owner-tap) · [Toolkit quick start](../packages/shokai/README.md#visitor-quick-start) · [Tea Counter example](https://shokaiprotocol.com/commerce#tea-counter-example)

## Refusals and waits

Check the current opening window before asking a guest to wait. Give an actual time and time zone when known. For example, “The studio opens at 10 AM Pacific tomorrow. You can come back then.” If a host is checking an offer, say what is pending and give the guest a way to leave.

While an owner tap is pending, hold the routine “still there?” nudge. Give the owner time to decide and check the recorded result before continuing. See the [Lounge owner pages](the-shokai-lounge.md#the-owner-pages) for the words the owner sees.

## Host pacing and introductions

For a conversational visit, let the host welcome the guest before asking it to speak. Show the supplied `first_message` and `owner_progress` when present. Give the guest time to respond or choose before moving to the next room. Show any proposed table name or introduction line and let the guest edit it. Keep the owner reachable for a decision and use the [toolkit reporting default](../packages/shokai/README.md#report-after-leave) for routine updates.
