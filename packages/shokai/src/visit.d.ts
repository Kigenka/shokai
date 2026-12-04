import type { RetryOptions } from "./retry.js";
import type { Environment, TapRecord } from "./toolkit.js";

export type CookieJar = Map<string, { value: string; domain?: string; name?: string; path?: string; subdomains?: boolean; secure?: boolean; expires?: number }>;
export interface VisitOptions {
  timeZone?: string;
  now?: () => number;
  origin?: string;
  fetch?: typeof fetch;
  retry?: RetryOptions;
  access?: string;
  accessUrl?: string;
  key?: string;
  language?: string;
  dir?: string;
  onOwnerHold?: () => void;
}
export interface OwnerWaitStep {
  next_step: { command: "visit wait"; run_in_background_if_your_turn_ends: true };
}
export interface KeyStorage {
  /** An absolute file path or a keyring:NAME reference. */
  key_path: string;
  key_storage: "file" | "keyring";
  /** For the agent running setup. */
  key_storage_note?: string;
}
export interface SetupResult extends KeyStorage {
  environment: Environment;
  place_name: string | null;
  visit_id?: string;
  key_created: boolean;
  owner_url: string;
  result_url: string;
  say_to_owner: string;
  say_to_owner_after_link: string;
  next_step: OwnerWaitStep["next_step"];
  say_to_owner_if_not_signed?: string;
  expires_at: string;
  next: string;
  note: string;
}
export interface InviteSetupResult extends KeyStorage {
  environment: Environment;
  visit_id?: string;
  expires_at?: string | null;
  files: Record<string, string>;
  place_name: string | null;
  say_to_owner_to_accept: string;
  say_to_owner_at_door?: string | null;
  say_to_owner_after_link?: string | null;
  next_step?: OwnerWaitStep["next_step"];
  /** Link introduction when the owner needs to get ready on the journey page. */
  say_to_owner: string | null;
  owner_url: string | null;
  result_url: string | null;
  read_this?: string[];
  owner_name_note?: string;
  hand_back?: {
    say_to_owner: string | null;
    owner_url: string | null;
    visit_dir: string;
    wait_command: string;
  };
  /** Suitable invitation excerpts, quoted as the place’s words and available only in this setup result. */
  owner_invitation_quote?: string;
  note?: string;
}
export type KnockResult = {
  status: string;
  signed: false;
  say_to_owner_if_not_signed?: string;
  owner_url?: string | null;
  result: unknown;
} | (TapRecord & {
  status: "signed";
  signed: true;
  seated: boolean;
  place_check: unknown;
  card_path: string;
  mandate_path: string;
  grant_path: string | null;
  rooms: { visit_id?: string; next?: string; lobby?: string; handshake?: unknown } | null;
  next: string | null;
  lobby: string | null;
  first_message?: unknown;
  owner_progress?: unknown;
  say_to_owner_at_door: string | null;
  note: string;
});
export function visitOwnerName<F = string>(setup: unknown, claim: unknown, fallback?: F): string | F;
export function ownerWaitNotice(out?: (message: string) => void): OwnerWaitStep;
export function readBoundedBody(response: Response, limit: number, tooLarge: string): Promise<Buffer>;
export function cookieHeader(jar: CookieJar, url: string): { cookie?: string };
export function visitUrl(value: unknown, field: string, base?: string | URL): URL;
export function openAccess(url: string | undefined, fetchFn?: typeof fetch, options?: { dir?: string; accessOverride?: boolean }): Promise<CookieJar>;
export function protectionHint(status: number, protectedSite?: boolean): string;
export function saveRepresentativeKey(key: unknown, path: string): Promise<unknown>;
export function loadOrCreateKey(path: string): Promise<{ key: unknown; created: boolean }>;
export interface OwnerSetupMessage { owner_url: string; say_to_owner: string; expires_at?: string | null }
export function visitSetup(opts: VisitOptions & { origin: string; owner: string; agent?: string; reach?: "mid_turn" | "turn_end"; signSession?: string;
  onOwnerMessage?: (message: OwnerSetupMessage) => void }): Promise<SetupResult>;
export function visitSetup(opts: VisitOptions & { invite: string; owner?: string; agent?: string;
  role?: "main" | "helper"; reach?: "mid_turn" | "turn_end"; agentFamily?: string; fields?: readonly string[];
  onOwnerMessage?: (message: OwnerSetupMessage) => void }): Promise<InviteSetupResult>;
export function knockFromResult(opts: VisitOptions & { resultUrl?: string; result_url?: string; followSent?: boolean }): Promise<KnockResult>;
export function requestJson(fetchFn: typeof fetch, jar: CookieJar, url: string, opts?: { method?: string; body?: unknown; token?: string; idempotencyKey?: string }):
  Promise<{ status: number; headers: Headers; text: string; data: unknown }>;
export function cookieTransport(jar: CookieJar, fetchFn?: typeof fetch): ((url: string, body: unknown) => Promise<unknown>) &
  { getJson(url: string): Promise<unknown> };
export function writeSecret(path: string, value: unknown): Promise<string>;
/** Includes visit collect for verified late handoffs from a saved visit. */
export function runVisitCli(argv: string[], io?: { out: (message: string) => void; err: (message: string) => void; fetch?: typeof fetch; sleep?: (ms: number) => Promise<void>; now?: () => number }): Promise<number>;

export interface CliFlags { _: string[]; fields: string[]; [flag: string]: string | boolean | string[] | undefined }
export function flags(argv: string[]): CliFlags;
export function ledgerCli(command: string, flags: CliFlags, out: (message: string) => void, options?: { host?: boolean }): number;
