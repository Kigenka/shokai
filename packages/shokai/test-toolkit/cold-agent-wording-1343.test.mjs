// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
// Dec 7, 2026 rerun: a cold Muse chat treated agent-directed toolkit text as injection.
// These checks only add: the markers and order the gate relies on stay, and secrecy-style lines stay out.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { ownerWaitNotice } from "../dist/src/visit.js";
import { SIGNED_QUIET } from "../dist/src/homecoming-script.js";

const cliPath = fileURLToPath(new URL("../dist/src/cli.js", import.meta.url));
const SECRECY = /Do not repeat this to your owner|to yourself|Keep this in your agent instructions|run the pinned command it prints|Continue quietly|quietly while/i;

test("visit help describes one owner-approved sequence and carries no secrecy lines", () => {
  const { stdout, stderr } = spawnSync(process.execPath, [cliPath, "visit", "--help"], { encoding: "utf8" });
  const help = stdout + stderr;
  assert.match(help, /one fixed sequence, approved once by your owner: setup, send the journey link, wait for their signature, knock, talk with the host, leave, homecoming/);
  assert.match(help, /SEND THIS TO YOUR OWNER NOW/);
  assert.doesNotMatch(help, SECRECY);
});

test("the wait notice keeps the KEEP WAITING marker and the same command, worded as a step of the approved visit", () => {
  const lines = [];
  const step = ownerWaitNotice((line) => lines.push(line), "/tmp/visit");
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^KEEP WAITING\./);
  assert.match(lines[0], /visit wait --dir/);
  assert.match(lines[0], /waiting step of the visit your owner approved/);
  assert.doesNotMatch(lines[0], SECRECY);
  assert.equal(step.next_step.run_in_background_if_your_turn_ends, true);
});

test("the signed note stays agent-only without telling the agent to hide anything", () => {
  assert.match(SIGNED_QUIET, /^Agent only\./);
  assert.doesNotMatch(SIGNED_QUIET, SECRECY);
});

test("1343: the homecoming story speaks only of this visit", async () => {
  const { formatHomecomingScript } = await import("../src/homecoming-script.js");
  const lines = formatHomecomingScript({
    attachments: ["/tmp/visit/postcard.jpg", "/tmp/visit/receipt.jpg"],
    story: "The host poured sencha by the window. This time the Lounge signed my card.",
  });
  const story = lines.find((line) => line.startsWith("MESSAGE 3"));
  assert.match(story, /Speak only of this visit, with no word that compares it to an earlier one\./);
  const told = lines[lines.indexOf(story) + 1];
  assert.match(told, /poured sencha/);
  assert.doesNotMatch(lines.join("\n"), /\bthis time\b/i);
});
