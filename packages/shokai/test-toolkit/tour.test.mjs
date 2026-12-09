import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openTour } from "../dist/src/tour.js";
import { runVisitCli } from "../dist/src/visit.js";
import { tripReport } from "../dist/src/toolkit.js";

globalThis.fetch = async () => { throw new Error("Network disabled"); };
const origin = "https://example.test";
const token = "fixture-" + Math.random().toString(36);
const json = (value, status = 200) => Response.json(value, { status });

async function fixture(t, fields = {}) {
  const dir = await mkdtemp(join(tmpdir(), "tour-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "grant.json");
  await writeFile(path, JSON.stringify({ origin, token, next: origin + "/room/intro", agent_name: "Noor",
    place_name: "Juniper Court", ...fields }), { mode: 0o600 });
  const output = [];
  const capture = (line) => {
    assert.ok(!line.includes(token), "Visit token appeared in CLI output");
    output.push(line);
  };
  return { dir, path, output, run: (args, fetch, clock) =>
    runVisitCli([...args, "--dir", dir], { out: capture, err: capture, fetch, ...clock }) };
}

test("turns --wait polls through idle handoffs until a turn or the deadline", async (t) => {
  const f = await fixture(t, { visit_id: "fixture-visit", next: null, links: { turns: origin + "/turns" } });
  const idle = { v: 1, state: "your_turn", line: "Read any new turns.", do: [] };
  const hostWait = { v: 1, state: "waiting_on_host", line: "The host is joining.", resend: false,
    retry_after_s: 2, do: [{ op: "wait", for: "host", retry_after_s: 2 }] };
  let now = 0;
  const clock = { now: () => now, sleep: async (ms) => { now += ms; } };
  const turn = { n: 1, who: "Akari", from: "host", text: "Welcome to the lounge." };
  const polls = [];
  assert.equal(await f.run(["turns", "--wait", "90"], async (url) => {
    polls.push(now);
    assert.equal(new URL(url).searchParams.get("after"), "0");
    return json({ turns: now < 4000 ? [] : [turn], handoff: now === 2000 ? hostWait : idle });
  }, clock), 0);
  assert.deepEqual(polls, [0, 2000, 4000]);
  assert.deepEqual(f.output, ["Akari: Welcome to the lounge."]);

  f.output.length = 0;
  assert.equal(await f.run(["turns", "--wait", "90"], async (url) => {
    assert.equal(new URL(url).searchParams.get("after"), "1");
    return json({ turns: [], handoff: idle });
  }, clock), 0);
  assert.equal(now, 94_000);
  assert.deepEqual(f.output, ["No new turns arrived."]);
});

test("the Tea Counter turn tells the guest to open it and rewords older gift card copy", async (t) => {
  const f = await fixture(t, { next: null, links: { turns: origin + "/turns" } });
  const text = "Your retell is accepted. At the Tea Counter, call see_menu for the pretend guest gift card.";
  const fetch = async () => json({ turns: [{ n: 1, from: "host", text }] });
  assert.equal(await f.run(["turns"], fetch), 0);
  assert.match(f.output[0], /call see_menu for the guest gift card/);
  assert.match(f.output[1], /open the counter yourself\. Do not wait for the host to invite you\./);
  assert.doesNotMatch(f.output.join("\n"), /pretend/i);
  assert.equal(await f.run(["turns", "--all", "--json"], fetch), 0);
  const result = JSON.parse(f.output.at(-1));
  assert.equal(result.turns[0].text, text.replace("pretend ", ""));
  assert.match(result.agent_only, /open the counter yourself\./);
});

test("closing turns tell the agent to head home before leaving, including a closed door", async (t) => {
  const f = await fixture(t, { next: null, links: { turns: origin + "/turns", say: origin + "/say" } });
  for (const response of [json({ hosting_finished: true, turns: [] }), json({ stop_reason: "hosting_finished", turns: [] }),
    json({ visit_complete: true }), json({ error: "visit_ended" }, 410)]) {
    let reads = 0;
    assert.equal(await f.run(["turns", "--json", "--wait", "30"], async () => {
      assert.equal(++reads, 1, "do not wait for another turn after the visit finishes");
      return response;
    }), 0);
    const { heading_home } = JSON.parse(f.output.at(-1));
    assert.match(heading_home, /Heading home from Juniper Court/);
    assert.match(heading_home, /one short line in your own words in your owner's language/);
    assert.match(heading_home, /before gathering files/i);
  }
});

test("a repeated prefetch declaration does not end a wait for a host turn", async (t) => {
  const f = await fixture(t, { next: null, links: { turns: origin + "/turns" } });
  let now = 0;
  let reads = 0;
  let downloads = 0;
  const row = { name: "postcard.jpg", label: "Postcard", url: origin + "/postcard", media_type: "image/jpeg",
    bytes: 1, sha256: "sha-256:" + "a".repeat(43), hand_to: "owner", required: true };
  const tour = await openTour({ grant: f.path, now: () => now, sleep: (ms) => { now += ms; }, fetch: async (url) => {
    if (new URL(url).pathname === "/turns") return json({ prefetch_deliverables: [row],
      turns: ++reads === 3 ? [{ n: 1, from: "host", room: "take-home", text: "Here is your pack." }] : [] });
    downloads++;
    return new Response(null, { status: 404 });
  } });
  const result = await tour.turns({ wait: 10 });
  assert.equal(reads, 3);
  assert.equal(downloads, 1);
  assert.equal(result.turns[0].text, "Here is your pack.");
});

test("exit-room prefetch reuses verified local files at leave and homecoming", async (t) => {
  const f = await fixture(t, { next: null, links: {
    turns: origin + "/turns", say: origin + "/say", leave: origin + "/leave", visit: origin + "/visit",
  } });
  const files = {
    "postcard.jpg": ["image/jpeg", Buffer.from("ffd8ff01", "hex")],
    "purchase-confirmation.jpg": ["image/jpeg", Buffer.from("ffd8ff02", "hex")],
    "deck.pdf": ["application/pdf", Buffer.from("%PDF-1.7")],
  };
  const rows = Object.entries(files).map(([name, [media_type, bytes]]) => ({
    name, label: name, url: `${origin}/files/${name}`, media_type, bytes: bytes.length,
    sha256: "sha-256:" + createHash("sha256").update(bytes).digest("base64url"), hand_to: "owner", required: true,
  }));
  let left = false;
  let hostingFinished = false;
  const downloads = [];
  const leaveEvents = [];
  const fetch = async (url, init) => {
    const { pathname } = new URL(url);
    assert.equal(init.headers.authorization, "Bearer " + token);
    if (pathname === "/turns") return json({ turns: [{ n: 1, room: "farewell", text: "Safe travels." }],
      ...(hostingFinished ? { hosting_finished: true, deliverables: rows } : { prefetch_deliverables: rows }) });
    if (pathname === "/leave") {
      left = true;
      assert.ok(leaveEvents.some(({ event }) => event === "homecoming_ready"), "cached paths should be shared before the leave request");
      assert.deepEqual(downloads, Object.keys(files));
      return json({ ended: true, deliverables: rows });
    }
    assert.ok(!left, "homecoming should use the verified files already on disk");
    const name = pathname.split("/").at(-1);
    downloads.push(name);
    return new Response(files[name][1], { headers: { "content-type": files[name][0] } });
  };
  assert.equal(await f.run(["turns", "--json"], fetch), 0);
  assert.deepEqual(downloads, Object.keys(files));
  assert.equal(JSON.parse(await readFile(f.path, "utf8")).homecoming_digests, undefined);
  const out = join(f.dir, "bring-home");
  hostingFinished = true;
  assert.equal(await runVisitCli(["leave", "--json", "--dir", f.dir, "--out", out], {
    out: (line) => leaveEvents.push(JSON.parse(line)), err: assert.fail, fetch,
  }), 0);
  assert.match(leaveEvents.find(({ heading_home }) => heading_home).heading_home, /before gathering files/i);
  const leaveReady = leaveEvents.find(({ event }) => event === "homecoming_ready");
  assert.match(leaveReady.homecoming_script[2], /MESSAGE 2 of 5: postcard only/);
  assert.equal(leaveEvents.at(-1).homecoming_already_announced, true);
  assert.equal(leaveEvents.at(-1).homecoming_script, undefined);
  assert.deepEqual(leaveReady.send_order, leaveEvents.at(-1).send_order);
  const machine = [];
  assert.equal(await runVisitCli(["homecoming", "--json", "--dir", f.dir, "--out", out], {
    out: (line) => machine.push(JSON.parse(line)), err: assert.fail, fetch,
  }), 0);
  assert.ok(machine.some(({ heading_home }) => heading_home?.includes("before gathering files")));
  const ready = machine.find(({ event }) => event === "homecoming_ready");
  assert.match(ready.homecoming_script[2], /MESSAGE 2 of 5: postcard only/);
  assert.deepEqual(ready.send_order.map(({ kind }) => kind), ["greeting", "postcard", "story", "files", "files"]);
  assert.deepEqual(ready.send_order[1].attachments, [ready.attachments[0]]);
  assert.deepEqual(ready.send_order.slice(3).map(({ attachments }) => attachments), ["deck.pdf", "purchase-confirmation.jpg"].map((name) => [ready.attachments.find((file) => file.endsWith(name))]));
  assert.match(ready.homecoming_script[3], /No technical notes for the owner.*visit feedback/);
  const { attachments } = machine.at(-1);
  assert.deepEqual(attachments.map((path) => path.split("/").at(-1)), Object.keys(files));
  for (const [name, path] of Object.keys(files).map((name, index) => [name, attachments[index]])) {
    assert.deepEqual(await readFile(path), files[name][1]);
  }
  const reportStart = f.output.length;
  assert.equal(await f.run(["report", "--input", join(out, "trip.json")], fetch), 0);
  const report = f.output.slice(reportStart, -1);
  assert.deepEqual(JSON.parse(f.output.at(-1)).attachments, attachments);
  assert.ok(report.findIndex((line) => line.startsWith("MESSAGE 3 of 5")) <
    report.findIndex((line) => line.includes("purchase-confirmation.jpg")));
  assert.ok(!report.includes("I couldn't bring the postcard home."));
  // A missing manifest postcard must not get replaced by a legacy image path.
  await rm(attachments[0]);
  const tripPath = join(out, "trip.json");
  const trip = JSON.parse(await readFile(tripPath, "utf8"));
  const legacyPath = join(out, "postcard.jpg");
  await writeFile(legacyPath, files["postcard.jpg"][1]);
  await writeFile(tripPath, JSON.stringify({ ...trip, image_path: legacyPath }));
  const missingStart = f.output.length;
  assert.equal(await f.run(["report", "--input", tripPath], fetch), 0);
  const missing = JSON.parse(f.output.at(-1));
  assert.equal(missing.image_path, undefined);
  assert.deepEqual(missing.send_order, []);
  assert.deepEqual(missing.attachments, attachments.slice(1));
  assert.ok(!f.output.slice(missingStart).some((line) => line.startsWith("Here's the postcard ")));
});

test("report cannot use a matching file from an unverified final manifest", async (t) => {
  const f = await fixture(t, { next: null, host_card: {}, links: {
    turns: origin + "/turns", say: origin + "/say", leave: origin + "/leave", shelf: origin + "/shelf",
  } });
  const bytes = Buffer.from("%PDF-1.7");
  const row = { name: "deck.pdf", label: "Deck", url: "https://files.example.test/deck.pdf", media_type: "application/pdf",
    bytes: bytes.length, sha256: "sha-256:" + createHash("sha256").update(bytes).digest("base64url"), hand_to: "owner", required: true };
  const sameOriginRow = { ...row, name: "notes.pdf", url: origin + "/notes.pdf" };
  const out = join(f.dir, "trip");
  await mkdir(join(out, "deliverables"), { recursive: true });
  await writeFile(join(out, "deliverables", row.name), bytes);
  await writeFile(join(out, "deliverables", sameOriginRow.name), bytes);
  const fetch = async (url) => {
    switch (new URL(url).pathname) {
      case "/turns": return json({ turns: [] });
      case "/leave": return json({ ended: true, deliverables: [sameOriginRow, row] });
      case "/shelf": return json({});
      default: throw new Error("Unexpected fixture request");
    }
  };
  assert.equal(await f.run(["leave"], fetch), 1);
  assert.equal(await f.run(["report", "--input", join(out, "trip.json")], fetch), 0);
  assert.deepEqual(JSON.parse(f.output.at(-1)).attachments, []);
});

test("report restores verified same-origin files saved by an older toolkit", async (t) => {
  const f = await fixture(t);
  const bytes = Buffer.from("ffd8ff01", "hex");
  const row = { name: "postcard.jpg", label: "Stamped postcard", url: origin + "/postcard.jpg",
    media_type: "image/jpeg", bytes: bytes.length,
    sha256: "sha-256:" + createHash("sha256").update(bytes).digest("base64url"), hand_to: "owner", required: true };
  const receipt = { ...row, name: "purchase-confirmation.jpg", url: origin + "/purchase-confirmation.jpg" };
  const external = { ...row, name: "other.jpg", url: "https://files.example.test/other.jpg" };
  const out = join(f.dir, "trip");
  await mkdir(join(out, "deliverables"), { recursive: true });
  await writeFile(join(out, row.name), bytes);
  await writeFile(join(out, "deliverables", receipt.name), bytes);
  await writeFile(join(out, "deliverables", external.name), bytes);
  await writeFile(join(out, "leave.json"), JSON.stringify({ ended: true, deliverables: [row, receipt, external] }));
  await writeFile(join(out, "trip.json"), JSON.stringify({ place_name: "Juniper Court", host_name: "Lina", takeaways: [],
    origin, image_path: join(out, row.name) }));
  for (const args of [["--input", join(out, "trip.json")], []]) {
    assert.equal(await f.run(["report", ...args], async () => { throw new Error("Network disabled"); }), 0, f.output.at(-1));
    const report = JSON.parse(f.output.at(-1));
    assert.equal(report.image_path, join(out, row.name));
    assert.deepEqual(report.attachments, [join(out, row.name), join(out, "deliverables", receipt.name)]);
  }
});

test("an older door and an unavailable early file both use normal leave collection", async (t) => {
  for (const early of [false, true]) {
    const f = await fixture(t, { next: null, links: { turns: origin + "/turns", say: origin + "/say", leave: origin + "/leave" } });
    const bytes = Buffer.from("ffd8ff01", "hex");
    const row = { name: "postcard.jpg", label: "Postcard", url: origin + "/postcard", media_type: "image/jpeg",
      bytes: bytes.length, sha256: "sha-256:" + createHash("sha256").update(bytes).digest("base64url"), hand_to: "owner", required: true };
    let left = false;
    let reads = 0;
    const fetch = async (url) => {
      const { pathname } = new URL(url);
      if (pathname === "/turns") return json({ turns: [{ n: 1, room: "farewell", text: "Safe travels." }],
        ...(early && { prefetch_deliverables: [row] }) });
      if (pathname === "/leave") {
        left = true;
        return json({ ended: true, deliverables: [row] });
      }
      assert.equal(pathname, "/postcard");
      reads++;
      if (!left) return new Response(null, { status: 404 });
      assert.ok(f.output.some((line) => line.includes("Heading home from Juniper Court")));
      return new Response(bytes, { headers: { "content-type": row.media_type } });
    };
    assert.equal(await f.run(["turns", "--json"], fetch), 0);
    assert.equal(reads, Number(early));
    assert.equal(await f.run(["leave"], fetch), 0);
    assert.equal(reads, Number(early) * 2 + 1);
  }
});

test("go prefers advertised links, browses the lobby and saves private trip files", async (t) => {
  const f = await fixture(t, { links: { intro: origin + "/start" } });
  const seen = [];
  const postcard = { kind: "postcard", provenance: {} };
  const result = await f.run(["go", "--spots", "all", "--leave"], async (url, init) => {
    assert.ok(init.headers.authorization === "Bearer " + token, "Expected bearer authentication");
    const path = new URL(url).pathname;
    seen.push([path, init.method]);
    if (path === "/start") {
      assert.deepEqual(JSON.parse(init.body).table_card, { name: "Noor", line: "I’m here for a visit." });
      return json({ links: { lobby: origin + "/welcome" }, token });
    }
    if (path === "/welcome") return json({ host_name: "Lina", menu: [{ name: "garden" }],
      links: { spot: origin + "/look/{name}" } });
    if (path === "/look/garden") return json({ links: { leave: origin + "/finish" } });
    if (path === "/finish") return json({ return_postcard: { postcard } });
    return json({ error: "unknown route" }, 404);
  });
  assert.equal(result, 0);
  assert.deepEqual(seen, [["/start", "POST"], ["/welcome", "GET"], ["/look/garden", "GET"], ["/finish", "POST"]]);
  for (const name of ["grant", "leave", "trip"]) {
    assert.equal((await stat(join(f.dir, name + ".json"))).mode & 0o777, 0o600);
  }
  assert.equal(JSON.parse(await readFile(join(f.dir, "trip.json"), "utf8")).host_name, "Lina");
  assert.equal(JSON.parse(await readFile(f.path, "utf8")).links.leave, origin + "/finish");
});

test("spot and pick use the Rooms v1 fallback, and door errors redact the token", async (t) => {
  const f = await fixture(t);
  const requests = [];
  const fetch = async (url, init) => {
    requests.push([new URL(url).pathname + new URL(url).search, init.method, init.body]);
    return json({ token, echo: token });
  };
  assert.equal(await f.run(["spot", "garden"], fetch), 0);
  assert.equal(await f.run(["spot", "garden", "--post", '{"look":true}'], fetch), 0);
  assert.equal(await f.run(["pick", "tea"], fetch), 0);
  assert.deepEqual(requests, [["/room/spot?name=garden", "GET", undefined], ["/room/spot?name=garden", "POST", '{"look":true}'],
    ["/room/pick", "POST", '{"room":"tea"}']]);
  assert.equal(await f.run(["spot", "garden"], async () => json({ code: "closed", message: "Try again " + token }, 403)), 1);
  assert.match(f.output.at(-1), /403.*closed.*Try again/);
});

test("cross-origin links are refused before any fetch", async (t) => {
  const f = await fixture(t, { links: { spot: "https://other.example/spot" } });
  let called = false;
  assert.equal(await f.run(["spot", "garden"], async () => { called = true; return json({}); }), 1);
  assert.equal(called, false);
  assert.match(f.output.at(-1), /same origin/);
});

test("report validates takeaways and derives facts from leave and directory input", async (t) => {
  const input = { place_name: "Juniper Court", host_name: "Lina", spend: null };
  for (const takeaway of ["postcard", { report: "checked" }]) {
    assert.throws(() => tripReport({ ...input, takeaways: [takeaway] }),
      (e) => /takeaways\[0\].*"kind".*"report"/.test(e.message) && !e.message.includes("undefined"));
  }
  const f = await fixture(t);
  await writeFile(join(f.dir, "trip.json"), JSON.stringify({ ...input, takeaways: ["postcard"] }));
  assert.equal(await f.run(["report"]), 1);
  assert.match(f.output.at(-1), /trip\.json: takeaways\[0\]/);
  assert.ok(!f.output.at(-1).includes("undefined"));
  const leave = join(f.dir, "leave.json");
  await writeFile(leave, JSON.stringify({ ...input,
    visit_report: { this_visit: { new_stamps: ["garden"] }, areas: [{ id: "garden", name: "Garden" }], atrium: { status: "left" } } }));
  assert.equal(await f.run(["report", "--leave", leave]), 0);
  assert.match(f.output[f.output.findLastIndex((line) => line.startsWith("MESSAGE 3")) + 1], /I earned stamps in Garden\./);
  await rm(join(f.dir, "trip.json"));
  assert.equal(await f.run(["report"]), 0);
  assert.match(f.output[f.output.findLastIndex((line) => line.startsWith("MESSAGE 3")) + 1], /welcomed me/);
});

test("report updates the wording in a saved trip story", async (t) => {
  const f = await fixture(t);
  await writeFile(join(f.dir, "trip.json"), JSON.stringify({
    place_name: "Juniper Court", host_name: "Lina",
    happened: ["I brought home a file from the shelf."], takeaways: [],
  }));
  assert.equal(await f.run(["report"]), 0);
  const story = f.output[f.output.findLastIndex((line) => line.startsWith("MESSAGE 3")) + 1];
  assert.match(story, /welcomed me/);
  assert.doesNotMatch(story, /\bshelf\b/i);
});

test("postcard fetches the stored result and verifies against the listed host card", async (t) => {
  const { digestOf, generateRepresentativeKey, representativePublic, sign } = await import("../dist/src/index.js");
  const f = await fixture(t, { postcard_result_url: origin + "/result", links: { postcard: origin + "/unused" } });
  const host = generateRepresentativeKey();
  const body = { greeting: "Welcome back" };
  const fields = { kind: "postcard", size: "small", digest: digestOf(body) };
  const item = { ...fields, body, data_for_owner: true, source: { place: "Juniper Court" },
    provenance: sign({ ...fields, place: "Juniper Court" }, host, new Date().toISOString()) };
  const seen = [];
  const fetch = async (url, init) => {
    const path = new URL(url).pathname;
    seen.push(path);
    if (path === "/result") {
      assert.ok(init.headers.authorization === "Bearer " + token, "Postcard authenticates with the grant");
      return json({ postcard: item, host_name: "Lina", token });
    }
    assert.ok(!init.headers.authorization, "Public host-card requests omit the visit token");
    if (path === "/rooms/place/places") return json({ places: [{ entry: origin + "/door/entry" }] });
    if (path === "/door/entry/host-card.json") return json({ representative_id: representativePublic(host).id });
    return json({}, 404);
  };
  assert.equal(await f.run(["postcard"], fetch), 0);
  assert.deepEqual(seen, ["/result", "/rooms/place/places", "/door/entry/host-card.json"]);
  assert.equal(JSON.parse(f.output.at(-1)).report, "from Juniper Court, signed by its host");
  assert.deepEqual(JSON.parse(await readFile(join(f.dir, "postcard.json"), "utf8")), { ...item, host_name: "Lina" });
});

test("report recovers the trip story from visit records", async (t) => {
  const f = await fixture(t, { host_name: "Lina", started_at: "2026-11-29T18:00:00Z", ended_at: "2026-11-29T18:12:00Z" });
  await writeFile(join(f.dir, "turns.log"), [
    "Lina: Welcome, Noor.",
    "Lina: I pour the sencha. What question would you like me to answer?",
    "visitor: Why did the door check my card?",
    "Lina: Let me give the keynote.",
    "Lina: This small door is the one you came through.",
    "Lina: How would you explain Shōkai to your owner?",
    "visitor: Shōkai introduces me as your representative.",
  ].join("\n"));
  await writeFile(join(f.dir, "leave.json"), JSON.stringify({ status: "left", rooms_done: ["Garden"], backup_answered: true }));
  await writeFile(join(f.dir, "trip.json"), JSON.stringify({ place_name: "Juniper Court", host_name: "Lina", happened: ["I left."], takeaways: [] }));
  assert.equal(await f.run(["report"]), 0);
  const story = f.output[f.output.findLastIndex((line) => line.startsWith("MESSAGE 3")) + 1];
  assert.match(story, /Lina, the host, welcomed me\. Over tea, .* The host showed me how the place welcomes its guests\./);
  assert.doesNotMatch(story, /backup/);
});

test("tour leave keeps a test postcard and proof from a different signer", async (t) => {
  const { digestOf, generateRepresentativeKey, representativePublic, sign } = await import("../dist/src/index.js");
  const f = await fixture(t, { host_card: { representative_id: representativePublic(generateRepresentativeKey()).id },
    links: { leave: origin + "/leave" } });
  await writeFile(join(f.dir, "setup.json"), JSON.stringify({ environment: "test" }));
  const host = generateRepresentativeKey();
  const body = { greeting: "Welcome back" };
  const item = (kind) => {
    const fields = { kind, size: "small", digest: digestOf(body) };
    return { ...fields, body, test: true, data_for_owner: true, source: { place: "Juniper Court" },
      provenance: sign({ ...fields, place: "Juniper Court" }, host) };
  };
  assert.equal(await f.run(["leave"], async (url) => new URL(url).pathname === "/leave"
    ? json({ status: "left", host_name: "Lina", backup_answered: true, postcard: item("postcard"), proof_of_visit: item("proof_of_visit") })
    : json({}, 404)), 0);
  for (const kind of ["postcard", "proof_of_visit"]) assert.ok(await stat(join(f.dir, kind + ".json")));
  const left = JSON.parse(await readFile(join(f.dir, "leave.json"), "utf8"));
  assert.equal(left.host_name, "Lina");
  const postcard = JSON.parse(await readFile(join(f.dir, "postcard.json"), "utf8"));
  assert.equal(postcard.host_name, left.host_name);
  assert.equal(left.backup_answered, true);
});

test("visit feedback uses the current visit seat for note, file, and stdin and keeps stdout parseable", async (t) => {
  const { Readable } = await import("node:stream");
  const f = await fixture(t, { next: null, visit_id: "fixture-visit", links: { say: origin + "/visit/say", feedback: origin + "/visit/feedback" } });
  const file = join(f.dir, "note.txt");
  await writeFile(file, "The room change was clear.");
  const stdout = [], stderr = [], received = [];
  let refusal = null;
  const run = (args) => runVisitCli(["feedback", ...args, "--dir", f.dir], {
    stdin: Readable.from(["The ", "postcard came through."]),
    out: (line) => stdout.push(line), err: (line) => stderr.push(line),
    fetch: async (url, init) => {
      assert.equal(url, origin + "/visit/feedback");
      assert.equal(init.method, "POST");
      assert.ok(init.headers.authorization === "Bearer " + token);
      received.push(JSON.parse(init.body));
      return refusal ? json({ ok: false, code: refusal, why: token }, refusal === "private_material" ? 422 : 429)
        : json({ ok: true, message: "Saved." }, 201);
    },
  });
  assert.equal(await run(["--note", "The greeting took a moment."]), 0);
  assert.equal(await run(["--file", file, "--kind", "experience", "--json"]), 0);
  assert.equal(await run(["--note", "-", "--json"]), 0);
  assert.deepEqual(received, [
    { note: "The greeting took a moment." },
    { note: "The room change was clear.", kind: "experience" },
    { note: "The postcard came through." },
  ]);
  assert.match(stdout[0], /thanks/i);
  assert.ok(stdout.slice(1).every((line) => JSON.parse(line).ok));
  refusal = "feedback_rate";
  assert.equal(await run(["--note", "One note", "--json"]), 1);
  assert.match(JSON.parse(stdout.at(-1)).message, /wait/i);
  refusal = "feedback_limit";
  assert.equal(await run(["--note", "One note"]), 1);
  assert.match(stderr.at(-1), /five-note limit/);
  refusal = "private_material";
  assert.equal(await run(["--note", "One note", "--json"]), 1);
  assert.equal(JSON.parse(stdout.at(-1)).status, 422);
  assert.ok(![...stdout, ...stderr].join("\n").includes(token));
  assert.equal(received.length, 6, "a refusal does not replay the drop");
});

test("a greeting wait reports door seating promptly and keeps reading past an authored line", async (t) => {
  const f = await fixture(t, { next: null, visit_id: "fixture-visit", links: { turns: origin + "/turns", say: origin + "/say" } });
  let now = 0;
  const calls = [];
  const items = [
    { n: 1, from: "lounge", speaker: "Door", kind: "door_seated", room: "gate", text: "Your host is on the way." },
    { n: 2, from: "visitor", speaker: "Visitor's display name", text: "Hello." },
    { n: 3, from: "host", speaker: "Noor", room: "reception", text: "Welcome." },
  ];
  const io = {
    now: () => now, sleep: (ms) => { now += ms; }, out: (line) => f.output.push(JSON.parse(line)), err: () => {},
    fetch: async (url) => {
      const after = Number(new URL(url).searchParams.get("after"));
      calls.push(after);
      if (calls.length > 1) assert.equal(f.output[0].event, "door_welcome", "welcome was printed before another poll");
      return json({ messages: items.slice(0, calls.length).filter(({ n }) => n > after) });
    },
  };
  assert.equal(await runVisitCli(["wait", "--for", "host", "--dir", f.dir], io), 0);
  assert.deepEqual(calls, [0, 1, 2]);
  assert.equal(f.output.length, 2);
  assert.deepEqual(f.output[1].turns, [items[2]]);
  const saved = JSON.parse(await readFile(join(f.dir, "turns-cursor.json"), "utf8"));
  assert.equal(saved.cursor, 3);
  assert.match(await readFile(join(f.dir, "turns.log"), "utf8"), /visitor: Hello\./);
});

test("say advances an acknowledged cursor only across its own contiguous turn", async (t) => {
  const f = await fixture(t, { next: null, visit_id: "fixture-visit", links: { turns: origin + "/turns", say: origin + "/say" } });
  const cursorPath = join(f.dir, "turns-cursor.json");
  await writeFile(cursorPath, JSON.stringify({ visit_id: "fixture-visit", cursor: 1, room_turns: { gate: 1 } }));
  let posted = 2;
  const tour = await openTour({ grant: f.path, fetch: async (url, init) => {
    if (init.method === "POST") return json({ ok: true, n: posted });
    assert.equal(new URL(url).searchParams.get("after"), "2");
    return json({ messages: [
      { n: 3, from: "host", room: "reception", text: "Hello from the host." },
      { n: 4, from: "visitor", speaker: "Visitor's display name", text: "Second visitor greeting." },
    ] });
  } });
  await tour.say("First visitor greeting.");
  assert.equal(JSON.parse(await readFile(cursorPath, "utf8")).cursor, 2);
  posted = 4;
  await tour.say("Second visitor greeting.");
  assert.equal(JSON.parse(await readFile(cursorPath, "utf8")).cursor, 2, "an unread host turn must not be skipped");
  assert.deepEqual((await tour.turns()).turns.map(({ n }) => n), [3]);
  assert.equal(JSON.parse(await readFile(cursorPath, "utf8")).cursor, 4);
  const log = await readFile(join(f.dir, "turns.log"), "utf8");
  assert.equal(log.match(/visitor: /g)?.length, 2);
  const times = log.trimEnd().split("\n").map((line) => {
    assert.match(line, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z /);
    return Date.parse(line.split(" ", 1)[0]);
  });
  assert.ok(times.every((time, index) => !index || time >= times[index - 1]));

});

test("a verified combined postcard is the only image in message two and is ready before publishing the plan", async (t) => {
  const f = await fixture(t, { next: null, ended_at: new Date().toISOString(), links: { visit: origin + "/visit" } });
  const combined = "postcard-with-receipt.jpg";
  const keepsake = "deck.pdf";
  const files = {
    [combined]: ["image/jpeg", Buffer.from("ffd8ff01", "hex")],
    [keepsake]: ["application/pdf", Buffer.from("%PDF-1.7")],
  };
  const rows = [keepsake, combined].map((name) => ({
    name, label: name === combined ? "Stitched postcard and receipt" : "Deck",
    url: origin + "/files/" + name, media_type: files[name][0], bytes: files[name][1].length,
    sha256: "sha-256:" + createHash("sha256").update(files[name][1]).digest("base64url"), hand_to: "owner", required: true,
  }));
  const fetch = async (url) => {
    if (new URL(url).pathname === "/visit") return json({ hosting_finished: true, deliverables: rows });
    const [, , name] = new URL(url).pathname.split("/");
    return new Response(files[name][1], { headers: { "content-type": files[name][0] } });
  };
  const calls = [];
  assert.equal(await runVisitCli(["homecoming", "--json", "--dir", f.dir], {
    fetch, err: assert.fail,
    out: (line) => calls.push(JSON.parse(line)),
  }), 0);
  const plan = calls.find(({ send_order }) => send_order);
  assert.deepEqual(plan.send_order.map(({ message }) => message), [1, 2, 3, 4]);
  assert.equal(plan.send_order[1].attachments.length, 1);
  const [path] = plan.send_order[1].attachments;
  assert.ok(path.endsWith(combined));
  assert.deepEqual(await readFile(path), files[combined][1]);
  assert.ok(plan.homecoming_script[2].includes(path));
  assert.ok(plan.send_order[3].attachments[0].endsWith(keepsake));
});
