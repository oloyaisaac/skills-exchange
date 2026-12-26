// FULL-039: SOURCE contracts only. Not a Firestore-rules interpreter, emulator or Android execution.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const raw = readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8");
const rules = raw.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
function block(name) {
  const at = rules.indexOf(`match /${name}/{userId}`);
  assert.ok(at >= 0, name);
  const next = rules.slice(at + 1).search(/\n\s{4}match \//);
  return next < 0 ? rules.slice(at) : rules.slice(at, at + 1 + next);
}
function permission(name, action) {
  return block(name).match(new RegExp(`allow ${action}:\\s*if\\s*([^;]+);`))?.[1].trim();
}
function noOtherWriteAllow(name) {
  const statements = [...block(name).matchAll(/allow\s+([^:;]+):\s*if\s*([^;]+);/g)];
  for (const [, actions, condition] of statements) {
    if (actions.trim() !== "read") assert.equal(condition.trim(), "false", `${name}: ${actions}`);
  }
}

test("FULL-039: KYC intake cannot bypass the authenticated server submission/correction contracts", () => {
  assert.equal(permission("worker_kyc", "create"), "false");
  assert.doesNotMatch(block("worker_kyc"), /isKycClientSubmitted/);
  noOtherWriteAllow("worker_kyc");
});
test("FULL-039: no administrator client can rewrite KYC status, reviewer or evidence without the callable", () => {
  assert.equal(permission("worker_kyc", "update"), "false");
});
test("FULL-039: fresh authentication cannot erase a KYC decision or enable delete/recreate", () => {
  assert.equal(permission("worker_kyc", "delete"), "false");
});
test("FULL-039: no client can create, certify, rewrite or delete a training record", () => {
  for (const action of ["create", "update", "delete"]) assert.equal(permission("worker_training", action), "false");
  noOtherWriteAllow("worker_training");
});
test("FULL-039: owner and identity-reviewer reads remain without broadening read roles", () => {
  for (const name of ["worker_kyc", "worker_training"]) {
    assert.equal(permission(name, "read").replace(/\s+/g, " "), "isDocOwner(userId) || canReadKyc()");
  }
});
test("FULL-039: live Android KYC intake/correction and training status continue through server callables", () => {
  const source = readFileSync(new URL("../../app/src/main/java/com/example/data/remote/FirebaseService.kt", import.meta.url), "utf8");
  const from = source.indexOf("    suspend fun submitWorkerKycApplication(");
  const to = source.indexOf("    suspend fun uploadKycDocument(", from);
  assert.ok(from >= 0 && to > from);
  const submit = source.slice(from, to);
  for (const name of ["submitWorkerKyc", "resubmitWorkerKyc"]) assert.ok(submit.includes(`getHttpsCallable("${name}")`), name);
  assert.doesNotMatch(submit, /\.collection\(/);
  assert.ok(source.includes('getHttpsCallable("getMyWorkerTrainingState")'));
});
