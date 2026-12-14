/**
 * REM-032: a funded escrow nobody will ever move.
 *
 * The failure this addresses is quiet and expensive. A job reaches `FUNDS_LOCKED_IN_ESCROW`,
 * the worker finishes, and then nothing happens — the resident never confirms, or the worker
 * never asks for release, or a dispute is opened and abandoned. The customer's money is not
 * lost, it is *frozen*, and no screen anywhere says so. `reconciliation.ts` handles payouts that
 * were *attempted*; nothing handled escrow that was *funded and then stopped*.
 *
 * This module is the decision only: it is pure (no Firestore, no clock, no I/O) so the rules can
 * be executed and tested here rather than argued about in review. The caller supplies `now` and
 * the job view, and writes whatever this returns.
 *
 * ## What "stuck" means, stated precisely
 *
 * A job is *aging* when it has been funded for longer than the window its own state implies, and
 * *stuck* when it has been aging for several windows with no movement. Both are graded, because a
 * single threshold produces an alert nobody reads: on day one everything is "stuck" and by day
 * thirty the alert is filtered.
 *
 * ## Design rules, each preventing a specific failure
 *
 *  1. **Never an alert with no amounts.** A "job 123 is stuck" alert makes an operator open a
 *     console to find out whether a million shillings or a thousand is at risk. Every alert carries
 *     the exact UGX at stake, and refuses to grade a job whose money it cannot read.
 *
 *  2. **Never an alert with no next action.** An alert that says "investigate" is a task with no
 *     owner. Each grade names the concrete transition that is overdue, so the operator knows
 *     whether to chase the resident, the worker, or the dispute queue.
 *
 *  3. **`unknown` funding age never alerts.** If `escrowLockedAt` is missing or unparseable the age
 *     is unknowable, and a job funded five minutes ago would otherwise page someone at 3am. It is
 *     reported as `UNREADABLE` so the *silence* is itself visible, and the operator can see how
 *     many jobs they are blind to.
 *
 *  4. **A released or refunded job is never stuck.** `RELEASED_TO_WORKER` and `REFUNDED` are
 *     terminal for escrow: the money left. Including them would generate an alert for every
 *     settled job in history.
 *
 *  5. **`REFUND_PENDING` is its own case.** The money is meant to be leaving but has not; that is a
 *     different failure (a stalled refund, often a provider problem) from a resident who has not
 *     confirmed, and merging the two sends operators to the wrong place.
 *
 *  6. **Deterministic ids.** The caller writes one document per (job, grade, day) so a sweep that
 *     runs hourly does not produce twenty-four copies of the same alert. The id is computed here,
 *     where it can be tested, not in the caller.
 */

/** Canonical escrow values. Mirrors `check_rules_status_vocabulary.mjs` and `Entities.kt`. */
export const ESCROW_TERMINAL = ["RELEASED_TO_WORKER", "REFUNDED"] as const;

/** Funded states where money is held and something is owed to somebody. */
/**
 * Statuses that hold money but are not part of the confirm/release cycle above.
 *
 * `SETTLEMENT_REVIEW` is written by `cancelJob` when a cancellation owes BOTH the worker and the
 * resident, so the balance cannot be expressed as one refund. It must be watched: nobody settles it
 * automatically, and both parties are waiting on an operator.
 */
const FUNDED_BY_NAME = ["SETTLEMENT_REVIEW", "REFUND_PENDING"];

/**
 * Statuses known to hold no money. Anything else with a non-zero amount is treated as possibly
 * funded, because the alternative is a monitor that trusts its own ignorance.
 */
const KNOWN_EMPTY = ["", "QUOTE_PENDING", "DEPOSIT_PROMPTED", "REQUESTED", "ACCEPTED"];

const AWAITING_RESIDENT_CONFIRMATION = ["FUNDS_LOCKED_IN_ESCROW", "WORK_IN_PROGRESS"];
const AWAITING_RELEASE = ["PROOF_SUBMITTED"];

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export type EscrowGrade = "OK" | "AGING" | "STUCK" | "STALLED_REFUND" | "UNREADABLE";

export interface EscrowJobView {
  jobId: string;
  escrowStatus?: unknown;
  status?: unknown;
  /** Epoch ms, as written by `confirmationSuccess` when the funds locked. */
  escrowLockedAt?: unknown;
  /** Whole UGX held. Read from the stored quote, never recomputed here. */
  grandTotal?: unknown;
  escrowAmount?: unknown;
  /**
   * The committed customer total written by `pricingSnapshotJobFields` (D-2026-11-24-48).
   *
   * A snapshot-priced job carries THIS field and neither of the two above, so a monitor that read
   * only `grandTotal`/`escrowAmount` saw `undefined` for every job priced under the current policy.
   * Read through `escrowHeldUgx`, which tries this one first.
   */
  customerTotalUgx?: unknown;
  /** Present when the job is in dispute; a dispute is a legitimate reason for money to sit. */
  disputeId?: unknown;
  disputeStatus?: unknown;
}

export interface EscrowThresholds {
  /** How long a funded job may wait for confirmation before it is merely aging. */
  agingAfterMs: number;
  /** How long before it is stuck and someone must act. */
  stuckAfterMs: number;
  /** A refund that has not completed in this long is a provider problem, not a user one. */
  refundStalledAfterMs: number;
}

/**
 * Defaults chosen against the product, not against convenience.
 *
 * A resident confirming a completed job is a same-day action, so 3 days of silence is already
 * unusual and 7 is a decision someone has avoided making. A refund that takes longer than 2 days
 * means the provider has not settled and no amount of waiting will fix it.
 */
export const DEFAULT_ESCROW_THRESHOLDS: EscrowThresholds = {
  agingAfterMs: 3 * DAY_MS,
  stuckAfterMs: 7 * DAY_MS,
  refundStalledAfterMs: 2 * DAY_MS,
};

export interface EscrowAlert {
  readonly jobId: string;
  readonly grade: EscrowGrade;
  /** What is at stake, in whole UGX. Absent only when it could not be read (UNREADABLE/OK). */
  readonly amountUgx?: number;
  /** Exact age in whole hours, absent when unknowable. */
  readonly ageHours?: number;
  /** The transition that is overdue, in operator language. Never "investigate". */
  readonly overdueAction?: string;
  readonly severity?: "warning" | "critical";
  /** Deterministic, so a repeated sweep converges on one document rather than one per run. */
  readonly alertId?: string;
}

const whole = (value: unknown): number | undefined => {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) return undefined;
  return value;
};

/**
 * The whole-UGX amount this job's escrow holds, from whichever field the pricing policy wrote it to.
 *
 * WHY THIS IS A FUNCTION AND NOT A `??` CHAIN AT EACH CALL SITE. `grandTotal` and `escrowAmount`
 * were the fields a customer-surcharge job carried. A job priced under `D-2026-11-24-48` carries
 * NEITHER: `pricingSnapshotJobFields` writes `customerTotalUgx` and nothing else, so both
 * `whole(job.grandTotal)` and `whole(job.escrowAmount)` were `undefined` for every snapshot job.
 *
 * Measured before this fix: a funded, 240-hour-old snapshot job (100,000 labour + 50,000 materials)
 * graded `UNREADABLE` with no `amountUgx`, so the sweep reported `atRiskUgx: 0` -- money sitting in
 * escrow produced no alert at all. This is the same class of defect as the statement bug
 * (`D-2026-11-24-50`): a reader naming a field no writer produces, inside a callback only a database
 * could reach.
 *
 * ORDER. `customerTotalUgx` first because it is the committed price under the current policy; then
 * `grandTotal` (the surcharge model's customer total) and `escrowAmount` (the legacy reserved
 * amount). Each is a whole-UGX figure for the same thing -- what the customer paid into escrow --
 * so this does not pick between meanings, only between field names.
 *
 * A non-integer, a string or a missing field is `undefined` rather than 0: the caller's rule is
 * "never grade money we cannot read", and a 0 would read as "nothing at risk".
 *
 * WHY THIS IS NOT `customerPaidUgx` (refundStatus.ts), which solves the same field-name problem for
 * the money paths. That one ends at `laborTotal`, because a release pays it when no other amount
 * exists; the monitor deliberately does not, because a row whose only number is labour cannot say
 * what is HELD, and grading such a row as funded would invent an amount to alert about. The two
 * fallback sets differ on purpose, so they are two functions with their own tests rather than one
 * with a flag.
 */
export function escrowHeldUgx(job: EscrowJobView): number | undefined {
  return whole(job.customerTotalUgx) ?? whole(job.grandTotal) ?? whole(job.escrowAmount);
}

/** Epoch ms from a number or a Firestore Timestamp-like `{ seconds }`/`{ toMillis }`. */
function epochMs(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  if (value && typeof value === "object") {
    const candidate = value as { toMillis?: unknown; seconds?: unknown };
    if (typeof candidate.toMillis === "function") {
      try {
        const ms = (candidate.toMillis as () => unknown)();
        if (typeof ms === "number" && Number.isFinite(ms) && ms > 0) return ms;
      } catch {
        return undefined;
      }
    }
    if (typeof candidate.seconds === "number" && Number.isFinite(candidate.seconds)) {
      return candidate.seconds * 1000;
    }
  }
  return undefined;
}

/**
 * Grade one job. Pure: same inputs, same output, no clock.
 *
 * Returns `OK` for jobs that are terminal, not yet funded, or within their window — the caller
 * writes nothing for those, which is the common case and must be cheap.
 */
export function gradeEscrowJob(
  job: EscrowJobView,
  now: number,
  thresholds: EscrowThresholds = DEFAULT_ESCROW_THRESHOLDS
): EscrowAlert {
  const escrowStatus =
    typeof job.escrowStatus === "string" && job.escrowStatus.trim()
      ? job.escrowStatus.trim()
      : "";

  // Rule 4: terminal escrow is never stuck.
  if ((ESCROW_TERMINAL as readonly string[]).includes(escrowStatus)) {
    return { jobId: job.jobId, grade: "OK" };
  }

  const funded =
    AWAITING_RESIDENT_CONFIRMATION.includes(escrowStatus) ||
    AWAITING_RELEASE.includes(escrowStatus) ||
    escrowStatus === "REFUND_PENDING";
  if (!funded) {
    // QUOTE_PENDING / DEPOSIT_PROMPTED hold no money, so there is nothing to freeze.
    //
    // But this branch is reached by EVERY status the list above does not name, and treating an
    // unknown status as "holds no money" is a fail-open default: a status written by a newer client,
    // a half-finished migration or a typo in a refund path would be silently graded OK and its money
    // never watched. That is the same class of failure as a monitor that only watches the states
    // someone remembered to list.
    //
    // `SETTLEMENT_REVIEW` is the case that proved it: a cancelled job needing a split payout was
    // graded OK, so neither the worker's share nor the resident's refund would ever page anyone. It
    // is now named as holding money, and so is any status that cannot be shown to hold none while
    // the job carries a non-zero amount.
    const holdsMoneyByName =
      FUNDED_BY_NAME.includes(escrowStatus) ||
      (escrowStatus.length > 0 &&
        escrowHeldUgx(job) !== undefined &&
        (escrowHeldUgx(job) ?? 0) > 0 &&
        !KNOWN_EMPTY.includes(escrowStatus));
    if (!holdsMoneyByName) {
      return { jobId: job.jobId, grade: "OK" };
    }
    // Falls through to the age/amount rules below, which report an unreadable row rather than a
    // healthy one. An unknown state is reported, never alerted as if its age were known.
    if (epochMs(job.escrowLockedAt) === undefined) {
      const unknownAmount = escrowHeldUgx(job);
      return {
        jobId: job.jobId,
        grade: "UNREADABLE",
        ...(unknownAmount !== undefined ? { amountUgx: unknownAmount } : {}),
      };
    }
  }

  const amount = escrowHeldUgx(job);
  const lockedAt = epochMs(job.escrowLockedAt);

  // Rule 3: an unreadable age is reported, not alerted, and never guessed.
  if (lockedAt === undefined) {
    return {
      jobId: job.jobId,
      grade: "UNREADABLE",
      ...(amount !== undefined ? { amountUgx: amount } : {}),
    };
  }

  const ageMs = now - lockedAt;
  // A clock skew or a future timestamp is not an aging job; ignoring it stops a single bad row
  // from producing a permanent, unclearable alert.
  if (ageMs <= 0) return { jobId: job.jobId, grade: "OK" };

  const ageHours = Math.floor(ageMs / HOUR_MS);

  // Rule 1: never grade money we cannot read.
  if (amount === undefined) {
    return { jobId: job.jobId, grade: "UNREADABLE", ageHours };
  }

  // Rule 5: a stalled refund is its own failure, and its own page.
  if (escrowStatus === "REFUND_PENDING") {
    if (ageMs < thresholds.refundStalledAfterMs) {
      return { jobId: job.jobId, grade: "OK", amountUgx: amount, ageHours };
    }
    return {
      jobId: job.jobId,
      grade: "STALLED_REFUND",
      amountUgx: amount,
      ageHours,
      severity: "critical",
      overdueAction:
        "The refund has not settled. Check the provider for the refund reference before " +
        "telling the resident anything: the money may already be moving, and a second refund " +
        "attempt is worse than a slow one.",
      alertId: escrowAlertId(job.jobId, "STALLED_REFUND", now),
    };
  }

  // A live dispute explains the wait; escalating one separately would duplicate the dispute queue.
  const disputed = escrowStatus === "PROOF_SUBMITTED" && Boolean(job.disputeId);
  if (disputed) {
    return { jobId: job.jobId, grade: "OK", amountUgx: amount, ageHours };
  }

  const overdueAction = AWAITING_RELEASE.includes(escrowStatus)
    ? "The work is marked complete and the resident has not confirmed. Contact the resident; " +
      "auto-release or an operator decision releases escrow to the worker."
    : "The resident has not confirmed completion. Contact the resident before the worker " +
      "escalates; if the resident is unreachable, this is a dispute, not a release.";

  if (ageMs >= thresholds.stuckAfterMs) {
    return {
      jobId: job.jobId,
      grade: "STUCK",
      amountUgx: amount,
      ageHours,
      severity: amount >= 500_000 ? "critical" : "warning",
      overdueAction,
      alertId: escrowAlertId(job.jobId, "STUCK", now),
    };
  }

  if (ageMs >= thresholds.agingAfterMs) {
    return {
      jobId: job.jobId,
      grade: "AGING",
      amountUgx: amount,
      ageHours,
      severity: "warning",
      overdueAction,
      alertId: escrowAlertId(job.jobId, "AGING", now),
    };
  }

  return { jobId: job.jobId, grade: "OK", amountUgx: amount, ageHours };
}

/**
 * One alert per job, per grade, per UTC day.
 *
 * A sweep every hour over 500 jobs must not write 12,000 documents a day. The day bucket means a
 * row that stays stuck files one reminder a day rather than disappearing after the first, which is
 * how a stuck escrow gets forgotten for a month.
 */
export function escrowAlertId(jobId: string, grade: Exclude<EscrowGrade, "OK" | "UNREADABLE">, now: number): string {
  const day = new Date(now).toISOString().slice(0, 10);
  return `${day}_${grade}_${jobId}`;
}

export interface EscrowSweepReport {
  readonly now: number;
  readonly checked: number;
  readonly ok: number;
  readonly aging: number;
  readonly stuck: number;
  readonly stalledRefund: number;
  readonly unreadable: number;
  /** Total held in jobs that are aging, stuck or in a stalled refund. */
  readonly atRiskUgx: number;
  readonly alerts: EscrowAlert[];
}

/**
 * Grade a page of jobs and summarise.
 *
 * The summary is what an operator reads first, and `atRiskUgx` is deliberately the sum over grades
 * that need attention rather than over every funded job — a number that includes healthy escrow is
 * a number nobody can act on.
 */
export function gradeEscrowSweep(
  jobs: readonly EscrowJobView[],
  now: number,
  thresholds: EscrowThresholds = DEFAULT_ESCROW_THRESHOLDS
): EscrowSweepReport {
  const alerts: EscrowAlert[] = [];
  let ok = 0;
  let aging = 0;
  let stuck = 0;
  let stalledRefund = 0;
  let unreadable = 0;
  let atRiskUgx = 0;

  for (const job of jobs) {
    const alert = gradeEscrowJob(job, now, thresholds);
    switch (alert.grade) {
      case "OK":
        ok++;
        break;
      case "AGING":
        aging++;
        atRiskUgx += alert.amountUgx ?? 0;
        alerts.push(alert);
        break;
      case "STUCK":
        stuck++;
        atRiskUgx += alert.amountUgx ?? 0;
        alerts.push(alert);
        break;
      case "STALLED_REFUND":
        stalledRefund++;
        atRiskUgx += alert.amountUgx ?? 0;
        alerts.push(alert);
        break;
      case "UNREADABLE":
        unreadable++;
        alerts.push(alert);
        break;
    }
  }

  // Critical first, then oldest, so a truncated notification list keeps the page-worthy ones.
  alerts.sort((a, b) => {
    const rank = (g: EscrowGrade) => (g === "STALLED_REFUND" ? 0 : g === "STUCK" ? 1 : g === "AGING" ? 2 : 3);
    if (rank(a.grade) !== rank(b.grade)) return rank(a.grade) - rank(b.grade);
    return (b.ageHours ?? 0) - (a.ageHours ?? 0);
  });

  return {
    now,
    checked: jobs.length,
    ok,
    aging,
    stuck,
    stalledRefund,
    unreadable,
    atRiskUgx,
    alerts,
  };
}

/** One line for the log, in the same shape as `reportLine` in `reconciliation.ts`. */
export function escrowSweepLine(report: EscrowSweepReport): string {
  return (
    `escrow sweep: checked=${report.checked} ok=${report.ok} aging=${report.aging} ` +
    `stuck=${report.stuck} stalledRefund=${report.stalledRefund} ` +
    `unreadable=${report.unreadable} atRiskUgx=${report.atRiskUgx}`
  );
}
