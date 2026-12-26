/** GAP-011: exact collection evidence, immutable receipt commit, pricing linkage and refund outcomes. */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore } from "./support/fakeFirestore.mjs";
import {
  buildCollectionPaymentReceipt,
  buildCollectionReceiptContext,
  buildRefundPaymentReceipt,
  collectionReceiptDocumentId,
  refundReceiptDocumentId,
  refundReceiptStatus,
} from "../lib/paymentReceipt.js";
import { commitSuccessfulConfirmation } from "../lib/confirmationSuccess.js";
import { confirmationRevision } from "../lib/confirmationUpdate.js";
import { createCollectionPayment } from "../lib/paymentContract.js";

const JOB_ID = "job_0001";
const PAYER_UID = "payer_0001";
const WORKER_UID = "worker_0001";
const PAYMENT_ID = "collection_0001";
const PROVIDER_REF = "mtn_ref_0001";
const AMOUNT = 60_000;
const NOW = 1_700_000_000_000;

function pricingJob(overrides = {}) {
  return {
    postedByUid: PAYER_UID,
    assignedProviderUid: WORKER_UID,
    assignedProviderId: WORKER_UID,
    status: "QUOTE_ACCEPTED",
    escrowStatus: "QUOTE_PENDING",
    grandTotal: AMOUNT,
    budget: AMOUNT,
    momoPhoneNumber: "+256772000111",
    currency: "UGX",
    laborTotal: 50_000,
    materialsSubtotal: 10_000,
    additionalChargesUgx: 0,
    platformFee: 0,
    commissionUgx: 2_500,
    maintenanceUgx: 2_500,
    platformFeeUgx: 5_000,
    workerNetEarningsUgx: 55_000,
    customerTotalUgx: AMOUNT,
    pricingSnapshotVersion: "worker-deducted-v1",
    pricingSnapshotSource: "job-quote-accepted",
    pricingPolicyVersion: "worker-deducted-v1",
    pricingCommissionBps: 500,
    pricingMaintenanceBps: 500,
    activeCollectionId: PAYMENT_ID,
    ...overrides,
  };
}

function verifiedPayment(extra = {}) {
  const job = pricingJob();
  const receiptContext = buildCollectionReceiptContext(job, PAYER_UID, JOB_ID, AMOUNT);
  return {
    ...createCollectionPayment({
      transactionId: PAYMENT_ID,
      providerReferenceId: PROVIDER_REF,
      jobId: JOB_ID,
      clientUid: PAYER_UID,
      amount: AMOUNT,
      createdAt: NOW - 5_000,
    }),
    receiptContext,
    status: "SUCCESSFUL",
    successEvidenceVersion: 1,
    jobReferenceEvidenceVersion: 1,
    providerExternalId: JOB_ID,
    providerFinancialTransactionId: "mtn_financial_0001",
    ...extra,
  };
}

function successPatch(overrides = {}) {
  return {
    status: "SUCCESSFUL",
    successEvidenceVersion: 1,
    jobReferenceEvidenceVersion: 1,
    providerExternalId: JOB_ID,
    providerFinancialTransactionId: "mtn_financial_0001",
    lastStatusCheckAt: NOW,
    lastStatusCheckReason: "provider_confirmed",
    ...overrides,
  };
}

async function seedSuccessStore({ receiptContext = true } = {}) {
  const job = pricingJob();
  const context = receiptContext ? buildCollectionReceiptContext(job, PAYER_UID, JOB_ID, AMOUNT) : undefined;
  const payment = {
    ...createCollectionPayment({
      transactionId: PAYMENT_ID,
      providerReferenceId: PROVIDER_REF,
      jobId: JOB_ID,
      clientUid: PAYER_UID,
      amount: AMOUNT,
      createdAt: NOW - 5_000,
    }),
    ...(context ? { receiptContext: context } : {}),
  };
  const store = new FakeFirestore({ jobs: { [JOB_ID]: job }, momo_transactions: { [PAYMENT_ID]: payment } });
  const snapshot = await store.collection("momo_transactions").doc(PAYMENT_ID).get();
  const stored = { transactionId: PAYMENT_ID, ...snapshot.data(), revision: confirmationRevision(snapshot.updateTime) };
  return { store, stored, payment };
}

function onlyReceipt(store) {
  const rows = [...(store.collections.get("payment_receipts")?.entries() ?? [])];
  assert.equal(rows.length, 1);
  return rows[0];
}

test("GAP-011 context snapshots exact server price and party bindings without recomputation", () => {
  const context = buildCollectionReceiptContext(pricingJob(), PAYER_UID, JOB_ID, AMOUNT);
  assert.equal(context.payerUid, PAYER_UID);
  assert.equal(context.jobId, JOB_ID);
  assert.equal(context.amountUgx, AMOUNT);
  assert.equal(context.workerUid, WORKER_UID);
  assert.equal(context.pricingStatus, "VERIFIED");
  assert.deepEqual(context.pricingSnapshot, {
    version: "worker-deducted-v1",
    source: "job-quote-accepted",
    policyVersion: "worker-deducted-v1",
    laborUgx: 50_000,
    materialsUgx: 10_000,
    additionalChargesUgx: 0,
    customerTotalUgx: AMOUNT,
    commissionUgx: 2_500,
    maintenanceUgx: 2_500,
    platformFeeUgx: 5_000,
    workerNetEarningsUgx: 55_000,
    commissionBps: 500,
    maintenanceBps: 500,
  });
  assert.equal(buildCollectionReceiptContext(pricingJob({ workerNetEarningsUgx: 59_000 }), PAYER_UID, JOB_ID, AMOUNT)
    .pricingStatus, "REQUIRES_RECONCILIATION");
  assert.equal(buildCollectionReceiptContext(pricingJob({ pricingSnapshotSource: undefined }), PAYER_UID, JOB_ID, AMOUNT)
    .pricingStatus, "REQUIRES_RECONCILIATION");
});

test("GAP-011 receipt creation requires exact verified success, payer, job, provider, amount and UGX", () => {
  const good = verifiedPayment();
  const receipt = buildCollectionPaymentReceipt(good, {
    confirmedAtMillis: NOW,
    escrowLocked: true,
    escrowLockReason: "locked",
  });
  assert.equal(receipt.payerUid, PAYER_UID);
  assert.equal(receipt.jobId, JOB_ID);
  assert.equal(receipt.collectionTransactionId, PAYMENT_ID);
  assert.equal(receipt.providerReferenceId, PROVIDER_REF);
  assert.equal(receipt.providerExternalId, JOB_ID);
  assert.equal(receipt.providerFinancialTransactionId, "mtn_financial_0001");
  assert.equal(receipt.amountUgx, AMOUNT);
  assert.equal(receipt.currency, "UGX");
  assert.equal(receipt.status, "SUCCESSFUL");
  assert.equal(receipt.pricingStatus, "VERIFIED");
  assert.equal(receipt.parties.workerUid, WORKER_UID);
  assert.equal(receipt.historyAtMillis, NOW);
  for (const invalid of [
    { status: "PENDING" },
    { status: "FAILED" },
    { successEvidenceVersion: undefined },
    { jobReferenceEvidenceVersion: undefined },
    { providerExternalId: "other_job" },
    { providerReferenceId: "" },
    { amount: AMOUNT + 1 },
    { currency: "USD" },
  ]) {
    assert.equal(buildCollectionPaymentReceipt({ ...good, ...invalid }, {
      confirmedAtMillis: NOW, escrowLocked: true, escrowLockReason: "locked",
    }), null, JSON.stringify(invalid));
  }
  assert.equal(collectionReceiptDocumentId(PAYMENT_ID), collectionReceiptDocumentId(PAYMENT_ID));
  assert.notEqual(collectionReceiptDocumentId(PAYMENT_ID), collectionReceiptDocumentId("other_collection"));
});

test("GAP-011 the verified success transaction creates one immutable receipt linked to the same commit", async () => {
  const { store, stored } = await seedSuccessStore();
  const result = await commitSuccessfulConfirmation(store, stored, successPatch());
  assert.deepEqual(result, { applied: true, locked: true, reason: "locked" });
  const [receiptId, receipt] = onlyReceipt(store);
  assert.equal(receiptId, collectionReceiptDocumentId(PAYMENT_ID));
  assert.equal(receipt.payerUid, PAYER_UID);
  assert.equal(receipt.jobId, JOB_ID);
  assert.equal(receipt.collectionTransactionId, PAYMENT_ID);
  assert.equal(receipt.pricingStatus, "VERIFIED");
  assert.equal(receipt.escrowStatus, "LOCKED");
  assert.equal(store.collections.get("momo_transactions").get(PAYMENT_ID).status, "SUCCESSFUL");
  assert.equal(store.collections.get("jobs").get(JOB_ID).escrowLockedByTransactionId, PAYMENT_ID);
  assert.equal(store.writes.filter(write => write.collection === "payment_receipts").length, 1);

  // Replaying the old provider response cannot add or alter the immutable receipt.
  assert.deepEqual(await commitSuccessfulConfirmation(store, stored, successPatch()), { applied: false });
  assert.equal(store.collections.get("payment_receipts").size, 1);
  assert.equal(store.collections.get("payment_receipts").get(receiptId).amountUgx, AMOUNT);
});

test("GAP-011 receipt creation failure aborts the success and escrow lock atomically", async () => {
  const { store, stored } = await seedSuccessStore();
  const run = store.runTransaction.bind(store);
  store.runTransaction = callback => run(tx => callback({
    ...tx,
    create(ref, value) {
      if (ref.collectionPath === "payment_receipts") throw new Error("simulated receipt write failure");
      return tx.create(ref, value);
    },
  }));
  await assert.rejects(() => commitSuccessfulConfirmation(store, stored, successPatch()), /simulated receipt write failure/);
  assert.equal(store.collections.get("momo_transactions").get(PAYMENT_ID).status, "INITIATED");
  assert.equal(store.collections.get("jobs").get(JOB_ID).escrowStatus, "QUOTE_PENDING");
  assert.equal(store.collections.get("jobs").get(JOB_ID).escrowLockedByTransactionId, undefined);
  assert.equal(store.collections.get("payment_receipts")?.size ?? 0, 0);
});

test("GAP-011 provider success may have escrow/pricing reconciliation, but receipt never invents a price", async () => {
  const legacy = verifiedPayment({ receiptContext: undefined });
  const receipt = buildCollectionPaymentReceipt(legacy, {
    confirmedAtMillis: NOW, escrowLocked: false, escrowLockReason: "reservation_mismatch",
  });
  assert.equal(receipt.pricingStatus, "REQUIRES_RECONCILIATION");
  assert.equal(receipt.pricingSnapshot.customerTotalUgx, null);
  assert.equal(receipt.escrowStatus, "REQUIRES_RECONCILIATION");
  assert.equal(receipt.status, "SUCCESSFUL", "provider receipt and escrow outcome are distinct evidence");
});

test("GAP-011 refund status never trusts stored success/failure without exact provider evidence", () => {
  const refund = {
    refundRef: "refund_0001",
    jobId: JOB_ID,
    payerUid: PAYER_UID,
    collectionTransactionId: PAYMENT_ID,
    providerReferenceId: PROVIDER_REF,
    amount: 10_000,
    currency: "UGX",
  };
  assert.equal(refundReceiptStatus({ ...refund, status: "RESERVED" }), "REQUESTED");
  assert.equal(refundReceiptStatus({ ...refund, status: "PENDING", initiationEvidenceVersion: 1 }), "PENDING");
  assert.equal(refundReceiptStatus({ ...refund, status: "SUCCESS" }), "NEEDS_RECONCILIATION");
  assert.equal(refundReceiptStatus({ ...refund, status: "FAILED" }), "NEEDS_RECONCILIATION");
  assert.equal(refundReceiptStatus({ ...refund, status: "REVERSED" }), "NEEDS_RECONCILIATION");
  assert.equal(refundReceiptStatus({ ...refund, status: "NEEDS_RECONCILIATION" }), "NEEDS_RECONCILIATION");

  for (const [providerStatus, expected] of [
    ["SUCCESSFUL", "PROVIDER_CONFIRMED"],
    ["FAILED", "FAILED"],
    ["REVERSED", "REVERSED"],
    ["PENDING", "PENDING"],
  ]) {
    const evidence = {
      evidenceVersion: 1,
      provider: "MTN_MOMO",
      operation: "REFUND_STATUS",
      operationReference: refund.refundRef,
      jobId: JOB_ID,
      amountUgx: 10_000,
      currency: "UGX",
      providerStatus,
      verifiedAtMillis: NOW,
    };
    assert.equal(refundReceiptStatus({ ...refund, status: "NEEDS_RECONCILIATION" }, evidence), expected);
  }
});

test("GAP-011 refund receipt requires exact refund/collection bindings and confirmed evidence", () => {
  const refund = {
    refundRef: "refund_0001",
    status: "PENDING",
    jobId: JOB_ID,
    payerUid: PAYER_UID,
    collectionTransactionId: PAYMENT_ID,
    providerReferenceId: "refund_provider_ref_0001",
    amount: 10_000,
    currency: "UGX",
  };
  const evidence = {
    evidenceVersion: 1,
    provider: "MTN_MOMO",
    operation: "REFUND_STATUS",
    operationReference: refund.refundRef,
    jobId: JOB_ID,
    amountUgx: refund.amount,
    currency: "UGX",
    providerStatus: "SUCCESSFUL",
    verifiedAtMillis: NOW,
  };
  const collection = { ...verifiedPayment(), transactionId: PAYMENT_ID };
  const receipt = buildRefundPaymentReceipt(refund, evidence, collection);
  assert.equal(receipt.status, "PROVIDER_CONFIRMED");
  assert.equal(receipt.payerUid, PAYER_UID);
  assert.equal(receipt.collectionTransactionId, PAYMENT_ID);
  assert.equal(receipt.amountUgx, 10_000);
  assert.equal(receipt.historyAtMillis, NOW);
  assert.equal(refundReceiptDocumentId(refund.refundRef), refundReceiptDocumentId(refund.refundRef));
  for (const bad of [
    { amount: 10_001 },
    { payerUid: "other_payer" },
    { collectionTransactionId: "other_collection" },
    { jobId: "other_job" },
    { currency: "USD" },
  ]) {
    assert.equal(buildRefundPaymentReceipt({ ...refund, ...bad }, evidence, collection), null);
  }
  assert.equal(buildRefundPaymentReceipt(refund, { ...evidence, providerStatus: "PENDING" }, collection), null);
  assert.equal(buildRefundPaymentReceipt(refund, { ...evidence, operationReference: "collection_ref" }, collection), null);
});
