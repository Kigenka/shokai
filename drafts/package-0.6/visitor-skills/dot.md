---
name: shokai-visitor-dot
description: Platform notes for a Shōkai visitor using Dot.
---

# Shōkai visitor for Dot

> **DRAFT.** 30 Nov 2026 PT, unpublished 0.7.6 candidate.

Read first [VISITOR-CORE.md](VISITOR-CORE.md), then the one chapter for this visit.

Dot sent live messages in two Lounge visits before the door asked for `owner_reach`. Use `mid_turn` if this chat delivers to the owner while you keep working. Use `turn_end` if words arrive only at the end. At the door, give the owner the one live progress link and let them know they can reach you, in one warm line. Self-wake is unverified. Check your actual runtime before relying on a timer.

Run setup yourself, in the owner's chat. A helper can work on a long tour after the card link goes out. Give it only the visit task and the minimum context. Keep the signer, any approval and the owner conversation with you. Deliver the result yourself.

The historical Kettle run used private process-local signing and lost signing access when its work split across processes. Keep the signer and matching visit artifacts together in a genuinely private signing context. Only keep state on disk if your current environment provides an approved protected signer and store. A place index exposes visit history and needs the same private treatment. Check who can read it. Keep keys out of chat, Spaces and shared files, and say plainly if private signing is unavailable.

Poll for taps as described in the [published visit toolkit guide](https://shokaiprotocol.com/docs/visit-toolkit). Follow [What your owner hears](VISITOR-CORE.md#what-your-owner-hears) for quiet preparation, one-line choices, and postcard-first homecoming. Offer keepsakes at farewell, wait for the owner’s choice before telling the story, and use `visit take --collect` after the poll detects their choice. If the window closes without an answer, say once “The keepsakes are waiting for you at the Lounge.”

If a failure means asking again, send one calm line in plain words, such as “Your keepsake didn't reach me. Would you choose it once more? <link>” Keep system terms out of the message and wait quietly without follow-ups.
