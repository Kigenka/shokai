import { randomUUID } from "node:crypto";
import { closeSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const paymentKeys = new Set([
  "cardnumber", "pan", "cvv", "cvc", "expiry", "iban", "accountnumber", "routingnumber", "paymentmethod",
]);

function looksLikeCard(text) {
  for (const match of text.matchAll(/\d(?:[ -]?\d)*/g)) {
    const digits = match[0].replace(/\D/g, "");
    if (digits.length < 13 || digits.length > 19) continue;
    let sum = 0;
    for (let i = 0; i < digits.length; i++) {
      const digit = Number(digits[digits.length - 1 - i]);
      sum += i % 2 ? 2 * digit - (digit > 4 ? 9 : 0) : digit;
    }
    if (sum % 10 === 0) return true;
  }
  return false;
}

function rejectPayment(value, seen = new Set()) {
  const fail = () => {
    throw Object.assign(new Error("A representative never holds a raw payment method. This ledger only records standing yeses, caps, and amounts."),
      { code: "SHOKAI_NO_PAYMENT_METHOD" });
  };
  if (typeof value === "string" && looksLikeCard(value)) fail();
  if (!value || typeof value !== "object" || seen.has(value)) return;
  seen.add(value);
  for (const [key, entry] of Object.entries(value)) {
    if (paymentKeys.has(key.toLowerCase().replace(/[^a-z0-9]/g, ""))) fail();
    rejectPayment(entry, seen);
  }
}

const schema = "shokai-owner-ledger/0";
const amount = (value) => {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("Use a nonnegative integer amount in minor units.");
  return value;
};
const required = (value, label) => {
  if (typeof value !== "string" || !value.trim()) throw new Error(`Missing ${label}.`);
  return value;
};

function currencyCode(value) {
  if (!/^[A-Z]{3}$/.test(value)) throw new Error("Use a three-letter uppercase currency code.");
  return value;
}

export function openLedger(path, { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone } = {}) {
  const file = resolve(path);
  const lock = file + ".lock";
  new Intl.DateTimeFormat("en-US", { timeZone });
  function read() {
    try {
      const state = JSON.parse(readFileSync(file, "utf8"));
      if (state.schema !== schema) throw new Error("Unsupported owner ledger schema.");
      state.history ??= [];
      return state;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return { schema, time_zone: timeZone, caps: null, standing: [], spend: [], history: [] };
    }
  }

  const pause = new Int32Array(new SharedArrayBuffer(4));
  function update(input, edit) {
    rejectPayment(input);
    mkdirSync(dirname(file), { recursive: true });
    let fd;
    const deadline = Date.now() + 2000;
    for (;;) {
      try {
        fd = openSync(lock, "wx", 0o600);
        break;
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
        if (Date.now() >= deadline) throw new Error(`The ledger is busy (${lock} exists).`);
        Atomics.wait(pause, 0, 0, 10);
      }
    }
    try {
      const state = read();
      const result = edit(state);
      if (result?.ok === false) return result;
      rejectPayment(state);
      const temp = file + "." + randomUUID() + ".tmp";
      try {
        writeFileSync(temp, JSON.stringify(state, null, 2) + "\n", { mode: 0o600, flag: "wx" });
        renameSync(temp, file);
      } finally {
        try { unlinkSync(temp); } catch (error) { if (error.code !== "ENOENT") throw error; }
      }
      return result;
    } finally {
      closeSync(fd);
      unlinkSync(lock);
    }
  }

  function totals(state, at, currency, visit_id, place, rows = state.spend) {
    const monthFormat = new Intl.DateTimeFormat("en-US", { timeZone: state.time_zone, year: "numeric", month: "numeric" });
    const dayFormat = new Intl.DateTimeFormat("en-US", { timeZone: state.time_zone, dateStyle: "short" });
    const date = new Date(at);
    const month = monthFormat.format(date), day = dayFormat.format(date);
    let today_minor = 0, month_minor = 0, visit_minor = 0;
    for (const row of rows) {
      if (currency != null && currency !== row.currency) continue;
      if (visit_id != null && row.visit_id === visit_id && (place == null || row.place === place)) visit_minor += row.amount_minor;
      const recorded = new Date(row.at);
      if (monthFormat.format(recorded) === month) month_minor += row.amount_minor;
      if (dayFormat.format(recorded) === day) today_minor += row.amount_minor;
    }
    return { today_minor, month_minor, visit_minor };
  }

  function spendEntry({ place, visit_id, amount_minor, currency, at = new Date(), what }) {
    return { at: new Date(at).toISOString(), place: required(place, "place"), visit_id: required(visit_id, "visit ID"),
      amount_minor: amount(amount_minor), currency: currencyCode(currency), what };
  }

  function check(state, entry) {
    const { place, visit_id, at, currency, amount_minor } = entry;
    const deny = (cap, spent_minor, cap_minor, say_to_owner) => ({ ok: false, needs_tap: true, cap, spent_minor, cap_minor, say_to_owner });
    const caps = state.caps;
    if (!caps) return deny("no_caps", 0, null, "I need your tap to spend on this visit because you haven't set spending limits.");
    if (currency !== caps.currency) return deny("currency", 0, null, `I need your tap to spend in ${currency} because your limits are in ${caps.currency}.`);
    const { today_minor, month_minor, visit_minor } = totals(state, at, currency, visit_id, place);
    const format = new Intl.NumberFormat("en-US", { style: "currency", currency });
    const money = (minor) => format.format(minor / 10 ** format.resolvedOptions().maximumFractionDigits);
    for (const [cap, spent, limit, label, when] of [
      ["per_visit", visit_minor, caps.per_visit_minor, "per-visit", "on this visit"],
      ["per_day", today_minor, caps.per_day_minor, "daily", "today"],
      ["per_month", month_minor, caps.per_month_minor, "monthly", "this month"],
    ]) {
      if (amount_minor > limit - spent) return deny(cap, spent, limit,
        `This would put me over your ${money(limit)} ${label} limit for Shōkai visits (I've spent ${money(spent)} ${when}). I need your tap to go ahead.`);
    }
    return { ok: true };
  }

  return {
    grant(input) {
      return update(input, (state) => {
        const { place, scope, max_size, granted_via, note } = input;
        if (granted_via !== "tap" && granted_via !== "owner_words") throw new Error("Use tap or owner_words for the grant.");
        let id;
        do { id = randomUUID(); } while (looksLikeCard(id));
        const grant = { id, place: required(place, "place"), scope: required(scope, "scope"),
          max_size: max_size === undefined ? undefined : amount(max_size), granted_at: new Date().toISOString(), granted_via, note };
        state.standing.push(grant);
        return grant;
      });
    },
    revoke(id) {
      return update(id, (state) => {
        const grant = state.standing.find((entry) => entry.id === id);
        if (!grant) return null;
        grant.revoked_at ??= new Date().toISOString();
        return grant;
      });
    },
    hasStanding(place, scope, { size } = {}) {
      return read().standing.some((entry) => entry.place === place && entry.scope === scope && !entry.revoked_at
        && (entry.max_size === undefined || (Number.isSafeInteger(size) && size >= 0 && size <= entry.max_size)));
    },
    hasBroughtHome(digest) {
      return (read().brought_home ?? []).includes(digest);
    },
    recordBroughtHome(digest) {
      return update(null, (state) => {
        state.brought_home ??= [];
        if (!state.brought_home.includes(digest)) state.brought_home.push(digest);
      });
    },
    recordReceipt(input) {
      return update(input, (state) => {
        const { place, item, amount_minor, currency, pretend, receipt_id, at, test, visit_id } = input;
        const row = { kind: "receipt", place: required(place, "place"), item: required(item, "item"),
          amount_minor: amount_minor == null ? null : amount(amount_minor), currency: currency == null ? null : currencyCode(currency),
          pretend: pretend === true, approved_by_tap: true, receipt_id: required(receipt_id, "receipt ID"), at: new Date(at).toISOString(), ...(test === true && { test: true }) };
        if (typeof visit_id === "string" && visit_id.trim()) row.visit_id = visit_id;
        const existing = state.history.find((entry) => entry.place === row.place && entry.receipt_id === row.receipt_id);
        if (existing) {
          if (row.visit_id) existing.visit_id ??= row.visit_id;
          if (row.test) existing.test = true;
          return existing;
        }
        state.history.push(row);
        return row;
      });
    },
    setCaps(caps) {
      return update(caps, (state) => {
        state.caps = caps === null ? null : { currency: currencyCode(caps.currency), per_visit_minor: amount(caps.per_visit_minor),
          per_day_minor: amount(caps.per_day_minor), per_month_minor: amount(caps.per_month_minor) };
        return state.caps;
      });
    },
    checkSpend(input) {
      return check(read(), spendEntry(input));
    },
    recordSpend(input, options = {}) {
      return update({ input, options }, (state) => {
        const entry = spendEntry(input);
        const decision = (options.approved_by_tap ?? input.approved_by_tap) === true ? { ok: true } : check(state, entry);
        if (decision.ok) state.spend.push(entry);
        return decision;
      });
    },
    summary({ at = new Date(), visit_id, place } = {}) {
      const state = read();
      if (visit_id == null) {
        let latest;
        for (const row of [...state.spend, ...state.history]) {
          if (!row.visit_id || (place != null && row.place !== place)) continue;
          if (!latest || Date.parse(row.at) >= Date.parse(latest.at)) latest = row;
        }
        visit_id = latest?.visit_id;
        place ??= latest?.place;
      }
      const currencies = new Set(state.spend.map((entry) => entry.currency));
      if (state.caps) currencies.add(state.caps.currency);
      const by_currency = Object.fromEntries([...currencies].map((currency) => [currency, totals(state, at, currency, visit_id, place)]));
      const currency = state.caps?.currency ?? (currencies.size === 1 ? [...currencies][0] : null);
      const practice = state.history.filter((entry) => entry.kind === "receipt" && entry.pretend === true
        && entry.amount_minor != null && entry.currency != null);
      const practiceCurrencies = new Set(practice.map((entry) => entry.currency));
      const practiceByCurrency = Object.fromEntries([...practiceCurrencies].map((code) =>
        [code, totals(state, at, code, visit_id, place, practice)]));
      const practiceCurrency = practiceCurrencies.size === 1 ? [...practiceCurrencies][0] : null;
      const pretend = {
        label: "Practice gift card spend",
        currency: practiceCurrency,
        ...(practiceCurrency ? practiceByCurrency[practiceCurrency] : { today_minor: 0, month_minor: 0, visit_minor: 0 }),
        spend: practice.map(({ place, visit_id, amount_minor, currency, item, at }) => ({
          place, ...(visit_id === undefined ? {} : { visit_id }), amount_minor, currency, what: item, at,
        })),
        by_currency: practiceByCurrency,
      };
      return { ...state, real_only: true, visit_id: visit_id ?? null, pretend, currency, ...(currency ? by_currency[currency] : { today_minor: 0, month_minor: 0, visit_minor: 0 }), by_currency };
    },
  };
}
