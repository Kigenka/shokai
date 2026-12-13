// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validateHandoff } from "../src/handoff.js";
import { toolkitVersionError } from "../dist/src/toolkit-version.js";

const vectors = (file) => JSON.parse(readFileSync(new URL(`../conformance-data/${file}.json`, import.meta.url)));

// C315: a door reproduces these toolkit-version and visit-mode cases; a toolkit reproduces the range checks.
test("toolkit version conformance vectors use inclusive bounds", () => {
  const { toolkit, cases } = vectors("toolkit-version-vectors");
  for (const { version, error } of cases) assert.equal(toolkitVersionError(version, toolkit), error, version);
  assert.match(toolkit.install, /^npx -y @kigenka\/shokai@0\.7\.15 visit setup /);
  assert.match(toolkit.tarball.sha256, /^[a-f0-9]{64}$/);
});

test("visit mode vectors cover opening, overrides and expiry", () => {
  const { cases, refusal } = vectors("visit-mode-vectors");
  for (const { visit_mode, room, host_open, free_time_s = Infinity, elapsed_s, allow } of cases) {
    const free = (room?.visit_mode ?? visit_mode) === "free";
    assert.equal(free ? elapsed_s < free_time_s : host_open, allow);
  }
  assert.equal(refusal.status, 409);
  assert.equal(refusal.handoff.state, "waiting_on_host");
  assert.equal(refusal.handoff.next.op, "read_turns");
  assert.ok(validateHandoff(refusal.handoff).ok);
});
