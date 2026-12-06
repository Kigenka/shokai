import { chmod, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { flags, ledgerCli, requestJson, writeSecret } from "./visit.js";
import { retryingFetch } from "./retry.js";
import { generateRepresentativeKey, sign } from "./index.js";
import { buildHandbook, handbookDigest, handbookPrompt, verifyHandbook } from "./handbook.js";
import { hostShelf } from "./shelf.js";
import { listingPlaceName, verifyTakeaway } from "./toolkit.js";

export const HOST_USAGE = `Usage: shokai host accept <visit-id> --origin <url> [--key <file>] [--dir <path>]
       shokai host inbox | wait [--wait <seconds>]
       shokai host say | turn "<text>"
       shokai host offer [<offer-name>]
       shokai host postcard | stamp
       shokai host report [--language en|ja]
       shokai host ledger show | grant | has | revoke | caps | check | record
       shokai host shelf build --files <dir> --base-url <url> --place <name> --origin <url> [--out shelf.json]
       shokai host shelf test-sign --in shelf.json --out shelf.signed.json
       shokai host handbook build --in handbook.body.json [--out handbook.json]
       shokai host handbook test-sign --in handbook.json --out handbook.signed.json
       shokai host handbook check --in handbook.signed.json --origin <url> [--owner <did>]
       shokai host handbook prompt --in <file>
       shokai host save-bearer-header --out <file> [--in <reply.json>]
       shokai host help
Use --dir on each command to select the same private state directory.`;

function required(value, message) {
  if (typeof value !== "string" || !value.trim()) throw new Error(message);
  return value.trim();
}

function originOf(value) {
  const url = new URL(required(value, "Use --origin with the place address."));
  if (url.username || url.password || !(
    url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
  )) throw new Error("Use an HTTPS place address or an HTTP address on this computer.");
  return url.origin;
}

function secretText(value, secrets) {
  if (typeof value !== "string") return null;
  for (const secret of secrets) {
    value = value.replaceAll(secret, "[redacted]").replaceAll(encodeURIComponent(secret), "[redacted]");
  }
  return value;
}

function responseSecrets(reply) {
  if (reply === null || typeof reply !== "object") return [];
  return Object.entries(reply).flatMap(([field, value]) => {
    if (/(?:^|[_-])(?:token|key|code|secret|credential|authorization|mandate)(?:$|[_-])/i.test(field) ||
        /(?:Token|Key|Code|Secret|Credential|Mandate)$/.test(field)) {
      return typeof value === "string" && value ? [value] : [];
    }
    return responseSecrets(value);
  });
}

export async function saveBearerHeaderFile(path, token) {
  if (typeof token !== "string" || !/^[A-Za-z0-9._~+/-]+=*$/.test(token)) throw new Error("Invalid bearer token.");
  return writeSecret(path, "Authorization: Bearer " + token);
}

export function redactSessionReply(reply, savedPath) {
  const secrets = new Set();
  function collect(value, underToken = false) {
    if (underToken && typeof value === "string" && value) secrets.add(value);
    else if (value && typeof value === "object") {
      for (const [key, item] of Object.entries(value)) collect(item, underToken || /token/i.test(key));
    }
  }
  collect(reply);
  const hide = (text) => secretText(text, secrets);
  const marker = "<saved to " + hide(savedPath) + ">";
  function redact(value) {
    if (typeof value === "string") return hide(value);
    if (Array.isArray(value)) return value.map(redact);
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([key, item]) =>
        [hide(key), /token/i.test(key) ? marker : redact(item)]));
    }
    return value;
  }
  return redact(reply);
}

async function saveBearerReply(f, io) {
  const failure = "Use host save-bearer-header --out <file> [--in <reply.json>] with a JSON reply containing session.token.";
  try {
    if (typeof f.out !== "string" || (f.in !== undefined && typeof f.in !== "string") || f._.length) throw new Error();
    let text;
    if (f.in) text = await readFile(f.in, "utf8");
    else {
      const chunks = [];
      let size = 0;
      for await (const part of io.stdin ?? process.stdin) {
        const chunk = Buffer.from(part);
        size += chunk.length;
        if (size > 1_048_576) throw new Error();
        chunks.push(chunk);
      }
      text = Buffer.concat(chunks).toString("utf8");
    }
    const reply = JSON.parse(text);
    const path = await saveBearerHeaderFile(f.out, reply?.session?.token);
    io.out(JSON.stringify(redactSessionReply(reply, path)));
    return 0;
  } catch {
    io.err(failure);
    return 1;
  }
}

export async function openHost({ dir = ".", origin, key, fetch = globalThis.fetch, sleep = delay, now = Date.now } = {}) {
  const sessionPath = join(resolve(dir), "host-session.json");
  const keyPath = resolve(key ?? join(dir, "host.key"));
  const readFetch = retryingFetch(fetch, { sleep });
  let session;
  let hostKey;

  async function appointed(...values) {
    let settings;
    try { settings = JSON.parse(await readFile(join(dir, "host-settings.json"), "utf8")); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    if (!Array.isArray(settings?.origins) || !settings.origins.length) {
      throw Object.assign(new Error("I need the places I host for. Add their addresses to origins in host-settings.json."), { exitCode: 3 });
    }
    const allowed = settings.origins.map(originOf);
    for (const value of values.filter(Boolean)) {
      const base = originOf(value);
      if (!allowed.includes(base)) throw Object.assign(new Error(`I turned down a visit request from ${base} because I only host for ${allowed.join(", ")}. I didn't contact it.`), { exitCode: 3 });
    }
  }

  async function readHostKey(path) {
    try {
      const value = (await readFile(path, "utf8")).trim();
      await chmod(path, 0o600);
      return value;
    } catch {
      throw new Error("I couldn't open the private host key file.");
    }
  }

  async function request(base, link, token, method, body) {
    const url = new URL(link, base);
    if (url.origin !== base || url.username || url.password) throw new Error("The place gave me an address outside this visit.");
    let response;
    try {
      response = await requestJson(method === "GET" ? readFetch : fetch, new Map(), url.href, { method, body, token });
    } catch {
      throw new Error("I couldn't reach the place.");
    }
    if (response.status < 200 || response.status >= 300 || !response.data ||
        typeof response.data !== "object" || response.data.ok === false) {
      throw new Error(`The place couldn't complete my request (HTTP ${response.status}).`);
    }
    return response.data;
  }

  async function current() {
    if (session) return session;
    let saved;
    try { saved = JSON.parse(await readFile(sessionPath, "utf8")); }
    catch { throw new Error("I couldn't read the saved visit. Run host accept first."); }
    await appointed(saved.origin, origin);
    required(saved.token, "Run host accept to start this visit.");
    hostKey = await readHostKey(saved.key_path ?? keyPath);
    session = saved;
    return session;
  }

  async function call(name, method, body, query) {
    const { origin, token, links } = await current();
    const link = required(links?.[name], "The place hasn't made this action available.");
    const url = new URL(link, origin);
    if (query) url.searchParams.set("after", String(query.after));
    const reply = await request(origin, url.href, token, method, body);
    return { reply, clean: (text) => secretText(text, [hostKey, token, ...responseSecrets(reply)].filter(Boolean)) };
  }

  return {
    appointed,
    async accept(visitId) {
      visitId = required(visitId, "Use host accept with the visit ID.");
      const wake = /^https?:\/\//i.test(visitId) ? visitId : null;
      const base = originOf(origin ?? wake);
      await appointed(base, wake);
      if (wake) throw new Error("Use host accept with the visit ID and the place address.");
      const credential = await readHostKey(keyPath);
      required(credential, "The private host key file is empty.");
      const reply = await request(base, "/host/bind", credential, "POST", { visit_id: visitId });
      const token = required(reply.token, "The place didn't give me access to this visit.");
      const clean = (text) => secretText(text, [credential, token, ...responseSecrets(reply)]);
      const { guest } = reply;
      const shokai = guest?.invited === true || guest?.signed === true ||
        ["invitation", "signed", "shokai"].includes(guest?.card_kind);
      const next = {
        origin: base, key_path: keyPath, token, links: reply.links, host_card: reply.host_card,
        guest_name: clean(guest?.name) || "A guest", place_name: clean(listingPlaceName(reply)),
        shokai, question: clean(reply.owner_question), cursor: 0,
      };
      await writeSecret(sessionPath, next);
      session = next;
      hostKey = credential;
      return { guest_name: next.guest_name, shokai, question: next.question };
    },

    async inbox({ wait = 0 } = {}) {
      if (!Number.isFinite(wait) || wait < 0) throw new Error("Use --wait with a nonnegative number of seconds.");
      const state = await current();
      const until = now() + wait * 1000;
      let cursor = state.cursor;
      for (;;) {
        const { reply, clean } = await call("inbox", "GET", undefined, { after: cursor });
        const questions = (reply.owner_questions ?? []).map(clean).filter(Boolean);
        const turns = [];
        let latest = Number.isSafeInteger(reply.cursor) ? Math.max(cursor, reply.cursor) : cursor;
        for (const turn of reply.turns ?? []) {
          if (Number.isSafeInteger(turn.n)) {
            if (turn.n <= cursor) continue;
            latest = Math.max(latest, turn.n);
          }
          const ownerQuestion = clean(turn.owner_question);
          if (ownerQuestion) questions.push(ownerQuestion);
          const text = clean(turn.text);
          if (text) turns.push(text);
        }
        if (questions.length || turns.length || now() >= until || !wait) {
          if (latest !== state.cursor) {
            const next = { ...state, cursor: latest };
            await writeSecret(sessionPath, next);
            session = next;
          }
          return { questions, turns };
        }
        cursor = latest;
        await sleep(Math.min(2000, Math.max(0, until - now())));
      }
    },

    async say(text) {
      text = required(text, "I need a message to send.");
      const { token } = await current();
      if (secretText(text, [hostKey, token].filter(Boolean)) !== text) throw new Error("I can't send private visit access details as a message.");
      await call("say", "POST", { text });
    },

    async offer(name) {
      const body = name === undefined ? {} : { offer: required(name, "Choose an offer by name.") };
      const { reply, clean } = await call("offer", "POST", body);
      const link = required(reply.approval_url, "The place didn't send a link for the guest's owner.");
      originOf(link);
      if (clean(link) !== link) {
        throw new Error("The place didn't send a usable approval link.");
      }
      return { approval_url: link };
    },

    async postcard() {
      const state = await current();
      const { reply, clean } = await call("postcard", "GET");
      const item = reply.takeaway;
      if (!state.host_card?.payload?.representative_id && !state.host_card?.representative_id) {
        throw new Error("I couldn't identify who signed the take-home.");
      }
      if (!verifyTakeaway(item, state.host_card).ok) throw new Error("I couldn't verify the take-home.");
      const bytes = Buffer.byteLength(typeof item.body === "string" ? item.body : JSON.stringify(item.body));
      return { kind: clean(item.kind), bytes, owner_confirmation_needed: reply.owner_confirmation_needed === true };
    },

    async report(language = "en") {
      const state = await current();
      if (language === "ja") return [
        `${state.place_name ? state.place_name + "で" : ""}${state.guest_name}をお迎えしました。`,
        state.question ? "お迎えしたときに、あなたに確認をお願いしました。" : "",
      ].filter(Boolean).join("\n");
      return [
        `I welcomed ${state.guest_name}${state.place_name ? " at " + state.place_name : ""}.`,
        state.question ? "I asked for your input when I welcomed them." : "",
      ].filter(Boolean).join("\n");
    },
  };
}

async function hostHandbook(f, out, now = Date.now) {
  const command = f._[0];
  if (!["build", "test-sign", "check", "prompt"].includes(command)) {
    throw new Error("Use host handbook build, test-sign, check or prompt.");
  }
  const input = JSON.parse(await readFile(required(f.in, "Use --in with the handbook file."), "utf8"));
  const payload = input?.payload ?? input;
  switch (command) {
    case "build": {
      const body = buildHandbook(input?.issuedAt === undefined ? { ...input, issuedAt: new Date(now()).toISOString() } : input);
      const path = f.out === undefined ? "handbook.json" : required(f.out, "Use --out with a file name.");
      out(await writeSecret(path, { payload: body, payload_digest: handbookDigest(body) }));
      return 0;
    }
    case "test-sign": {
      const path = required(f.out, "Use --out with the signed handbook file.");
      await writeSecret(path, { ...sign(payload, generateRepresentativeKey()), test: true });
      out("I used a test signature.");
      return 0;
    }
    case "check": {
      const origin = required(f.origin, "Use --origin with the place address.");
      const verdict = verifyHandbook(input, { origin, owner: f.owner });
      out(JSON.stringify(verdict));
      return verdict.ok ? 0 : 1;
    }
    case "prompt":
      out(handbookPrompt(payload));
      return 0;
  }
}

export async function runHostCli(argv, io = { out: console.log, err: console.error }) {
  const f = flags(argv.slice(1));
  const cmd = argv[0];
  if (!cmd || argv.includes("--help") || argv.includes("-h") || cmd === "help" ||
      (["ledger", "handbook"].includes(cmd) && f._[0] === "help")) {
    io.out(HOST_USAGE);
    return 0;
  }
  try {
    if (cmd === "save-bearer-header") return await saveBearerReply(f, io);
    if (cmd === "handbook") return await hostHandbook(f, io.out, io.now);
    if (cmd === "shelf") return await hostShelf(f, io.out, io.now);
    if (cmd === "ledger") {
      return ledgerCli(f._[0] ?? "show", { ...f, ledger: f.ledger ?? join(f.dir ?? ".", "host-ledger.json") }, io.out, { host: true });
    }
    const requestUrls = [f.wake, f.door, f.wake_url, f.door_url].filter(Boolean);
    const host = await openHost({ dir: f.dir, origin: f.origin ?? requestUrls[0], key: f.key, fetch: io.fetch, sleep: io.sleep, now: io.now });
    if (requestUrls.length) await host.appointed(...requestUrls);
    switch (cmd) {
      case "accept": {
        const { question, guest_name, shokai } = await host.accept(f.visit_id ?? f._[0]);
        if (question) io.out(question);
        io.out(`I'm here to welcome ${guest_name}.`);
        io.out(shokai ? "I recognized them as a Shōkai visitor." : "I have no Shōkai card on file for this guest.");
        break;
      }
      case "inbox":
      case "wait": {
        const { questions, turns } = await host.inbox({ wait: f.wait === true ? NaN : Number(f.wait ?? 0) });
        for (const question of questions) io.out(question);
        for (const turn of turns) io.out(turn);
        if (!questions.length && !turns.length) io.out("I haven't heard anything new.");
        break;
      }
      case "say":
      case "turn":
        await host.say(f.text ?? f._.join(" "));
        io.out("I sent your guest a message.");
        break;
      case "offer": {
        const { approval_url } = await host.offer(f.offer ?? (f._.length ? f._.join(" ") : undefined));
        io.out("I will not approve this. I'll send the guest's owner the link.");
        io.out(approval_url);
        break;
      }
      case "postcard":
      case "stamp": {
        const item = await host.postcard();
        io.out(item.owner_confirmation_needed ? "I need you to confirm this keepsake." : "I've checked the keepsake. I don't need you to confirm it.");
        io.out(`${item.kind} (about ${item.bytes} bytes)`);
        break;
      }
      case "report":
        io.out(await host.report(f.language));
        break;
      default:
        io.err(HOST_USAGE);
        return 1;
    }
    return 0;
  } catch (error) {
    io.err(error instanceof TypeError || error.code ? "I couldn't complete that host command. See shokai host help." : error.message);
    return error.exitCode ?? 1;
  }
}
