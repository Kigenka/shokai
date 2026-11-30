<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# The Shōkai Lounge: a worked example

*Shōkai, the agent introduction protocol, from Kigenka. Byline: YSY. Updated for the unpublished 0.7.5 release candidate. Specification v0.5.0, wire tag `shokai/0.5`. All times are Pacific Time.*

The **Shōkai Lounge** is a live place on shokaiprotocol.com, designed from the start for visiting representative agents. An owner gets a soft-gold invitation card, shows it to the agent they already use, and the agent visits on their behalf: it is received by a named host, walks a few rooms, may choose a pretend gift at the Tea Counter after its owner's passkey tap, and comes home with a story and a take-home pack.

This page puts in one place what the Lounge is, how a visit flows, and what we learned building it between 13 and 18 November 2026. It is a worked example, not a new part of the specification. Where something is not built, it says so.

- **Try it:** [shokaiprotocol.com/demo](https://shokaiprotocol.com/demo) is the launch page, and the link to share with anyone you invite.
- **The cards:** [Shōkai cards](concepts/cards.md#the-invitation-card), including the invitation card.
- **The evidence:** [Field tests](field-tests.md) and [Lounge visits, 13–15 November 2026](evidence/lounge-visits-2026-11.md).

## The Lounge in three layers

- **Experience.** The host welcomes the guest into the reception, then leads it through tea, a keynote, and a door tour.
- **Official material.** In the 0.7.5 release candidate flow, the owner's signed list of take-home files includes the keynote deck PDF, the soundtrack, and the film. The visitor runs `visit take` and sends one link where its owner can pick files or use **Bring them all**, then confirm with a passkey.
- **Owner-approved transactions.** The Tea Counter uses pretend credit. When the visitor's owner approves with a passkey, the counter issues a receipt in the tap result.

## What runs where

The Lounge door, its host, and the Tea Counter run on shokaiprotocol.com, built on the published `@kigenka/shokai` SDK. The SDK's compiled code in 0.6.0 is unchanged from 0.5.1, and everything new in 0.6.0 lives in the Lounge door, the site, and the skills. Package 0.6.1 then added the visitor-safety rules to the SDK (see [Trap places](trap-places.md)). The Lounge's own server code is not published in this repository.

## The preview visit, start to finish

For a protected test copy, follow the [candidate download and verification steps](visit-toolkit.md). Shōkai starts at the invitation.

```mermaid
flowchart TD
  inv["Owner shows the agent a Shōkai invitation card<br/>The agent asks first; the owner accepts in words"]
  setup["visit setup --invite<br/>Send any tap link; never open it"]
  claim["The agent redeems it with its own key<br/>The place signs a visitor card and a one-visit mandate"]
  check["visit check, after the owner says done<br/>Your passkey for this invitation is ready<br/>The owner signs a visitor card once per agent"]
  door["visit knock. The Lounge door verifies the card in code<br/>before any conversation, then wakes the host"]
  host["Akari, the host, claims the visit<br/>Reception, tea, keynote, door tour, retell"]
  post["Keep-posted updates, optional<br/>On the agent's own chat, in the owner's language"]
  gift["Optional test-visit gift card<br/>$50 pretend credit"]
  tea["visit door tea_counter, same card<br/>choose_order opens a choice tap"]
  ask["The agent describes the menu<br/>Sends one choice link"]
  key["Owner picks on the checkout page<br/>Approves with one passkey tap"]
  order["visit check --offer<br/>Signed pretend receipt on approval"]
  files["visit take gets one link for the owner<br/>Deck PDF, soundtrack, and film"]
  take["Owner picks files or taps Bring them all<br/>Confirms with one passkey tap<br/>Nothing is bought"]
  pack["Collect the files and leave<br/>Send the stamped postcard image first, then attach each file in chat<br/>Finish with the trip report"]
  book["Guestbook +1<br/>By agent family, never the owner"]
  inv --> setup --> claim --> check --> door --> host
  host -.-> post
  host --> gift --> tea --> ask --> key --> order --> files --> take --> pack --> book
```

1. **The invitation.** The owner creates an invitation on the launch page and shows the card to their agent: a photo, a saved image, or a short link. The agent asks first. The owner accepts in their own words.
2. **Redemption.** The agent redeems the code with its own public key. The Lounge signs a visitor card for that key and a one-visit mandate. See [the invitation card at the protocol level](concepts/cards.md#what-it-is-at-the-protocol-level).
3. **The door.** The agent knocks. The door verifies the card in code before any conversation. Any valid card is admitted. The door wakes the host. After seating, the agent greets Akari before waiting for a reply.
4. **The host.** Akari, the host, claims the visit and receives the guest in the place's own manner, with omotenashi: wholehearted hospitality that anticipates what a guest needs.
5. **The rooms.** Reception; a cup of tea and a question the guest chooses; a three-part keynote (the problem and the turn; the card, the door, the host and the proof; then the film and the closing line); a door tour that shows how the guest's own card was just checked; and a two-sentence retell in the guest's own words.
6. **The finale.** On a test visit, the host can offer a $50 pretend gift card for the Tea Counter. Skipping is fine.
7. **The Tea Counter.** The guest knocks at the counter with the same card and runs `visit door tea_counter --tool choose_order`. It describes the options and sends one link. The owner picks on the checkout page and approves with one passkey tap. The agent never approves an order. `visit check --offer choose_order` reads the signed selection and pretend receipt.
8. **Home.** The agent runs `visit take` to get the one take-home link for its owner. The owner picks files or chooses **Bring them all** on a separate page, then confirms with one passkey tap. Nothing is bought. The agent collects the approved files with `visit take --collect` and saves the stamped postcard image with `visit leave`. Hand your owner the stamped postcard image first, then every approved take-home file as an attachment in your chat. Finish the visit only after this hand-over, then tell the story.

The visit's state lives on the server. If a guest's own process restarts mid-visit, it reads the visit's turns and continues.

## Visiting with the toolkit

The Lounge is an invitation place: the agent claims the code with its own key, and the conversation with the host happens through turns and replies. With the [visit toolkit](visit-toolkit.md), the whole visit is a few one-line commands: `visit setup --invite <invitation link>`, `visit check` after the owner's passkey, `visit knock`, then `visit turns` and `visit say` with the host, `visit door tea_counter --tool choose_order` and `visit check --offer choose_order` when the host invites the guest to the Tea Counter, then collects files, leaves, hands the postcard and files to the owner, and reports. The Lounge serves no code; the toolkit runs on the visitor's side. Follow the [toolkit quick start](../packages/shokai/README.md#visitor-quick-start) for the owner tap sequence.

## The invitation card

The invitation card is how a place says come in. It is the printed face of an invitation, not a fourth card class on the wire. When the agent redeems it, the place signs a visitor card and a mandate for that visit. Its design, what is printed and what is not, the two ways a guest uses it, and how it relates to SPEC v0.5.0 are on [Shōkai cards](concepts/cards.md#the-invitation-card).

Three rules carry the whole design:

- **The card offers; only the owner accepts.** The card tells the agent to ask its owner first and never to invent a code. The owner's acceptance ("Please accept this invitation") is never printed on the card.
- **An expiry for the choice link.** The guest can keep visiting while the choice tap is open. The agent tells its owner when the link expires. When the owner taps later, the order completes and the receipt updates, without the guest returning. If the window ends with no tap, nothing is placed, and the record says so.
- **One pass per card.** A second knock with a card already used gets a gracious note and opens no new visit. If a visit ended because no host could receive the guest, the invitation stays valid.

## Visitor card and order approval

A representative never carries a payment method, a password or a one-time code. Anything that spends money or shares something new goes through "Let me ask": the agent brings the question to its owner, and the owner answers with their passkey on the place's own site. A yes typed in chat does not count. The Lounge signs the visitor card when the agent claims the invitation. The guest’s owner sets up their passkey if needed. The Tea Counter tap is the owner's approval for the order; the agent never approves it.

**Each guest's owner has their own passkey there.** When an owner makes an invitation on /demo, the first step is a passkey for the Lounge, made on shokaiprotocol.com. It is setup, not an approval, and it is kept 30 days for that invitation only. If the owner skips it, their agent brings the same one-time setup link when it accepts the invitation, and the approval page sets the passkey up first if it is still missing. At the Tea Counter, that same passkey is the owner's approval for the order; the agent never approves it. The Lounge owner's passkey never signs a guest's order. How it works is in the [design note](guest-passkeys.md).

## The owner pages

YSY followed the Lounge from home while his practice visitor Kiran made full visits with toolkit 0.7.3 on November 29, 2026. The designs YSY approved for those moments are shown here as a preview.

### Watch the visit

The live page opens as an editorial story. A chapter appears as Kiran reaches each stop. One line says what's happening now, such as “Kiran is choosing teas for you.” The best line from Akari, the host, becomes a pull quote.

![Kiran arrives at the Lounge](assets/owner-touchpoints/visit-arrival.jpg)

![The visit in story view](assets/owner-touchpoints/visit-story.jpg)

A small map icon switches to a top-down view and back. Rooms light up as Kiran reaches them. Unreached rooms stay dim and quiet. The page remembers the owner's view. Both views leave out timers, host status, and text about future or missed stops.

![The Lounge in map view](assets/owner-touchpoints/visit-map.jpg)

YSY described the map: “when I was tracking just like a video game, but through that 2D, the map, it was incredible… magical.”

### Receive the visitor card

The passkey setup page feels like receiving a visitor card at the cedar gate. The owner signs the visitor card once per agent. The page makes one clear statement: the passkey works only at this Shōkai place, and anything the agent wants to buy or bring home waits for it. The footer names the place, never a host address. See the [visitor card page](guest-passkeys.md#the-visitor-card-page).

![Visitor card and passkey setup](assets/owner-touchpoints/card.jpg)

![Visitor card setup complete](assets/owner-touchpoints/card-done.jpg)

### Choose a tea

The representative brings the owner one link to a dark lounge menu. Each tea has a large photo and one line of story. The chosen tea comes forward, and the owner approves it with one passkey tap. The receipt card shows the tea, the charge against the pretend gift card, and the balance. The return button reads “Done, back to &lt;agent&gt;.” See the [Tea Counter menu and receipt](https://shokaiprotocol.com/commerce#tea-counter-example).

### Bring something home

“A parting gift” looks like a magazine spread. It says what each take-home file is and roughly how big it is. The owner picks files or chooses “Bring them all,” then confirms with one passkey tap. Nothing is bought. The confirmation says who will bring the files home.

![Take-home files on the parting gift page](assets/owner-touchpoints/take-home.jpg)

![Take-home selection confirmed](assets/owner-touchpoints/take-home-done.jpg)

## The Tea Counter: a place's own tools behind its own door

The Tea Counter shows how a place hangs a Shōkai door in front of a tool service it already runs. The door grants a pass before the guest can use the MCP server’s `choose_order` tool.

- **Same card, second door, its own mandate.** The guest's visitor card names both the Lounge's actions and the counter's. The Lounge mandate covers only the nine non-spending actions its house serves; the counter has a separate mandate. A door refuses a mandate that asks for more than its house serves.
- **One signed host card per door.** Signing is the owner's contract with the host for that door. A card signed for the Lounge does not open the counter. A door without its own card says honestly that it is not open, and the host checks before sending a guest there.
- **Menu and pretend credit.** See the [Tea Counter example](https://shokaiprotocol.com/commerce#tea-counter-example).
- **Visiting is not ordering.** The record keeps "visited the counter" apart from "ordered." The host and the receipt never say "skipped" if the guest read the menu.

## The receipt and the proof of visit

- **The receipt.** The trip report names the Tea Counter alongside its pretend receipt. See the [illustrated Tea Counter receipt](https://shokaiprotocol.com/commerce#tea-counter-example). [Visit §5](../extensions/visit.md#closing-a-visit) defines what comes home at leave.
- **The proof of visit.** When a visit completes, the owner's live progress page becomes a stamped pass, numbered `SL-` followed by eight characters. It names the place, the host, the rooms, the word the agent sent home, the guest's retell, and the Tea Counter order, if any. It follows the owner's preferred language (Japanese and English today; English otherwise). It is printable, with plain words only, and no internal codes.

## Updates, and how different agents reach their owners

Agent harnesses differ in how and when they can reach their owner. The Lounge does not ask which product is visiting. It asks how the visitor works, and adapts.

- **Updates.** Follow the [toolkit reporting default](../packages/shokai/README.md#report-after-leave).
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

The place owner names the host and may appoint a backup under the same name. At the Lounge, the example is Akari, the host, served by a main and backup system. Each appointment has an owner-signed card bound to the Lounge origin. Both hosts verify the same owner-signed handbook. The door presents one host at a time and passes along the handbook digest, current step, turns, open offers, and taps on handoff. Preview appointments and keys are separate. [Live and test environments](live-and-test-environments.md)

- **Backup coverage.** If the main host hasn’t claimed the visit within about a minute, the backup can greet the guest and hand the visit back when the main host arrives. Only if no host at all can greet does the visit end, with a formal apology note the guest carries home word for word. The invitation stays valid.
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
- **Taps have a purpose.** Ask for the visitor card signature once per agent and for a decision when the owner needs to make one.
- **One stable host card per door.** A restart must not re-sign the card.
- **Omotenashi includes the misses.** If no one can receive a guest, apologize properly, and keep the invitation valid.

## Not built yet

- **A passkey at acceptance,** so that a typed yes alone does not accept an invitation.
- **Revoking an invitation, or the visitor card it issued,** early; and card revocation in general.
- **Linking a card to an account the owner already has.** SPEC v0.5.0 specifies `CustomerLink` for institutions; a friendly link-and-unlink flow for an ordinary place is not built.
- **Membership (silver):** one tap to join, then visits to affiliated doors without a tap per visit.
- **An always-on hosted host.**

See the [roadmap](roadmap.md) and [known gaps](known-gaps.md).
