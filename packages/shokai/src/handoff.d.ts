export type HandoffState = "your_turn" | "waiting_on_host" | "waiting_on_owner" | "preparing_farewell" | "homecoming_ready" | "closed";
export type HandoffStep =
  | { op: "door_tool"; door: string; tool: string; args?: Record<string, unknown> }
  | { op: "wait"; for: "host" | "owner"; retry_after_s: number }
  | { op: "read_turns"; after: number }
  | { op: "bring_home" };
export interface Handoff {
  v: 1;
  state: HandoffState;
  line: string;
  do: HandoffStep[];
  retry_after_s?: number;
  resend?: false;
  after_n?: number;
}
export function validateHandoff(handoff: unknown): { ok: true; fallback?: "unknown_state" | "unknown_op" } | { ok: false; reason: string };
export function actionBeforeWait(handoff: Handoff): boolean;
export function handoffKey(handoff: Pick<Handoff, "after_n">, step: HandoffStep): string;
export function handoffDoorRefusal(step: Extract<HandoffStep, { op: "door_tool" }>, claim: unknown, origin: string | undefined): string | undefined;
export function planHandoff(handoff: unknown, context?: { claim?: unknown; origin?: string; done?: Iterable<string> }): {
  run: HandoffStep[];
  refused: { reason: string }[];
};
