import test from "node:test";
import assert from "node:assert/strict";
import { validateNewReconciliationCase, validateEvidenceFingerprint } from "../lib/reconciliationCase.js";

const valid = { requestId: "123e4567-e89b-42d3-a456-426614174000", subjectType: "WALLET", subjectId: "uid_worker_1", reason: "LEGACY_WALLET" };

test("case intake accepts only the bounded investigation envelope", () => {
  assert.deepEqual(validateNewReconciliationCase(valid), valid);
  for (const subjectType of ["COLLECTION", "PAYOUT", "REFUND"]) {
    for (const reason of ["UNKNOWN_OUTCOME", "CONFLICTING_EVIDENCE"]) {
      assert.ok(validateNewReconciliationCase({ ...valid, subjectType, reason }));
    }
  }
  assert.ok(validateNewReconciliationCase({ ...valid, reason: "UNKNOWN_OUTCOME" }));
  assert.ok(validateNewReconciliationCase({ ...valid, reason: "CONFLICTING_EVIDENCE" }));
});

test("case intake refuses arbitrary fields and invalid identifiers or reasons", () => {
  for (const input of [null, undefined, "object", [], {}, { ...valid, amount: 1 }, { ...valid, subjectId: "../wallet" },
    { ...valid, subjectId: "" }, { ...valid, subjectId: "a".repeat(129) }, { ...valid, subjectId: null },
    { ...valid, requestId: "x" }, { ...valid, requestId: 123 },
    { ...valid, requestId: "123e4567-e89b-12d3-a456-426614174000" },
    { ...valid, subjectType: "wallet" }, { ...valid, reason: "approved" },
    { ...valid, subjectType: "PAYOUT", reason: "LEGACY_WALLET" }]) {
    assert.equal(validateNewReconciliationCase(input), null);
  }
});

test("fingerprints accept only bounded metadata and never an evidence body", () => {
  const evidence = { caseId: valid.requestId, requestId: "123e4567-e89b-42d3-a456-426614174001", sourceType: "LOCAL_EXPORT", sha256: "a".repeat(64) };
  for (const sourceType of ["PROVIDER_RECORD", "LOCAL_EXPORT", "OTHER_DOCUMENT"]) {
    assert.deepEqual(validateEvidenceFingerprint({ ...evidence, sourceType }), { ...evidence, sourceType });
  }
  for (const input of [null, [], "x", {}, { ...evidence, file: "secret" }, { ...evidence, caseId: "bad" },
    { ...evidence, requestId: null }, { ...evidence, sourceType: "verified" },
    { ...evidence, sha256: "A".repeat(64) }, { ...evidence, sha256: "z".repeat(64) },
    { ...evidence, sha256: "a".repeat(63) }, { ...evidence, sha256: null }]) {
    assert.equal(validateEvidenceFingerprint(input), null);
  }
});
