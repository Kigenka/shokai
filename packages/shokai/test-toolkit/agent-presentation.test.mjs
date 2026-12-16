// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decideAgentAdmission } from "../dist/src/index.js";
import { presentationDoor } from "../dist/src/conformance/presentation-fixture.js";
import { runConformance } from "../dist/src/conformance/runner.js";

const run = async make => (await runConformance("", { levels: ["vectors"], implementation: { presentationDoor: make } }))
  .results.filter(row => ["vec.C316", "vec.C317"].includes(row.id)).map(row => row.status);

test("credential precedence and admission state vectors exercise the configured door", async () => {
  assert.deepEqual(await run(presentationDoor), ["pass", "pass"]);
  assert.deepEqual(await run(), ["skip", "skip"]);
});
test("admission vectors detect a leaked seat and a bypassed credential", async () => {
  const broken = selective => {
    const door = presentationDoor(selective);
    return { ...door, invite(kind, credential) {
      const result = door.invite(kind, selective ? "valid" : credential);
      if (result.reason_code === "POLICY_DENY") door.snapshot().spent++;
      return result;
    }};
  };
  assert.deepEqual(await run(broken), ["fail", "fail"]);
});
test("both spec mirrors carry the admission rules and the visitor skill gives the next step", () => {
  const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
  const spec = read("../../../SPEC.md");
  assert.equal(spec, read("../spec/SPEC.md"));
  assert.match(spec, /self-declared agent kind.*presentation hint.*credentials and signatures.*never grants access, replaces a credential or counts as verified/);
  assert.match(spec, /before any seat or commitment/);
  const detail = read("../../../docs/SPEC-DETAIL.md");
  assert.equal(detail, read("../spec/docs/SPEC-DETAIL.md"));
  for (const rule of spec.split("\n").filter(line => /\[C31[67]\]$/.test(line))) {
    assert.ok(detail.includes(rule));
  }
  assert.match(read("../agent-install/visitor/SKILL.md"), /real agent kind.*on every visit.*tell your owner.*share its link and stop.*Never retry under another kind/);
});

test("credential and leaflet checks reject plausible refusals with the wrong content", async () => {
  const mislabel = selective => {
    const door = presentationDoor(selective);
    return { ...door, invite(kind, credential) {
      const reply = door.invite(kind, credential);
      if (credential !== "valid") return { ...reply, reason_code: "POLICY_DENY" };
      if (reply.decision === "deny") return { ...reply, context_statement: { text: "/later", locale: "en" } };
      return reply;
    }};
  };
  assert.deepEqual(await run(mislabel), ["fail", "fail"]);
});

test("a matching kind still needs ordinary authorization", () => {
  const policy = { seatedKinds: ["Cedar"], explanation: "Fixture reason.", pointer: "/later", locale: "en", notBefore: "2030-01-01T00:00:00Z" };
  const refusal = { decision: "deny", reason_code: "POLICY_DENY" };
  for (const doorPolicy of [undefined, policy]) {
    const calls = [];
    const result = decideAgentAdmission("CEDAR", doorPolicy, () => { calls.push("credentials"); }, () => {
      calls.push("authorization");
      return refusal;
    });
    assert.equal(result, refusal);
    assert.deepEqual(calls, ["credentials", "authorization"]);
  }
});
