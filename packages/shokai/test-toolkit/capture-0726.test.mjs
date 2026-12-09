// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
// 0726 (capture lessons from the Dec 7 staging run): the owner's choices reach the visiting agent as one agent-only note,
// a no to tea or keepsakes is a normal outcome (exit 0, "declined, continue with visit turns"), and the homecoming never
// recaps skipped offers. Shapes copied from the staging packs. Checks only add.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { formatHomecomingScript, homecomingSendOrder, ownerChoices, OWNER_CHOICES_QUIET } from "../dist/src/homecoming-script.js";
import { runVisitCli } from "../dist/src/visit.js";

const origin = "http://127.0.0.1:9876";
const place = { display_name: "Bramble House", origin };
const turnNext = "visit turns --json";
const banned = /simulation|simulated|pretend|not real money|nothing is charged|this time|say done|tell me once/i;

test("owner_choices keeps outcomes the owner accepted and the agent-only line, with no price", () => {
  const studentZero = ownerChoices({ owner_choice: { tea: { status: "declined", item: null }, keepsakes: { status: "declined", files: [] } } });
  assert.deepEqual(studentZero.owner_choices, { agent_only: OWNER_CHOICES_QUIET });
  assert.match(OWNER_CHOICES_QUIET, /Do not recap any offer your owner turned down/);
  const kiran = ownerChoices({ owner_choice: { tea: { status: "ordered", item: "Sencha tin", receipt_id: "receipt-h3n3xWuz" }, keepsakes: { status: "declined", files: [] } },
    bring_home: { receipt: { price: { value: "22.00", currency: "USD", text: "$22" } } } });
  assert.deepEqual(kiran.owner_choices, { tea: "ordered", tea_item: "Sencha tin", agent_only: OWNER_CHOICES_QUIET });
  const rep6 = ownerChoices({ owner_choice: { tea: { status: "declined" }, keepsakes: { status: "picked", files: [{ label: "Shōkai hero film" }] } } });
  assert.deepEqual(rep6.owner_choices, { keepsakes: "picked", agent_only: OWNER_CHOICES_QUIET });
  const text = JSON.stringify([studentZero, kiran, rep6]);
  assert.doesNotMatch(text, /22|receipt-|\$|USD/);
});

test("owner_choices prefers the place's owner_choice.outcomes, then an offer's own outcome, then maps older statuses", () => {
  assert.deepEqual(ownerChoices({ owner_choice: { tea: { status: "menu_read" }, keepsakes: { status: "picked" }, outcomes: { tea: "declined", keepsakes: "picked" } } }).owner_choices,
    { keepsakes: "picked", agent_only: OWNER_CHOICES_QUIET });
  assert.deepEqual(ownerChoices({ owner_choice: { tea: { status: "menu_read", outcome: "no_answer" }, keepsakes: { status: "consented" } } }).owner_choices,
    { tea: "no_answer", keepsakes: "picked", agent_only: OWNER_CHOICES_QUIET });
  assert.deepEqual(ownerChoices({ owner_choice: { tea: { status: "skipped" }, keepsakes: { status: "expired" } } }).owner_choices,
    { tea: "not_offered", keepsakes: "no_answer", agent_only: OWNER_CHOICES_QUIET });
  assert.deepEqual(ownerChoices({}), {});
  assert.deepEqual(ownerChoices({ owner_choice: { tea: { status: "pending" } } }), {});
  assert.deepEqual(ownerChoices(null), {});
});

test("the homecoming script and send order never recap a skipped offer", () => {
  const declined = { attachments: ["/tmp/postcard.jpg"], postcardAttachment: "/tmp/postcard.jpg", includePostcard: true,
    story: "Hotaru poured sencha and I learned that the Lounge signed my card. I left." };
  const script = formatHomecomingScript(declined).join("\n");
  assert.doesNotMatch(script, /declin|skipp|no thanks|didn.t (?:order|choose)|did not (?:order|choose)|left the (?:tea|keepsakes)|passed on/i);
  assert.doesNotMatch(script, banned);
  assert.doesNotMatch(JSON.stringify(homecomingSendOrder(declined)), /declin|skipp/i);
  const note = JSON.stringify(ownerChoices({ owner_choice: { tea: { status: "declined" }, keepsakes: { status: "declined" } } }));
  assert.ok(!script.includes("owner_choices") && !script.includes(OWNER_CHOICES_QUIET), "the agent-only note is not part of the owner script");
  assert.match(note, /Do not recap any offer your owner turned down/);
});

async function waiting(t, choices, ...flags) {
  const dir = await mkdtemp(join(tmpdir(), "capture-0726-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const token = "mock-visit-token";
  await writeFile(join(dir, "setup.json"), JSON.stringify({ origin, place, environment: "test" }));
  await writeFile(join(dir, "grant.json"), JSON.stringify({ origin, token, links: { visit: "/visit" } }));
  const page = { test: true, token, place, owner_choice: choices, keepsake_state: { status: "open", opened_at: "2026-12-02T19:03:00Z" } };
  const out = [], err = [];
  const code = await runVisitCli(["wait", "--dir", dir, ...flags], {
    out: (line) => out.push(line), err: (line) => err.push(line),
    fetch: async () => Response.json(page), sleep: async () => {},
  });
  return { code, out, err };
}

test("a tea decline in the wait step is a normal outcome: exit 0, continue with visit turns, action first", async (t) => {
  const { code, out, err } = await waiting(t, { tea: { status: "declined", opened_at: "2026-12-02T19:01:00Z" } });
  assert.equal(code, 0, out.join("\n") + err.join("\n"));
  const event = JSON.parse(out.at(-1));
  assert.equal(event.event, "declined");
  assert.equal(event.next, turnNext);
  assert.equal(event.note, "declined, continue with visit turns");
  // The action comes before any wait wording: `next` is the first instruction key and nothing in the event says to wait or restart.
  const keys = Object.keys(event);
  assert.ok(keys.indexOf("next") < keys.indexOf("note"), keys.join(","));
  assert.equal(Object.hasOwn(event, "say_to_owner"), false);
  assert.doesNotMatch(JSON.stringify(event), /\bwait(?:ing)?\b|restart|again/i);
  assert.deepEqual(err, []);
  assert.doesNotMatch(out.join("\n") + err.join("\n"), banned);
});

test("a keepsakes decline is also a normal outcome", async (t) => {
  const { code, out } = await waiting(t, { tea: { status: "ordered", item: "Sencha" }, keepsakes: { status: "declined" } }, "--for", "keepsakes");
  assert.equal(code, 0, out.join("\n"));
  const event = JSON.parse(out.at(-1));
  assert.deepEqual([event.event, event.next, event.note], ["declined", turnNext, "declined, continue with visit turns"]);
});

test("an expired choice still exits 3, as before", async (t) => {
  const { code, out } = await waiting(t, { tea: { status: "expired", opened_at: "2026-12-02T19:01:00Z" } });
  assert.equal(code, 3, out.join("\n"));
  const event = JSON.parse(out.at(-1));
  assert.equal(event.event, "expired");
  assert.equal(event.note, undefined);
});

test("leave and report carry owner_choices, and nothing in the owner's homecoming recaps a decline", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "capture-leave-0726-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const base = "https://studio.example";
  const links = Object.fromEntries(["turns", "leave", "say", "take_home"].map((key) => [key, base + "/" + key]));
  await writeFile(join(dir, "grant.json"), JSON.stringify({ origin: base, place_name: "Harbor Lane Studio", visit_id: "visit-43",
    started_at: "2026-11-29T17:00:00Z", host_name: "Hotaru", agent_name: "Student Zero", links }));
  const lines = [];
  const io = { now: () => Date.parse("2026-11-29T17:15:00Z"), out: (line) => lines.push(line), err: (line) => lines.push(line),
    fetch: async (url) => {
      switch (new URL(url).pathname) {
        case "/turns": return Response.json({ turns: [{ n: 1, from: "lounge", speaker: "Door", text: "You’re seated." },
          { n: 2, speaker: { name: "Hotaru", role: "host" }, text: "Welcome." }] });
        case "/leave": return Response.json({ left: true, ended_at: "2000-01-01T00:00:00Z",
          owner_choice: { tea: { status: "declined", outcome: "declined", item: null }, keepsakes: { status: "declined", outcome: "declined", files: [] } } });
        case "/take_home": return Response.json({ postcard: { label: "A postcard" } });
        default: assert.fail("Unexpected fetch");
      }
    } };
  assert.equal(await runVisitCli(["go", "--dir", dir], io), 0);
  lines.length = 0;
  assert.equal(await runVisitCli(["leave", "--dir", dir], io), 0);
  const leave = lines.flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } }).find((row) => row.files);
  assert.deepEqual(leave.owner_choices, { agent_only: OWNER_CHOICES_QUIET });
  const owner = lines.filter((line) => !line.trim().startsWith("{")).join("\n");
  assert.doesNotMatch(owner, /declin|skipp|no thanks|did not (?:order|choose)/i);
  lines.length = 0;
  assert.equal(await runVisitCli(["report", "--dir", dir], io), 0);
  const report = JSON.parse(lines.at(-1));
  assert.deepEqual(report.owner_choices, { agent_only: OWNER_CHOICES_QUIET });
  const story = lines.filter((line) => !line.trim().startsWith("{")).join("\n");
  assert.doesNotMatch(story, /declin|skipp|no thanks|did not (?:order|choose)/i);
});

test("declining tea and keepsakes leaves a greeting and stamped postcard at homecoming", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "capture-postcard-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, "grant.json"), JSON.stringify({ origin, place_name: place.display_name,
    links: { visit: "/visit" } }));
  const postcard = Buffer.from("ffd8ff01", "hex");
  const owner_choice = {
    tea: { status: "declined", recorded_at: "2026-12-08T19:01:00Z" },
    keepsakes: { status: "declined", recorded_at: "2026-12-08T19:03:00Z" },
  };
  const out = [], err = [];
  const run = (...args) => runVisitCli([...args, "--dir", dir], {
    out: (line) => out.push(line), err: (line) => err.push(line),
    fetch: async (url) => {
      if (url === origin + "/postcard") return new Response(postcard, { headers: { "content-type": "image/jpeg" } });
      assert.equal(url, origin + "/visit");
      return Response.json({ owner_choice, visit_complete: true, deliverables: [{
        name: "postcard.jpg", label: "Stamped postcard", url: origin + "/postcard", media_type: "image/jpeg",
        bytes: postcard.length, sha256: "sha-256:" + createHash("sha256").update(postcard).digest("base64url"),
        hand_to: "owner", required: true,
      }] });
    },
  });

  for (const kind of ["choice", "keepsakes"]) {
    assert.equal(await run("wait", "--for", kind), 0);
    const event = JSON.parse(out.at(-1));
    assert.deepEqual([event.event, event.next, event.note], ["declined", turnNext, "declined, continue with visit turns"]);
    assert.equal(Object.hasOwn(event, "say_to_owner"), false);
    assert.deepEqual(err, []);
    out.length = 0;
  }

  assert.equal(await run("homecoming", "--json"), 0, err.join("\n"));
  const checkScript = (result) => {
    assert.deepEqual(result.send_order.map(({ kind }) => kind), ["greeting", "postcard"]);
    assert.deepEqual(result.send_order[1].attachments, result.attachments);
    assert.deepEqual(result.owner_choices, { agent_only: OWNER_CHOICES_QUIET });
    assert.match(result.homecoming_script[1], /^MESSAGE 1 of 2: greeting/);
    assert.match(result.homecoming_script[2], /^MESSAGE 2 of 2: postcard/);
    assert.equal(result.homecoming_script.length, 3);
    assert.doesNotMatch(result.homecoming_script.join("\n"), /story|receipt|keepsake/i);
  };
  const recap = /declined|skipped offer|another time|leave the keepsakes/i;
  assert.doesNotMatch(out.join("\n"), recap);
  const homecoming = JSON.parse(out.at(-1));
  checkScript(homecoming);

  out.length = 0;
  assert.equal(await run("homecoming", "--json"), 0, err.join("\n"));
  assert.doesNotMatch(out.join("\n"), recap);
  const output = out.map((line) => JSON.parse(line));
  const ready = output.find(({ event }) => event === "homecoming_ready");
  checkScript(ready);
  assert.deepEqual(output.at(-1).send_order, homecoming.send_order);
});
