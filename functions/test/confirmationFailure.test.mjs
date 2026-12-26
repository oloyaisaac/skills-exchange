import test from "node:test";
import assert from "node:assert/strict";
import { commitFailedConfirmation } from "../lib/confirmationFailure.js";
import { confirmationRevision } from "../lib/confirmationUpdate.js";
import {
  buildPaymentAuditEvent,
  createCollectionPayment,
  paymentAuditEventId,
} from "../lib/paymentContract.js";
import { FakeFirestore } from "./support/fakeFirestore.mjs";

const base = createCollectionPayment({
  transactionId: "MOMO-ref-1",
  providerReferenceId: "ref-1",
  jobId: "job-1",
  clientUid: "customer-1",
  amount: 50_000,
  createdAt: 1_700_000_000_000,
});
const reservationEvent = buildPaymentAuditEvent(base, {
  sequence: 1,
  kind: "COLLECTION_RESERVED",
  fromStatus: null,
  toStatus: "INITIATED",
  initiationState: "INITIATED",
  reconciliationState: "NOT_REQUIRED",
  reason: "collection_reserved_before_provider_request",
  recordedAt: base.createdAt,
});
const pendingPayment = {
  ...base,
  status: "PENDING",
  initiationState: "ACCEPTED",
};

function makeDb(record = pendingPayment) {
  return new FakeFirestore({
    momo_transactions: { [record.transactionId === "MOMO-ref-1" ? record.transactionId : base.transactionId]: record },
    [`momo_transactions/${base.transactionId}/events`]: {
      [paymentAuditEventId(1)]: reservationEvent,
    },
  });
}

async function loadStored(db, transactionId = base.transactionId) {
  const snapshot = await db.collection("momo_transactions").doc(transactionId).get();
  return {
    ...snapshot.data(),
    transactionId,
    revision: confirmationRevision(snapshot.updateTime),
  };
}

async function read(db, path, id) {
  return (await db.collection(path).doc(id).get()).data() || null;
}

function failurePatch() {
  return {
    status: "FAILED",
    failureEvidenceVersion: 1,
    providerStatusEvidenceVersion: 1,
    providerExternalId: "job-1",
    lastStatusCheckAt: 1_700_000_000_100,
    lastStatusCheckReason: "provider_failed",
  };
}

test("FULL-001: independently verified provider failure commits status and audit atomically", async () => {
  const db = makeDb();
  const stored = await loadStored(db);
  const result = await commitFailedConfirmation(db, stored, failurePatch());
  assert.deepEqual(result, { applied: true });

  const saved = await read(db, "momo_transactions", stored.transactionId);
  assert.equal(saved.status, "FAILED");
  assert.equal(saved.failureEvidenceVersion, 1);
  assert.equal(saved.providerStatusEvidenceVersion, 1);
  assert.equal(saved.revision, undefined);
  assert.equal(saved.auditSequence, 2);
  assert.equal(saved.reconciliationState, "NOT_REQUIRED");
  const event = await read(db, `momo_transactions/${stored.transactionId}/events`, paymentAuditEventId(2));
  assert.equal(event.sequence, 2);
  assert.equal(event.kind, "PROVIDER_FAILURE_VERIFIED");
  assert.equal(event.fromStatus, "PENDING");
  assert.equal(event.toStatus, "FAILED");
  assert.equal(event.reason, "provider_failed");
  assert.equal(event.providerExternalId, undefined, "event does not duplicate unbounded provider data");
  for (const field of ["transactionId", "providerReferenceId", "jobId", "clientUid", "provider", "amount", "currency", "purpose", "idempotencyKey"]) {
    assert.equal(event[field], pendingPayment[field], `${field} remains bound in the event`);
  }
});

test("FULL-001: stale and terminal records cannot be overwritten by a failed provider answer", async () => {
  const db = makeDb();
  const stored = await loadStored(db);
  assert.deepEqual(await commitFailedConfirmation(db, { ...stored, revision: "stale" }, failurePatch()), { applied: false });
  assert.equal((await read(db, "momo_transactions", stored.transactionId)).status, "PENDING");
  assert.equal(await read(db, `momo_transactions/${stored.transactionId}/events`, paymentAuditEventId(2)), null);

  await db.collection("momo_transactions").doc(stored.transactionId).update({ status: "SUCCESSFUL" });
  const current = await loadStored(db);
  assert.deepEqual(await commitFailedConfirmation(db, current, failurePatch()), { applied: false });
  assert.equal((await read(db, "momo_transactions", stored.transactionId)).status, "SUCCESSFUL");
  assert.equal(await read(db, `momo_transactions/${stored.transactionId}/events`, paymentAuditEventId(2)), null);
  await db.collection("momo_transactions").doc(stored.transactionId).update({ status: " failed " });
  const lowerCaseTerminal = await loadStored(db);
  assert.deepEqual(await commitFailedConfirmation(db, lowerCaseTerminal, failurePatch()), { applied: false });
  assert.equal((await read(db, "momo_transactions", stored.transactionId)).status, " failed ");
});

test("FULL-001: audit sequence collision aborts the failure status write atomically", async () => {
  const db = makeDb();
  const stored = await loadStored(db);
  const eventPath = `momo_transactions/${stored.transactionId}/events`;
  const eventId = paymentAuditEventId(2);
  await db.collection(eventPath).doc(eventId).set({ sequence: 2, kind: "preexisting" });
  await assert.rejects(commitFailedConfirmation(db, stored, failurePatch()), /ALREADY_EXISTS/i);
  const payment = await read(db, "momo_transactions", stored.transactionId);
  assert.equal(payment.status, "PENDING");
  assert.equal(payment.auditSequence, 1);
  assert.deepEqual(await read(db, eventPath, eventId), { sequence: 2, kind: "preexisting" });
});

test("FULL-001: malformed failure evidence is rejected without mutating payment or audit", async () => {
  const db = makeDb();
  const stored = await loadStored(db);
  await assert.rejects(commitFailedConfirmation(db, stored, {
    ...failurePatch(), failureEvidenceVersion: 0,
  }), /versioned provider-status evidence/i);
  assert.equal((await read(db, "momo_transactions", stored.transactionId)).status, "PENDING");
  assert.equal(await read(db, `momo_transactions/${stored.transactionId}/events`, paymentAuditEventId(2)), null);
});

test("FULL-001: failed confirmation evidence cannot retarget a collection provider alias", async () => {
  const forbiddenBindings = [
    ["providerReferenceId", "different-provider-request"],
    ["transactionId", "different-payment-document"],
    ["jobId", "different-job"],
    ["clientUid", "different-payer"],
    ["amount", 1],
    ["currency", "USD"],
  ];

  for (const [field, value] of forbiddenBindings) {
    const db = makeDb();
    const stored = await loadStored(db);
    await assert.rejects(
      commitFailedConfirmation(db, stored, { ...failurePatch(), [field]: value }),
      /confirmation patch/i,
      `provider failure evidence must not change ${field}`,
    );
    assert.deepEqual(await read(db, "momo_transactions", stored.transactionId), pendingPayment);
    assert.equal(await read(db, `momo_transactions/${stored.transactionId}/events`, paymentAuditEventId(2)), null);
  }
});

test("FULL-001: failed commits reject unsupported or rebound versioned contract rows", async () => {
  const invalidRecords = [
    { ...pendingPayment, paymentContractVersion: 2 },
    { ...pendingPayment, transactionId: "embedded-other" },
    { ...pendingPayment, idempotencyKey: "collection_v1_" + "a".repeat(64) },
  ];
  for (const payment of invalidRecords) {
    const db = makeDb(payment);
    const stored = await loadStored(db);
    assert.deepEqual(await commitFailedConfirmation(db, stored, failurePatch()), { applied: false });
    assert.deepEqual(await read(db, "momo_transactions", stored.transactionId), payment);
    assert.equal(await read(db, `momo_transactions/${stored.transactionId}/events`, paymentAuditEventId(2)), null);
  }
});
