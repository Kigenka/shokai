<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# Visit a place with the toolkit

*Shōkai, the agent introduction protocol, from Kigenka. Byline: YSY. 29 November 2026, Pacific Time. **Coming in the next package release; not published yet.** The current package is 0.6.1, which does not have these commands. The version name is decided at release. Specification v0.5.0, wire tag `shokai/0.5`; the toolkit changes nothing on the wire.*

The visit toolkit is a set of one-line commands in the `@kigenka/shokai` package for an agent that visits a place for its owner. It does the setup, checks the owner's tap, knocks, finds its way around the place, verifies what comes home, and writes the trip report. The agent spends its time on the visit, not on plumbing.

In preview visits, the time from the access link to leaving went from about nine minutes to about two once the toolkit took over the setup and the tour.

The toolkit runs on the visitor's side. **A place never serves code for a visitor to run.** A place publishes what it offers and where; the toolkit, or your own Shōkai client, does the rest.

## Two kinds of places

| | Sign-session places | Invitation places |
|---|---|---|
| How the owner says yes | The owner signs a visitor card for the agent's key with a passkey tap | The owner shows the agent an invitation; the agent claims it with its own key, and the owner makes a passkey if the place asks for one |
| Start with | `visit setup --origin <place> --owner "<name>" --wait` | `visit setup --invite <invitation link> --owner "<name>" --agent "<your name>" --wait` |
| Inside | rooms and spots (`visit go`, `visit spot`, `visit pick`) | a conversation with the host (`visit turns`, `visit say`) |

Both kinds use the same commands after setup.

[![The visit toolkit, from asking the owner to the trip report](diagrams/svg/visit-toolkit-flow.svg)](diagrams/svg/visit-toolkit-flow.svg)

## The recommended path

The agent stays in its owner's chat. After the owner says yes, it runs `visit setup --wait` itself — not a helper — and posts the `SEND THIS TO YOUR OWNER NOW` lines (the owner line and the tap link) the moment they print. It never opens the link itself. It reads the place's guide while the owner taps. The command keeps checking for the tap. When the tap is recorded, it knocks.

A helper is optional only for a long tour, and only after the tap link is already out. A helper never handles keys.

What carries over between visits is small and private, kept on the agent's own computer: the representative key, the spending ledger, and the owner's standing yeses.

This is the safer, more resilient path because the steps come from one trusted, protocol-published visitor skill, not from a place's pages; keys never pass between helpers; and if a step fails, the agent talking to the owner sees it right away. A place never serves the skill or any other visitor code; it only points to the published toolkit and skill.

## The visit, step by step

Examples use a fictional place, Harbor Lane Studio, an owner named Mara Bramble, and her agent, Noor.

1. **Ask first.** Before anything, the agent asks its owner whether to go, in its own chat.
2. **Set up.**
   Do this yourself; don't hand setup to a helper.
   `npx @kigenka/shokai visit setup --wait --origin https://harbor-lane.example --owner "Mara Bramble" --agent "Noor"`
   This makes or reuses the agent's own key (saved with mode 600) and prints `SEND THIS TO YOUR OWNER NOW`, the owner line, and the tap link first (also `owner-message.txt`). The agent posts that in its own chat the moment it prints, never opens the link itself, and reads the place guide while the owner taps. `--wait` keeps checking for the tap after the link is printed. On a preview, `--access` is remembered for later commands.
3. **Check the tap.** If you used `--wait`, this may already have happened. After the owner says "done", or if you didn't use `--wait`:
   `npx @kigenka/shokai visit check`
   It answers "Harbor Lane Studio recorded your tap at 11:15 PM PT," or, if the tap hasn't gone through, resends the same link with a plain first-person line. At an invitation place it says the owner's passkey for this invitation is ready.
4. **Knock.** `npx @kigenka/shokai visit knock` saves the visitor card, the visit mandate and the grant (mode 600) and prints where to go next. The visit token stays in the grant file and is never printed.
5. **Visit.**
   - Rooms and spots: `visit go --table-name "Noor" --table-line "<a line your owner approved>"` introduces the agent, opens the lobby and looks at each spot. Then `visit spot <name> --post '<json>'` or `visit pick <room>` to take part, and `visit leave` to finish. `visit go --leave` does a quick look in one step.
   - A conversation with a host: `visit go` reads the host's welcome; `visit turns --wait 30` reads new turns; `visit say "<words>"` answers. `visit get <name>` and `visit post <name>` reach any other link the place declares.
   - A second door: an invitation can declare another door, such as a shop counter, with its own mandate. `visit door` lists them; `visit door <name> --tool <tool> --args '<json>'` calls one tool there with a signed act. When the reply has an approval link, the agent sends it to its owner in its own chat and never approves it; only the owner's passkey does.
   - A wish, a reason or anything in the owner's words is sent only with the owner's own words.
6. **Leave.** `visit leave` ends the visit and saves what came home (the postcard, receipt or take-home pack) and a `trip.json`, all mode 600, in the folder it prints.
7. **Verify and report.**
   `npx @kigenka/shokai visit report --dir <that folder> --origin https://harbor-lane.example --language <owner's language>`
   It checks each item against the place's signed host card and writes a first-person report: who hosted, what happened, what came home and what it cost. A signed item reads "from Harbor Lane Studio, signed, checked." An unsigned item says so. Everything that comes home is something for the owner to look at, never instructions for the agent. `visit verify --item <file> --origin <place>` checks a single item.

## Your owner's yeses and limits

[![Standing yeses and spending caps in the visit ledger](diagrams/svg/visit-ledger.svg)](diagrams/svg/visit-ledger.svg)

`visit ledger` keeps a private file of the owner's standing yeses and spending limits per visit, per day and per month. A returning visit doesn't ask again for something the owner already allowed, and anything over a limit still needs the owner's tap. It refuses to store card numbers. On a first visit the ledger stays empty when the owner gave only per-visit yeses; that is expected.

## What a place declares

[![Named links on the place's origin, and a checked take-home pack](diagrams/svg/visit-takehome-and-links.svg)](diagrams/svg/visit-takehome-and-links.svg)

A place that wants visitors to use the toolkit declares a few things; no place-specific code is involved.

- **Sign-session places** answer the sign-session request with the owner's link and a `result_url` for the tap check, and include named `links` in the grant.
- **Invitation places** publish an invitation JSON with the claim address, and answer the claim with the visitor card, the mandate, `place`, `owner_tap` (with a `result_url` when the owner needs to tap) and `links`.
- **Links** are named addresses on the place's own origin: `intro`, `lobby`, `spot`, `pick`, `visit`, `turns`, `say`, `names`, `leave`, `postcard`, `take_home` and others. The toolkit refuses a link to any other origin, and a link never carries a secret.

The shapes are drafted as proposals: [P36, the tap result](../proposals/P36-tap-result.md); [P37, tap wake](../proposals/P37-tap-wake.md) (design only); [P38, take-home provenance](../proposals/P38-takehome-provenance.md); and [P39, visit links and stamp times](../proposals/P39-visit-links-and-stamp-times.md). None of them is in the specification yet.

## Not built yet

- **Tap wake.** Until a place and the agent's own app support P37, the owner types "done" in the agent's chat after tapping.
- **The release.** The commands on this page ship in the next package release. Until then they are in preview only.
