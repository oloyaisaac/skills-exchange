/**
 * Declining an opportunity. Pure: no Firestore, no clock, no I/O.
 *
 * Until this existed `classifyAttemptEnd` had a branch for `ALL_DECLINED` that nothing could ever
 * reach: no attempt record carried a decline, and no callable recorded one. A worker who did not want
 * a job could therefore only wait out the 25-second window, and the customer was told
 * `ALL_TIMED_OUT` -- "nobody answered" -- when in fact everybody had said no. Those are different
 * facts to the customer, and the brief is explicit that collapsing them is wrong.
 *
 * The decision here mirrors `decideAcceptance` deliberately, including its check order, so that
 * "why was I refused" has one answer per situation whichever button was pressed.
 */

import { CLOSED_STATUSES, OPEN_TO_WORKERS } from "./jobStatusVocabulary.js";

import type { AttemptRecord, DispatchState } from "./dispatch.js";

/** Why a decline was refused. */
export type DeclineRefusal =
  | "JOB_NOT_FOUND"
  | "JOB_CANCELLED"
  | "JOB_ALREADY_ASSIGNED"
  | "JOB_NOT_DISPATCHABLE"
  | "NO_ACTIVE_ATTEMPT"
  | "WORKER_NOT_CONTACTED"
  | "WINDOW_EXPIRED"
  | "ATTEMPT_CLOSED"
  | "ALREADY_DECLINED"
  | "UNKNOWN";

export interface DeclineJob {
  status: string;
  assignedProviderId?: string | null;
  assignedProviderUid?: string | null;
}

export interface DeclineInput {
  job: DeclineJob | null;
  state: DispatchState;
  /** The worker declining. Comes from the auth context, never from the payload. */
  workerUid: string;
  /** The attempt the client believes it is declining. Checked, not trusted. */
  attemptNumber: number;
  now: number;
}

/**
 * What to write when a decline is accepted.
 *
 * `closesAttempt` is the interesting field. When every candidate has answered, the attempt is closed
 * immediately rather than sitting until its deadline: the customer waits 25 s for nothing otherwise,
 * on a ladder whose whole point is to try the next radius quickly. The sweep would otherwise treat a
 * fully-answered group as still open and burn the rest of the window.
 */
export type DeclineDecision =
  | {
      kind: "DECLINE";
      attempt: AttemptRecord;
      declinedUids: string[];
      /** True when this decline was the last outstanding answer for the group. */
      closesAttempt: boolean;
      /** The reason recorded on the attempt if it closes, distinguishing it from a timeout. */
      failureReason: "ALL_DECLINED" | null;
    }
  | {
      /**
       * The caller already declined this attempt. Not an error: a retried tap must converge, and a
       * double tap on a slow phone is the normal case, not the exception.
       */
      kind: "ALREADY_DECLINED";
      workerUid: string;
      attemptNumber: number;
    }
  | { kind: "REFUSED"; reason: DeclineRefusal; detail: string };

// REM-109: imported, not repeated. A worker declining a real dispatch was refused for the same reason
// an acceptance was -- the set named the local spelling and the app writes the Firestore one.
const DECLINABLE_STATUSES = OPEN_TO_WORKERS;
const CANCELLED_STATUSES = CLOSED_STATUSES;

/** Attempts that can still take a decline: an expired group is "gone", not "declinable". */
function activeAttemptOf(state: DispatchState): AttemptRecord | undefined {
  return state.attempts.find((attempt) => attempt.status === "ACTIVE");
}

export function decideDecline(input: DeclineInput): DeclineDecision {
  const { job, state, workerUid, attemptNumber, now } = input;

  if (!job) return { kind: "REFUSED", reason: "JOB_NOT_FOUND", detail: "this job no longer exists" };

  const status = String(job.status || "").toUpperCase();
  if (CANCELLED_STATUSES.has(status)) {
    return { kind: "REFUSED", reason: "JOB_CANCELLED", detail: "the customer cancelled this job" };
  }

  // Somebody won while this worker was deciding. Declining then is harmless but must not reopen or
  // rewrite a filled attempt, so it is refused with the same answer an accept would get.
  if (job.assignedProviderUid || job.assignedProviderId) {
    return {
      kind: "REFUSED",
      reason: "JOB_ALREADY_ASSIGNED",
      detail: "another worker was already assigned this job",
    };
  }

  if (!DECLINABLE_STATUSES.has(status)) {
    return {
      kind: "REFUSED",
      reason: "JOB_NOT_DISPATCHABLE",
      detail: `a job in status ${job.status || "(none)"} cannot be declined`,
    };
  }

  const active = activeAttemptOf(state);
  if (!active) {
    const requested = state.attempts.find((attempt) => attempt.attemptNumber === attemptNumber);
    if (requested && requested.status !== "ACTIVE") {
      return { kind: "REFUSED", reason: "ATTEMPT_CLOSED", detail: "this opportunity has already closed" };
    }
    return {
      kind: "REFUSED",
      reason: "NO_ACTIVE_ATTEMPT",
      detail: "there is no open opportunity for this job",
    };
  }

  // A client may be holding an opportunity from an earlier group. Declining attempt 1 while attempt 2
  // is live must not touch attempt 2.
  if (active.attemptNumber !== attemptNumber) {
    return {
      kind: "REFUSED",
      reason: "ATTEMPT_CLOSED",
      detail: `opportunity ${attemptNumber} is not the one that is open`,
    };
  }

  if (!active.candidateUids.includes(workerUid)) {
    return {
      kind: "REFUSED",
      reason: "WORKER_NOT_CONTACTED",
      detail: "you were not contacted for this opportunity",
    };
  }

  // The window is authoritative on the server. At the deadline the group is closed, not extended,
  // because extending it would let a late tap beat a worker who answered in time.
  if (now >= active.deadline) {
    return { kind: "REFUSED", reason: "WINDOW_EXPIRED", detail: "this opportunity has expired" };
  }

  const alreadyDeclined = (active.declinedUids ?? []).includes(workerUid);
  if (alreadyDeclined) {
    return { kind: "ALREADY_DECLINED", workerUid, attemptNumber };
  }

  const declinedUids = [...(active.declinedUids ?? []), workerUid];
  const outstanding = active.candidateUids.filter((uid) => !declinedUids.includes(uid));
  const closesAttempt = outstanding.length === 0;

  return {
    kind: "DECLINE",
    attempt: active,
    declinedUids,
    closesAttempt,
    failureReason: closesAttempt ? "ALL_DECLINED" : null,
  };
}
