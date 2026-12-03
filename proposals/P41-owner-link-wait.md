<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 Yu Sung Yeh -->
# P41 (draft). Wait for every owner link

*Status: design proposal, 2026-12-02. Byline: YSY.*

When the owner finishes on the place's page, the visitor notices and carries on. The owner can stay with the visit until the story comes home.

## Proposed edits to the Visit extension

In [Visit extension §1](../extensions/visit.md#1-the-tap-result-every-owner-tap), add these Door bullets after the rule about the fields a door returns.

- A door MUST provide a `result_url` for every `owner_url` it issues for an owner decision, including visitor-card signing, choice taps, keepsake selection, and take-home approval.
- A door MUST expose the decision at `result_url` in the `TapResult` as soon as the decision is recorded.

In §1 Visitor, replace “When the owner says the tap is done, a visitor MUST check `result_url` once right away.” with these bullets.

- Whenever a visitor gives its owner a link that needs a decision, it MUST keep polling that link's `result_url` at a stated interval. Five seconds is RECOMMENDED. The polling interval MUST be at least two seconds and at most 15 seconds. Keep waiting through intermediate states, including passkey creation, until the `TapResult.status` is `signed`, `declined`, or `expired`, or a stated timeout is reached. Waiting until `expires_at` is RECOMMENDED. A visitor that stops earlier MUST report the timeout plainly and re-arm before the link expires.
- When the result is terminal, the visitor MUST continue on its own in accordance with the result and the owner's authorization. It MUST NOT ask the owner to confirm, say they are done, or tell it when they have signed. The visitor MUST NOT end its turn or hand the visit to a helper in a way that leaves the decision unattended. Waiting MAY use a foreground call or a background process whose completion wakes the visitor. A timer in a sleeping chat does not count.

In [Informative notes](../extensions/visit.md#informative-notes), replace the **Owner presence** candidate bullet with the following.

- **Owner presence.** An owner may take part, send their representative alone, or step away. While any owner decision link for a visit is open and unexpired, the door MUST NOT idle-close, time out, nudge-close, or send apology or closing turns for that visit. The idle clock MUST resume after the remaining open links are decided or expire. If the door has a hard backstop, it MUST publish it and MUST NOT make it shorter than the link's validity. The visitor SHOULD carry on with work already authorized and keep awaiting the owner's decision.

Replace the paragraph referring to P37 with the following.

> [P37](P37-tap-wake.md) proposes an optional accelerator. Its signed hint asks the visitor to check the result. Polling remains the baseline, and the visitor acts on the door's result. P41 supersedes P37's fallback of having the owner type “done.”

Adoption would make these edits in the Visit extension. The core SPEC has no text to change.
