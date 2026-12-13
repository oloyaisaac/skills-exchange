import { calculateWorkerDeductedQuote } from "./workerDeductedQuote";

// REM-026: release policy for escrow payouts. Pure, so it can be tested without Firestore.
//
// D-2026-11-24-48: the amount released is the worker's NET earnings -- gross labour and materials
// minus 5% commission and 5% maintenance on labour. See `calculateWorkerDeductedQuote`.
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
  /**
   * D-2026-11-24-48: materials payable to the worker alongside labour.
   *
   * The customer pays labour + materials; the worker receives both, LESS the two 10%-of-labour
   * deductions. Materials are never reduced by the fee, so they have to be carried through the payout
   * amount rather than being paid out of a separate bucket.
   */
  materialsSubtotal?: unknown;
  /**
   * The committed pricing snapshot's decision, if one was recorded.
   *
   * When present the payout uses it VERBATIM instead of recomputing. That is the whole point of a
   * snapshot: a job priced under a policy must be paid under that policy even if the rate changes
   * before the release happens. A missing snapshot means the job predates the policy or was priced by
   * an older path, and the amount is then derived from the approved policy here.
   */
  workerNetEarningsUgx?: unknown;
  /**
   * What the collection actually asked the customer for, derived by the approved policy.
   *
   * The ceiling a snapshot payout is checked against. `escrowAmount` is written by clients and on a
   * policy-priced job holds labour only, so it is the wrong bound for a payout that also carries
   * materials.
   */
  customerTotalUgx?: unknown;
  releasePayoutRef?: unknown;
}

export type ReleaseDecision =
  | { kind: "ALREADY_RELEASED"; payoutRef: string }
  | { kind: "REJECT"; code: "not-found" | "failed-precondition"; message: string }
  | { kind: "RELEASE"; amount: number; payoutRef: string };

/**
 * Statuses at which escrow may be released to the worker.
 *
 * `IN_PROGRESS` used to be here, and that was a money hole rather than a generosity: the JOB OWNER
 * calls `releaseEscrowToWorker`, and an owner could therefore release a worker's pay while the job was
 * still underway -- before the work was claimed done, before any completion evidence existed, and
 * without the worker asking. The client is STRICTER than this was: `isJobTransitionAuthorized` only
 * permits PAYMENT_RELEASED from COMPLETED. A server that is more permissive than the client is the wrong
 * way round, because the client is the part an attacker controls.
 *
 * `WORK_COMPLETED` is kept: it is a legacy spelling the app writes for a finished job under some paths.
 * It means the work is done, which is the property that matters.
 *
 * The evidence question -- photographs, the doorstep PIN -- belongs to the completion transition, not
 * here. This gate answers one thing: may money move for THIS job in THIS state. The job must be
 * finished; whether it was finished honestly is a dispute's business, and the dispute check downstream
 * is what stops a payout on a contested job.
 */
const RELEASABLE_STATUSES = ["COMPLETED", "WORK_COMPLETED"];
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
  // ============================ THE APPROVED DEDUCTION (D-2026-11-24-48) ============================
  //
  // The worker is paid GROSS minus 5% commission minus 5% maintenance, both on LABOUR only. Before
  // this, the payout was the full labour total and the platform fee was never collected from anyone:
  // the customer was charged a surcharge that went to the platform on top, and the worker received
  // 100% of their labour. Under the approved policy the platform's revenue comes out of the worker's
  // earnings instead, so a payout that still returns full labour would pay the worker the platform's
  // money and leave the ledger unable to reconcile.
  //
  // The snapshot wins when it exists. Recomputing a historical job at today's rate is exactly the
  // "do not recalculate historical fees using a newly changed policy" failure, and the snapshot is the
  // only record that can prevent it.
  const snapshotNet = job.workerNetEarningsUgx;
  let amount: number;
  if (snapshotNet != null) {
    const net = Number(snapshotNet);
    if (!Number.isSafeInteger(net) || net < 0) {
      return {
        kind: "REJECT",
        code: "failed-precondition",
        message: "This job's pricing snapshot records an invalid worker net amount.",
      };
    }
    // A snapshot that pays more than the escrow holds is a corrupt record, not a payout.
    //
    // THE SNAPSHOT'S OWN TOTAL COMES FIRST. `escrowAmount` is a client-written field and, on a job
    // priced under this policy, it holds the LABOUR figure -- while the worker is owed labour less the
    // deductions PLUS materials. Bounding the payout by labour alone refused every snapshot-bearing job
    // that had materials: the first end-to-end run of a committed snapshot rejected 117,000 against a
    // 80,000 "escrow", and the release path would have been dead on the live path even after the
    // snapshot was finally written. `customerTotalUgx` is the amount the collection was actually asked
    // for, derived by the policy, so it is the right ceiling.
    //
    // The other fields stay as fallbacks for rows written by the older paths, which have no snapshot.
    const escrowHeld = Number(
      job.customerTotalUgx ?? job.escrowAmount ?? job.laborTotal ?? 0,
    );
    if (Number.isSafeInteger(escrowHeld) && net > escrowHeld) {
      return {
        kind: "REJECT",
        code: "failed-precondition",
        message: "This job's pricing snapshot would pay the worker more than was collected; refusing.",
      };
    }
    amount = net;
  } else if (job.laborTotal != null) {
    const labor = Number(job.laborTotal);
    const materials = Number(job.materialsSubtotal ?? 0);
    if (!Number.isSafeInteger(labor) || labor <= 0 || !Number.isSafeInteger(materials) || materials < 0) {
      return { kind: "REJECT", code: "failed-precondition", message: "Job has no valid whole-UGX payable amount." };
    }
    // One implementation of the approved policy, shared with `priceJobQuote` and the ledger. Writing the
    // percentages a second time here is the defect `check_platform_fee_single_source` exists to refuse.
    amount = calculateWorkerDeductedQuote(labor, materials).workerEntitlementUgx;
  } else {
    // No labour component: a legacy job priced before quotes were itemised. The fee cannot be computed
    // without a labour base, and inventing one would take a percentage of an unknown. The legacy
    // `escrowAmount`/`budget` fallback is paid in full, which is what those jobs agreed.
    const legacyAmount = Number(job.escrowAmount ?? job.budget ?? 0);
    if (!Number.isSafeInteger(legacyAmount) || legacyAmount <= 0) {
      return { kind: "REJECT", code: "failed-precondition", message: "Job has no valid whole-UGX payable amount." };
    }
    // Deliberately NOT an early return: the wallet check below must run for every release. An early
    // `return { kind: "RELEASE" }` here released money to a worker with no valid mobile-money number,
    // which the `badWallet` assertion caught when this branch was first written.
    amount = legacyAmount;
  }
  if (!Number.isSafeInteger(amount) || amount < 0) {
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
