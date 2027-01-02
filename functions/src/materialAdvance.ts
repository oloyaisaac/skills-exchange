// R08-P2-03: the material advance, made authorization-first and arithmetically consistent.
//
// Before: the callable wrote a PENDING `materialAdvances/{jobId}` document *before* any ownership
// check (so a stranger could burn the job's only advance slot), and it then asked the payout
// validator for `amountUgx = 50% of a client-supplied materialsSubtotal`, while that validator
// required the amount to equal the job's labour total. Every honest advance failed; only a manipulated
// subtotal could pass.
//
// Now the authorization and the amount are decided here, from the job document, before anything is
// written. The payout core receives an explicit `expectedAmountUgx`, so it validates against the same
// number this module computed instead of against the release amount.

export interface AdvanceJobView {
  postedByUid?: unknown;
  assignedProviderId?: unknown;
  assignedProviderUid?: unknown;
  assignedWorkerId?: unknown;
  escrowStatus?: unknown;
  releasePayoutRef?: unknown;
  materialsSubtotal?: unknown;
  remainingEscrowUgx?: unknown;
  materialAdvanceStatus?: unknown;
  materialAdvanceAmount?: unknown;
  moneyMovementFrozen?: unknown;
}

export const ADVANCE_FRACTION = 0.5;

export type AdvanceDecision =
  | { kind: "ALLOW"; amountUgx: number; workerUid: string; materialsSubtotal: number }
  | {
      kind: "REJECT";
      code:
        | "not-found"
        | "permission-denied"
        | "failed-precondition"
        | "invalid-argument"
        | "already-exists";
      message: string;
    };

/** Whole-shilling half of the materials subtotal, never above it. */
export function advanceAmountFor(materialsSubtotal: unknown): number | null {
  // A string that merely looks numeric ("40000") is not a materials budget: only a stored number is.
  if (typeof materialsSubtotal !== "number") return null;
  const subtotal = materialsSubtotal;
  if (!Number.isSafeInteger(subtotal) || subtotal <= 0) return null;
  return Math.max(1, Math.round(subtotal * ADVANCE_FRACTION));
}

/**
 * Decide whether this caller may request an advance, and for how much.
 *
 * The caller supplies only the job id: the materials subtotal, the worker and the escrow state all
 * come from the job document. A stranger is refused before anything is written.
 */
export function decideMaterialAdvance(
  job: AdvanceJobView | null | undefined,
  callerUid: string,
  existingAdvanceStatus?: string | null
): AdvanceDecision {
  if (!job) {
    return { kind: "REJECT", code: "not-found", message: "Job not found." };
  }
  if (!callerUid || job.postedByUid !== callerUid) {
    return { kind: "REJECT", code: "permission-denied", message: "Only the resident who posted the job can request a material advance." };
  }
  if (job.moneyMovementFrozen === true) {
    return { kind: "REJECT", code: "failed-precondition", message: "Payment is paused on this job pending review." };
  }
  if (typeof job.releasePayoutRef === "string" && job.releasePayoutRef.trim() !== "") {
    return { kind: "REJECT", code: "failed-precondition", message: "A release is already recorded; an advance requires reconciliation." };
  }
  const escrow = String(job.escrowStatus || "").trim().toUpperCase();
  if (escrow !== "FUNDS_LOCKED_IN_ESCROW") {
    return {
      kind: "REJECT",
      code: "failed-precondition",
      message: `The advance needs funded escrow (status: ${escrow || "none"}).`,
    };
  }
  // Match the other payout identity readers: the canonical UID is authoritative when present, and
  // legacy aliases are consulted only for the explicit legacy-missing markers. Truthiness or String()
  // coercion would let malformed false/0/object values discard the canonical field and select a stale
  // payee; trimming a present canonical value would silently repair identity evidence.
  const canonicalWorkerUid = job.assignedProviderUid;
  const canonicalWorkerUidMissing = canonicalWorkerUid === undefined ||
    canonicalWorkerUid === null || canonicalWorkerUid === "";
  let workerUid = "";
  if (canonicalWorkerUidMissing) {
    const legacyWorkerUid = job.assignedProviderId || job.assignedWorkerId || "";
    if (typeof legacyWorkerUid === "string" && legacyWorkerUid.length > 0 &&
        legacyWorkerUid.trim() === legacyWorkerUid) {
      workerUid = legacyWorkerUid;
    }
  } else if (typeof canonicalWorkerUid === "string" && canonicalWorkerUid.length > 0 &&
      canonicalWorkerUid.trim() === canonicalWorkerUid) {
    workerUid = canonicalWorkerUid;
  }
  if (!workerUid) {
    return {
      kind: "REJECT",
      code: "failed-precondition",
      message: canonicalWorkerUidMissing
        ? "No worker is assigned to this job yet."
        : "The canonical assigned worker identity is malformed; review the job before requesting an advance.",
    };
  }
  // The caller passes a status only when a server advance row exists. Old FAILED or malformed rows
  // can hide an ambiguous payout, so never treat them as a free slot or overwrite their history.
  if (existingAdvanceStatus !== undefined && existingAdvanceStatus !== null) {
    const existing = String(existingAdvanceStatus).trim().toUpperCase();
    return { kind: "REJECT", code: "already-exists", message: existing === "DISBURSED"
      ? "This material advance was already disbursed and cannot be re-run."
      : existing === "PENDING" ? "A material advance for this job is already pending."
        : "This material advance requires reconciliation before another attempt." };
  }
  const status = job.materialAdvanceStatus;
  const amountMarker = job.materialAdvanceAmount;
  // Job-level evidence is not enough to prove an advance, but ambiguous evidence must not be
  // silently discarded either. REQUESTED alone is the client's pre-approval state, not a payout.
  const cleanStatus = status === undefined || status === "NONE" || status === "REQUESTED";
  const cleanAmount = amountMarker === undefined || amountMarker === 0;
  if (!cleanStatus || !cleanAmount) {
    return { kind: "REJECT", code: "already-exists",
      message: "This job's material advance evidence requires reconciliation before another attempt." };
  }
  const subtotal = job.materialsSubtotal;
  const amount = advanceAmountFor(subtotal);
  if (amount === null || typeof subtotal !== "number") {
    return {
      kind: "REJECT",
      code: "invalid-argument",
      message: "This job has no materials budget to advance against.",
    };
  }
  if (job.remainingEscrowUgx !== undefined) {
    const remaining = job.remainingEscrowUgx;
    if (typeof remaining !== "number" || !Number.isSafeInteger(remaining) || remaining < amount) {
      return { kind: "REJECT", code: "failed-precondition", message: "Remaining escrow cannot fund this advance; settlement review is required." };
    }
  }
  return { kind: "ALLOW", amountUgx: amount, workerUid, materialsSubtotal: subtotal };
}
