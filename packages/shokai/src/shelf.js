import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { digestOf, generateRepresentativeKey, sign, verifySigned } from "./index.js";
import { openLedger } from "./ledger.js";
import { retryingFetch } from "./retry.js";
import { checkTap, tapExpiryLine } from "./toolkit.js";
import { cookieHeader, openAccess, requestJson, writeSecret } from "./visit.js";
import { loadHostCard } from "./tour.js";

const digestBytes = (bytes) => "sha-256:" + createHash("sha256").update(bytes).digest("base64url");
const safeId = (id) => typeof id === "string" && id !== "." && id !== ".." && /^[\p{L}\p{N}_.-]+$/u.test(id);
const json = async (path) => JSON.parse(await readFile(path, "utf8"));
async function optional(path) {
  try { return await json(path); } catch (error) { if (error.code !== "ENOENT") throw error; }
}
function https(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Use an HTTPS address.");
  return url;
}

export function verifyShelf(signedShelf, hostCard, { now = new Date() } = {}) {
  const test = signedShelf?.test === true;
  const shelf = signedShelf?.payload;
  const reasons = [];
  const card = hostCard?.payload ?? hostCard;
  const principal = card?.principal?.principal_id ?? card?.principal_id;
  const result = () => ({ ok: !reasons.length, test, official: !test && !reasons.length, items: Array.isArray(shelf?.items) ? shelf.items : [], reasons });
  try {
    if (shelf?.kind !== "shokai.shelf" || shelf.version !== 1 || !Array.isArray(shelf.items) ||
        typeof shelf.place?.display_name !== "string" || !shelf.place.display_name.trim() || https(shelf.place.origin).origin !== shelf.place.origin ||
        !Number.isFinite(Date.parse(shelf.issued_at))) throw new Error();
    const ids = new Set();
    for (const item of shelf.items) {
      if (!safeId(item.id) || ids.has(item.id) || ![item.label, item.kind, item.media_type].every((value) => typeof value === "string" && value.trim()) ||
          !Number.isSafeInteger(item.bytes) || item.bytes < 0 || !/^sha-256:[\w-]{43}$/.test(item.digest)) throw new Error();
      https(item.url);
      ids.add(item.id);
    }
  } catch {
    reasons.push("invalid shelf");
    return result();
  }
  if (shelf.expires_at != null && !(Date.parse(shelf.expires_at) > new Date(now).getTime())) reasons.push("the list expired");
  try {
    if (!test && card?.host?.place?.entry && new URL(card.host.place.entry).origin !== shelf.place.origin) reasons.push("the place address does not match");
    if ((!test && !principal) || !verifySigned(signedShelf, test ? {} : {
      expectSigner: principal, rpId: card?.owner_binding?.rp_id,
    }).ok) reasons.push("signature could not be verified");
  } catch {
    reasons.push("signature could not be verified");
  }
  return result();
}

const formats = {
  ".pdf": ["pamphlet", "application/pdf"], ".txt": ["pamphlet", "text/plain"],
  ".mp3": ["soundtrack", "audio/mpeg"], ".wav": ["soundtrack", "audio/wav"],
  ".mp4": ["film", "video/mp4"], ".webm": ["film", "video/webm"],
  ".png": ["image", "image/png"], ".jpg": ["image", "image/jpeg"], ".jpeg": ["image", "image/jpeg"],
  ".webp": ["image", "image/webp"], ".gif": ["image", "image/gif"], ".glb": ["model", "model/gltf-binary"],
};
export async function hostShelf(flags, out, now = Date.now) {
  if (flags._[0] === "test-sign") {
    if (!flags.in || !flags.out) throw new Error("Use --in and --out.");
    const input = await json(flags.in);
    const payload = input.payload ?? input;
    await writeSecret(flags.out, { ...sign(payload, generateRepresentativeKey()), test: true });
    out("I used a test signature.");
    return 0;
  }
  if (flags._[0] !== "build" || !flags.files || !flags.place || !flags.origin || !flags.base_url) {
    throw new Error("Use host shelf build with --files, --base-url, --place and --origin.");
  }
  const base = https(flags.base_url);
  base.pathname = base.pathname.replace(/\/?$/, "/");
  const items = [];
  for (const file of (await readdir(flags.files, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!file.isFile()) continue;
    const id = file.name;
    if (!safeId(id)) throw new Error("Use file names containing letters, numbers, periods, hyphens or underscores.");
    const bytes = await readFile(join(flags.files, id));
    const [kind, media_type] = formats[extname(id).toLowerCase()] ?? ["file", "application/octet-stream"];
    items.push({ id, label: id, kind, media_type, bytes: bytes.length, digest: digestBytes(bytes), url: new URL(encodeURIComponent(id), base).href });
  }
  const payload = { kind: "shokai.shelf", version: 1, place: { display_name: flags.place, origin: https(flags.origin).origin },
    items, issued_at: new Date(now()).toISOString() };
  out(await writeSecret(flags.out ?? "shelf.json", { payload, payload_digest: digestOf(payload) }));
  return 0;
}

export async function visitShelf(command, flags, options, out) {
  const dir = options.dir ?? ".";
  const grant = await optional(flags.grant ?? join(dir, "grant.json")) ?? {};
  const claim = await optional(join(dir, "claim.json")) ?? {};
  const setup = await optional(join(dir, "setup.json")) ?? {};
  const origin = new URL(grant.origin ?? setup.origin ?? options.origin).origin;
  const name = grant.place_name ?? setup.place?.display_name ?? "the place";
  const ja = options.language === "ja";
  const fetch = retryingFetch(options.fetch ?? globalThis.fetch, options.retry);
  const jar = await openAccess(options.access, fetch);
  const localUrl = (value) => {
    if (typeof value !== "string" || !value) throw new Error(`I couldn’t find that link from ${name}.`);
    const visitId = grant.visit_id ?? claim.visit_id;
    const link = visitId ? value.replaceAll("{visit_id}", encodeURIComponent(visitId)) : value;
    const url = new URL(link, origin);
    if (url.origin !== origin || url.username || url.password) throw new Error("a link to another site");
    return url.href;
  };
  async function request(link, method, body) {
    const result = await requestJson(method === "POST" ? options.fetch ?? globalThis.fetch : fetch, jar, localUrl(link),
      { method, body, token: grant.token });
    if (result.status < 200 || result.status >= 300 || !result.data) throw new Error(`I couldn't get a response from ${name} (HTTP ${result.status}).`);
    return result.data;
  }
  const shelfPath = join(dir, "shelf.json");
  const signed = command === "shelf"
    ? await request(grant.links?.shelf ?? claim.links?.shelf ?? claim.shelf, "GET")
    : await json(shelfPath);
  const card = grant.host_card ?? claim.host_card ?? await optional(join(dir, "host-card.json"))
    ?? await loadHostCard({ origin, fetch, access: options.access, places: grant.places ?? setup.places });
  const verified = verifyShelf(signed, card, { now: options.now?.() });
  if (signed.payload?.place?.origin !== origin) {
    verified.ok = verified.official = false;
    verified.reasons.push("the place address does not match");
  }
  const place = signed.payload?.place?.display_name ?? name;
  const describe = (item) => ja ? `${item.label}（${item.kind}、${item.bytes}バイト）` :
    `${item.label} (${item.kind}, ${item.bytes} ${item.bytes === 1 ? "byte" : "bytes"})`;
  const official = `official material from ${place}, signed by its owner`;
  if (command === "shelf") {
    await writeSecret(shelfPath, signed);
    const verdict = verified.test ? "test signature" : verified.official ? official : "not official";
    if (!verified.reasons.includes("invalid shelf")) for (const item of verified.items) out(`${describe(item)} — ${verdict}`);
    if (!verified.ok || !verified.items.length) out([place, verdict, ...verified.reasons].join(" — "));
    return verified.ok ? 0 : 1;
  }
  if (!verified.official && !verified.test && verified.items.some((item) => {
    try { return new URL(item.url).origin !== origin; } catch { return false; }
  })) throw new Error(`I found a link to another site on the unverified list from ${name}.`);
  if (!verified.official) throw new Error(`${place}: ${verified.test ? "test signature" : "not official"} (${verified.reasons.join(", ") || "preview only"}).`);
  const ledger = openLedger(flags.ledger ?? "shokai-ledger.json");
  const pendingPath = join(dir, "take-home", "selection.json");
  const shelf_digest = signed.payload_digest;
  const standing = (item) => ledger.hasStanding(origin, item.kind, { size: item.bytes });
  const already = (item) => out(ja ? `${place}の${item.label}はすでにお持ちです。` : `I checked ${item.label} from ${place}. You already have this.`);
  if (!flags.collect) {
    const ids = flags.all ? verified.items.map(({ id }) => id) : [...new Set(flags._)];
    const selected = ids.map((id) => verified.items.find((item) => item.id === id));
    if (!ids.length || selected.some((item) => !item)) throw new Error("Choose items from the list by ID, or use --all.");
    const items = selected.filter((item) => {
      if (!ledger.hasBroughtHome(item.digest)) return true;
      already(item);
      return false;
    });
    if (!items.length) return 0;
    const item_ids = items.map(({ id }) => id);
    const tap = items.every(standing) ? null : await request(grant.links?.take_home_tap ?? claim.links?.take_home_tap, "POST", { shelf_digest, item_ids });
    if (tap && (!tap.owner_url || !tap.result_url)) throw new Error(`I couldn't get a confirmation link from ${place}.`);
    await writeSecret(pendingPath, { shelf_digest, item_ids, result_url: tap ? localUrl(tap.result_url) : null });
    if (tap) out("SEND THIS TO YOUR OWNER NOW");
    out(ja ? `${place}から${items.map(describe).join("、")}を持ち帰りたいです。${tap ? "リンクを開いて確認してください。" : "持ち帰る準備ができました。"}` :
      `I ${tap ? "need your tap to bring home" : "can bring home"} ${items.map(describe).join(", ")} from ${place}.`);
    if (tap) {
      const expiry = tapExpiryLine(tap.expires_at, options);
      if (expiry) out(expiry);
      out(tap.owner_url);
    }
    return 0;
  }
  const pending = await optional(pendingPath);
  if (!pending) throw new Error(`Choose the files you’d like to bring home from ${place} first.`);
  if (pending.shelf_digest !== shelf_digest) throw new Error(`The list from ${place} changed. Choose the files again.`);
  const chosen = pending.item_ids.map((id) => verified.items.find((item) => item.id === id));
  if (chosen.some((item) => !item)) throw new Error("The saved selection is invalid.");
  if (!chosen.every(standing)) {
    if (!pending.result_url) throw new Error(`I need your confirmation for these files from ${place}. Choose them again.`);
    const tap = await checkTap({ ...options, origin, resultUrl: localUrl(pending.result_url), tapKind: "files", placeName: place, now: options.now?.() });
    if (!tap.signed) {
      out(tap.say_to_owner);
      return ["expired", "declined"].includes(tap.status) ? 3 : 2;
    }
  }
  const folder = join(dir, "take-home", "files");
  const reportsPath = join(dir, "take-home", "reports.json");
  const reports = new Map(Object.entries(await optional(reportsPath) ?? {}));
  let failed = false;
  for (const item of chosen) {
    if (ledger.hasBroughtHome(item.digest)) {
      already(item);
      continue;
    }
    let reason;
    try {
      const url = https(item.url);
      const same = url.origin === origin;
      const headers = same ? cookieHeader(jar, url.href) : {};
      const reply = await fetch(url.href, { headers, redirect: "error" });
      if (!reply.ok || (reply.url && new URL(reply.url).origin !== url.origin)) throw new Error("unavailable");
      const bytes = Buffer.from(await reply.arrayBuffer());
      if (bytes.length !== item.bytes) reason = "the size did not match";
      else if (digestBytes(bytes) !== item.digest) reason = "the file did not match the signed copy";
      else {
        await mkdir(folder, { recursive: true, mode: 0o700 });
        await writeFile(join(folder, item.id), bytes, { mode: 0o600, flag: "wx" });
        ledger.recordBroughtHome(item.digest);
      }
    } catch {
      reason = "I couldn't download or save the file";
    }
    failed ||= Boolean(reason);
    reports.set(item.id, { label: item.label, kind: item.kind, origin: place, kept: !reason, report: reason ?? official });
    await writeSecret(reportsPath, Object.fromEntries(reports));
    out(ja ? `${place}の${item.label}を${reason ? "持ち帰れませんでした" : "持ち帰りました"}（${reason ?? official}）。` :
      `I ${reason ? "didn't keep" : "brought home"} ${item.label} from ${place}. ${reason ?? official}.`);
  }
  return failed ? 1 : 0;
}
