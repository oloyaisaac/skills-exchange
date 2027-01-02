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
import { commitConfirmedRefundReceipt } from "../lib/refundReceiptCommit.js";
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

  const canonical = buildCollectionReceiptContext(pricingJob({
    assignedProviderUid: WORKER_UID,
    assignedProviderId: "provider_catalogue_42",
    assignedWorkerId: "stale_worker_alias",
    assignedProvider: "another_legacy_alias",
  }), PAYER_UID, JOB_ID, AMOUNT);
  assert.equal(canonical.workerUid, WORKER_UID,
    "the canonical assigned worker UID is authoritative even when legacy/catalogue aliases differ");
  const receipt = buildCollectionPaymentReceipt({
    ...verifiedPayment(),
    receiptContext: canonical,
  }, { confirmedAtMillis: NOW, escrowLocked: true, escrowLockReason: "locked" });
  assert.equal(receipt?.parties.workerUid, WORKER_UID,
    "the committed receipt carries the same canonical worker party as the context");

  const malformedCanonical = buildCollectionReceiptContext(pricingJob({
    assignedProviderUid: "invalid/worker-path",
    assignedProviderId: WORKER_UID,
    assignedWorkerId: WORKER_UID,
  }), PAYER_UID, JOB_ID, AMOUNT);
  assert.equal(malformedCanonical.workerUid, null,
    "a malformed present canonical UID must not fall back to stale legacy identity");

  const legacyAliases = {
    assignedProviderId: WORKER_UID,
    assignedWorkerId: WORKER_UID,
    assignedProvider: WORKER_UID,
  };
  const legacy = buildCollectionReceiptContext(pricingJob({
    ...legacyAliases,
    assignedProviderUid: undefined,
  }), PAYER_UID, JOB_ID, AMOUNT);
  assert.equal(legacy.workerUid, WORKER_UID,
    "safe unanimous legacy aliases remain supported when the canonical UID is absent");

  const emptyCanonical = buildCollectionReceiptContext(pricingJob({
    ...legacyAliases,
    assignedProviderUid: "",
  }), PAYER_UID, JOB_ID, AMOUNT);
  assert.equal(emptyCanonical.workerUid, WORKER_UID,
    "an empty canonical UID uses safe unanimous legacy aliases");

  for (const malformedCanonicalUid of [false, 0]) {
    const malformedFalsyCanonical = buildCollectionReceiptContext(pricingJob({
      ...legacyAliases,
      assignedProviderUid: malformedCanonicalUid,
    }), PAYER_UID, JOB_ID, AMOUNT);
    assert.equal(malformedFalsyCanonical.workerUid, null,
      `malformed canonical UID ${String(malformedCanonicalUid)} must not be treated as absent`);
  }

  const conflictingLegacy = buildCollectionReceiptContext(pricingJob({
    assignedProviderUid: "",
    assignedProviderId: WORKER_UID,
    assignedWorkerId: "stale_worker_alias",
    assignedProvider: WORKER_UID,
  }), PAYER_UID, JOB_ID, AMOUNT);
  assert.equal(conflictingLegacy.workerUid, null,
    "conflicting legacy aliases do not guess a worker when the canonical UID is empty");
});

test("GAP-011 receipt pricing requires a known server-writer source", () => {
  const context = buildCollectionReceiptContext(
    pricingJob({ pricingSnapshotSource: "legacy-import-v2" }), PAYER_UID, JOB_ID, AMOUNT,
  );
  assert.equal(context.pricingStatus, "REQUIRES_RECONCILIATION");
});

test("GAP-011 receipt pricing reconciles exactly against stamped rates, not today's policy", () => {
  const historical = buildCollectionReceiptContext(pricingJob({
    commissionUgx: 2_000,
    maintenanceUgx: 2_000,
    platformFeeUgx: 4_000,
    workerNetEarningsUgx: 56_000,
    pricingCommissionBps: 400,
    pricingMaintenanceBps: 400,
  }), PAYER_UID, JOB_ID, AMOUNT);
  assert.equal(historical.pricingStatus, "VERIFIED",
    "a consistent recorded rate must not be repriced against the current 500/500 constants");

  const inconsistent = buildCollectionReceiptContext(pricingJob({
    pricingCommissionBps: 400,
    pricingMaintenanceBps: 400,
  }), PAYER_UID, JOB_ID, AMOUNT);
  assert.equal(inconsistent.pricingStatus, "REQUIRES_RECONCILIATION",
    "a stored fee that does not match the record's own stamped rates cannot be called verified");
});

test("GAP-011 receipt pricing fails closed when stamped rates exceed the supported total", () => {
  const excessive = buildCollectionReceiptContext(pricingJob({
    pricingCommissionBps: 9_000,
    pricingMaintenanceBps: 2_000,
  }), PAYER_UID, JOB_ID, AMOUNT);
  assert.equal(excessive.pricingStatus, "REQUIRES_RECONCILIATION");
});

test("GAP-011 receipt creation downgrades forged verified pricing context to reconciliation", () => {
  const payment = verifiedPayment();
  const context = payment.receiptContext;
  const receipt = buildCollectionPaymentReceipt({
    ...payment,
    receiptContext: {
      ...context,
      pricingSnapshot: {
        ...context.pricingSnapshot,
        commissionBps: 400,
        maintenanceBps: 400,
      },
    },
  }, { confirmedAtMillis: NOW, escrowLocked: true, escrowLockReason: "locked" });
  assert.equal(receipt.pricingStatus, "REQUIRES_RECONCILIATION");
  assert.equal(receipt.platformFeeUgx, null);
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
  assert.equal(receipt.providerAmountUgx, AMOUNT, "the provider-confirmed whole-UGX amount is explicit");
  assert.equal(receipt.currency, "UGX");
  assert.equal(receipt.platformFeeUgx, 5_000);
  assert.equal(receipt.method, "MTN_MOMO");
  assert.equal(receipt.status, "SUCCESSFUL");
  assert.equal(receipt.pricingStatus, "VERIFIED");
  assert.equal(receipt.parties.payerUid, PAYER_UID);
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
  assert.equal(receipt.platformFeeUgx, null, "missing pricing is not reconstructed or shown as a fee");
  assert.equal(receipt.providerAmountUgx, AMOUNT);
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
    providerReferenceId: PROVIDER_REF,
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
  const collection = { ...verifiedPayment(), transactionId: PAYMENT_ID, escrowLockedAt: NOW };
  const receipt = buildRefundPaymentReceipt(refund, evidence, collection);
  assert.equal(receipt.status, "PROVIDER_CONFIRMED");
  assert.equal(receipt.payerUid, PAYER_UID);
  assert.equal(receipt.jobId, JOB_ID);
  assert.equal(receipt.collectionTransactionId, PAYMENT_ID);
  assert.equal(receipt.reference, refund.refundRef, "the receipt reference names the refund operation, not its source collection");
  assert.equal(receipt.amountUgx, 10_000);
  assert.equal(receipt.providerAmountUgx, 10_000);
  assert.equal(receipt.platformFeeUgx, 5_000, "the original collection fee is shown only from verified pricing");
  assert.equal(receipt.pricingStatus, "VERIFIED");
  assert.equal(receipt.method, "MTN_MOMO");
  assert.equal(receipt.parties.payerUid, PAYER_UID);
  assert.equal(receipt.parties.workerUid, WORKER_UID);
  assert.equal(receipt.historyAtMillis, NOW);
  const forgedCollection = {
    ...collection,
    receiptContext: {
      ...collection.receiptContext,
      pricingSnapshot: {
        ...collection.receiptContext.pricingSnapshot,
        commissionBps: 400,
        maintenanceBps: 400,
      },
    },
  };
  const downgradedRefundReceipt = buildRefundPaymentReceipt(refund, evidence, forgedCollection);
  assert.equal(downgradedRefundReceipt.pricingStatus, "REQUIRES_RECONCILIATION");
  assert.equal(downgradedRefundReceipt.platformFeeUgx, null,
    "refund receipts must not restate a fee from a forged collection pricing context");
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
  assert.equal(buildRefundPaymentReceipt(refund, evidence, { ...collection, escrowLockedAt: undefined }), null,
    "refund receipts require the original collection's recorded escrow application");
  assert.equal(buildRefundPaymentReceipt(refund, evidence, { ...collection, providerReferenceId: "other_collection_ref" }), null,
    "the refund must remain bound to the exact provider collection reference");
});

test("GAP-011 refund receipt commit safeguards accept only a supplied internal evidence fixture", async () => {
  // This verifies the receipt/transaction contract after a hypothetical adapter handoff only. It does
  // not call, mock, or establish a trusted MTN refund-status response; that adapter remains absent.
  const refund = {
    refundRef: "refund_0001",
    status: "PENDING",
    jobId: JOB_ID,
    payerUid: PAYER_UID,
    collectionTransactionId: PAYMENT_ID,
    providerReferenceId: PROVIDER_REF,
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
  const collection = { ...verifiedPayment(), transactionId: PAYMENT_ID, escrowLockedAt: NOW };
  const store = new FakeFirestore({
    refunds: { [refund.refundRef]: refund },
    momo_transactions: { [PAYMENT_ID]: collection },
  });
  const first = await commitConfirmedRefundReceipt(store, refund.refundRef, evidence, () => NOW + 1);
  assert.equal(first.ok, true);
  assert.equal(first.created, true);
  assert.equal(first.receiptId, refundReceiptDocumentId(refund.refundRef));
  assert.equal(first.receipt.reference, refund.refundRef);
  assert.equal(store.collections.get("refunds").get(refund.refundRef).status, "SUCCESS");
  assert.equal(store.collections.get("refunds").get(refund.refundRef).refundProviderEvidenceVersion, 1);
  assert.deepEqual(store.collections.get("refunds").get(refund.refundRef).refundProviderEvidence, evidence);
  assert.equal(store.collections.get("payment_receipts").size, 1);

  const replayEvidence = { ...evidence, verifiedAtMillis: NOW + 2 };
  const replay = await commitConfirmedRefundReceipt(store, refund.refundRef, replayEvidence, () => NOW + 3);
  assert.equal(replay.ok, true);
  assert.equal(replay.created, false);
  assert.equal(store.collections.get("payment_receipts").size, 1);
  assert.equal(store.collections.get("payment_receipts").get(first.receiptId).historyAtMillis, NOW,
    "a concurrent/repeated poll cannot replace the first immutable receipt time");
  assert.deepEqual(store.collections.get("refunds").get(refund.refundRef).refundProviderEvidence, evidence,
    "a replay cannot replace the original committed provider evidence time");
});

test("GAP-011 supplied internal refund-evidence fixture cannot reopen a terminal failed refund", async () => {
  const refund = {
    refundRef: "refund_0001",
    status: "FAILED",
    jobId: JOB_ID,
    payerUid: PAYER_UID,
    collectionTransactionId: PAYMENT_ID,
    providerReferenceId: PROVIDER_REF,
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
  const store = new FakeFirestore({
    refunds: { [refund.refundRef]: refund },
    momo_transactions: { [PAYMENT_ID]: { ...verifiedPayment(), transactionId: PAYMENT_ID, escrowLockedAt: NOW } },
  });

  const result = await commitConfirmedRefundReceipt(store, refund.refundRef, evidence, () => NOW + 1);

  assert.deepEqual(result, { ok: false, reason: "refund_state_conflict" });
  assert.equal(store.collections.get("refunds").get(refund.refundRef).status, "FAILED");
  assert.equal(store.collections.get("payment_receipts")?.size ?? 0, 0);
});

test("GAP-011 refund receipt collision or write failure cannot mark a refund successful", async () => {
  const refund = {
    refundRef: "refund_0001",
    status: "PENDING",
    jobId: JOB_ID,
    payerUid: PAYER_UID,
    collectionTransactionId: PAYMENT_ID,
    providerReferenceId: PROVIDER_REF,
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
  const collection = { ...verifiedPayment(), transactionId: PAYMENT_ID, escrowLockedAt: NOW };
  const receiptId = refundReceiptDocumentId(refund.refundRef);
  const collisionStore = new FakeFirestore({
    refunds: { [refund.refundRef]: refund },
    momo_transactions: { [PAYMENT_ID]: collection },
    payment_receipts: { [receiptId]: { payerUid: "tampered_payer", amountUgx: 1 } },
  });
  const collision = await commitConfirmedRefundReceipt(collisionStore, refund.refundRef, evidence, () => NOW + 1);
  assert.deepEqual(collision, { ok: false, reason: "receipt_collision" });
  assert.equal(collisionStore.collections.get("refunds").get(refund.refundRef).status, "PENDING");

  const failureStore = new FakeFirestore({
    refunds: { [refund.refundRef]: refund },
    momo_transactions: { [PAYMENT_ID]: collection },
  });
  const run = failureStore.runTransaction.bind(failureStore);
  failureStore.runTransaction = callback => run(tx => callback({
    ...tx,
    create(ref, value) {
      if (ref.collectionPath === "payment_receipts") throw new Error("simulated refund receipt write failure");
      return tx.create(ref, value);
    },
  }));
  await assert.rejects(
    () => commitConfirmedRefundReceipt(failureStore, refund.refundRef, evidence, () => NOW + 1),
    /simulated refund receipt write failure/,
  );
  assert.equal(failureStore.collections.get("refunds").get(refund.refundRef).status, "PENDING");
  assert.equal(failureStore.collections.get("payment_receipts")?.size ?? 0, 0);
});
