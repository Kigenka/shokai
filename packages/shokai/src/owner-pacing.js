// SPDX-License-Identifier: Apache-2.0
import { setTimeout as delay } from "node:timers/promises";

const activeHold = /^(?:waiting_for_owner|wait_for_owner|hold_while_watched|held_for_owner|owner_waiting)$/i;
const holdText = /\b(?:the )?owner is (?:watching|following)\b|\b(?:wait(?:ing)?|hold(?:ing)?) (?:here |the moment )?for (?:the |your )owner\b/i;

export function ownerHoldDelay({ data, text, headers, status }, now = Date.now, interval = 5000) {
  const pace = data?.owner_pace ?? data?.pace_kind;
  const fields = [data, data?.error, data?.error?.data, data?.result?.structuredContent,
    typeof pace === "object" ? pace : null];
  const retry = fields.flatMap((field) => [field?.retry_after_s, field?.retry_after])
    .find((value) => (typeof value === "number" || (typeof value === "string" && value.trim())) &&
      Number.isFinite(Number(value)) && Number(value) >= 0);
  const header = headers?.get("retry-after");
  const notedHold = fields.some((field) => field && field.active !== false &&
    (field.waiting_for_owner === true || (typeof field.waiting_for_owner === "string" && field.waiting_for_owner.trim()) ||
     field.hold_while_watched === true ||
     [field.waiting_for, field.status, field.reason, field.reason_code, field.code, field.error_code, field.error, field.kind].some((value) => activeHold.test(value)) ||
     [field.message, field.note, field.why, field.text, field.error, field.courtesy?.text].some((value) => holdText.test(value))));
  const pacingConflict = status === 409 && (retry != null || header != null) &&
    (activeHold.test(pace) || /pac(?:e|ing)|dwell/i.test([data?.error, data?.code, data?.error?.code, data?.reason_code].join(" ")) ||
      !data?.error && !data?.code && !data?.error_code && !data?.reason_code);
  const paced = activeHold.test(pace) && (status >= 400 || data?.owner_present === true ||
    data?.owner_watching === true || retry != null || header != null ||
    (!data?.turns?.length && !data?.messages?.length && data?.ok !== true && !data?.status));
  if (!notedHold && !pacingConflict && !paced &&
      !(typeof data === "string" ? holdText.test(data) : !data && holdText.test(text))) return null;
  const headerDelay = header == null ? NaN : /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Number(now());
  return Math.max(50, retry != null ? Number(retry) * 1000 : Number.isFinite(headerDelay) ? headerDelay : interval);
}

export async function withOwnerPacing(request, {
  sleep = delay, now = Date.now, onHold, deadline = Infinity, interval, once = false, handoff = false,
} = {}) {
  for (;;) {
    const reply = await request();
    if (handoff && reply.status === 409 && reply.data && Object.hasOwn(reply.data, "handoff")) return reply;
    const retryAfter = ownerHoldDelay(reply, now, interval);
    if (retryAfter === null) return reply;
    onHold?.();
    const remaining = deadline - Number(now());
    if (once || remaining <= 0) return { ...reply, ownerHold: retryAfter };
    await sleep(Math.min(retryAfter, remaining));
    if (Number(now()) >= deadline) return { ...reply, ownerHold: retryAfter };
  }
}
