// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
import assert from "node:assert/strict";
import test from "node:test";
import { formatHomecomingScript, homecomingSendOrder } from "../src/homecoming-script.js";

test("homecoming script lists the postcard before the story", () => {
  const lines = formatHomecomingScript({
    attachments: ["/tmp/visit/postcard.jpg", "/tmp/visit/sencha-receipt.jpg"],
    homecoming: ["Here is the first attachment."],
    story: "The listing had one item.",
    delivery: "Attach the first file.",
  });
  const text = lines.join("\n");
  const postcardAt = text.indexOf("/tmp/visit/postcard.jpg");
  const storyAt = text.indexOf("The listing had one item.");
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

test("each keepsake is a separate message and the receipt is last", () => {
  const attachments = ["postcard.jpg", "purchase-confirmation.jpg", "deck.pdf", "song.mp3"];
  const order = homecomingSendOrder({ attachments });
  assert.deepEqual(order.map(({ attachments }) => attachments),
    [[], ["postcard.jpg"], [], ["deck.pdf"], ["song.mp3"], ["purchase-confirmation.jpg"]]);
});

test("homecoming keeps purchase details and run commentary out of the story", () => {
  const script = formatHomecomingScript({
    attachments: ["postcard.jpg", "receipt.jpg", "deck.pdf"],
    story: "I met the host over tea. Receipt GGGL-Y7UL cost $18. Four visits today.",
  }).join("\n");
  assert.match(script, /I met the host over tea\./);
  assert.doesNotMatch(script, /GGGL-Y7UL|\$18|Four visits today/i);
  assert.match(script, /owner's name exactly as given/);
  assert.match(script, /receipt numbers or prices/);
});
