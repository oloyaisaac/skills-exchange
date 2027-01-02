import type { Firestore } from "firebase-admin/firestore";
import { enforcementStateDocumentPath, isRestrictedAt } from "./enforcement";
import { decideMaterialAdvance, type AdvanceDecision } from "./materialAdvance";

type AllowedAdvance = Extract<AdvanceDecision, { kind: "ALLOW" }>;

/**
 * Reserve the material-advance slot using fresh job facts. The release payout, slot, and advance
 * payout are read in the same order as the payout reservation transaction. Existing rows are never
 * overwritten, including historical failures whose provider outcome may be unknown.
 */
export async function reserveMaterialAdvanceSlot(
  db: Firestore,
  input: {
    jobId: string;
    callerUid: string;
    expected: AllowedAdvance;
    maskedWorkerNumber: string;
    provider: string;
  },
  serverTimestamp: () => unknown,
): Promise<"reserved" | "already_exists" | "job_changed" | "recipient_restricted"> {
  const jobRef = db.collection("jobs").doc(input.jobId);
  const releaseRef = db.collection("payouts").doc(`PAYOUT-${input.jobId}`);
  const slotRef = db.collection("materialAdvances").doc(input.jobId);
  const payoutRef = db.collection("payouts").doc(`ADVANCE-${input.jobId}`);
  return db.runTransaction(async tx => {
    const jobSnap = await tx.get(jobRef);
    // Shares the per-job refund reservation boundary with the final payout claim.
    const refundLock = await tx.get(db.collection("refund_reservation_locks").doc(input.jobId));
    if (refundLock.exists) return "already_exists" as const;
    const releaseSnap = await tx.get(releaseRef);
    const slotSnap = await tx.get(slotRef);
    const payoutSnap = await tx.get(payoutRef);
    const legacyReleaseSnap = await tx.get(db.collection("momo_payouts").doc(`PAYOUT-${input.jobId}`));
    if (releaseSnap.exists || slotSnap.exists || payoutSnap.exists || legacyReleaseSnap.exists) return "already_exists" as const;
    const current = decideMaterialAdvance(jobSnap.exists ? jobSnap.data() : null, input.callerUid);
    if (current.kind !== "ALLOW" || current.amountUgx !== input.expected.amountUgx ||
        current.workerUid !== input.expected.workerUid ||
        current.materialsSubtotal !== input.expected.materialsSubtotal) return "job_changed" as const;
    const enforcementStateRef = db.doc(enforcementStateDocumentPath(current.workerUid));
    const enforcementStateSnap = await tx.get(enforcementStateRef);
    if (isRestrictedAt(
      enforcementStateSnap.exists ? enforcementStateSnap.data() : undefined,
      current.workerUid,
      "receive_payout",
      Date.now(),
    )) return "recipient_restricted" as const;
    tx.create(slotRef, {
      jobId: input.jobId,
      workerId: current.workerUid,
      workerMomoNumber: input.maskedWorkerNumber,
      materialsSubtotal: current.materialsSubtotal,
      advanceAmount: current.amountUgx,
      provider: input.provider,
      status: "PENDING",
      requestedBy: input.callerUid,
      receiptCaptureExpiresAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
    return "reserved" as const;
  });
}
