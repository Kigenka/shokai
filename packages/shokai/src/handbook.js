import { digestOf, verifySigned } from "./index.js";

const sectionOrder = [
  "identity", "greeting_and_tone", "offerings", "sequence_and_pacing",
  "never_do", "taps_and_orders", "owner_language",
];

function originOf(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Use an HTTPS place address.");
  return url.origin;
}

function isTimestamp(value) {
  if (typeof value !== "string") return false;
  const match = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/i.exec(value);
  if (!match || match[0] !== value) return false;
  const date = new Date(match[1]);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(match[1]);
}

function validate(payload) {
  if (payload?.kind !== "shokai.host_handbook" || payload.version !== 1) {
    throw new Error("Use a version 1 host handbook.");
  }
  const { place, host, sections, issued_at } = payload;
  if (typeof place?.display_name !== "string" || !place.display_name.trim() ||
      typeof place.origin !== "string" || originOf(place.origin) !== place.origin) {
    throw new Error("Give the handbook a place name and HTTPS origin.");
  }
  if (typeof host?.name !== "string" || !host.name.trim() || [...host.name].length > 60) {
    throw new Error("Use a host name of 1 to 60 characters.");
  }
  if (host.backup_name !== undefined && (typeof host.backup_name !== "string" || !host.backup_name.trim() || [...host.backup_name].length > 60)) {
    throw new Error("Use a backup host name of 1 to 60 characters, or leave it out.");
  }
  if (!sections || ![Object.prototype, null].includes(Object.getPrototypeOf(sections)) ||
      !Object.keys(sections).length ||
      !Object.entries(sections).every(([name, value]) => name.trim() && typeof value === "string" && value.trim())) {
    throw new Error("Give the handbook at least one named section, with text in every section.");
  }
  if (!isTimestamp(issued_at)) throw new Error("Use an RFC 3339 issue time.");
}

export function buildHandbook({ place, origin, hostName, backupName, sections, issuedAt = new Date().toISOString() }) {
  const payload = {
    kind: "shokai.host_handbook",
    version: 1,
    place: { display_name: place, origin: originOf(origin) },
    host: { name: hostName, ...(backupName && backupName !== hostName ? { backup_name: backupName } : {}) },
    sections,
    issued_at: issuedAt,
  };
  validate(payload);
  return { ...payload, sections: { ...sections } };
}

export function handbookDigest(payload) {
  return digestOf(payload);
}

export function verifyHandbook(envelope, { origin, owner } = {}) {
  const test = envelope?.test === true;
  const payload = envelope?.payload;
  let digest = null;
  try {
    validate(payload);
    digest = handbookDigest(payload);
  } catch {
    return { ok: false, digest, test, why: "invalid handbook" };
  }
  try {
    if (originOf(origin) !== payload.place.origin) throw new Error();
  } catch {
    return { ok: false, digest, test, why: "the place address does not match" };
  }
  const card = owner?.payload ?? owner;
  const principal = typeof owner === "string" ? owner : card?.principal?.principal_id ?? card?.principal_id;
  if (!test && (typeof principal !== "string" || !principal.trim())) {
    return { ok: false, digest, test, why: "the place owner's identity is required" };
  }
  try {
    const verdict = verifySigned(envelope, test ? {} : { expectSigner: principal, rpId: card?.owner_binding?.rp_id });
    return { ok: verdict.ok, digest, test, why: verdict.ok ? null : verdict.why };
  } catch {
    return { ok: false, digest, test, why: "signature could not be verified" };
  }
}

export function handbookPrompt(payload, { as } = {}) {
  validate(payload);
  const { place, host, sections } = payload;
  const unknown = Object.keys(sections).filter((name) => !sectionOrder.includes(name)).sort();
  return [
    `You are ${as === "backup" && host.backup_name ? host.backup_name : host.name}, the host of ${place.display_name}.`,
    ...[...sectionOrder, ...unknown].filter((name) => Object.hasOwn(sections, name))
      .map((name) => `${name}\n${sections[name]}`),
  ].join("\n\n");
}
