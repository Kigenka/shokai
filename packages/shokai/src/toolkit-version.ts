// SPDX-License-Identifier: Apache-2.0
const version = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([\w.-]+))?(?:\+[\w.-]+)?$/;

function compare(a: RegExpExecArray, b: RegExpExecArray): number {
  for (let part = 1; part <= 3; part++) {
    const left = BigInt(a[part]), right = BigInt(b[part]);
    if (left !== right) return left < right ? -1 : 1;
  }
  if (!a[4] || !b[4]) return Number(!a[4]) - Number(!b[4]);
  const left = a[4].split("."), right = b[4].split(".");
  for (let part = 0; part < Math.min(left.length, right.length); part++) {
    const x = left[part], y = right[part];
    if (x === y) continue;
    const nx = /^\d+$/.test(x), ny = /^\d+$/.test(y);
    if (nx && ny) return BigInt(x) < BigInt(y) ? -1 : 1;
    if (nx !== ny) return nx ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return left.length - right.length;
}

export function toolkitVersionError(value: unknown, { min, max }: { min: string, max: string }) {
  if (value === "http") return null;
  const received = typeof value === "string" && version.exec(value);
  const lower = version.exec(min), upper = version.exec(max);
  if (!lower || !upper || compare(lower, upper) > 0) throw new Error("Invalid toolkit version range.");
  if (!received || compare(received, lower) < 0) return "toolkit_too_old";
  return compare(received, upper) > 0 ? "toolkit_too_new" : null;
}
