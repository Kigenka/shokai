// SPDX-License-Identifier: Apache-2.0
export interface OwnerPacingOptions {
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  onHold?: () => void;
  deadline?: number;
  interval?: number;
  once?: boolean;
  handoff?: boolean;
}
interface DoorReply { status: number; headers?: Headers; text?: string; data?: unknown }
export function ownerHoldDelay(reply: DoorReply, now?: () => number, interval?: number): number | null;
export function withOwnerPacing<T extends DoorReply>(request: () => Promise<T>, options?: OwnerPacingOptions): Promise<T & { ownerHold?: number }>;
