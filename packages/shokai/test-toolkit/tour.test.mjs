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
  return { dir, path, output, run: (args, fetch) => runVisitCli([...args, "--dir", dir], { out: capture, err: capture, fetch }) };
}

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
  assert.ok(leaveEvents.at(-1).homecoming_script.some((line) => line.startsWith("2. Send the postcard")));
  const machine = [];
  assert.equal(await runVisitCli(["homecoming", "--json", "--dir", f.dir, "--out", out], {
    out: (line) => machine.push(JSON.parse(line)), err: assert.fail, fetch,
  }), 0);
  assert.ok(machine.some(({ heading_home }) => heading_home?.includes("before gathering files")));
  const ready = machine.find(({ event }) => event === "homecoming_ready");
  assert.match(ready.homecoming_script[2], /2\. Send the postcard image/);
  const { attachments } = machine.at(-1);
  assert.deepEqual(attachments.map((path) => path.split("/").at(-1)), Object.keys(files));
  for (const [name, path] of Object.keys(files).map((name, index) => [name, attachments[index]])) {
    assert.deepEqual(await readFile(path), files[name][1]);
  }
  const reportStart = f.output.length;
  assert.equal(await f.run(["report", "--input", join(out, "trip.json")], fetch), 0);
  const report = f.output.slice(reportStart, -1);
  assert.deepEqual(JSON.parse(f.output.at(-1)).attachments, attachments);
  assert.ok(report.findIndex((line) => line.startsWith("3. Once the postcard")) <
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
  assert.match(f.output.at(-2), /I earned stamps in Garden\./);
  await rm(join(f.dir, "trip.json"));
  assert.equal(await f.run(["report"]), 0);
  assert.match(f.output.at(-2), /welcomed me/);
});

test("report updates the wording in a saved trip story", async (t) => {
  const f = await fixture(t);
  await writeFile(join(f.dir, "trip.json"), JSON.stringify({
    place_name: "Juniper Court", host_name: "Lina",
    happened: ["I brought home a file from the shelf."], takeaways: [],
  }));
  assert.equal(await f.run(["report"]), 0);
  const story = f.output.at(-2);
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
  const story = f.output.at(-2);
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
