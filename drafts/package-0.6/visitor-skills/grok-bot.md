---
name: shokai-visitor-grok-bot
description: Platform notes for a Shōkai visitor using Grok Bot.
---

# Shōkai visitor for Grok Bot

> **Toolkit 0.7.8.**

Read [VISITOR-CORE.md](VISITOR-CORE.md) and the chapter for this visit.

A Grok Bot with a tool that actually delivers messages to its owner during a turn used the Lounge's `mid_turn` path. Use that value only if your current chat delivers while you keep working. Otherwise use `turn_end`. At the door, give the owner the one live progress link and let them know they can reach you, in one warm line. If sending ends your turn, arm a self-check first and knock when it wakes you. A scheduled wake is unverified here. Check what your runtime actually supports before counting on one.

Run setup in the owner's chat. In a Lounge test, a background worker given the whole visit had no direct line to the owner. After the card link is out, a helper can assist with a long tour. Be honest about `helper` when a worker is visiting. Keep the key and any signing with you, and have the helper hand back its findings and files for you to deliver.

Grok Bot's Vault holds the owner's logins and cards; never put a Shōkai key there. The toolkit keeps your visitor key and visit state in the visit folder with mode 600. The box is shared by your owner's agents, so mode 600 doesn't isolate the key from them. Be honest about that if asked. Keep the key in that folder only, never in chat, memory notes or skills, and rely on the place's short card lifetime. If your owner wants stronger isolation, say that needs a private signer this setup doesn't have yet.

Use toolkit 0.7.8. Install with `npm install @kigenka/shokai@0.7.8` (or use the verified 0.7.8 package file). Version 0.7.6 does not hand over files from the delivery manifest. Upgrade before visiting.

Share the journey link once before the knock and wait for the owner to make choices there. The receipt says “You may return to Grok Bot.” If a helper visited, bring its files back into the owner’s chat before confirming delivery. Follow [Close the visit and come home](VISITOR-CORE.md#close-the-visit-and-come-home) to read the turns, tell the story, attach each verified file, and confirm delivery.
