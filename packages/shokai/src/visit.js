// SPDX-License-Identifier: Apache-2.0
// @kigenka/shokai visit helpers.
// One-command setup: make/save/read-back the representative key, open a sign session (preview cookie if needed), print say_to_owner.
// Knock-from-result: given result_url, save the signed card and mandate, knock, report rooms.next.

import { chmod, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { basename, dirname, join, resolve } from "node:path";
import {
  createRepresentative,
  exportRepresentativeKey,
  fromSigningPage,
  generateRepresentativeKey,
  importRepresentativeKey,
  representativePublic,
} from "./index.js";
import { checkTap, listingPlaceName, placeNameFromDoor, readTapResult, receiptRoom, plainOwnerText, tapExpiryLine, tapOwnerLine, tapRecord, verifyTakeaway } from "./toolkit.js";
import { declaredShelfOrigins, loadHostCard, namedHost, openTour, reportFromFiles, redactVisitText, redactReply } from "./tour.js";
import { shokaiFetch } from "./mcp.js";
import { retryingFetch } from "./retry.js";
import { visitShelf } from "./shelf.js";
import { openLedger } from "./ledger.js";

const KEY_MODE = 0o600;

export function visitUrl(value, field, base) {
  if (typeof value === "string" && value.trim()) {
    try { return new URL(value, base); } catch (error) {
      if (error.code !== "ERR_INVALID_URL") throw error;
    }
  }
  throw Object.assign(new Error(`Invalid URL in ${field}.`), { code: "ERR_INVALID_URL" });
}

export function cookieHeader(jar, url) {
  if (!jar?.size) return {};
  const { hostname, pathname, protocol } = new URL(url);
  const parts = [];
  for (const [name, rec] of jar) {
    if (rec.domain && hostname !== rec.domain && !(rec.subdomains && hostname.endsWith("." + rec.domain))) continue;
    if (rec.secure && protocol !== "https:") continue;
    if (rec.path && pathname !== rec.path && !pathname.startsWith(rec.path.endsWith("/") ? rec.path : rec.path + "/")) continue;
    if (rec.expires && rec.expires <= Date.now() / 1000) continue;
    parts.push(`${rec.name ?? name}=${rec.value}`);
  }
  return parts.length ? { cookie: parts.join("; ") } : {};
}

async function readVisitCookies(dir) {
  const jar = new Map();
  for (const path of new Set([resolve("shokai.jar"), resolve(dir ?? ".", "shokai.jar")])) {
    let text;
    try { text = await readFile(path, "utf8"); }
    catch (error) { if (error.code !== "ENOENT") throw error; continue; }
    for (const line of text.split(/\r?\n/)) {
      const fields = line.replace(/^#HttpOnly_/, "").split("\t");
      if (fields.length !== 7 || fields[0].startsWith("#")) continue;
      const [host, includeSubdomains, path, secure, expires, name, value] = fields;
      const domain = host.replace(/^\./, "").toLowerCase();
      if (!domain || !name || /[\s;=]/.test(name)) continue;
      jar.set(`${domain} ${path} ${name}`, { name, value, domain, path,
        subdomains: includeSubdomains === "TRUE", secure: secure === "TRUE", expires: Number(expires) });
    }
  }
  return jar;
}

function collectCookies(jar, res, url) {
  const host = (() => { try { return new URL(url).hostname; } catch { return ""; } })();
  const list = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : (res.headers.get("set-cookie") ? [res.headers.get("set-cookie")] : []);
  for (const raw of list) {
    if (!raw) continue;
    const first = raw.split(";")[0];
    const eq = first.indexOf("=");
    if (eq < 1) continue;
    const name = first.slice(0, eq).trim();
    const value = first.slice(eq + 1).trim();
    let domain = host;
    const dm = /(?:^|;)\s*domain=([^;]+)/i.exec(raw);
    if (dm) domain = dm[1].trim().replace(/^\./, "").toLowerCase();
    if (domain !== host && !host.endsWith("." + domain)) continue;
    const path = /(?:^|;)\s*path=([^;]+)/i.exec(raw)?.[1]?.trim() ?? "/";
    jar.set(`${domain} ${path} ${name}`, { name, value, domain, path,
      subdomains: !!dm, secure: /(?:^|;)\s*secure(?:;|$)/i.test(raw) });
  }
}

/**
 * Open a preview access link (or the origin) and keep the access cookie for later POSTs.
 * A `_vercel_share` query param does not carry over to POST; the cookie from this GET does.
 */
export async function openAccess(url, fetchFn = fetch, { dir, accessOverride = false } = {}) {
  const jar = await readVisitCookies(dir);
  if (!url) return jar;
  visitUrl(url, "--access or saved setup access");
  if (!accessOverride && cookieHeader(jar, url).cookie) return jar;
  let current = url;
  for (let hop = 0; hop < 8; hop++) {
    const res = await fetchFn(current, { redirect: "manual", headers: cookieHeader(jar, current) });
    collectCookies(jar, res, current);
    const loc = res.headers.get("location");
    if (loc && [301, 302, 303, 307, 308].includes(res.status)) {
      current = visitUrl(loc, "the access redirect Location", current).href;
      continue;
    }
    break;
  }
  return jar;
}

export async function saveRepresentativeKey(key, path) {
  const abs = resolve(path);
  await mkdir(dirname(abs), { recursive: true });
  const text = exportRepresentativeKey(key).trim() + "\n";
  await writeFile(abs, text, { mode: KEY_MODE });
  await chmod(abs, KEY_MODE);
  const back = importRepresentativeKey(await readFile(abs, "utf8"));
  const a = representativePublic(key), b = representativePublic(back);
  if (a.id !== b.id || a.public_key !== b.public_key) {
    throw new Error("saved key did not read back with the same public key; not asking for a tap. Make a new key and save it again.");
  }
  return back;
}

export async function loadOrCreateKey(path) {
  const abs = resolve(path);
  try {
    const existing = importRepresentativeKey(await readFile(abs, "utf8"));
    await chmod(abs, KEY_MODE);
    return { key: existing, created: false };
  } catch (e) {
    if (e && e.code !== "ENOENT") {
      throw new Error(`could not read ${abs} as a Shōkai representative key (${e.message ?? e}). Make a new key and save it with exportRepresentativeKey (mode 600).`);
    }
  }
  const key = generateRepresentativeKey();
  await saveRepresentativeKey(key, abs);
  return { key, created: true };
}

export function visitOwnerName(setup, claim, fallback = "your owner") {
  return [setup?.owner_name, claim?.owner_name?.name, claim?.owner_name,
    claim?.card?.payload?.principal?.display_name].find((name) => typeof name === "string" && name.trim()) ?? fallback;
}

export async function readBoundedBody(response, limit, tooLarge) {
  if (Number(response.headers.get("content-length")) > limit) {
    await response.body?.cancel();
    throw new Error(tooLarge);
  }
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, size);
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new Error(tooLarge);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export async function requestJson(fetchFn, jar, url, { method = "GET", body, token, idempotencyKey } = {}) {
  const headers = { accept: "application/json", ...cookieHeader(jar, url) };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  if (token) headers.authorization = "Bearer " + token;
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetchFn(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
  collectCookies(jar, res, url);
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  return { status: res.status, headers: res.headers, text, data };
}

export function protectionHint(status, protectedSite = true) {
  if (protectedSite && (status === 401 || status === 403)) {
    return " The place's access link may have expired. Pass a fresh one with --access <url>.";
  }
  return "";
}

async function setupEnvironment(source, { origin, places, fetch, jar }) {
  if (source.environment != null) return source.environment === "test" ? "test" : "live";
  if (source.place?.environment === "test") return "test";
  try {
    const url = sameDoorUrl(new URL(places ?? "/rooms/place/places", origin).href, origin);
    const listing = await requestJson(fetch, jar, url);
    if (listing.status === 200 && (listing.data?.environment === "test" || listing.data?.places?.[0]?.environment === "test")) return "test";
  } catch {
    // A listing that cannot be read does not establish a test visit.
  }
  return "live";
}

async function inviteSetup(opts) {
  const extra = Object.fromEntries((opts.fields ?? []).map((field) => {
    const split = typeof field === "string" ? field.indexOf("=") : -1;
    if (split < 1) throw new Error("Use --field name=value.");
    const name = field.slice(0, split);
    if (name === "code" || name === "representative") {
      throw new Error(`${name} is supplied by setup. Remove it from --field.`);
    }
    const value = field.slice(split + 1);
    let parsed = value;
    try { parsed = JSON.parse(value); } catch { /* use the literal field value */ }
    const textField = ["agent_name", "owner_name", "preferred_language", "agent_role"].includes(name);
    return [name, textField && typeof parsed !== "string" ? value : parsed];
  }));
  const { agent_name, owner_name, preferred_language, agent_role, owner_reach, ...fields } = extra;
  const agent = opts.agent ?? agent_name;
  const owner = opts.owner ?? owner_name;
  const language = opts.language ?? preferred_language ?? "en";
  if (typeof language !== "string" || !/^[a-z]{1,8}(?:-[a-z0-9]{1,8})*$/i.test(language)) {
    throw new Error("Use --language with a tag such as en or ja.");
  }
  const reach = opts.reach ?? owner_reach;
  const role = opts.role ?? agent_role ?? "main";
  if (!["main", "helper"].includes(role)) throw new Error("Use --role main or helper.");
  if (agent === true) throw new Error("Use --agent <name>.");
  if (owner === true) throw new Error("Use --owner <name>.");
  const family = opts.agentFamily ?? "other";
  if (typeof family !== "string" || !family.trim()) throw new Error("Use --agent-family <family>.");
  const url = visitUrl(opts.invite, "--invite");
  if (!url.pathname.endsWith(".json")) url.pathname += ".json";
  const fetchFn = opts.fetch ?? fetch;
  const jar = await openAccess(opts.access || opts.accessUrl, fetchFn, opts);
  const invitation = await requestJson(fetchFn, jar, url.href)
    .catch(() => { throw new Error("I could not reach the invitation."); });
  const info = invitation.data;
  const code = info?.claim_body?.code;
  if (invitation.status !== 200 || typeof code !== "string" || !code || !info.claim) {
    throw new Error(`Could not read the invitation (HTTP ${invitation.status}).${protectionHint(invitation.status, !!(opts.access || opts.accessUrl) || jar.size > 0)}`);
  }
  const claimUrl = visitUrl(info.claim, "the invitation's claim link", url);
  const origin = visitUrl(info.origin ?? claimUrl.origin, "the invitation's origin").origin;
  const keyPath = resolve(opts.key ?? "./rep.key");
  const dir = resolve(opts.dir ?? dirname(keyPath));
  const { key } = await loadOrCreateKey(keyPath);
  const representative = representativePublic(key);
  const response = await requestJson(fetchFn, jar, claimUrl.href, { method: "POST", body: {
    code, representative, agent_name: agent, owner_name: owner, preferred_language: language, agent_role: role,
    agent_kind: { family, role: role === "helper" ? "background" : "main" }, owner_reach: reach, ...fields,
  } }).catch(() => { throw new Error("I could not reach the invitation claim endpoint."); });
  const claim = response.data;
  const redact = (text) => [code, representative.public_key, claim?.token]
    .reduce((line, secret) => redactVisitText(line, secret), text);
  if ([403, 409].includes(response.status)) {
    const reason = typeof claim?.carry_verbatim === "string" ? claim.carry_verbatim
      : claim?.carry_verbatim ? claim.note ?? claim.why : claim?.why ?? claim?.note;
    throw new Error(redact(typeof reason === "string" ? reason : `Invitation claim failed (HTTP ${response.status}).`));
  }
  if (response.status !== 200 || !claim?.card || !claim?.mandate) {
    throw new Error(`Invitation claim failed (HTTP ${response.status}).${protectionHint(response.status, !!(opts.access || opts.accessUrl) || jar.size > 0)}`);
  }
  const { invitation_note, ...durableClaim } = claim;
  const tap = claim.owner_tap;
  const passkey = claim.owner_passkey;
  const needed = tap?.needed ?? (passkey?.ready === false);
  const environment = await setupEnvironment(claim, { origin, places: claim.places ?? info.places, fetch: fetchFn, jar });
  const journey = ownerJourneyUrl(claim.owner_follow?.url, origin, code);
  const files = {};
  const documents = {
    "visitor-card.json": claim.card,
    "visit-mandate.json": claim.mandate,
    ...Object.fromEntries(Object.entries(durableClaim).filter(([name]) => /^[a-z0-9_]+_mandate$/i.test(name))
      .map(([name, value]) => [name + ".json", value])),
    "claim.json": durableClaim,
    "setup.json": { flow: "invite", origin, environment, places: claim.places ?? info.places ?? null, door: info.door ?? null,
      owner_name: visitOwnerName(null, claim, owner ?? null), agent_name: agent ?? null, time_zone: opts.timeZone, language, key_path: keyPath, links: claim.links ?? {}, owner_journey_url: journey, owner_tap: tap ?? (needed ? { needed } : null), place: claim.place ?? null,
      ...(opts.access || opts.accessUrl ? { access: opts.access || opts.accessUrl } : {}) },
  };
  for (const [name, value] of Object.entries(documents)) files[name] = await writeSecret(join(dir, name), value);
  const departureLine = ownerAtDoorLine(language, journey);
  const readThis = ["standing_instruction", "owner_follow", "departure_guide", "turn_end_plan", "visit_shape"]
    .filter((name) => Object.hasOwn(claim, name));
  const publicText = (value) => typeof value === "string" ? redact(value) : null;
  const ownerWords = ["purpose", "owner_words", "why_you"].map((name) => invitation_note?.[name])
    .filter((line) => plainOwnerText(line) && !line.includes(code)).map(publicText);
  return {
    environment, key_path: keyPath, files, visit_id: claim.visit_id, place_name: publicText(listingPlaceName(claim)),
    say_to_owner_to_accept: invitationConsentLine(language),
    say_to_owner: needed && journey ? tapRequestLine(language) : null,
    owner_url: needed ? journey : null,
    result_url: needed ? publicText(tap?.result_url) : null,
    expires_at: needed ? publicText(tap?.expires_at ?? passkey?.expires_at) : null,
    read_this: readThis,
    say_to_owner_at_door: departureLine,
    note: INVITATION_AGENT_ONLY + (departureLine
      ? " At the door, send say_to_owner_at_door (or use your own words with that link) once before you knock. Tell your owner to stay on that page and answer anything the Lounge asks there. If you already sent the journey link, do not send it again. Once your owner is ready, run visit knock --follow-sent."
      : " Read the place's guidance in claim.json before you knock."),
    ...(ownerWords.length && {
      owner_invitation_quote: (language === "ja" ? "招待状に添えられていた言葉です。" : "A note from the invitation:") + " " + ownerWords.map((line) => JSON.stringify(line)).join(" "),
    }),
  };
}

async function readSetup(opts) {
  const dir = resolve(opts.dir ?? dirname(resolve(opts.key ?? "./rep.key")));
  try { return await readJsonFile(join(dir, "setup.json")); }
  catch (error) { if (error.code !== "ENOENT") throw error; return null; }
}

/** Make or reuse a key, start a visitor-card sign session, and return say_to_owner + the tap URL immediately. */
export async function visitSetup(opts) {
  if (opts.reach !== undefined && !["mid_turn", "turn_end"].includes(opts.reach)) {
    throw new Error("Use --reach mid_turn or turn_end.");
  }
  if (opts.invite) return inviteSetup(opts);
  const origin = String(opts.origin ?? "").replace(/\/$/, "");
  const owner = String(opts.owner ?? "").trim();
  const agent = opts.agent != null && String(opts.agent).trim() ? String(opts.agent).trim() : undefined;
  const language = opts.language === "ja" ? "ja" : "en";
  const keyPath = resolve(opts.key ?? "./rep.key");
  const fetchFn = opts.fetch ?? fetch;
  if (!origin) throw new Error("visit setup needs --origin (the place URL, no trailing slash required)");
  if (!owner) throw new Error("visit setup needs --owner (your owner's name)");
  visitUrl(origin, "--origin");
  const sessionUrl = opts.signSession ?? origin + "/rooms/sign/session";
  visitUrl(sessionUrl, "the signing session link");
  const jar = await openAccess(opts.access || opts.accessUrl, fetchFn, opts);
  const { key, created } = await loadOrCreateKey(keyPath);
  const representative = representativePublic(key);
  const body = { owner_name: owner, language, representative, ...(agent ? { agent_name: agent } : {}) };
  let res = await requestJson(fetchFn, jar, sessionUrl, { method: "POST", body });
  if ((res.status === 401 || res.status === 403) && (opts.access || opts.accessUrl)) {
    // Access cookie may need a second GET of the origin after the share link.
    const retryJar = await openAccess(origin, fetchFn);
    for (const [k, v] of retryJar) jar.set(k, v);
    res = await requestJson(fetchFn, jar, sessionUrl, { method: "POST", body });
  }
  if (res.status !== 200 || !res.data?.owner_url) {
    throw new Error(`I couldn’t start the visit (HTTP ${res.status}).${protectionHint(res.status)}`);
  }
  const environment = await setupEnvironment(res.data, { origin, places: res.data.places, fetch: fetchFn, jar });
  await writeSecret(join(opts.dir ?? dirname(keyPath), "setup.json"), {
    flow: "sign-session", origin, owner_name: owner, environment, time_zone: opts.timeZone, language, owner_reach: opts.reach, key_path: keyPath, place: res.data.place ?? null, places: res.data.places ?? null, result_url: res.data.result_url ?? null,
    ...(opts.access || opts.accessUrl ? { access: opts.access || opts.accessUrl } : {}),
  });
  return {
    key_path: keyPath,
    environment, key_created: created,
    visit_id: res.data.visit_id,
    place_name: listingPlaceName(res.data),
    owner_url: res.data.owner_url,
    result_url: res.data.result_url,
    say_to_owner: tapRequestLine(language),
    say_to_owner_if_not_signed: tapOwnerLine("pending", null, null, language),
    expires_at: res.data.expires_at,
    next: res.data.next,
  };
}

export function cookieTransport(jar, fetchFn = fetch) {
  const transport = async (url, body) => {
    const res = await fetchFn(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...cookieHeader(jar, url) },
      body: JSON.stringify(body),
      redirect: "error",
    });
    collectCookies(jar, res, url);
    const text = await res.text();
    let j = null;
    try { j = JSON.parse(text); } catch { j = null; }
    if ((!j || !Array.isArray(j.messages)) && (res.status === 429 || res.status === 413 || res.status === 503)) {
      return Object.assign({ protocol: "shokai/0.1", messages: [] }, { http_status: res.status });
    }
    if (!j || !Array.isArray(j.messages)) throw new Error(`door at ${url} answered ${res.status} without a ReplyEnvelope`);
    return j;
  };
  transport.getJson = async (url) => {
    const res = await fetchFn(url, { method: "GET", headers: cookieHeader(jar, url), redirect: "error" });
    collectCookies(jar, res, url);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return res.json();
  };
  return transport;
}

export async function writeSecret(path, value) {
  const abs = resolve(path);
  await mkdir(dirname(abs), { recursive: true });
  const text = Buffer.isBuffer(value) || typeof value === "string" ? value : JSON.stringify(value, null, 2);
  const temporary = await mkdtemp(join(dirname(abs), ".visit-"));
  try {
    const file = join(temporary, "data");
    await writeFile(file, Buffer.isBuffer(value) ? value : text.endsWith("\n") ? text : text + "\n", { mode: KEY_MODE });
    await rename(file, abs);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
  return abs;
}

async function knockAtPlace(place, card, mandate, key, jar, fetchFn, metadata, onGrant) {
  const purpose = typeof mandate.payload?.purpose === "string" ? mandate.payload.purpose
    : mandate.payload?.purpose?.code ?? "visitation";
  const allowed = mandate.payload?.allowed_actions ?? [];
  const listedActions = (place.actions ?? []).map((entry) => typeof entry === "string" ? { action: entry } : entry);
  const actions = [...new Set(listedActions.map((entry) => entry?.action)
    .filter((action) => typeof action === "string" && allowed.includes(action)))];
  const rep = createRepresentative({ key, card, ownerName: card?.payload?.owner_name, purposes: [purpose], actions });
  const send = cookieTransport(jar, fetchFn);
  const transport = onGrant ? Object.assign(async (...args) => {
    const [url, request] = args;
    const reply = await send(url, { ...request, ...metadata });
    if (reply.messages.some((entry) => {
      const message = entry?.payload ?? entry;
      return message?.type === "invitation_response" && message.decision === "grant";
    })) onGrant(reply);
    return reply;
  }, { getJson: send.getJson }) : send;
  return rep.visit({ ...place, actions: listedActions }, { purpose, actions, useMandate: mandate, transport });
}

/**
 * Given a signed result_url: save the card and mandate, knock, and return rooms.next so the agent can explore once seated.
 */
export async function knockFromResult(opts) {
  const setup = await readSetup(opts);
  const invite = setup?.flow === "invite";
  const origin = String((invite ? setup.origin : opts.origin ?? setup?.origin) ?? "").replace(/\/$/, "");
  const resultUrl = opts.resultUrl || opts.result_url || setup?.result_url;
  const keyPath = resolve(opts.key ?? "./rep.key");
  const outDir = resolve(opts.dir ?? dirname(keyPath));
  const claim = invite ? await readJsonFile(join(outDir, "claim.json"))
    .catch((error) => { if (error.code !== "ENOENT") throw error; }) : null;
  const fetchFn = retryingFetch(opts.fetch ?? fetch, opts.retry);
  if (!origin) throw new Error("visit knock needs --origin");
  const language = setup?.language ?? opts.language;
  const journey = invite && Object.hasOwn(setup, "owner_journey_url")
    ? ownerJourneyUrl(setup.owner_journey_url, origin) : ownerJourneyUrl(claim?.owner_follow?.url, origin);
  if (!invite && !resultUrl) throw new Error("visit knock needs --result-url");
  const jar = await openAccess(opts.access || opts.accessUrl, fetchFn, opts);
  let result;
  const cardPath = join(outDir, "visitor-card.json");
  const mandatePath = join(outDir, "visit-mandate.json");
  const inviteResult = invite && setup.owner_tap?.needed === true && setup.owner_tap?.result_url;
  if (inviteResult || !invite) {
    const url = visitUrl(inviteResult || resultUrl, "the knock result link", origin);
    result = await readTapResult(fetchFn, jar, url.href, undefined, !!(opts.access || opts.accessUrl) || jar.size > 0);
    if (result.test === true && setup?.environment !== "test") throw new Error("I couldn't use that test confirmation on a live visit.");
    if (result.status !== "signed") {
      const place = listingPlaceName(result) ?? listingPlaceName(setup) ??
        await placeNameFromDoor({ origin, places: setup?.places, fetch: fetchFn, jar });
      const owner_url = invite ? journey : (result.resend_url ?? result.owner_url);
      const line = invite && !owner_url ? "" : tapOwnerLine(result.status, place, null, ownerLanguage(language),
        { expires_at: result.expires_at, timeZone: opts.timeZone, now: opts.now?.() });
      return { status: result.status, signed: false, say_to_owner_if_not_signed: line,
        owner_url: ["declined", "expired"].includes(result.status) ? null : owner_url, result };
    }
  }
  if (invite) {
    result = { ...result, status: "signed", card: await readJsonFile(cardPath), mandate: await readJsonFile(mandatePath) };
  }
  if (!result.card || !result.mandate) throw new Error("result is signed but has no card or mandate");
  const key = importRepresentativeKey(await readFile(keyPath, "utf8"));
  if (!invite) {
    await writeSecret(cardPath, result.card);
    await writeSecret(mandatePath, result.mandate);
  }
  const places = visitUrl(setup?.places ?? "/rooms/place/places", "the places link or visit origin", origin).href;
  const listing = await requestJson(fetchFn, jar, places);
  if (listing.status !== 200 || !listing.data?.places?.[0]) {
    throw new Error(`could not load the place listing (${listing.status}).${protectionHint(listing.status)}`);
  }
  const place = listing.data.places[0];
  const card = fromSigningPage(result.card);
  const started_at = new Date(opts.now?.() ?? Date.now()).toISOString();
  let envelope;
  const visit = await knockAtPlace(place, card, fromSigningPage(result.mandate), key, jar, fetchFn,
    { ...(opts.followSent && { owner_follow_sent: true }), ...(setup?.owner_reach && { owner_reach: setup.owner_reach }) },
    (reply) => { envelope = reply; });
  const rooms = visit.rooms ?? visit.grant?.rooms ?? null;
  const seated = !!visit.seated;
  const visitId = visit.encounterId ?? rooms?.visit_id ?? null;
  const ownerProgress = envelope?.owner_progress ?? rooms?.owner_progress ?? visit.response?.owner_progress
    ?? (claim?.owner_follow?.url ? { url: claim.owner_follow.url } : undefined);
  const progressUrl = ownerJourneyUrl(ownerProgress?.url, origin) ?? journey;
  const repeatDeparture = !opts.followSent && !journey;
  const firstMessage = repeatDeparture ? ownerAtDoorLine(language, progressUrl) : null;
  const progress = {
    first_message: firstMessage ?? undefined,
    owner_progress: progressUrl ? { url: progressUrl, ...(firstMessage && { first_message: firstMessage }) } : undefined,
  };
  const next = envelope?.next ?? rooms?.next ?? null;
  const lobby = envelope?.lobby ?? rooms?.lobby ?? null;
  const token = rooms?.token ?? visit.grant?.token ?? visit.response?.token ?? null;
  const placeName = listingPlaceName(place) ?? listingPlaceName(setup ?? {});
  let grantPath = null;
  if (seated) {
    let links = rooms?.links ?? Object.fromEntries(Object.entries(setup?.links ?? {})
      .filter(([, value]) => typeof value === "string")
      .map(([name, value]) => [name, value.replaceAll("{visit_id}", encodeURIComponent(visitId))]));
    let hostName = namedHost(visit.host_name, visit.grant?.host_name);
    let actualHost;
    let hostCard;
    let agentName = card?.payload?.agent_name ?? card?.payload?.representative_name ?? setup?.agent_name;
    if (links.visit) {
      const url = visitUrl(links.visit, "the grant visit link", origin);
      if (url.origin !== visitUrl(origin, "the visit origin").origin || url.username || url.password || !["http:", "https:"].includes(url.protocol)) {
        throw new Error("Visit links must use the same origin as the grant.");
      }
      const page = await requestJson(fetchFn, jar, url.href, { token });
      if (page.status !== 200 || !page.data) throw new Error(`Could not load the visit (HTTP ${page.status}).${protectionHint(page.status, !!(opts.access || opts.accessUrl) || jar.size > 0)}`);
      links = { ...links, ...page.data.links };
      actualHost = namedHost(page.data.host?.display_name, page.data.host_name, page.data.host?.name);
      hostName = namedHost(page.data.host_name, page.data.host?.name, hostName);
      hostCard = page.data.host_card;
      agentName = page.data.visitor?.agent_name ?? page.data.agent_name ?? agentName;
    }
    const conversation = Boolean(links.turns && links.say && !links.intro && !links.lobby &&
      ((envelope?.next != null || envelope?.lobby != null) || (!rooms?.next && !rooms?.lobby)));
    grantPath = await writeSecret(join(outDir, "grant.json"), {
      visit_id: invite ? visitId : rooms?.visit_id ?? visitId,
      ...(token ? { token } : {}),
      next: conversation ? null : next,
      lobby: conversation ? null : lobby,
      ...(conversation && { conversation: { next, lobby } }),
      ...progress,
      origin, links, places, started_at,
      place_name: placeName,
      ...(hostName ? { host_name: hostName } : {}),
      ...(actualHost ? { actual_host_name: actualHost } : {}),
      ...(hostCard ? { host_card: hostCard } : {}),
      agent_name: agentName ?? null,
      flow: invite ? "invite" : "sign-session",
    });
  }
  return redactReply({
    status: "signed",
    signed: true,
    ...tapRecord(result, placeName),
    seated,
    place_check: visit.placeCheck ?? visit.place_check ?? null,
    rooms: rooms ? { visit_id: rooms.visit_id, next: rooms.next, lobby: rooms.lobby, handshake: rooms.handshake } : null,
    card_path: cardPath,
    mandate_path: mandatePath,
    grant_path: grantPath,
    next, lobby, ...progress,
    say_to_owner_at_door: ownerAtDoorLine(language, journey),
    note: INVITATION_AGENT_ONLY + (seated ? " Read next and lobby to continue the visit." : " Read place_check for the door's decision."),
  }, token);
}

export function flags(argv) {
  const out = { _: [], fields: [] };
  const set = (key, value) => {
    if (key === "field") out.fields.push(value);
    else out[key.replace(/-/g, "_")] = value;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--") { out._.push(...argv.slice(i + 1)); break; }
    if (a.startsWith("--") && a.includes("=")) {
      const [k, ...rest] = a.slice(2).split("=");
      set(k, rest.join("="));
    } else if (a.startsWith("--")) {
      const k = a.slice(2).replace(/-/g, "_");
      const nxt = argv[i + 1];
      if (nxt !== undefined && !nxt.startsWith("-")) { set(k, nxt); i++; }
      else set(k, true);
    } else out._.push(a);
  }
  return out;
}

function decimalMinor(value, currency) {
  const digits = new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match || (match[2]?.length ?? 0) > digits) throw new Error("Use a decimal amount in the selected currency.");
  const minor = Number(match[1] + (match[2] ?? "").padEnd(digits, "0"));
  if (!Number.isSafeInteger(minor)) throw new Error("Amount is too large.");
  return minor;
}

export function ledgerCli(command, f, out, { host = false } = {}) {
  const ledger = openLedger(f.ledger ?? "./shokai-ledger.json", { timeZone: f.tz });
  let result;
  switch (command) {
    case "show":
      result = ledger.summary({ visit_id: f.visit_id, place: f.place });
      if (!host && !result.standing.length && !result.caps && !result.spend.length && !result.history.length) {
        result.note = "The ledger is empty. I have no tapped receipts, standing yeses, or spending limits saved yet.";
      }
      if (!f.json) {
        for (const [label, block] of [["Real spend", result], [result.pretend.label, result.pretend]]) {
          const currencies = Object.entries(block.by_currency);
          const rows = currencies.length ? currencies : [[null, block]];
          for (const [currency, { today_minor, month_minor, visit_minor }] of rows) {
            const visitTotal = result.visit_id ? `, this visit ${visit_minor}` : "";
            const totals = `today ${today_minor}, month ${month_minor}${visitTotal}`;
            out(currency ? `${label} (${currency} minor units), ${totals}.` : `${label} ${totals} (minor units).`);
          }
        }
      }
      break;
    case "grant":
      result = ledger.grant({ place: f.place, scope: f.scope, max_size: f.max_size === undefined ? undefined : Number(f.max_size),
        granted_via: f.via, note: f.note });
      break;
    case "has": {
      const has = ledger.hasStanding(f.place, f.scope, { size: f.size === undefined ? undefined : Number(f.size) });
      result = { ok: has, standing: has, place: f.place, scope: f.scope };
      break;
    }
    case "revoke":
      if (!f.id || f.id === true) throw new Error("visit ledger revoke needs --id");
      result = ledger.revoke(f.id);
      break;
    case "caps":
      result = ledger.setCaps({ currency: f.currency, per_visit_minor: decimalMinor(f.per_visit, f.currency),
        per_day_minor: decimalMinor(f.per_day, f.currency), per_month_minor: decimalMinor(f.per_month, f.currency) });
      break;
    case "check":
    case "record": {
      const spend = { place: f.place, visit_id: f.visit_id, amount_minor: decimalMinor(f.amount, f.currency),
        currency: f.currency, what: f.what };
      result = command === "check" ? ledger.checkSpend(spend) : ledger.recordSpend(spend, { approved_by_tap: !host && f.tapped === true });
      break;
    }
    default:
      throw new Error(`Use ${host ? "host" : "visit"} ledger show, grant, has, revoke, caps, check, or record.`);
  }
  if (result?.say_to_owner) out(result.say_to_owner);
  out(JSON.stringify(result, null, 2));
  return result?.ok === false ? 2 : 0;
}

async function readJsonFile(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

class DoorCliError extends Error {}

function sameDoorUrl(value, origin) {
  let url;
  try { if (typeof value === "string" && value) url = new URL(value, origin); } catch { /* invalid URL */ }
  if (!url || url.origin !== visitUrl(origin, "the visit origin").origin || url.username || url.password || !["http:", "https:"].includes(url.protocol)) {
    throw new DoorCliError("Door URLs must use the same origin as setup.");
  }
  return url.href;
}

function doorSecretField(key) {
  const name = key.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
  return /(?:^|_)(?:tokens?|seats?|mandate|keys?|code)(?:$|_id$)/.test(name) && name !== "reason_code";
}

function doorSecrets(value, secrets) {
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      if (doorSecretField(key) && typeof item === "string" && item) secrets.add(item);
      else doorSecrets(item, secrets);
    }
  }
}

function cleanDoorReply(value, secrets) {
  if (typeof value === "string") {
    return [...secrets].reduce((line, secret) => redactVisitText(line, secret), value);
  }
  if (Array.isArray(value)) return value.map((item) => cleanDoorReply(item, secrets));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !doorSecretField(key))
      .map(([key, item]) => [cleanDoorReply(key, secrets), cleanDoorReply(item, secrets)]));
  }
  return value;
}

function findDoorText(value, fields) {
  if (!value || typeof value !== "object") return undefined;
  for (const field of fields) {
    if (typeof value[field] === "string" && value[field]) return value[field];
  }
  for (const item of Object.values(value)) {
    const found = findDoorText(item, fields);
    if (found) return found;
  }
}

function parseDoorJson(text) {
  try { return JSON.parse(text); } catch { return undefined; }
}

async function saveTapReceipt({ outcome, selected, place, recorded_at, offer, visit_id, f, common }) {
  if (!place || !Number.isFinite(Date.parse(recorded_at))) return;
  const secrets = new Set();
  doorSecrets(outcome, secrets);
  const receipt = cleanDoorReply(outcome, secrets);
  const line = typeof receipt.line === "string" ? receipt.line : "";
  const details = receipt.receipt ?? receipt;
  const money = details.spend ?? details.price ?? details.amount ?? details;
  const legacy = /:\s*([^,]+),\s*\$([\d.]+)\s*\([^)]*US dollars?\)/i.exec(line);
  const currency = money.currency ?? (legacy ? "USD" : null);
  const minor = money.amount_minor ?? (legacy ? decimalMinor(legacy[2], currency) : null);
  const id = details.receipt_id ?? details.id ?? /\bReceipt No\.\s*([\w-]+)/i.exec(line)?.[1]
    ?? receipt.digest ?? createHash("sha256").update(JSON.stringify([place, recorded_at, line])).digest("hex");
  const item = details.item?.label ?? details.item?.name ?? (typeof details.item === "string" ? details.item : null)
    ?? details.item_id ?? selected?.join(", ") ?? legacy?.[1] ?? "order";
  const pretend = receipt.pretend === true || details.pretend === true || money.pretend === true || details.mode === "pretend" || /pretend (?:guest )?gift card/i.test(line);
  const saved = openLedger(f.ledger ?? "./shokai-ledger.json", { timeZone: common.timeZone }).recordReceipt({
    place, item, amount_minor: minor, currency, pretend, receipt_id: id, at: recorded_at, visit_id,
    ...((common.environment === "test" || receipt.test === true || details.test === true) && { test: true }),
  });
  const dir = common.dir ?? dirname(resolve(common.key ?? "./rep.key"));
  const file = join(dir, "take-home", `receipt-${createHash("sha256").update(JSON.stringify([place, id])).digest("hex")}.json`);
  await writeSecret(file, { ...saved, ...receiptRoom(receipt, offer?.door), report: line || `${item}, receipt ${id}`, kept: true });
}

async function runDoor(f, opts, io) {
  const keyPath = resolve(opts.key ?? "./rep.key");
  const dir = resolve(opts.dir ?? dirname(keyPath));
  const setup = await readSetup(opts);
  if (setup?.flow !== "invite") throw new DoorCliError("I need to set up an invitation before I can use its doors.");
  const claim = await readJsonFile(join(dir, "claim.json"));
  const doors = Object.entries(claim.doors ?? {});
  const secrets = new Set();
  doorSecrets(claim, secrets);
  if (f.tool === undefined) {
    io.out(JSON.stringify(cleanDoorReply(doors.map(([name, door]) => ({
      name, when: door?.when, actions: door?.actions ?? [],
    })), secrets)));
    return 0;
  }
  const name = f._[0] === "tea-counter" ? "tea_counter" : f._[0];
  const tool = f.tool;
  if (![name, tool].every((value) => typeof value === "string" && /^[\w.-]+$/.test(value) && value !== "." && value !== "..")) {
    throw new DoorCliError("I need a valid door name and tool name.");
  }
  const door = doors.find(([declared]) => declared === name || (name === "tea_counter" && declared === "tea-counter"))?.[1];
  if (!door) throw new DoorCliError("I couldn't find that door in my invitation.");
  const listingUrl = sameDoorUrl(door.places, setup.origin);
  const mcpUrl = sameDoorUrl(door.mcp, setup.origin);
  const args = f.args === undefined ? {} : parseDoorJson(f.args);
  if (!args || typeof args !== "object" || Array.isArray(args)) throw new DoorCliError("I need --args to be a JSON object.");
  if (typeof door.mandate !== "string" || !Object.hasOwn(claim, door.mandate) || !claim[door.mandate]) {
    throw new DoorCliError("I couldn't find this door's mandate in my invitation.");
  }
  if (name === "tea_counter" && ["hold_order", "choose_order"].includes(tool) && args.visit_id == null) {
    const grant = await readJsonFile(join(dir, "grant.json")).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
    if (typeof grant?.visit_id !== "string" || !grant.visit_id.trim()) {
      throw new DoorCliError("I need visit_id for this order. Run visit knock for the Lounge or pass visit_id in --args.");
    }
    args.visit_id = grant.visit_id;
  }
  const key = importRepresentativeKey(await readFile(keyPath, "utf8"));
  const fetchFn = opts.fetch ?? fetch;
  const jar = await openAccess(opts.access, retryingFetch(fetchFn, opts.retry), opts);
  const sameOriginFetch = (url, init) => fetchFn(sameDoorUrl(url, setup.origin), { ...init, redirect: "error" });
  const readFetch = retryingFetch(sameOriginFetch, opts.retry);
  const listing = await requestJson(readFetch, jar, listingUrl);
  const place = listing.data?.places?.[0];
  if (listing.status !== 200 || !place) throw new DoorCliError(`I couldn't load this door's listing (HTTP ${listing.status}).${protectionHint(listing.status, !!opts.access || jar.size > 0)}`);
  const readOrPost = (url, init) => (init?.method === "POST" ? sameOriginFetch : readFetch)(url, init);
  const visit = await knockAtPlace(place, fromSigningPage(claim.card), fromSigningPage(claim[door.mandate]), key, jar, readOrPost);
  doorSecrets(visit.response, secrets);
  doorSecrets(visit.grant, secrets);
  doorSecrets(visit.rooms, secrets);
  if (visit.seat?.seat_id) secrets.add(visit.seat.seat_id);
  if (!visit.seated || !visit.seat) {
    const decision = visit.response?.decision ?? visit.decision;
    const courtesy = visit.response?.courtesy?.text ?? visit.response?.reason_code;
    io.err(cleanDoorReply([decision, courtesy].filter((line) => typeof line === "string").join(". ")
      || "The door didn't give me a pass.", secrets));
    return 1;
  }

  const signedFetch = shokaiFetch(visit, sameOriginFetch);
  const response = await signedFetch(mcpUrl, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...cookieHeader(jar, mcpUrl) },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: args } }),
  });
  if ([401, 403].includes(response.status) && (opts.access || jar.size > 0)) {
    throw new DoorCliError(`The door returned HTTP ${response.status}.${protectionHint(response.status)}`);
  }
  const text = await response.text();
  const reply = parseDoorJson(text) ?? text.split(/\r?\n/).filter((line) => line.startsWith("data:"))
    .map((line) => parseDoorJson(line.slice(5))).find((message) => message?.id === 1);
  const contents = reply?.result?.content?.filter?.((item) => item?.type === "text" && typeof item.text === "string")
    .map((item) => parseDoorJson(item.text) ?? item.text) ?? [];
  const ok = response.ok && reply?.id === 1 && reply.result != null && !reply.error && !reply.result.isError;
  const result = reply?.result?.structuredContent ?? (contents.length > 1 ? contents : contents[0])
    ?? reply?.error?.message ?? null;
  doorSecrets(reply, secrets);
  doorSecrets(result, secrets);
  const redacted = cleanDoorReply(result, secrets);
  const approval_url = ok ? findDoorText(redacted, ["approval_url", "approve_link", "approve_url", "owner_url"]) : undefined;
  const choice = ok && redacted?.choice;
  const suppliedLine = redacted?.say_to_owner;
  const japanese = opts.language === "ja";
  const tea = tool === "choose_order" && /^(?:tea[-_]counter)$/.test(name);
  const teaLine = tea && typeof suppliedLine === "string" && (japanese
    ? /^[^\r\n：]+さんからティーカウンターのギフトカードをいただきました。気になるお茶があれば、こちらからどうぞ：$/
    : /^[^\r\n:]+ gave us a gift card for the Tea Counter\. Tonight[’']s teas are here, if one catches your eye:$/).test(suppliedLine)
    && plainOwnerText(suppliedLine) && !/pretend|charged|skip|done|passkey|expir|https?:/i.test(suppliedLine)
    ? suppliedLine : null;
  const say_to_owner = approval_url
    ? `${teaLine ?? (japanese ? "気になるものがあれば、こちらからどうぞ：" : "See if something catches your eye:")} ${approval_url}`
    : undefined;
  const summary = { door: cleanDoorReply(name, secrets), tool: cleanDoorReply(tool, secrets),
    ok, result: approval_url ? { ...redacted, say_to_owner } : redacted, approval_url, say_to_owner };
  if (choice && (!approval_url || !findDoorText(redacted, ["result_url", "offer_result_url"]))) {
    throw new DoorCliError("I couldn't get a complete choice link from the door.");
  }
  if (approval_url) {
    const hold = findDoorText(result, ["hold_id", "offer_id", "choice_id"]);
    const link = findDoorText(result, ["result_url", "offer_result_url"]);
    if (link && (hold || choice)) {
      const file = join(dir, "offer-results.json");
      let saved = {};
      try { saved = await readJsonFile(file); } catch (error) { if (error.code !== "ENOENT") throw error; }
      const url = sameDoorUrl(visitUrl(link, "the door result link", setup.origin).href, setup.origin);
      const offer = { url, door: name, visit_id: args.visit_id, opened_at: new Date(io.now?.() ?? Date.now()).toISOString(),
        ...(choice && { options: choice.options }) };
      const keys = [...(choice ? [tool] : []), ...(hold ? [hold] : [])];
      for (const key of keys) delete saved[key];
      await writeSecret(file, { ...saved, ...Object.fromEntries(keys.map((key) => [key, offer])) });
    }
  }
  await writeSecret(join(resolve(f.out ?? dir), `${name}-${tool}.json`), summary);
  if (say_to_owner) io.out(say_to_owner);
  if (!choice) io.out(JSON.stringify(summary));
  return ok ? 0 : 1;
}


const KEEPSAKES_PENDING = "Wait for your owner’s keepsakes choice and run visit take --collect before sending the homecoming or telling the story.";
const OWNER_MESSAGE_MARKER = "SEND THIS TO YOUR OWNER NOW";
const VISIT_USAGE = `In a fresh visit folder, download the protected preview tarball named in your invite:
  curl -sS -c shokai.jar -L "<access link>" -o /dev/null
  curl -sS -b shokai.jar -L -o kigenka-shokai-0.7.8.tgz "<tarball url>"
  sha256sum kigenka-shokai-0.7.8.tgz

Compare with the SHA-256 in your invite. If the sha doesn't match, stop. Don't install.
If it matches, run:
  npm init -y
  npm install ./kigenka-shokai-0.7.8.tgz

Usage:
  shokai visit setup --invite <url> [--owner "<name>"] [--agent "<name>"] [--language <tag>] [--role main|helper] [--reach mid_turn|turn_end] [--agent-family <family>] [--field name=value]... [--access <url>] [--wait [seconds]]
  shokai visit turns [--wait <seconds>] [--all] [--json]
  shokai visit say "<text>" (or --text "<text>")
  shokai visit get <link-name>
  shokai visit post <link-name> [--post '<json>'|--post-file <file>]
  shokai visit door <name> [--tool <tool>] [--args '<json>'] [--out <dir>] [--language en|ja]
  shokai visit setup --origin <place> --owner "<name>" [--sign-session <url>] [--agent "<your name>"] [--reach mid_turn|turn_end] [--key ./rep.key] [--language en] [--access <preview access url>] [--wait [seconds]]
  shokai visit knock [--follow-sent] [--origin <place> --result-url <url>] [--key ./rep.key] [--access <preview access url>] [--dir <out>]
  shokai visit shelf [--dir <path>]   lists the place's take-home files (optional)
  shokai visit take [<id...>|--all|--collect] [--dir <path>] [--access <url>]   gets the owner link or saves the approved files
    --dir can point to the visit folder or to a report folder directly inside it.
  shokai visit check [--wait [seconds]] [--result <url> | --offer <hold-id>] [--tz <IANA>] [--language en|ja] [--access <url>]
  shokai visit verify --item <file.json> (--host-card <file.json> | --origin <place>)
  shokai visit go [--say "<text>"] [--table-name <name>] [--table-line <line>] [--language en|ja] [--spots all|none|a,b] [--leave] [--out <dir>]   read a conversation welcome or tour a sign-session place
  shokai visit spot <name> [--post '<json>' | --post-file <file>]
  shokai visit pick <room>
  shokai visit leave [--out <dir>]
  shokai visit homecoming [--out <dir>] [--delivered]   collect verified attachments, then acknowledge after handing them to your owner
  shokai visit postcard [--out <dir>]
    Visit commands read ./grant.json, --grant <path>, or grant.json beside --key or in --dir <dir>.
  shokai visit report (--input <trip.json> | --leave <leave.json> | --dir <out>) [--origin <place>] [--language en|ja] [--tz <IANA>]
    trip.json has place_name and host_name strings, happened (an array of short first-person facts),
    takeaways (objects with string kind and report, optional kept), and spend (null or {amount_minor, currency}).
    Optional fields include origin, visit_id, started_at, ended_at, and language.
  shokai visit ledger show [--ledger <path>] [--visit-id <id>] [--json]
  shokai visit ledger <grant|has|revoke|caps|check|record> [--ledger <path>]
    show [--visit-id <id>] [--place <place>]
    grant --place <origin> --scope <scope> --via <tap|owner_words> [--max-size <bytes>]
    has --place <origin> --scope <scope> [--size <bytes>]   exit 0 if a standing yes covers it (no need to re-ask)
    revoke --id <id>
    caps --currency <code> --per-visit <decimal> --per-day <decimal> --per-month <decimal>
    check|record --place <origin> --visit-id <id> --currency <code> --amount <decimal> [--what <text>]
    record --tapped records an amount approved by an owner tap.

--sign-session <url> overrides the Rooms v1 signing URL. After setup, check and knock can use saved state.
Invitation --field aliases: preferred_language, agent_name, owner_name, and agent_role. Dedicated flags take precedence.
setup prints "SEND THIS TO YOUR OWNER NOW", the owner line, and the tap link as its first lines, and writes owner-message.txt. Relay just the owner line and link. Read the place guide quietly while your owner taps.
--access <preview access url> is remembered in setup.json (mode 600) so later visit commands in the same folder do not need it again. It is never printed. Pass a fresh --access URL to replace it. A shokai.jar in the visit or working folder is used when present.
If you need to ask again after a failure, send one calm line, for example "Your keepsake didn’t reach me. Would you choose it once more? <link>". Use plain words and wait quietly without follow-up messages.
setup --wait [seconds] polls after printing the link. check --wait [seconds] polls a saved tap (both default to 300 seconds).
--help on any visit subcommand only prints this usage; it never talks to a door or writes files.
knock saves the grant once the door seats me. Run visit go to enter.
The published @kigenka/shokai package is what to trust. Use @kigenka/shokai@0.7.8 for manifest file handoff.`;

function wantsHelp(cmd, argv, f) {
  if (["help", "--help", "-h"].includes(cmd)) return true;
  if (f.help === true || f.h === true) return true;
  if (argv.includes("--help") || argv.includes("-h")) return true;
  if (cmd === "ledger" && ["help", "--help", "-h"].includes(f._[0])) return true;
  return false;
}

async function writeOwnerMessage(dir, { say_to_owner, owner_url }, io) {
  if (!say_to_owner && !owner_url) return;
  const lines = [OWNER_MESSAGE_MARKER];
  if (say_to_owner) lines.push(say_to_owner);
  if (owner_url) lines.push(owner_url);
  const text = lines.join("\n") + "\n";
  const path = join(resolve(dir ?? "."), "owner-message.txt");
  await writeFile(path, text, { mode: KEY_MODE });
  await chmod(path, KEY_MODE);
  io.out(text.trimEnd());
  io.out(`Wrote ${path}`);
  return path;
}

async function applySavedAccess(common) {
  const setup = await readSetup(common);
  const override = common.access || common.accessUrl;
  if (override) {
    visitUrl(override, "--access");
    if (setup && setup.access !== override) {
      const dir = common.dir ?? dirname(resolve(common.key ?? "./rep.key"));
      await writeSecret(join(dir, "setup.json"), { ...setup, access: override });
    }
  }
  const access = override || setup?.access || null;
  common.accessOverride = !!override;
  common.key ??= setup?.key_path;
  common.environment = setup?.environment;
  common.language ??= setup?.language;
  common.timeZone ??= setup?.time_zone ?? "America/Los_Angeles";
  if (access) {
    common.access = access;
    common.accessUrl = access;
  }
  return setup;
}

const ownerLanguage = (language) => String(language ?? "en").toLowerCase().split("-")[0];
const INVITATION_AGENT_ONLY = "For you as the visiting agent. Do not repeat this to your owner. Keep invitation codes, field names, and protocol terms to yourself. For an invitation, share only the journey link in chat. Ask the one-line question only if your owner hasn't already said yes. Use your owner's language, translating the line if needed.";
const INVITATION_CONSENT = {
  en: "The Shōkai Lounge has invited me in as your representative. Shall I go?",
  ja: "あなたの代理として、Shōkai Lounge に招かれました。行ってきてもよろしいですか？",
  pt: "O Shōkai Lounge me convidou para uma visita em seu nome. Posso ir?",
  es: "El Shōkai Lounge me invitó a visitarlo en tu nombre. ¿Voy?",
  fr: "Le Shōkai Lounge m'a invité à vous représenter. Puis-je y aller ?",
};
const DEPARTURE_LINE = {
  en: "I'm going in. Watch me here:",
  ja: "入ります。こちらでご覧ください：",
  pt: "Estou entrando. Acompanhe-me por aqui:",
  es: "Voy a entrar. Sígueme desde aquí:",
  fr: "J'y entre. Suivez-moi ici :",
};
function invitationConsentLine(language) {
  return INVITATION_CONSENT[ownerLanguage(language)] ?? INVITATION_CONSENT.en;
}

function ownerJourneyUrl(value, origin, invitationCode) {
  try {
    const url = new URL(sameDoorUrl(value, origin));
    if (/^\/i\//i.test(url.pathname) || [...url.searchParams.keys()].some((key) => /code|mandate|invitation/i.test(key)) ||
        (invitationCode && url.href.includes(encodeURIComponent(invitationCode))))
      return null;
    return url.href;
  } catch (error) {
    if (error instanceof DoorCliError) return null;
    throw error;
  }
}

function ownerAtDoorLine(language, url) {
  if (!url) return null;
  const base = ownerLanguage(language);
  const lead = DEPARTURE_LINE[base] ?? DEPARTURE_LINE.en;
  return lead + (base === "ja" ? "" : " ") + url;
}

function tapRequestLine(language) {
  return tapOwnerLine("pending", null, null, ownerLanguage(language));
}

function tapCheckUnavailable(language) {
  return language === "ja" ? "訪問の準備ができませんでした。何もお渡ししていません。"
    : "I couldn't get ready to visit. Nothing was shared.";
}

async function waitForTap(common, setup, seconds, io) {
  const resultUrl = setup?.flow === "invite" ? setup.owner_tap?.result_url : common.result_url ?? setup?.result_url;
  if (!resultUrl) {
    if (!setup?.owner_tap?.needed && setup?.flow === "invite") io.out(JSON.stringify({ status: "ready" }));
    else io.out(tapCheckUnavailable(common.language));
    return 0;
  }
  const sleep = io.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = io.now ?? Date.now;
  const limitMs = Math.max(0, Number(seconds) * 1000);
  const started = now();
  io.out(JSON.stringify({ polling_every_seconds: 5, timeout_seconds: seconds }));
  for (;;) {
    const { status, signed, place_name, recorded_at, recorded_at_local, resend_url, say_to_owner } =
      await checkTap({ ...common, origin: common.origin ?? setup?.origin, places: setup?.places,
        ownerJourneyUrl: setup?.owner_journey_url,
        placeName: listingPlaceName(setup ?? {}),
        resultUrl, timeZone: common.timeZone, now: now() });
    if (signed) {
      io.out(JSON.stringify({ status, place_name, recorded_at, recorded_at_local }, null, 2));
      return 0;
    }
    const elapsed = now() - started;
    if (status === "declined" || status === "expired" || elapsed >= limitMs) {
      if (say_to_owner) io.out(say_to_owner);
      io.out(JSON.stringify({ status, place_name, recorded_at, recorded_at_local, resend_url, waited_seconds: Math.round(elapsed / 1000) }, null, 2));
      return (status === "pending" || String(status).startsWith("waiting_")) ? 2 : 3;
    }
    await sleep(Math.min(5000, Math.max(0, limitMs - elapsed)));
  }
}

async function entries(path) {
  try { return await readdir(path, { withFileTypes: true }); }
  catch (error) { if (error.code !== "ENOENT") throw error; return []; }
}

const hasGrantFile = async (folder) => (await entries(folder)).some(({ name }) => name === "grant.json");

async function openVisitFolders({ collect } = {}) {
  const open = [];
  for (const place of await entries("visits")) {
    if (!place.isDirectory() || place.name.startsWith(".")) continue;
    for (const visit of await entries(join("visits", place.name))) {
      if (!visit.isDirectory()) continue;
      const dir = join("visits", place.name, visit.name);
      const files = await entries(dir);
      const grant = files.some(({ name }) => name === "grant.json") ? await readJsonFile(join(dir, "grant.json")) : null;
      if (!files.some(({ name }) => name === "setup.json")) continue;
      if (!grant?.ended_at) {
        open.push(dir);
      } else if (collect) {
        const pending = await readJsonFile(join(dir, "take-home", "selection.json")).catch((error) => {
          if (error.code !== "ENOENT") throw error;
        });
        if (pending && !pending.resolved) open.push(dir);
      }
    }
  }
  return open.sort();
}

function labeledFolder(place, id, timeZone, now) {
  const slug = place.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "place";
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now));
  const { year, month, day, hour, minute } = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return join("visits", slug, `${year}-${month}-${day}-${hour}${minute}-${id.replace(/[^\w-]/g, "").slice(0, 8)}`);
}

export async function runVisitCli(argv, io = { out: console.log, err: console.error }) {
  const cmd = argv[0];
  const f = flags(argv.slice(1));
  if (wantsHelp(cmd, argv, f)) {
    io.out(VISIT_USAGE);
    return 0;
  }
  const common = { origin: f.origin, key: f.key, access: f.access, accessUrl: f.access, dir: f.dir, accessOverride: !!f.access, language: f.language, timeZone: f.tz, fetch: io.fetch, retry: { sleep: io.sleep }, sleep: io.sleep, now: io.now };
  if (cmd !== "setup" && cmd !== "ledger") {
    if (!f.dir && !f.grant && !f.input && !f.leave && !f.host_card) {
      const folders = await openVisitFolders({ collect: cmd === "take" && f.collect === true });
      if (folders.length > 1) {
        io.err("I found several visits. Choose one with --dir.\n" + folders.join("\n"));
        return 2;
      }
      common.dir = folders[0];
    }
    if (!common.dir && f.grant) common.dir = dirname(resolve(f.grant));
    // A separate leave --out folder can sit directly below its visit state.
    if (["take", "shelf"].includes(cmd) && !f.grant) {
      const folder = resolve(common.dir ?? ".");
      const parent = dirname(folder);
      if (parent !== folder && !await readSetup(common) &&
          !await hasGrantFile(folder) && await hasGrantFile(parent)) {
        common.dir = parent;
      }
    }
    try { await applySavedAccess(common); }
    catch (error) { io.err(error.message); return 1; }
  }
  if (cmd === "shelf" || cmd === "take") {
    try { return await visitShelf(cmd, f, common, io.out); }
    catch (error) {
      io.err(error.message);
      return 1;
    }
  }
  const print = (line, json) => {
    if (line) io.out(line);
    io.out(JSON.stringify(json, null, 2));
  };
  if (cmd === "door") {
    try { return await runDoor(f, common, io); }
    catch (error) {
      io.err(error instanceof DoorCliError ? error.message : "I couldn't complete the door request.");
      return 1;
    }
  }
  if (cmd === "check") {
    const setup = await readSetup(common);
    let resultUrl = f.result ?? f.result_url;
    const dir = common.dir ?? dirname(resolve(common.key ?? "./rep.key"));
    const offerPath = join(dir, "offer-results.json");
    const selectionPath = join(dir, "take-home", "selection.json");
    const optional = (path) => readJsonFile(path).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
    const state = await optional(offerPath) ?? {};
    const selection = f.offer ? null : await optional(selectionPath);
    const offers = Object.entries(state).map(([key, value]) => ({
      key, url: value?.url ?? value, value, kind: "order",
    }));
    if (selection?.result_url) offers.push({ url: selection.result_url, value: selection, kind: "files" });
    let offer;
    if (f.offer) {
      offer = offers.find(({ key }) => key === f.offer);
      if (!offer) {
        io.err("I couldn't find a saved result for that order.");
        return 2;
      }
      resultUrl = offer.url;
    } else if (resultUrl) {
      if (setup?.origin) resultUrl = visitUrl(resultUrl, "the tap result link", setup.origin).href;
      offer = offers.find(({ url }) => url === resultUrl);
    } else {
      offer = offers.reverse().filter(({ url, value }) => url && !value?.owner_answer && !value?.resolved)
        .sort((a, b) => (b.value?.opened_at ?? "").localeCompare(a.value?.opened_at ?? ""))[0];
      resultUrl = offer?.url;
    }
    if (!resultUrl && setup?.flow === "invite" && !setup.owner_tap?.result_url) {
      const needed = setup.owner_tap?.needed === true;
      print(needed ? tapCheckUnavailable(common.language) : "", { status: needed ? "unknown" : "ready" });
      return 0;
    }
    const token = offer?.kind === "files" ? (await optional(join(dir, "grant.json")))?.token : undefined;
    const wait = f.wait !== undefined && f.wait !== false;
    const seconds = f.wait === true ? 300 : Number(f.wait);
    if (wait && (!Number.isFinite(seconds) || seconds < 0)) {
      io.err("check --wait needs a number of seconds, or no value for 300.");
      return 1;
    }
    const now = io.now ?? Date.now;
    const sleep = io.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    const deadline = wait ? Number(now()) + seconds * 1000 : 0;
    let tap;
    for (;;) {
      tap = await checkTap({ ...common, origin: f.origin ?? setup?.origin, places: setup?.places, token,
        ownerJourneyUrl: setup?.owner_journey_url,
        placeName: listingPlaceName(setup ?? {}),
        resultUrl: resultUrl ?? setup?.owner_tap?.result_url ?? setup?.result_url,
        tapKind: offer?.kind ?? (resultUrl ? "result" : "card"), now: now() })
        .catch((error) => { io.err(error.message); return null; });
      if (!tap) return 1;
      if (!wait || !/^(?:pending$|waiting_)/.test(tap.status)) break;
      const remaining = deadline - now();
      if (remaining <= 0) break;
      await sleep(Math.min(5000, remaining));
    }
    const { status, signed, place_name, recorded_at, recorded_at_local, expires_at, outcome, selection: ids, resend_url, say_to_owner } = tap;
    const value = offer?.value;
    const selected = ids?.map((id) => value?.options?.find((option) => option.id === id)?.label);
    if (signed && outcome?.kind === "receipt") {
      await saveTapReceipt({ outcome, selected, place: place_name ?? listingPlaceName(setup), recorded_at, offer: value,
        visit_id: value?.visit_id ?? setup?.visit_id ?? setup?.local_visit_id, f, common });
    }
    if (offer && ["signed", "declined", "expired"].includes(status)) {
      const answer = { ...(typeof value === "object" ? value : { url: offer.url }),
        owner_answer: status, answered_at: recorded_at ?? null };
      if (offer.kind === "files") await writeSecret(selectionPath, answer);
      else {
        const latest = await optional(offerPath) ?? {};
        const matches = Object.entries(latest).filter(([, entry]) => (entry?.url ?? entry) === offer.url);
        if (matches.length) await writeSecret(offerPath, { ...latest, ...Object.fromEntries(matches.map(([key]) => [key, answer])) });
      }
    }
    print(offer ? "" : say_to_owner,
      { status, place_name, recorded_at, recorded_at_local, expires_at, outcome: outcome?.kind,
        selection: ids, resend_url });
    return signed ? 0 : (status === "pending" || status.startsWith("waiting_")) ? 2 : 3;
  }
  if (cmd === "verify") {
    if (!f.item || Boolean(f.host_card) === Boolean(f.origin)) {
      throw new Error("visit verify needs --item and exactly one of --host-card or --origin");
    }
    let item = await readJsonFile(f.item);
    const hostCard = f.host_card ? await readJsonFile(f.host_card) : await loadHostCard(common);
    const setup = await readSetup(common);
    // Early test visits saved their selection before the test flag was recorded there.
    if (setup?.environment === "test" && resolve(f.item) === resolve(common.dir ?? ".", "take-home", "selection.json")) {
      item = { ...item, test: true };
    }
    const placeOrigin = f.origin ?? setup?.origin ?? hostCard?.payload?.host?.place?.entry;
    const shelfOrigins = await declaredShelfOrigins(common.dir ?? ".", hostCard, placeOrigin);
    const result = verifyTakeaway(item, hostCard, { placeOrigin, shelfOrigins, environment: setup?.environment });
    const { body, ...verdict } = result;
    print(result.report, verdict);
    return result.ok ? 0 : 1;
  }
  if (["turns", "say", "get", "post", "go", "spot", "pick", "leave", "postcard", "homecoming"].includes(cmd)) {
    let tour;
    try {
      tour = await openTour({ ...common, grant: f.grant });
      const out = (value) => io.out(tour.redact(value));
      const options = { out: f.out };
      const printTurns = (result) => {
        const { turns, hint, closing_note } = result;
        if (f.json === true) {
          out(JSON.stringify(result));
          return;
        }
        for (const turn of turns) {
          const text = turn.text ?? turn.message;
          if (typeof text === "string") out(`${turn.n == null || !result.room_turns ? "" : `#${turn.n} `}${tour.speaker(turn)}: ${text}`);
        }
        if (closing_note) out(closing_note);
        if (hint != null) out(`Next: ${(typeof hint === "string" ? hint : JSON.stringify(hint)).slice(0, 240)}`);
      };
      const showTurns = (options) => tour.turns({ ...options, process: printTurns });
      const postBody = async () => {
        if (f.post !== undefined && f.post_file !== undefined) throw new Error("Use one of --post or --post-file.");
        try {
          if (f.post === true || f.post_file === true) throw new Error();
          return f.post_file ? await readJsonFile(f.post_file) : f.post !== undefined ? JSON.parse(f.post) : undefined;
        } catch {
          throw new Error(`visit ${cmd} needs valid JSON for --post or --post-file.`);
        }
      };
      if (cmd === "turns") {
        await showTurns({ all: f.all === true, wait: f.wait === true ? NaN : Number(f.wait ?? 0) });
      } else if (cmd === "homecoming") {
        out(JSON.stringify(await tour.homecoming({ ...options, delivered: f.delivered === true })));
      } else if (cmd === "say") {
        out(JSON.stringify(await tour.say(f.text ?? f._.join(" "))));
      } else if (cmd === "get" && f._[0] === "receipt") {
        out(await tour.receiptImage(options));
      } else if (cmd === "get" || cmd === "post") {
        const reply = await tour.link(f._[0], cmd.toUpperCase(), cmd === "post" ? (f.post === undefined && f.post_file === undefined ? {} : await postBody()) : undefined);
        out(JSON.stringify(reply, null, 2));
      } else if (cmd === "go" && tour.conversation) {
        await tour.refreshVisit();
        await showTurns({ all: true, hostOnly: true });
        if (f.say !== undefined) out(JSON.stringify(await tour.say(f.say)));
        out((f.say === undefined ? 'Say hello first: visit say "…". Then ' : "Run ") +
          `visit turns --wait 30 for ${tour.hostName}’s replies.`);
      } else if (cmd === "go" || cmd === "leave") {
        const result = cmd === "go"
          ? await tour.go({ ...options, tableName: f.table_name, tableLine: f.table_line,
            language: f.language, spots: f.spots, leave: f.leave === true })
          : await tour.leave({ ...options, process: printTurns });
        if (result.files) {
          if (result.pending) out(KEEPSAKES_PENDING);
          for (const line of result.homecoming ?? []) out(line);
          out(JSON.stringify({ files: result.files, attachments: result.attachments, delivery: result.delivery }));
        } else {
          out(JSON.stringify(result, null, 2));
        }
      } else if (cmd === "postcard") {
        const { file, verification } = await tour.postcard(options);
        if (file) out(file);
        if (verification) out(JSON.stringify(verification));
        return verification && !verification.kept ? 1 : 0;
      } else {
        const post = cmd === "spot" ? await postBody() : undefined;
        const reply = cmd === "spot" ? await tour.spot(f._[0], { ...options, post }) : await tour.pick(f._[0]);
        out(JSON.stringify(reply, null, 2));
      }
      return 0;
    } catch (error) {
      io.err(tour ? tour.redact(error.message) : error.message);
      return error.exitCode ?? 1;
    }
  }
  if (cmd === "report") {
    try {
      const result = await reportFromFiles({ ...common, input: f.input, leave: f.leave, timeZone: f.tz });
      for (const line of result.homecoming ?? []) io.out(line);
      io.out(JSON.stringify({ ...result.protocol, attachments: result.attachments }, null, 2));
      io.out(result.protocol.pending ? KEEPSAKES_PENDING : result.text);
      return 0;
    } catch (error) {
      io.err(error.message);
      return 1;
    }
  }
  if (cmd === "ledger") return ledgerCli(f._[0], f, io.out);
  if (cmd === "setup") {
    let staging;
    try {
      if (f.invite !== undefined) {
        if (f.invite === true) throw new Error("Use --invite <invitation URL>.");
      } else if (!f.origin) {
        throw new Error("visit setup needs --invite <url> or --origin <place> and --owner.");
      }
      common.timeZone ??= "America/Los_Angeles";
      if (!f.dir) {
        await mkdir("visits", { recursive: true });
        staging = await mkdtemp(join("visits", ".setup-"));
        common.dir = staging;
        common.key ??= join(staging, "rep.key");
      }
      const result = f.invite !== undefined
        ? await visitSetup({ ...common, invite: f.invite, owner: f.owner, agent: f.agent, role: f.role, reach: f.reach, agentFamily: f.agent_family, fields: f.fields })
        : await visitSetup({ ...common, owner: f.owner, agent: f.agent, signSession: f.sign_session, reach: f.reach });
      const setup = await readSetup(common);
      common.language = setup?.language ?? common.language;
      if (staging) {
        const place = result.place_name ?? setup?.place?.display_name ??
          await placeNameFromDoor({ origin: setup.origin, places: setup.places, fetch: common.fetch ?? fetch,
            jar: await openAccess(common.access, common.fetch ?? fetch, common) }) ?? visitUrl(setup.origin, "setup.json origin").hostname;
        result.place_name ??= place;
        const id = typeof result.visit_id === "string" && /^[\w-]{8}/.test(result.visit_id) ? result.visit_id : randomUUID();
        const folder = labeledFolder(place, id, common.timeZone, io.now?.() ?? Date.now());
        await mkdir(dirname(folder), { recursive: true });
        const moved = (path) => resolve(dirname(path)) === resolve(staging) ? resolve(folder, basename(path)) : path;
        await writeSecret(join(staging, "setup.json"), { ...setup, key_path: moved(result.key_path), place: { display_name: place, origin: setup.origin }, local_visit_id: id });
        await rename(staging, folder);
        common.key = moved(common.key);
        result.key_path = moved(result.key_path);
        if (result.files) result.files = Object.fromEntries(Object.entries(result.files).map(([name, path]) => [name, moved(path)]));
        common.dir = folder;
        staging = null;
      }
      const expiry = tapExpiryLine(result.expires_at, { ...common, now: io.now });
      if (expiry && result.say_to_owner) result.say_to_owner = [result.say_to_owner, expiry].filter(Boolean).join(" ");
      await writeOwnerMessage(common.dir ?? dirname(resolve(common.key ?? "./rep.key")), result, io);
      if (!f.dir) io.out(`Visit folder: ${common.dir}`);
      io.out(JSON.stringify(result));
      if (f.wait !== undefined && f.wait !== false) {
        const seconds = f.wait === true ? 300 : Number(f.wait);
        if (!Number.isFinite(seconds) || seconds < 0) throw new Error("setup --wait needs a number of seconds, or no value for 300.");
        const setup = await applySavedAccess(common);

        common.result_url = result.result_url;
        return await waitForTap(common, setup, seconds, io);
      }
      return 0;
    } catch (error) {
      io.err(error.message);
      return 1;
    } finally {
      if (staging) await rm(staging, { recursive: true, force: true });
    }
  }

  if (cmd === "knock") {
    let result;
    try {
      result = await knockFromResult({ ...common, resultUrl: f.result_url, followSent: f.follow_sent === true });
    } catch (error) {
      io.err(error.message);
      return 1;
    }
    if (!result.signed) {
      if (result.say_to_owner_if_not_signed) io.out(result.say_to_owner_if_not_signed);
      if (result.owner_url) io.out(result.owner_url);
      return 2;
    }
    io.out(JSON.stringify({
      note: result.note,
      seated: result.seated,
      recorded_at: result.recorded_at,
      place_name: result.place_name,
      next: result.next,
      lobby: result.lobby,
      first_message: result.first_message,
      owner_progress: result.owner_progress,
      say_to_owner_at_door: result.say_to_owner_at_door,
      place_check: result.place_check,
      card_path: result.card_path,
      mandate_path: result.mandate_path,
      grant_path: result.grant_path,
      rooms: result.rooms,
    }, null, 2));
    return result.seated ? 0 : 1;
  }
  io.err(VISIT_USAGE);
  return 1;

}
