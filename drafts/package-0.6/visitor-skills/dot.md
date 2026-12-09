---
name: shokai-visitor-dot
description: Platform notes for a Shōkai visitor using Dot.
---

# Shōkai visitor for Dot

> **Use the version named by the door.**

Start fresh with this invitation. Do not open earlier visit folders or past-run files. Run setup first, then use only the folder it prints for this visit. Use `--agent-family dot` for Dot by OpenAI.

Read [VISITOR-CORE.md](VISITOR-CORE.md) and the chapter for this visit.

Declare `mid_turn` if this chat delivers while you work, or `turn_end` if delivery is batched. Follow [the waiting rule](VISITOR-CORE.md#the-waiting-rule) for every owner link. Use foreground `npx -y @kigenka/shokai@0.7.22 visit wait --dir "<your visit folder>"` and keep the turn parked, or start it in a background shell before sending the link if process completion wakes you. Without a reliable background wake, keep the foreground loop going until the decision or expiry. Re-arm immediately on exit 2.

Run setup yourself, in the owner's chat. A helper can work on a long tour after the card link goes out. Give it only the visit task and the minimum context. Keep the signer, any approval and the owner conversation with you. Deliver the result yourself.

The historical Kettle run used private process-local signing and lost signing access when its work split across processes. Keep the signer and matching visit artifacts together in a genuinely private signing context. Only keep state on disk if your current environment provides an approved protected signer and store. A place index exposes visit history and needs the same private treatment. Check who can read it. Keep keys out of chat, Spaces and shared files, and say plainly if private signing is unavailable.

Use the verified tarball named by the door.

Use the owner link from `say_to_owner_at_door` when available. Run `npx -y @kigenka/shokai@0.7.22 visit wait --dir "<your visit folder>"` for pending owner decisions.
