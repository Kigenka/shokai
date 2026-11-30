import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { digestOf, generateRepresentativeKey, sign, verifySigned } from "./index.js";
import { openLedger } from "./ledger.js";
import { retryingFetch } from "./retry.js";
import { checkTap, tapExpiryLine } from "./toolkit.js";
import { cookieHeader, openAccess, readBoundedBody, requestJson, visitOwnerName, writeSecret } from "./visit.js";
import { loadHostCard } from "./tour.js";

const maxTakeHomeBytes = 100_000_000;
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
    reasons.push("invalid list of take-home files");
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
function fileName(item) {
  const current = extname(item.id).toLowerCase();
  const entries = Object.entries(formats);
  const type = typeof item.media_type === "string" ? item.media_type.split(";")[0].trim().toLowerCase() : "";
  const matching = type ? entries.filter(([, [, media]]) => media === type) : [];
  const choices = matching.length ? matching : entries.filter(([, [kind]]) => kind === item.kind);
  if (!choices.length || choices.some(([extension]) => extension === current)) return item.id;
  return item.id + choices[0][0];
}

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
    throw new Error("To prepare the list of take-home files, provide --files, --base-url, --place and --origin.");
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
  const testVisit = setup.environment === "test";
  const ja = options.language === "ja";
  const name = grant.place_name ?? setup.place?.display_name ?? "the place";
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
  let signed = command === "take" ? await optional(shelfPath) : null;
  if (signed == null) {
    try {
      signed = await request(grant.links?.shelf ?? claim.links?.shelf ?? claim.shelf, "GET");
    } catch (error) {
      if (command !== "take") throw error;
      throw new Error(`I couldn't find the list of take-home files from ${name}.`, { cause: error });
    }
    await writeSecret(shelfPath, signed);
  }
  const card = signed.test === true ? null : grant.host_card ?? claim.host_card ?? await optional(join(dir, "host-card.json"))
    ?? await loadHostCard({ origin, fetch, access: options.access, places: grant.places ?? setup.places });
  const verified = verifyShelf(signed, card, { now: options.now?.() });
  if (signed.payload?.place?.origin !== origin) {
    verified.ok = verified.official = false;
    verified.reasons.push("the place address does not match");
  }
  const place = signed.payload?.place?.display_name ?? name;
  const testLabel = testVisit ? "Test visit. " : "";
  const refusal = `I couldn't bring the files home: the list of take-home files from ${place} has a test signature, and I only bring home official material on a live visit.`;
  if (verified.test && !testVisit) throw new Error(refusal);
  const describe = (item) => `${item.label} (${item.kind}, ${humanSize(item.bytes)})`;
  const provenance = testVisit ? "test copy, preview only"
    : `official material from ${place}, signed by its owner`;
  if (command === "shelf") {
    const verdict = verified.ok ? provenance : [testLabel + place, ...verified.reasons].join(" — ");
    if (verified.ok) for (const item of verified.items) out(`${describe(item)} — ${verdict}`);
    if (!verified.ok || !verified.items.length) out(verdict);
    if (verified.ok) out(`${testLabel}Run visit take to get the take-home link for your owner.`);
    return verified.ok ? 0 : 1;
  }
  if (!verified.ok && !verified.test && verified.items.some((item) => {
    try { return new URL(item.url).origin !== origin; } catch { return false; }
  })) throw new Error(`${testLabel}I found a link to another site on the unverified list from ${name}.`);
  if (!verified.ok) throw new Error(`${testLabel}I couldn't bring the files home from ${place}. ${verified.reasons.join(", ")}.`);
  const ledger = openLedger(flags.ledger ?? "shokai-ledger.json");
  const pendingPath = join(dir, "take-home", "selection.json");
  const shelf_digest = signed.payload_digest;
  const standing = (item) => !testVisit && ledger.hasStanding(origin, item.kind, { size: item.bytes });
  const already = (item) => out(testLabel + (ja ? `${place}の${item.label}はすでにお持ちです。`
    : `I checked ${item.label} from ${place}. You already have this.`));
  const pending = flags.collect ? await optional(pendingPath) : null;
  if (!pending) {
    const choose = !flags.all && !flags._.length;
    const ids = flags.all || choose ? verified.items.map(({ id }) => id) : [...new Set(flags._)];
    const selected = ids.map((id) => verified.items.find((item) => item.id === id));
    if (!ids.length || selected.some((item) => !item)) throw new Error(`${testLabel}I couldn't find those files among the take-home files from ${place}.`);
    const items = selected.filter((item) => {
      if (!ledger.hasBroughtHome(item.digest)) return true;
      already(item);
      return false;
    });
    if (!items.length) return 1;
    const item_ids = items.map(({ id }) => id);
    const tap = !choose && items.every(standing) ? null : await request(grant.links?.take_home_tap ?? claim.links?.take_home_tap,
      "POST", choose ? { shelf_digest, choose: true } : { shelf_digest, item_ids });
    if (tap && (!tap.owner_url || !tap.result_url)) throw new Error(`I couldn't get a confirmation link from ${place}.`);
    await writeSecret(pendingPath, { shelf_digest, ...(choose ? { choose } : { item_ids }), result_url: tap ? localUrl(tap.result_url) : null, ...(testVisit && { test: true }) });
    const list = (choose ? selected : items).map(describe).join(", ");
    const expiry = tapExpiryLine(tap?.expires_at, options);
    if (choose) {
      const line = ja ? `${place}に${list}があります。これは持ち帰るファイルを選ぶ別のページです。購入はありません。持ち帰るものを選び（「Bring them all」で全部選べます）、パスキーで確認してください。`
        : `I found ${list} at ${place}. This is a different page for take-home files. Nothing is bought. Please pick what you'd like (there's a Bring them all option) and confirm with your passkey.`;
      out([testLabel + line, tap.owner_url, expiry].filter(Boolean).join(" "));
    } else {
      if (tap && !testVisit) out("SEND THIS TO YOUR OWNER NOW");
      const line = ja ? `${place}から${list}を持ち帰りたいです。${tap ? "リンクを開いて確認してください。" : "持ち帰る準備ができました。"}`
        : `I ${tap ? "need your tap to bring home" : "can bring home"} ${list} from ${place}.`;
      out([testLabel + line, tap?.owner_url, expiry].filter(Boolean).join(" "));
    }
    return flags.collect ? 2 : 0;
  }
  if (pending.shelf_digest !== shelf_digest) throw new Error(`${testLabel}The list from ${place} changed. Please open a new confirmation link.`);
  let ids = pending.item_ids;
  let approvedAt;
  if (pending.result_url) {
    const tap = await checkTap({ ...options, origin, token: grant.token, environment: setup.environment, resultUrl: localUrl(pending.result_url), tapKind: "files", placeName: place, timeZone: "America/Los_Angeles", now: options.now?.() });
    if (!tap.signed) {
      if (["expired", "declined"].includes(tap.status)) {
        const requested = pending.item_ids ?? verified.items.map(({ id }) => id);
        for (const id of requested) {
          const item = verified.items.find((entry) => entry.id === id);
          if (item) out(`${testLabel}I couldn't bring ${item.label} home: ${tap.status === "declined" ? "approval was declined" : "approval expired"}.`);
        }
        await writeSecret(pendingPath, { ...pending, resolved: true });
      }
      out(tap.say_to_owner);
      return ["expired", "declined"].includes(tap.status) ? 3 : 2;
    }
    if (pending.choose) ids = tap.selection;
    approvedAt = tap.recorded_at_local;
  }
  if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) {
    throw new Error(`${testLabel}I couldn't bring any files home from ${place}. No valid selection was confirmed.`);
  }
  const chosen = ids.map((id) => verified.items.find((item) => item.id === id));
  if (chosen.some((item) => !item)) throw new Error(`${testLabel}I couldn't match the confirmed files to the take-home files from ${place}.`);
  if (!pending.result_url && !chosen.every(standing)) throw new Error(`${testLabel}I need your confirmation for these files from ${place}.`);
  const owner = visitOwnerName(setup, claim);
  if (approvedAt) {
    out(testLabel + (ja ? `${owner || "あなた"}が${approvedAt}に持ち帰りページでファイルを承認しました。`
      : `${owner || "You"} approved these on the take-home page at ${approvedAt}.`));
  }
  const folder = join(dir, "take-home", "files");
  const reportsPath = join(dir, "take-home", "reports.json");
  const reports = new Map(Object.entries(await optional(reportsPath) ?? {}));
  let failed = false;
  let kept = 0;
  const previouslyBroughtHome = new Set(chosen.filter((item) => ledger.hasBroughtHome(item.digest)).map((item) => item.digest));
  for (const item of chosen) {
    const localPath = resolve(folder, fileName(item));
    const record = fileRecord(item, localPath, place, origin, testVisit, provenance);
    let reason;
    try {
      if (item.bytes > maxTakeHomeBytes) throw new Error("the file is too large (100 MB limit)");
      if (!(await matchesSavedFile(localPath, item))) {
        if (previouslyBroughtHome.has(item.digest)) {
          already(item);
          continue;
        }
        const url = https(item.url);
        const headers = url.origin === origin ? cookieHeader(jar, url.href) : {};
        const reply = await fetch(url.href, { headers, redirect: "error" }).catch(() => null);
        if (!reply || (reply.url && new URL(reply.url).origin !== url.origin)) throw new Error("the download was unavailable");
        if (!reply.ok) throw new Error(`the download returned HTTP ${reply.status}`);
        const mediaType = reply.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
        if (mediaType === "text/html" || mediaType === "application/xhtml+xml") {
          await reply.body?.cancel();
          throw new Error("the preview returned HTML instead of the file");
        }
        const bytes = await readBoundedBody(reply, item.bytes, "the size did not match (the download exceeded the signed file size)");
        if (/^\s*(?:<!doctype html\b|<html\b)/i.test(bytes.subarray(0, 512).toString())) {
          throw new Error("the preview returned HTML instead of the file");
        }
        if (bytes.length !== item.bytes) throw new Error("the size did not match");
        if (digestBytes(bytes) !== item.digest) throw new Error("the digest did not match the signed copy");
        await mkdir(folder, { recursive: true, mode: 0o700 });
        await writeFile(localPath, bytes, { mode: 0o600, flag: "wx" }).catch(async (error) => {
          if (error.code !== "EEXIST" || !(await matchesSavedFile(localPath, item))) {
            throw new Error("I couldn't save the file at its local path");
          }
        });
      }
      ledger.recordBroughtHome(item.digest);
      kept++;
    } catch (error) {
      reason = error.code ? "I couldn't download or save the file" : error.message;
    }
    failed ||= Boolean(reason);
    const key = reason && reports.get(item.id)?.kept ? `${item.id} (failed)` : item.id;
    reports.set(key, reason ? { label: item.label, kind: item.kind, origin: place, kept: false, test: testVisit, report: reason } : record);
    if (!reason) reports.delete(`${item.id} (failed)`);
    await writeSecret(reportsPath, Object.fromEntries(reports));
    out(testLabel + (reason
      ? `I couldn't bring ${item.label} home: ${reason}.`
      : `Saved for ${owner}: ${localPath} (${item.kind}, ${extname(localPath).slice(1).toUpperCase() || item.media_type}, ${humanSize(item.bytes)}, checked)`));
  }
  await writeSecret(pendingPath, { ...pending, item_ids: ids, resolved: !failed });
  return failed || !kept ? 1 : 0;
}

function humanSize(bytes) {
  if (bytes >= 1e6) return `${Number((bytes / 1e6).toFixed(1))} MB`;
  if (bytes >= 1e3) return `${Number((bytes / 1e3).toFixed(1))} KB`;
  return `${bytes} B`;
}

function fileRecord(item, localPath, place, origin, test, report) {
  return { label: item.label, kind: item.kind, bytes: item.bytes, digest: item.digest, media_type: item.media_type,
    local_path: localPath, origin, place, test, report, kept: true };
}

async function matchesSavedFile(path, item) {
  try {
    const info = await stat(path);
    return info.isFile() && info.size === item.bytes && digestBytes(await readFile(path)) === item.digest;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return false;
  }
}

export async function savedShelfReports(dir, environment) {
  const reports = await optional(join(dir, "take-home", "reports.json")) ?? {};
  const shelf = (await optional(join(dir, "shelf.json")))?.payload;
  const items = new Map((shelf?.items ?? []).filter((item) => safeId(item.id)).map((item) => [item.id, item]));
  return Promise.all(Object.entries(reports).map(async ([id, report]) => {
    if (!report.kept) return report;
    if (report.test && environment !== "test") {
      const { local_path, ...refused } = report;
      return { ...refused, kept: false, report: "test copy refused on a live visit" };
    }
    if (typeof report.local_path === "string" &&
      resolve(dir, "take-home", "files") === dirname(report.local_path) &&
      report.bytes <= maxTakeHomeBytes && await matchesSavedFile(report.local_path, report)) return report;
    const item = report.local_path ? null : items.get(id);
    const path = item && resolve(dir, "take-home", "files", fileName(item));
    if (path && item.bytes <= maxTakeHomeBytes && await matchesSavedFile(path, item)) {
      return fileRecord(item, path, shelf.place.display_name, shelf.place.origin, report.test === true, report.report);
    }
    const { local_path, ...missing } = report;
    return { ...missing, kept: false, report: "the saved file is missing or did not match the recorded digest" };
  }));
}
