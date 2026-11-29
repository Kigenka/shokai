import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { basename, dirname, join, resolve } from "node:path";
import { verifyShelf } from "./shelf.js";
import { retryingFetch } from "./retry.js";
import { openAccess, requestJson, writeSecret } from "./visit.js";
import { listingPlaceName, placeFromDoor, tripReport, verifyTakeaway } from "./toolkit.js";

async function readJson(path, optional = false) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (optional && error.code === "ENOENT") return null;
    if (error instanceof SyntaxError) throw new Error(basename(path) + " contains invalid JSON.");
    throw error;
  }
}

function sameOrigin(link, origin) {
  const url = new URL(link);
  if (url.origin !== new URL(origin).origin || url.username || url.password || !["http:", "https:"].includes(url.protocol)) {
    throw new Error("I found a link to another site. Visit links must use the same origin as the grant.");
  }
  return url;
}

export async function loadHostCard({ origin, fetch = globalThis.fetch, access, place, places }) {
  const jar = await openAccess(access, fetch);
  place ??= await placeFromDoor({ origin, places, fetch, jar });
  const endpoint = place?.host_card_url ?? (place?.entry && place.entry.replace(/\/$/, "") + "/host-card.json");
  if (!endpoint) throw new Error("The listing provides no host-card URL or entry.");
  const url = sameOrigin(new URL(endpoint, origin).href, origin);
  const response = await requestJson(fetch, jar, url.href);
  if (response.status !== 200 || !response.data) throw new Error(`Could not load host card (HTTP ${response.status}).`);
  return response.data;
}

export function redactVisitText(text, token) {
  return token ? text.replaceAll(token, "[redacted]") : text;
}

export function redactReply(value, token) {
  if (typeof value === "string") return redactVisitText(value, token);
  if (Array.isArray(value)) return value.map((item) => redactReply(item, token));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => {
      const secret = /(?:^|_)(?:token|mandate)$/.test(key) || /^(?:invitation_code|private_key|public_key)$/.test(key);
      return [redactVisitText(key, token), secret ? "[redacted]" : redactReply(item, token)];
    }));
  }
  return value;
}

function reportTakeaway(item, hostCard, options) {
  const { kind, origin, report, kept } = verifyTakeaway(item, hostCard, options);
  return { kind: typeof kind === "string" ? kind : "takeaway", origin, report, kept };
}

function deriveTrip(leave, { saved = {}, grant = {}, hostCard, place, postcard, receipt, language, shelfOrigins } = {}) {
  const report = leave.visit_report;
  const areas = Array.isArray(report?.areas) ? report.areas : [];
  const stamps = report?.this_visit?.new_stamps ?? report?.new_stamps ??
    areas.filter((area) => area?.stamped_this_visit).map((area) => area.id ?? area.name).filter(Boolean);
  const happened = [];
  if (Array.isArray(stamps) && stamps.length) {
    const names = stamps.map((id) => areas.find((area) => area?.id === id)?.name ?? id);
    happened.push(`I earned stamps in ${names.join(", ")}.`);
  }
  if ((report?.atrium_wish ?? report?.atrium)?.status === "left" || report?.wish_left === true) {
    happened.push("I left a wish.");
  }
  const items = [postcard, receipt].filter(Boolean);
  return {
    ...saved,
    place_name: saved.place_name ?? leave.place_name ?? listingPlaceName(leave) ?? grant.place_name ?? listingPlaceName(place) ?? null,
    host_name: grant.actual_host_name ?? leave.host?.display_name ?? leave.host_name ?? saved.host_name ?? "the host",
    origin: saved.origin ?? grant.origin ?? leave.origin ?? null,
    visit_id: saved.visit_id ?? grant.visit_id ?? leave.visit_id ?? null,
    started_at: grant.started_at ?? saved.started_at ?? null,
    ended_at: grant.ended_at ?? saved.ended_at ?? null,
    happened: saved.happened ?? happened,
    takeaways: items.length ? items.map((item) => reportTakeaway(item, hostCard, { placeOrigin: grant.origin, shelfOrigins })) : saved.takeaways ?? [],
    spend: Object.hasOwn(saved, "spend") ? saved.spend : leave.spend ?? report?.spend ?? null,
    language: language ?? saved.language ?? grant.language ?? "en",
  };
}

function signedReceipt(reply) {
  return [reply?.receipt, reply?.takeaway, reply?.wish_receipt,
    ...Object.values(reply?.spots ?? {}), ...(Array.isArray(reply?.takeaways) ? reply.takeaways : []),
    reply].find((item) => item?.provenance && typeof item.kind === "string");
}

export async function openTour({ grant: grantPath, dir, key, access, fetch = globalThis.fetch, retry, sleep = delay, now = Date.now } = {}) {
  const path = resolve(grantPath ?? join(dir ?? (key ? dirname(resolve(key)) : "."), "grant.json"));
  const grant = await readJson(path);
  const { origin, token } = grant;
  if (typeof origin !== "string" || (!token && !Object.keys(grant.links ?? {}).length && grant.flow !== "invite")) {
    throw new Error("grant.json needs an origin and visit access information. Run visit knock first.");
  }

  const readFetch = retryingFetch(fetch, retry);
  let accessJar;
  const getJar = () => accessJar ??= openAccess(access, readFetch);
  const saveGrant = () => writeSecret(path, grant);
  const redact = (text) => redactVisitText(text, token);
  let receipt;
  let place;
  async function request(link, method, body, idempotencyKey) {
    const url = sameOrigin(link, origin);
    let status;
    let reply;
    try {
      ({ status, data: reply } = await requestJson(method === "GET" || idempotencyKey ? readFetch : fetch, await getJar(), url.href, { method, body, token, idempotencyKey }));
    } catch {
      throw new Error("I could not reach the door.");
    }
    if (status < 200 || status >= 300 || !reply || typeof reply !== "object" || reply.error || reply.ok === false) {
      const code = reply?.code ?? reply?.error_code ?? reply?.error?.code ?? reply?.error ?? reply?.reason_code;
      const message = reply?.message ?? reply?.error?.message ?? reply?.why ?? reply?.note;
      const details = [code, message].filter((part) => typeof part === "string").join(" — ");
      throw new Error(redact(`Door HTTP ${status}${details ? " " + details : ""}`));
    }
    const name = reply.host?.display_name ?? reply.host_name ?? reply.host?.name;
    grant.place_name = listingPlaceName(reply) ?? grant.place_name;
    if (typeof name === "string" && name.trim()) grant.actual_host_name = name;
    if (reply.links && typeof reply.links === "object" && !Array.isArray(reply.links)) {
      grant.links = { ...grant.links, ...reply.links };
    }
    if (name || reply.links) await saveGrant();
    return reply;
  }

  function endpoint(verb, name) {
    let link = grant.links?.[verb] ?? (verb === "intro" ? grant.next : verb === "lobby" ? grant.lobby : null);
    if (link == null) {
      const base = sameOrigin(grant.next, origin);
      base.pathname = base.pathname.replace(/\/[^/]*\/?$/, "") + "/" + verb;
      base.search = "";
      base.hash = "";
      link = base.href;
    }
    const template = verb === "spot" && link.includes("{name}");
    const url = sameOrigin(template ? link.replaceAll("{name}", encodeURIComponent(name)) : link, origin);
    if (verb === "spot" && !template) url.searchParams.set("name", name);
    return url.href;
  }

  async function lookupPlace() {
    place ??= await placeFromDoor({ origin, places: grant.places, fetch: readFetch, jar: await getJar() });
    return place;
  }

  async function spot(name, { post, out } = {}) {
    if (typeof name !== "string" || !name.trim()) throw new Error("visit spot needs a spot name.");
    const reply = await request(endpoint("spot", name), post === undefined ? "GET" : "POST", post);
    const item = signedReceipt(reply);
    if (item) {
      receipt = item;
      const card = grant.host_card ?? await loadHostCard({ origin, fetch: readFetch, access, place: await lookupPlace() }).catch(() => null);
      const shelfOrigins = await declaredShelfOrigins(dirname(path), card, origin);
      if (verifyTakeaway(item, card, { placeOrigin: origin, shelfOrigins }).kept) {
        grant.host_card = card;
        grant.receipt_path = await writeSecret(join(out ?? dirname(path), "receipt.json"), item);
        await saveGrant();
      }
    }
    return redactReply(reply, token);
  }

  async function getPostcard(link) {
    const reply = await request(link, "GET");
    return reply.postcard ?? reply.return_postcard?.postcard ?? reply;
  }

  async function leave({ out = dirname(path) } = {}) {
    const endedAt = new Date(now()).toISOString();
    const reply = await request(endpoint("leave"), "POST", {});
    grant.ended_at = endedAt;
    await saveGrant();
    const files = { leave: await writeSecret(join(out, "leave.json"), reply) };
    const offer = reply.return_postcard;
    if (offer?.result_url) {
      grant.postcard_result_url = offer.result_url;
      await saveGrant();
    }
    const postcard = offer?.postcard ?? (offer?.result_url && await getPostcard(offer.result_url));
    receipt = signedReceipt(reply) ?? receipt ?? (grant.receipt_path && await readJson(grant.receipt_path, true));
    const signed = postcard?.provenance || receipt?.provenance;
    if (!grant.place_name || signed) await lookupPlace().catch(() => null);
    const hostCard = grant.host_card ?? (signed && place ? await loadHostCard({ origin, fetch: readFetch, access, place }).catch(() => null) : null);
    if (hostCard) {
      grant.host_card = hostCard;
      await saveGrant();
    }
    const shelfOrigins = await declaredShelfOrigins(dirname(path), hostCard, origin);
    for (const [name, item] of Object.entries({ postcard, receipt })) {
      if (item && reportTakeaway(item, hostCard, { placeOrigin: origin, shelfOrigins }).kept) {
        files[name] = await writeSecret(join(out, name + ".json"), item);
      }
    }
    const trip = deriveTrip(reply, { grant, place, hostCard, postcard, receipt, shelfOrigins });
    trip.takeaways.push(...await shelfReports(dirname(path)));
    files.trip = await writeSecret(join(out, "trip.json"), redactReply(trip, token));
    return { reply: redactReply(reply, token), files };
  }

  function declared(name) {
    if (!Object.hasOwn(grant.links ?? {}, name) || typeof grant.links[name] !== "string") {
      throw Object.assign(new Error("I couldn’t find that visit link. Available links: " + (Object.keys(grant.links ?? {}).join(", ") || "(none)")), { exitCode: 2 });
    }
    return grant.links[name];
  }

  const conversation = Boolean(grant.links?.turns && grant.links?.say && !grant.links?.intro && !grant.links?.lobby && !grant.next && !grant.lobby);
  const speaker = (turn) => turn.speaker?.display_name ?? turn.speaker?.name ?? turn.speaker_name ?? turn.host_name ??
    turn.name ?? (typeof turn.speaker === "string" ? turn.speaker : null) ?? turn.who ?? turn.role ?? turn.from ?? "Unknown speaker";
  function isMine(turn) {
    const mine = [grant.agent_name, "me", "self", "visitor", "guest", "agent"].filter(Boolean);
    return [turn.who, turn.role, turn.speaker?.role, speaker(turn)].some((value) => mine.some((name) => name.toLowerCase() === String(value).toLowerCase()));
  }

  async function turns({ all = false, wait = 0, hostOnly = false } = {}) {
    if (!Number.isFinite(wait) || wait < 0) throw new Error("Use --wait with a nonnegative number of seconds.");
    const cursorPath = join(dirname(path), "turns-cursor.json");
    const saved = await readJson(cursorPath, true);
    const previous = saved && saved.visit_id === grant.visit_id && Number.isSafeInteger(saved.cursor) && saved.cursor >= 0
      ? saved.cursor : 0;
    let cursor = all ? 0 : previous;
    const collected = [];
    let hint;
    const until = now() + wait * 1000;
    for (;;) {
      const url = sameOrigin(declared("turns"), origin);
      url.searchParams.set("after", String(cursor));
      const reply = await request(url.href, "GET");
      const batch = (reply.turns ?? reply.messages ?? []).filter((turn) => !Number.isSafeInteger(turn.n) || turn.n > cursor);
      for (const turn of [...batch].sort((a, b) => (a.n ?? 0) - (b.n ?? 0))) {
        if (Number.isSafeInteger(turn.n)) cursor = Math.max(cursor, turn.n);
        const name = speaker(turn);
        if (!isMine(turn) && !["host", "unknown speaker"].includes(name.toLowerCase())) grant.actual_host_name = name;
      }
      if (batch.length) await saveGrant();
      if (Number.isSafeInteger(reply.cursor)) cursor = Math.max(cursor, reply.cursor);
      hint = reply.next ?? reply.waiting_for;
      collected.push(...(hostOnly ? batch.filter((turn) => !isMine(turn)) : batch));
      if (!wait || batch.some((turn) => !isMine(turn)) || now() >= until) break;
      await sleep(Math.min(2000, Math.max(0, until - now())));
    }
    await writeSecret(cursorPath, { visit_id: grant.visit_id, cursor: Math.max(previous, cursor) });
    return redactReply({ turns: collected, cursor, hint }, token);
  }

  async function say(text) {
    if (typeof text !== "string" || !text.trim()) throw new Error("visit say needs text.");
    const n = (grant.say_number ?? 0) + 1;
    const idempotencyKey = `say-${grant.visit_id ?? "visit"}-${n}`;
    const url = declared("say");
    grant.say_number = n;
    await saveGrant();
    const reply = await request(url, "POST", { text }, idempotencyKey);
    return redactReply({ ok: reply.ok, status: reply.status, note: reply.note }, token);
  }

  async function conversationLeave({ out = join(dirname(path), "trip") } = {}) {
    const endedAt = new Date(now()).toISOString();
    const left = await request(declared("leave"), "POST", {});
    grant.ended_at = endedAt;
    await saveGrant();
    const files = { leave: await writeSecret(join(out, "leave.json"), left) };
    const home = grant.links?.take_home ? await request(declared("take_home"), "GET") : null;
    if (home) files.take_home = await writeSecret(join(out, "take-home.json"), home);
    const pack = home?.take_home ?? home ?? {};
    const placeName = left.place_name ?? listingPlaceName(left) ?? pack.place_name ?? listingPlaceName(pack)
      ?? grant.place_name ?? (typeof pack.place === "string" ? pack.place : "the place");
    const hostName = grant.actual_host_name ?? pack.host?.display_name ?? pack.host_name ?? "the host";
    const items = ["postcard", "proof_of_visit", "deck", "soundtrack", "film"].filter((kind) => pack[kind]);
    let hostCard = grant.host_card ?? left.host_card ?? pack.host_card;
    if (!hostCard && items.some((kind) => pack[kind]?.provenance)) {
      hostCard = await (grant.links?.host_card ? request(declared("host_card"), "GET")
        : loadHostCard({ origin, fetch: readFetch, access, place: await lookupPlace().catch(() => null), places: grant.places })).catch(() => null);
    }
    const withoutUrls = (line) => line.replace(/https?:\/\/[^\s<>"']+/gi, "").trim();
    const shelfOrigins = await declaredShelfOrigins(dirname(path), hostCard, origin);
    const takeaways = items.map((kind) => {
      const checked = reportTakeaway(pack[kind], hostCard, { placeOrigin: origin, shelfOrigins });
      return { ...checked, kind, report: withoutUrls(checked.report) };
    });
    takeaways.push(...await shelfReports(dirname(path)));
    // Only first-person facts go in "What happened"; a place's general summary or brochure text does not.
    const happened = [...new Set([left.happened, left.summary, left.visit_report?.happened, left.visit_report?.summary,
      pack.happened, pack.summary, pack.visit_report?.happened, pack.visit_report?.summary].flat().filter((line) => typeof line === "string" && /^(I|I'm|I've|We)\b|^私/.test(line.trim()))
      .map(withoutUrls).filter(Boolean))];
    if (!happened.includes("I left.") && (left.left === true || left.status === "left" || ["guest_left", "visitor_left"].includes(left.end_reason ?? left.visit_complete_via))) happened.push("I left.");
    const order = pack.tea_order ?? pack.order;
    const pretend = pack.pretend_order === true || Boolean(pack.pretend_order && typeof pack.pretend_order === "object")
      || Boolean((order?.pretend === true || order?.mode === "pretend") && (order.status === "ordered" || order.ordered === true));
    if (pretend) happened.push("I used the pretend gift card; nothing was charged.");
    const charge = left.spend ?? pack.spend ?? left.charge ?? pack.charge;
    const spend = !pretend && charge?.charged !== false && charge?.pretend !== true &&
      Number.isSafeInteger(charge?.amount_minor) && charge.amount_minor > 0 && /^[A-Z]{3}$/.test(charge.currency)
      ? { amount_minor: charge.amount_minor, currency: charge.currency } : null;
    const trip = { place_name: placeName, host_name: hostName, origin, visit_id: grant.visit_id, started_at: grant.started_at ?? null, ended_at: grant.ended_at, happened, takeaways, spend };
    files.trip = await writeSecret(join(out, "trip.json"), redactReply(trip, token));
    return { files, reply: redactReply(left, token) };
  }

  return {
    redact,
    conversation,
    get placeName() { return grant.place_name ?? "the place"; },
    get hostName() { return grant.actual_host_name ?? "the host"; },
    turns,
    speaker,
    say,
    async refreshVisit() {
      if (!grant.links?.visit) return;
      const page = await request(declared("visit"), "GET");
      grant.host_name = page.host_name ?? page.host?.name ?? grant.host_name;
      if (page.host_card) grant.host_card = page.host_card;
      await saveGrant();
    },
    async link(name, method, body) {
      return redactReply(await request(declared(name), method, body), token);
    },
    spot,
    leave: conversation ? conversationLeave : leave,
    async pick(room) {
      if (typeof room !== "string" || !room.trim()) throw new Error("visit pick needs a room name.");
      return redactReply(await request(endpoint("pick"), "POST", { room }), token);
    },
    async postcard({ out = dirname(path) } = {}) {
      const link = grant.postcard_result_url ?? grant.links?.postcard;
      if (!link) throw new Error("The door has not provided a postcard link. Run visit leave first.");
      const item = await getPostcard(link);
      const card = grant.host_card ?? (item?.provenance ? await loadHostCard({ origin, fetch: readFetch, access, place: await lookupPlace() }) : null);
      const verification = reportTakeaway(item, card, { placeOrigin: origin, shelfOrigins: await declaredShelfOrigins(dirname(path), card, origin) });
      const file = verification.kept ? await writeSecret(join(out, "postcard.json"), item) : null;
      return { file, verification };
    },
    async go({ tableName, tableLine, language = "en", spots = "none", leave: leaveAfter = false, out } = {}) {
      let name = tableName ?? grant.agent_name ?? grant.card?.agent_name ?? grant.card?.payload?.agent_name ??
        grant.card?.payload?.representative_name;
      if (name == null) {
        const card = await readJson(join(dirname(path), "visitor-card.json"), true);
        name = card?.payload?.agent_name ?? card?.payload?.representative_name;
      }
      if (typeof name !== "string" || !name.trim()) throw new Error("I need a table card name. Use --table-name or a grant with an agent name.");
      grant.started_at ??= new Date(now()).toISOString();
      grant.language = language;
      const line = tableLine ?? (language === "ja" ? "遊びに来ました。" : "I’m here for a visit.");
      const intro = await request(endpoint("intro"), "POST", { table_card: { name, line }, language });
      const lobby = await request(endpoint("lobby"), "GET");
      grant.host_name = lobby.host_name ?? intro.host_name ?? grant.host_name;
      grant.place_name = listingPlaceName(lobby) ?? listingPlaceName(intro) ?? grant.place_name;
      await saveGrant();
      const menu = lobby.menu ?? [];
      const menuNames = Array.isArray(menu)
        ? menu.map((entry) => typeof entry === "string" ? entry : entry?.spot ?? entry?.name ?? entry?.id)
        : Object.keys(menu);
      const names = spots === "all" ? menuNames.filter(Boolean)
        : spots === "none" ? [] : spots.split(",").map((name) => name.trim()).filter(Boolean);
      const visited = [];
      for (const name of names) visited.push([name, await spot(name, { out })]);
      return { intro: redactReply(intro, token), lobby: redactReply(lobby, token), spots: Object.fromEntries(visited),
        ...(leaveAfter && await leave({ out })) };
    },
  };
}

async function shelfReports(dir) {
  return Object.values(await readJson(join(dir, "take-home", "reports.json"), true) ?? {});
}

export async function declaredShelfOrigins(dir, hostCard, origin) {
  const shelf = await readJson(join(dir, "shelf.json"), true);
  if (!shelf || !origin || shelf.payload?.place?.origin !== new URL(origin).origin || !verifyShelf(shelf, hostCard).official) return [];
  return shelf.payload.items.map((item) => new URL(item.url).origin);
}

export async function reportFromFiles({ input, leave, dir, origin, language, timeZone, access, fetch = globalThis.fetch } = {}) {
  if (!input && !leave && !dir) throw new Error("visit report needs --input, --leave, or --dir.");
  const folder = resolve(dir ?? (input || leave ? dirname(resolve(input ?? leave)) : "."));
  let visitFolder = folder;
  let grant = await readJson(join(folder, "grant.json"), true);
  if (!grant && basename(folder) === "trip") {
    const parent = dirname(folder);
    const parentGrant = await readJson(join(parent, "grant.json"), true);
    if (parentGrant) {
      visitFolder = parent;
      grant = parentGrant;
    }
  }
  const redact = (text) => redactVisitText(text, grant?.token);
  let label = "trip.json";
  try {
    if (input) {
      label = basename(input);
      const trip = await readJson(input);
      const result = tripReport({ ...trip, language: language ?? trip?.language, timeZone: timeZone ?? trip?.timeZone });
      return { text: redact(result.text), protocol: redactReply(result.protocol, grant?.token) };
    }
    let tripFolder = folder;
    let tripFile = await readJson(join(folder, "trip.json"), true);
    if (!tripFile && !leave && folder === visitFolder) {
      const nested = await readJson(join(folder, "trip", "trip.json"), true);
      if (nested) {
        tripFile = nested;
        tripFolder = join(folder, "trip");
      }
    }
    const saved = leave ? null : tripFile;
    const collected = await shelfReports(visitFolder);
    if (saved != null) tripReport(saved);
    if (saved == null) label = basename(leave ?? "leave.json");
    const reply = await readJson(leave ?? join(tripFolder, "leave.json"), saved != null || collected.length > 0);
    const postcard = await readJson(join(tripFolder, "postcard.json"), true) ?? reply?.return_postcard?.postcard;
    const receipt = await readJson(join(tripFolder, "receipt.json"), true) ?? signedReceipt(reply);
    const metadata = { ...grant,
      place_name: grant?.place_name ?? tripFile?.place_name,
      host_name: grant?.host_name ?? tripFile?.host_name,
      language: grant?.language ?? tripFile?.language,
      origin: origin ?? tripFile?.origin ?? grant?.origin ?? reply?.origin };

    let place;
    let hostCard = grant?.host_card ?? await readJson(join(visitFolder, "host-card.json"), true);
    if (metadata.origin && ((!hostCard && (postcard || receipt) && (origin || !saved?.takeaways?.length))
      || !(saved?.place_name ?? metadata.place_name ?? reply?.place_name ?? listingPlaceName(reply)))) {
      const jar = await openAccess(access, fetch);
      place = await placeFromDoor({ origin: metadata.origin, places: metadata.places, fetch, jar }).catch(() => null);
      if (!hostCard && (postcard || receipt) && (place || origin)) {
        hostCard = await loadHostCard({ origin: metadata.origin, fetch, access, place }).catch((error) => {
          if (origin) throw error;
          return null;
        });
      }
    }
    const trip = deriveTrip(reply ?? {}, { saved: saved ?? {}, grant: metadata, place, hostCard, postcard, receipt, language,
      shelfOrigins: await declaredShelfOrigins(visitFolder, hostCard, metadata.origin) });
    for (const item of collected) {
      if (!trip.takeaways.some((entry) => entry.label === item.label && entry.kind === item.kind && entry.report === item.report && entry.kept === item.kept)) trip.takeaways.push(item);
    }
    const result = tripReport({ ...trip, timeZone });
    return { text: redact(result.text), protocol: redactReply(result.protocol, grant?.token) };
  } catch (error) {
    throw new Error(redact(error.message.startsWith(label) ? error.message : label + ": " + error.message));
  }
}
