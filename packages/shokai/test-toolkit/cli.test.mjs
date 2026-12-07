import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { Worker } from "node:worker_threads";

globalThis.fetch = async () => { throw new Error("Network disabled"); };
const noNetwork = 'globalThis.fetch = async () => { throw new Error("Network disabled"); };';
const cliPath = fileURLToPath(new URL("../dist/src/cli.js", import.meta.url));
const cli = (...args) => runCli("visit", ...args);
async function runCli(group, ...args) {
  const result = spawnSync(process.execPath, [
    "--import", "data:text/javascript," + encodeURIComponent(noNetwork), cliPath, ...(group ? [group] : []), ...args,
  ], { encoding: "utf8" });
  if (result.error?.code !== "EPERM") {
    if (result.error) throw result.error;
    return result;
  }
  const url = new URL("../dist/src/cli.js", import.meta.url);
  const worker = new Worker(noNetwork + ' process.argv.splice(1, 1, ...require("node:worker_threads").workerData.argv);' +
    ' import(require("node:worker_threads").workerData.url);', {
    eval: true, stdout: true, stderr: true, workerData: { url: url.href, argv: [url.pathname, ...(group ? [group] : []), ...args] },
  });
  let stdout = "", stderr = "";
  worker.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
  worker.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
  const status = await new Promise((resolve, reject) => { worker.once("exit", resolve); worker.once("error", reject); });
  return { status, stdout, stderr };
}

test("dispatches visit help and ledger commands without contacting a door", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "shokai-cli-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const help = await cli("help");
  assert.equal(help.status, 0);
  const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const tarball = "kigenka-shokai-" + version.replaceAll(".", "\\.") + "\\.tgz";
  assert.match(help.stdout, new RegExp(String.raw`curl -sS -c shokai\.jar -L "<access link>" -o /dev/null\n +curl -sS -b shokai\.jar -L -o ${tarball} "<tarball url>"`));
  assert.match(help.stdout, new RegExp(String.raw`sha256sum ${tarball}[\s\S]*If the sha doesn't match, stop\. Don't install\.[\s\S]*npm init -y\n +npm install \./${tarball}`));
  for (const command of ["setup", "knock", "check", "door", "go", "turns", "say", "feedback", "spot", "pick", "leave", "postcard", "homecoming", "collect", "report", "verify", "ledger"]) {
    assert.match(help.stdout + help.stderr, new RegExp("npx -y @kigenka/shokai@\\d+\\.\\d+\\.\\d+ visit " + command));
  }
  // Every visit subcommand reaches the visit CLI (not the remote-door demo): door with no setup says so plainly.
  const door = await cli("door", "--dir", dir);
  assert.equal(door.status, 1);
  assert.match(door.stderr, /set up an invitation/);
  const collect = await cli("collect", "--dir", dir);
  assert.equal(collect.status, 0);
  assert.match(collect.stdout, /nothing to collect/i);
  const show = await cli("ledger", "show", "--json", "--ledger", join(dir, "ledger.json"));
  assert.equal(show.status, 0);
  const data = JSON.parse(show.stdout);
  assert.equal(data.schema, "shokai-owner-ledger/0");
  assert.deepEqual(data.standing, []);
  assert.equal(data.note, "The ledger is empty. I have no tapped receipts, standing yeses, or spending limits saved yet.");
  const path = join(dir, "ledger.json");
  const caps = await cli("ledger", "caps", "--ledger", path, "--currency", "USD",
    "--per-visit", "0.25", "--per-day", "0.50", "--per-month", "1");
  assert.equal(caps.status, 0);
  assert.equal(JSON.parse(caps.stdout).per_visit_minor, 25);
  const spend = ["--ledger", path, "--place", "https://rooms.example", "--visit-id", "test", "--currency", "USD", "--amount", "0.26"];
  assert.equal((await cli("ledger", "check", ...spend)).status, 2);
  assert.equal((await cli("ledger", "record", ...spend, "--tapped")).status, 0);
});

test("ledger has answers from a standing yes without re-asking", async () => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { runVisitCli } = await import("../dist/src/visit.js");
  const dir = await mkdtemp(join(tmpdir(), "shokai-has-"));
  try {
    const ledger = join(dir, "ledger.json");
    const quiet = { out: () => {}, err: () => {} };
    assert.equal(await runVisitCli(["ledger", "grant", "--ledger", ledger, "--place", "https://rooms.example", "--scope", "visit", "--via", "owner_words"], quiet), 0);
    assert.equal(await runVisitCli(["ledger", "has", "--ledger", ledger, "--place", "https://rooms.example", "--scope", "visit"], quiet), 0);
    assert.equal(await runVisitCli(["ledger", "has", "--ledger", ledger, "--place", "https://other.example", "--scope", "visit"], quiet), 2);
    assert.equal(await runVisitCli(["ledger", "has", "--ledger", ledger, "--place", "https://rooms.example", "--scope", "spend"], quiet), 2);
  } finally { await rm(dir, { recursive: true, force: true }); }
});


test("every visit subcommand --help prints usage and does not touch the network or write files", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "shokai-help-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const before = new Set(await (await import("node:fs/promises")).readdir(dir));
  for (const args of [
    ["--help"], ["help"], ["-h"],
    ["setup", "--help"], ["check", "--help"], ["wait", "--help"], ["knock", "--help"], ["collect", "--help"],
    ["ledger", "--help"], ["ledger", "caps", "--help"],
    ["door", "--help"], ["go", "--help"], ["feedback", "--help"], ["report", "--help"], ["verify", "--help"],
  ]) {
    const result = await cli(...args);
    assert.equal(result.status, 0, args.join(" "));
    assert.match(result.stdout, /SEND THIS TO YOUR OWNER NOW/);
    assert.match(result.stdout, /never talks to a door/);
    assert.doesNotMatch(result.stdout + result.stderr, /Network disabled|needs --origin|Invitation claim failed/);
  }
  const after = await (await import("node:fs/promises")).readdir(dir);
  assert.deepEqual(after.sort(), [...before].sort());
});

test("host and every host subcommand print help without touching the network or creating files", async (t) => {
  const { readdir } = await import("node:fs/promises");
  const dir = mkdtempSync(join(tmpdir(), "shokai-host-help-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const top = await runCli(null, "--help");
  assert.equal(top.status, 0);
  assert.match(top.stdout, /shokai host accept/);
  for (const command of ["accept", "inbox", "wait", "say", "turn", "offer", "postcard", "stamp", "report", "ledger", "help"]) {
    const result = await runCli("host", command, "--dir", dir, "--origin", "https://rooms.example",
      command === "accept" ? "-h" : "--help");
    assert.equal(result.status, 0);
    assert.match(result.stdout, /^Usage: shokai host accept/);
    assert.equal(result.stderr, "");
  }
  assert.deepEqual(await readdir(dir), []);
});

test("the preview runbook initializes a fresh npm project before installing", async () => {
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  assert.match(readme, /^npm init -y\nnpm install /m);
});
