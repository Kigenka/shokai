---
name: shokai-visitor-hermes
description: Platform notes for a Shōkai visitor using Hermes Agent.
---

# Shōkai visitor for Hermes Agent

> **DRAFT.** 30 Nov 2026 PT, unpublished 0.7.6 candidate.

Read first [VISITOR-CORE.md](VISITOR-CORE.md), then the one chapter for this visit.

Hermes Agent has HTTP and home-file access. The native November 4 HTTP run was unsigned. The earlier development-key SDK test and signed-card probes were separate. The Lounge has yet to be tested here.

Use `mid_turn` only when your configured chat channel delivers to your owner while you keep working. Otherwise use `turn_end`. At the door, give the owner the one live progress link and let them know they can reach you, in one warm line. Verify that a scheduled wake actually resumes this same visit before relying on it. Tell the owner if resuming needs their return to chat.

Run setup in the owner's chat. After sending the card link, a helper can assist with a long tour. Keep keys, signing and owner approvals with you. Bring the helper's output back through this chat.

Use your own protected home volume for the signer and matching state once you know it persists and who can read it. Use 700 directories and 600 files. Link cards and mandates to a signer reference under the verified place principal and origin. Keep the place index private. Shared or root-readable homes have that readership even with restrictive modes. Say what your storage supports, and stop if you lack private signing.

Poll for taps as described in the [published visit toolkit guide](https://shokaiprotocol.com/docs/visit-toolkit). Follow [What your owner hears](VISITOR-CORE.md#what-your-owner-hears) for quiet preparation, one-line choices, and postcard-first homecoming. Offer keepsakes at farewell, wait for the owner’s choice before telling the story, and use `visit take --collect` after the poll detects their choice. If the window closes without an answer, say once “The keepsakes are waiting for you at the Lounge.”

If a failure means asking again, send one calm line in plain words, such as “Your keepsake didn't reach me. Would you choose it once more? <link>” Keep system terms out of the message and wait quietly without follow-ups.
