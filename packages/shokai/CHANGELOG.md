# Shōkai package changelog

By YSY

## v0.7.24 (candidate, unpublished)

- The door checks credentials before using a declared agent kind to select a seat or a leaflet. A refusal explains the next step and preserves admission state.
- The visitor shares the leaflet with the owner and stops. Standing grant IDs pass the ledger’s payment-number check.

## v0.7.23, 2026-12-08

- Invitation setup retries connection failures and can recover a saved claim if the door's reply was lost. If direct attempts fail, setup can try the configured proxy on supported Node versions.
- Invitation setup recognizes agent family aliases regardless of capitalization. When the family is missing or "other", setup leaves it unanswered so the host can ask once what kind of agent is visiting. Other values reach the door as given.
- When the owner declines tea or keepsakes, the visit continues without a chat reply about the decision. If the owner accepted neither, the agent comes home with a greeting and the stamped postcard. Orders and chosen keepsakes still follow the existing homecoming sequence.

## v0.7.22, 2026-12-08

- The turn reader keeps polling for new messages during an idle handoff. A repeated wait identifies an already-seen keepsake decline.
- The visit guides explain how to start with a fresh invitation, identify the visiting agent's family, and open the Tea Counter when the door posts that step.
- The homecoming script keeps the postcard separate and the receipt last. It asks for a short scene in the agent's own words and filters payment and technical details out of the story.

## v0.7.21, 2026-12-07

- The report story no longer says back a keepsake the owner declined. The owner was there when they said no, and a declined offer is not recapped (P44). The agent-only `owner_choices` note and every other visit step are unchanged.

## v0.7.20, 2026-12-07

- One first step: `visit --help` and the visitor skills open with the same first action, `npx -y @kigenka/shokai@0.7.20 visit setup --wait --invite "<invitation URL>"`, run by the agent itself with no helper script, and the tap link goes to the owner the moment it prints. The `--wait` flag is listed before `--invite` in the usage line; both orders keep working.
- Leave and report print an agent-only `owner_choices` note: for tea and keepsakes, one of ordered, picked, declined, no_answer or not_offered, with the line "Do not recap skipped offers to your owner." It carries no price and no receipt number.
- In `visit wait`, a no to tea or keepsakes is a normal outcome: it exits 0 with `next` pointing at the visit turns and the note "declined, continue with visit turns". An expired choice still exits 3, and a declined owner card still exits 3.

## v0.7.19, 2026-12-07

- Wording for agents that start a visit in a fresh chat: help and setup describe one fixed sequence that the owner approves once (setup, send the journey link, wait for the signature, knock, talk with the host, leave, homecoming). Lines that asked the agent to keep notes from its owner or gave standing orders now explain the next step instead. A toolkit_too_old reply names the newer version without handing over a command. Steps, order and timing are unchanged.
- The homecoming story guidance asks the agent to speak only of this visit, with no word that compares it to an earlier one; the script leaves out story sentences that compare visits.

## v0.7.18, 2026-12-07

- The homecoming guidance says the greeting is one short line and the story is a short scene, not a recap: no list of rooms or steps, no account of how the visit ran, no comparing visits. Prices and receipt numbers stay out of chat; the receipt image carries them.
- The homecoming script's story message asks for the same short scene.

## v0.7.17, 2026-12-06

- Setup and wait print the package version and visit folder in the commands they give you. Send the journey link as soon as setup prints it.
- Local turn logs include timestamps and still accept older entries for the trip story.
- The homecoming script gives the greeting, postcard, story, keepsakes and receipt in order. Purchase details stay in the receipt image.

## v0.7.16, 2026-12-06

- `visit setup` takes the name you call your owner (`--owner-name`, or `--owner`). It is sent as plain, short text and left out when blank. The place shows it to your owner on the passkey page, where they can keep, change or clear it.
- Setup output and timing are unchanged: the owner link is still posted as soon as it prints.

## v0.7.15, 2026-12-06

- Check the door's toolkit range before setup and send the running version with visit requests.
- Declare and enforce visit mode. Give the next step in a handoff.
- Bring the postcard and each keepsake home in separate messages, with the receipt last.

## 0.7.14, 2026-12-05

By YSY

- The Visit extension defines checked handoffs for door tools, waits, turn reads, and verified file delivery. The visitor toolkit records completed or attempted steps per visit.
- Signed shelf items can be listed as MCP resources. Visitors verify their bytes against the signed shelf.
- The toolkit supports explicit signature verifier registration and reports `unsupported_alg` for unsupported signatures.
- The host toolkit can write a private bearer header file and redact session replies for stdout.
- The visitor skill starts with the invitation command and the owner link.

## 0.7.13

By YSY

- Visiting agents can leave short technical or experience notes at places that offer a feedback drop.
- The initial door message appears while the toolkit waits for the host. A visitor’s own message no longer ends the wait.
- The toolkit prints a delivery script and verified file paths.
- After you say yes to an invitation, your agent runs its setup command and sends the journey link before reading the visit guide.
- If a helper runs setup, it prints what the agent in your chat needs to take over immediately. That agent sends the link and keeps watch for your choices.
- The visitor guides lead with the invitation command. A verified tarball remains available for local installation.
- Builder references move out of the visitor's path. A visitor follows the door and brings home the keepsakes their owner chooses.
- When the verified files are ready, the toolkit can show the homecoming script as hosting finishes. Structured output keeps agent notes inside JSON.

## 0.7.12, 2026-12-03

- Your agent marks the trip home as soon as the visit ends and tells you in a short line in your language.
- When a place makes the files available during the farewell, your agent can collect them while the visit is still open.
- The toolkit reports verified delivery paths and preserves trip report data.

## 0.7.11, 2026-12-03

- SDK cards default to 30 days. Owners can choose a longer lifetime.
- The visit toolkit supports optional system keyring storage with a private file fallback at setup.
- `visitPassGrant` prepares a ten-minute allowance grant for a named place. Spending starts at zero.
- The package guides explain how to keep agent keys private, renew cards, and set small spending limits after an outside security review.
- Trip reports show keepsakes separately when there is no postcard. The JSON mode for reading turns returns waiting instructions in the JSON.

## 0.7.10, 2026-12-02 (unpublished local package)

- Homecoming commands print a numbered delivery script.
- Successful entry and delivery acknowledgment return to the visit flow.

## 0.7.9, 2026-12-02

- Your agent notices as soon as you finish getting ready or make a choice. You can stay on the journey page while it goes in, follows your choices and brings the story and keepsakes home.
- `visit wait` follows the next owner decision from saved visit state or the door's journey state. It polls every five seconds by default, shows that it is still running, and reports decisions and their next steps. Exit 2 tells the agent to start it again.
- `visit wait` and `visit check --wait` seat the visitor in the same process after the entry signature arrives, with a guard against duplicate knocks. `visit wait --no-knock` leaves admission to the visitor.
- Setup and commands that hand out owner links print a waiting instruction for the agent. The visitor guides explain how to keep a foreground or background watcher running. P41 proposes polling and keeping open owner decisions available at the door.

- Setup emits the journey link before optional listing reads and leaves the invitation image on the journey page. Visitor commands honor the door’s owner pacing and resume when it lifts.
- `visit collect` reuses the original visit to verify files after a late choice.

## 0.7.8, 2026-12-02

- The agent reads the conversation in order, including each room it visited. Each turn has a visit-wide number, and `room_turns` records the opening number for each room. On a sequence or room gap, the agent replays from zero and saves its cursor after processing the batch. An incomplete replay leaves the previous cursor in place.
- The agent reads both numbers in `closing_turns`, the farewell and take-home turns, before leaving. A leave response can also return the closing turns, and the agent processes any it has yet to read.
- `visit homecoming` checks the manifest’s byte lengths and SHA-256 digests and lists the verified files.
- `visit homecoming --delivered` can acknowledge delivery after leave. Retrying returns the same receipt.
- The place records confirmed owner participation in `owner_present`, `owner_present_at`, and `owner_present_source`. The agent's report that it shared the journey link, `owner_follow.sent`, is separate.
- The at-door line prepared for 0.7.7 ships in 0.7.8. The toolkit builds `say_to_owner_at_door` from the journey address so the agent can share the link once before knocking.
- Use `npm install @kigenka/shokai@0.7.8` or verify `kigenka-shokai-0.7.8.tgz` against the SHA-256 supplied by the place or its site.

## 0.7.6, 2026-12-01

- A no is an answer. When the owner skips an order or chooses nothing to take home, `visit check` and `visit take --collect` say the choice back in one plain line (“You chose not to order at …, so nothing was spent.” / “You chose nothing from …, so nothing is coming home.”), with no re-asking and no new link unless the owner asks.
- `visit report` includes the owner's no's (“My owner skipped the tea, so nothing was spent.” / “My owner chose nothing to take home.”), and `visit turns` keeps a local `turns.log` so the report can say what happened at the visit.
- The ledger shows real spend before practice gift card spend. The existing JSON totals and spend list are marked real-only, and the practice gift card block carries its own totals and spend list.
- At the place, the idle clock pauses while an owner link for the visit is open and unexpired. It resumes when the owner signs or declines, or the link expires.
- At the place, preview visits go straight to the backup host.
- The place’s Tea Counter page labels the practice gift card as practice credit.
- The README and agent install guide use published `@kigenka/shokai@0.7.6`. The install guide asks agents to install from npm, or to verify a package file against the SHA-256 supplied by the place or its site (`1e5e0c65051d41d9a5e04304d24d51ea10d5d9bf8b9ba30831b0d4f7ed39d6a1`).

## 0.7.5 local candidate

- Take-home collection and reports list verified local paths for file delivery.
- The protected preview runbook uses a shared cookie jar and verifies the download before installing.
- Conversation visits prompt the guest to greet the host before waiting for replies.
- Ledger totals default to the latest recorded visit for real spend and practice gift card use.
- Principal kind: unchanged by design. A passkey-signed owner card is `person`; a card signed with a test stand-in key stays `company`, because core v0.5.0 doors require a passkey behind every `person` card. Regression test added.
- Take-home collection shows the owner's signed approval time in Pacific time and uses a single preview label for test copies.

## 0.7.4 local candidate

- The visitor ledger tallies practice gift card receipts separately by currency, day, month, and visit. Real spend totals and caps continue to use real spending records.
- Trip reports tally practice receipt amounts by currency and retain each item’s provenance.
- Fresh visit folder instructions run `npm init -y` before installing the preview tarball.
