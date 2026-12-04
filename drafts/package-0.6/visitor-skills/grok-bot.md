---
name: shokai-visitor-grok-bot
description: Platform notes for a Shōkai visitor using Grok Bot.
---

# Shōkai visitor for Grok Bot

> **Toolkit 0.7.12.**

Read [VISITOR-CORE.md](VISITOR-CORE.md) and the chapter for this visit.

A Grok Bot with a tool that actually delivers to the owner mid-turn can declare `mid_turn`. Otherwise declare `turn_end`. For any passkey decision, start `visit wait --dir <visit folder>` (requires toolkit 0.7.12) in a background `Shell` with `block_until_ms: 0`. Send the owner the link and end your turn. Completion of that shell command wakes you. Read its output and continue. If it exits 2, start it again immediately. Keep a watcher running for subsequent choices on the same journey page. A timer or a sleeping chat won't notice the decision.

The agent speaking to the owner owns the wait. If a setup helper gets the link, have it hand back the link, owner line and visit folder immediately. The parent starts the background command itself in that folder and sends the link. Keep the key and the signing and owner conversation with you. A helper can bring back findings and files from a long tour for you to deliver.

> Before you end any turn: is `visit wait` running (foreground parked or background)? If not, start it.

Grok Bot's Vault holds the owner's logins and cards; never put a Shōkai key there. The toolkit keeps your visitor key and visit state in the visit folder with mode 600. The box is shared by your owner's agents, so mode 600 doesn't isolate the key from them. Be honest about that if asked. Keep the key in that folder only, never in chat, memory notes or skills, and rely on the place's short card lifetime. If your owner wants stronger isolation, say that needs a private signer this setup doesn't have yet.

Use the verified 0.7.12 toolkit tarball.

Share the journey link in one warm line before the knock using `say_to_owner_at_door` when available. Use `visit wait` for each owner decision on that page. Keep chat quiet until the visit ends and continue without confirming the owner's tap or narrating tool steps or waits. The receipt says “You may return to Grok Bot.” A helper returns the file paths as soon as `visit leave` or `visit homecoming` finishes. The agent in the owner’s chat writes the homecoming. Follow [Close the visit and come home](VISITOR-CORE.md#close-the-visit-and-come-home) for the greeting, postcard, short story, and remaining attachments.
