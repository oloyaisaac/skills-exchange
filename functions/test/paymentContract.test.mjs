import test from "node:test";
import assert from "node:assert/strict";
import {
  COLLECTION_PURPOSE,
  COLLECTION_PROVIDER,
  PAYMENT_CURRENCY,
  buildPaymentAuditEvent,
  collectionIdempotencyKey,
  createCollectionPayment,
  isCanonicalCollectionPayment,
  mayApplyProviderStateTransition,
  paymentAuditEventId,
} from "../lib/paymentContract.js";

const input = {
  transactionId: "MOMO-reference-1",
  providerReferenceId: "reference-1",
  jobId: "job-1",
  clientUid: "customer-1",
  amount: 50_000,
  createdAt: 1_700_000_000_000,
};

function payment(overrides = {}) {
  return createCollectionPayment({ ...input, ...overrides });
}

test("FULL-001: collection contract pins UGX, provider, purpose, customer/job and server identity", () => {
  const record = payment();
  assert.equal(PAYMENT_CURRENCY, "UGX");
  assert.equal(record.currency, "UGX");
  assert.equal(record.provider, COLLECTION_PROVIDER);
  assert.equal(record.purpose, COLLECTION_PURPOSE);
  assert.equal(record.transactionId, input.transactionId);
  assert.equal(record.providerReferenceId, input.providerReferenceId);
  assert.equal(record.jobId, input.jobId);
  assert.equal(record.clientUid, input.clientUid);
  assert.equal(record.amount, 50_000);
  assert.equal(record.status, "INITIATED");
  assert.equal(record.initiationState, "INITIATED");
  assert.equal(record.reconciliationState, "NOT_REQUIRED");
  assert.equal(isCanonicalCollectionPayment(record), true);
});

test("FULL-001: idempotency is stable per job/customer/purpose and does not use client input", () => {
  const first = collectionIdempotencyKey(input.jobId, input.clientUid);
  assert.equal(first, collectionIdempotencyKey(input.jobId, input.clientUid));
  assert.notEqual(first, collectionIdempotencyKey("job-2", input.clientUid));
  assert.notEqual(first, collectionIdempotencyKey(input.jobId, "customer-2"));
  assert.match(first, /^collection_v1_[0-9a-f]{64}$/);
  assert.equal(first.includes(input.clientUid), false);
});

test("FULL-001: identifiers and UGX amounts are exact, path-safe and never coerced", () => {
  for (const invalid of [
    { transactionId: "../other" },
    { providerReferenceId: "ref/other" },
    { jobId: "job/other" },
    { jobId: "job" + String.fromCharCode(0) + "other" },
    { clientUid: "customer/other" },
    { amount: 0 },
    { amount: -1 },
    { amount: 10.5 },
    { amount: Number.MAX_SAFE_INTEGER + 1 },
    { createdAt: "1700000000000" },
  ]) {
    assert.throws(() => payment(invalid), /safe job and authenticated customer identity|versioned UGX payment contract/);
  }
  const record = payment();
  assert.equal(isCanonicalCollectionPayment({ ...record, amount: "50000" }), false);
  assert.equal(isCanonicalCollectionPayment({ ...record, currency: "USD" }), false);
  assert.equal(isCanonicalCollectionPayment({ ...record, purpose: "PAYOUT" }), false);
  assert.equal(isCanonicalCollectionPayment({ ...record, provider: "AIRTEL_MONEY" }), false);
  assert.equal(isCanonicalCollectionPayment({ ...record, idempotencyKey: "collection_v1_" + "a".repeat(64) }), false);
});

test("FULL-001: automatic status transitions are one-way for terminal provider outcomes", () => {
  assert.equal(mayApplyProviderStateTransition("INITIATED", "PENDING"), true);
  assert.equal(mayApplyProviderStateTransition("INITIATED", "UNKNOWN"), true);
  assert.equal(mayApplyProviderStateTransition("UNKNOWN", "SUCCESSFUL"), true);
  assert.equal(mayApplyProviderStateTransition("PENDING", "FAILED"), true);
  assert.equal(mayApplyProviderStateTransition("SUCCESSFUL", "REVERSED"), false);
  assert.equal(mayApplyProviderStateTransition("FAILED", "SUCCESSFUL"), false);
  assert.equal(mayApplyProviderStateTransition("EXPIRED", "PENDING"), false);
  assert.equal(mayApplyProviderStateTransition("REVERSED", "SUCCESSFUL"), false);
  assert.equal(mayApplyProviderStateTransition("SUCCESSFUL", "SUCCESSFUL"), true);
});

test("FULL-001: audit events bind identity and monetary purpose to an immutable sequence", () => {
  const record = payment();
  const event = buildPaymentAuditEvent(record, {
    sequence: 1,
    kind: "COLLECTION_RESERVED",
    fromStatus: null,
    toStatus: "INITIATED",
    initiationState: "INITIATED",
    reconciliationState: "NOT_REQUIRED",
    reason: "collection_reserved_before_provider_request",
    recordedAt: 1_700_000_000_000,
  });
  assert.equal(paymentAuditEventId(event.sequence), "event_0000000001");
  for (const field of ["transactionId", "providerReferenceId", "jobId", "clientUid", "provider", "amount", "currency", "purpose", "idempotencyKey"]) {
    assert.equal(event[field], record[field], `${field} must remain bound in the event`);
  }
  assert.equal(event.fromStatus, null);
  assert.equal(event.toStatus, "INITIATED");
  assert.equal(event.paymentContractVersion, 1);
  assert.throws(() => paymentAuditEventId(0), /positive safe integer/);
  assert.throws(() => buildPaymentAuditEvent(record, {
    sequence: 2,
    kind: "COLLECTION_RESERVED",
    fromStatus: null,
    toStatus: "SUCCESS",
    initiationState: "INITIATED",
    reconciliationState: "NOT_REQUIRED",
    reason: "invalid",
    recordedAt: 1_700_000_000_001,
  }), /audit event is invalid/);
  assert.throws(() => buildPaymentAuditEvent(record, {
    sequence: 2,
    kind: "PROVIDER_STATUS_OBSERVED",
    fromStatus: "INITIATED",
    toStatus: "PENDING",
    initiationState: "ACCEPTED",
    reconciliationState: "NOT_REQUIRED",
    reason: "sequence mismatch",
    recordedAt: 1_700_000_000_001,
  }), /audit event is invalid/);
  assert.throws(() => buildPaymentAuditEvent(record, {
    sequence: 1,
    kind: "UNRECOGNIZED",
    fromStatus: null,
    toStatus: "INITIATED",
    initiationState: "INITIATED",
    reconciliationState: "NOT_REQUIRED",
    reason: "invalid kind",
    recordedAt: 1_700_000_000_001,
  }), /audit event is invalid/);
});
