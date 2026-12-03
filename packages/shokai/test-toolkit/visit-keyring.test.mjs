// SPDX-License-Identifier: Apache-2.0
// By YSY
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createDoor, developmentPasskey, exportRepresentativeKey, generateRepresentativeKey, signCard, signMandate } from "../dist/src/index.js";
import { knockFromResult, loadOrCreateKey, runVisitCli, saveRepresentativeKey, visitSetup } from "../dist/src/visit.js";
import { keyringTool, readKeyring, writeKeyring } from "../dist/src/visit-keyring.js";

const shim = `#!${process.execPath}
import fs from "node:fs";
import path from "node:path";
const args = process.argv.slice(2);
if (args.some(value => value.includes("shokai-ed25519-pkcs8:"))) process.exit(99);
if (process.env.SHOKAI_TEST_KEYRING_FAIL) {
  fs.writeSync(2, "Fixture keyring unavailable");
  process.exit(2);
}
const linux = path.basename(process.argv[1]) === "secret-tool";
const lookup = args[0] === (linux ? "lookup" : "find-generic-password");
let account;
let secret;
if (lookup) {
  account = args.at(linux ? -1 : -2);
} else {
  const input = fs.readFileSync(0, "utf8").trim();
  if (linux && args[0] === "store") {
    account = args.at(-1);
    secret = input;
  } else if (!linux && args.join(" ") === "-q -i") {
    const command = /^add-generic-password -U -s shokai-visit -a ([\\w.-]+) -w (\\S+)$/.exec(input);
    if (!command) process.exit(2);
    [, account, secret] = command;
  } else process.exit(2);
}
const file = path.join(process.env.SHOKAI_TEST_KEYRING_DIR, account);
if (lookup) {
  if (!fs.existsSync(file)) process.exit(linux ? 1 : 44);
  if (process.env.SHOKAI_TEST_KEYRING_FAIL_READBACK) process.exit(2);
  fs.writeSync(1, fs.readFileSync(file, "utf8") + "\\n");
} else {
  if (!/^shokai-ed25519-pkcs8:[A-Za-z0-9_-]+$/.test(secret)) process.exit(2);
  fs.writeFileSync(file, secret, { mode: 0o600 });
}
`;

async function fakeKeyring(t) {
  const dir = await mkdtemp(join(tmpdir(), "visit-keyring-"));
  const tools = join(dir, "bin");
  const entries = join(dir, "entries");
  await mkdir(tools);
  await mkdir(entries);
  for (const tool of ["secret-tool", "security"]) await writeFile(join(tools, tool), shim, { mode: 0o700 });
  const oldPath = process.env.PATH;
  const oldCwd = process.cwd();
  process.env.PATH = tools;
  process.env.SHOKAI_TEST_KEYRING_DIR = entries;
  process.chdir(dir);
  t.after(async () => {
    process.chdir(oldCwd);
    if (oldPath === undefined) delete process.env.PATH;
    else process.env.PATH = oldPath;
    delete process.env.SHOKAI_TEST_KEYRING_DIR;
    delete process.env.SHOKAI_TEST_KEYRING_FAIL;
    delete process.env.SHOKAI_TEST_KEYRING_FAIL_READBACK;
    await rm(dir, { recursive: true, force: true });
  });
  return dir;
}

function fakeVisit() {
  const origin = "https://studio.example";
  const purpose = "visitation";
  const actions = ["menu.view"];
  const owner = developmentPasskey();
  const door = createDoor({ testProfile: true, name: "studio", displayName: "Studio", category: "store", baseUrl: origin + "/door",
    approvedBy: { name: "Owner", role: "Owner" },
    purposes: [{ code: purpose, statement: "Read the menu." }],
    actions: actions.map(action => ({ action, purposes: [purpose], level: "discover", data_asks: [] })) });
  let signed;
  const place = { display_name: "Studio", origin };
  const fetch = async (input, init) => {
    const url = new URL(input);
    assert.equal(url.origin, origin);
    if (url.pathname === "/rooms/sign/session") {
      const { representative } = JSON.parse(init.body);
      const rep = { ...representative, pubRaw: Buffer.from(representative.public_key, "base64url") };
      const card = signCard(rep, owner, { displayName: "Owner", purposes: [purpose], actions });
      const mandate = signMandate(rep, owner, card, { purpose, actions });
      signed = { card, mandate };
      return Response.json({ place, owner_url: origin + "/owner", result_url: "/result" });
    }
    if (url.pathname === "/result") return Response.json({ status: "signed", ...signed });
    if (url.pathname === "/rooms/place/places") return Response.json(door.listing());
    const reply = await door.respond(init.method, url.pathname + url.search, async () => init.body ?? "");
    assert.ok(reply);
    return new Response(reply.body, { status: reply.status, headers: reply.headers });
  };
  return { origin, owner: "Owner", fetch };
}

test("keyring backends round-trip a key through stdin with fake commands", async (t) => {
  await fakeKeyring(t);
  const secret = exportRepresentativeKey(generateRepresentativeKey());
  for (const tool of ["secret-tool", "security"]) {
    assert.equal(await readKeyring(tool, tool), null);
    await writeKeyring(tool, secret, tool);
    assert.equal(await readKeyring(tool, tool) === secret, true);
  }
});

test("toolkit uses a keyring across setup and knock and suggests it for new file keys", { skip: !keyringTool() }, async (t) => {
  const dir = await fakeKeyring(t);
  const opts = fakeVisit();
  const out = [];
  const errors = [];
  const reference = "keyring:studio";
  const status = await runVisitCli(["setup", "--origin", opts.origin, "--owner", opts.owner, "--key", reference],
    { fetch: opts.fetch, out: (line) => out.push(line), err: (line) => errors.push(line) });
  assert.equal(status, 0, errors.join("\n"));
  const setup = JSON.parse(out.at(-1));
  const folder = out.find(line => line.startsWith("Visit folder: ")).slice("Visit folder: ".length);
  const saved = JSON.parse(await readFile(join(folder, "setup.json"), "utf8"));
  assert.equal(saved.key_path, reference);
  assert.equal(setup.key_path, reference);
  assert.equal(setup.key_storage, "keyring");
  assert.equal((await readdir(folder)).some(name => name.endsWith(".key")), false);
  const a = await loadOrCreateKey(reference);
  const b = await loadOrCreateKey(reference);
  assert.equal(a.created, false);
  assert.equal(a.key.id, b.key.id);
  const simultaneous = await Promise.all([loadOrCreateKey("keyring:new-agent"), loadOrCreateKey("keyring:new-agent")]);
  assert.deepEqual(simultaneous.map(result => result.created).sort(), [false, true]);
  assert.equal(simultaneous[0].key.id, simultaneous[1].key.id);
  assert.equal((await knockFromResult({ ...opts, dir: folder })).seated, true);
  assert.doesNotMatch(out.join("\n"), /shokai-ed25519-pkcs8:/);
  const fileSetup = await visitSetup({ ...opts, dir: join(dir, "files") });
  assert.equal(fileSetup.key_storage, "file");
  assert.match(fileSetup.key_storage_note, /--key keyring:NAME/);
  assert.equal((await stat(fileSetup.key_path)).mode & 0o777, 0o600);
  process.env.SHOKAI_TEST_KEYRING_FAIL = "1";
  await assert.rejects(knockFromResult({ ...opts, dir: folder }), /representative key is unavailable/);
  assert.equal((await readdir(folder)).some(name => name.endsWith(".key")), false);
});

test("toolkit preserves the saved 0600 fallback through knock and keyring recovery", { skip: !keyringTool() }, async (t) => {
  const root = await fakeKeyring(t);
  const opts = { ...fakeVisit(), dir: join(root, "visit"), key: "keyring:studio" };
  const ownerMessages = [];
  process.env.SHOKAI_TEST_KEYRING_FAIL = "1";
  const setup = await visitSetup({ ...opts, onOwnerMessage: (msg) => ownerMessages.push(msg) });
  assert.equal(setup.key_storage, "file");
  assert.match(setup.key_storage_note, /mode 0600/);
  assert.equal((await stat(setup.key_path)).mode & 0o777, 0o600);
  assert.doesNotMatch(JSON.stringify(ownerMessages), /keyring|key_storage/);
  delete process.env.SHOKAI_TEST_KEYRING_FAIL;
  await saveRepresentativeKey(generateRepresentativeKey(), opts.key);
  assert.equal((await knockFromResult(opts)).seated, true);
  process.env.SHOKAI_TEST_KEYRING_FAIL_READBACK = "1";
  const partial = await visitSetup({ ...opts, dir: join(root, "partial"), key: "keyring:partial" });
  assert.equal(partial.key_storage, "file");
  delete process.env.SHOKAI_TEST_KEYRING_FAIL_READBACK;
  const recovered = await readKeyring("partial");
  assert.equal((await readFile(partial.key_path, "utf8")).trim() === recovered, true);
  process.env.PATH = join(root, "missing");
  const missing = await visitSetup({ ...opts, dir: join(root, "missing-tool"), key: "keyring:separate-agent" });
  assert.equal(missing.key_storage, "file");
  assert.match(missing.key_storage_note, /mode 0600/);
  assert.equal((await stat(missing.key_path)).mode & 0o777, 0o600);
  assert.equal((await knockFromResult({ ...opts, dir: join(root, "missing-tool"), key: undefined })).seated, true);
});
