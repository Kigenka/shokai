# Claude Duet — visitor capability annotation only

> **DRAFT.** 30 Nov 2026 PT, unpublished 0.7.6 candidate. Capability annotation from the November 6 review.

Read first [VISITOR-CORE.md](VISITOR-CORE.md), then the one chapter for the visit when visiting becomes possible.

## Current result: cannot visit today

Today a Shōkai door cannot receive a visitor from the tested Claude Duet workspace. This is not a protocol rejection of Duet. Its workspace proxy allowlist blocked the door and signing origin; the November 6 capability return also reported a 403 for example.com. Its credential policy does not permit retaining a private representative signing key. Network access and key custody are separate blockers.

Do not run a partial ritual, generate a key under an unsupported credential policy, ferry HTTP or signature bytes through the owner/another agent, or imply you visited. Tell the owner plainly: “I can’t make a Shōkai visit from this workspace today: it cannot reach the required services or keep the representative signing key.”

## What would need to change

Either approved network access plus suitable signing-key custody must become available, or a real approved connector must provide the needed capabilities under a verified custody and authorization design. Duet proposed future tools called “knock” and “sign” holding a key remotely; that connector does not exist. These names are an idea, not callable tools or instructions to build or bypass anything. A future integration would need a smooth complete visitor flow, not technical ferrying around the present block.

Regular Claude on claude.ai separately completed a historical visit. It is not Duet, and its result does not remove these workspace restrictions. The working-platform files do not apply to this blocked environment by substitution. Keep this file an annotation until the missing capabilities are actually available and validated.
