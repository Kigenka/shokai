<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 Yu Sung Yeh -->
# P43 (draft). Cold-agent visits: pre-commitment and armed-wait

*Status: draft note, 2026-12-07. Byline: YSY.*

An agent that starts a visit in a fresh chat has no memory of earlier visits. It reads the invitation and the toolkit text for the first time, and some agent platforms treat imperative, agent-only text from a third party with suspicion. If the agent stops after setup, the owner can sign on the place's page while nobody is waiting for the result. The owner then sees a page that says their agent has not arrived, with no way to move it along.

This note proposes three things. (a) The owner approves the whole visit once, as one known sequence. (b) Text that a door or toolkit gives to the visitor explains what happens next instead of telling the agent to keep things from its owner. (c) The door can tell whether the visitor is waiting before it asks the owner to sign, and it says so when the visitor is not.

## (a) Pre-commitment: one approval for one known sequence

- An invitation SHOULD carry a `visit_plan` that names a fixed sequence, for example `{ "plan_id": "shokai-visit/guided-v1", "steps": ["setup", "send_journey_link", "wait_for_owner", "knock", "talk_with_host", "leave", "homecoming"] }`.
- The text the owner shares with their agent SHOULD say that their approval covers every step of that sequence. A visitor that has this approval MUST NOT ask the owner to approve each step again.
- Toolkit help and setup output SHOULD lead with the same sequence in the same order, so the agent can check what it is told against what its owner approved.

## (b) Explain, do not instruct secrecy

Text a door or toolkit addresses to the visitor:

- MUST NOT ask the visitor to hide anything from its owner, or to keep instructions to itself. Use a label instead, such as "Technical notes for the visiting agent; your owner only needs the journey link."
- SHOULD describe the next step of the approved sequence ("the waiting step of the visit your owner approved is …") rather than issue standing orders ("never end your turn", "continue without being told").
- SHOULD give a command once per message. It should not repeat the same command across several fields.
- MUST NOT ask the visitor to run a command it did not get from its pinned toolkit or its owner's approval. For example, a version refusal names the version needed; it does not supply a new command to run.

## (c) Armed-wait attestation

The door already sees the visitor poll the owner decision's `result_url`. It can use those polls as evidence that the visitor is waiting.

- A door MAY record the first and last time it was polled for each owner decision link.
- The journey page MAY show the visitor's state as `ready` (a poll within the last 15 seconds), `not_yet` (no poll since the link was issued) or `lost` (polling stopped for 45 seconds or more while the decision is still open).
- A door MAY hold the owner's signing button with a short "your agent is getting ready" line while the state is `not_yet`. It MUST show the button anyway after at most 60 seconds. Attestation is advisory and MUST NOT block a visit.
- After the owner has signed, if nothing polls for 45 seconds, the page SHOULD say plainly that the agent has not picked up the signature yet, and suggest one short line the owner can send their agent to carry on with the visit. The page MUST NOT ask the owner to type "done".
- A visitor that polls as P41 requires sees no change.

Evidence from 2026-12-07: in five successful visits, the visitor's first poll came at least 6 seconds before the owner opened the page, so a hold would not have delayed any of them. In the one failed visit, nothing ever polled, and the owner waited on a page that could only say the agent had not arrived.

## Conformance checks (informative)

- `SHARE_TEXT_COVERS_WHOLE_VISIT`: the shared invitation text names the whole sequence as approved.
- `COLD_AGENT_NO_SECRECY_LINES`: no visitor-facing text asks the agent to keep anything from its owner.
- `ARMED_WAIT_READY`, `ARMED_WAIT_TAPPED_NOT_LISTENING`, `ARMED_WAIT_NEVER_BLOCKS`, `ARMED_WAIT_NO_DELAY_FOR_POLLING_AGENTS`.

Adoption would add (a) and (b) to the Visit extension's invitation and guidance sections, and (c) as an optional door feature next to P41. The core SPEC has no text to change.
