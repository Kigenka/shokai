import { createHash } from "node:crypto";
import { appendFile, readFile, readdir, stat } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { basename, dirname, join, resolve } from "node:path";
import { collectDeliverables, savedShelfReports, verifyShelf } from "./shelf.js";
import { openLedger } from "./ledger.js";
import { retryingFetch } from "./retry.js";
import { withOwnerPacing } from "./owner-pacing.js";
import { validateHandoff } from "./handoff.js";
import { cookieHeader, openAccess, protectionHint, readBoundedBody, requestJson, visitOwnerName, visitUrl, writeSecret } from "./visit.js";
import { listingPlaceName, placeFromDoor, plainOwnerText, receiptRoom, tripReport, verifyTakeaway } from "./toolkit.js";
import { SIGNED_QUIET, DELIVERED_QUIET, AFTER_LINK_QUIET, formatHomecomingScript, headingHomeGuidance, ownerChoices, postcardOnlyHomecoming } from "./homecoming-script.js";
export { SIGNED_QUIET, DELIVERED_QUIET, AFTER_LINK_QUIET, formatHomecomingScript } from "./homecoming-script.js";

async function readJson(path, optional = false) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (optional && error.code === "ENOENT") return null;
    if (error instanceof SyntaxError) throw new Error(basename(path) + " contains invalid JSON.");
    throw error;
  }
}

function sameOrigin(link, origin, field, base) {
  const url = visitUrl(link, field, base);
  if (url.origin !== visitUrl(origin, "the visit origin").origin || url.username || url.password || !["http:", "https:"].includes(url.protocol)) {
    throw new Error("I found a link to another site. Visit links must use the same origin as the grant.");
  }
  return url;
}

export async function loadHostCard({ origin, fetch = globalThis.fetch, access, accessOverride, dir, jar, place, places }) {
  jar ??= await openAccess(access, fetch, { dir, accessOverride });
  place ??= await placeFromDoor({ origin, places, fetch, jar });
  const endpoint = place?.host_card_url ?? (place?.entry && place.entry.replace(/\/$/, "") + "/host-card.json");
  if (!endpoint) throw new Error("The listing provides no host-card URL or entry.");
  const url = sameOrigin(endpoint, origin, "the host card link", origin);
  const response = await requestJson(fetch, jar, url.href);
  if (response.status !== 200 || !response.data) throw new Error(`Could not load host card (HTTP ${response.status}).${protectionHint(response.status, !!access || jar.size > 0)}`);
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

export function namedHost(...names) {
  return names.find((name) => typeof name === "string" && name.trim() &&
    !/^(?:door|system|host|unknown speaker)$/i.test(name.trim()));
}

const maxPostcardBytes = 5_000_000;
const structuredWait = Symbol("structuredWait");
const postcardFormats = {
  jpg: { type: "image/jpeg", magic: Buffer.from("ffd8ff", "hex") },
  png: { type: "image/png", magic: Buffer.from("89504e470d0a1a0a", "hex") },
};

async function visitImage(folder, item, { origin, token, fetch, getJar }, name = "postcard") {
  const link = item?.body?.url ?? item?.url;
  if (!link) return { postcard_error: "the place supplied no postcard image URL" };
  for (const [extension, { magic }] of Object.entries(postcardFormats)) {
    const path = resolve(folder, `${name}.${extension}`);
    const info = await stat(path).catch(() => null);
    if (info?.isFile() && info.size <= maxPostcardBytes &&
      (await readFile(path).catch(() => Buffer.alloc(0))).subarray(0, magic.length).equals(magic)) {
      return { image_path: path };
    }
  }
  try {
    if (!origin) throw new Error("the visit has no recorded place origin");
    const url = sameOrigin(link, origin, "the postcard image link", origin);
    const jar = await getJar();
    const headers = { accept: "image/jpeg, image/png", ...cookieHeader(jar, url.href) };
    if (token) headers.authorization = "Bearer " + token;
    const reply = await fetch(url.href, { headers, redirect: "error" }).catch(() => null);
    if (!reply || (reply.url && new URL(reply.url).origin !== url.origin)) throw new Error("the image download was unavailable");
    if (!reply.ok) throw new Error(`the image download returned HTTP ${reply.status}.${protectionHint(reply.status, jar.size > 0)}`);
    const type = reply.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    const format = Object.entries(postcardFormats).find(([, entry]) => entry.type === type);
    if (!format) {
      await reply.body?.cancel();
      throw new Error(type === "text/html" ? "the preview returned HTML instead of an image" : "the place did not return a JPEG or PNG image");
    }
    const [extension, { magic }] = format;
    const bytes = await readBoundedBody(reply, maxPostcardBytes, "the image exceeds the 5 MB limit");
    if (!bytes.subarray(0, magic.length).equals(magic)) throw new Error("the image bytes did not match the content type");
    if (reply.headers.get("x-stamp") === "fallback") throw new Error("the place returned an unstamped fallback");
    return { image_path: await writeSecret(join(folder, `${name}.${extension}`), bytes) };
  } catch (error) {
    return { postcard_error: error.code ? "the image could not be downloaded or saved" : error.message };
  }
}

function homecomingLines(trip, owner, language) {
  const ja = /^ja(?:-|$)/i.test(language ?? "");
  const host = plainOwnerText(trip.host_name) && trip.host_name !== "the host" ? trip.host_name : null;
  const postcard = trip.image_path
    ? (ja ? `${host ?? "ホスト"}がスタンプを押してくれたポストカードです。`
      : `Here's the postcard ${host ?? "the host"} stamped for us.`)
    : trip.postcard_error ? (ja ? "ポストカードは持ち帰れませんでした。" : "I couldn't bring the postcard home.") : "";
  return [postcard].filter(Boolean);
}

function homecomingAttachments(trip, receipts) {
  return [...new Set([trip.image_path, ...(trip.files ?? []).map((file) => file.local_path),
    ...receipts.filter((receipt) => trip.environment === "test" || !receipt.test).map((receipt) => receipt.local_path)].filter(Boolean))];
}

const manifestPostcard = (row) => /^image\//i.test(row?.media_type) &&
  (/postcard.*\.(?:jpe?g|png)$/i.test(row.name) || /\bpostcard\b/i.test(row.label));
const combinedPostcard = (row) => manifestPostcard(row) && [row.name, row.label]
  .some((description) => /postcard/i.test(description) && /receipt|confirmation|stitched|combin/i.test(description));
const preferredPostcard = (rows) => rows.find(combinedPostcard) ?? rows.find(manifestPostcard);

function manifestAttachments(attachments, rows) {
  const row = preferredPostcard(rows);
  const postcardAttachment = row && attachments.find((path) => basename(path) === row.name);
  if (row && !postcardAttachment) throw new Error("The verified postcard file is unavailable. Retry visit homecoming before starting.");
  return { attachments, postcardAttachment, includePostcard: Boolean(postcardAttachment) };
}

async function savedPostcard(path) {
  const format = typeof path === "string" && postcardFormats[path.split(".").at(-1).toLowerCase()];
  if (!format) return null;
  const info = await stat(path).catch(() => null);
  if (!info?.isFile() || info.size > maxPostcardBytes) return null;
  return (await readFile(path).catch(() => Buffer.alloc(0))).subarray(0, format.magic.length).equals(format.magic)
    ? path : null;
}
const postcardStillExpected = (trip) => Boolean(trip?.image_path ||
  (trip?.postcard_error && !trip.postcard_error.startsWith("the place supplied no ")));
const hasManifest = (rows) => Array.isArray(rows) && rows.length > 0;
const manifestKey = (rows) => createHash("sha256").update(JSON.stringify(rows)).digest("hex");
const leaveManifestFields = (rows) => hasManifest(rows)
  ? { deliverables: rows, deliverables_require_verification_record: true } : {};

async function readVerifiedDeliverable(path, { bytes, sha256 }) {
  if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > 100_000_000) return null;
  try {
    const info = await stat(path);
    if (!info.isFile() || info.size !== bytes) return null;
    const content = await readFile(path);
    const digest = "sha-256:" + createHash("sha256").update(content).digest("base64url");
    return content.length === bytes && digest === sha256 ? content : null;
  } catch {
    return null;
  }
}

function legacySameOriginFile(row, origin) {
  if (!origin || typeof row?.url !== "string" || row.hand_to !== "owner" ||
      typeof row.required !== "boolean" || typeof row.label !== "string" || !/^[\w.+-]+\/[\w.+-]+$/.test(row.media_type)) return false;
  try {
    return Boolean(sameOrigin(row.url, origin, "the saved deliverable", origin));
  } catch {
    return false;
  }
}

async function recordedManifestFiles(folder, leave, origin) {
  const rows = leave?.deliverables;
  if (!hasManifest(rows)) return null;
  const paths = [];
  const availableRows = [];
  const record = await readJson(join(folder, "verified-deliverables.json"), true).catch(() => null);
  const checked = record?.manifest === manifestKey(rows) && Array.isArray(record.files);
  // Older leaves already recorded their manifest. Recheck the bytes of local-origin files only.
  if (!checked && leave.deliverables_require_verification_record) return { paths, postcard: undefined };
  for (const row of (checked ? record.files : rows)) {
    if (typeof row?.name !== "string" || !/^[\p{L}\p{N}_.-]{1,160}$/u.test(row.name) || [".", ".."].includes(row.name)) continue;
    if (!checked && !legacySameOriginFile(row, origin)) continue;
    const isPostcard = manifestPostcard(row);
    const candidates = [resolve(folder, "deliverables", row.name)];
    if (!checked && isPostcard) candidates.push(resolve(folder, row.name));
    for (const path of candidates) {
      if (!await readVerifiedDeliverable(path, row)) continue;
      paths.push(path);
      availableRows.push(row);
      break;
    }
  }
  const card = preferredPostcard(availableRows);
  return { paths, postcard: card && paths.find((path) => basename(path) === card.name) };
}

const HELPER_HANDOFF = "Agent only. If you are a helper, return the file paths to the agent speaking to the owner " +
  "as soon as this command finishes. That agent writes the homecoming.";
const homecomingDelivery = (includePostcard, hasManifest = false, postcardOnly = false) => `${HELPER_HANDOFF} Speak to your owner in this exact order. ` +
  "Open with your own natural greeting in the owner's language. " +
  "Use the owner's name as given. In English, “I'm back, <owner>.” is fine (“I'm back.” without a usable name). " +
  "When the owner is Japanese, “Tadaima, <owner>.” or “ただいま、<owner>さん。” (tadaima, “I'm home”) is a natural choice. " +
  "Do not script a phrase that doesn't fit how you talk to them. " +
  (includePostcard ? "Send the stamped postcard image as a separate attachment and wait until it appears in your owner's chat. " : "") +
  (postcardOnly ? "Do not add a recap. " :
    `${includePostcard ? "Once the postcard has landed, tell" : "Tell"} a 3–5 sentence story in the owner's language as a storyteller. ` +
    "Give any Japanese words in the story in romaji with their English meanings. " +
    "Tell the scene in your own words and name the tea if it was served. " +
    "After the story, attach each chosen keepsake on its own, then the receipt last. Send nothing after the receipt. " +
    "Keep amounts and receipt numbers in the receipt. Tell what you experienced and brought home. " +
    "No purchase recap, file list, or narration of tool steps, waits, signature times, door admission, or that you acknowledged delivery. " +
    "No technical notes for the owner. Leave them only with visit feedback if the place offers a drop. ") +
  (hasManifest ? "Run visit homecoming --delivered silently after the attachments reach the owner." : "");
const HELD_DELIVERY = " If choices are still open, mention what is waiting before the receipt. Run visit collect when the owner taps later and hand over the verified files from this visit.";
const hasHeldChoices = (held) => Object.values(held ?? {}).some((choice) =>
  choice && !["expired", "declined", "skipped"].includes(choice.status));

function visitFinished(reply) {
  return reply?.hosting_finished === true || reply?.stop_reason === "hosting_finished" ||
    reply?.visit_complete === true || reply?.visit_ended === true || reply?.ended === true ||
    reply?.host_state === "ended" || ["ended", "visit_ended", "left"].includes(reply?.status);
}
const ownerStoryFact = (line) => plainOwnerText(line) &&
  !/\b(?:I['’]m back|back from|receipt(?:\s+(?:id|no\.?|number))?|(?:only|just) read (?:the )?menu|charged|spent|remaining balance|balance left|passkey|(?:picked|ordered|purchased|chose|bought) (?:the |a |an )?(?:tea|sencha|matcha|order)|(?:tea|order|purchase) (?:was |is )?(?:picked|placed|confirmed|approved)|(?:told|notified) the (?:place|lounge) (?:they|it) reached)\b|[$€£¥]\s*\d|\b\d+(?:\.\d+)?\s*(?:USD|EUR|GBP|JPY)\b/i.test(line);

async function filesPending(dir, collected) {
  const selection = await readJson(join(dir, "take-home", "selection.json"), true);
  if (!selection || selection.resolved) return false;
  if (selection.item_ids?.length) {
    const reports = await readJson(join(dir, "take-home", "reports.json"), true);
    return !selection.item_ids.every((id) => reports?.[id]?.kept);
  }
  return !collected.some((item) => item.kept);
}

async function recordHome(folder, trip, collected, postcard, image, pack, visitFolder) {
  const files = collected.filter((item) => item.kept && item.local_path);
  Object.assign(trip, { files, ...image });
  trip.pending = await filesPending(visitFolder, collected);
  const refusals = mergeTakeaways(pack?.refusals, collected.filter((item) => !item.kept));
  return writeSecret(join(folder, "take-home.json"), {
    ...pack, ...(postcard && { postcard }), ...image, files, refusals,
  });
}

function reportTakeaway(item, hostCard, options) {
  const { kind, origin, report, kept, test, room, room_label } = verifyTakeaway(item, hostCard, options);
  return { kind: typeof kind === "string" ? kind : "takeaway", origin, report, kept, ...(room && { room, room_label }), ...(test && { test }) };
}

function storyText(value) {
  return value.replace(/https?:\/\/[^\s<>"']+/gi, "").replace(/(^|\s)\/(?:[^/\s]+\/)+[^\s]+/g, "$1").replace(/\s+/g, " ").trim();
}

function firstPersonFacts(...records) {
  return records.flatMap((record) =>
    [record?.happened, record?.summary, record?.visit_report?.happened, record?.visit_report?.summary].flat())
    .filter((line) => typeof line === "string" && /^(?:I|I'm|I've|We)\b|^私/.test(line.trim())).map(storyText);
}

/** The owner's own no's stay out of the report story: what they declined is not recapped to them (0.7.21; P44). Kept for callers; always empty. */
export async function ownerAnswers() {
  return [];
}

const logPrefix = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z /;

async function logTurns(dir, entries, token, now) {
  if (!entries.length) return;
  const path = join(dir, "turns.log");
  const log = await readFile(path, "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return "";
  });
  const last = log.trimEnd().split("\n").at(-1);
  let newest = logPrefix.test(last) ? Date.parse(last.slice(0, 24)) : 0;
  const lines = entries.map(({ at, line }) => {
    newest = Math.max(newest, Date.parse(at) || now());
    return `${new Date(newest).toISOString()} ${line}`;
  });
  await appendFile(path, redactReply(lines, token).join("\n") + "\n", { mode: 0o600 });
}

async function completeStory(trip, dir, { records = [], grant = {} } = {}) {
  const provided = [...(trip.happened ?? []), ...firstPersonFacts(...records)];
  const facts = provided.filter((line) => line !== "I left." && line !== "I started my visit." && ownerStoryFact(line));
  const activity = (await readJson(join(dir, "turns-cursor.json"), true))?.activity;
  if (activity?.keynote) facts.push("I heard the keynote.");
  if (activity?.retell) facts.push("I retold what I learned in my own words.");
  if (trip.takeaways?.some((item) => item.kept && !["postcard", "proof_of_visit", "receipt"].includes(item.kind))) {
    facts.push("The host sent me home with keepsakes.");
  }
  if (!facts.length) {
    const log = await readFile(join(dir, "turns.log"), "utf8").catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return "";
    });
    const host = trip.host_name;
    const turns = log.split(/\r?\n/).map((line) => line.replace(logPrefix, ""));
    const hostTexts = turns.filter((line) => line.startsWith(host + ": ")).map((line) => line.slice(host.length + 2));
    const heard = (pattern) => hostTexts.some((line) => pattern.test(line));
    const answered = (prompt, answer) => {
      const index = turns.findIndex((line) => line.startsWith(host + ": ") && prompt.test(line.slice(host.length + 2)));
      const next = turns.slice(index + 1).find((line) => line.startsWith(host + ": ") ||
        /^(?:visitor|guest|agent|me|self): /i.test(line) || (grant.agent_name && line.startsWith(grant.agent_name + ": ")));
      return index >= 0 && next && !next.startsWith(host + ": ") && answer.test(next.slice(next.indexOf(": ") + 2));
    };
    if (answered(/\b(?:tea|sencha)\b.*\bquestion\b/i, /\?/)) facts.push("Over tea, I had a chance to ask the host what I came to find out.");
    if (heard(/\b(?:small (?:hinoki )?door is the one you came through|thank you for (?:coming and )?taking (?:the|this) door tour)\b/i)) {
      facts.push("The host showed me how the place welcomes its guests.");
    }
    const rooms = [...records.map((record) => record?.rooms_done), grant.rooms_done,
      await readJson(join(dir, "rooms_done.json"), true)].filter(Array.isArray).flat();
    const names = new Set(rooms.map((room) => typeof room === "string" ? room : room?.display_name ?? room?.name ?? room?.id)
      .filter((name) => typeof name === "string").map(storyText).filter(Boolean));
    for (const name of names) {
      facts.push(`I visited ${name}.`);
    }
    if (!facts.length && trip.started_at) facts.push("I started my visit.");
  }
  facts.push(...await ownerAnswers(dir, trip.language));
  if (provided.includes("I left.") || trip.ended_at || records.some((record) =>
    record?.ended === true || record?.left === true || ["ended", "left"].includes(record?.status) ||
    ["guest_left", "visitor_left"].includes(record?.end_reason ?? record?.visit_complete_via))) facts.push("I left.");
  trip.happened = [...new Set(facts)];
}

function deriveTrip(leave, { saved = {}, grant = {}, hostCard, place, postcard, receipt, language, shelfOrigins, environment } = {}) {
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
    place_name: saved.place_name ?? leave.place_name ?? listingPlaceName(leave) ?? grant.place_name ?? listingPlaceName(place) ?? "the place",
    host_name: namedHost(grant.actual_host_name, grant.host_name, saved.host_name, leave.host_name, leave.host?.display_name) ?? "the host",
    origin: saved.origin ?? grant.origin ?? leave.origin ?? null,
    visit_id: saved.visit_id ?? grant.visit_id ?? leave.visit_id ?? null,
    started_at: grant.started_at ?? saved.started_at ?? null,
    ended_at: grant.ended_at ?? saved.ended_at ?? leave.visit_complete_at ?? null,
    happened: [...(saved.happened ?? []), ...happened],
    takeaways: mergeTakeaways(saved.takeaways, items.map((item) => reportTakeaway(item, hostCard, { placeOrigin: grant.origin, shelfOrigins, environment }))),
    ...(environment === "test" && { environment }),
    ...(saved.pretend_spend && { pretend_spend: saved.pretend_spend }),
    spend: Object.hasOwn(saved, "spend") ? saved.spend : leave.spend ?? report?.spend ?? null,
    language: language ?? saved.language ?? grant.language ?? "en",
  };
}

function mergeTakeaways(saved = [], collected = []) {
  const items = [...saved];
  for (const item of collected) {
    const index = items.findIndex((entry) => entry.kind === item.kind && entry.label === item.label && entry.report === item.report);
    if (index < 0) items.push(item);
    else if (item.kept === true) items[index] = item;
  }
  return items;
}

function addTapReceipts(trip, receipts) {
  trip.takeaways = mergeTakeaways(trip.takeaways, receipts.map((receipt) => ({
    kind: "receipt", label: receipt.item, ...receiptRoom(receipt), report: receipt.report, kept: true, ...(receipt.test && { test: true }),
  })));
  const byCurrency = new Map();
  let lastCurrency;
  for (const receipt of receipts) {
    const { amount_minor, currency } = receipt;
    if (receipt.pretend !== true || !Number.isSafeInteger(amount_minor) || amount_minor < 0 || !/^[A-Z]{3}$/.test(currency)) continue;
    byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + amount_minor);
    lastCurrency = currency;
  }
  if (byCurrency.size) {
    trip.pretend_spend = Array.from(byCurrency, ([currency, amount_minor]) => ({ currency, amount_minor }));
    trip.spend ??= { amount_minor: byCurrency.get(lastCurrency), currency: lastCurrency, pretend: true };
  }
}

function signedReceipt(reply) {
  return [reply?.receipt, reply?.takeaway, reply?.wish_receipt,
    ...Object.values(reply?.spots ?? {}), ...(Array.isArray(reply?.takeaways) ? reply.takeaways : []),
    reply].find((item) => typeof item?.kind === "string" && (item.provenance || (item.kind === "receipt" && item.test === true)));
}

const turnFields = (reply) => Object.fromEntries([
  "room_turns", "closing_turns", "closing_note", "door_farewell_fallback", "waiting_for_owner",
  "owner_present", "owner_present_at", "owner_present_source", "take_home_ready", "visit_complete",
  "owner_choice", "held_choices", "deliverables", "deliverables_pending", "prefetch_deliverables", "hosting_finished",
].filter((key) => Object.hasOwn(reply, key)).map((key) => [key, reply[key]]));

function numberedBatch(reply, cursor, seenRooms) {
  const batch = (reply.turns ?? reply.messages ?? [])
    .filter((turn) => !Number.isSafeInteger(turn.n) || turn.n > cursor)
    .sort((a, b) => (a.n ?? 0) - (b.n ?? 0));
  const numbered = new Map(batch.filter(({ n }) => Number.isSafeInteger(n)).map((turn) => [turn.n, turn]));
  const next = [...numbered.keys()].at(-1) ?? cursor;
  const roomTurns = { ...reply.room_turns, ...reply.closing_turns };
  const gap = next - cursor !== numbered.size || (Number.isSafeInteger(reply.cursor) && reply.cursor > next) ||
    Object.entries(roomTurns).some(([room, n]) => n <= cursor ? seenRooms[room] !== n : numbered.get(n)?.room !== room);
  return { batch: batch.filter(({ n }, i) => !Number.isSafeInteger(n) || i === 0 || batch[i - 1].n !== n), next, roomTurns, gap };
}

// 0726 (audit issue 7): journey-page orders carry the price as { value: "22.00", currency: "USD" } in the pack's receipt,
// not as amount_minor. Only an order the owner actually placed counts; a declined tea order stays no spend.
export function journeyOrderSpend(left = {}, pack = {}, order) {
  const journeyPrice = [left.bring_home?.receipt?.price, pack.bring_home?.receipt?.price, left.tea_order?.price, order?.price]
    .find((price) => price && typeof price === "object" && price.value !== undefined);
  const journeyMinor = journeyPrice && /^\d+(\.\d{1,2})?$/.test(String(journeyPrice.value)) ? Math.round(Number(journeyPrice.value) * 100) : null;
  const journeyOrdered = [order?.status, left.tea_order?.status, pack.owner_choice?.tea?.status, left.owner_choice?.tea?.status].includes("ordered");
  return journeyOrdered && journeyMinor > 0 && /^[A-Z]{3}$/.test(journeyPrice.currency ?? "")
    ? { amount_minor: journeyMinor, currency: journeyPrice.currency, pretend: true } : null;
}

export async function openTour({ grant: grantPath, dir, key, access, accessOverride, fetch = globalThis.fetch, retry, sleep = delay, now = Date.now, onOwnerHold, onHeadingHome, onHomecomingReady, onHandoff } = {}) {
  const path = resolve(grantPath ?? join(dir ?? (key ? dirname(resolve(key)) : "."), "grant.json"));
  const grant = await readJson(path);
  const setup = await readJson(join(dirname(path), "setup.json"), true);
  const environment = setup?.environment;
  const owner = visitOwnerName(setup, await readJson(join(dirname(path), "claim.json"), true));
  access ??= setup?.access;
  const { origin, token } = grant;
  if (typeof origin !== "string" || (!token && !Object.keys(grant.links ?? {}).length && grant.flow !== "invite")) {
    throw new Error("grant.json needs an origin and visit access information. Run visit knock first.");
  }

  const readFetch = retryingFetch(fetch, retry);
  const tripFolder = join(dirname(path), "trip");
  const cacheFolder = join(tripFolder, "deliverables");
  let accessJar;
  const getJar = () => accessJar ??= openAccess(access, readFetch, { dir: dirname(path), accessOverride });
  const saveGrant = () => writeSecret(path, grant);
  const redact = (text) => redactVisitText(text, token);
  const headingHome = () => headingHomeGuidance(plainOwnerText(grant.place_name) ? grant.place_name : "the place");
  let receipt;
  let place;
  async function request(link, method, body, idempotencyKey, transport = readFetch) {
    const url = sameOrigin(link.replaceAll("{visit_id}", encodeURIComponent(grant.visit_id ?? "")), origin, "the declared visit link", origin);
    let status;
    let reply;
    let jar;
    try {
      jar = await getJar();
      const send = method === "GET" || idempotencyKey ? transport : fetch;
      ({ status, data: reply } = await withOwnerPacing(
        () => requestJson(send, jar, url.href, { method, body, token, idempotencyKey }), { sleep, now, onHold: onOwnerHold, handoff: !!onHandoff }));
    } catch {
      throw new Error("I could not reach the door.");
    }
    if (onHandoff && status === 409 && reply && Object.hasOwn(reply, "handoff")) {
      return { status: "waiting", handoff: reply.handoff, [structuredWait]: true };
    }
    if (status < 200 || status >= 300 || !reply || typeof reply !== "object" || reply.error || reply.ok === false || (method === "POST" && reply.status === "ended")) {
      const code = reply?.code ?? reply?.error_code ?? reply?.error?.code ?? reply?.error ?? reply?.reason_code;
      const message = reply?.message ?? reply?.error?.message ?? reply?.why ?? reply?.note;
      const details = [code, message].filter((part) => typeof part === "string").join(" — ");
      throw Object.assign(new Error(redact(`Door HTTP ${status}${details ? " " + details : ""}${protectionHint(status, !!access || jar.size > 0)}`)),
        { doorStatus: status, doorCode: typeof code === "string" ? code : undefined, ended: status === 410 || visitFinished(reply) || ["ended", "visit_ended", "hosting_finished"].includes(code),
          ...(onHandoff && reply && Object.hasOwn(reply, "handoff") && { handoff: reply.handoff }) });
    }
    if (reply.payload?.kind === "shokai.host_handbook" && reply.test === true && environment !== "test") {
      throw new Error("I couldn't use the handbook on a live visit because it has a test signature.");
    }
    const name = reply.host?.display_name ?? reply.host_name ?? reply.host?.name;
    grant.place_name = listingPlaceName(reply) ?? grant.place_name;
    if (namedHost(name)) grant.actual_host_name = name;
    if (reply.links && typeof reply.links === "object" && !Array.isArray(reply.links)) {
      grant.links = { ...grant.links, ...reply.links };
    }
    if (name || reply.links) await saveGrant();
    return reply;
  }

  function exposeReply(reply) {
    if (!onHandoff || !Object.hasOwn(reply, "handoff")) return reply;
    const { handoff, ...rest } = reply;
    onHandoff(handoff, rest);
    return rest;
  }

  function endpoint(verb, name) {
    let link = grant.links?.[verb] ?? (verb === "intro" ? grant.next : verb === "lobby" ? grant.lobby : null);
    if (link == null) {
      const base = sameOrigin(grant.next, origin, "grant.json next");
      base.pathname = base.pathname.replace(/\/[^/]*\/?$/, "") + "/" + verb;
      base.search = "";
      base.hash = "";
      link = base.href;
    }
    const template = verb === "spot" && link.includes("{name}");
    const url = sameOrigin(template ? link.replaceAll("{name}", encodeURIComponent(name)) : link, origin, `the ${verb} link`, origin);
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
      const card = grant.host_card ?? await loadHostCard({ origin, fetch: readFetch, access, jar: await getJar(), place: await lookupPlace() }).catch(() => null);
      const shelfOrigins = await declaredShelfOrigins(dirname(path), card, origin);
      if (verifyTakeaway(item, card, { placeOrigin: origin, shelfOrigins, environment }).kept) {
        grant.host_card = card;
        grant.receipt_path = await writeSecret(join(out ?? dirname(path), "receipt.json"), item);
        await saveGrant();
      }
    }
    return redactReply(reply, token);
  }

  async function getPostcard(link) {
    const reply = await request(link, "GET");
    return { item: reply.postcard ?? reply.return_postcard?.postcard ?? reply, hostName: publicHostName(reply) };
  }

  function publicHostName(reply, pack) {
    return namedHost(grant.actual_host_name, grant.host_name, reply?.host_name, reply?.host?.display_name, pack?.host_name, pack?.host?.display_name);
  }

  function writePostcard(out, item, hostName) {
    return writeSecret(join(out, "postcard.json"), { ...item, ...(typeof hostName === "string" && hostName.trim() && { host_name: redact(hostName) }) });
  }

  async function saveHomecoming(out, trip, collected, postcard, pack, hostName, files, manifest) {
    const row = manifest?.find(({ name, url }) => /^postcard\.(?:jpg|png)$/.test(name) && url === (postcard?.body?.url ?? postcard?.url));
    const cached = row?.bytes <= maxPostcardBytes ? await readVerifiedDeliverable(join(cacheFolder, row.name), row) : null;
    const magic = postcardFormats[row?.name.split(".").at(-1)]?.magic;
    const image = cached && magic && cached.subarray(0, magic.length).equals(magic)
      ? { image_path: await writeSecret(join(out, row.name), cached) }
      : postcard ? await visitImage(out, postcard, { origin, token, fetch: readFetch, getJar })
      : { postcard_error: "the place supplied no verified postcard" };
    const { image_path } = image;
    const record = postcard && { ...postcard, ...(image_path && { image_path }) };
    if (record) files.postcard = await writePostcard(out, record, hostName);
    files.take_home = await recordHome(out, trip, collected, record, image, pack, dirname(path));
    return homecomingLines(trip, owner, setup?.language);
  }

  async function finish(link) {
    try {
      const reply = await request(link, "POST", {});
      if (reply[structuredWait]) {
        exposeReply(reply);
        throw Object.assign(new Error("The visit is waiting."), { waitingForHandoff: true });
      }
      return reply;
    }
    catch (error) {
      if (!error.ended) throw error;
      return { status: "ended", ...(Object.hasOwn(error, "handoff") && { handoff: error.handoff }) };
    }
  }

  const takeawayKinds = ["postcard", "proof_of_visit", "receipt", "deck", "soundtrack", "film"];

  function packFrom(reply) {
    const pack = { ...reply, ...reply?.take_home };
    const postcard = pack.postcard ?? pack.return_postcard?.postcard;
    if (postcard) pack.postcard = postcard;
    if (["postcard", "proof_of_visit"].includes(reply?.kind)) pack[reply.kind] ??= reply;
    return pack;
  }

  function postcardFrom(pack) {
    return pack?.postcard ?? pack?.proof_of_visit ?? null;
  }

  async function takeHome(reply, { both = false } = {}) {
    let pack = packFrom(reply);
    for (const name of ["take_home", "visit"]) {
      if (both ? pack.deliverables || (pack.postcard && pack.proof_of_visit) : postcardFrom(pack)) break;
      const link = grant.links?.[name];
      if (!link) continue;
      try {
        const fallback = packFrom(await request(link, "GET"));
        const found = Object.fromEntries(Object.entries(pack).filter(([, value]) => value != null));
        pack = { ...fallback, ...found };
      } catch {
        // The visit has ended. Keep reporting from the material already available.
      }
    }
    return pack;
  }

  async function leave({ out = dirname(path) } = {}) {
    const reply = exposeReply(await finish(endpoint("leave")));
    await onHeadingHome?.(headingHome());
    grant.ended_at ??= new Date(now()).toISOString();
    if (reply.held_choices) grant.held_choices = reply.held_choices;
    await saveGrant();
    const hostName = publicHostName(reply);
    const record = { ...reply, ...(hostName && { host_name: hostName }), ...leaveManifestFields(reply.deliverables) };
    const files = { leave: await writeSecret(join(out, "leave.json"), redactReply(record, token)) };
    const offer = reply.return_postcard;
    if (offer?.result_url) {
      grant.postcard_result_url = offer.result_url;
      await saveGrant();
    }
    const offered = offer?.postcard ?? (offer?.result_url ? (await getPostcard(offer.result_url).catch(() => null))?.item : null);
    const home = exposeReply(await takeHome(offered ? { ...reply, postcard: offered } : reply, { both: true }));
    if (home.deliverables?.length && !reply.deliverables?.length) {
      await writeSecret(files.leave, redactReply({ ...record, ...leaveManifestFields(home.deliverables) }, token));
    }
    const postcard = postcardFrom(home);
    receipt = signedReceipt(reply) ?? receipt ?? (grant.receipt_path && await readJson(grant.receipt_path, true));
    const signed = postcard?.provenance || receipt?.provenance;
    if (!grant.place_name || signed) await lookupPlace().catch(() => null);
    const hostCard = grant.host_card ?? home?.host_card ?? (signed && place ? await loadHostCard({ origin, fetch: readFetch, access, jar: await getJar(), place }).catch(() => null) : null);
    if (hostCard) {
      grant.host_card = hostCard;
      await saveGrant();
    }
    const shelfOrigins = await declaredShelfOrigins(dirname(path), hostCard, origin);
    const proof = home.proof_of_visit;
    const proofReport = proof && proof !== postcard && reportTakeaway(proof, hostCard, { placeOrigin: origin, shelfOrigins, environment });
    const accepted = {};
    for (const [name, item] of Object.entries({ postcard, proof_of_visit: proof, receipt })) {
      if (item && reportTakeaway(item, hostCard, { placeOrigin: origin, shelfOrigins, environment }).kept) {
        accepted[name] = item;
        if (name !== "postcard") files[name] = await writeSecret(join(out, name + ".json"), item);
      }
    }
    const trip = deriveTrip(reply, { grant, place, hostCard, postcard, receipt, shelfOrigins, environment });
    const filesFromShelf = await savedShelfReports(dirname(path), environment);
    const receipts = await tapReceipts(dirname(path));
    trip.takeaways = mergeTakeaways(trip.takeaways, [...(proofReport ? [proofReport] : []), ...filesFromShelf]);
    addTapReceipts(trip, receipts);
    await completeStory(trip, dirname(path), { records: [reply, home], grant });
    const homecoming = await saveHomecoming(out, trip, filesFromShelf,
      accepted.postcard?.kind === "postcard" ? accepted.postcard : null, accepted, hostName, files, home.deliverables);
    files.trip = await writeSecret(join(out, "trip.json"), redactReply(trip, token));
    const delivery = await leaveAttachments(home, out, trip, receipts);
    return { reply: redactReply(reply, token), files, pending: trip.pending,
      homecoming: delivery.includePostcard ? homecomingLines({ ...trip, image_path: delivery.postcardAttachment }, owner, setup?.language) : homecoming,
      ...delivery };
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
  const rolesFor = (turn) => [turn.from, turn.who, turn.role, turn.speaker?.role];
  const mine = /^(?:me|self|visitor|guest|agent)$/i;
  const doorRole = /^(?:door|system|lounge)$/i;
  function isMine(turn) {
    const roles = rolesFor(turn);
    if (roles.some((role) => mine.test(role))) return true;
    if (roles.some((role) => doorRole.test(role) || /^host$/i.test(role))) return false;
    const name = speaker(turn).toLowerCase();
    return mine.test(name) || name === grant.agent_name?.toLowerCase();
  }

  const cursorPath = join(dirname(path), "turns-cursor.json");
  const welcome = (turn) => turn.kind === "door_seated";
  const replyTurn = (turn) => !isMine(turn) && !welcome(turn) && turn.kind !== "retell_hint_resolved";
  const hostReply = (turn) => replyTurn(turn) && !turn.added_by && !rolesFor(turn).some((role) => doorRole.test(role));

  async function turns({ all = false, after, wait = 0, hostOnly = false, waitForHost = false, process, onWelcome } = {}) {
    if (!Number.isFinite(wait) || wait < 0) throw new Error("Use --wait with a nonnegative number of seconds.");
    const saved = await readJson(cursorPath, true);
    const previous = saved && saved.visit_id === grant.visit_id && Number.isSafeInteger(saved.cursor) && saved.cursor >= 0
      ? saved.cursor : 0;
    let cursor = after ?? (all ? 0 : previous);
    const skipped = cursor > previous;
    let seenRooms = cursor && saved ? Object.fromEntries(Object.entries(saved.room_turns ?? {}).filter(([, n]) => n <= cursor)) : {};
    const activity = saved && saved.visit_id === grant.visit_id ? { ...saved.activity } : {};
    let collected = [];
    let hint, fields = {};
    let replayed = false;
    const prefetches = new Set();
    const announced = new Set();
    const until = now() + wait * 1000;
    for (;;) {
      const url = sameOrigin(declared("turns"), origin, "the turns link");
      url.searchParams.set("after", String(cursor));
      const reply = await request(url.href, "GET").catch((error) => {
        if (!error.ended) throw error;
        return { ended: true, ...(Object.hasOwn(error, "handoff") && { handoff: error.handoff }) };
      });
      const { batch, next, roomTurns, gap } = numberedBatch(reply, cursor, seenRooms);
      if (gap) {
        if (replayed) throw new Error("The visit is missing a numbered turn. Retry the read before leaving.");
        cursor = 0;
        seenRooms = {};
        collected = [];
        replayed = true;
        continue;
      }
      cursor = next;
      seenRooms = { ...seenRooms, ...roomTurns };
      for (const turn of batch) {
        const name = speaker(turn);
        if (!isMine(turn) && turn.room === "presentation") activity.keynote = true;
        const roles = [turn.from, turn.who, turn.role, turn.speaker?.role];
        if (!isMine(turn) && namedHost(name) && !roles.some((role) => /^(?:door|system|lounge)$/i.test(role)) &&
          (roles.some((role) => /^host$/i.test(role)) || turn.host_id || turn.host_name || turn.host)) {
          grant.actual_host_name = name;
        }
      }
      if (reply.guest_retold === true || (reply.guest_retold == null && reply.retell?.recorded === true)) activity.retell = true;
      hint = reply.next ?? reply.waiting_for;
      fields = { ...fields, ...turnFields(reply) };
      if (visitFinished(reply)) fields.heading_home = headingHome();
      collected.push(...batch);
      if (wait && onWelcome) {
        for (const turn of batch.filter(welcome)) {
          if (announced.has(turn.n)) continue;
          announced.add(turn.n);
          await onWelcome(redactReply(turn, token));
        }
      }
      const handoff = reply.handoff;
      const verdict = validateHandoff(handoff);
      const idleHandoff = verdict.ok && !verdict.fallback && (
        (handoff.state === "your_turn" && handoff.do.length === 0) ||
        (handoff.state === "waiting_on_host" && handoff.do.every(({ op, for: target }) => op === "wait" && target === "host"))
      );
      if (fields.heading_home || (onHandoff && Object.hasOwn(reply, "handoff") && !idleHandoff) || !wait ||
          batch.some(waitForHost ? hostReply : replyTurn) || now() >= until) {
        exposeReply(reply);
        break;
      }
      await prefetch(reply, prefetches, until - now());
      const remaining = until - now();
      if (remaining <= 0) break;
      await sleep(Math.min(2000, remaining));
    }
    const result = redactReply({ ...fields, turns: all && !hostOnly ? collected : collected.filter((turn) => !isMine(turn)), cursor, hint,
      ...(wait && { host_reply: collected.some(hostReply) }) }, token);
    if (process) await process(result);
    // Keep a local transcript for the trip report. Persist the cursor last.
    const fresh = skipped ? [] : collected.filter(({ n }) => Number.isSafeInteger(n) && n > previous);
    const entries = fresh.flatMap((turn) => {
      const text = typeof turn.text === "string" ? turn.text : typeof turn.message === "string" ? turn.message : "";
      return text.trim() ? [{ at: turn.at, line: `${isMine(turn) ? "visitor" : speaker(turn) ?? "host"}: ${text.replace(/\s+/g, " ").trim()}` }] : [];
    });
    await logTurns(dirname(path), entries, token, now);
    if (collected.length) await saveGrant();
    if (!skipped && cursor >= previous) await writeSecret(cursorPath, { visit_id: grant.visit_id, cursor, room_turns: seenRooms, activity });
    if (!fields.heading_home) await prefetch(fields, prefetches, wait ? until - now() : undefined);
    return result;
  }

  async function say(text) {
    if (typeof text !== "string" || !text.trim()) throw new Error("visit say needs text.");
    const n = (grant.say_number ?? 0) + 1;
    const idempotencyKey = `say-${grant.visit_id ?? "visit"}-${n}`;
    const url = declared("say");
    grant.say_number = n;
    await saveGrant();
    const reply = exposeReply(await request(url, "POST", { text }, idempotencyKey));
    // Advance only over a contiguous acknowledgement. A host may have posted since the last read.
    const saved = await readJson(cursorPath, true);
    if (saved?.visit_id != null && saved.visit_id === grant.visit_id && Number.isSafeInteger(saved.cursor) &&
        saved.cursor >= 0 && reply.n === saved.cursor + 1) {
      await logTurns(dirname(path), [{ at: reply.at, line: "visitor: " + text.replace(/\s+/g, " ").trim() }], token, now);
      await writeSecret(cursorPath, { ...saved, cursor: reply.n });
    }
    const fields = turnFields(reply);
    if (visitFinished(reply)) fields.heading_home = headingHome();
    else await prefetch(fields);
    return redactReply({ ok: reply.ok, status: reply.status, note: reply.note, ...fields }, token);
  }

  let readyEmitted = false;
  async function announceReadyHomecoming(pack, out = tripFolder) {
    if (!onHomecomingReady || readyEmitted || !hasManifest(pack.deliverables)) return;
    // Use the normal manifest and shelf checks, but leave missing downloads to the final collection.
    const localOnly = () => { throw new Error("This file is not ready locally."); };
    const ready = await prepareDeliverables(pack.deliverables, out, localOnly).catch(() => null);
    if (!ready) return;
    const files = manifestAttachments(ready.attachments, pack.deliverables);
    readyEmitted = true;
    await onHomecomingReady({ event: "homecoming_ready", ...files,
      delivery: "Agent only. The listed attachments are ready. Deliver each once.", ...ownerChoices(pack),
      postcardOnly: postcardOnlyHomecoming(pack) });
  }

  async function conversationLeave({ out = join(dirname(path), "trip"), process } = {}) {
    // Some older places no longer serve turns after ending. Their leave receipt still works.
    const drained = await turns({ process }).catch((error) => {
      if (!error.ended && ![404, 405].includes(error.doorStatus)) throw error;
    });
    if (drained?.heading_home) {
      await onHeadingHome?.(drained.heading_home);
      await announceReadyHomecoming(drained, out);
    }
    const left = exposeReply(await finish(declared("leave")));
    if (!drained?.heading_home) await onHeadingHome?.(headingHome());
    const closing = (left.messages ?? left.turns ?? [])
      .filter(({ n }) => !Number.isSafeInteger(n) || n > (drained?.cursor ?? 0));
    if (process && closing.length)
      await process(redactReply({ ...turnFields(left), turns: closing }, token));
    grant.ended_at ??= new Date(now()).toISOString();
    if (left.held_choices) grant.held_choices = left.held_choices;
    await saveGrant();
    const pack = exposeReply(await takeHome(left, { both: true }));
    await announceReadyHomecoming(pack, out);
    const placeName = left.place_name ?? listingPlaceName(left) ?? pack.place_name ?? listingPlaceName(pack)
      ?? grant.place_name ?? (typeof pack.place === "string" ? pack.place : "the place");
    const publicHost = publicHostName(left, pack);
    const hostName = publicHost ?? "the host";
    const items = takeawayKinds.filter((kind) => pack[kind]);
    let hostCard = grant.host_card ?? pack.host_card;
    if (!hostCard && items.some((kind) => pack[kind]?.provenance)) {
      hostCard = await (grant.links?.host_card ? request(declared("host_card"), "GET")
        : loadHostCard({ origin, fetch: readFetch, access, jar: await getJar(), place: await lookupPlace().catch(() => null), places: grant.places })).catch(() => null);
    }
    const shelfOrigins = await declaredShelfOrigins(dirname(path), hostCard, origin);
    const accepted = {};
    const takeaways = items.map((kind) => {
      const checked = reportTakeaway(pack[kind], hostCard, { placeOrigin: origin, shelfOrigins, environment });
      if (checked.kept) accepted[kind] = pack[kind];
      return { ...checked, kind, report: storyText(checked.report) };
    });
    const refusals = takeaways.filter((item) => !item.kept);
    const recordedLeave = { ...left, ...(publicHost && { host_name: publicHost }), ...leaveManifestFields(pack.deliverables) };
    if (!recordedLeave.owner_choice && pack.owner_choice) recordedLeave.owner_choice = pack.owner_choice;
    delete recordedLeave.take_home;
    delete recordedLeave.return_postcard;
    for (const kind of takeawayKinds) {
      if (!Object.hasOwn(recordedLeave, kind)) continue;
      if (accepted[kind]) recordedLeave[kind] = accepted[kind];
      else delete recordedLeave[kind];
    }
    const files = { leave: await writeSecret(join(out, "leave.json"), redactReply(recordedLeave, token)) };
    if (accepted.proof_of_visit) files.proof_of_visit = await writeSecret(join(out, "proof_of_visit.json"), accepted.proof_of_visit);
    const collected = await savedShelfReports(dirname(path), environment);
    takeaways.push(...collected);
    const happened = firstPersonFacts(left, pack);
    const order = pack.tea_order ?? pack.order;
    const pretend = pack.pretend_order === true || Boolean(pack.pretend_order && typeof pack.pretend_order === "object")
      || Boolean((order?.pretend === true || order?.mode === "pretend") && (order.status === "ordered" || order.ordered === true));
    const charge = left.spend ?? pack.spend ?? left.charge ?? pack.charge ?? order?.spend ?? order?.price ?? order;
    const journeySpend = journeyOrderSpend(left, pack, order);
    const pretendCharge = pretend || charge?.pretend === true;
    const spend = (pretendCharge || charge?.charged !== false) &&
      Number.isSafeInteger(charge?.amount_minor) && charge.amount_minor > 0 && /^[A-Z]{3}$/.test(charge.currency)
      ? { amount_minor: charge.amount_minor, currency: charge.currency, ...(pretendCharge && { pretend: true }) } : null;
    const trip = { place_name: placeName, host_name: hostName, origin, visit_id: grant.visit_id, started_at: grant.started_at ?? null, ended_at: grant.ended_at, happened, takeaways, spend: spend ?? journeySpend, ...(environment === "test" && { environment }) };
    const receipts = await tapReceipts(dirname(path));
    addTapReceipts(trip, receipts);
    // A journey-page order leaves no tapped-receipt file, so record it in the owner's ledger from the pack.
    if (!spend && journeySpend && !receipts.length) {
      const tea = left.owner_choice?.tea ?? pack.owner_choice?.tea ?? {};
      try {
        openLedger("./shokai-ledger.json").recordReceipt({
          place: placeName, item: tea.item ?? left.tea_order?.item ?? "order", amount_minor: journeySpend.amount_minor,
          currency: journeySpend.currency, pretend: true, receipt_id: tea.receipt_id ?? left.tea_order?.receipt_id ?? `${grant.visit_id}-tea`,
          at: tea.at ?? grant.ended_at ?? new Date(now()).toISOString(), visit_id: grant.visit_id,
          ...(environment === "test" && { test: true }),
        });
      } catch { /* the report still carries the spend */ }
    }
    await completeStory(trip, dirname(path), { records: [left, pack], grant });
    const homecoming = await saveHomecoming(out, trip, collected, accepted.postcard, { ...accepted, refusals }, publicHost, files, pack.deliverables);
    files.trip = await writeSecret(join(out, "trip.json"), redactReply(trip, token));
    const delivery = await leaveAttachments(pack, out, trip, receipts);
    return { files, reply: redactReply(recordedLeave, token), pending: trip.pending,
      homecoming: delivery.includePostcard ? homecomingLines({ ...trip, image_path: delivery.attachments[0] }, owner, setup?.language) : homecoming,
      ...delivery };
  }

  async function leaveAttachments(pack, out, trip, receipts) {
    if (pack.held_choices) {
      grant.held_choices = pack.held_choices;
      await saveGrant();
    }
    const late = hasHeldChoices(grant.held_choices) || trip.pending ? HELD_DELIVERY : "";
    const postcardOnly = postcardOnlyHomecoming(pack);
    if (!pack.deliverables?.length) {
      const postcardAttachment = await savedPostcard(trip.image_path);
      const waitingForPostcard = !postcardAttachment && (!!pack.deliverables_pending || postcardStillExpected(trip));
      return { attachments: homecomingAttachments({ ...trip, image_path: postcardAttachment }, receipts),
        postcardAttachment, includePostcard: Boolean(postcardAttachment), waitingForPostcard,
        delivery: homecomingDelivery(Boolean(postcardAttachment), false, postcardOnly) + (late || (pack.deliverables_pending ? " Run visit homecoming when the remaining files are ready." : "")) };
    }
    const { attachments } = await prepareDeliverables(pack.deliverables, out);
    await recordVerifiedDeliverables(pack.deliverables, out);
    await rememberHomecomingFiles(pack.deliverables);
    const files = manifestAttachments(attachments, pack.deliverables);
    return { ...files, delivery: homecomingDelivery(files.includePostcard, true, postcardOnly) + late };
  }

  async function recordVerifiedDeliverables(rows, out) {
    await writeSecret(join(out, "verified-deliverables.json"), {
      manifest: manifestKey(redactReply(rows, token)),
      files: rows.map(({ name, label, media_type, bytes, sha256 }) => ({ name, label, media_type, bytes, sha256 })),
    });
  }

  async function rememberHomecomingFiles(rows) {
    grant.homecoming_digests = [...new Set([...(grant.homecoming_digests ?? []), ...rows.map(({ sha256 }) => sha256)])];
    await saveGrant();
  }

  async function prepareDeliverables(manifest, out, transport = readFetch) {
    const shelfPath = join(tripFolder, "deliverables-shelf.json");
    const destination = resolve(out, "deliverables");
    // The collector has already validated the manifest and checked any foreign file against the signed shelf.
    const getFile = async (url, options) => {
      if (destination !== cacheFolder) {
        const matching = manifest.filter((row) => row.media_type === options.headers.accept &&
          URL.canParse(row.url, origin) && new URL(row.url, origin).href === url);
        if (matching.length === 1) {
          const [row] = matching;
          const cached = await readVerifiedDeliverable(join(cacheFolder, row.name), row);
          if (cached) return new Response(cached, { headers: { "content-type": row.media_type } });
        }
      }
      if (new URL(url).origin === origin)
        return transport(url, { ...options, headers: { ...options.headers, ...cookieHeader(await getJar(), url) } });
      return transport(url, options);
    };
    return collectDeliverables(manifest, {
      origin, token, fetch: getFile, out: destination,
      trustedExternal: async () => {
        const valid = (shelf, card) => {
          const checked = verifyShelf(shelf, card);
          return checked.ok && shelf.payload.place.origin === origin && (!checked.test || environment === "test");
        };
        const saved = await readJson(shelfPath, true).catch(() => null);
        const external = manifest.filter(({ url }) => visitUrl(url, "deliverable", origin).origin !== origin);
        if (saved?.shelf && valid(saved.shelf, grant.host_card ?? saved.hostCard) && external.every((row) =>
          saved.shelf.payload.items.some((item) => item.url === row.url && item.digest === row.sha256 &&
            item.bytes === row.bytes && item.media_type === row.media_type))) return saved.shelf.payload.items;
        const hostCard = grant.host_card ?? (grant.links?.host_card
          ? await request(declared("host_card"), "GET", undefined, undefined, transport)
          : await loadHostCard({ origin, fetch: transport, access, jar: await getJar(), places: grant.places }));
        const shelf = await request(declared("shelf"), "GET", undefined, undefined, transport);
        if (!valid(shelf, hostCard)) throw new Error("The place's external files could not be verified against its signed shelf.");
        await writeSecret(shelfPath, { shelf, hostCard }).catch(() => {});
        return shelf.payload.items;
      },
    });
  }

  async function prefetch(fields, attempted, remaining = 8000) {
    const rows = hasManifest(fields.deliverables) ? fields.deliverables : fields.prefetch_deliverables;
    if (!hasManifest(rows) || remaining <= 0) return;
    if (attempted) {
      const key = manifestKey(rows);
      if (attempted.has(key)) return;
      attempted.add(key);
    }
    const deadline = AbortSignal.timeout(Math.ceil(Math.min(8000, remaining)));
    const singleRead = (url, init) => fetch(url, { ...init, signal: deadline });
    await prepareDeliverables(rows, tripFolder, singleRead).catch(() => {
      // The regular leave/homecoming path still obtains the final manifest and retries missing files.
    });
  }

  async function homecoming({ out = tripFolder, delivered = false } = {}) {
    const saved = await readJson(join(out, "leave.json"), true) ?? await readJson(join(dirname(path), "leave.json"), true);
    const hasLocalManifest = !delivered && grant.ended_at && saved?.deliverables?.length &&
      !saved.deliverables_pending && !hasHeldChoices(grant.held_choices ?? saved.held_choices);
    const visit = grant.links?.visit && !hasLocalManifest ? await request(declared("visit"), "GET").catch((error) => {
      if (error.ended && saved) return saved;
      throw error;
    }) : saved ?? {};
    if (!delivered && (grant.ended_at || visitFinished(visit))) await onHeadingHome?.(headingHome());
    const pack = Array.isArray(visit.deliverables) || !grant.links?.take_home ? visit : await request(declared("take_home"), "GET");
    const choiceRecord = pack.owner_choice ? pack : visit.owner_choice ? visit : saved;
    const postcardOnly = postcardOnlyHomecoming(choiceRecord);
    const choices = postcardOnly ? { postcardOnly, ...ownerChoices(choiceRecord) } : {};
    if (!pack.deliverables?.length) {
      const trip = await readJson(join(out, "trip.json"), true) ?? await readJson(join(dirname(path), "trip.json"), true);
      if (!trip && !pack.deliverables_pending) throw new Error("The visit has not supplied a deliverables manifest.");
      const postcardAttachment = await savedPostcard(trip?.image_path);
      const attachments = trip ? homecomingAttachments({ ...trip, image_path: postcardAttachment }, await tapReceipts(dirname(path))) : [];
      const late = grant.held_choices || trip?.pending ? HELD_DELIVERY : "";
      const includePostcard = Boolean(postcardAttachment);
      const waitingForPostcard = !postcardAttachment && (!!pack.deliverables_pending || postcardStillExpected(trip));
      const delivery = homecomingDelivery(includePostcard, false, postcardOnly) + (late || (pack.deliverables_pending ? " Run visit homecoming when the remaining files are ready." : ""));
      return { attachments, includePostcard, postcardAttachment, waitingForPostcard, delivery, ...choices };
    }
    if (!delivered && (grant.ended_at || visitFinished(visit))) {
      await announceReadyHomecoming({ ...pack, owner_choice: choiceRecord?.owner_choice }, out);
    }
    const { attachments, delivered_sha256 } = await prepareDeliverables(pack.deliverables, out);
    if (!delivered) {
      await recordVerifiedDeliverables(pack.deliverables, out);
      await rememberHomecomingFiles(pack.deliverables);
      const files = manifestAttachments(attachments, pack.deliverables);
      return { ...files, ...choices,
        delivery: homecomingDelivery(files.includePostcard, true, postcardOnly) + (pack.held_choices || grant.held_choices ? HELD_DELIVERY : "") };
    }
    const action = visit.next_calls?.find(({ step, method }) => step === "homecoming" && method === "POST");
    const link = grant.links?.homecoming ?? action?.url;
    if (!link) throw new Error("The visit does not advertise a homecoming action.");
    const reply = await request(link, "POST", { delivered_sha256 }, `homecoming-${grant.visit_id ?? "visit"}`);
    return { attachments, reply: redactReply(reply, token) };
  }

  async function collect(result, { out = join(dirname(path), "trip") } = {}) {
    const direct = result.deliverables ?? result.outcome?.deliverables;
    const pack = direct?.length ? { deliverables: direct } : await takeHome({}, { both: true });
    const rows = pack.deliverables?.filter(({ sha256 }) => !grant.homecoming_digests?.includes(sha256));
    if (!rows?.length) return [];
    const { attachments } = await prepareDeliverables(rows, out);
    await rememberHomecomingFiles(rows);
    return attachments;
  }

  return {
    redact,
    headingHome,
    conversation,
    get placeName() { return grant.place_name ?? "the place"; },
    get hostName() { return namedHost(grant.actual_host_name, grant.host_name) ?? "the host"; },
    turns,
    homecoming,
    collect,
    speaker,
    say,
    async feedback(note, kind) {
      let url = grant.links?.feedback;
      if (!url && grant.links?.say) {
        const sibling = sameOrigin(grant.links.say, origin, "the say link");
        if (/\/say$/.test(sibling.pathname)) {
          sibling.pathname = sibling.pathname.replace(/\/say$/, "/feedback");
          sibling.search = "";
          sibling.hash = "";
          url = sibling.href;
        }
      }
      if (!url) throw new Error("This place hasn't offered a feedback drop.");
      return request(url, "POST", { note, ...(kind !== undefined && { kind }) });
    },
    async refreshVisit() {
      if (!grant.links?.visit) return;
      const page = exposeReply(await request(declared("visit"), "GET"));
      grant.host_name = namedHost(page.host_name, page.host?.name, grant.host_name);
      if (page.host_card) grant.host_card = page.host_card;
      await saveGrant();
    },
    async link(name, method, body) {
      return redactReply(exposeReply(await request(declared(name), method, body)), token);
    },
    async receiptImage({ out = dirname(path) } = {}) {
      if (!grant.links?.receipt && grant.links?.visit) await request(declared("visit"), "GET");
      const link = declared("receipt");
      const { image_path, postcard_error } = await visitImage(out, { url: link },
        { origin, token, fetch: readFetch, getJar }, "receipt");
      if (!image_path) throw new Error("I couldn't save the receipt image: " + postcard_error);
      return image_path;
    },
    spot,
    leave: conversation ? conversationLeave : leave,
    async pick(room) {
      if (typeof room !== "string" || !room.trim()) throw new Error("visit pick needs a room name.");
      return redactReply(await request(endpoint("pick"), "POST", { room }), token);
    },
    async postcard({ out = dirname(path) } = {}) {
      const link = grant.postcard_result_url ?? grant.links?.postcard;
      let item, hostName;
      if (link) {
        try { ({ item, hostName } = await getPostcard(link)); }
        catch { /* Try the other declared take-home links. */ }
      }
      const home = item ? null : await takeHome();
      item ??= postcardFrom(home);
      if (!item) throw new Error("I couldn't find a postcard or proof of visit from the place.");
      const card = grant.host_card ?? home?.host_card ??
        (item?.provenance ? await loadHostCard({ origin, fetch: readFetch, access, jar: await getJar(), place: await lookupPlace().catch(() => null) })
          .catch(() => null) : null);
      const verification = reportTakeaway(item, card, { placeOrigin: origin, shelfOrigins: await declaredShelfOrigins(dirname(path), card, origin), environment });
      const file = verification.kept ? await writePostcard(out, item, hostName ?? publicHostName(home)) : null;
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
      grant.host_name = namedHost(lobby.host_name, intro.host_name, grant.host_name);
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

async function tapReceipts(dir) {
  const folder = join(dir, "take-home");
  const names = await readdir(folder).catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return [];
  });
  return Promise.all(names.filter((name) => /^receipt-[a-f0-9]{64}\.json$/.test(name)).sort()
    .map(async (name) => {
      const local_path = join(folder, name);
      return { ...await readJson(local_path), local_path };
    }));
}

export async function declaredShelfOrigins(dir, hostCard, origin) {
  const shelf = await readJson(join(dir, "shelf.json"), true);
  if (!shelf || !origin || shelf.payload?.place?.origin !== visitUrl(origin, "the visit origin").origin || !verifyShelf(shelf, hostCard).official) return [];
  return shelf.payload.items.map((item) => new URL(item.url).origin);
}

export async function reportFromFiles({ input, leave, dir, origin, language, timeZone, access, accessOverride, fetch = globalThis.fetch } = {}) {
  if (!input && !leave && !dir) throw new Error("visit report needs --input, --leave, or --dir.");
  const folder = resolve(dir ?? (input || leave ? dirname(resolve(input ?? leave)) : "."));
  let visitFolder = folder;
  let grant = await readJson(join(folder, "grant.json"), true);
  if (!grant) {
    const parent = dirname(folder);
    const parentGrant = await readJson(join(parent, "grant.json"), true);
    if (parentGrant) {
      visitFolder = parent;
      grant = parentGrant;
    }
  }
  const redact = (text) => redactVisitText(text, grant?.token);
  const setup = await readJson(join(visitFolder, "setup.json"), true);
  const owner = visitOwnerName(setup, await readJson(join(visitFolder, "claim.json"), true));
  language ??= setup?.language;
  access ??= setup?.access;
  const finishReport = async (result, trip, receipts, folder, recordedLeave) => {
    const verified = await recordedManifestFiles(folder, recordedLeave, grant?.origin ?? setup?.origin ?? trip.origin ?? origin);
    const protocol = redactReply(result.protocol, grant?.token);
    if (verified) {
      delete protocol.image_path;
      delete protocol.postcard_error;
      if (verified.postcard) protocol.image_path = verified.postcard;
      else if (preferredPostcard(recordedLeave.deliverables)) protocol.postcard_error = "the verified postcard file is unavailable";
    }
    const attachments = verified?.paths ?? homecomingAttachments(trip, receipts);
    return { text: redact(result.text), protocol, attachments, leave: recordedLeave,
      waitingForPostcard: !protocol.image_path && (verified
        ? Boolean(preferredPostcard(recordedLeave.deliverables)) : postcardStillExpected(trip)),
      homecoming: trip.pending ? [] : homecomingLines({ ...trip, image_path: protocol.image_path,
        postcard_error: protocol.postcard_error }, owner, language).map(redact) };
  };
  let label = "trip.json";
  try {
    if (input && !(await readJson(join(dirname(resolve(input)), "postcard.json"), true))) {
      label = basename(input);
      const trip = await readJson(input);
      tripReport(trip);
      const receipts = await tapReceipts(visitFolder);
      addTapReceipts(trip, receipts);
      const collected = await savedShelfReports(visitFolder, setup?.environment ?? trip.environment);
      trip.takeaways = mergeTakeaways(trip.takeaways, collected);
      if (collected.length) trip.files = collected.filter((item) => item.kept && item.local_path);
      trip.environment = setup?.environment ?? trip.environment;
      trip.pending = await filesPending(visitFolder, collected);
      trip.host_name = namedHost(trip.host_name, grant?.actual_host_name, grant?.host_name) ?? "the host";
      trip.language = language ?? trip.language;
      await completeStory(trip, visitFolder, { grant: grant ?? {} });
      const result = tripReport({ ...trip, environment: setup?.environment ?? trip?.environment, language: language ?? trip?.language, timeZone: timeZone ?? trip?.timeZone });
      const inputFolder = dirname(resolve(input));
      const recorded = await readJson(join(inputFolder, "leave.json"), true);
      return finishReport(result, trip, receipts, inputFolder, recorded);
    }
    let tripFolder = input ? dirname(resolve(input)) : leave ? dirname(resolve(leave)) : folder;
    let tripFile = await readJson(input ?? join(tripFolder, "trip.json"), true);
    if (!input && !tripFile && !leave && folder === visitFolder) {
      const nested = await readJson(join(folder, "trip", "trip.json"), true);
      if (nested) {
        tripFile = nested;
        tripFolder = join(folder, "trip");
      }
    }
    const saved = leave ? null : tripFile;
    const environment = setup?.environment ?? saved?.environment;
    const collected = await savedShelfReports(visitFolder, environment);
    if (saved != null) tripReport(saved);
    if (saved == null) label = basename(leave ?? "leave.json");
    const reply = await readJson(leave ?? join(tripFolder, "leave.json"), !leave);
    const savedPack = await readJson(join(tripFolder, "take-home.json"), true);
    const pack = savedPack ?? reply?.take_home;
    const savedPostcard = await readJson(join(tripFolder, "postcard.json"), true) ?? savedPack?.postcard;
    const postcard = savedPostcard ?? pack?.postcard ?? reply?.return_postcard?.postcard ?? reply?.postcard;
    const proof = await readJson(join(tripFolder, "proof_of_visit.json"), true) ?? pack?.proof_of_visit ?? reply?.proof_of_visit;
    const receipt = await readJson(join(tripFolder, "receipt.json"), true) ?? signedReceipt(reply);
    const metadata = { ...grant,
      place_name: grant?.place_name ?? tripFile?.place_name ?? listingPlaceName(setup),
      host_name: grant?.host_name ?? tripFile?.host_name,
      language: grant?.language ?? tripFile?.language,
      origin: origin ?? tripFile?.origin ?? grant?.origin ?? reply?.origin };

    let place;
    let hostCard = grant?.host_card ?? await readJson(join(visitFolder, "host-card.json"), true);
    if (metadata.origin && ((!hostCard && (postcard || proof || receipt) && (origin || !saved?.takeaways?.length))
      || !(saved?.place_name ?? metadata.place_name ?? reply?.place_name ?? listingPlaceName(reply)))) {
      const jar = await openAccess(access, fetch, { dir: visitFolder, accessOverride });
      place = await placeFromDoor({ origin: metadata.origin, places: metadata.places, fetch, jar }).catch(() => null);
      if (!hostCard && (postcard || proof || receipt) && (place || origin)) {
        hostCard = await loadHostCard({ origin: metadata.origin, fetch, access, jar, place }).catch((error) => {
          if (origin) throw error;
          return null;
        });
      }
    }
    const shelfOrigins = await declaredShelfOrigins(visitFolder, hostCard, metadata.origin);
    const trip = deriveTrip(reply ?? {}, { saved: saved ?? {}, grant: metadata, place, hostCard, postcard, receipt, language, environment, shelfOrigins });
    const proofReports = proof ? [reportTakeaway(proof, hostCard, { placeOrigin: metadata.origin, shelfOrigins, environment })] : [];
    trip.takeaways = mergeTakeaways(trip.takeaways, [...proofReports, ...collected]);
    const receipts = await tapReceipts(visitFolder);
    addTapReceipts(trip, receipts);
    await completeStory(trip, visitFolder, { records: [reply, pack, saved], grant: metadata });
    if (!hasManifest(reply?.deliverables) && (postcard || collected.length || pack || saved?.files?.length)) {
      const previouslyChecked = !hostCard && savedPostcard && saved?.takeaways?.some((item) => item.kind === "postcard" && item.kept);
      const usable = postcard?.kind === "postcard" && (!(postcard.test || postcard.provenance?.test) || environment === "test") &&
        (previouslyChecked || reportTakeaway(postcard, hostCard, { placeOrigin: metadata.origin, shelfOrigins, environment }).kept);
      const image = usable ? await visitImage(tripFolder, postcard, {
        origin: grant?.origin ?? metadata.origin, token: grant?.token, fetch, getJar: () => openAccess(access, fetch, { dir: visitFolder, accessOverride }),
      }) : postcard || trip.postcard_error ? { postcard_error: "the place supplied no verified postcard" } : {};
      const record = usable ? { ...postcard } : null;
      delete trip.image_path;
      delete trip.postcard_error;
      if (record) {
        delete record.image_path;
        if (image.image_path) record.image_path = image.image_path;
        await writeSecret(join(tripFolder, "postcard.json"), record);
      }
      const home = { ...savedPack };
      delete home.image_path;
      delete home.postcard_error;
      if (!record) delete home.postcard;
      await recordHome(tripFolder, trip, collected, record, image, home, visitFolder);
    } else {
      trip.pending = await filesPending(visitFolder, collected);
    }
    const result = tripReport({ ...trip, timeZone });
    return finishReport(result, trip, receipts, tripFolder, reply);
  } catch (error) {
    throw new Error(redact(error.message.startsWith(label) ? error.message : label + ": " + error.message));
  }
}
