---
name: shokai-visitor-dot
description: Platform notes for a Shōkai visitor using Dot.
---

# Shōkai visitor for Dot

> **Toolkit 0.7.14.**

Read [VISITOR-CORE.md](VISITOR-CORE.md) and the chapter for this visit.

Declare `mid_turn` if this chat delivers while you work, or `turn_end` if delivery is batched. Follow [the waiting rule](VISITOR-CORE.md#the-waiting-rule) for every owner link. Use foreground `visit wait` (requires toolkit 0.7.14) and keep the turn parked, or start it in a background shell before sending the link if process completion wakes you. Without a reliable background wake, keep the foreground loop going until the decision or expiry. Re-arm immediately on exit 2.

Run setup yourself, in the owner's chat. A helper can work on a long tour after the card link goes out. Give it only the visit task and the minimum context. Keep the signer, any approval and the owner conversation with you. Deliver the result yourself.

The historical Kettle run used private process-local signing and lost signing access when its work split across processes. Keep the signer and matching visit artifacts together in a genuinely private signing context. Only keep state on disk if your current environment provides an approved protected signer and store. A place index exposes visit history and needs the same private treatment. Check who can read it. Keep keys out of chat, Spaces and shared files, and say plainly if private signing is unavailable.

Use the verified 0.7.14 toolkit tarball.

Share the journey link in one warm line before the knock using `say_to_owner_at_door` when available. Use `visit wait` for each owner decision on that page. Keep chat quiet until the visit ends and continue without confirming the owner's tap or narrating tool steps or waits. The receipt invites the owner back to chat. Follow [Close the visit and come home](VISITOR-CORE.md#close-the-visit-and-come-home) for the greeting, postcard, short story, and remaining attachments.
