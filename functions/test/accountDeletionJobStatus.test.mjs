import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isTerminalForAccountDeletion } from "../lib/matching/jobStatusVocabulary.js";

test("FULL-044: terminal job spellings clear only the lifecycle check", () => {
  for (const status of ["COMPLETED", "PAYMENT_RELEASED", "RELEASED", "CANCELLED", "CANCELED", "EXPIRED"]) {
    assert.equal(isTerminalForAccountDeletion(status), true, status);
  }
});
test("FULL-044: every nonterminal Android enum and emitted Firestore state fails closed", () => {
  const entities = readFileSync(new URL("../../app/src/main/java/com/example/data/db/Entities.kt", import.meta.url), "utf8");
  const kotlin = readFileSync(new URL("../../app/src/main/java/com/example/util/JobStatusVocabulary.kt", import.meta.url), "utf8");
  const enumBody = entities.slice(entities.indexOf("enum class JobStatus"), entities.indexOf("companion object"));
  const terminal = new Set(["COMPLETED", "PAYMENT_RELEASED", "CANCELLED", "EXPIRED"]);
  const statuses = [...enumBody.matchAll(/\b([A-Z_]+)\("[A-Z_]+"\)/g)].map(match => match[1]);
  assert.equal(statuses.length, 13, "all current JobStatus enum members must be parsed");
  for (const status of statuses.filter(status => !terminal.has(status))) assert.equal(isTerminalForAccountDeletion(status), false, status);
  const arms = [...kotlin.slice(kotlin.indexOf("fun firestoreValue")).matchAll(/((?:JobStatus\.[A-Z_]+,?\s*)+)->\s*"([A-Z_]+)"/g)];
  assert.equal(arms.length, 9, "all current firestoreValue arms must be parsed");
  for (const [, locals, cloud] of arms) {
    const localStatuses = [...locals.matchAll(/JobStatus\.([A-Z_]+)/g)].map(match => match[1]);
    assert.equal(isTerminalForAccountDeletion(cloud), localStatuses.every(status => terminal.has(status)), cloud);
  }
  for (const status of ["QUOTE_ACCEPTED", "FUNDING_PENDING", "PROOF_SUBMITTED", "PAUSED"]) assert.equal(isTerminalForAccountDeletion(status), false);
});
test("FULL-044: malformed and future states are not coerced into terminal evidence", () => {
  for (const raw of [undefined, null, "", "completed", " COMPLETED", "COMPLETED ", "FUTURE_STATE", 0, true,
    ["COMPLETED"], { toString: () => "COMPLETED" }]) assert.equal(isTerminalForAccountDeletion(raw), false);
});
