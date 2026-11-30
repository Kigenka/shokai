import type { DateInput, Money } from "./toolkit.js";
export interface Caps {
  currency: string;
  per_visit_minor: number;
  per_day_minor: number;
  per_month_minor: number;
}
export interface GrantInput {
  place: string;
  scope: string;
  max_size?: number;
  granted_via: "tap" | "owner_words";
  note?: string;
}
export interface StandingGrant extends GrantInput {
  id: string;
  granted_at: string;
  revoked_at?: string;
}
export interface SpendInput extends Money {
  place: string;
  visit_id: string;
  at?: DateInput;
  what?: string;
}
export type SpendDecision = { ok: true } | {
  ok: false;
  needs_tap: true;
  cap: "per_visit" | "per_day" | "per_month" | "no_caps" | "currency";
  spent_minor: number;
  cap_minor: number | null;
  say_to_owner: string;
};
export interface Totals { today_minor: number; month_minor: number; visit_minor: number }
export interface ReceiptHistory {
  kind: "receipt";
  place: string;
  item: string;
  amount_minor: number | null;
  currency: string | null;
  pretend: boolean;
  approved_by_tap: true;
  test?: true;
  receipt_id: string;
  visit_id?: string;
  at: string;
}
export interface LedgerSummary extends Totals {
  real_only: true;
  visit_id: string | null;
  schema: "shokai-owner-ledger/0";
  brought_home?: string[];
  time_zone: string;
  caps: Caps | null;
  standing: StandingGrant[];
  history: ReceiptHistory[];
  spend: (SpendInput & { at: string })[];
  currency: string | null;
  by_currency: Record<string, Totals>;
  pretend: Totals & {
    label: string;
    currency: string | null;
    spend: (Omit<SpendInput, "visit_id"> & { visit_id?: string; at: string })[];
    by_currency: Record<string, Totals>;
  };
}
export interface Ledger {
  hasBroughtHome(digest: string): boolean;
  recordBroughtHome(digest: string): void;
  grant(input: GrantInput): StandingGrant;
  revoke(id: string): StandingGrant | null;
  hasStanding(place: string, scope: string, opts?: { size?: number }): boolean;
  setCaps(caps: Caps | null): Caps | null;
  checkSpend(input: SpendInput): SpendDecision;
  recordReceipt(input: Omit<ReceiptHistory, "kind" | "approved_by_tap" | "at"> & { at: DateInput }): ReceiptHistory;
  recordSpend(input: SpendInput & { approved_by_tap?: boolean }, opts?: { approved_by_tap?: boolean }): SpendDecision;
  summary(opts?: { at?: DateInput; place?: string; visit_id?: string }): LedgerSummary;
}
export function openLedger(path: string, opts?: { timeZone?: string }): Ledger;
