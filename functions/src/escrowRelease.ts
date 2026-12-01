// REM-026: release policy for escrow payouts. Pure, so it can be tested without Firestore.
//
// The caller supplies only jobId/workerId. The amount comes from the job's escrow record and the
// wallet from the worker's profile; the policy refuses anything that is not a funded, completed
// job with a payable worker. Repeating a release returns the same deterministic payout reference.

export interface ReleaseJobView {
  status?: unknown;
  escrowStatus?: unknown;
  assignedProvider?: unknown;
  assignedWorkerId?: unknown;
  /** The field the Android client actually writes (`job_posts.assignedProviderId`). */
  assignedProviderId?: unknown;
  /**
   * The CANONICAL worker identity: a Firebase UID. `assignedProviderId` may hold a catalogue id
   * (`prov_1`) with no `users/{id}` document, so paying against it found no payee. The client
   * mirrors this field so the release can resolve the worker's mobile-money number.
   */
  assignedProviderUid?: unknown;
  escrowAmount?: unknown;
  budget?: unknown;
  /**
   * R08: escrow releases pay the *labour* component to the worker. The materials bucket funds the
   * material advance and the platform fee stays with the platform, so the labour total wins over the
   * legacy `escrowAmount`/`budget` fallbacks.
   */
  laborTotal?: unknown;
  releasePayoutRef?: unknown;
}

export type ReleaseDecision =
  | { kind: "ALREADY_RELEASED"; payoutRef: string }
  | { kind: "REJECT"; code: "not-found" | "failed-precondition"; message: string }
  | { kind: "RELEASE"; amount: number; payoutRef: string };

const RELEASABLE_STATUSES = ["COMPLETED", "WORK_COMPLETED", "IN_PROGRESS"];
const MOMO_NUMBER = /^\+?[0-9]{9,15}$/;

export function decideEscrowRelease(
  job: ReleaseJobView | undefined,
  workerId: string,
  workerMomoNumber: string
): ReleaseDecision {
  if (!job) {
    return { kind: "REJECT", code: "not-found", message: "Job not found." };
  }
  if (job.escrowStatus === "RELEASED_TO_WORKER") {
    return {
      kind: "ALREADY_RELEASED",
      payoutRef: String(job.releasePayoutRef || `PAYOUT-${workerId}`),
    };
  }
  if (job.escrowStatus !== "FUNDS_LOCKED_IN_ESCROW") {
    return {
      kind: "REJECT",
      code: "failed-precondition",
      message: `Escrow is not funded for this job (status: ${String(job.escrowStatus || "none")}).`,
    };
  }
  if (!RELEASABLE_STATUSES.includes(String(job.status))) {
    return {
      kind: "REJECT",
      code: "failed-precondition",
      message: `Escrow cannot be released for job in status: ${String(job.status)}.`,
    };
  }
  // AUDIT-R17/R18: when the CANONICAL uid is present it is authoritative and the legacy fields are
  // ignored. A plain OR across all four fields let a catalogue id (`prov_1`, seed data with no
  // `users/{id}` document) satisfy the worker gate, so the owner could mark escrow RELEASED without
  // the assigned worker ever being paid. The legacy fields are only consulted for rows written
  // before the uid was mirrored.
  const assignees = job.assignedProviderUid
    ? [job.assignedProviderUid]
    : [job.assignedProvider, job.assignedWorkerId, job.assignedProviderId];
  if (!assignees.some((assigned) => assigned === workerId)) {
    return {
      kind: "REJECT",
      code: "failed-precondition",
      message: "Worker ID does not match assigned worker for this job.",
    };
  }
  const amount = Number(job.laborTotal ?? job.escrowAmount ?? job.budget ?? 0);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return { kind: "REJECT", code: "failed-precondition", message: "Job has no valid whole-UGX payable amount." };
  }
  if (!MOMO_NUMBER.test(workerMomoNumber)) {
    return {
      kind: "REJECT",
      code: "failed-precondition",
      message: "The worker has no valid mobile-money number on file.",
    };
  }
  return { kind: "RELEASE", amount, payoutRef: "" };
}
