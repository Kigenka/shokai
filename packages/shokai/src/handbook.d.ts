export interface HostHandbook {
  kind: "shokai.host_handbook";
  version: 1;
  place: { display_name: string; origin: string };
  host: { name: string; backup_name?: string };
  sections: Record<string, string>;
  issued_at: string;
}
export interface HandbookInput {
  place: string;
  origin: string;
  hostName: string;
  backupName?: string;
  sections: Record<string, string>;
  issuedAt?: string;
}
export interface HandbookVerdict {
  ok: boolean;
  digest: string | null;
  test: boolean;
  why: string | null;
}
export function buildHandbook(input: HandbookInput): HostHandbook;
export function handbookDigest(payload: HostHandbook): string;
export function verifyHandbook(envelope: unknown, options: { origin: string; owner?: unknown }): HandbookVerdict;
export function handbookPrompt(payload: HostHandbook, options?: { as?: "main" | "backup" }): string;
