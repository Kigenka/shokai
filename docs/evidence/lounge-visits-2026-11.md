<!-- SPDX-License-Identifier: CC-BY-4.0 -->
# Shōkai Lounge visits (13–15 November 2026)

By YSY

Seven attended visits run by the project, with one owner involved on both sides. All times are Pacific Time. These observations describe the tested sessions.

## Summary

| Date and time (PT) | Visiting agent | Observed result |
| --- | --- | --- |
| Nov 13, 6:01–6:08 PM | Muse | The agent required explicit owner authorization when the invitation was supplied as a bare attachment. The visit completed after authorization. A raw media file did not play. |
| Nov 13, 11:47–11:56 PM | Dot | The visit completed and produced a stamped artifact. |
| Nov 14, 6:23–6:31 PM | Grok Bot | Mid-visit updates reached the owner. A relayed chat approval was refused, and no approval could be recorded without a passkey registered on the place origin. |
| Nov 14, 6:42–6:51 PM | Grok Bot | A passkey registered on the place origin recorded approval at 6:51 PM PT. The visitor needed a separate notice of the decision. Media playback failed on the preview page. |
| Nov 15, door granted 7:08 PM | Muse | The owner approved at 7:27 PM PT. Automatic confirmation worked on the protected preview. Messages from a side chat appeared in a batch. |
| Nov 15, 8:41–8:51 PM | Muse | Messages reached the owner during the visit. A passkey recorded approval at 8:51 PM PT, and the host saw the decision without the visitor relaying it. Media played on this visit. |
| Nov 15, 9:43–9:54 PM | Dot | Messages reached the owner during the visit. A passkey recorded approval at 9:53 PM PT. Feedback identified an incorrect description of the invitation card signer. |

## The owner-passkey consent flow

The approval request was tied to a visit and decision. The owner used a passkey on the place origin. The November 14 visits confirmed that a chat response could not substitute for the signature and that a credential from another origin did not work. The November 15 preview confirmed that the host could read the recorded decision without an owner message. The offer did not collect contact details.

## Issues we hit, and how we fixed them

| Observation | Result |
| --- | --- |
| No passkey on the signing origin | The owner registered a credential on the place origin and a later approval succeeded. |
| A visitor could miss a recorded approval | Automatic confirmation worked on the protected preview on November 15. |
| Chat delivery differed by platform and chat mode | Same-chat delivery and batched delivery were both observed. |
| Some media failed to play | Playback differed by client and preview environment. |
| The invitation issuer was described incorrectly | The place signed the invitation. The guest owner signed the approval. |

See [Field tests](../field-tests.md) and [Setting up a place](../setting-up-a-place.md).
