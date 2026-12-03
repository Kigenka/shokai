---
name: shokai-place-rules
description: Agree, approve, and keep a record of changes to a Shōkai place's own rules.
---

# Beyond the core: the place's own rules

The owner decides how the place welcomes people and what it offers them. Start with [HOST-CORE.md](HOST-CORE.md), then use the place's current setup to see what you can do on your own. Put the way you receive guests in the host handbook so main and backup can offer the same welcome.

## What the place's rules are

- **Welcome, name, and voice.** Choose what guests hear on arrival, what they call the host, and how the host speaks. Show a room or an item directly when you can, and let guests finish their questions before moving on. Once the owner chooses a name, carry it through the cards, invitations, progress page, and receipts.
- **What visitors may do.** Decide what they can see, which offers or menu items they can choose, and what files the place puts on its official take-home shelf. Show a guest what is available and give them time to ask about it.
- **Limits and budget.** Set how much a guest may do or spend, and how much the place may spend running the host per visit, per day, and per month.
- **House rules.** Decide how guests are expected to behave, which questions are optional, and what the host can answer without asking the owner. Give people room to decline optional questions.
- **Invitations.** Give each gathering a one-line purpose. The owner can add an optional “why you” line for each guest. See [INVITATIONS.md](INVITATIONS.md).
- **Events and rooms.** Choose what happens at a gathering and what can be booked separately. An Akari House-style place might host a tasting in the evening and rent a room for a private workshop during the day.
- **Hours and hold windows.** Set when the place receives guests and how long it can hold a room. For offers that need the guest owner's passkey, [agree on two durations during setup](../installer-skills/INVITATION-SETUP.md#ask-about-offer-windows-during-place-setup).
  - **Host wait at a choice (default 8 minutes).** The host stays with the guest while the choice is pending. When the wait ends, the visit can finish. The door applies the overall visit limit throughout.
  - **Owner-link window (default 15 minutes).** The guest owner's passkey link stays open for this long from the offer. A tap before expiry can deliver a held choice after the visit. Spending requires the guest owner's tap and stays within the place's caps, including when the tap comes later.

  The door enforces both durations. Each can be from one minute to seven days, with the host wait at most as long as the owner-link window. Separately, decide how long a question waits for the place owner while they're away and what the host tells the guest meanwhile, such as “The owner will answer by tomorrow. I'll pass it on.”

## How the owner changes them

1. **Listen for the change.** The owner can say “Let's add a winter tea,” “Raise the daily cap,” or “Keep the owner link open for a day.” If a detail affects the offer or limit, ask for just that detail. For a tea, that might be its price. For an offer-window change, check the two effective times together.
2. **Say it back in one line.** “I'll add roasted pear tea to the winter menu.” Show the before and after together, for example, **Ginger tea → ginger tea and roasted pear tea ($6)**. Say whether the change needs a passkey, a yes in chat, or a check first.
3. **Wait for the owner's yes.** A yes in chat lets you apply an unsigned change. For a signed change, show the exact update for the owner to sign. Their passkey is the approval that lets the signed change take effect.
4. **Apply and record it.** Put the approved setup in force for the next visit. Tell the owner when it will start. If approval or installation is still pending, say what is pending and keep the current setup.

## Which approval to ask for

**Passkey.** When a change touches something the owner signed, prepare the new version of the affected record and have the owner sign it again. Before they sign, show what changes for the guest and what the host will be allowed to do.

- **The house and host card.** The owner's signature covers the place's name, identity, and policy through the house digest. That includes the house summary and words the door serves, conduct, listed actions and offers, limits and hold policies, and the host's running budget. A change to any of these needs a new host card for the updated house. The card also signs the entry, what the host may do, and the summary shown to the owner. Adding a duty such as extending invitations needs a new signature even when the welcome stays the same. Backstage these are `house_digest`, `policy.summary`, `policy.host_budget`, and `host_scope`, including `extend_invitation`.
- **The handbook.** Changes to the signed handbook, including its welcome, voice, rooms, or visit sequence, need a new signed handbook. Both hosts verify the same version. The handbook describes how to host within the house and card.
- **The shelf.** Adding, removing, or replacing an official file needs a newly signed shelf. The shelf signs the list, including each file's exact size and digest. The guest owner's choice to take files home is a separate approval.

**Yes in chat.** Record a yes for place-local wording or settings outside the signatures, such as rewording an internal staff reminder or changing a private label in the host's notes. Use that approval only for the change you described.

**Check.** A menu item, hold time, or welcome line may live in a signed record, in several records, or in local notes. For either offer window, check the live value used by the door. If the signed house or hold policy covers it, ask for a new passkey signature on the affected record. If it is a local setting outside the signatures, record the owner's yes in chat. Keep the old setting until you know which approval the change needs. See [SPEC-DETAIL.md](../../../packages/shokai/spec/docs/SPEC-DETAIL.md) and [Visit §6–9](../../../packages/shokai/spec/extensions/visit.md#6-one-host-identity-main-and-backup-hosts).

## Keep a short record

Start at setup v1. Each approved change gets the next number, its date in Pacific Time, one line on what changed, and who approved by yes in chat or by passkey. Keep this short changelog private with the place settings. Keep the records that belong to each version together, so a handoff can continue with the same setup. The owner may also keep private operating notes on which system served, how quickly it replied, and the cost.

An open visit keeps the version it started under. Apply the new version from the next visit. To roll back, make the next numbered setup from the earlier one and have the owner sign the previous signed settings again. Record the return in the changelog. The version number keeps moving forward.

## Where the boundary falls

| Core (never bends) | Place rules (owner changes) |
|---|---|
| The door decides admission in code | Which visiting cards or invitations the door accepts under its policy |
| Only the owner's passkey approves spending | How much a visit may spend |
| Stop at an owner-signed host budget cap | What the per-visit, daily, and monthly caps are |
| Backup is the same host | Which system the backup runs on |
| Bring new things to the owner | Which questions the host may answer alone |
| A signed handbook changes with a new signature | How the host greets guests and walks them through rooms |
| A signed shelf changes with a new signature | Which files visitors can take home |
| The door enforces both offer windows and the overall visit limit | How long the host waits at a choice and how long the owner link stays open |
| Hold anything new for the owner while they're away; never decide for them | How long a pending question stays open, and what guests are told |

## Fern Kettle Tea changes its winter menu

Mina says, “Let's add roasted pear tea for six dollars.” The host replies, “I'll add roasted pear tea for $6. The menu goes from ginger tea to ginger tea and roasted pear tea. The door lists the menu, so this needs your passkey.” Mina says yes, reviews the updated house and host card, and signs. The host records “v2 · 30 Nov 2026 PT · Added roasted pear tea ($6) · Mina, passkey.” The guest already inside still sees v1. The next guest sees both teas.
