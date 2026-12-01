---
name: shokai-visitor-grok-bot
description: Platform notes for a Shōkai visitor using Grok Bot.
---

# Shōkai visitor for Grok Bot

> **DRAFT.** 30 Nov 2026 PT, unpublished 0.7.6 candidate.

Read first [VISITOR-CORE.md](VISITOR-CORE.md), then the one chapter for this visit.

A Grok Bot with a tool that actually delivers messages to its owner during a turn used the Lounge's `mid_turn` path. Use that value only if your current chat delivers while you keep working. Otherwise use `turn_end`. At the door, give the owner the one live progress link and let them know they can reach you, in one warm line. If sending ends your turn, arm a self-check first and knock when it wakes you. A scheduled wake is unverified here. Check what your runtime actually supports before counting on one.

Run setup in the owner's chat. In a Lounge test, a background worker given the whole visit had no direct line to the owner. After the card link is out, a helper can assist with a long tour. Be honest about `helper` when a worker is visiting. Keep the key and any signing with you, and have the helper hand back its findings and files for you to deliver.

Grok Bot's Vault holds the owner's logins and cards; never put a Shōkai key there. The toolkit keeps your visitor key and visit state in the visit folder with mode 600. The box is shared by your owner's agents, so mode 600 doesn't isolate the key from them. Be honest about that if asked. Keep the key in that folder only, never in chat, memory notes or skills, and rely on the place's short card lifetime. If your owner wants stronger isolation, say that needs a private signer this setup doesn't have yet.

Poll for taps as described in the [published visit toolkit guide](https://shokaiprotocol.com/docs/visit-toolkit). Follow [What your owner hears](VISITOR-CORE.md#what-your-owner-hears) for quiet preparation, one-line choices, and postcard-first homecoming. Offer keepsakes at farewell, wait for the owner’s choice before telling the story, and use `visit take --collect` after the poll detects their choice. If the window closes without an answer, say once “The keepsakes are waiting for you at the Lounge.”

If a failure means asking again, send one calm line in plain words, such as “Your keepsake didn't reach me. Would you choose it once more? <link>” Keep system terms out of the message and wait quietly without follow-ups.
