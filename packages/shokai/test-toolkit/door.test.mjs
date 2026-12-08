import test from "node:test";
import { readFileSync as readPackageJson } from "node:fs";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDoor, developmentPasskey, signCard, signMandate } from "../dist/src/index.js";
import { ShokaiGate } from "../dist/src/mcp.js";
import { runVisitCli } from "../dist/src/visit.js";
const VERSION = JSON.parse(readPackageJson(new URL("../package.json", import.meta.url), "utf8")).version;

globalThis.fetch = () => { throw new Error("Network disabled"); };

test("a second door lists without knocking and verifies signed calls on fresh seats", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "visit-door-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const origin = "https://bramble.example";
  const purpose = "refreshments";
  const actions = ["see_menu", "hold_order", "choose_order"];
  const owner = developmentPasskey();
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
  let useTeaCounter = false;
  let toolkitRefused = false;
  const recovery = 'Run npx -y @kigenka/shokai@0.7.16 visit door counter --tool see_menu --dir "<your visit folder>"';
  const output = [];
  let teaOwnerLine = "Our host gave us a gift card for the Tea Counter. Tonight’s teas are here, if one catches your eye:";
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
        return Response.json({ card, mandate, counter_mandate, ...(useTeaCounter && { environment: "test" }), doors: useTeaCounter ? { tea_counter: counter } : { counter } });
      }
      case "/directory":
        listings++;
        return Response.json(door.listing(), { headers: { "set-cookie": "preview=fixture; Path=/" } });
      case "/order-result":
        if (++resultReads === 1) return new Response(null, { status: 503 });
        return Response.json({ status: "signed", place: { origin, display_name: "Harbor Lane Studio" },
          recorded_at: "2026-11-29T17:00:00Z", outcome: { kind: "receipt", line: "Harbor Lane Studio recorded your tea order." } });
      case "/choice-result":
        return Response.json({ status: "signed", test: true, place: { origin, display_name: "The Tea Counter" },
          recorded_at: "2026-11-29T17:00:00Z", selection: ["sampler"],
          outcome: { kind: "receipt", url: origin + "/lounge/tea-counter/visit/fixture/offer/receipt",
            line: "Purchased with the $50 (50 US dollars) pretend guest gift card: Tea sampler, $12 (12 US dollars). Remaining credit: $38 (38 US dollars). Receipt No. receipt-sampler. Nothing was charged." } });
      case "/mcp": {
        const body = JSON.parse(init.body);
        const headers = Object.fromEntries(new Headers(init.headers));
        const verdict = gate.check(body, headers);
        if (!verdict.allow) return Response.json({ jsonrpc: "2.0", id: body.id, error: verdict.error });
        assert.ok(headers.cookie === "preview=fixture");
        calls.push({ tool: verdict.tool, args: verdict.arguments, seat: verdict.seatId });
        const result = verdict.tool === "see_menu"
          ? { structuredContent: { menu: ["Jasmine"], token, seat_id: verdict.seatId, note: "Menu " + token } }
          : verdict.tool === "choose_order" ? { structuredContent: { approval_url: approval,
            result_url: origin + "/choice-result", expires_at: "2026-11-30T17:00:00Z",
            choice: { select: "one", options: [{ id: "sampler", label: "Tea sampler" }] },
            say_to_owner: teaOwnerLine } }
          : { content: [{ type: "text", text: JSON.stringify({ hold: { hold_id: "h1" }, offer: { approve_link: approval, result_url: origin + "/order-result" }, say_to_owner: "I held your tea." }) }] };
        return Response.json({ jsonrpc: "2.0", id: body.id, result });
      }
    }
    assert.ok(new Headers(init.headers).get("cookie") === "preview=fixture");
    if (toolkitRefused) return Response.json({ error: "toolkit_too_old", handoff: { do: [] }, say_to_agent: recovery }, { status: 426 });
    const reply = await door.respond(init.method, url.pathname + url.search, async () => init.body ?? "");
    assert.ok(reply);
    return new Response(reply.body, { status: reply.status });
  };
  const capture = (line) => {
    assert.ok(!line.includes(token), "A tool token appeared in CLI output");
    output.push(line);
  };
  const run = (...args) => runVisitCli([...args, "--dir", dir, "--key", join(dir, "rep.key"), "--ledger", join(dir, "ledger.json")], { fetch, out: capture, err: capture, sleep: async () => {} });
  const setup = () => run("setup", "--invite", origin + "/invite", "--agent", "Noor");
  const unsigned = await fetch(origin + "/mcp", { body: JSON.stringify(rpc("see_menu")) });
  assert.equal((await unsigned.json()).error.data.shokai.reason_code, "CREDENTIAL_REQUIRED");

  assert.equal(await setup(), 0);
  assert.equal(await run("door", "counter"), 0);
  assert.deepEqual(JSON.parse(output.at(-1)), [{ name: "counter", when: "During the visit", actions }]);
  assert.equal(listings, 0);
  const out = join(dir, "results");
  const stdout = [];
  assert.equal(await runVisitCli(["door", "counter", "--tool", "see_menu", "--out", out, "--json",
    "--dir", dir, "--key", join(dir, "rep.key"), "--ledger", join(dir, "ledger.json")],
  { fetch, out: (line) => stdout.push(JSON.parse(line)), err: assert.fail, sleep: async () => {} }), 0);
  const menu = stdout.at(-1);
  assert.deepEqual(menu.result.menu, ["Jasmine"]);
  for (const field of ["token", "seat_id"]) assert.ok(!Object.hasOwn(menu.result, field));
  assert.equal(menu.result.note, "Menu [redacted]");
  const saved = join(out, "counter-see_menu.json");
  assert.equal((await stat(saved)).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(await readFile(saved, "utf8")), menu);

  assert.equal(await run("door", "counter", "--tool", "hold_order", "--args", '{"item":"Jasmine"}', "--out", out), 0);
  assert.equal(JSON.parse(output.at(-1)).approval_url, approval);
  assert.equal(JSON.parse(output.at(-1)).say_to_owner, "See if something catches your eye: " + approval);
  assert.match(output.at(-3), /See if something catches your eye/);
  assert.match(output.at(-2), /KEEP WAITING/);
  assert.equal(JSON.parse(output.at(-1)).next_step.command, `npx -y @kigenka/shokai@${VERSION} visit wait --dir '${dir}'`);
  assert.equal(await run("check", "--offer", "h1"), 0);
  assert.equal(resultReads, 2);
  assert.equal(JSON.parse(output.at(-1)).outcome, "receipt");
  assert.deepEqual(calls.map(({ tool, args }) => [tool, args]), [["see_menu", {}], ["hold_order", { item: "Jasmine" }]]);
  assert.equal(new Set(calls.map(({ seat }) => seat)).size, 2);
  toolkitRefused = true;
  assert.equal(await run("door", "counter", "--tool", "see_menu"), 1);
  assert.equal(JSON.parse(output.at(-1)).say_to_agent, recovery);
  toolkitRefused = false;

  for (const field of ["places", "mcp"]) {
    crossOriginField = field;
    assert.equal(await setup(), 0);
    assert.equal(await run("door", "counter", "--tool", "see_menu"), 1);
    assert.match(output.at(-1), /same origin/);
  }
  assert.equal(listings, 3);

  crossOriginField = undefined;
  useTeaCounter = true;
  assert.equal(await setup(), 0);
  assert.equal(await run("door", "tea-counter", "--tool", "choose_order"), 1);
  assert.match(output.at(-1), /visit_id/);
  await writeFile(join(dir, "grant.json"), JSON.stringify({ visit_id: "lounge-seat", origin,
    place_name: "The Lounge", actual_host_name: "Mara" }));
  assert.equal(await run("door", "tea-counter", "--tool", "choose_order"), 0, output.at(-1));
  assert.deepEqual(calls.at(-1).args, { visit_id: "lounge-seat" });
  assert.equal(output.at(-3), teaOwnerLine + " " + approval);
  assert.equal(output.at(-3).split(approval).length - 1, 1);
  assert.doesNotMatch(output.at(-3), /Tea sampler|passkey|nothing is charged|real money|done or skip|one stop needs|\$\d/i);
  assert.equal(await run("check"), 0);
  assert.equal(JSON.parse(output.at(-1)).outcome, "receipt");
  assert.equal(await run("check", "--result", origin + "/choice-result"), 0);
  assert.equal(calls.filter(({ tool }) => tool === "choose_order").length, 1);
  assert.ok(!calls.some(({ tool }) => tool === "place_order"));
  assert.equal(await run("ledger", "show", "--visit-id", "lounge-seat"), 0);
  const ledger = JSON.parse(output.at(-1));
  assert.deepEqual(ledger.history.at(-1), { kind: "receipt", place: "The Tea Counter", item: "Tea sampler",
    amount_minor: 1200, currency: "USD", pretend: true, approved_by_tap: true, receipt_id: "receipt-sampler",
    at: "2026-11-29T17:00:00.000Z", visit_id: "lounge-seat", test: true });
  assert.equal(ledger.history.filter(({ receipt_id }) => receipt_id === "receipt-sampler").length, 1);
  assert.equal(ledger.today_minor, 0);
  assert.equal(ledger.month_minor, 0);
  assert.ok(!ledger.note);
  assert.equal(ledger.pretend.by_currency.USD.visit_minor, 1200);
  assert.match(output.at(-2), /Practice gift card spend.*USD.*visit 1200/);
  assert.equal(await run("report"), 0);
  const report = JSON.parse(output.at(-1));
  const receipt = report.takeaways.find(({ kind }) => kind === "receipt");
  assert.ok(report.attachments.some((path) => /receipt-.*\.json$/.test(path)));
  assert.equal(receipt.origin, null);
  assert.equal(receipt.room, "tea_counter");
  assert.equal(receipt.room_label, "The Tea Counter");
  const storyLine = output.findLast((line) => /^MESSAGE 3 of /.test(line));
  assert.doesNotMatch(storyLine, /Tea sampler/);
  assert.doesNotMatch(storyLine, /receipt|gift card|charged|\$\d/i);
  teaOwnerLine = "Pretend gift card. Nothing is charged. Just say done or skip.";
  assert.equal(await run("door", "tea-counter", "--tool", "choose_order", "--language", "ja"), 0);
  assert.match(output.at(-3), /気になるものがあれば、こちらからどうぞ/);
  assert.doesNotMatch(output.at(-3), /パスキー|Tea sampler|charged|pretend|done|skip|\$\d/i);
});
