import { calculateWorkerDeductedQuote, workerDeductionAtBps } from "./workerDeductedQuote";
import { hasExistingSnapshotEvidence } from "./pricingSnapshot";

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
  remainingEscrowUgx?: unknown;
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
  /** Separately agreed non-labour charges; they are paid in full and never enter the fee base. */
  additionalChargesUgx?: unknown;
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
  /**
   * The snapshot's own fee components and the rate it was priced at.
   *
   * These exist so the payout can be RECONCILED against the record it is taken from. Without them
   * `decideEscrowRelease` paid `workerNetEarningsUgx` verbatim and bounded it only by
   * `customerTotalUgx`, which accepted a snapshot whose fee was recorded as zero -- the worker was
   * paid the platform's 10% as well as their own earnings. See `reconcileSnapshotPayout`.
   */
  commissionUgx?: unknown;
  maintenanceUgx?: unknown;
  platformFeeUgx?: unknown;
  pricingCommissionBps?: unknown;
  pricingMaintenanceBps?: unknown;
  pricingPolicyVersion?: unknown;
  pricingSnapshotVersion?: unknown;
  pricingSnapshotSource?: unknown;
  agreementBindingVersion?: unknown;
  agreementContentHash?: unknown;
  releasePayoutRef?: unknown;
}

/**
 * Does this stored snapshot's own arithmetic support the net it claims to pay?
 *
 * WHY THIS EXISTS. `decideEscrowRelease` pays `workerNetEarningsUgx` VERBATIM, because a committed
 * price must not be recomputed at today's rate. That is correct and stays. The defect was that
 * "verbatim" was the ONLY check: the payout was bounded by `customerTotalUgx` and nothing else, so a
 * snapshot carrying `platformFeeUgx: 0, workerNetEarningsUgx: customerTotalUgx` -- a record whose
 * deductions were never applied -- released the full customer total to the worker, including the
 * platform's 10%. Reproduced before this guard existed:
 *
 *   labour 100,000, customer 100,000, commission 0, maintenance 0, fee 0, net 100,000 -> RELEASE 100,000
 *
 * The platform lost its entire fee and the fee ledger would not reconcile against the payout.
 *
 * WHAT IT DOES NOT DO. It never reads the current rate constants. A snapshot states the rate it was
 * priced at (`pricingCommissionBps` / `pricingMaintenanceBps`) and is re-derived at THAT rate, so a
 * job priced before a rate change still pays what it agreed -- the failure the snapshot exists to
 * prevent. Recomputing at today's constants would rewrite history, which is forbidden.
 *
 * Returns null when the snapshot is internally consistent, or the sentence explaining why not.
 */
export function reconcileSnapshotPayout(job: ReleaseJobView, net: number): string | null {
  const hasSnapshotVersion = Object.prototype.hasOwnProperty.call(job, "pricingSnapshotVersion");
  if (hasSnapshotVersion && job.pricingSnapshotVersion !== "worker-deducted-v1") {
    return "This job's pricing snapshot has an unknown or malformed schema version; refusing to pay against it.";
  }
  const hasSnapshotSource = Object.prototype.hasOwnProperty.call(job, "pricingSnapshotSource");
  if (
    hasSnapshotSource &&
    job.pricingSnapshotSource !== "job-quote-accepted" &&
    job.pricingSnapshotSource !== "job-agreement-bound"
  ) {
    return "This job's pricing snapshot has an unknown or malformed source; refusing to pay against it.";
  }

  // The two stamped rates are the record's own statement of what it was priced at. `0` is a real
  // rate (a zero-fee policy) so this is a presence check, not a truthiness one.
  const commissionBps = job.pricingCommissionBps;
  const maintenanceBps = job.pricingMaintenanceBps;
  if (commissionBps === undefined || maintenanceBps === undefined) {
    // A snapshot WITH a net but WITHOUT the rates it was priced at cannot be reconciled: there is no
    // rate to check it against, and the only alternatives are trusting it blindly (the defect) or
    // applying today's rate (rewriting history). Refusing is the one answer that moves no money.
    return (
      "This job's pricing snapshot does not record the fee rates it was priced at, so the payout " +
      "cannot be reconciled against it. Nothing has been paid; the job needs its snapshot corrected."
    );
  }
  if (
    !Number.isSafeInteger(commissionBps) ||
    !Number.isSafeInteger(maintenanceBps) ||
    (commissionBps as number) < 0 ||
    (maintenanceBps as number) < 0
  ) {
    return "This job's pricing snapshot records fee rates that are not whole non-negative basis points; refusing to pay against it.";
  }
  if (job.pricingPolicyVersion !== "worker-deducted-v1") {
    return "This job's pricing snapshot does not reconcile to a recognized worker-deducted policy version; refusing to pay against it.";
  }
  const labor = job.laborTotal;
  if (typeof labor !== "number" || !Number.isSafeInteger(labor) || labor <= 0) {
    return "This job's pricing snapshot records a labour base that is not a positive whole UGX amount; refusing to pay against it.";
  }
  // Re-derive at the SNAPSHOT's own rates. `workerDeductedQuote` fixes the rate as a constant; this
  // is the reconciliation of a STORED record against itself, so the rate comes from the record --
  // see `workerDeductionAtBps`, which exists for exactly this caller and shares the rounding rule
  // with the current-policy calculator rather than repeating it.
  let expected: { commissionUgx: number; maintenanceUgx: number; platformFeeUgx: number };
  try {
    expected = workerDeductionAtBps(labor, commissionBps, maintenanceBps);
  } catch (error) {
    return `This job's pricing snapshot records fee rates that cannot be applied to its labour base (${(error as Error).message}); refusing to pay against it.`;
  }
  const expectedFee = expected.platformFeeUgx;
  const expectedCommission = expected.commissionUgx;
  const expectedMaintenance = expected.maintenanceUgx;
  const recorded = [job.commissionUgx, job.maintenanceUgx, job.platformFeeUgx];
  if (recorded.some((value) => typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)) {
    return "This job's pricing snapshot is missing a fee component it was priced with; refusing to pay against it.";
  }
  if (
    job.commissionUgx !== expectedCommission ||
    job.maintenanceUgx !== expectedMaintenance ||
    job.platformFeeUgx !== expectedFee
  ) {
    return (
      `This job's pricing snapshot does not reconcile: at the recorded ${commissionBps}/${maintenanceBps} bps ` +
      `on ${labor} UGX labour the fees are ${expectedCommission} + ${expectedMaintenance}, but the snapshot ` +
      `records ${String(job.commissionUgx)} + ${String(job.maintenanceUgx)}. Refusing to pay a figure that ` +
      `does not add up; nothing has been paid.`
    );
  }
  // The snapshot's own total must be the record's components: "gross less deductions" is what a net IS.
  // `customerTotalUgx` carries any additional non-labour charges, which are paid in full and are not in
  // the fee base, so the reconciling identity is net + fee == customerTotal.
  const customerTotal = job.customerTotalUgx;
  if (typeof customerTotal !== "number" || !Number.isSafeInteger(customerTotal) || customerTotal < 0) {
    return "This job's pricing snapshot records no usable customer total; refusing to pay against it.";
  }
  if (net > customerTotal) {
    return "This job's pricing snapshot would pay the worker more than was collected; refusing.";
  }

  // Reconcile the whole priced breakdown, not only `net + fee`. A worker payout could otherwise pass
  // while the stored labour/material/additional-charge lines described a different customer bill.
  // Missing/null materials and extras remain the documented zero defaults for older rows, but every
  // present amount must be numeric whole UGX; coercing a stored string is not pricing evidence.
  const materials = job.materialsSubtotal == null ? 0 : job.materialsSubtotal;
  const additional = job.additionalChargesUgx == null ? 0 : job.additionalChargesUgx;
  if (typeof materials !== "number" || !Number.isSafeInteger(materials) || materials < 0) {
    return "This job's pricing snapshot records materials that are not a nonnegative whole UGX amount; refusing to pay against it.";
  }
  if (typeof additional !== "number" || !Number.isSafeInteger(additional) || additional < 0) {
    return "This job's pricing snapshot records additional charges that are not a nonnegative whole UGX amount; refusing to pay against it.";
  }
  if (materials > Number.MAX_SAFE_INTEGER - labor || additional > Number.MAX_SAFE_INTEGER - labor - materials) {
    return "This job's pricing snapshot line items exceed the safe whole UGX range; refusing to pay against it.";
  }
  const expectedCustomerTotal = labor + materials + additional;
  if (expectedCustomerTotal !== customerTotal) {
    return (
      `This job's pricing snapshot line items (labour ${labor}, materials ${materials}, additional charges ${additional}) ` +
      `do not reconcile to customer total ${customerTotal}; refusing to pay against it.`
    );
  }
  if (expectedFee > Number.MAX_SAFE_INTEGER - net || expectedFee + net !== customerTotal) {
    return (
      `This job's pricing snapshot records a net of ${net} against a customer total of ${customerTotal} ` +
      `and fees of ${expectedFee}; the three do not reconcile (net + fee must equal the customer total). ` +
      `Refusing to pay; nothing has been paid.`
    );
  }
  return null;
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
  if (typeof job.releasePayoutRef === "string" && job.releasePayoutRef.trim() !== "") {
    return { kind: "REJECT", code: "failed-precondition", message: "A prior release is recorded; payout reconciliation is required." };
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
  // before the uid was mirrored. Only absent/null/empty-string values mean "not mirrored": false, 0,
  // and other malformed present values must not open the legacy fallback.
  const canonicalUid = job.assignedProviderUid;
  const canonicalUidMissing = canonicalUid === undefined || canonicalUid === null || canonicalUid === "";
  const assignees = canonicalUidMissing
    ? [job.assignedProvider, job.assignedWorkerId, job.assignedProviderId]
    : [canonicalUid];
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
  const hasSnapshot = hasExistingSnapshotEvidence(job as unknown as Record<string, unknown>);
  const snapshotNet = job.workerNetEarningsUgx;
  let amount: number;
  if (hasSnapshot) {
    // Any server-owned snapshot field is evidence, even if the net itself is missing/null. Do not
    // interpret a partial or unknown committed price as a legacy job and silently re-price it today.
    if (typeof snapshotNet !== "number" || !Number.isSafeInteger(snapshotNet) || snapshotNet < 0) {
      return {
        kind: "REJECT",
        code: "failed-precondition",
        message: "This job has incomplete or malformed pricing snapshot evidence; settlement review is required.",
      };
    }
    // The snapshot is checked against its own stamped rates and complete line-item total before its
    // net is used. No amount is coerced from a durable string or inferred from `escrowAmount`.
    const mismatch = reconcileSnapshotPayout(job, snapshotNet);
    if (mismatch) {
      return { kind: "REJECT", code: "failed-precondition", message: mismatch };
    }
    amount = snapshotNet;
  } else {
    // A separately recorded charge cannot be silently discarded by the legacy quote fallback. A
    // positive or malformed extra needs a complete committed snapshot so collection, payout and ledger
    // all use the same total. Missing/null remains the documented zero default.
    const rawAdditional = job.additionalChargesUgx;
    if (rawAdditional != null &&
        (typeof rawAdditional !== "number" || !Number.isSafeInteger(rawAdditional) || rawAdditional < 0)) {
      return {
        kind: "REJECT",
        code: "failed-precondition",
        message: "Job has malformed additional-charge evidence; settlement review is required.",
      };
    }
    if (rawAdditional != null && rawAdditional > 0) {
      return {
        kind: "REJECT",
        code: "failed-precondition",
        message: "Additional charges require a complete committed pricing snapshot before payout.",
      };
    }

    if (job.laborTotal != null) {
      const labor = job.laborTotal;
      const materials = job.materialsSubtotal == null ? 0 : job.materialsSubtotal;
      if (typeof labor !== "number" || !Number.isSafeInteger(labor) || labor <= 0 ||
          typeof materials !== "number" || !Number.isSafeInteger(materials) || materials < 0) {
        return { kind: "REJECT", code: "failed-precondition", message: "Job has no valid whole-UGX payable amount." };
      }
      // One implementation of the approved policy, shared with `priceJobQuote` and the ledger. Writing the
      // percentages a second time here is the defect `check_platform_fee_single_source` exists to refuse.
      try {
        amount = calculateWorkerDeductedQuote(labor, materials).workerEntitlementUgx;
      } catch {
        return { kind: "REJECT", code: "failed-precondition", message: "Job pricing exceeds the safe whole-UGX range." };
      }
    } else {
      // No labour component: a legacy job priced before quotes were itemised. The fee cannot be computed
      // without a labour base, and inventing one would take a percentage of an unknown. The legacy
      // `escrowAmount`/`budget` fallback is paid in full, which is what those jobs agreed.
      const legacyAmount = job.escrowAmount ?? job.budget ?? 0;
      if (typeof legacyAmount !== "number" || !Number.isSafeInteger(legacyAmount) || legacyAmount <= 0) {
        return { kind: "REJECT", code: "failed-precondition", message: "Job has no valid whole-UGX payable amount." };
      }
      // Deliberately NOT an early return: the wallet check below must run for every release. An early
      // `return { kind: "RELEASE" }` here released money to a worker with no valid mobile-money number,
      // which the `badWallet` assertion caught when this branch was first written.
      amount = legacyAmount;
    }
  }
  if (!Number.isSafeInteger(amount) || amount < 0) {
    return { kind: "REJECT", code: "failed-precondition", message: "Job has no valid whole-UGX payable amount." };
  }
  // Do not invent a revised entitlement after a partial refund. If the committed payout no
  // longer fits the recorded remaining escrow, an operator must resolve the split first.
  if (job.remainingEscrowUgx !== undefined) {
    const remaining = job.remainingEscrowUgx;
    if (typeof remaining !== "number" || !Number.isSafeInteger(remaining) || remaining < 0 || amount > remaining) {
      return { kind: "REJECT", code: "failed-precondition", message: "Remaining escrow cannot fund this payout; settlement review is required." };
    }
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
