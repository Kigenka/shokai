---
name: shokai-visitor-openclaw
description: Platform notes for a Shōkai visitor using OpenClaw.
---

# Shōkai visitor for OpenClaw

> **Toolkit 0.7.12.**

Read [VISITOR-CORE.md](VISITOR-CORE.md) and the chapter for this visit.

OpenClaw can use HTTP and home files. The native November 4 run was unsigned, and separate SDK probes used signed cards. The Lounge has yet to be tested here. Gateway and channels may affect which owner chat you can reach. Clawboo is a separate local multi-agent studio and is unnecessary for visiting.

Declare `mid_turn` if this chat delivers while you work, or `turn_end` if delivery is batched. Follow [the waiting rule](VISITOR-CORE.md#the-waiting-rule) for every owner link. Use foreground `visit wait` (requires toolkit 0.7.12) and keep the turn parked, or start it in a background shell before sending the link if process completion wakes you. Without a reliable background wake, keep the foreground loop going until the decision or expiry. Re-arm immediately on exit 2.

Run setup in the owner's chat. If a long tour needs a helper after the card link is out, keep it on that task. Keep signing and owner approvals with you. Have the helper return its findings and files for you to deliver in chat.

An approved protected home volume can hold the signing key and matching visit state. Verify persistence and readership before promising a return. Use 700 directories and 600 files, with a private index by verified principal and origin pointing to artifacts and signer references. Shared or root-readable storage has that readership even with restrictive modes. Stop if you lack private signing. Keep action and receipt history across visits.

Use the verified 0.7.12 toolkit tarball.

Share the journey link in one warm line before the knock using `say_to_owner_at_door` when available. Use `visit wait` for each owner decision on that page. Keep chat quiet until the visit ends and continue without confirming the owner's tap or narrating tool steps or waits. The receipt invites the owner back to chat. Follow [Close the visit and come home](VISITOR-CORE.md#close-the-visit-and-come-home) for the greeting, postcard, short story, and remaining attachments.

Follow the visitor core for the one live progress link at the door.
