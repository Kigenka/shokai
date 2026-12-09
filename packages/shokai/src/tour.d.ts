import type { VisitDeliverable } from "./shelf.js";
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
  onOwnerHold?: () => void;
  onHeadingHome?: (guidance: string) => void | Promise<void>;
  onHandoff?: (handoff: unknown, reply: unknown) => void;
  onHomecomingReady?: (event: {
    event: "homecoming_ready";
    attachments: string[];
    includePostcard: boolean;
    postcardAttachment?: string;
    postcardOnly?: boolean;
    delivery: string;
  }) => void | Promise<void>;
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
  includePostcard?: boolean; postcardAttachment?: string; waitingForPostcard?: boolean;
  delivery?: string;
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
  includePostcard?: boolean; postcardAttachment?: string; waitingForPostcard?: boolean;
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
export interface VisitTurnFields {
  room_turns?: Record<string, number>;
  closing_turns?: Record<string, number>;
  closing_note?: string;
  door_farewell_fallback?: number;
  waiting_for_owner?: string;
  owner_present?: boolean;
  owner_present_at?: string;
  owner_present_source?: string;
  take_home_ready?: boolean;
  visit_complete?: boolean;
  owner_choice?: unknown;
  held_choices?: unknown;
  deliverables?: VisitDeliverable[];
  deliverables_pending?: boolean;
  prefetch_deliverables?: VisitDeliverable[];
  hosting_finished?: boolean;
  heading_home?: string;
}
export interface TurnBatch extends VisitTurnFields { turns: Turn[]; cursor?: number; hint?: unknown; host_reply?: boolean }
export type ProcessTurns = (batch: TurnBatch) => void | Promise<void>;
export interface Tour {
  readonly placeName: string;
  readonly hostName: string;
  headingHome(): string;
  conversation: boolean;
  refreshVisit(): Promise<void>;
  turns(options?: { all?: boolean; after?: number; wait?: number; hostOnly?: boolean; waitForHost?: boolean; process?: ProcessTurns; onWelcome?: (turn: Turn) => void | Promise<void> }): Promise<TurnBatch & { cursor: number }>;
  speaker(turn: Turn): string;
  say(text: string): Promise<VisitTurnFields & { ok?: boolean; status?: string; note?: string }>;
  feedback(note: string, kind?: "technical" | "experience"): Promise<unknown>;
  homecoming(options?: OutputOptions & { delivered?: boolean }): Promise<{ attachments: string[]; includePostcard?: boolean; postcardAttachment?: string; postcardOnly?: boolean; waitingForPostcard?: boolean; greeting?: string; delivery?: string; reply?: unknown }>;
  collect(result: { deliverables?: VisitDeliverable[]; outcome?: { deliverables?: VisitDeliverable[] } }, options?: OutputOptions): Promise<string[]>;
  receiptImage(options?: { out?: string }): Promise<string>;
  link(name: string, method: "GET" | "POST", body?: unknown): Promise<unknown>;
  redact(text: string): string;
  go(options?: GoOptions): Promise<GoResult>;
  spot(name: string, options?: OutputOptions & { post?: unknown }): Promise<unknown>;
  pick(room: string): Promise<unknown>;
  leave(options?: OutputOptions & { process?: ProcessTurns }): Promise<LeaveResult>;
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
export function reportFromFiles(options?: FileReportOptions): Promise<{ text: string; protocol: TripProtocol; homecoming: string[]; attachments: string[]; waitingForPostcard: boolean }>;
export function redactVisitText(text: string, token?: string | null): string;
export function redactReply<T>(value: T, token?: string | null): T;
export function loadHostCard(options: { origin: string; fetch?: typeof fetch; access?: string; place?: unknown; places?: string }): Promise<unknown>;
