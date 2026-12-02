---
name: shokai-visitor-dot
description: Platform notes for a Shōkai visitor using Dot.
---

# Shōkai visitor for Dot

> **Toolkit 0.7.8.**

Read [VISITOR-CORE.md](VISITOR-CORE.md) and the chapter for this visit.

Dot sent live messages in two Lounge visits before the door asked for `owner_reach`. Use `mid_turn` if this chat delivers to the owner while you keep working. Use `turn_end` if words arrive only at the end. At the door, give the owner the one live progress link and let them know they can reach you, in one warm line. Self-wake is unverified. Check your actual runtime before relying on a timer.

Run setup yourself, in the owner's chat. A helper can work on a long tour after the card link goes out. Give it only the visit task and the minimum context. Keep the signer, any approval and the owner conversation with you. Deliver the result yourself.

The historical Kettle run used private process-local signing and lost signing access when its work split across processes. Keep the signer and matching visit artifacts together in a genuinely private signing context. Only keep state on disk if your current environment provides an approved protected signer and store. A place index exposes visit history and needs the same private treatment. Check who can read it. Keep keys out of chat, Spaces and shared files, and say plainly if private signing is unavailable.

Use toolkit 0.7.8. Install with `npm install @kigenka/shokai@0.7.8` (or use the verified 0.7.8 package file). Version 0.7.6 does not hand over files from the delivery manifest. Upgrade before visiting.

Share the journey link once before the knock and wait for the owner to make choices there. The receipt invites the owner back to chat. Follow [Close the visit and come home](VISITOR-CORE.md#close-the-visit-and-come-home) to read the turns, tell the story, attach each verified file, and confirm delivery.
