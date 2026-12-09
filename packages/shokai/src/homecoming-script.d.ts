// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh
export const SIGNED_QUIET: string;
export const DELIVERED_QUIET: string;
export const AFTER_LINK_QUIET: string;
export function headingHomeGuidance(place: string): string;
export function formatHomecomingScript(input?: {
  attachments?: Array<string | { file?: string; path?: string; local_path?: string }>;
  delivery?: string;
  homecoming?: string[];
  story?: string;
  includePostcard?: boolean;
  postcardOnly?: boolean;
}): string[];
