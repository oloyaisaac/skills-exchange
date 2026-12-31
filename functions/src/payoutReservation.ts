import type { Firestore } from "firebase-admin/firestore";
import { enforcementStateDocumentPath, isRestrictedAt } from "./enforcement";
import type { JobRecordPayout, PayoutRecord } from "./momoDisbursement";

/**
 * AUDIT-R39: the durable outbound reservation. The transaction reads the deterministic payout
 * document and writes it only when absent, so concurrent claimants cannot both commit a reservation.
 * A non-transactional `set()` alone would allow two callers to overwrite each other and both pay.
 *
 * Every existing record blocks automatic reuse, including historical PAYOUT_FAILED records whose
 * provider outcome may not have been verified. Reconciliation must preserve the original reference.
 *
 * Extracted from `buildPayoutDeps` for the same reason `reserveCollectionTransaction` lives in its
 * own module: a closure inside a dependency builder cannot be reached from a test, and the thing
 * that needs proving here -- that Firestore really does serialise eight concurrent claims on one
 * document -- can only be proved against a real transaction engine. Against a fake it proves
 * nothing, which is how this defect survived a green suite in the first place.
 */
export async function reservePayoutTransaction(
  db: Firestore,
  record: PayoutRecord,
  expectedJob: JobRecordPayout,
  serverTimestamp: () => unknown
): Promise<"reserved" | "already_reserved" | "job_changed" | "recipient_restricted"> {
  const ref = db.collection("payouts").doc(record.payoutId);
  const jobRef = db.collection("jobs").doc(record.jobId);
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (value !== undefined) clean[key] = value;
  }

  // AUDIT-R39b: the job fields that AUTHORISE a payout. The claim and the authorisation must
  // commit together, or a job cancelled (or released) after validation still gets paid. These
  // are compared with Object.is for the same reason `reserveCollectionTransaction` does it:
  // an absent field and an empty one authorise different things.
  const pinned: (keyof JobRecordPayout)[] = [
    "status", "escrowStatus", "releasePayoutRef", "remainingEscrowUgx", "moneyMovementFrozen",
    "assignedProviderUid", "assignedWorkerId", "assignedProvider", "assignedProviderId", "postedByUid",
    "grandTotal", "escrowAmount", "laborTotal", "budget", "materialsSubtotal", "additionalChargesUgx",
    "currency", "momoPhoneNumber",
    "customerTotalUgx", "workerNetEarningsUgx", "commissionUgx", "maintenanceUgx", "platformFeeUgx",
    "pricingSnapshotVersion", "pricingCommissionBps", "pricingMaintenanceBps", "pricingPolicyVersion",
    "pricingSnapshotSource", "materialAdvanceStatus", "materialAdvanceAmount",
  ];

  return db.runTransaction(async (tx) => {
    const jobSnap = await tx.get(jobRef);
    const job = jobSnap.exists ? (jobSnap.data() || {}) : null;
    if (!job || pinned.some((key) => !Object.is(job[key], expectedJob[key]))) {
      return "job_changed" as const;
    }

    // `record.workerId` is always the person receiving the transfer (including a CASHOUT user).
    // The restriction snapshot is read in the same claim transaction, so a concurrent restriction
    // creation conflicts rather than allowing a stale check to reserve a payout.
    const recipientStateRef = db.doc(enforcementStateDocumentPath(record.workerId));
    const recipientStateSnap = await tx.get(recipientStateRef);
    if (isRestrictedAt(
      recipientStateSnap.exists ? recipientStateSnap.data() : undefined,
      record.workerId,
      "receive_payout",
      Date.now(),
    )) return "recipient_restricted" as const;

    const kind = record.payoutKind || "RELEASE";
    if (kind === "RELEASE" || kind === "ADVANCE") {
      // A refund claim writes this same per-job document; even a failed-looking earlier attempt
      // may require reconciliation. Never infer a safe remaining payout from a local status.
      const refundLock = await tx.get(db.collection("refund_reservation_locks").doc(record.jobId));
      if (refundLock.exists) return "already_reserved" as const;
      // Both kinds read these documents in the same order. In the current callable the advance slot
      // is created before its payout request. A release must not ignore that slot, and an advance
      // must not pass an already-reserved release. Both records are retained for reconciliation.
      const releaseRef = db.collection("payouts").doc(`PAYOUT-${record.jobId}`);
      const advanceSlotRef = db.collection("materialAdvances").doc(record.jobId);
      const advancePayoutRef = db.collection("payouts").doc(`ADVANCE-${record.jobId}`);
      const releaseSnap = await tx.get(releaseRef);
      const advanceSlotSnap = await tx.get(advanceSlotRef);
      const advancePayoutSnap = await tx.get(advancePayoutRef);
      // Older releases may exist only in the legacy mirror, with no modern payout record or job
      // marker. A failed-looking historical status is not proof that the provider moved no money.
      const legacyReleaseSnap = await tx.get(db.collection("momo_payouts").doc(`PAYOUT-${record.jobId}`));
      const payoutSnap = ref.path === releaseRef.path ? releaseSnap
        : ref.path === advancePayoutRef.path ? advancePayoutSnap : await tx.get(ref);
      if (payoutSnap.exists || releaseSnap.exists || advancePayoutSnap.exists || legacyReleaseSnap.exists) {
        return "already_reserved" as const;
      }
      if (kind === "RELEASE") {
        // Even FAILED or malformed legacy advance rows may hide an ambiguous provider outcome.
        // Job-level markers are not sufficient on their own, but positive or unknown markers
        // are still reason to stop; NONE and an absent/zero amount are the only clear values.
        const status = job.materialAdvanceStatus;
        const amount = job.materialAdvanceAmount;
        const cleanStatus = status === undefined || status === "NONE";
        const cleanAmount = amount === undefined || amount === 0;
        if (advanceSlotSnap.exists || advancePayoutSnap.exists || !cleanStatus || !cleanAmount) {
          return "already_reserved" as const;
        }
      }
    } else {
      const payoutSnap = await tx.get(ref);
      if (payoutSnap.exists) return "already_reserved" as const;
    }

    // Never overwrite a historical attempt: even PAYOUT_FAILED may be an ambiguous provider result.
    tx.set(ref, { ...clean, createdAt: serverTimestamp() }, { merge: true });
    return "reserved" as const;
  });
}
