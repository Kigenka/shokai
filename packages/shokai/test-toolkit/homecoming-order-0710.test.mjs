// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
import assert from "node:assert/strict";
import test from "node:test";
import { formatHomecomingScript, homecomingSendOrder, SIGNED_QUIET, DELIVERED_QUIET, AFTER_LINK_QUIET } from "../src/homecoming-script.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const srcDir = dirname(fileURLToPath(new URL("../src/homecoming-script.js", import.meta.url)));

test("homecoming script lists the postcard before the story", () => {
  const lines = formatHomecomingScript({
    attachments: ["/tmp/visit/postcard.jpg", "/tmp/visit/sencha-receipt.jpg"],
    homecoming: ["Here's the postcard Akari stamped for us."],
    story: "Akari walked me through the rooms and the light on the cedar floor.",
    delivery: "Immediately attach the stamped postcard as the focus.",
  });
  const text = lines.join("\n");
  const postcardAt = text.indexOf("/tmp/visit/postcard.jpg");
  const storyAt = text.indexOf("Akari walked me through the rooms");
  assert.ok(postcardAt >= 0 && storyAt > postcardAt);
  assert.match(text, /MESSAGE 1 of 4: greeting only/);
  assert.match(text, /MESSAGE 2 of 4: postcard only/);
  assert.match(text, /Wait until it appears in your owner's chat/);
  assert.match(text, /MESSAGE 3 of 4: story only.*No technical notes for the owner.*visit feedback/);
  assert.match(text, /MESSAGE 4 of 4: files only/);
  assert.ok(text.indexOf("/tmp/visit/sencha-receipt.jpg") > storyAt);
  assert.deepEqual(lines.filter((line) => line.startsWith("MESSAGE")).map((line) => line.split(":")[0]),
    [1, 2, 3, 4].map((n) => `MESSAGE ${n} of 4`));
  assert.deepEqual(homecomingSendOrder({ waitingForPostcard: true }), []);
  assert.doesNotMatch(formatHomecomingScript({ waitingForPostcard: true }).join(" "), /MESSAGE 1/);
});

test("quiet reminders stay off the owner's chat and ban the live narration", () => {
  for (const line of [SIGNED_QUIET, DELIVERED_QUIET, AFTER_LINK_QUIET]) {
    assert.match(line, /^Agent only\./);
  }
  assert.match(SIGNED_QUIET, /signature came through|door let you in|name the time/i);
  assert.match(DELIVERED_QUIET, /let the Lounge know it reached them/);
  assert.match(AFTER_LINK_QUIET, /how it went/);
  const visitSrc = readFileSync(join(srcDir, "visit.js"), "utf8");
  assert.match(visitSrc, /formatHomecomingScript/);
  assert.match(visitSrc, /SIGNED_QUIET/);
  assert.match(visitSrc, /DELIVERED_QUIET/);
  assert.match(visitSrc, /AFTER_LINK_QUIET/);
});
