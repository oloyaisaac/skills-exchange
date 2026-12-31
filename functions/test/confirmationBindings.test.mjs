/*
 * FULL-001: confirmation status writers may update evidence, never the durable payment binding.
 *
 * Collection verification reads the document ID, provider alias, payer, job, amount and currency as
 * one authorization snapshot. A generic Record<string, unknown> patch at the persistence boundary must
 * not be able to retarget that evidence or forge an escrow marker if a future caller adds a field.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore } from "./support/fakeFirestore.mjs";
import { commitSuccessfulConfirmation } from "../lib/confirmationSuccess.js";
import { createCollectionPayment } from "../lib/paymentContract.js";
import {
  confirmationRevision,
  updateConfirmationIfUnchanged,
} from "../lib/confirmationUpdate.js";

const TRANSACTION_ID = "MOMO-provider-reference-1";
const PAYMENT = {
  provider: "MTN_MOMO",
  providerReferenceId: "provider-reference-1",
  jobId: "job-1",
  clientUid: "payer-1",
  amount: 50_000,
  currency: "UGX",
  status: "PENDING",
  createdAt: 1_000,
};

function makeDb(payment = PAYMENT) {
  return new FakeFirestore({
    momo_transactions: { [TRANSACTION_ID]: payment },
  });
}

async function loadStored(db) {
  const snapshot = await db.collection("momo_transactions").doc(TRANSACTION_ID).get();
  return {
    ...snapshot.data(),
    transactionId: TRANSACTION_ID,
    revision: confirmationRevision(snapshot.updateTime),
  };
}

async function assertPaymentUnchanged(db, expected = PAYMENT) {
  const snapshot = await db.collection("momo_transactions").doc(TRANSACTION_ID).get();
  assert.deepEqual(snapshot.data(), expected);
  assert.equal(db.writes.length, 0, "a rejected patch must not stage a payment write");
}

const identityAndValueChanges = [
  ["transactionId", "MOMO-other"],
  ["providerReferenceId", "provider-reference-other"],
  ["jobId", "job-other"],
  ["clientUid", "payer-other"],
  ["amount", 1],
  ["currency", "USD"],
  ["provider", "OTHER_PROVIDER"],
  ["createdAt", 2_000],
];

test("ordinary status updates reject payment-binding and success-only fields", async () => {
  const forbidden = [
    ...identityAndValueChanges,
    ["successEvidenceVersion", 1],
    ["jobReferenceEvidenceVersion", 1],
    ["providerExternalId", "job-other"],
    ["escrowLockedAt", 2_000],
    ["lastEscrowLockReason", "locked"],
    ["unreviewedField", "value"],
  ];

  for (const [field, value] of forbidden) {
    const db = makeDb();
    const stored = await loadStored(db);
    await assert.rejects(
      updateConfirmationIfUnchanged(db, stored, {
        status: "NEEDS_RECONCILIATION",
        lastStatusCheckReason: "test",
        [field]: value,
      }),
      /confirmation patch/i,
      `ordinary update must reject ${field}`,
    );
    await assertPaymentUnchanged(db);
  }
});

test("a success status cannot bypass the atomic escrow commit", async () => {
  const db = makeDb();
  const stored = await loadStored(db);

  await assert.rejects(
    updateConfirmationIfUnchanged(db, stored, { status: "SUCCESSFUL" }),
    /dedicated atomic commit/i,
  );
  await assertPaymentUnchanged(db);
});

test("success commits reject binding changes and caller-forged escrow markers", async () => {
  const forbidden = [
    ...identityAndValueChanges,
    ["escrowLockedAt", 2_000],
    ["lastEscrowLockReason", "locked"],
    ["unreviewedField", "value"],
  ];

  for (const [field, value] of forbidden) {
    const db = makeDb();
    const stored = await loadStored(db);
    await assert.rejects(
      commitSuccessfulConfirmation(db, stored, {
        status: "SUCCESSFUL",
        successEvidenceVersion: 1,
        jobReferenceEvidenceVersion: 1,
        [field]: value,
      }),
      /confirmation patch/i,
      `success commit must reject ${field}`,
    );
    await assertPaymentUnchanged(db);
  }
});

test("allowlisted status evidence updates without changing the collection binding", async () => {
  const db = makeDb();
  const stored = await loadStored(db);
  const applied = await updateConfirmationIfUnchanged(db, stored, {
    status: "NEEDS_RECONCILIATION",
    lastStatusCheckAt: 2_000,
    lastStatusCheckReason: "provider_timeout",
    lastStatusCheckError: "provider_timeout",
  });

  assert.equal(applied, true);
  const after = await db.collection("momo_transactions").doc(TRANSACTION_ID).get();
  assert.equal(after.get("status"), "NEEDS_RECONCILIATION");
  assert.equal(after.get("lastStatusCheckError"), "provider_timeout");
  for (const field of ["provider", "providerReferenceId", "jobId", "clientUid", "amount", "currency", "createdAt"]) {
    assert.equal(after.get(field), PAYMENT[field], `${field} is an immutable binding`);
  }
});

test("allowlisted success evidence can persist without forging escrow application", async () => {
  const db = makeDb();
  const stored = await loadStored(db);
  const result = await commitSuccessfulConfirmation(db, stored, {
    status: "SUCCESSFUL",
    lastStatusCheckAt: 2_000,
    lastStatusCheckReason: "provider_confirmed",
    successEvidenceVersion: 1,
    jobReferenceEvidenceVersion: 1,
    providerExternalId: "job-1",
    providerFinancialTransactionId: "provider-financial-id",
  });

  assert.deepEqual(result, { applied: true, locked: false, reason: "job_missing" });
  const after = await db.collection("momo_transactions").doc(TRANSACTION_ID).get();
  assert.equal(after.get("status"), "SUCCESSFUL");
  assert.equal(after.get("lastEscrowLockReason"), "job_missing");
  assert.equal(after.get("escrowLockedAt"), undefined);
  for (const field of ["provider", "providerReferenceId", "jobId", "clientUid", "amount", "currency", "createdAt"]) {
    assert.equal(after.get(field), PAYMENT[field], `${field} is an immutable binding`);
  }
});

const canonicalPayment = {
  ...createCollectionPayment({
    transactionId: TRANSACTION_ID,
    providerReferenceId: "provider-reference-1",
    jobId: "job-1",
    clientUid: "payer-1",
    amount: 50_000,
    createdAt: 1_000,
  }),
  status: "PENDING",
  initiationState: "ACCEPTED",
};

test("FULL-001: canonical updates reject unsupported versions, mismatched doc identity, and rebound idempotency keys", async () => {
  const invalidRecords = [
    { ...canonicalPayment, paymentContractVersion: 2 },
    { ...canonicalPayment, transactionId: "embedded-other" },
    { ...canonicalPayment, idempotencyKey: "collection_v1_" + "a".repeat(64) },
  ];
  for (const payment of invalidRecords) {
    const db = makeDb(payment);
    const stored = await loadStored(db);
    assert.equal(await updateConfirmationIfUnchanged(db, stored, {
      status: "UNKNOWN", lastStatusCheckAt: 2_000,
      lastStatusCheckReason: "provider_timeout", reconciliationState: "OPEN",
    }), false);
    await assertPaymentUnchanged(db, payment);
    assert.equal(db.rows(`momo_transactions/${TRANSACTION_ID}/events`).size, 0);
  }
});

test("FULL-001: success commit refuses unsupported or rebound versioned contracts", async () => {
  const invalidRecords = [
    { ...canonicalPayment, paymentContractVersion: 2 },
    { ...canonicalPayment, transactionId: "embedded-other" },
    { ...canonicalPayment, idempotencyKey: "collection_v1_" + "a".repeat(64) },
  ];
  for (const payment of invalidRecords) {
    const db = makeDb(payment);
    const stored = await loadStored(db);
    assert.deepEqual(await commitSuccessfulConfirmation(db, stored, {
      status: "SUCCESSFUL", lastStatusCheckAt: 2_000,
      lastStatusCheckReason: "provider_confirmed", successEvidenceVersion: 1,
      jobReferenceEvidenceVersion: 1, providerExternalId: "job-1",
    }), { applied: false });
    await assertPaymentUnchanged(db, payment);
  }
});
