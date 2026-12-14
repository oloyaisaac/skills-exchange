import type { Firestore } from "firebase-admin/firestore";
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
): Promise<"reserved" | "already_reserved" | "job_changed"> {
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
    const payoutSnap = await tx.get(ref);
    const job = jobSnap.exists ? (jobSnap.data() || {}) : null;
    if (pinned.some((key) => !Object.is(job?.[key], expectedJob[key]))) {
      return "job_changed" as const;
    }

    // Historical PAYOUT_FAILED rows can have been written for ambiguous network/HTTP failures.
    // Status alone is not proof of non-payment, so never overwrite an existing attempt here.
    if (payoutSnap.exists) return "already_reserved" as const;

    tx.set(ref, { ...clean, createdAt: serverTimestamp() }, { merge: true });
    return "reserved" as const;
  });
}
