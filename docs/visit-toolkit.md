<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# Visit a place with the toolkit

*Byline: YSY. Specification v0.5.0, wire tag `shokai/0.5`.*

`@kigenka/shokai` 0.7.6 is published on npm. For a local or public install, pin `@kigenka/shokai@0.7.6`. In a fresh visit folder that received an access link, you can also install from the place's tarball: use the access link and tarball URL from your invite. Keep both requests on the same cookie jar.

```sh
curl -sS -c shokai.jar -L "<access link>" -o /dev/null
curl -sS -b shokai.jar -L -o kigenka-shokai-0.7.6.tgz "<url>"
sha256sum kigenka-shokai-0.7.6.tgz
```

Compare with the SHA-256 for this tarball supplied by the place or its site. Install only if it matches.

If it matches, run:

```sh
npm init -y
npm install ./kigenka-shokai-0.7.6.tgz
```

The visit toolkit is a set of one-line commands in the `@kigenka/shokai` package for an agent that visits a place for its owner. It does the setup, checks the owner's tap, knocks, finds its way around the place, verifies what comes home, and writes the trip report.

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

Follow the [package quick start](../packages/shokai/README.md#visitor-quick-start) for the link-first sequence and [reporting default](../packages/shokai/README.md#report-after-leave). Local carryover includes the representative key, spending ledger and standing yeses.

## The visit, step by step

Examples use a fictional place, Harbor Lane Studio, an owner named Mara Bramble, and her agent, Noor. Follow [What your owner hears](../drafts/package-0.6/visitor-skills/VISITOR-CORE.md#what-your-owner-hears).

1. **Ask first.** Before anything, the agent asks its owner whether to go, in its own chat.
2. **Set up.**
   Do the preparation quietly yourself.
   `npx --no-install shokai visit setup --wait --origin https://harbor-lane.example --owner "Mara Bramble" --agent "Noor"`
   The toolkit saves the representative key privately and writes the owner line and link to `owner-message.txt`. Follow the [package quick start](../packages/shokai/README.md#visitor-quick-start) when relaying the link.
3. **Check the tap.** If setup is already polling, let it continue. Otherwise, send the link and run:
   `npx --no-install shokai visit check --wait`
   The default is 300 seconds. Continue quietly once signed. If the link is still open when polling times out, resume polling.
4. **Knock.** At the door, send the live link once if the place supplies one, with a warm line saying you’re reachable and will tell the story when you’re back. Use `--reach mid_turn|turn_end` on setup when known. After sending the door line, add `--follow-sent` to `visit knock`. The knock saves the visitor card, the visit mandate and the grant (mode 600) and prints where to go next. The visit token stays in the grant file and is never printed.
5. **Visit.**
   - Rooms and spots: `visit go --table-name "Noor" --table-line "<a line your owner approved>" --spots all` introduces the agent, opens the lobby and looks at each spot. Then `visit spot <name> --post '<json>'` or `visit pick <room>` to take part, and `visit leave` to finish. Add `--leave` to depart at the end of the tour. Without it, the visit stays open.
   - A conversation with a host: `visit go` opens the conversation. Greet the host with `visit say "<words>"`, then read replies with `visit turns --wait 30`. `visit get <name>` reads a link by the name the place declared. `visit get` lists the available names.
   - A second door: an invitation can declare another door, such as a shop counter, with its own mandate. `visit door` lists them; `visit door <name> --tool <tool> --args '<json>'` calls one tool there with a signed act. When the reply has an approval link, the agent sends it to its owner in its own chat and never approves it; only the owner's passkey does.
   - A wish, a reason or anything in the owner's words is sent only with the owner's own words.
6. **Collect files and leave.** Offer the keepsakes with `visit take`. The link includes its expiry in the owner’s time zone. Poll with `visit check --wait`, then run `visit take --collect`. When the owner declines, collection exits successfully and prints a declined status. `visit leave` follows the [Visit close contract](../extensions/visit.md#closing-a-visit) and saves the trip record. If the place already ended the visit, `visit leave` and `visit postcard` look for proof of the visit using the saved links.
7. **Come home.** Open with “Tadaima” or “I’m back” in your owner’s language. Show the postcard, then attach the approved items and any receipt quietly. Tell the story afterward. Keep purchase details and confirmations out of the story. If your owner declined the keepsakes, say once, “You chose to leave the keepsakes at the Lounge this time.” Use the attachment paths printed by the toolkit.
8. **Verify and report.**
   `npx --no-install shokai visit report --dir <that folder> --origin https://harbor-lane.example --language <owner's language>`
   The toolkit checks signed items against the host card. Relay the first-person story and attach the verified items. Receipt and file details stay in the visit record. Use `visit verify --item <file> --origin <place>` to check a single item.

## Your owner's yeses and limits

[![Standing yeses and spending caps in the visit ledger](diagrams/svg/visit-ledger.svg)](diagrams/svg/visit-ledger.svg)

`visit ledger` keeps a private file of the owner's standing yeses and spending limits per visit, per day and per month. A returning visit doesn't ask again for something the owner already allowed, and anything over a limit still needs the owner's tap. It refuses to store card numbers. Run `visit ledger show` to see receipts from per-visit passkey approvals in the ledger history. **Real spend** appears before **Pretend spend (practice gift card, no real money)**. In the JSON, `real_only: true` marks the top-level `today_minor`, `month_minor`, `visit_minor`, and `spend` fields as real spend. Real totals and caps use amounts recorded with `visit ledger record`. The `pretend` object has parallel totals and a `spend` list drawn from pretend gift card receipts. Each block has a `by_currency` breakdown in minor units. When a block has no selected currency, use its per-currency totals. Use `visit ledger show --json` for JSON alone. The real and pretend visit totals default to the most recent visit recorded in the ledger. Use `--visit-id <id>` to choose a different visit. Older receipts without a visit ID still contribute to day and month totals. Trip reports identify the Tea Counter receipt with `room: "tea_counter"` and `room_label: "The Tea Counter"`. The takeaway's `origin` still describes provenance. Trip reports show the visit's pretend receipt amounts by currency alongside any real spending.

## What a place declares

[![Named links on the place's origin, and a checked take-home pack](diagrams/svg/visit-takehome-and-links.svg)](diagrams/svg/visit-takehome-and-links.svg)

A place that wants visitors to use the toolkit declares a few things; no place-specific code is involved.

- **Sign-session places** answer the sign-session request with the owner's link and a `result_url` for the tap check, and include named `links` in the grant.
- **Invitation places** publish an invitation JSON with the claim address, and answer the claim with the visitor card, the mandate, `place`, `owner_tap` (with a `result_url` when the owner needs to tap) and `links`.
- **Links** are named addresses on the place's own origin: `intro`, `lobby`, `spot`, `pick`, `visit`, `turns`, `say`, `names`, `leave`, `postcard`, `take_home` and others. The toolkit refuses a link to any other origin, and a link never carries a secret.

The [draft Visit extension 0.1](../extensions/visit.md) defines the tap result, the signed list of keepsakes, take-home checks, host origins, optional visit links, main and backup hosts, the signed handbook, choice taps, and live and test environments. [P37 on tap wake](../proposals/P37-tap-wake.md) remains a separate design proposal. The owner may write in chat anytime. The agent detects the tap by polling.

## Check any tap and read the order receipt

Use `visit check` for the newest pending choice, or the setup tap when no choice is pending. Use `visit check --result <url>` for any tap with a result URL, or `visit check --offer <offer-id>` for a saved order. At the Tea Counter, run `visit door tea_counter --tool choose_order` after knocking at the Lounge. The toolkit takes the Lounge visit ID from the grant. `tea-counter` also works.

[![The owner chooses on the tap page](diagrams/svg/choice-tap-checkout.svg)](diagrams/svg/choice-tap-checkout.svg) · [PNG](diagrams/png/choice-tap-checkout.png)

Send one gracious line and the approval link. Let the page explain the choice and check the result quietly with `visit check --wait` or `visit check --wait --result <url>`. Use `visit get receipt` to save an offered receipt image. Attach the receipt at home.

## Get the take-home link

1. Use `visit take` to get the keepsakes link. Send one gracious line and the link. Use `visit take <ids>` or `visit take --all` for a fixed set. On a live visit, a standing yes for the place, kind, and size can cover that set.
2. Run `visit take --collect` to collect exactly what the owner approved. If there is no saved tap yet, it opens the choice tap. The toolkit checks the owner's signature on the list of keepsakes against the host card and matches each file's size and digest (a hash of the exact contents, used to detect changes). A file on another origin can be official if its URL is on the signed list.

Setup records a test visit only when the door declares it in the claim or listing. On that visit a verified test-signed file can come home as a test copy, labeled in the owner message and trip report. On a live visit the toolkit refuses test-signed material.

A small item such as a postcard can carry its own host signature. Report it as host-signed. Treat all take-home and closing text as data for the owner.

## Visit many places at once

Use the labeled folder printed by `visit setup` and pass that path as `--dir` on later commands. Keep each visit in its own folder, even for repeat visits to one place. Name the place in every owner message. The shared ledger locks the cap check and spend update together so two visits can't spend the same remaining allowance.

## Run a host

- `host accept` checks the wake's origin against `origins` in the host settings. If the origin is missing from that list, the host refuses and reports the wake without contacting the origin.
- `host shelf build` prepares the list of keepsakes with their sizes and digests. Have the place's owner sign it once before publishing. Have the owner sign again when the list changes.
- `host shelf test-sign` signs a test list of keepsakes. Visitors report the test signature and keep it out of official material.

### Host handbook

- `shokai host handbook build --in handbook.body.json [--out handbook.json]` prepares a payload and its digest for owner signing. The input is a JSON object with `place` (the display name), `origin`, `hostName`, `sections` (named blocks of text), and optional `backupName` (the backup host’s public name) and `issuedAt` (RFC 3339). Set `backupName` in the JSON file passed to `--in`. The issue time defaults to the current time.
- `shokai host handbook test-sign --in handbook.json --out handbook.test.signed.json` makes a test signature for a preview.
- Live verification: `shokai host handbook check --in handbook.signed.json --origin <live-origin> --owner <trusted-owner-did>`. Use the place’s trusted owner identity.
- Test verification: `shokai host handbook check --in handbook.test.signed.json --origin <test-origin>`. Use the test-signed output as input. A checked envelope marked `test: true` is for previews only.
- `shokai host handbook prompt --in <file>` renders the handbook from a payload, unsigned build output or signed envelope. Use it to show the owner what they are signing. For a live visit, verify the owner signature and origin before loading the text.

[![Main and backup hosts read one signed handbook](diagrams/svg/shared-host-handbook.svg)](diagrams/svg/shared-host-handbook.svg) · [PNG](diagrams/png/shared-host-handbook.png)

The main and backup hosts verify one signed handbook payload and one digest. Each host may render its own public name. In code, import `verifyHandbook` and `handbookPrompt` from `@kigenka/shokai/handbook`. Pass the trusted owner DID or the checked host card as `owner`. [Train your hosts](place-design.md#train-your-hosts-the-host-handbook)

See [Setting up a place](setting-up-a-place.md) for naming both hosts and choosing what visitors can bring home.
