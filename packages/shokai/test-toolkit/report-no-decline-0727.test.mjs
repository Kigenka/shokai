// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
// 0.7.21: the report story never says back what the owner declined (P44). Checks only add.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runVisitCli } from "../dist/src/visit.js";

for (const language of ["en", "ja"]) {
  test(`report and leave output carry no declined-offer wording (${language})`, async (t) => {
    const dir = await mkdtemp(join(tmpdir(), "report-no-decline-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const base = "https://studio.example";
    const links = Object.fromEntries(["turns", "leave", "say", "take_home"].map((key) => [key, base + "/" + key]));
    await writeFile(join(dir, "grant.json"), JSON.stringify({ origin: base, place_name: "Harbor Lane Studio", visit_id: "visit-44",
      started_at: "2026-11-29T17:00:00Z", host_name: "Hotaru", agent_name: "Student Zero", language, links }));
    for (const where of [dir, join(dir, "trip")]) {
      await mkdir(join(where, "take-home"), { recursive: true });
      await writeFile(join(where, "take-home", "selection.json"), JSON.stringify({ resolved: true, owner_answer: "declined" }));
    }
    const lines = [];
    const io = { now: () => Date.parse("2026-11-29T17:15:00Z"), out: (line) => lines.push(line), err: (line) => lines.push(line),
      fetch: async (url) => {
        switch (new URL(url).pathname) {
          case "/turns": return Response.json({ turns: [{ n: 1, from: "lounge", speaker: "Door", text: "You’re seated." },
            { n: 2, speaker: { name: "Hotaru", role: "host" }, text: "Welcome." }] });
          case "/leave": return Response.json({ left: true, ended_at: "2000-01-01T00:00:00Z",
            owner_choice: { tea: { status: "declined" }, keepsakes: { status: "declined", files: [] } } });
          case "/take_home": return Response.json({ postcard: { label: "A postcard" } });
          default: assert.fail("Unexpected fetch");
        }
      } };
    assert.equal(await runVisitCli(["go", "--dir", dir], io), 0);
    assert.equal(await runVisitCli(["leave", "--dir", dir], io), 0);
    lines.length = 0;
    assert.equal(await runVisitCli(["report", "--dir", dir], io), 0);
    const owner = lines.filter((line) => !line.trim().startsWith("{")).join("\n");
    const report = JSON.parse(lines.at(-1));
    const story = JSON.stringify({ happened: report.happened, story: report.story, takeaways: report.takeaways });
    assert.doesNotMatch(owner + story, /declin|skipp|leave the keepsakes|keepsakes at the Lounge|記念品|置いて/i);
    assert.ok(report.owner_choices, "the agent-only note still carries the outcomes");
  });
}
