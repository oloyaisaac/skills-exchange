import test from "node:test";
import assert from "node:assert/strict";
import { hasVerifiedCollectionSuccess, hasRecordedEscrowApplication } from "../lib/collectionEvidence.js";
import { decideRefund } from "../lib/refund.js";
const verified = { status: "SUCCESSFUL", successEvidenceVersion: 1, amount: 50000,
  currency: "UGX", providerReferenceId: "ref", escrowLockedAt: 1234 };

test("FULL-001: verified provider success and applied escrow remain independent facts", () => {
  assert.equal(hasVerifiedCollectionSuccess(verified), true);
  assert.equal(hasRecordedEscrowApplication(verified), true);
  assert.equal(hasVerifiedCollectionSuccess({ ...verified, escrowLockedAt: null }), true);
  assert.equal(hasRecordedEscrowApplication({ ...verified, escrowLockedAt: null }), false);
});

test("FULL-001: historical SUCCESS and unversioned SUCCESSFUL are never silently certified", () => {
  for (const status of ["SUCCESS", " successful ", "PENDING", "FAILED", "UNKNOWN", "NEEDS_RECONCILIATION", null]) {
    const row = { ...verified, status };
    assert.equal(hasVerifiedCollectionSuccess(row), false);
    assert.equal(hasRecordedEscrowApplication(row), false);
    assert.equal(decideRefund(row, 10000).kind, "REJECT");
  }
  for (const successEvidenceVersion of [undefined, null, "1", 0, 2]) {
    assert.equal(decideRefund({ ...verified, successEvidenceVersion }, 10000).kind, "REJECT");
  }
});

test("FULL-010: a truthy escrow marker is not an application timestamp", () => {
  for (const escrowLockedAt of [0, -1, Infinity, NaN, true, "1234", {}, { toMillis: () => "1234" }, { toMillis: () => { throw Error("bad timestamp"); } }]) {
    const row = { ...verified, escrowLockedAt };
    assert.equal(hasRecordedEscrowApplication(row), false);
    assert.equal(decideRefund(row, 10000).kind, "REJECT");
  }
  assert.equal(hasRecordedEscrowApplication({ ...verified, escrowLockedAt: { toMillis: () => 1234 } }), true);
});

test("FULL-010: refund inputs cannot coerce currency or fractional/string monetary values", () => {
  assert.equal(decideRefund(verified, 10000).kind, "REFUND");
  for (const requested of ["10000", null, true, 0.1, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(decideRefund(verified, requested).kind, "REJECT");
  }
  for (const currency of [undefined, null, "USD", "ugx", ""]) {
    assert.equal(decideRefund({ ...verified, currency }, 10000).kind, "REJECT");
  }
  assert.equal(decideRefund({ ...verified, amount: "50000" }, 10000).kind, "REJECT");
});
