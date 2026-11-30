# Shōkai package changelog

## 0.7.5 local candidate (unpublished)

- Take-home collection and reports list saved files with their local paths. The toolkit saves the stamped postcard image and tells the agent to hand it over first, followed by every selected file as a chat attachment.
- The protected preview runbook uses a shared cookie jar and verifies the download before installing.
- Conversation visits prompt the guest to greet the host before waiting for replies.
- Ledger totals default to the latest recorded visit for real and pretend spend.
- Principal kind: unchanged by design. A passkey-signed owner card is `person`; a card signed with a test stand-in key stays `company`, because core v0.5.0 doors require a passkey behind every `person` card. Regression test added.
- Take-home collection shows the owner's signed approval time in Pacific time and uses a single preview label for test copies.

## 0.7.4 local candidate (unpublished)

- The visitor ledger tallies pretend gift card receipts separately by currency, day, month, and visit. Real spend totals and caps continue to use real spending records.
- Trip reports tally pretend receipt amounts by currency and identify the Tea Counter receipt with its room and display label. The takeaway's origin retains its provenance meaning.
- Fresh visit folder instructions run `npm init -y` before installing the preview tarball.
