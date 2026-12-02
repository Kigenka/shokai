import type { CliFlags, VisitOptions } from "./visit.js";
import type { DateInput, Environment, SavedTakeHomeFile, TakeawayReport } from "./toolkit.js";

export interface ShelfItem {
  id: string;
  label: string;
  kind: string;
  media_type: string;
  bytes: number;
  digest: string;
  url: string;
}
export interface Shelf {
  kind: "shokai.shelf";
  version: 1;
  place: { display_name: string; origin: string };
  items: ShelfItem[];
  issued_at: string;
  expires_at?: string;
}
export interface ShelfVerdict {
  ok: boolean;
  test: boolean;
  official: boolean;
  items: ShelfItem[];
  reasons: string[];
}
export function verifyShelf(signedShelf: unknown, hostCard: unknown, options?: { now?: DateInput }): ShelfVerdict;
export function hostShelf(flags: CliFlags, out: (line: string) => void, now?: () => number): Promise<number>;
export function visitShelf(command: "shelf" | "take", flags: CliFlags, options: VisitOptions, out: (line: string) => void): Promise<number>;
export function savedShelfReports(dir: string, environment?: Environment): Promise<(SavedTakeHomeFile | TakeawayReport)[]>;

export interface VisitDeliverable {
  name: string;
  label: string;
  url: string;
  media_type: string;
  bytes: number;
  sha256: string;
  hand_to: "owner";
  required: boolean;
}
export function collectDeliverables(rows: VisitDeliverable[], options: {
  origin: string; token?: string; fetch: typeof fetch; jar: Parameters<typeof import("./visit.js").cookieHeader>[0];
  out: string; trustedExternal: () => Promise<Array<{ url: string; digest: string; bytes: number; media_type: string }>>;
}): Promise<{ attachments: string[]; delivered_sha256: string[] }>;
