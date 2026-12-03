import type { RetryOptions } from "./retry.js";
import type { CookieJar } from "./visit.js";
import type { OwnerPacingOptions } from "./owner-pacing.js";

export type Environment = "live" | "test";
export type Language = "en" | "ja";
export type DateInput = string | number | Date;
export type TapStatus = "signed" | "pending" | "waiting_for_passkey" | "waiting_for_tap" | "declined" | "expired" | `waiting_${string}`;
export interface DoorOptions { origin: string; places?: string; fetch: typeof fetch; jar?: CookieJar }
export interface TapOptions extends Omit<DoorOptions, "jar" | "fetch" | "origin"> {
  origin?: string;
  tapKind?: string;
  environment?: Environment;
  resultUrl: string;
  ownerJourneyUrl?: string | null;
  token?: string;
  placeName?: string | null;
  p25?: boolean;
  invitation?: boolean;
  fetch?: typeof fetch;
  retry?: RetryOptions;
  pacing?: OwnerPacingOptions;
  access?: string;
  dir?: string;
  timeZone?: string;
  language?: Language;
  now?: DateInput;
}
export interface TapRecord { place_name: string | null; recorded_at: string | null }
export interface TapResult extends TapRecord {
  place: { display_name: string; origin: string } | null;
  expires_at: string | null;
  outcome: { kind: string; line?: string; url?: string; digest?: string } | null;
  selection: string[] | null;
  test: boolean;
  status: TapStatus;
  signed: boolean;
  recorded_at_local: string | null;
  checked_at: string;
  resend_url: string | null;
  door_line: string | null;
  /** Empty after a signed or declined decision. Expired keepsake links can supply a closing line. */
  say_to_owner: string;
  next: unknown;
}
export function formatRecordedTime(iso: DateInput, opts?: { timeZone?: string; locale?: string; now?: DateInput }): string;
export function listingPlaceName(place: unknown): string | null;
export function placeFromDoor(options: DoorOptions): Promise<unknown>;
export function placeNameFromDoor(options: DoorOptions): Promise<string | null>;
export function tapRecord(result: unknown, fallbackPlace?: string | null): TapRecord;
export function tapExpiryLine(expiresAt: string | null | undefined, options?: { language?: string; timeZone?: string; now?: DateInput; always?: boolean }): string;
export function tapOwnerLine(status: string, place: string | null, link?: string | null, language?: string, options?: { expires_at?: string; timeZone?: string; now?: DateInput; kind?: string; recorded_at_local?: string }): string;
export function readTapResult(fetchFn: typeof fetch, jar: CookieJar, resultUrl: string, token?: string, protectedSite?: boolean, pacing?: OwnerPacingOptions): Promise<Record<string, unknown>>;
export function checkTap(options: TapOptions): Promise<TapResult>;

export function receiptRoom(item: unknown, door?: string): { room?: string; room_label?: string };
export interface TakeawayReport { label?: string; room?: string; room_label?: string; kind: string; origin?: string | null; report: string; kept?: boolean; test?: true }
export interface TakeawayResult extends Omit<TakeawayReport, "kind"> {
  kind: string | null;
  ok: boolean;
  kept: boolean;
  origin: string | null;
  size: string | number | null;
  material_for_owner: true;
  instructions: false;
  note: string;
  body?: unknown;
}
export function verifyTakeaway(item: unknown, hostCard: unknown, opts?: { allowedKinds?: readonly string[]; maxBytes?: number; placeOrigin?: string; shelfOrigins?: readonly string[]; environment?: Environment }): TakeawayResult;
export function verifyReply(reply: unknown, hostCard: unknown, kind: string): { ok: boolean; report: string };

export interface Money { amount_minor: number; currency: string }
export interface SavedTakeHomeFile {
  label: string;
  kind: string;
  bytes: number;
  digest: string;
  media_type: string;
  local_path: string;
  origin: string;
  place: string;
  test: boolean;
  report: string;
  kept: true;
}
export interface TripOptions {
  environment?: Environment;
  place_name: string;
  host_name: string;
  origin?: string | null;
  visit_id?: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  happened: readonly string[];
  takeaways: readonly TakeawayReport[];
  files?: readonly SavedTakeHomeFile[];
  image_path?: string;
  postcard_error?: string;
  pending?: boolean;
  spend: (Money & { pretend?: boolean }) | null;
  pretend_spend?: readonly Money[];
  language?: Language;
  timeZone?: string;
}
export interface TripProtocol {
  environment?: Environment;
  kind: "shokai.trip-report";
  version: 0;
  place_name: string;
  host_name: string;
  origin: string | null;
  visit_id: string | null;
  started_at: string | null;
  ended_at: string | null;
  takeaways: (TakeawayReport & { origin: string | null; kept: boolean })[];
  files: SavedTakeHomeFile[];
  image_path?: string;
  postcard_error?: string;
  pending?: boolean;
  spend: (Money & { pretend?: boolean }) | null;
  pretend_spend?: Money[];
}
export function tripReport(options: TripOptions): { protocol: TripProtocol; text: string };
export { verifyShelf } from "./shelf.js";
