import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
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
  assert.match(f.output.at(-2), /I visited Juniper Court/);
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
      return json({ postcard: item, token });
    }
    assert.ok(!init.headers.authorization, "Public host-card requests omit the visit token");
    if (path === "/rooms/place/places") return json({ places: [{ entry: origin + "/door/entry" }] });
    if (path === "/door/entry/host-card.json") return json({ representative_id: representativePublic(host).id });
    return json({}, 404);
  };
  assert.equal(await f.run(["postcard"], fetch), 0);
  assert.deepEqual(seen, ["/result", "/rooms/place/places", "/door/entry/host-card.json"]);
  assert.equal(f.output.at(-1), "from Juniper Court, signed by its host");
  assert.deepEqual(JSON.parse(await readFile(join(f.dir, "postcard.json"), "utf8")), item);
});
