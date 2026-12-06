// SPDX-License-Identifier: Apache-2.0

const states = new Set(["your_turn", "waiting_on_host", "waiting_on_owner", "preparing_farewell", "homecoming_ready", "closed"]);
const actions = new Set(["door_tool", "read_turns", "bring_home"]);
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const turn = (value) => Number.isSafeInteger(value) && value >= 0;
const seconds = (value) => Number.isFinite(value) && value >= 0;
const identifier = (value) => typeof value === "string" && /^[\w.-]+$/.test(value) && value !== "." && value !== "..";
const waitingWords = /\b(?:wait(?:s|ed|ing)?|hold (?:on|off|tight|for)|stand by|(?:host|owner) (?:is |are )?(?:joining|choosing)|preparing (?:your|the) farewell)\b/i;

export function actionBeforeWait(handoff) {
  const firstWait = handoff.do.findIndex(({ op }) => op === "wait");
  if (firstWait !== -1 && handoff.do.slice(firstWait + 1).some(({ op }) => actions.has(op))) return false;
  const wait = handoff.line.search(waitingWords);
  if (wait === -1) return true;
  const before = handoff.line.slice(0, wait);
  return handoff.do.every((step) => {
    if (step.op === "read_turns") return /\bread\b/i.test(before);
    if (step.op === "bring_home") return /\b(?:bring|fetch|leave|collect|take[ -]home)\b/i.test(before);
    if (step.op === "door_tool") return handoff.line.includes(step.tool) ? before.includes(step.tool) :
      /\b(?:call|(?:open|read) the menu)\b/i.test(before);
    return true;
  });
}

export function validateHandoff(handoff) {
  const invalid = (reason) => ({ ok: false, reason });
  if (!object(handoff) || handoff.v !== 1 || typeof handoff.state !== "string") return invalid("invalid_handoff");
  if (!states.has(handoff.state)) return { ok: true, fallback: "unknown_state" };
  if (!Array.isArray(handoff.do) || typeof handoff.line !== "string" || !handoff.line.trim() ||
      /[\p{Cc}\p{Cf}\u2028\u2029<>]|(?:\b(?:https?|file):|\/\/)|\bBearer\s+\S+/iu.test(handoff.line) ||
      (Object.hasOwn(handoff, "after_n") && !turn(handoff.after_n)) ||
      (Object.hasOwn(handoff, "retry_after_s") && !seconds(handoff.retry_after_s)) ||
      (Object.hasOwn(handoff, "resend") && handoff.resend !== false)) return invalid("invalid_handoff");
  if (handoff.state.startsWith("waiting_") && (handoff.resend !== false || !seconds(handoff.retry_after_s))) {
    return invalid("invalid_waiting_state");
  }
  for (const step of handoff.do) {
    if (!object(step) || typeof step.op !== "string") return invalid("invalid_step");
    if (step.op === "door_tool") {
      if (!identifier(step.door) || !identifier(step.tool) || (Object.hasOwn(step, "args") && !object(step.args))) return invalid("invalid_step");
    } else if (step.op === "wait") {
      if (!["host", "owner"].includes(step.for) || !seconds(step.retry_after_s)) return invalid("invalid_step");
    } else if (step.op === "read_turns") {
      if (!turn(step.after)) return invalid("invalid_step");
    } else if (step.op !== "bring_home") {
      return { ok: true, fallback: "unknown_op" };
    }
  }
  return actionBeforeWait(handoff) ? { ok: true } : invalid("action_before_wait");
}

export function handoffKey(handoff, step) {
  const door = step.op === "door_tool" ? step : {};
  return JSON.stringify([handoff.after_n ?? null, step.op, door.door ?? null, door.tool ?? null]);
}

function sameOrigin(value, origin) {
  if (typeof origin !== "string" || typeof value !== "string" || !value.trim()) return false;
  try {
    const url = new URL(value, origin);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password && url.origin === new URL(origin).origin;
  } catch {
    return false;
  }
}

export function handoffDoorRefusal(step, claim, origin) {
  if (!object(claim?.doors) || !Object.hasOwn(claim.doors, step.door) || !object(claim.doors[step.door])) return "door_not_in_claim";
  const door = claim.doors[step.door];
  if (!Array.isArray(door.actions) || !door.actions.includes(step.tool)) return "tool_not_in_actions";
  if (![door.places, door.mcp].every((url) => sameOrigin(url, origin))) return "cross_origin_door";
}

function knownStep(step) {
  switch (step.op) {
    case "door_tool": return { op: step.op, door: step.door, tool: step.tool, ...(step.args && { args: step.args }) };
    case "read_turns": return { op: step.op, after: step.after };
    case "wait": return { op: step.op, for: step.for, retry_after_s: step.retry_after_s };
    default: return { op: step.op };
  }
}

export function planHandoff(handoff, { claim, origin, done } = {}) {
  const verdict = validateHandoff(handoff);
  if (!verdict.ok || verdict.fallback) return { run: [], refused: [{ reason: verdict.reason ?? verdict.fallback }] };
  const seen = new Set(done);
  const run = [], refused = [];
  for (const input of handoff.do) {
    const step = knownStep(input);
    const reason = step.op === "door_tool" && handoffDoorRefusal(step, claim, origin);
    if (reason) {
      refused.push({ reason });
      continue;
    }
    const key = handoffKey(handoff, step);
    if (seen.has(key)) continue;
    seen.add(key);
    run.push(step);
  }
  return { run, refused };
}
