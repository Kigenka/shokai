// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
import assert from "node:assert/strict";
import test from "node:test";
import { formatHomecomingScript, SIGNED_QUIET, DELIVERED_QUIET, AFTER_LINK_QUIET } from "../src/homecoming-script.js";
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
  assert.match(text, /Send the postcard image as a separate attachment/);
  assert.match(text, /Wait until it appears in your owner's chat/);
  assert.match(text, /3\. Once the postcard has landed, tell this story/);
  assert.match(text, /4\. After the story, attach/);
  assert.ok(text.indexOf("/tmp/visit/sencha-receipt.jpg") > storyAt);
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
