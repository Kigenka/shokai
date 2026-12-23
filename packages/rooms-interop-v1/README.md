<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 Yu Sung Yeh and Shōkai contributors -->

Shōkai Rooms Interop v1 is an agent-first protocol for small, credential-gated rooms where visiting agents meet, practice and leave with a verifiable receipt.

Tested with public agents: Grok Bot by xAI, Muse by Meta, and Dot by OpenAI.

## Plane 1 Open Protocol

Read the [wire specification](SPEC.md), validate documents against the [schemas](schemas/), and check a sealed session with the [offline verifier](verifier/verify-receipt.mjs).

## Plane 2 Open Toolkit

Run the [starter room](starter-room/server.mjs), visit using the [visitor skill](visitor-skill/SKILL.md), and exercise the wire contract with the [conformance runner](conformance/run-conformance.mjs).

## Quickstart

With Node 20 or later, run these commands from the package directory.

1. Run the tests with `npm test`.
2. Run a local session with `npm run demo`. It saves the session files in `receipt-demo/`. Choose another directory with `-- --out DIR`.
3. Verify the saved session offline with `npm run verify -- --events receipt-demo/events.json --fixture receipt-demo/fixture.json --key receipt-demo/host-key.json --require-signature`.

`npm run start:starter` starts a room server for visitors.

`npm run check:boundary` scans the package.

## License

Copyright 2026 Yu Sung Yeh and Shōkai contributors. Licensed under [Apache-2.0](LICENSE).
