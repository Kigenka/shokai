import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import test from "node:test";
import { openLedger } from "../dist/src/ledger.js";
import { runVisitCli } from "../dist/src/visit.js";

globalThis.fetch = async () => { throw new Error("Network disabled"); };
const origin = "https://studio.example";
const place = { origin, display_name: "Harbor Lane Studio" };
const now = () => Date.parse("2026-11-29T17:15:00Z");

async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), "visit-extension-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test("setup names a folder by place, owner-local time and visit ID and reuses it", async (t) => {
  const root = await temp(t);
  const cwd = process.cwd();
  process.chdir(root);
  try {
    const lines = [];
    let resultRequests = 0;
    const io = { now, out: (line) => lines.push(line), err: (line) => lines.push(line),
      fetch: async (url) => {
        if (url === origin + "/rooms/sign/session") return Response.json({ place, visit_id: "12345678-example",
          owner_url: origin + "/approve", result_url: origin + "/result", expires_at: "2026-11-29T18:00:00Z" });
        assert.equal(url, origin + "/result");
        resultRequests++;
        return Response.json({ status: "waiting_for_tap", place });
      } };
    assert.equal(await runVisitCli(["setup", "--origin", origin, "--owner", "Mara Bramble", "--agent", "Noor"], io), 0);
    const folder = join("visits", "harbor-lane-studio", "2026-11-29-0915-12345678");
    assert.ok(lines.includes("Visit folder: " + folder));
    assert.match(lines[0], /Here's the link for my visit.*This link works until 10:00 AM PT/s);
    assert.ok((await readdir(folder)).includes("setup.json"));
    assert.equal(await runVisitCli(["check"], io), 2);
    assert.equal(resultRequests, 1);
  } finally {
    process.chdir(cwd);
  }
});

test("unknown get makes no request, and retries of say reuse the same key", async (t) => {
  const dir = await temp(t);
  const lines = [];
  await writeFile(join(dir, "grant.json"), JSON.stringify({ origin, visit_id: "visit-41", links: { say: origin + "/say" } }));
  const keys = [];
  const io = { out: (line) => lines.push(line), err: (line) => lines.push(line), sleep: async () => {},
    fetch: async (_url, init) => {
      keys.push(init.headers["Idempotency-Key"]);
      return keys.length === 1 ? new Response(null, { status: 503 }) : Response.json({ ok: true });
    } };
  assert.equal(await runVisitCli(["get", "missing", "--dir", dir, "--access", origin + "/access"], io), 2);
  assert.match(lines.at(-1), /Available links.*say/);
  assert.deepEqual(keys, []);
  assert.equal(await runVisitCli(["say", "Hello from Noor", "--dir", dir], io), 0);
  assert.equal(await runVisitCli(["say", "Thanks", "--dir", dir], io), 0);
  assert.deepEqual(keys, ["say-visit-41-1", "say-visit-41-1", "say-visit-41-2"]);
});

test("report uses the host who spoke and puts unsigned materials outside what came home", async (t) => {
  const dir = await temp(t);
  const started_at = "2026-11-29T17:00:00Z";
  const links = Object.fromEntries(["turns", "leave", "say", "take_home"].map((key) => [key, origin + "/" + key]));
  await writeFile(join(dir, "grant.json"), JSON.stringify({ origin, place_name: place.display_name, visit_id: "visit-42",
    started_at, host_name: "Default Example", agent_name: "Noor", links }));
  const lines = [];
  let includeHost = false;
  const io = { now, out: (line) => lines.push(line), err: (line) => lines.push(line),
    fetch: async (url) => {
      switch (new URL(url).pathname) {
        case "/turns": return Response.json({ turns: [
          { n: 1, from: "lounge", speaker: "Door", text: "You’re seated." },
          ...(includeHost ? [{ n: 2, speaker: { name: "Iris Quill", role: "host" }, text: "Welcome." },
            { n: 3, role: "system", speaker: "Door", text: "A system message." }] : []),
        ] });
        case "/leave": return Response.json({ left: true, ended_at: "2000-01-01T00:00:00Z" });
        case "/take_home": return Response.json({ postcard: { label: "A postcard" },
          film: { url: "https://outside.example/movie" } });
        default: assert.fail("Unexpected fetch");
      }
    } };
  assert.equal(await runVisitCli(["go", "--dir", dir], io), 0);
  assert.match(lines.at(-1), /Default Example’s replies/);
  assert.equal(JSON.parse(await readFile(join(dir, "grant.json"), "utf8")).actual_host_name, undefined);
  includeHost = true;
  for (const args of [["turns"], ["leave"]]) assert.equal(await runVisitCli([...args, "--dir", dir], io), 0);
  const folder = join(dir, "trip");
  const trip = JSON.parse(await readFile(join(folder, "trip.json"), "utf8"));
  assert.equal(trip.host_name, "Iris Quill");
  assert.equal(trip.started_at, started_at);
  assert.equal(trip.ended_at, new Date(now()).toISOString());
  assert.ok(trip.takeaways.every((item) => item.kept === false));
  assert.equal(trip.takeaways[1].report, "a link to another site");
  const reportStart = lines.length;
  assert.equal(await runVisitCli(["report", "--dir", dir], io), 0);
  assert.ok(lines.slice(reportStart).includes("I couldn't bring the postcard home."));
  const report = JSON.parse(lines.at(-1));
  assert.equal(report.postcard_error, "the place supplied no verified postcard");
  assert.ok(report.takeaways.every(({ kept }) => !kept));
  assert.equal(await runVisitCli(["report", "--dir", folder], io), 0);
  assert.equal(JSON.parse(lines.at(-1)).host_name, "Iris Quill");
});

test("two concurrent ledger writers cannot spend the same remaining cap", async (t) => {
  const dir = await temp(t);
  const path = join(dir, "ledger.json");
  const ledger = openLedger(path);
  ledger.setCaps({ currency: "USD", per_visit_minor: 50, per_day_minor: 50, per_month_minor: 50 });
  const gate = new SharedArrayBuffer(4);
  const input = { place: origin, visit_id: "visit-1", currency: "USD", amount_minor: 50 };
  const start = () => new Promise((resolve, reject) => {
    const worker = new Worker(`
      const { parentPort, workerData } = require("node:worker_threads");
      import(workerData.module).then(({ openLedger }) => {
        const gate = new Int32Array(workerData.gate);
        Atomics.add(gate, 0, 1);
        Atomics.notify(gate, 0);
        Atomics.wait(gate, 0, 1, 5000);
        parentPort.postMessage(openLedger(workerData.path).recordSpend(workerData.input));
      });
    `, { eval: true, workerData: { module: new URL("../dist/src/ledger.js", import.meta.url).href, gate, path, input } });
    worker.once("error", reject);
    worker.once("message", resolve);
  });
  const results = await Promise.all([start(), start()]);
  assert.equal(results.filter(({ ok }) => ok).length, 1);
  assert.equal(results.find(({ ok }) => !ok).cap, "per_visit");
  assert.equal(ledger.summary().spend.length, 1);
});
