// SPDX-License-Identifier: Apache-2.0
// By YSY
import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, mkdir, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

const SERVICE = "shokai-visit";

export function keyringName(reference) {
  if (typeof reference !== "string" || !reference.startsWith("keyring:")) return null;
  const name = reference.slice("keyring:".length);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(name)) {
    throw new Error("Use --key keyring:NAME with 1 to 64 letters, digits, dots, underscores or dashes, starting with a letter or digit.");
  }
  return name;
}

export function keyringTool(platform = process.platform) {
  if (platform === "linux") return "secret-tool";
  if (platform === "darwin") return "security";
  return null;
}

export async function keyringToolAvailable() {
  const tool = keyringTool();
  if (!tool) return false;
  for (const dir of (process.env.PATH ?? "/usr/bin:/bin").split(delimiter)) {
    try {
      await access(join(dir, tool), constants.X_OK);
      return true;
    } catch { /* Try the next directory on PATH. */ }
  }
  return false;
}

function run(tool, args, input) {
  return new Promise((resolve) => {
    const child = execFile(tool, args, { timeout: 2500, killSignal: "SIGKILL", maxBuffer: 4096 },
      (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, quiet: !stderr.trim() }));
    child.stdin.on("error", () => { /* The exit result also covers a closed pipe. */ });
    child.stdin.end(input);
  });
}

export async function readKeyring(name, tool = keyringTool()) {
  if (!tool) throw new Error("System keyring unavailable.");
  const result = tool === "security"
    ? await run(tool, ["find-generic-password", "-s", SERVICE, "-a", name, "-w"])
    : await run(tool, ["lookup", "service", SERVICE, "agent", name]);
  if (result.code === 0 && result.stdout.trim()) return result.stdout.trim();
  if (tool === "security" ? result.code === 44 : result.code === 1 && result.quiet) return null;
  throw new Error("System keyring lookup failed.");
}

export async function writeKeyring(name, text, tool = keyringTool()) {
  if (!tool) throw new Error("System keyring unavailable.");
  // security's interactive mode gets the command on stdin as well. The name is checked by keyringName.
  // Keep the exported value a single safe token for security's command parser.
  if (!/^shokai-ed25519-pkcs8:[A-Za-z0-9_-]+$/.test(text)) throw new Error("Invalid representative key export.");
  const result = tool === "security"
    ? await run(tool, ["-q", "-i"], `add-generic-password -U -s ${SERVICE} -a ${name} -w ${text}\n`)
    : await run(tool, ["store", "--label=Shokai agent key", "service", SERVICE, "agent", name], text + "\n");
  if (result.code !== 0) throw new Error("System keyring save failed.");
}

// The platform tools can replace entries. Serialize lookup and creation for the same name.
export async function withKeyringLock(name, operation) {
  const lock = join(tmpdir(), `${SERVICE}-${process.getuid?.() ?? "user"}-${name}.lock`);
  const deadline = Date.now() + 9000;
  for (;;) {
    try { await mkdir(lock, { mode: 0o700 }); break; }
    catch (error) {
      if (error.code !== "EEXIST") throw error;
      if (Date.now() >= deadline) throw new Error("The agent's keyring entry is busy. Try setup again.");
      await pause(25);
    }
  }
  try { return await operation(); }
  finally { await rmdir(lock); }
}
