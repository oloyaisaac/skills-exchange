/**
 * Atomic job acceptance for MATCH-008. Pure: no Firestore, no clock, no I/O.
 *
 * The story is about a race, so the code is organised around the one decision that must be made
 * exactly once per job: **who won**. Four properties, each enforceable here rather than hoped for:
 *
 *   1. **Exactly one winner.** The decision reads the job, the attempt and the acceptance record
 *      from inside one transaction and writes them together. This module decides; the caller
 *      transacts.
 *
 *   2. **Idempotent.** A retried acceptance from the winner is not an error and does not re-assign.
 *      It returns the same winner. A retried acceptance from a *loser* is refused with the same
 *      answer it would have got the first time, so a client cannot retry its way into winning.
 *
 *   3. **Every precondition re-validated here.** Expired window, cancelled job, already-assigned
 *      job, worker not in the group. The client's view is never an input to the decision: it can be
 *      stale, and it is the side of the race we do not trust.
 *
 *   4. **The same fields the owner-hire path writes.** `assignedProviderId`,
 *      `assignedProviderUid`, `assignedProviderName`, `status`, `escrowStatus` — verified against
 *      `Daos.assignProvider` and `hireProviderForJob`, so every screen that reads a job sees an
 *      assignment it already understands. A second assignment mechanism is the thing the brief
 *      forbids most explicitly.
 */

import { CLOSED_STATUSES, OPEN_TO_WORKERS } from "./jobStatusVocabulary.js";

import type { AttemptRecord, DispatchState } from "./dispatch.js";

/** Why an acceptance was refused. Distinct values, because the client shows different words. */
export type AcceptanceRefusal =
  | "JOB_NOT_FOUND"
  | "JOB_CANCELLED"
  | "JOB_ALREADY_ASSIGNED"
  | "JOB_NOT_DISPATCHABLE"
  | "JOB_PAUSED"
  | "NO_ACTIVE_ATTEMPT"
  | "WORKER_NOT_CONTACTED"
  | "WINDOW_EXPIRED"
  | "ATTEMPT_CLOSED"
  | "UNKNOWN";

export interface AcceptanceJob {
  status: string;
  moneyMovementFrozen?: boolean;
  timersSuspended?: boolean;
  assignedProviderId?: string | null;
  assignedProviderUid?: string | null;
}

export interface AcceptanceInput {
  job: AcceptanceJob | null;
  /** The attempts for this job, in any order; only the active one matters. */
  state: DispatchState;
  /** The worker asking to accept. Comes from the auth context, never from the payload. */
  workerUid: string;
  /** The attempt the client believes it is accepting. Checked, not trusted. */
  attemptNumber: number;
  now: number;
}

export type AcceptanceDecision =
  | {
      kind: "ACCEPT";
      attempt: AttemptRecord;
      /** The exact field set to write. Mirrors `Daos.assignProvider`. */
      assignment: {
        assignedProviderId: string;
        assignedProviderUid: string;
        status: string;
        escrowStatus: string;
      };
    }
  | {
      /** The caller already won. Not an error: a retry must converge on the same answer. */
      kind: "ALREADY_WON";
      workerUid: string;
      attemptNumber: number;
    }
  | { kind: "REFUSED"; reason: AcceptanceRefusal; detail: string };

/**
 * The status values written on acceptance.
 *
 * `ACCEPTED_FUNDED` is the canonical Firestore value the rules and the client's state machine
 * expect (`JobStatusVocabulary.firestoreValue`), and `DEPOSIT_PROMPTED` is what
 * `hireProviderForJob` writes alongside it. Both are constants rather than literals so the two paths
 * cannot drift apart silently -- which is exactly how the original `'Accepted'` display-label bug
 * happened.
 */
export const ACCEPTANCE_ASSIGNMENT_STATUS = "ACCEPTED_FUNDED";
export const ACCEPTANCE_ESCROW_STATUS = "DEPOSIT_PROMPTED";

/** Statuses from which an acceptance may still proceed. */
// REM-109: imported, not repeated. This set held only the LOCAL spelling while the app writes
// REQUESTED/QUOTED, so a worker tapping "accept" on a real dispatch was refused JOB_NOT_DISPATCHABLE.
const ACCEPTABLE_STATUSES = OPEN_TO_WORKERS;

const CANCELLED_STATUSES = CLOSED_STATUSES;

/**
 * Decide the outcome of an acceptance request.
 *
 * Order matters and is deliberate: the checks that describe *the job's* state come before the ones
 * that describe *this worker's* position in it, because "the job is gone" is a more useful answer
 * than "you were too slow" when both are true.
 */
export function decideAcceptance(input: AcceptanceInput): AcceptanceDecision {
  const { job, state, workerUid, attemptNumber, now } = input;

  if (!job) return { kind: "REFUSED", reason: "JOB_NOT_FOUND", detail: "this job no longer exists" };

  const status = String(job.status || "").toUpperCase();
  if (CANCELLED_STATUSES.has(status)) {
    return { kind: "REFUSED", reason: "JOB_CANCELLED", detail: "the customer cancelled this job" };
  }

  // The winner is decided by comparing against the job document INSIDE the transaction. A retry
  // from the worker who already won converges; anybody else is told it is gone.
  if (job.assignedProviderUid || job.assignedProviderId) {
    const winnerUid = job.assignedProviderUid ?? null;
    if (winnerUid && winnerUid === workerUid) {
      return { kind: "ALREADY_WON", workerUid, attemptNumber };
    }
    // A catalogue row may be assigned with no uid behind it (`assignProvider` allows a null uid for
    // seed data). In that case nobody can claim it by uid, so it is simply not available.
    return {
      kind: "REFUSED",
      reason: "JOB_ALREADY_ASSIGNED",
      detail: "another worker was already assigned this job",
    };
  }

  // Preserve idempotent winner retries above, but never create an assignment during a pause.
  if (job.moneyMovementFrozen === true || job.timersSuspended === true) {
    return { kind: "REFUSED", reason: "JOB_PAUSED", detail: "this job is paused for review" };
  }

  if (!ACCEPTABLE_STATUSES.has(status)) {
    return {
      kind: "REFUSED",
      reason: "JOB_NOT_DISPATCHABLE",
      detail: `a job in status ${job.status || "(none)"} cannot be accepted`,
    };
  }

  const active = state.attempts.find((attempt) => attempt.status === "ACTIVE");
  if (!active) {
    // Distinguish "the group closed before you answered" from "you were never in a group": the
    // first is a race the worker can lose fairly, the second means the client is confused.
    const requested = state.attempts.find((attempt) => attempt.attemptNumber === attemptNumber);
    if (requested && requested.status !== "ACTIVE") {
      return {
        kind: "REFUSED",
        reason: "ATTEMPT_CLOSED",
        detail: "this opportunity closed before the acceptance arrived",
      };
    }
    return { kind: "REFUSED", reason: "NO_ACTIVE_ATTEMPT", detail: "there is no open opportunity" };
  }

  if (active.attemptNumber !== attemptNumber) {
    // The client accepted a stale group. Refusing is the safe answer: accepting would assign a job
    // on the strength of a window that may already have closed.
    return {
      kind: "REFUSED",
      reason: "ATTEMPT_CLOSED",
      detail: `attempt ${attemptNumber} is not the open one (${active.attemptNumber})`,
    };
  }

  if (!active.candidateUids.includes(workerUid)) {
    return {
      kind: "REFUSED",
      reason: "WORKER_NOT_CONTACTED",
      detail: "you were not contacted about this job",
    };
  }

  // The deadline is compared against SERVER time. A device clock is never an input here, which is
  // why `now` arrives as a parameter rather than being read from anything the caller supplied.
  if (now >= active.deadline) {
    return { kind: "REFUSED", reason: "WINDOW_EXPIRED", detail: "the acceptance window has closed" };
  }

  return {
    kind: "ACCEPT",
    attempt: active,
    assignment: {
      // `assignedProviderId` and `assignedProviderUid` are both written because different screens
      // read different ones: `getJobsVisibleTo` keys "my assigned work" on the uid, while the
      // catalogue join reads the id. Writing one and not the other is the exact defect that made a
      // hired job invisible to its worker (see Daos.assignProvider).
      assignedProviderId: workerUid,
      assignedProviderUid: workerUid,
      status: ACCEPTANCE_ASSIGNMENT_STATUS,
      escrowStatus: ACCEPTANCE_ESCROW_STATUS,
    },
  };
}

/**
 * The attempt as it must be written when the acceptance succeeds.
 *
 * Returns null when there is nothing to close, which the caller treats as idempotent success rather
 * than an error: the assignment already happened, and failing the whole acceptance because the
 * attempt was closed a millisecond earlier would report a lost race that was actually won.
 */
export function filledAttempt(
  state: DispatchState,
  winnerUid: string
): { attempt: AttemptRecord; winnerUid: string } | null {
  const active = state.attempts.find((attempt) => attempt.status === "ACTIVE");
  if (!active) return null;
  if (!active.candidateUids.includes(winnerUid)) {
    throw new Error(`acceptance: ${winnerUid} was not a candidate in attempt ${active.attemptNumber}`);
  }
  return { attempt: { ...active, status: "FILLED" }, winnerUid };
}

/**
 * How many losers must be told the opportunity closed.
 *
 * Every worker contacted in the winning attempt except the winner: MATCH-009 delivers it. Returned
 * here rather than computed there so the list is derived from the same attempt that was closed, not
 * from a re-read that could disagree.
 */
export function losersToNotify(attempt: AttemptRecord, winnerUid: string): string[] {
  return attempt.candidateUids.filter((uid) => uid !== winnerUid);
}
