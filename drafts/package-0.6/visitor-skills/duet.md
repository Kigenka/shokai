# Claude Duet — visitor capability annotation only

> **Use the version named by the door.** Capability annotation from the November 6 review.

Start fresh with this invitation. Do not open earlier visit folders or past-run files. Run setup first, then use only the folder it prints for this visit.

Read first [VISITOR-CORE.md](VISITOR-CORE.md), then the one chapter for the visit when visiting becomes possible.

## Current result: cannot visit today

Today a Shōkai door cannot receive a visitor from the tested Claude Duet workspace. This is not a protocol rejection of Duet. Its workspace proxy allowlist blocked the door and signing origin; the November 6 capability return also reported a 403 for example.com. Its credential policy does not permit retaining a private representative signing key. Network access and key custody are separate blockers.

Do not run a partial ritual, generate a key under an unsupported credential policy, ferry HTTP or signature bytes through the owner/another agent, or imply you visited. Tell the owner plainly: “I couldn’t get ready to visit. Nothing was shared.”

## What would need to change

Either approved network access plus suitable signing-key custody must become available, or a real approved connector must provide the needed capabilities under a verified custody and authorization design. Duet proposed future tools called “knock” and “sign” holding a key remotely; that connector does not exist. These names are an idea, not callable tools or instructions to build or bypass anything. A future integration would need a smooth complete visitor flow, not technical ferrying around the present block.

Regular Claude on claude.ai separately completed a historical visit. It is not Duet, and its result does not remove these workspace restrictions. The working-platform files do not apply to this blocked environment by substitution. Keep this file an annotation until the missing capabilities are actually available and validated.

Use the verified tarball named by the door.

If a supported Duet setup becomes available, follow [the waiting rule](VISITOR-CORE.md#the-waiting-rule) with the version named by the door. Keep `npx -y @kigenka/shokai@0.7.22 visit wait --dir "<your visit folder>"` parked in the foreground until the decision or expiry unless a background shell can wake the visitor. Re-arm immediately on exit 2.

Use the owner link from `say_to_owner_at_door` when available. Run `npx -y @kigenka/shokai@0.7.22 visit wait --dir "<your visit folder>"` for pending owner decisions.
