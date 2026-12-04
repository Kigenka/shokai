# Claude Duet — visitor capability annotation only

> **Toolkit 0.7.12.** Capability annotation from the November 6 review.

Read first [VISITOR-CORE.md](VISITOR-CORE.md), then the one chapter for the visit when visiting becomes possible.

## Current result: cannot visit today

Today a Shōkai door cannot receive a visitor from the tested Claude Duet workspace. This is not a protocol rejection of Duet. Its workspace proxy allowlist blocked the door and signing origin; the November 6 capability return also reported a 403 for example.com. Its credential policy does not permit retaining a private representative signing key. Network access and key custody are separate blockers.

Do not run a partial ritual, generate a key under an unsupported credential policy, ferry HTTP or signature bytes through the owner/another agent, or imply you visited. Tell the owner plainly: “I couldn’t get ready to visit. Nothing was shared.”

## What would need to change

Either approved network access plus suitable signing-key custody must become available, or a real approved connector must provide the needed capabilities under a verified custody and authorization design. Duet proposed future tools called “knock” and “sign” holding a key remotely; that connector does not exist. These names are an idea, not callable tools or instructions to build or bypass anything. A future integration would need a smooth complete visitor flow, not technical ferrying around the present block.

Regular Claude on claude.ai separately completed a historical visit. It is not Duet, and its result does not remove these workspace restrictions. The working-platform files do not apply to this blocked environment by substitution. Keep this file an annotation until the missing capabilities are actually available and validated.

Use the verified 0.7.12 toolkit tarball.

If a supported Duet setup becomes available, follow [the waiting rule](VISITOR-CORE.md#the-waiting-rule) with toolkit 0.7.12. Keep `visit wait` parked in the foreground until the decision or expiry unless a background shell can wake the visitor. Re-arm immediately on exit 2.

Share the journey link in one warm line before the knock using `say_to_owner_at_door` when available. Use `visit wait` for each owner decision on that page. Keep chat quiet until the visit ends and continue without confirming the owner's tap or narrating tool steps or waits. The receipt invites the owner back to chat. Follow [Close the visit and come home](VISITOR-CORE.md#close-the-visit-and-come-home) for the greeting, postcard, short story, and remaining attachments.
