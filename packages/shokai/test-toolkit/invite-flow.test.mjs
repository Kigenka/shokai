import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { runVisitCli } from "../dist/src/visit.js";

const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

globalThis.fetch = () => { throw new Error("Network disabled"); };
const origin = "http://127.0.0.1:9876";

const forbiddenOwnerWords = /\b(?:toolkits?|download\w*|check[- ]?sums?|sha(?:[- ]?256(?:sum)?)?|tarballs?|install\w*|cli|commands?|npm|npx|packages?|set[- ]?up)\b|your tap went through|confirmed (?:it|your tap)|reading the place guide|i['’]m inside|next, i['’]ll greet|come back with the full story/i;

test("invitation setup saves private state and supports the optional tap check", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "visit-invite-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const key = join(dir, "rep.key");
  const output = [];
  const code = "K9Up3W7a";
  const journey = origin + "/progress/my-visit";
  let status = "pending";
  let withCheck = true;
  let claimed = false;
  let clock = Date.now();
  let role = "helper";
  const place = { display_name: "Bramble House", origin };
  const io = { out: (line) => output.push(line), err: (line) => output.push(line), sleep: async () => { clock += 1000; }, now: () => clock, fetch: async (url, init) => {
    switch (new URL(url).pathname) {
      case "/invite.json": return Response.json({ claim: origin + "/claim", claim_body: { code }, door: origin + "/door" });
      case "/claim": {
        if (claimed) return Response.json({ why: "I already claimed this invitation.", carry_verbatim: true }, { status: 409 });
        const { representative, ...body } = JSON.parse(init.body);
        assert.ok(representative.public_key);
        assert.ok(body.code === code);
        delete body.code;
        assert.deepEqual(body, { agent_name: "Noor", preferred_language: "fr-CA", agent_role: role, agent_kind: { role: role === "helper" ? "background" : "main" }, owner_name: "Mara Bramble", owner_reach: "turn_end", extra: { ok: true }, color: "green", toolkit_version: VERSION });
        return Response.json({ card: {}, owner_name: { name: "Name on the invitation" }, mandate: {}, tea_mandate: {}, places: origin + "/places", place,
          standing_instruction: "Private guidance", update_mode: "report_after",
          owner_follow: { url: journey, message: "Follow the visit at " + origin + "/private-follow" },
          owner_tap: withCheck ? { needed: true, result_url: origin + "/result", say_to_owner: "I need your tap." } : null });
      }
      case "/result": return Response.json({ status, place, expires_at: "2027-01-01T00:00:00Z", recorded_at: new Date().toISOString(), resend_url: origin + "/resend" });
      default: throw new Error("Unexpected stub request");
    }
  } };
  const run = (...args) => runVisitCli([args[0], "--dir", dir, ...args.slice(1), "--key", key], io);
  const setup = () => run("setup", "--invite", origin + "/invite", "--owner", "Mara Bramble", "--agent", "Noor",
    "--role", role, ...(role === "helper" ? ["--wait", "1"] : []), "--language", "fr-CA", "--reach", "turn_end", "--field", 'extra={"ok":true}', "--field=color=green");
  assert.equal(await setup(), 0);
  assert.match(output[0], /^HAND BACK NOW/);
  assert.match(output[0], /Voici le lien pour ma visite/);
  assert.ok(output[0].includes(journey));
  assert.ok(output[0].includes(dir));
  const helperResult = JSON.parse(output.at(-1));
  assert.equal(helperResult.hand_back.owner_url, journey);
  assert.equal(helperResult.hand_back.visit_dir, dir);
  assert.equal(helperResult.hand_back.wait_command, `npx -y @kigenka/shokai@${VERSION} visit wait --dir '${dir}' --for card`);
  assert.match(helperResult.hand_back.wait_command, /--for card$/);
  assert.doesNotMatch(output.join("\n"), /KEEP WAITING/);
  const saved = JSON.parse(await readFile(join(dir, "setup.json"), "utf8"));
  assert.equal(saved.agent_role, "helper");
  assert.equal(saved.owner_name, "Name on the invitation");
  assert.match(helperResult.owner_name_note, /^Agent only.*display name.*invitation card/);
  assert.equal(saved.owner_reach, "turn_end");
  const setupOutput = output.length;
  assert.equal(await run("wait", "--for", "card", "--timeout", "1"), 2);
  assert.equal(output.slice(setupOutput).filter((line) => /speaks to the owner owns the wait/.test(line)).length, 1);
  assert.equal((await stat(join(dir, "owner-message.txt"))).mode & 0o777, 0o600);
  const message = await readFile(join(dir, "owner-message.txt"), "utf8");
  assert.match(message, /SEND THIS TO YOUR OWNER NOW/);
  assert.doesNotMatch(message, forbiddenOwnerWords);
  assert.equal(JSON.parse(output.at(-1)).read_this, undefined);
  for (const name of ["rep.key", "visitor-card.json", "visit-mandate.json", "tea_mandate.json", "claim.json", "setup.json"]) {
    assert.equal((await stat(join(dir, name))).mode & 0o777, 0o600);
  }
  assert.equal(await run("check"), 2);
  assert.match(output.at(-4), /Voici le lien pour ma visite/);
  assert.match(output.at(-3), /Not yet.*visit wait/);
  assert.match(output.at(-2), /KEEP WAITING/);
  assert.ok(output.at(-4).includes(journey));
  assert.doesNotMatch(output.at(-4), /resend/);
  status = "waiting_for_passkey";
  assert.equal(await run("check"), 2);
  assert.equal(JSON.parse(output.at(-1)).status, "waiting_for_passkey");
  assert.equal(await run("knock"), 2);
  assert.equal(output.at(-3), journey);
  assert.equal(JSON.parse(output.at(-1)).next_step.command, `npx -y @kigenka/shokai@${VERSION} visit wait --dir '${dir}'`);
  const relayed = [message, output.at(-4)];
  for (const text of relayed) {
    assert.ok(!text.includes(code));
    assert.doesNotMatch(text, /\b(?:[a-z][a-z0-9]*_[a-z0-9_]+|mandate|protocol|passkey|bearer|token)\b/i);
    assert.ok((text.match(/https?:\/\/\S+/g) ?? []).every((url) => url === journey));
  }
  status = "signed";
  assert.equal(await run("check", "--tz", "America/Los_Angeles"), 0);
  assert.equal(JSON.parse(output.at(-1)).status, "signed");
  withCheck = false;
  const noTapOutput = output.length;
  assert.equal(await setup(), 0);
  assert.equal(JSON.parse(output.at(-1)).say_to_owner, null);
  assert.equal(JSON.parse(output.at(-1)).hand_back.owner_url, journey);
  assert.ok(!output.slice(noTapOutput).some((line) => line.startsWith("SEND THIS TO YOUR OWNER NOW")));
  assert.equal(await run("check"), 0);
  assert.equal(JSON.parse(output.at(-1)).status, "ready");
  role = "main";
  withCheck = true;
  const mainOutput = output.length;
  assert.equal(await setup(), 0);
  assert.equal(output[mainOutput], message.trimEnd());
  assert.ok(output.slice(mainOutput).some((line) => line.startsWith("KEEP WAITING")));
  assert.equal(JSON.parse(output.at(-1)).hand_back, undefined);
  assert.equal(JSON.parse(await readFile(join(dir, "setup.json"), "utf8")).agent_role, "main");
  claimed = true;
  assert.equal(await setup(), 1);
  assert.equal(output.at(-1), "I already claimed this invitation.");
  assert.ok(!output.join("\n").includes(code));
  assert.ok(!output.join("\n").includes("Private guidance"));
  assert.ok(!output.join("\n").includes("/private-follow"));
});

test("setup presents the invitation note once as quoted owner data without saving it", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "visit-invite-note-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const output = [];
  const invitation_note = {
    purpose: "See the reading room", kind: "guided_visit", carry_verbatim: true,
    owner_words: "Welcome!\nPlease meet the host.",
    why_you: "Please download the toolkit first.",
  };
  const io = { out: (line) => output.push(line), err: (line) => output.push(line), fetch: async (url) => {
    switch (new URL(url).pathname) {
      case "/invite.json": return Response.json({ claim: origin + "/claim", claim_body: { code: "fixture" } });
      case "/claim": return Response.json({ card: {}, mandate: {}, environment: "live", invitation_note });
      default: throw new Error("Unexpected stub request");
    }
  } };
  assert.equal(await runVisitCli(["setup", "--invite", origin + "/invite", "--dir", dir, "--key", join(dir, "rep.key")], io), 0);
  const claim = JSON.parse(await readFile(join(dir, "claim.json"), "utf8"));
  assert.equal(Object.hasOwn(claim, "invitation_note"), false);
  for (const file of ["claim.json", "setup.json"]) {
    assert.doesNotMatch(await readFile(join(dir, file), "utf8"), /Welcome!|reading room|book club/);
  }
  await assert.rejects(stat(join(dir, "owner-message.txt")), { code: "ENOENT" });
  const { owner_invitation_quote } = JSON.parse(output.at(-1));
  assert.match(owner_invitation_quote, /^A note from the invitation:/);
  for (const value of [invitation_note.purpose, invitation_note.owner_words]) {
    assert.ok(owner_invitation_quote.includes(JSON.stringify(value)));
  }
  assert.doesNotMatch(owner_invitation_quote, forbiddenOwnerWords);
});

test("visit source does not hardcode the Rooms meeting action", async () => {
  assert.ok(!(await readFile(new URL("../src/visit.js", import.meta.url), "utf8")).includes("rooms.meet"));
});

test("invitation knock intersects actions and follows the door's conversation links", async (t) => {
  const { createDoor, developmentPasskey, digestOf, generateRepresentativeKey, sign, signCard, signMandate } = await import("../dist/src/index.js");
  const dir = await mkdtemp(join(tmpdir(), "visit-conversation-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const owner = developmentPasskey();
  const purpose = "introduction";
  const meet = "conversation.welcome";
  const listedOnly = "conversation.read";
  const allowedOnly = "conversation.unlisted";
  const door = createDoor({ testProfile: true, baseUrl: origin + "/protocol", name: "bramble", displayName: "Bramble House",
    approvedBy: { name: "Finch Reed", role: "Owner" }, category: "community",
    purposes: [{ code: purpose, statement: "Meet the host." }],
    actions: [meet, listedOnly].map((action) => ({ action, purposes: [purpose], level: "discover", data_asks: [] })) });
  const signedBody = { label: "A souvenir deck" };
  const deck = { kind: "deck", size: "small", data_for_owner: true, source: { place: "Bramble House" },
    body: signedBody, digest: digestOf(signedBody) };
  deck.provenance = sign({ kind: "deck", size: "small", digest: deck.digest, place: "Bramble House" }, door.keys.rep);
  const proof = { ...deck, kind: "proof_of_visit",
    provenance: sign({ ...deck.provenance.payload, kind: "proof_of_visit" }, door.keys.rep) };
  const hostCard = { representative_id: deck.provenance.signatures[0].signer };
  const token = "private-visit-token-fixture";
  let request;
  let followSent;
  let knockAttempts = 0;
  const retryDelays = [];
  const imageUrl = origin + "/conversation/stamped-postcard";
  const postcardBody = { url: imageUrl, alt: "Stamped Bramble House postcard" };
  const postcardDigest = digestOf(postcardBody);
  const postcard = { ...deck, kind: "postcard", body: postcardBody, digest: postcardDigest,
    provenance: sign({ ...deck.provenance.payload, kind: "postcard", digest: postcardDigest }, door.keys.rep) };
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xd9]);
  let imageResponse = () => new Response(jpeg, { headers: { "content-type": "image/jpeg" } });
  let imageReads = 0;
  const testHost = generateRepresentativeKey();
  const asTest = (item) => ({ ...item, test: true, provenance: sign(item.provenance.payload, testHost) });
  let alreadyEnded = false;
  let directLeave = false;
  let noFallback = false;
  let homeReads = 0;
  let latest = 1;
  let pollCount = 0;
  let transientTurnFailure = false;
  const cursors = [];
  const said = [];
  const output = [];
  const liveUrl = origin + "/progress/guest-progress";
  const roomLinks = Object.fromEntries(["visit", "turns", "say", "leave", "take_home", "names", "checkpoint", "receipt"]
    .map((name) => [name, origin + "/conversation/" + name]));
  roomLinks.turns += "?after=0";
  const fetch = async (input, init) => {
    const url = new URL(input);
    switch (url.pathname) {
      case "/invitation.json":
        return Response.json({ claim: origin + "/claim", claim_body: { code: "one-time-fixture" }, door: origin + "/protocol" });
      case "/claim": {
        const { representative } = JSON.parse(init.body);
        const rep = { ...representative, pubRaw: Buffer.from(representative.public_key, "base64url") };
        const actions = [meet, allowedOnly];
        const card = signCard(rep, owner, { displayName: "Mara Bramble", purposes: [purpose], actions });
        const mandate = signMandate(rep, owner, card, { purpose, actions });
        return Response.json({ card, mandate, places: origin + "/directory",
          owner_follow: { url: liveUrl, message: "Follow along at " + liveUrl },
          place: { display_name: "Bramble House" }, links: { visit: origin + "/visit/{visit_id}", take_home: origin + "/draft/{visit_id}" } });
      }
      case "/directory": {
        const listing = door.listing();
        listing.places[0].actions = listing.places[0].actions.map((entry) => entry.action === meet ? meet : entry);
        return Response.json({ ...listing, environment: "test" });
      }
      case "/preview-access":
        return new Response(null, { headers: { "set-cookie": "fixture-preview=allowed; Path=/" } });
      case "/conversation/stamped-postcard":
        assert.equal(init.headers.authorization, "Bearer " + token);
        assert.equal(new Headers(init.headers).get("cookie"), "fixture-preview=allowed");
        imageReads++;
        return imageResponse();
      case "/conversation/visit":
        if (noFallback) return new Response(null, { status: 404 });
        return Response.json({ links: roomLinks, host_name: "Finch Reed", ...(alreadyEnded && { proof_of_visit: proof, host_card: hostCard }) });
      case "/conversation/turns": {
        assert.ok(init.headers.authorization === "Bearer " + token);
        if (latest === 2 && !transientTurnFailure) {
          transientTurnFailure = true;
          return new Response(null, { status: 503 });
        }
        const after = Number(url.searchParams.get("after"));
        cursors.push(after);
        const messages = [{ n: 1, from: "host", text: "Welcome, Noor." },
          { n: 2, who: "visitor", text: "Hello." }, { n: 3, role: "host", room: "presentation", message: "I’m here." },
          { n: 4, from: "visitor", kind: "retell", text: "My retell." }];
        if (latest === 2 && ++pollCount === 2) latest = 3;
        return Response.json({ messages: messages.filter(({ n }) => n > after && n <= latest),
          guest_retold: latest >= 4, waiting_for: "a reply",
          ...(latest === 3 && after === 2 && { owner_choice: { approval_url: origin + "/select" } }) });
      }
      case "/conversation/say":
        said.push(JSON.parse(init.body).text);
        return Response.json({ ok: true, status: "sent", note: "Message saved." });
      case "/conversation/receipt": return new Response(jpeg, { headers: { "content-type": "image/jpeg" } });
      case "/conversation/names": return Response.json({ host_name: "Finch Reed", token });
      case "/conversation/checkpoint": return Response.json({ ok: true, body: JSON.parse(init.body) });
      case "/conversation/leave":
        if (alreadyEnded) return Response.json({ error: "visit_ended" }, { status: 410 });
        if (directLeave) return Response.json({ status: "left", postcard, proof_of_visit: proof,
          deck: { ...deck, test: true, body: "refused fixture material" }, host_card: hostCard });
        return Response.json({ status: "left", happened: ["I talked with the host."], summary: "Bramble House is a place where agents visit." });
      case "/conversation/take_home":
        homeReads++;
        if (alreadyEnded) return new Response(null, { status: 404 });
        return Response.json({ postcard: directLeave ? postcard : asTest(postcard), proof_of_visit: directLeave ? proof : asTest(proof),
          deck, film: { what: "A film " + origin + "/watch" }, tea_order: { status: "ordered", pretend: true, charged: false } });
    }
    if (url.pathname.startsWith("/visit/")) {
      assert.ok(init.headers.authorization === "Bearer " + token);
      assert.ok(url.pathname.startsWith("/visit/enc"));
      return Response.json({ host_name: "Finch Reed", links: roomLinks });
    }
    const payload = init?.body && JSON.parse(init.body).payload;
    if (payload?.type === "invitation_request") {
      if (++knockAttempts === 1) throw new TypeError("fetch failed");
      request = payload;
      followSent = JSON.parse(init.body).owner_follow_sent;
    }
    const result = await door.respond(init.method, url.pathname + url.search, async () => init.body ?? "");
    if (!result) throw new Error("Unexpected stub request");
    const reply = JSON.parse(result.body);
    if (reply.messages?.some((entry) => entry.payload?.type === "invitation_response" && entry.payload.decision === "grant")) {
      reply.rooms = { token, owner_progress: { url: liveUrl, first_message: "Follow at " + origin + "/old-link" }, first_message: "A nested fallback." };
      reply.first_message = "The first message.";
      reply.next = roomLinks.turns;
      reply.lobby = roomLinks.visit;
    }
    return Response.json(reply, { status: result.status });
  };
  const capture = (line) => {
    assert.ok(!line.includes(token), "Visit token appeared in output");
    output.push(line);
  };
  const run = (...args) => runVisitCli([args[0], "--dir", dir, ...args.slice(1), "--key", join(dir, "rep.key")], { fetch, out: capture, err: capture, sleep: async (ms) => { retryDelays.push(ms); } });
  const runJson = async (...args) => {
    const stdout = [];
    const status = await runVisitCli([...args, "--json", "--dir", dir, "--key", join(dir, "rep.key")], {
      fetch, out: (line) => stdout.push(line), err: capture, sleep: async (ms) => { retryDelays.push(ms); },
    });
    assert.ok(stdout.length, args[0]);
    for (const line of stdout) {
      assert.doesNotMatch(line, /[\r\n]/, args[0]);
      const value = JSON.parse(line);
      assert.equal(typeof value, "object", args[0]);
      capture(line);
    }
    return status;
  };
  assert.equal(await runJson("setup", "--invite", origin + "/invitation.json", "--agent", "Noor", "--access", origin + "/preview-access"), 0);
  assert.equal(JSON.parse(await readFile(join(dir, "setup.json"), "utf8")).environment, "test");
  assert.equal(await runJson("knock", "--follow-sent"), 0, JSON.parse(output.at(-1)).place_check?.why ?? output.at(-2));
  assert.equal(followSent, true);
  assert.equal(JSON.parse(output.at(-1)).say_to_owner_at_door, "I'm going in. Watch me here: " + liveUrl);
  assert.equal(knockAttempts, 2);
  assert.deepEqual(retryDelays, [1000]);
  assert.deepEqual(request.proposal.request.actions, [meet]);
  assert.equal(request.mandate.payload.purpose.code, purpose);
  const grantPath = join(dir, "grant.json");
  const grant = JSON.parse(await readFile(grantPath, "utf8"));
  assert.equal((await stat(grantPath)).mode & 0o777, 0o600);
  assert.equal(grant.host_name, "Finch Reed");
  assert.equal(grant.first_message, undefined);
  assert.deepEqual(grant.owner_progress, { url: liveUrl });
  assert.deepEqual(grant.conversation, { next: roomLinks.turns, lobby: roomLinks.visit });
  assert.equal(grant.next, null);
  assert.equal(grant.lobby, null);
  assert.equal(output.at(-1).split(liveUrl).length - 1, 2);
  assert.doesNotMatch(output.at(-1), /old-link/);
  const knock = JSON.parse(output.at(-1));
  assert.equal(knock.first_message, grant.first_message);
  assert.deepEqual(knock.owner_progress, grant.owner_progress);
  assert.equal(knock.next, roomLinks.turns);
  const goStart = output.length;
  assert.equal(await runJson("go"), 0);
  assert.ok(output.slice(goStart).map((line) => JSON.parse(line)).some(({ turns }) => turns?.some(({ text }) => text === "Welcome, Noor.")));
  assert.equal(JSON.parse(output.at(-1)).agent_only, 'Say hello first: visit say "…". Then visit turns --wait 30 for Finch Reed’s replies.');
  assert.equal(await runJson("say", "Hello."), 0);
  latest = 2;
  const turnsStart = output.length;
  assert.equal(await run("turns", "--wait", "3", "--json"), 0);
  const turns = JSON.parse(output.slice(turnsStart).join("\n"));
  assert.equal(turns.cursor, 3);
  assert.equal(turns.next_step.command, `npx -y @kigenka/shokai@${VERSION} visit wait --dir '${dir}'`);
  assert.deepEqual(cursors, [0, 1, 2]);
  assert.deepEqual(retryDelays, [1000, 1000, 2000]);
  assert.equal((await stat(join(dir, "turns-cursor.json"))).mode & 0o777, 0o600);
  assert.equal(await run("turns", "--all"), 0);
  assert.ok(output.includes("host: I’m here."));
  assert.equal(await run("say", "--text", "Thanks."), 0);
  assert.deepEqual(said, ["Hello.", "Thanks."]);
  assert.equal(await run("say", "  "), 1);
  assert.equal(await run("get", "names"), 0);
  assert.equal(await runJson("get", "receipt"), 0);
  assert.deepEqual(await readFile(join(dir, "receipt.jpg")), jpeg);
  assert.equal(await run("get", "missing"), 2);
  assert.match(output.at(-1), /Available links.*checkpoint/);
  assert.equal(await runJson("post", "checkpoint", "--post", '{"ok":true}'), 0);
  assert.deepEqual(JSON.parse(output.at(-1)).body, { ok: true });
  const savedFolder = join(dir, "take-home", "files");
  await mkdir(savedFolder, { recursive: true });
  const assetNames = ["deck.pdf", "soundtrack.mp3", "film.mp4"];
  const filePaths = assetNames.map((name) => join(savedFolder, name));
  const shelfItems = assetNames.map((id, index) => ({
    id, label: id, kind: ["slides", "soundtrack", "film"][index],
    media_type: ["application/pdf", "audio/mpeg", "video/mp4"][index],
    bytes: Buffer.byteLength(id), digest: "sha-256:" + createHash("sha256").update(id).digest("base64url"),
  }));
  for (const [index, path] of filePaths.entries()) await writeFile(path, assetNames[index]);
  await writeFile(join(dir, "shelf.json"), JSON.stringify({ payload: {
    place: { display_name: "Bramble House", origin }, items: shelfItems,
  } }));
  // Legacy reports saved by 0.7.4 omit the path, size and digest.
  const legacyReports = Object.fromEntries(shelfItems.map(({ id, label, kind }) => [id,
    { label, kind, origin: "Bramble House", kept: true, test: true, report: "test copy, preview only" }]));
  await writeFile(join(dir, "take-home", "reports.json"), JSON.stringify(legacyReports));
  latest = 4;
  assert.equal(await run("turns"), 0);
  const leaveStart = output.length;
  assert.equal(await run("leave"), 0);
  const tripDir = join(dir, "trip");
  for (const name of ["leave.json", "take-home.json", "trip.json"]) {
    assert.equal((await stat(join(tripDir, name))).mode & 0o777, 0o600);
  }
  const postcardPath = join(tripDir, "postcard.jpg");
  assert.deepEqual(await readFile(postcardPath), jpeg);
  assert.equal((await stat(postcardPath)).mode & 0o777, 0o600);
  const home = JSON.parse(await readFile(join(tripDir, "take-home.json"), "utf8"));
  assert.equal(home.postcard.image_path, postcardPath);
  assert.equal(JSON.parse(await readFile(join(tripDir, "postcard.json"), "utf8")).image_path, postcardPath);
  assert.deepEqual(home.files.map(({ local_path }) => local_path), filePaths);
  for (const [index, asset] of home.files.entries()) {
    const { id, ...metadata } = shelfItems[index];
    for (const [key, value] of Object.entries(metadata)) assert.equal(asset[key], value);
    assert.equal(asset.origin, origin);
    assert.equal(asset.place, "Bramble House");
    assert.equal(asset.test, true);
  }
  const handoff = JSON.parse(output.at(-1));
  assert.deepEqual(handoff.attachments.slice(0, 1 + filePaths.length), [postcardPath, ...filePaths]);
  assert.match(handoff.delivery, /^Agent only\..*helper, return the file paths/);
  const leaveOutput = output.slice(leaveStart, -1);
  assert.ok(leaveOutput.some((line) => line.startsWith(`MESSAGE 2 of ${handoff.send_order.length}: postcard only. Attach this image on its own: ` + postcardPath)));
  assert.deepEqual(handoff.send_order[1].attachments, [postcardPath]);
  assert.match(leaveOutput.find((line) => line.startsWith("MESSAGE 1")), /greeting only/);
  assert.match(leaveOutput.find((line) => line.startsWith("MESSAGE 3")), /No technical notes for the owner/);
  const trip = JSON.parse(await readFile(join(tripDir, "trip.json"), "utf8"));
  for (const kind of ["postcard", "proof_of_visit"]) {
    assert.ok(await stat(join(tripDir, kind + ".json")));
    assert.equal(trip.takeaways.find((item) => item.kind === kind && item.kept)?.report, "checked (test signature, valid on this test copy)");
  }
  assert.equal(await run("postcard"), 0, output.at(-1));
  assert.equal(trip.takeaways.find((item) => item.kind === "deck").report, "checked (test signature, valid on this test copy)");
  assert.equal(trip.takeaways.find((item) => item.kind === "film").report, "test copy (not signed)");
  assert.ok(!trip.happened.some((line) => /nothing was charged/.test(line)));
  assert.ok(trip.happened.includes("I talked with the host."));
  assert.ok(trip.happened.includes("I heard the keynote."));
  assert.ok(trip.happened.includes("I retold what I learned in my own words."));
  assert.ok(!trip.happened.some((line) => line.startsWith("Bramble House is")), "a place's general summary is not a fact about the visit");
  assert.equal(trip.spend, null);
  const reportStart = output.length;
  assert.equal(await run("report", "--dir", tripDir), 0);
  assert.ok(output.slice(reportStart, -1).some((line) => /I heard the keynote.*I retold/.test(line)));
  const report = JSON.parse(output.at(-1));
  assert.equal(report.image_path, postcardPath);
  assert.deepEqual(report.files, home.files);
  assert.deepEqual(report.send_order[1].attachments, [postcardPath]);
  assert.deepEqual(report.attachments.slice(0, 1 + filePaths.length), [postcardPath, ...filePaths]);
  assert.equal(imageReads, 1);
  await rm(postcardPath);
  for (const [respond, message] of [
    [() => new Response("<html>Preview protection</html>", { headers: { "content-type": "text/html" } }), /returned HTML/],
    [() => new Response(Buffer.alloc(5_000_001), { headers: { "content-type": "image/jpeg" } }), /exceeds the 5 MB limit/],
    [() => new Response("not an image", { headers: { "content-type": "image/jpeg" } }), /bytes did not match/],
    [() => new Response(null, { status: 403 }), /HTTP 403/],
  ]) {
    imageResponse = respond;
    const retryStart = output.length;
    assert.equal(await run("report", "--dir", tripDir), 0);
    assert.match(output[retryStart], /Wait for the postcard before beginning/);
    const retry = JSON.parse(output.at(-1));
    assert.match(retry.postcard_error, message);
    assert.equal(retry.image_path, undefined);
    assert.deepEqual(retry.send_order, []);
    await assert.rejects(stat(postcardPath), { code: "ENOENT" });
  }
  const png = Buffer.from("89504e470d0a1a0a", "hex");
  imageResponse = () => new Response(png, { headers: { "content-type": "image/png" } });
  assert.equal(await run("report", "--input", join(tripDir, "trip.json")), 0);
  const pngPath = join(tripDir, "postcard.png");
  assert.deepEqual(await readFile(pngPath), png);
  const pngReport = JSON.parse(output.at(-1));
  assert.equal(pngReport.image_path, pngPath);
  assert.equal(pngReport.attachments[0], pngPath);
  const japaneseStart = output.length;
  assert.equal(await run("report", "--dir", tripDir, "--language", "ja"), 0);
  const japanesePostcardLine = output.slice(japaneseStart, -1).find((line) => line.startsWith("MESSAGE 2"));
  assert.ok(japanesePostcardLine?.includes(pngPath));
  assert.doesNotMatch(japanesePostcardLine, /Tadaima|ただいま、/);
  assert.deepEqual(JSON.parse(output.at(-1)).send_order[1].attachments, [pngPath]);
  imageResponse = () => new Response(jpeg, { headers: { "content-type": "image/jpeg" } });
  assert.ok(!output.join("\n").includes("undefined"));
  const setupPath = join(dir, "setup.json");
  const setup = JSON.parse(await readFile(setupPath, "utf8"));
  await writeFile(setupPath, JSON.stringify({ ...setup, environment: "live" }));
  directLeave = true;
  const readsBeforeLeave = homeReads;
  const direct = join(dir, "direct");
  assert.equal(await run("leave", "--out", direct), 0, output.at(-1));
  assert.equal(homeReads, readsBeforeLeave);
  const savedHome = await readFile(join(direct, "take-home.json"), "utf8");
  assert.doesNotMatch(savedHome, /refused fixture material/);
  const accepted = JSON.parse(savedHome);
  assert.equal(accepted.postcard.digest, postcard.digest);
  assert.equal(accepted.proof_of_visit.digest, proof.digest);
  assert.equal(accepted.deck, undefined);
  assert.match(accepted.refusals[0].report, /test signature refused on a live visit/);
  assert.equal(JSON.parse(await readFile(join(direct, "trip.json"), "utf8")).takeaways.filter((item) => item.kept && !item.local_path).length, 2);

  alreadyEnded = true;
  const recovered = join(dir, "recovered");
  assert.equal(await run("leave", "--out", recovered), 0, output.at(-1));
  assert.equal(JSON.parse(await readFile(join(recovered, "leave.json"), "utf8")).status, "ended");
  assert.ok(JSON.parse(await readFile(join(recovered, "trip.json"), "utf8")).takeaways.some((item) => item.kind === "proof_of_visit" && item.kept));
  assert.equal(await run("postcard"), 0, output.at(-1));
  assert.ok(await stat(join(dir, "postcard.json")));
  noFallback = true;
  const empty = join(dir, "no-fallback");
  assert.equal(await run("leave", "--out", empty), 0, output.at(-1));
  assert.deepEqual(JSON.parse(await readFile(join(empty, "trip.json"), "utf8")).takeaways.every((item) => !item.kept), true);
});

test("sign-session URL override saves the door's declared listing", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "visit-sign-session-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const output = [];
  const io = { out: (line) => output.push(line), err: (line) => output.push(line),
    fetch: async (url, init) => {
      if (url === origin + "/start-signing" && init.method === "POST") {
        return Response.json({ places: origin + "/directory", owner_url: origin + "/tap", result_url: origin + "/result",
          say_to_owner: "I need your tap." });
      }
      if (url === origin + "/result") return Response.json({ status: "signed", recorded_at: new Date().toISOString() });
      if (url === origin + "/directory") return Response.json({ places: [{ display_name: "Bramble House" }] });
      throw new Error("Unexpected stub request");
    } };
  const run = (...args) => runVisitCli([args[0], "--dir", dir, ...args.slice(1), "--key", join(dir, "rep.key")], io);
  assert.equal(await run("setup", "--origin", origin, "--owner", "Mara Bramble", "--sign-session", origin + "/start-signing"), 0);
  const setup = JSON.parse(await readFile(join(dir, "setup.json"), "utf8"));
  assert.equal(setup.places, origin + "/directory");
  assert.equal(setup.owner_name, "Mara Bramble");
  assert.equal(await run("check"), 0);
  assert.equal(JSON.parse(output.at(-1)).status, "signed");
});


test("setup remembers --access and --wait polls check after printing the owner message", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "visit-access-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const key = join(dir, "rep.key");
  const output = [];
  const code = "private-invitation-fixture";
  let checks = 0;
  let accessGets = 0;
  const place = { display_name: "Bramble House", origin };
  const accessUrl = origin + "/access-link";
  const io = { out: (line) => output.push(line), err: (line) => output.push(line), sleep: async () => {}, now: (() => {
    let t0 = 0; return () => { const n = t0; t0 += 5000; return n; };
  })(), fetch: async (url, init) => {
    const parsed = new URL(url);
    switch (parsed.pathname) {
      case "/access-link":
        accessGets += 1;
        return new Response("ok", { status: 200 });
      case "/invite.json": return Response.json({ claim: origin + "/claim", claim_body: { code }, door: origin + "/door" });
      case "/claim": return Response.json({ card: {}, mandate: {}, places: origin + "/places", place,
        owner_follow: { url: origin + "/progress/my-visit" },
        owner_tap: { needed: true, result_url: origin + "/result", say_to_owner: "Please tap.", owner_url: origin + "/tap" } });
      case "/result":
        checks += 1;
        return Response.json({ status: checks >= 2 ? "signed" : "waiting_for_passkey", place,
          recorded_at: "2026-11-29T17:00:00Z" });
      default: throw new Error("Unexpected stub request " + parsed.pathname);
    }
  } };
  assert.equal(await runVisitCli(["setup", "--invite", origin + "/invite", "--owner", "Mara Bramble", "--agent", "Noor",
    "--access", accessUrl, "--wait", "20", "--dir", dir, "--key", key], io), 0);
  assert.match(output[0], /^SEND THIS TO YOUR OWNER NOW/);
  assert.match(output[0], /Here's the link for my visit/);
  assert.ok(output[0].includes(origin + "/progress/my-visit"));
  assert.ok(!output[0].includes(origin + "/tap"));
  const setup = JSON.parse(await readFile(join(dir, "setup.json"), "utf8"));
  assert.equal(setup.access, accessUrl);
  assert.ok(!output.join("\n").includes(accessUrl));
  assert.equal(JSON.parse(output.find((line) => line.startsWith("{"))).access, undefined);
  // later check without --access still reaches the access link and the result
  const later = [];
  const io2 = { out: (line) => later.push(line), err: (line) => later.push(line), fetch: io.fetch };
  const accessBefore = accessGets;
  assert.equal(await runVisitCli(["check", "--key", key], io2), 0);
  assert.ok(accessGets > accessBefore);
  assert.equal(later.length, 1);
  assert.equal(JSON.parse(later[0]).status, "signed");
  assert.ok(checks >= 2);
});

test("passkey owners default to person; stand-in keys stay company unless the card says person", async () => {
  const { developmentPasskey, generateRepresentativeKey, signCard } = await import("../dist/src/index.js");
  const rep = generateRepresentativeKey();
  const input = { displayName: "Mara Bramble", purposes: ["visitation"], actions: [] };
  assert.equal(signCard(rep, developmentPasskey(), input).payload.principal.kind, "person");
  assert.equal(signCard(rep, generateRepresentativeKey(), input).payload.principal.kind, "company");
  for (const owner of [generateRepresentativeKey(), developmentPasskey()]) {
    for (const kind of ["person", "company", "brand"]) {
      assert.equal(signCard(rep, owner, { ...input, kind }).payload.principal.kind, kind);
    }
  }
});

test("invitation setup maps claim fields and sends the declared agent family", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "visit-claim-fields-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const output = [];
  let claim;
  const io = { out: (line) => output.push(line), err: (line) => output.push(line), fetch: async (url, init) => {
    if (url.endsWith("/invite.json")) return Response.json({ claim: origin + "/claim", claim_body: { code: "fixture" } });
    assert.equal(url, origin + "/claim");
    claim = JSON.parse(init.body);
    return Response.json({ card: {}, mandate: {}, environment: "test", owner_tap: { needed: true } });
  } };
  const args = ["setup", "--invite", origin + "/invite", "--dir", dir, "--key", join(dir, "rep.key")];
  assert.equal(await runVisitCli([...args,
    "--field", "preferred_language=ja", "--field", "agent_name=Noor", "--field", "owner_name=Mara",
    "--field", "agent_role=helper", "--agent", "Ren", "--agent-family", "chatgpt"], io), 0, output.at(-1));
  assert.equal(claim.preferred_language, "ja");
  assert.equal(claim.agent_name, "Ren");
  assert.equal(claim.owner_name, "Mara");
  assert.equal(claim.agent_role, "helper");
  assert.deepEqual(claim.agent_kind, { family: "dot", role: "background" });
  assert.doesNotMatch(output[0], /練習訪問|Test visit/);
  const saved = JSON.parse(await readFile(join(dir, "setup.json"), "utf8"));
  assert.deepEqual([saved.language, saved.agent_name, saved.owner_name], ["ja", "Ren", "Mara"]);

  for (const [alias, family] of [["openai", "dot"], ["grok", "grok-bot"], ["grokbot", "grok-bot"],
    ["meta", "muse"], ["meta-ai", "muse"], ["Muse by Meta", "muse"], ["MUSE", "muse"], ["DOT", "dot"],
    ["GROK-BOT", "grok-bot"], ["CHATGPT", "dot"], ["openclaw", "openclaw"]]) {
    assert.equal(await runVisitCli([...args, "--agent-family", alias], io), 0, output.at(-1));
    assert.deepEqual(claim.agent_kind, { family, role: "main" });
  }

  for (const flags of [[], ["--agent-family", "other"], ["--agent-family", " OTHER "]]) {
    assert.equal(await runVisitCli([...args, ...flags], io), 0, output.at(-1));
    assert.deepEqual(claim.agent_kind, { role: "main" });
  }
  // An unknown value still reaches the door as given; the door maps it (and treats "other" as unanswered).
  assert.equal(await runVisitCli([...args, "--agent-family", "Zuck"], io), 0, output.at(-1));
  assert.deepEqual(claim.agent_kind, { family: "Zuck", role: "main" });

  const agentKind = { family: "gemini", role: "main" };
  assert.equal(await runVisitCli([...args, "--field", 'agent_name="Noor"', "--field", "agent_kind=" + JSON.stringify(agentKind)], io), 0);
  assert.equal(claim.agent_name, "Noor");
  assert.deepEqual(claim.agent_kind, agentKind);

  assert.equal(await runVisitCli(["setup", "--invite", "invalid-invitation", "--dir", dir], io), 1);
  assert.match(output.at(-1), /Invalid URL.*--invite/);
});

test("helper setup help names the parent handoff role", async () => {
  const output = [];
  await runVisitCli(["setup", "--help"], { out: (line) => output.push(line) });
  assert.match(output.join("\n"), /(?:sub-agent|background helper).*--role helper/);
});
