import type { RetryOptions } from "./retry.js";
import type { Language, TakeawayReport, TripProtocol } from "./toolkit.js";

export interface TourOptions {
  grant?: string;
  key?: string;
  access?: string;
  dir?: string;
  fetch?: typeof fetch;
  retry?: RetryOptions;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export interface OutputOptions { out?: string }
export interface GoOptions extends OutputOptions {
  tableName?: string;
  tableLine?: string;
  language?: Language;
  spots?: string;
  leave?: boolean;
}
export interface LeaveResult {
  reply: unknown;
  homecoming: string[];
  pending: boolean;
  attachments: string[];
  files: { leave: string; trip: string; postcard?: string; receipt?: string; take_home?: string };
}
export interface GoResult {
  intro: unknown;
  lobby: unknown;
  spots: Record<string, unknown>;
  reply?: LeaveResult["reply"];
  homecoming?: string[];
  pending?: boolean;
  attachments?: string[];
  files?: LeaveResult["files"];
}
export interface Turn {
  n?: number;
  who?: string;
  role?: string;
  speaker?: string | { name?: string; display_name?: string; role?: string };
  name?: string;
  from?: string;
  text?: string;
  message?: string;
  [key: string]: unknown;
}
export interface Tour {
  readonly placeName: string;
  readonly hostName: string;
  conversation: boolean;
  refreshVisit(): Promise<void>;
  turns(options?: { all?: boolean; wait?: number; hostOnly?: boolean }): Promise<{ turns: Turn[]; cursor: number; hint?: unknown }>;
  speaker(turn: Turn): string;
  say(text: string): Promise<{ ok?: boolean; status?: string; note?: string }>;
  receiptImage(options?: { out?: string }): Promise<string>;
  link(name: string, method: "GET" | "POST", body?: unknown): Promise<unknown>;
  redact(text: string): string;
  go(options?: GoOptions): Promise<GoResult>;
  spot(name: string, options?: OutputOptions & { post?: unknown }): Promise<unknown>;
  pick(room: string): Promise<unknown>;
  leave(options?: OutputOptions): Promise<LeaveResult>;
  postcard(options?: OutputOptions): Promise<{ file: string | null; verification: TakeawayReport }>;
}
export interface FileReportOptions {
  input?: string;
  leave?: string;
  dir?: string;
  origin?: string;
  language?: Language;
  timeZone?: string;
  access?: string;
  fetch?: typeof fetch;
}
export function namedHost(...names: unknown[]): string | undefined;
export function openTour(options?: TourOptions): Promise<Tour>;
export function declaredShelfOrigins(dir: string, hostCard: unknown, origin?: string | null): Promise<string[]>;
export function reportFromFiles(options?: FileReportOptions): Promise<{ text: string; protocol: TripProtocol; homecoming: string[]; attachments: string[] }>;
export function redactVisitText(text: string, token?: string | null): string;
export function redactReply<T>(value: T, token?: string | null): T;
export function loadHostCard(options: { origin: string; fetch?: typeof fetch; access?: string; place?: unknown; places?: string }): Promise<unknown>;
