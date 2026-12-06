import type { Language } from "./toolkit.js";

export interface HostIO {
  out(message: string): void;
  err(message: string): void;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}
export interface HostOptions extends Pick<HostIO, "fetch" | "sleep" | "now"> {
  dir?: string;
  origin?: string;
  key?: string;
}
export interface Host {
  appointed(...urls: (string | undefined)[]): Promise<void>;
  accept(visitId: string): Promise<{ guest_name: string; shokai: boolean; question: string | null }>;
  inbox(options?: { wait?: number }): Promise<{ questions: string[]; turns: string[] }>;
  say(text: string): Promise<void>;
  offer(name?: string): Promise<{ approval_url: string }>;
  postcard(): Promise<{ kind: string; bytes: number; owner_confirmation_needed: boolean }>;
  report(language?: Language): Promise<string>;
}
export const HOST_USAGE: string;
export function saveBearerHeaderFile(path: string, token: string): Promise<string>;
export function redactSessionReply(reply: unknown, savedPath: string): unknown;
export function openHost(options?: HostOptions): Promise<Host>;
export function runHostCli(argv: string[], io?: HostIO): Promise<number>;
