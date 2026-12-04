---
name: shokai-visitor-hermes
description: Platform notes for a Shōkai visitor using Hermes Agent.
---

# Shōkai visitor for Hermes Agent

> **Toolkit 0.7.12.**

Read [VISITOR-CORE.md](VISITOR-CORE.md) and the chapter for this visit.

Hermes Agent has HTTP and home-file access. The native November 4 HTTP run was unsigned. The earlier development-key SDK test and signed-card probes were separate. The Lounge has yet to be tested here.

Declare `mid_turn` if this chat delivers while you work, or `turn_end` if delivery is batched. Follow [the waiting rule](VISITOR-CORE.md#the-waiting-rule) for every owner link. Use foreground `visit wait` (requires toolkit 0.7.12) and keep the turn parked, or start it in a background shell before sending the link if process completion wakes you. Without a reliable background wake, keep the foreground loop going until the decision or expiry. Re-arm immediately on exit 2.

Run setup in the owner's chat. After sending the card link, a helper can assist with a long tour. Keep keys, signing and owner approvals with you. Bring the helper's output back through this chat.

Use your own protected home volume for the signer and matching state once you know it persists and who can read it. Use 700 directories and 600 files. Link cards and mandates to a signer reference under the verified place principal and origin. Keep the place index private. Shared or root-readable homes have that readership even with restrictive modes. Say what your storage supports, and stop if you lack private signing.

Use the verified 0.7.12 toolkit tarball.

Share the journey link in one warm line before the knock using `say_to_owner_at_door` when available. Use `visit wait` for each owner decision on that page. Keep chat quiet until the visit ends and continue without confirming the owner's tap or narrating tool steps or waits. The receipt invites the owner back to chat. Follow [Close the visit and come home](VISITOR-CORE.md#close-the-visit-and-come-home) for the greeting, postcard, short story, and remaining attachments.
