import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { developmentPasskey, generateRepresentativeKey, sign } from "../dist/src/index.js";
import { openLedger } from "../dist/src/ledger.js";
import { verifyShelf } from "../dist/src/shelf.js";
import { runVisitCli } from "../dist/src/visit.js";

globalThis.fetch = async () => { throw new Error("Network disabled"); };
const origin = "https://studio.example";
const place = { origin, display_name: "Harbor Lane Studio" };
const owner = developmentPasskey();
const hostCard = { payload: { principal: { principal_id: owner.id }, owner_binding: { rp_id: owner.rpId } } };
const digest = (data) => "sha-256:" + createHash("sha256").update(data).digest("base64url");
const body = { kind: "shokai.shelf", version: 1, place, issued_at: "2026-11-29T12:00:00Z", items: [
  { id: "guide", label: "Studio guide", kind: "pamphlet", media_type: "text/plain", bytes: 3, digest: digest("abc"), url: origin + "/guide" },
] };

test("shelf accepts the owner's signature and identifies test and failed signatures", () => {
  const signed = sign(body, owner);
  assert.equal(verifyShelf(signed, hostCard).official, true);
  const preview = verifyShelf({ ...sign(body, generateRepresentativeKey()), test: true }, hostCard);
  assert.deepEqual([preview.ok, preview.test, preview.official], [true, true, false]);
  assert.equal(verifyShelf(sign(body, generateRepresentativeKey()), hostCard).ok, false);
  assert.equal(verifyShelf({ ...signed, payload: { ...body, items: [] } }, hostCard).ok, false);
  assert.equal(verifyShelf(sign({ ...body, expires_at: body.issued_at }, owner), hostCard, { now: body.issued_at }).official, false);
});

async function fixture(t, { data = "abc", foreign = false, tampered = false, standing = true, choice = false, testShelf = false, environment, selection = ["guide"], fields = {}, download } = {}) {
  const dir = await mkdtemp(join(tmpdir(), "visit-shelf-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const ledgerPath = join(dir, "ledger.json");
  const ledger = openLedger(ledgerPath);
  if (standing) ledger.grant({ place: origin, scope: "pamphlet", max_size: 3, granted_via: "owner_words" });
  const token = "shelf-seat-fixture";
  const grant = { origin, token, place_name: place.display_name, host_card: hostCard, links: { shelf: "/shelf", take_home_tap: "/take" } };
  await writeFile(join(dir, "grant.json"), JSON.stringify(grant));
  await writeFile(join(dir, "setup.json"), JSON.stringify({ environment }));
  await writeFile(join(dir, "claim.json"), JSON.stringify({ card: { payload: { principal: { display_name: "Mara Bramble" } } } }));
  const item = { ...body.items[0], ...fields, url: (foreign ? "https://materials.example" : origin) + "/guide" };
  const other = { ...item, id: "extra", url: origin + "/extra" };
  const signed = sign({ ...body, items: [tampered ? body.items[0] : item, ...(choice ? [other] : [])] },
    testShelf ? generateRepresentativeKey() : owner);
  if (testShelf) signed.test = true;
  if (tampered) signed.payload.items = [item];
  const output = [];
  const calls = [];
  let tapStatus = "waiting_for_tap";
  const fetch = async (url, init) => {
    calls.push(url);
    if (url === origin + "/shelf") return Response.json(signed);
    if (url === origin + "/take") {
      assert.equal(init.method, "POST");
      assert.equal(new Headers(init.headers).get("Authorization"), "Bearer " + token);
      assert.deepEqual(JSON.parse(init.body), { shelf_digest: signed.payload_digest, ...(choice ? { choose: true } : { item_ids: ["guide"] }) });
      return Response.json({ owner_url: origin + "/approve-files", result_url: origin + "/result" });
    }
    if (url === origin + "/result") {
      assert.equal(init.method, "GET");
      assert.equal(new Headers(init.headers).get("Authorization"), "Bearer " + token);
      return Response.json({ status: tapStatus, place, test: testShelf, ...(tapStatus === "signed" && { signed_at: "2026-11-30T05:36:00Z", recorded_at: "2026-11-30T05:37:00Z" }), ...(choice && tapStatus === "signed" ? { selection } : {}) });
    }
    if (url === item.url) return download?.() ?? new Response(data);
    if (url === other.url) return new Response(data);
    assert.fail("Unexpected address");
  };
  const run = (...args) => runVisitCli([...args, "--dir", dir, "--ledger", ledgerPath], {
    fetch, now: () => new Date("2026-11-30T05:40:00Z"), out: (line) => output.push(line), err: (line) => output.push(line),
  });
  return { dir, ledger, output, calls, run, item, approve: () => { tapStatus = "signed"; } };
}

for (const [name, options, expected] of [
  ["size mismatch", { data: "shorter than expected" }, /size did not match/],
  ["digest mismatch", { data: "xyz" }, /did not match the signed copy/],
  ["preview HTML", { download: () => new Response("<html>protected</html>", { headers: { "content-type": "text/html" } }) }, /returned HTML/],
  ["preview denial", { download: () => new Response(null, { status: 401 }) }, /HTTP 401/],
  ["oversize file", { fields: { bytes: 100_000_001 }, standing: false }, /too large/],
]) {
  test("shelf collection rejects " + name, async (t) => {
    const f = await fixture(t, options);
    assert.equal(await f.run("shelf"), 0);
    assert.deepEqual(f.calls, [origin + "/shelf"]);
    assert.equal(await f.run("take", "--all"), 0);
    f.approve();
    assert.equal(await f.run("take", "--collect"), 1);
    assert.match(f.output.at(-1), expected);
    assert.equal(f.ledger.hasBroughtHome(f.item.digest), false);
    await assert.rejects(stat(join(f.dir, "take-home/files/guide.txt")), { code: "ENOENT" });
  });
}

test("a foreign URL added to a shelf after signing is never fetched", async (t) => {
  const f = await fixture(t, { foreign: true, tampered: true });
  assert.equal(await f.run("shelf"), 1);
  assert.equal(await f.run("take", "--all"), 1);
  assert.deepEqual(f.calls, [origin + "/shelf"]);
});

test("one tap covers selected files and a signed foreign URL can be collected only once", async (t) => {
  const f = await fixture(t, { foreign: true, standing: false });
  assert.equal(await f.run("shelf"), 0);
  assert.deepEqual(f.calls, [origin + "/shelf"]);
  assert.equal(await f.run("take", "guide"), 0);
  assert.ok(f.output.includes("SEND THIS TO YOUR OWNER NOW"));
  assert.equal(await f.run("take", "--collect"), 2);
  assert.ok(!f.calls.includes(f.item.url));
  f.approve();
  assert.equal(await f.run("take", "--collect"), 0);
  const file = join(f.dir, "take-home/files/guide.txt");
  assert.equal(await readFile(file, "utf8"), "abc");
  assert.ok(f.output.some((line) => line.includes(file) && line.includes("checked")));
  assert.equal((await stat(file)).mode & 0o777, 0o600);
  assert.equal(await f.run("take", "--all"), 1);
  assert.match(f.output.at(-1), /you already have this/i);
  assert.equal(f.calls.filter((url) => url === f.item.url).length, 1);
  assert.equal(await f.run("report"), 0);
  assert.match(f.output.at(-1), /Before the report, hand/);
  assert.equal(JSON.parse(f.output.at(-2)).files[0].local_path, file);
  assert.match(f.output.at(-3), /official material from Harbor Lane Studio, signed by its owner/);
  assert.match(f.output.at(-3), /from Harbor Lane Studio's take-home files/);
  assert.doesNotMatch(f.output.join("\n").replaceAll(f.dir, "<visit directory>"), /\bshelf\b/i);
});

test("host builds an unsigned shelf and test-signs it with a fresh key", async (t) => {
  const { runHostCli } = await import("../dist/src/host-toolkit.js");
  const dir = await mkdtemp(join(tmpdir(), "host-shelf-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const inputs = join(dir, "files");
  const { mkdir } = await import("node:fs/promises");
  await mkdir(inputs);
  await writeFile(join(inputs, "guide.txt"), "abc");
  const unsigned = join(dir, "shelf.json");
  const preview = join(dir, "preview.json");
  const messages = [];
  const io = { now: () => Date.parse(body.issued_at), out: (line) => messages.push(line), err: (line) => messages.push(line) };
  assert.equal(await runHostCli(["shelf", "build", "--files", inputs, "--base-url", origin + "/files",
    "--place", place.display_name, "--origin", origin, "--out", unsigned], io), 0);
  const built = JSON.parse(await readFile(unsigned, "utf8"));
  assert.equal(built.signatures, undefined);
  assert.deepEqual(built.payload.items[0], { id: "guide.txt", label: "guide.txt", kind: "pamphlet", media_type: "text/plain",
    bytes: 3, digest: digest("abc"), url: origin + "/files/guide.txt" });
  const testSign = async () => {
    assert.equal(await runHostCli(["shelf", "test-sign", "--in", unsigned, "--out", preview], io), 0);
    return JSON.parse(await readFile(preview, "utf8"));
  };
  const first = await testSign();
  const second = await testSign();
  assert.equal(verifyShelf(first, hostCard).test, true);
  assert.equal(first.payload_digest, built.payload_digest);
  assert.notEqual(first.signatures[0].signer, second.signatures[0].signer);
  assert.match(messages.at(-1), /test signature/);
});

for (const data of ["abc", "xyz"]) {
  test("test visit collects exactly the signed choice and checks its digest: " + data, async (t) => {
    const f = await fixture(t, { data, choice: true, testShelf: true, environment: "test" });
    assert.equal(await f.run("shelf"), 0);
    assert.equal(await f.run("take"), 0);
    assert.match(f.output.at(-1), /different page for take-home files\. Nothing is bought\..*Bring them all.*passkey.*approve-files/);
    f.approve();
    assert.equal(await f.run("take", "--collect"), data === "abc" ? 0 : 1);
    assert.ok(f.calls.includes(f.item.url));
    assert.ok(!f.calls.includes(origin + "/extra"));
    assert.match(f.output.at(-1), /test/i);
    assert.ok(f.output.includes("Test visit. Mara Bramble approved these on the take-home page at 9:36 PM PT."));
    if (data === "abc") {
      assert.match(f.output.at(-1), /^Test visit\. Saved for Mara Bramble: .*checked\)$/);
      assert.equal(await f.run("report"), 0);
      assert.match(f.output.at(-3), /test copy/);
      assert.doesNotMatch(f.output.at(-3), /official/);
    }
  });
}

test("collect prints each file in a bring-them-all selection", async (t) => {
  const f = await fixture(t, { choice: true, selection: ["guide", "extra"] });
  assert.equal(await f.run("take"), 0);
  f.approve();
  assert.equal(await f.run("take", "--collect"), 0);
  for (const name of ["guide.txt", "extra.txt"]) {
    const path = join(f.dir, "take-home", "files", name);
    assert.equal(await readFile(path, "utf8"), "abc");
    assert.ok(f.output.some((line) => line.includes(path) && line.includes("checked")));
  }
});

test("a test shelf cannot come home on a live visit", async (t) => {
  const f = await fixture(t, { testShelf: true });
  assert.equal(await f.run("shelf"), 1);
  assert.equal(await f.run("take"), 1);
  assert.match(f.output.at(-1), /I couldn't bring.*test signature.*live visit/);
  assert.doesNotMatch(f.output.join("\n").replaceAll(f.dir, "<visit directory>"), /\bshelf\b/i);
  assert.deepEqual(f.calls, [origin + "/shelf"]);
});

test("collect opens a choice tap if needed and rejects an ID absent from the signed shelf", async (t) => {
  const f = await fixture(t, { choice: true, selection: ["unknown"] });
  assert.equal(await f.run("shelf"), 0);
  assert.equal(await f.run("take", "--collect"), 2);
  assert.match(f.output.at(-1), /Bring them all/);
  f.approve();
  assert.equal(await f.run("take", "--collect"), 1);
  assert.deepEqual(f.calls, [origin + "/shelf", origin + "/take", origin + "/result"]);
});

test("listing take-home files ends with the command that gets the owner link", async (t) => {
  const f = await fixture(t);
  assert.equal(await f.run("shelf"), 0);
  assert.deepEqual(f.calls, [origin + "/shelf"]);
  assert.match(f.output.at(-1), /visit take.*link.*owner/);
  assert.doesNotMatch(f.output.join("\n").replaceAll(f.dir, "<visit directory>"), /\bshelf\b/i);
});

test("take fetches and saves the shelf if it has not been read", async (t) => {
  const f = await fixture(t, { choice: true });
  assert.equal(await f.run("take"), 0);
  assert.deepEqual(f.calls, [origin + "/shelf", origin + "/take"]);
  assert.ok(await stat(join(f.dir, "shelf.json")));
});

test("take reports a plain error if the place has no shelf link", async (t) => {
  const f = await fixture(t);
  await writeFile(join(f.dir, "grant.json"), JSON.stringify({ origin }));
  assert.equal(await f.run("take"), 1);
  assert.match(f.output.at(-1), /take-home files/);
  assert.doesNotMatch(f.output.at(-1), /\bshelf\b/i);
});

test("collect uses the soundtrack extension and verify labels test visit records", async (t) => {
  const f = await fixture(t, { choice: true, testShelf: true, environment: "test",
    selection: ["soundtrack"], fields: { id: "soundtrack", kind: "soundtrack", media_type: "audio/mpeg" } });
  assert.equal(await f.run("take"), 0);
  f.approve();
  assert.equal(await f.run("take", "--collect"), 0);
  const folder = join(f.dir, "take-home");
  assert.equal(await readFile(join(folder, "files", "soundtrack.mp3"), "utf8"), "abc");
  const card = join(f.dir, "host-card.json");
  await writeFile(card, JSON.stringify(hostCard));
  const receipt = join(folder, "receipt-" + "a".repeat(64) + ".json");
  await writeFile(receipt, JSON.stringify({ test: true, item: "Tea", receipt_id: "fixture", kept: true, report: "Tea receipt" }));
  const verify = (file) => f.run("verify", "--host-card", card, "--item", file);
  const selection = join(folder, "selection.json");
  const reports = join(folder, "reports.json");
  for (const file of [receipt, selection, reports]) {
    assert.equal(await verify(file), 0);
    assert.equal(f.output.at(-2), "test copy (preview only)");
  }
  const saved = JSON.parse(await readFile(selection, "utf8"));
  delete saved.test;
  await writeFile(selection, JSON.stringify(saved));
  assert.equal(await verify(selection), 0);
  await writeFile(selection, JSON.stringify({ ...saved, test: true }));
  await writeFile(join(f.dir, "setup.json"), JSON.stringify({ environment: "live" }));
  for (const file of [receipt, selection, reports]) {
    assert.equal(await verify(file), 1);
    assert.match(f.output.at(-1), /test signature refused on a live visit/);
  }
});
