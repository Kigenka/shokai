// SPDX-License-Identifier: Apache-2.0
// By YSY
export function keyringName(reference: string): string | null;
export function keyringTool(platform?: string): "secret-tool" | "security" | null;
export function keyringToolAvailable(): Promise<boolean>;
export function readKeyring(name: string, tool?: "secret-tool" | "security" | null): Promise<string | null>;
export function writeKeyring(name: string, text: string, tool?: "secret-tool" | "security" | null): Promise<void>;
export function withKeyringLock<T>(name: string, operation: () => Promise<T>): Promise<T>;
