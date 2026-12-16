// FULL-039 SOURCE contracts only: no Firestore rules interpreter, Kotlin execution or SDK mock.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const code = source => source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
const rules = code(read("firestore.rules"));
const source = code(read("app/src/main/java/com/example/data/remote/FirebaseService.kt"));
const repository = code(read("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt"));
const verification = rules.match(/match \/verification\/\{docId\}\s*\{([^}]+)\}/)?.[1];
const legacyHeader = "    suspend fun submitGuarantorVerification(\n        workerId: String,";
const legacyStart = source.indexOf(legacyHeader);
const legacyEnd = source.indexOf("    fun streamChatMessages(", legacyStart);
const legacy = source.slice(legacyStart, legacyEnd);

test("FULL-039: unused verification bucket has no client mutation grant, including reviewers", () => {
  assert.ok(verification);
  assert.match(verification, /allow write:\s*if false;/);
  for (const [, actions, expression] of verification.matchAll(/allow\s+([^:;]+):\s*if\s*([^;]+);/g)) {
    if (actions.trim() !== "read") assert.equal(expression.trim(), "false");
  }
});

test("FULL-039: unused verification bucket retains its existing owner and identity-reviewer reads", () => {
  assert.equal(verification?.match(/allow read:\s*if\s*([^;]+);/)?.[1].trim(), "isDocOwner(userId) || canReadKyc()");
});

test("FULL-039: retired guarantor overload is an unconditional failure with no consent or SDK side effects", () => {
  assert.ok(legacyStart >= 0 && legacyEnd > legacyStart);
  assert.match(legacy, /\): Boolean\s*\{\s*return false\s*\}\s*$/);
  assert.doesNotMatch(legacy, /\b(?:firestore|auth|recordGuarantorConsent|getHttpsCallable)\b|\.collection\(|\.delete\(|\.set\(|\.update\(/);
  assert.doesNotMatch(source, /\bfileGuarantorSubmission\b/);
});

test("FULL-039: live guarantor submission remains on the typed server callable overload", () => {
  const start = source.indexOf("    suspend fun submitGuarantorVerification(\n        guarantors: List<GuarantorEntity>,");
  const end = source.indexOf("    suspend fun blockUser(", start);
  assert.ok(start >= 0 && end > start);
  const live = source.slice(start, end);
  assert.match(live, /val callable = "submitGuarantorVerification"/);
  assert.match(live, /getHttpsCallable\(callable\)/);
  assert.match(live, /\): GuarantorSubmissionOutcome/);
  assert.match(live, /throw cancelled/);
  assert.doesNotMatch(live, /\.collection\(/);
  const call = repository.match(/val outcome = firebaseService\.submitGuarantorVerification\(([\s\S]*?)\n        \)/)?.[1];
  assert.ok(call);
  assert.match(call, /guarantors = uploaded/);
  assert.match(call, /consentVersion = ConsentVersions\.GUARANTOR_VERSION/);
  assert.doesNotMatch(call, /workerId\s*=/);
});
