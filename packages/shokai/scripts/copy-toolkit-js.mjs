// SPDX-License-Identifier: Apache-2.0
// The visit toolkit modules are plain JavaScript with hand-written declarations (src/*.js + src/*.d.ts).
// tsc does not emit them, so copy them next to the compiled output after `tsc -p .`.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODULES = ["alg-registry", "handoff", "handbook", "homecoming-script", "host-toolkit", "ledger", "owner-pacing", "retry", "shelf", "toolkit", "tour", "visit", "visit-keyring"];
mkdirSync(join(root, "dist/src"), { recursive: true });
for (const m of MODULES) for (const ext of [".js", ".d.ts"]) copyFileSync(join(root, "src", m + ext), join(root, "dist/src", m + ext));
console.log(`copied ${MODULES.length} toolkit modules into dist/src`);
