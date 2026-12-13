/**
 * The reconciliation evidence check must compare by VALUE, not by object identity.
 *
 * `completeAuditReconciliation` re-reads a reconciliation marker inside the transaction that completes
 * it, and refuses to proceed if the failure evidence has changed since the completion was based on:
 *
 *     for (const field of ["operation","entityType","entityId","failedAt","compensationStatus","auditStatus"])
 *       if (current[field] !== record[field]) throw failed-precondition
 *
 * `failedAt` is a Firestore Timestamp. The marker read outside the transaction and the one re-read
 * inside it are two DIFFERENT objects holding the same instant, so `!==` compared references and was
 * true for every marker that had a timestamp at all. Every completion failed -- the first legitimate
 * one and every idempotent replay alike.
 *
 * The defect reached CI, which is the point of these tests: the handler suite could not run locally
 * without a Firestore emulator, and the first run that could reach one failed on exactly this. These
 * exercise the comparison directly, so a regression is caught by the ordinary unit suite in seconds.
 *
 * The cases below are the ones the handler actually hands it: a string state, a Timestamp, a field
 * that is absent on both sides (a marker written before `compensationStatus` existed), and the two
 * shallow maps in `intendedBefore`/`intendedAfter`.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

// `lib/` is CommonJS; this suite is ESM like its neighbours.
const require = createRequire(import.meta.url);
const { sameEvidenceValue } = require("../../lib/index.js");

/** A stand-in with the same contract as a Firestore Timestamp: `isEqual` compares the instant. */
class FakeTimestamp {
  constructor(millis) {
    this.millis = millis;
  }
  isEqual(other) {
    return other instanceof FakeTimestamp && other.millis === this.millis;
  }
}

test("two reads of the same instant are the same evidence", () => {
  // THE DEFECT: distinct objects, one instant. `!==` said "changed"; the answer is "the same".
  const outsideTransaction = new FakeTimestamp(1_700_000_000_000);
  const insideTransaction = new FakeTimestamp(1_700_000_000_000);
  assert.notEqual(outsideTransaction, insideTransaction, "the fixture must be two distinct objects");
  assert.equal(sameEvidenceValue(insideTransaction, outsideTransaction), true);
});

test("a genuinely different instant is a change", () => {
  assert.equal(sameEvidenceValue(new FakeTimestamp(1_000), new FakeTimestamp(2_000)), false);
});

test("an absent field on both sides counts as unchanged", () => {
  // `compensationStatus` is not written on every marker. A field absent from both reads is not a
  // change, and must not block a completion that is otherwise valid.
  assert.equal(sameEvidenceValue(undefined, undefined), true);
});

test("present on one side and absent on the other is a change", () => {
  assert.equal(sameEvidenceValue(undefined, "COMPENSATED"), false);
  assert.equal(sameEvidenceValue("COMPENSATED", undefined), false);
});

test("scalars compare by equality", () => {
  assert.equal(sameEvidenceValue("MISSING", "MISSING"), true);
  assert.equal(sameEvidenceValue("MISSING", "RECORDED"), false);
  assert.equal(sameEvidenceValue(7, 7), true);
  assert.equal(sameEvidenceValue(7, 8), false);
  assert.equal(sameEvidenceValue(null, null), true);
});

test("the intended-state maps compare structurally", () => {
  const before = { isActivated: false, updatedAt: "absent" };
  assert.equal(sameEvidenceValue({ ...before }, before), true, "an equal copy is not a change");
  assert.equal(sameEvidenceValue({ isActivated: true, updatedAt: "serverTimestamp" }, before), false);
  assert.equal(sameEvidenceValue({ isActivated: false }, before), false, "a missing key is a change");
});

test("a timestamp nested in a map is compared by instant, not identity", () => {
  assert.equal(
    sameEvidenceValue(
      { isActivated: false, at: new FakeTimestamp(1_000) },
      { isActivated: false, at: new FakeTimestamp(1_000) }
    ),
    true
  );
});

test("tampering with the evidence is still refused", () => {
  // The check exists so a completion cannot be applied to a record whose evidence was rewritten
  // underneath it. Value comparison must not have weakened that: every mutation is still detected.
  const original = {
    operation: "WORKER_ACTIVATE",
    entityType: "providers",
    entityId: "worker_1",
    auditStatus: "MISSING",
    failedAt: new FakeTimestamp(1_000),
  };
  const mutations = {
    operation: "WORKER_DEACTIVATE",
    entityType: "jobs",
    entityId: "worker_2",
    auditStatus: "RECORDED",
    failedAt: new FakeTimestamp(2_000),
  };
  for (const [field, value] of Object.entries(mutations)) {
    assert.equal(
      sameEvidenceValue(value, original[field]),
      false,
      `${field} was rewritten and the change must be detected`
    );
  }
});
