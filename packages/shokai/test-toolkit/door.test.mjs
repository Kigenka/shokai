import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDoor, generateRepresentativeKey, signCard, signMandate } from "../dist/src/index.js";
import { ShokaiGate } from "../dist/src/mcp.js";
import { runVisitCli } from "../dist/src/visit.js";

globalThis.fetch = () => { throw new Error("Network disabled"); };

test("a second door lists without knocking and verifies signed calls on fresh seats", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "visit-door-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const origin = "https://bramble.example";
  const purpose = "refreshments";
  const actions = ["see_menu", "hold_order"];
  const owner = generateRepresentativeKey();
  const door = createDoor({ testProfile: true, baseUrl: origin + "/counter", name: "counter",
    displayName: "Counter", approvedBy: { name: "Finch Reed", role: "Owner" }, category: "community",
    purposes: [{ code: purpose, statement: "Read the menu and hold an order." }],
    actions: actions.map((action) => ({ action, purposes: [purpose], level: "act_on_behalf", data_asks: [] })) });
  const gate = new ShokaiGate(door);
  const token = "private-menu-token-fixture";
  const approval = origin + "/owner/approval";
  const calls = [];
  let listings = 0;
  let resultReads = 0;
  let crossOriginField;
  const output = [];
  const rpc = (name, args = {}) => ({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  const fetch = async (input, init) => {
    const url = new URL(input);
    assert.equal(url.origin, origin);
    switch (url.pathname) {
      case "/invite.json":
        return Response.json({ claim: origin + "/claim", claim_body: { code: "invitation-fixture" } });
      case "/claim": {
        const { representative } = JSON.parse(init.body);
        const rep = { ...representative, pubRaw: Buffer.from(representative.public_key, "base64url") };
        const card = signCard(rep, owner, { displayName: "Mara Bramble", purposes: [purpose], actions });
        const mandate = signMandate(rep, owner, card, { purpose, actions: [] });
        const counter_mandate = signMandate(rep, owner, card, { purpose, actions, limits: { max_operations: 5 } });
        const counter = { places: origin + "/directory", mcp: origin + "/mcp", mandate: "counter_mandate", actions, when: "During the visit" };
        if (crossOriginField) counter[crossOriginField] = "https://elsewhere.example/door";
        return Response.json({ card, mandate, counter_mandate, doors: { counter } });
      }
      case "/directory":
        listings++;
        return Response.json(door.listing(), { headers: { "set-cookie": "preview=fixture; Path=/" } });
      case "/order-result":
        if (++resultReads === 1) return new Response(null, { status: 503 });
        return Response.json({ status: "signed", place: { origin, display_name: "Harbor Lane Studio" },
          recorded_at: "2026-11-29T17:00:00Z", outcome: { kind: "receipt", line: "Harbor Lane Studio recorded your tea order." } });
      case "/mcp": {
        const body = JSON.parse(init.body);
        const headers = Object.fromEntries(new Headers(init.headers));
        const verdict = gate.check(body, headers);
        if (!verdict.allow) return Response.json({ jsonrpc: "2.0", id: body.id, error: verdict.error });
        assert.ok(headers.cookie === "preview=fixture");
        calls.push({ tool: verdict.tool, args: verdict.arguments, seat: verdict.seatId });
        const result = verdict.tool === "see_menu"
          ? { structuredContent: { menu: ["Jasmine"], token, seat_id: verdict.seatId, note: "Menu " + token } }
          : { content: [{ type: "text", text: JSON.stringify({ hold: { hold_id: "h1" }, offer: { approve_link: approval, result_url: origin + "/order-result" }, say_to_owner: "I held your tea." }) }] };
        return Response.json({ jsonrpc: "2.0", id: body.id, result });
      }
    }
    assert.ok(new Headers(init.headers).get("cookie") === "preview=fixture");
    const reply = await door.respond(init.method, url.pathname + url.search, async () => init.body ?? "");
    assert.ok(reply);
    return new Response(reply.body, { status: reply.status });
  };
  const capture = (line) => {
    assert.ok(!line.includes(token), "A tool token appeared in CLI output");
    output.push(line);
  };
  const run = (...args) => runVisitCli([...args, "--dir", dir, "--key", join(dir, "rep.key")], { fetch, out: capture, err: capture, sleep: async () => {} });
  const setup = () => run("setup", "--invite", origin + "/invite", "--agent", "Noor");
  const unsigned = await fetch(origin + "/mcp", { body: JSON.stringify(rpc("see_menu")) });
  assert.equal((await unsigned.json()).error.data.shokai.reason_code, "CREDENTIAL_REQUIRED");

  assert.equal(await setup(), 0);
  assert.equal(await run("door", "counter"), 0);
  assert.deepEqual(JSON.parse(output.at(-1)), [{ name: "counter", when: "During the visit", actions }]);
  assert.equal(listings, 0);
  const out = join(dir, "results");
  assert.equal(await run("door", "counter", "--tool", "see_menu", "--out", out), 0, output.at(-1));
  const menu = JSON.parse(output.at(-1));
  assert.deepEqual(menu.result.menu, ["Jasmine"]);
  for (const field of ["token", "seat_id"]) assert.ok(!Object.hasOwn(menu.result, field));
  assert.equal(menu.result.note, "Menu [redacted]");
  const saved = join(out, "counter-see_menu.json");
  assert.equal((await stat(saved)).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(await readFile(saved, "utf8")), menu);

  assert.equal(await run("door", "counter", "--tool", "hold_order", "--args", '{"item":"Jasmine"}', "--out", out), 0);
  assert.equal(JSON.parse(output.at(-2)).approval_url, approval);
  assert.equal(JSON.parse(output.at(-2)).say_to_owner, "I held your tea.");
  assert.match(output.at(-1), /link to confirm the order at Counter/);
  assert.equal(await run("check", "--offer", "h1"), 0);
  assert.equal(resultReads, 2);
  assert.match(output.at(-2), /Harbor Lane Studio recorded your tea order/);
  assert.deepEqual(calls.map(({ tool, args }) => [tool, args]), [["see_menu", {}], ["hold_order", { item: "Jasmine" }]]);
  assert.equal(new Set(calls.map(({ seat }) => seat)).size, 2);

  for (const field of ["places", "mcp"]) {
    crossOriginField = field;
    assert.equal(await setup(), 0);
    assert.equal(await run("door", "counter", "--tool", "see_menu"), 1);
    assert.match(output.at(-1), /same origin/);
  }
  assert.equal(listings, 2);
});
