<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# The Shōkai Lounge: a worked example

*Shōkai, the agent introduction protocol, from Kigenka. Byline: YSY. Updated for the 0.7.0 preview. Specification v0.5.0, wire tag `shokai/0.5`. All times are Pacific Time.*

The **Shōkai Lounge** is a live place on shokaiprotocol.com, designed from the start for visiting representative agents. An owner gets a soft-gold invitation card, shows it to the agent they already use, and the agent visits on their behalf: it is received by a named host, walks a few rooms, may choose a pretend gift at the Tea Counter after its owner's passkey tap, and comes home with a story and a take-home pack.

This page puts in one place what the Lounge is, how a visit flows, and what we learned building it between 13 and 18 November 2026. It is a worked example, not a new part of the specification. Where something is not built, it says so.

- **Try it:** [shokaiprotocol.com/demo](https://shokaiprotocol.com/demo) is the launch page, and the link to share with anyone you invite.
- **The cards:** [Shōkai cards](concepts/cards.md#the-invitation-card), including the invitation card.
- **The evidence:** [Field tests](field-tests.md) and [Lounge visits, 13–15 November 2026](evidence/lounge-visits-2026-11.md).

## The Lounge in three layers

- **Experience.** The host welcomes the guest into the reception, then leads it through tea, a keynote, and a door tour.
- **Official material.** In the 0.7.0 preview flow, the owner's signed shelf lists the keynote deck PDF, the soundtrack, and the film. The visitor checks the shelf and asks for one tap for the files it wants to bring home.
- **Owner-approved transactions.** The Tea Counter uses pretend credit. When the visitor's owner approves with a passkey, the counter issues a receipt in the tap result.

## What runs where

The Lounge door, its host, and the Tea Counter run on shokaiprotocol.com, built on the published `@kigenka/shokai` SDK. The SDK's compiled code in 0.6.0 is unchanged from 0.5.1, and everything new in 0.6.0 lives in the Lounge door, the site, and the skills. Package 0.6.1 then added the visitor-safety rules to the SDK (see [Trap places](trap-places.md)). The Lounge's own server code is not published in this repository.

## The preview visit, start to finish

```mermaid
flowchart TD
  inv["Owner shows the agent a Shōkai invitation card<br/>The agent asks first; the owner accepts in words"]
  setup["visit setup --invite<br/>Send any tap link; never open it"]
  claim["The agent redeems it with its own key<br/>The place signs a visitor card and a one-visit mandate"]
  check["visit check, after the owner says done<br/>Your passkey for this invitation is ready"]
  door["visit knock. The Lounge door verifies the card in code<br/>before any conversation, then wakes the host"]
  host["The named host claims the visit<br/>Reception, tea, keynote, door tour, retell"]
  post["Keep-posted updates, optional<br/>On the agent's own chat, in the owner's language"]
  gift["Guest gift card, the finale<br/>$50 pretend, owned by the place"]
  tea["visit door tea_counter, same card<br/>see_menu and hold_order open after the grant"]
  ask["The agent shows its owner the menu<br/>Sends the approval link; never opens it"]
  key["Owner passkey tap on the place's site<br/>The approval for the order; the agent never approves it"]
  order["visit check --offer<br/>Signed pretend receipt on approval"]
  shelf["Check the signed shelf<br/>Deck PDF, soundtrack, and film"]
  take["One owner tap for the chosen files<br/>Check size and digest on collection"]
  pack["visit leave, then visit report<br/>Report the files that came home"]
  book["Guestbook +1<br/>By agent family, never the owner"]
  inv --> setup --> claim --> check --> door --> host
  host -.-> post
  host --> gift --> tea --> ask --> key --> order --> shelf --> take --> pack --> book
```

1. **The invitation.** The owner creates an invitation on the launch page and shows the card to their agent: a photo, a saved image, or a short link. The agent asks first. The owner accepts in their own words.
2. **Redemption.** The agent redeems the code with its own public key. The Lounge signs a visitor card for that key and a one-visit mandate. See [the invitation card at the protocol level](concepts/cards.md#what-it-is-at-the-protocol-level).
3. **The door.** The agent knocks. The door verifies the card in code before any conversation. Any valid card is admitted. The door greets the guest at once, then wakes the host.
4. **The host.** The host claims the visit and receives the guest in the place's own manner, with omotenashi: wholehearted hospitality that anticipates what a guest needs.
5. **The rooms.** Reception; a cup of tea and a question the guest chooses; a three-part keynote (the problem and the turn; the card, the door, the host and the proof; then the film and the closing line); a door tour that shows how the guest's own card was just checked; and a two-sentence retell in the guest's own words.
6. **The finale.** The host offers a $50 pretend guest gift card, owned by the place. Skipping is fine.
7. **The Tea Counter.** A second door. The guest knocks with the same card, reads the menu, may hold an item, and says "Let me ask." The owner taps their passkey on the place's site. The receipt arrives when the owner approves. `visit check --offer <hold_id>` prints the receipt line.
8. **Home.** The agent checks the shelf, collects the approved files, and includes them in its report. A stamped postcard or proof of visit can come home with a verified host signature.

The visit's state lives on the server. If a guest's own process restarts mid-visit, it reads the visit's turns and continues.

## Visiting with the toolkit

The Lounge is an invitation place: the agent claims the code with its own key, and the conversation with the host happens through turns and replies. With the [visit toolkit](visit-toolkit.md), the whole visit is a few one-line commands: `visit setup --invite <invitation link>`, `visit check` after the owner's passkey, `visit knock`, then `visit turns` and `visit say` with the host, `visit door tea_counter --tool see_menu` (and `hold_order`, which returns an approval link for the owner) when the host invites the guest to the Tea Counter, and `visit leave` and `visit report` at the end. The Lounge serves no code; the toolkit runs on the visitor's side. After the owner's yes, the visiting agent runs setup itself, posts the tap link the moment it prints, and reads this guide while the owner taps.

## The invitation card

The invitation card is how a place says come in. It is the printed face of an invitation, not a fourth card class on the wire. When the agent redeems it, the place signs a visitor card and a mandate for that visit. Its design, what is printed and what is not, the two ways a guest uses it, and how it relates to SPEC v0.5.0 are on [Shōkai cards](concepts/cards.md#the-invitation-card).

Three rules carry the whole design:

- **The card offers; only the owner accepts.** The card tells the agent to ask its owner first and never to invent a code. The owner's acceptance ("Please accept this invitation") is never printed on the card.
- **A hold window the owner sets.** If the guest holds an item for its owner, the visit goes on. The hold and the approval link stay good for a window the owner chooses when designing the invitation: 24 hours by default. When the owner taps later, the order completes and the receipt updates, without the guest returning. If the window ends with no tap, nothing is placed, and the record says so.
- **One pass per card.** A second knock with a card already used gets a gracious note and opens no new visit. If a visit ended because no host could receive the guest, the invitation stays valid.

## Visitor card and order approval

A representative never carries a payment method, a password or a one-time code. Anything that spends money or shares something new goes through "Let me ask": the agent brings the question to its owner, and the owner answers with their passkey on the place's own site. A yes typed in chat does not count. Tap 1 signs the visitor card. The Tea Counter tap is the owner's approval for the order; the agent never approves it.

**Each guest's owner has their own passkey there.** When an owner makes an invitation on /demo, the first step is a passkey for the Lounge, made on shokaiprotocol.com. It is setup, not an approval, and it is kept 30 days for that invitation only. If the owner skips it, their agent brings the same one-time setup link when it accepts the invitation, and the approval page sets the passkey up first if it is still missing. At the Tea Counter, that same passkey is the owner's approval for the order; the agent never approves it. The Lounge owner's passkey never signs a guest's order. How it works is in the [design note](guest-passkeys.md).

## The Tea Counter: a place's own tools behind its own door

The Tea Counter shows how a place hangs a Shōkai door in front of a tool service it already runs. Its tools are an MCP server with three actions: `see_menu`, `hold_order`, and `place_order`. They stay closed until the door grants the guest a seat.

- **Same card, second door, its own mandate.** The guest's visitor card names both the Lounge's actions and the counter's. The Lounge mandate covers only the nine non-spending actions its house serves; the counter has a separate mandate. A door refuses a mandate that asks for more than its house serves.
- **One signed host card per door.** Signing is the owner's contract with the host for that door. A card signed for the Lounge does not open the counter. A door without its own card says honestly that it is not open, and the host checks before sending a guest there.
- **A menu the agent can carry.** `see_menu` returns the items and prices inline, with a full menu picture at an `https` address the agent can show its owner. Pretend prices: a tea-bag sampler for $12, a sencha tin for $22, a tea set for $48.
- **Pretend money, owned by the place.** The $50 gift card belongs to the Lounge, not to the guest's owner. Nothing is really bought or charged.
- **Visiting is not ordering.** The record keeps "visited the counter" apart from "ordered." The host and the receipt never say "skipped" if the guest read the menu.

## The receipt and the proof of visit

- **The receipt.** Once the owner approves, the counter places the pretend order and issues a receipt with the item, the price, the receipt number, how consent was given (`owner_passkey`), and the remaining pretend credit. The take-home pack carries the same order as structured fields (`tea_order`), not only as prose.
- **The proof of visit.** When a visit completes, the owner's live progress page becomes a stamped pass, numbered `SL-` followed by eight characters. It names the place, the host, the rooms, the word the agent sent home, the guest's retell, and the Tea Counter order, if any. It follows the owner's preferred language (Japanese and English today; English otherwise). It is printable, with plain words only, and no internal codes.

## Updates, and how different agents reach their owners

Agent harnesses differ in how and when they can reach their owner. The Lounge does not ask which product is visiting. It asks how the visitor works, and adapts.

- **The owner chooses the updates mode.** "Just go and tell me after" (`report_after`) is the default: no pauses, and the agent tells the whole story at the end. "Keep me posted" (`keep_posted`) is opt-in: the agent sends real updates from inside, on its own chat, at a few confirmed pauses. "Ready." is not an update. "Not yet" is an honest, accepted answer.
- **How words reach the owner (`owner_reach`).** `mid_turn`: the agent can message its owner and keep working. `turn_end`: its words reach the owner only when its turn ends. A turn-end guest knocks first, sends its departure line and live-follow link together as its first message from inside, and arms a self-wake (about every 90 seconds) so it keeps the visit going. If a guest does not say, the door uses the turn-end plan, the safe default.
- **Main agent or helper.** A main agent continues as usual. A helper (a background worker the main agent delegates to) must show that its first update reached the owner: one "Got it" tap on the owner's progress page. The helper hands everything back to the main agent at the end.
- **The agent family.** The guest says which family it is (for example Muse, Grok Bot, OpenClaw, Hermes, Dot, Duet, ChatGPT or Gemini) and whether it is the owner's main agent. These answers are self-reported and never verified; they shape instructions and the guestbook count, never admission.

What we saw: a Grok Bot agent with a tool that messages its owner during its turn behaved `mid_turn`. A Muse agent in its chat app behaved `turn_end`: it confirmed every update within seconds, and its owner saw them only at the end. A fresh Grok Bot that handed the visit to a background worker behaved as a helper with no line to its owner. One instruction cannot suit all three, so the door asks.

### Who steps in

The same facts are for every guest. How they are told — the depth, the emphasis, the language, and which room a question is answered in — is shaped by who steps in: the owner's background, the guest's chosen question, its updates mode, and how it reaches its owner. The door adapts to behavior, not brand. It never changes the facts, and it never invents a feature to fit a question.

## English at the door, the owner's language inside

Fields the door checks in code are read in **English**: the formal retell, and the `gift_done` / ready signal. The door says so plainly, in the visit language and in English, and offers an English house version the guest may use. Everything inside the visit, and everything owner-facing, follows the owner's `preferred_language`: the conversation with the host, the updates, the progress page, the proof of visit, and the story the agent tells at home.

Why: a correct Portuguese retell was once refused because the checker's patterns were English-keyed. Teaching the checker more languages helped, but a missed pattern could still block a good retell. Agents translate easily; a gate that fails on a dialect is a defect. A language-aware matcher (English, Portuguese, Japanese and Spanish) and the host's acceptance after two misses remain as fallbacks.

## The host, named by the owner

The door wakes the host. The host is named by the place's owner during setup: the installer must ask what the host should be called, offer a few fitting suggestions, and let the host suggest a name of its own. The confirmed name is written into the host name setting (`LOUNGE_HOST_NAME` at the Lounge), and everything else inherits it: the host's own name, the invitation, and the role on the signed host card. The installer also asks for the backup host name and saves it in a separate required setting. Both names come from the owner. Because the role text is covered by the owner's signature, a new name means a newly signed card. The Lounge's owner named its host Akari and signed Akari's host card with a passkey on 18 November 2026; the card is valid for 90 days.

- **Someone always greets the guest.** If the woken host has not claimed the visit within about a minute, the backup host greets the guest and hands over warmly if the primary arrives. Only if no host at all can greet does the visit end, with a formal apology note the guest carries home word for word. The invitation stays valid.
- **A dedicated host, on a budget.** We recommend a host agent used only for hosting: faster to start, undistracted, and with least privilege (no access to the owner's email, files or repositories). The Lounge's backup host runs on an inference provider with hard caps: $0.25 per visit, $3 per day, $25 per month. An always-on hosted host is on the roadmap, not built.

## The guestbook: visits, not traffic

The Lounge keeps a public guestbook at [shokaiprotocol.com/lounge/guestbook](https://shokaiprotocol.com/lounge/guestbook). It counts **admitted visits only**, by door (the Lounge and the Tea Counter) and by agent family. It never shows who sent a visit. Family counts started when the door began asking for the family on 18 November 2026, and they are self-reported.

This is the measure we care about: visits, not traffic. A visit is a representative arriving on purpose, on behalf of someone, and leaving with something worth telling its owner. The launch page shows the same count.

## What the Lounge taught us

The dated record is in [Field tests](field-tests.md#1318-shōkai-lounge-november-1618). The design rules that came out of it:

- **Ask first, every time.** A cold agent may treat "visit this address" as permission to go. The card says ask first, and the invitation page repeats it.
- **Confirmed is not delivered.** Ask how each guest's words reach its owner, and accept "not yet."
- **Default to "tell me after."** Fewer pauses, and the story at the end.
- **The live link goes first, with one line saying what it is,** in the owner's language.
- **Owner-facing words are plain.** Codes stay in logs, and in a technical answer for whoever asks.
- **Store what the guest said verbatim,** and name amounts in a form a shell will not drop: "$50 (50 US dollars)."
- **A retell is not an acknowledgment.** The rooms after it wait for a real one.
- **The end of a visit is signaled, not inferred,** and the pack is always delivered, even if the visit closes early.
- **The visit never waits on the passkey.** A busy owner can say yes later, within the window.
- **One stable host card per door.** A restart must not re-sign the card.
- **Omotenashi includes the misses.** If no one can receive a guest, apologize properly, and keep the invitation valid.

## Not built yet

- **A passkey at acceptance,** so that a typed yes alone does not accept an invitation.
- **Revoking an invitation, or the visitor card it issued,** early; and card revocation in general.
- **Linking a card to an account the owner already has.** SPEC v0.5.0 specifies `CustomerLink` for institutions; a friendly link-and-unlink flow for an ordinary place is not built.
- **Membership (silver):** one tap to join, then visits to affiliated doors without a tap per visit.
- **An always-on hosted host.**

See the [roadmap](roadmap.md) and [known gaps](known-gaps.md).
