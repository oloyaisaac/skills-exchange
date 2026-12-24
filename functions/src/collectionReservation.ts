import type { Firestore } from "firebase-admin/firestore";
import {
  buildPaymentAuditEvent,
  collectionIdempotencyKey,
  createCollectionPayment,
  isCanonicalCollectionPayment,
  paymentAuditEventId,
  type PaymentAuditEventKind,
  type PaymentLifecycleState,
  type PaymentReconciliationState,
} from "./paymentContract";
import { validateCollectionInput, type InitiateInput, type ProviderInitiationOutcome, type ValidateCollectionResult, type JobRecord } from "./momoCollection";

/**
 * Serializes new attempts on the job document. No automatic expiry or clearing: even a crash or
 * unknown provider outcome must remain blocked until an authorized reconciliation mechanism exists.
 * Any legacy record for the job blocks a new attempt: historical FAILED may mean a transport
 * timeout, and SUCCESSFUL without a matching lock also needs reconciliation. No stored status is
 * sufficient evidence that it is safe to collect again.
 */
export async function reserveCollectionTransaction(
  db: Firestore, input: InitiateInput, transactionId: string, providerReferenceId: string, now: number, expectedJob: JobRecord
): Promise<ValidateCollectionResult> {
  // Both forms are public status locators. Never normalize a malformed server-minted identity
  // into a different reference, or let it address a nested path.
  if ([transactionId, providerReferenceId].some(value => typeof value !== "string" ||
      !value.trim() || value !== value.trim() || value.includes("/"))) {
    return { ok: false, error: { code: "invalid_job_state",
      message: "Collection references need reconciliation before a request can be submitted." } };
  }
  const callerUid = input.callerUid;
  if (typeof input.jobId !== "string" || !input.jobId.trim() || input.jobId !== input.jobId.trim() || input.jobId.includes("/") ||
      typeof callerUid !== "string" || !callerUid.trim() || callerUid !== callerUid.trim() || callerUid.includes("/")) {
    return { ok: false, error: { code: "invalid_argument", message: "A valid job and authenticated customer identity are required." } };
  }
  const idempotencyKey = collectionIdempotencyKey(input.jobId, callerUid);
  const jobRef = db.collection("jobs").doc(input.jobId);
  const transactionRef = db.collection("momo_transactions").doc(transactionId);
  const priorCollections = db.collection("momo_transactions").where("jobId", "==", input.jobId).limit(1);
  const priorIdempotencyKey = db.collection("momo_transactions").where("idempotencyKey", "==", idempotencyKey).limit(1);
  return db.runTransaction(async tx => {
    const jobSnapshot = await tx.get(jobRef);
    const prior = await tx.get(priorCollections);
    const priorByIdempotency = await tx.get(priorIdempotencyKey);
    const job = jobSnapshot.exists ? jobSnapshot.data() || {} : null;
    const validation = validateCollectionInput({ job, callerUid,
      requestedAmountUgx: input.requestedAmountUgx, clientPhone: input.clientPhone });
    if (!validation.ok) return validation;
    // A request must not silently change price, split, payer, ownership or state while waiting for
    // provider credentials, even when the optional client amount was absent.
    // GAP-026: the committed pricing snapshot is pinned too.
    //
    // This list previously stopped at the fields the collection itself reads, and the snapshot was not
    // among them -- so the amount collected was re-validated inside the transaction while the figure
    // the PAYOUT will reconcile against could change underneath it. A snapshot rewritten between the
    // first validation and this commit would have produced a collection priced against one snapshot
    // and a release priced against another, with neither side noticing. `escrowRelease` reads
    // `customerTotalUgx` and pays `workerNetEarningsUgx`, so both are pinned here; the version field is
    // pinned because it is what marks a job as snapshot-bearing at all.
    const pinnedFields: (keyof JobRecord)[] = ["postedByUid", "assignedProviderId", "assignedProviderUid", "assignedProvider", "assignedWorkerId", "escrowAmount", "status", "escrowStatus", "moneyMovementFrozen", "grandTotal",
      "budget", "laborTotal", "materialsSubtotal", "additionalChargesUgx", "platformFee", "momoPhoneNumber", "currency",
      "customerTotalUgx", "workerNetEarningsUgx", "pricingSnapshotVersion"];
    if (pinnedFields.some(key => !Object.is(job?.[key], expectedJob[key]))) {
      return { ok: false, error: { code: "amount_mismatch", message: "Job pricing or state changed; review before retrying." } };
    }
    const marker = job?.activeCollectionId;
    if (marker != null && (typeof marker !== "string" || !marker.trim() || marker.includes("/"))) {
      return { ok: false, error: { code: "invalid_job_state", message: "Collection reservation needs reconciliation before another request." } };
    }
    const existing = typeof marker === "string" ? marker : prior.empty ? null : prior.docs[0].id;
    if (existing) return { ok: false, error: {
      code: "duplicate_request", message: "A collection for this job needs resolution before another request.",
      transactionId: existing,
    } };
    if (!priorByIdempotency.empty) {
      const priorDoc = priorByIdempotency.docs[0];
      const priorData = priorDoc.data();
      if (priorData.jobId !== input.jobId || priorData.clientUid !== callerUid ||
          priorData.purpose !== "ESCROW_COLLECTION") {
        return { ok: false, error: { code: "invalid_job_state",
          message: "Payment idempotency binding conflicts with an existing record; reconciliation is required." } };
      }
      return { ok: false, error: { code: "duplicate_request",
        message: "This payment request already has a durable attempt; resolve it before retrying.",
        transactionId: priorDoc.id } };
    }
    // A UUID-derived id prevents collisions between normal new writers, but legacy/imported
    // rows may use arbitrary document ids or duplicate provider aliases. Check both namespaces
    // in this same transaction before reserving the job; never create a row status lookup would
    // have to reject as ambiguous. All reads precede writes and are bounded.
    const canonical = await tx.get(transactionRef);
    const providerDocument = transactionId === providerReferenceId ? canonical
      : await tx.get(db.collection("momo_transactions").doc(providerReferenceId));
    const aliases = await tx.get(db.collection("momo_transactions")
      .where("providerReferenceId", "in", [...new Set([transactionId, providerReferenceId])])
      .limit(1));
    if (canonical.exists || providerDocument.exists || !aliases.empty) {
      // This can belong to another payer/job. Do not disclose its document or provider identity.
      return { ok: false, error: { code: "invalid_job_state",
        message: "Collection reference collision needs reconciliation; no new request was submitted." } };
    }
    const payment = createCollectionPayment({
      transactionId,
      providerReferenceId,
      jobId: input.jobId,
      clientUid: callerUid,
      amount: validation.amountUgx,
      createdAt: now,
    });
    tx.create(transactionRef, payment);
    tx.create(
      db.collection(`momo_transactions/${transactionId}/events`).doc(paymentAuditEventId(1)),
      buildPaymentAuditEvent(payment, {
        sequence: 1,
        kind: "COLLECTION_RESERVED",
        fromStatus: null,
        toStatus: "INITIATED",
        initiationState: "INITIATED",
        reconciliationState: "NOT_REQUIRED",
        reason: "collection_reserved_before_provider_request",
        recordedAt: now,
      }),
    );
    tx.update(jobRef, { activeCollectionId: transactionId });
    return validation;
  });
}

/** Persist provider-request acceptance separately from provider-confirmed collection success. */
export async function recordCollectionInitiationOutcome(
  db: Firestore,
  transactionId: string,
  providerReferenceId: string,
  outcome: ProviderInitiationOutcome,
): Promise<boolean> {
  const paymentRef = db.collection("momo_transactions").doc(transactionId);
  return db.runTransaction(async tx => {
    const snapshot = await tx.get(paymentRef);
    if (!snapshot.exists) return false;
    const payment = snapshot.data();
    if (!isCanonicalCollectionPayment(payment) || payment.transactionId !== transactionId ||
        payment.providerReferenceId !== providerReferenceId) return false;

    const nextInitiationState = outcome.kind === "ACCEPTED" ? "ACCEPTED" : "UNKNOWN";
    const terminal = ["SUCCESSFUL", "FAILED", "EXPIRED", "REVERSED", "NEEDS_RECONCILIATION"].includes(payment.status);
    let nextStatus: PaymentLifecycleState = payment.status;
    let nextReconciliation: PaymentReconciliationState = payment.reconciliationState;
    if (!terminal && (payment.status === "INITIATED" || payment.status === "UNKNOWN")) {
      if (outcome.kind === "ACCEPTED") {
        nextStatus = "PENDING";
        nextReconciliation = "NOT_REQUIRED";
      } else {
        nextStatus = "UNKNOWN";
        nextReconciliation = "OPEN";
      }
    }
    const sequence = payment.auditSequence + 1;
    if (!Number.isSafeInteger(sequence)) return false;
    const updatedPayment = {
      ...payment,
      status: nextStatus,
      initiationState: nextInitiationState,
      reconciliationState: nextReconciliation,
      auditSequence: sequence,
    };
    if (!isCanonicalCollectionPayment(updatedPayment)) return false;
    const kind: PaymentAuditEventKind = outcome.kind === "ACCEPTED" ? "INITIATION_ACCEPTED" : "INITIATION_UNKNOWN";
    const event = buildPaymentAuditEvent(updatedPayment, {
      sequence,
      kind,
      fromStatus: payment.status,
      toStatus: nextStatus,
      initiationState: nextInitiationState,
      reconciliationState: nextReconciliation,
      reason: outcome.kind === "ACCEPTED" ? "provider_accepted_request_not_collection" : outcome.reason,
      recordedAt: outcome.recordedAt,
      ...(outcome.statusCode === undefined ? {} : { providerStatusCode: outcome.statusCode }),
    });
    tx.update(paymentRef, {
      status: nextStatus,
      initiationState: nextInitiationState,
      reconciliationState: nextReconciliation,
      auditSequence: sequence,
      ...(outcome.statusCode === undefined ? {} : { providerInitiationStatusCode: outcome.statusCode }),
      providerInitiationRecordedAt: outcome.recordedAt,
    });
    tx.create(
      db.collection(`momo_transactions/${transactionId}/events`).doc(paymentAuditEventId(sequence)),
      event,
    );
    return true;
  });
}
