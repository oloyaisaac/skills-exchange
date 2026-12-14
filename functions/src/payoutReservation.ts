import type { Firestore } from "firebase-admin/firestore";
import type { JobRecordPayout, PayoutRecord } from "./momoDisbursement";

/**
 * AUDIT-R39: the durable outbound reservation. `create` is the primitive that matters.
 *
 * `persistPayout` uses `set()` and therefore cannot be the gate: two concurrent callers would both
 * overwrite the same document and both proceed. `create()` fails when the document already exists,
 * and Firestore serialises that decision, so exactly one caller gets `PAYOUT_RESERVED` written and
 * every other one closes here without the provider ever being contacted.
 *
 * A pre-existing document is not always a live claim: a failed attempt is left behind as
 * `PAYOUT_FAILED`, and that must not block the owner forever. Those are reclaimed with a
 * compare-and-set on the status field so two reclaimers cannot both win.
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

    if (payoutSnap.exists) {
      const current = String((payoutSnap.data() as Record<string, unknown>).status ?? "");
      // Only a provably unpaid attempt may be reclaimed. A live claim, a timeout and a
      // completed payout all refuse.
      if (current !== "PAYOUT_FAILED") return "already_reserved" as const;
    }

    tx.set(ref, { ...clean, createdAt: serverTimestamp() }, { merge: true });
    return "reserved" as const;
  });
}
