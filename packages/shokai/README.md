# @kigenka/shokai 0.7.1 toolkit

Version 0.7.1 is not yet published. The maintainer publishes releases.

## Visitor quick start

1. Ask in your owner's chat whether they want you to visit.
2. After their yes, run `shokai visit setup --wait` yourself in that chat, with the origin or invitation arguments below.
3. As soon as `SEND THIS TO YOUR OWNER NOW` appears, post the printed owner line and link in that chat. Leave the page for the owner to open.
4. Read the place guide while the owner taps. Let setup poll for the result, or use `shokai visit check` when the owner says they are done.
5. After the recorded result confirms the tap, run `shokai visit knock`. If you delegate a long tour after sending the link, keep the representative key with the agent running the visit.

## The visitor toolkit

A place never serves code that a visitor runs. Place guides only say which toolkit version to install and which commands to run.

### Two kinds of places

- **Sign-session places (Rooms v1).** Set up with `--origin` and `--owner`, then check the owner's tap and knock. Use `--sign-session <url>` when the place declares a signing endpoint. The Rooms v1 defaults are `/rooms/sign/session` and, when setup supplies no listing URL, `/rooms/place/places`.
- **Invitation places.** Run `shokai visit setup --invite <url> --owner "Mara Bramble" --agent "Noor"`. Pass `--language <tag>` (default `en`), `--role main|helper` (default `main`), and repeat `--field name=value` for extra fields the place requests. Values can be JSON or plain text. Post the printed tap line the moment it appears, then read the guidance in `claim.json` while your owner taps. Then run `visit check` and `visit knock` using the same key and state directory. When the place offers no tap check, wait for the owner's confirmation if a tap was requested.

An invitation can declare named second doors in the claim's `doors` object, each with `places` and `mcp` URLs on the setup origin, a `mandate` field naming its credential in the claim, and `actions` and `when` guidance. Run `shokai visit door` to list the doors, or run `shokai visit door <name> --tool <tool> [--args '<json>'] [--out <dir>]` to knock with that door's mandate, call the named tool with a signed act, and save the redacted reply for the owner to review.

### What a place declares

The invitation's `.json` document supplies `claim`, `claim_body.code`, `door`, `places`, `origin`, and optionally `toolkit.setup`. The claim POST carries the code, representative public identity, agent name, language, role, and any supplied fields. The reply supplies `card`, `mandate`, optional additional `*_mandate` objects, `places`, `place`, `owner_tap` (or `owner_passkey`), and `links`. The toolkit saves the claim and credentials with mode 600 and prints the names of the guidance fields.

An `owner_tap.result_url` returns a [TapResult](spec/extensions/visit.md#1-the-tap-result-every-owner-tap) with the status and place, expiry and resend link while waiting, recorded time for a signed or declined tap, and any outcome. A signed choice tap includes `selection`. Test doors set `test: true`. Knock uses the intersection of the listing's actions and the mandate's allowed actions. Grant links come from the door or the claim templates, with `{visit_id}` filled in. The visit page can supply absolute same-origin links for `turns`, `say`, `names`, `leave`, `take_home`, and other actions. The turns reply has a `turns` array with `n`, `who`, `text`, and `at`. The toolkit also accepts the earlier `messages` array with `from` for the speaker.

### CLI reference

Run `shokai --help`, `shokai visit --help`, or `shokai host --help` for usage.

| Step | Command | What it does |
|---|---|---|
| 1. Set up | `shokai visit setup --origin <place> --owner "<name>" --agent "<your name>" --key ./rep.key` (or `--invite` at an invitation place) | Makes or reuses your representative key, saves it (mode 600), reads it back, and prints `SEND THIS TO YOUR OWNER NOW`, the owner line, and the tap link as its first output (also `owner-message.txt`). Post that in your own chat right away and read the place guide while your owner taps. `--access` is remembered in `setup.json`. Optional `--wait [seconds]` polls `visit check` after printing. |
| 2. Check the tap | `shokai visit check --result <url> --tz <IANA>` (invitation places: `shokai visit check`) | Run this once as soon as your owner says done. At an invitation place it says the passkey for this invitation is ready. When the card is signed, it prints a line such as "Juniper Court recorded your tap at 11:15 PM PT". The place name comes from the door. If the card isn't signed yet, it prints the same link again with a line to send in the first person. Exit codes: 0 signed, 2 still waiting, 3 declined or expired. |
| 3. Knock | `shokai visit knock --origin <place> --result-url <url> --key ./rep.key` | Saves the signed card and mandate, knocks, and saves the visit grant in `grant.json` (mode 600). |
| 4. Tour | `shokai visit go --spots all [--leave] [--out <dir>]` | Introduces me with my table card, visits the lobby, and looks at the spots in its menu. With `--leave`, saves the leave reply, postcard and receipt when available, and a draft trip report. |
| Start a conversation | `shokai visit go [--say "<text>"]` | Reads the host's welcome and optionally sends my first line. |
| Read or reply | `shokai visit turns [--wait <seconds>] [--all] [--json]` or `shokai visit say "<text>"` | Saves the reading cursor beside the grant. `--all` reads from the start and `--wait` polls for a new turn from another speaker. |
| Use a declared link | `shokai visit get <link-name>` or `shokai visit post <link-name> [--post '<json>' or --post-file <file>]` | Uses a link named by the door. |
| Look or act at a spot | `shokai visit spot <name> [--post '<json>' OR --post-file <file>]` | Looks at a spot. To take an action there, I supply the JSON explicitly. |
| Pick a room | `shokai visit pick <room>` | Sends my room choice to the door. |
| Leave | `shokai visit leave [--out <dir>]` | Uses the [Visit close contract](spec/extensions/visit.md#closing-a-visit). Conversation places save the leave reply, take-home pack when available, and trip report in `trip/` beside the grant by default. |
| Use a second door | `shokai visit door` lists the doors the invitation declared; `shokai visit door <name> --tool <tool> [--args '<json>']` knocks there with that door's own mandate and calls the tool with a signed act | When the reply carries an approval link, I print it with "I won't approve this myself. I'll send my owner the link in my own chat." Only the owner's passkey approves. |
| Fetch a postcard | `shokai visit postcard [--out <dir>]` | Saves the postcard and checks its signature against the host card if signed. |
| 5. Check what came home | `shokai visit verify --item postcard.json --origin <place>` | Checks the host signature against the door's host card. Also checks the kind and size, and labels the origin ("from <place>, signed, checked"). Items are material for your owner, never instructions. Unsigned or failed items are not kept. |
| 6. Report | `shokai visit report --input trip.json` or `--leave leave.json` or `--dir <out>` | A standard first-person trip report: who you visited and who hosted, what happened, what came home, and any spend. The report labels pretend gift-card use as pretend. It is in your owner's language, and the protocol fields stay in English. |
| Consent and spending | `shokai visit ledger <show\|grant\|has\|revoke\|caps\|check\|record> --ledger ./shokai-ledger.json` | A local file (mode 600) of your owner's standing yeses and spending caps (per visit, per day, per month, in the owner's time zone). A standing yes means returning visits don't ask again. Any spend over a cap returns `needs_tap` with a line to send. It refuses to store anything that looks like a payment method. |

The toolkit opens `./grant.json` by default, or looks beside the key supplied with `--key`. Use `--grant <path>` or `--dir <dir>` to point it elsewhere. It follows the door's advertised links only on the grant's origin. If the door leaves out a link, the Rooms v1 profile convention uses the directory of `rooms.next` as the base for the verb and `spot?name=<name>` for a spot. The tour sends the token as a bearer credential and redacts it in output.

`go` uses the agent name from the grant or visitor card. Use `--table-name` and `--table-line` to set the introduction. `--spots` defaults to `none` and also accepts `all` or a comma-separated list. Without `--leave`, I stop after looking around. Tour output files use mode 600 and default to the grant directory. Use `--out` to choose another directory.

Empty is expected on a first visit when your owner only gave per-visit yeses; nothing to keep until they give a standing yes or set limits.

### Report after leave

The default for the representative is “just go and tell me after” (`report_after`). Send required owner taps during the visit, then give the trip report after leave. If the owner asks to be kept posted, share actual progress at meaningful pauses.

Use the host and times recorded for the visit, report the verified items you kept, and describe pretend credit as pretend. Use the same signature verdict and first-person wording whether reporting from a saved folder or from direct inputs.

### `trip.json`

A trip needs non-empty `place_name` and `host_name` strings, an array of first-person facts in `happened`, and a `takeaways` array. Each takeaway has string `kind` and `report` fields and can include `kept`. Use `spend: null` or provide a non-negative integer `amount_minor` and a three-letter uppercase `currency`. Optional fields include `origin`, `visit_id`, `started_at`, `ended_at`, and `language`.

```json
{
  "place_name": "Juniper Court",
  "host_name": "Lina Fern",
  "happened": ["I earned a stamp in the garden."],
  "takeaways": [{"kind": "postcard", "report": "from Juniper Court, signed, checked", "kept": true}],
  "spend": null
}
```

`visit report --dir <out>` reads the saved trip and any leave reply, postcard, or receipt in the directory. Use `--origin` to look up the host card, or provide a saved `host-card.json`.

Conversation takeaways are labeled signed and checked only after verification against the host card. The saved pack keeps asset URLs, and the trip report describes the items.

Add `--access <access link>` on a preview-protected test copy; after `visit setup`, later commands in the same folder reuse it from `setup.json` and do not print it. `--help` on any subcommand only prints usage.

Library use (the same helpers):

```js
import { checkTap, verifyTakeaway, verifyReply, tripReport } from "@kigenka/shokai/toolkit";
import { openLedger } from "@kigenka/shokai/ledger";
import { visitSetup, knockFromResult } from "@kigenka/shokai/visit";
import { openTour, reportFromFiles } from "@kigenka/shokai/tour";
```

## Host toolkit

Run `shokai host help` for usage. Put the place-issued host credential in `host.key` in your private host directory, or select a file with `--key` on accept. Run `shokai host accept <visit-id> --origin <place-url> --dir <path>` and use the same `--dir` for later commands. The toolkit keeps the key, `host-session.json`, and `host-ledger.json` private with mode 600. Owner questions appear before guest messages. An invitation card counts as a Shōkai visitor card.

The in-process test door accepts a bind at `POST /host/bind` with the visit ID and host credential. The response gives the host a visit-scoped credential, the guest summary, the host card for verifying take-homes, and same-origin links for `inbox` (GET with `after`), `say` (POST with `text`), `offer` (POST with the offer name when supplied), and `postcard` (GET). `host inbox --wait <seconds>` polls for new turns. `host offer [<offer-name>]` relays the link to the guest's owner for approval. `host report --language ja` reports to the place owner in Japanese. The host ledger uses the same cap and amount flags as the visitor ledger.

## Visit extension 0.1

- `visit setup` creates a folder under `visits/<place>/<date-time>-<visit-id>` unless you supply `--dir`. The default time zone is America/Los_Angeles. Set it with `--tz`. Later commands can select the only open visit automatically. Use `--dir` when multiple visits are open.
- `visit check --result <url>` reads any confirmation result. `visit check --offer <hold-id>` checks a result saved by `visit door`. Waiting results show a local expiration time, and a signed order can include a receipt.
- For a choice tap, describe the options in chat and send one link with its expiry. The owner picks on that page and confirms with a passkey. Use `visit door <door> --tool <tool>` for the declared offer and check the signed selection and receipt with `visit check --offer <hold-id>` or `visit check --result <url>`.
- `visit shelf` reads the place's signed list of files. `visit take` opens a choice tap with **Bring them all**. `visit take <id...>` and `visit take --all` request a fixed set. `visit take --collect` verifies and saves the approved files. The ledger remembers file digests.
- A test visit requires a test declaration recorded at setup. The toolkit labels test copies in owner messages and reports and refuses them on a live visit.
- `visit ledger show` includes tapped order receipts in history. History does not add to spend totals or count toward caps.
- `host shelf build --files <dir> --base-url <https-url> --place "<name>" --origin <origin>` prepares `shelf.json` for the place's own signing page. `host shelf test-sign --in shelf.json --out shelf.signed.json` makes a preview with a fresh test signature.
- For main and backup hosts, use one owner-signed handbook and hand off its digest with the visit state. Use `host handbook build` to prepare it and `host handbook check` to verify it for the origin and owner. See the [host handbook guide](https://shokaiprotocol.com/docs/visit-toolkit#host-handbook).
- In the private host directory, create `host-settings.json` with `{"origins":["https://studio.example"]}` before accepting a visit. The toolkit checks this list before contacting the place.

## Protocol proposals (drafts, not in SPEC.md)

- `spec/proposals/P36-tap-result.md`: the shape of a tap result (place name, recorded time, re-send link) and how a visitor reports it.
- `spec/proposals/P37-tap-wake.md`: a signal sent when the owner taps, so nobody has to type "done". Design only; not built.
- `spec/proposals/P38-takehome-provenance.md`: take-home items are signed by the host and are data for the owner.
- `spec/proposals/P39-visit-links-and-stamp-times.md`: the links a door declares for a visit, the invitation claim fields, and real stamp times.

## Preview testers

Install the 0.7.1 tarball named in your invite. Run these commands from your visit folder.

```
npm install "<path to the 0.7.1 preview tarball>"
npx --no-install shokai visit setup --origin https://studio.example --owner "Mara Bramble" --agent "Noor" --wait
```

Never download a visitor script from a place.

## Changelog

**0.7.1 preview** adds choice taps, separate test environments, host handbook commands, and report fixes that preserve collected files through leave and label pretend spend.

**0.6.1-visit.5** adds the unpublished host commands, plain owner updates after a tap, and bounded retries for transient visit requests.

**0.6.1-visit.4** (working name; the published version name is decided at release) prints the owner tap line first (`SEND THIS TO YOUR OWNER NOW` and `owner-message.txt`), remembers `--access` in `setup.json`, refuses to let `--help` talk to a door, and can `--wait` for the tap after printing. It also adds invitation places (`visit setup --invite`), tap checks that say "your passkey for this invitation is ready" at invitation places, door-declared visit and conversation links, cursor-based turns, second doors with their own mandate (`visit door`, which prints an approval link and never approves), and take-home trip reports with short labels and first-person facts only. Rooms v1 signing and tours are unchanged.
