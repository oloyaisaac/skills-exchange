/**
 * Persistence for dispatch attempts (MATCH-007). Pure: document-in, document-out, no Firestore client.
 *
 * The state machine in `dispatch.ts` works in epoch milliseconds. Firestore does not hand them back
 * that way: a `Timestamp` written by the Admin SDK reads back as a `Timestamp` *object*, while the
 * same field written as a number reads back as a number. A comparison like
 *
 *     now < attempt.deadline
 *
 * silently evaluates to `false` against an object, which means **no attempt ever expires** and the
 * dispatcher stops after the first group forever. That failure is invisible in a unit test of the
 * state machine and invisible in review, so it is handled once, here, and tested directly.
 *
 * Two other rules this module exists to enforce:
 *
 *   - **Deterministic ids.** `dispatch_{jobId}_{attemptNumber}` means a retried write updates the
 *     same document instead of creating a second attempt, which would be a second group contacted
 *     for one attempt number.
 *   - **Order comes from `attemptNumber`, never from document order.** Firestore does not promise
 *     insertion order, and the sequential invariant depends on "the last attempt" being the real
 *     last attempt.
 */

import type { AttemptRecord, AttemptStatus, DispatchState } from "./dispatch.js";

/** Firestore `Timestamp`-shaped value, as it reads back. Structural, so no SDK import. */
interface TimestampLike {
  toMillis(): number;
}

function isTimestampLike(value: unknown): value is TimestampLike {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { toMillis?: unknown }).toMillis === "function"
  );
}

/**
 * Normalise any timestamp a document may hold into epoch milliseconds, or null when it holds nothing
 * usable.
 *
 * Deliberately accepts several shapes because several legitimately occur: a `Timestamp` from the
 * Admin SDK, a number from a test fixture or an older write, a `Date`, and `{ seconds }` from a
 * serialised export. A string is rejected rather than parsed: `Date.parse` accepts a great deal that
 * is not a timestamp, and guessing here would make a corrupt row look like a fresh one.
 */
export function toEpochMs(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (isTimestampLike(value)) {
    try {
      const ms = value.toMillis();
      return Number.isFinite(ms) ? ms : null;
    } catch {
      return null;
    }
  }
  if (typeof value === "object" && "seconds" in (value as Record<string, unknown>)) {
    const seconds = (value as { seconds?: unknown }).seconds;
    if (typeof seconds === "number" && Number.isFinite(seconds)) {
      const nanos = (value as { nanoseconds?: unknown }).nanoseconds;
      const fractional = typeof nanos === "number" && Number.isFinite(nanos) ? nanos / 1_000_000 : 0;
      return seconds * 1000 + fractional;
    }
  }
  return null;
}

/** One row in the state machine, plus the bookkeeping the database needs. */
export interface AttemptDocument {
  jobId: string;
  attemptNumber: number;
  radiusKm: number;
  status: AttemptStatus;
  candidateUids: string[];
  /** MATCH-011: who said no. Optional so documents written before the decline path still parse. */
  declinedUids?: string[];
  contactedUids: string[];
  deadline: number;
  createdAt: number;
  winnerUid: string | null;
  failureReason: string | null;
}

/**
 * The document id for an attempt.
 *
 * Deterministic on purpose. A retried trigger run recomputes the same id, so `set` overwrites rather
 * than appending a duplicate attempt — which would contact the same workers twice under two attempt
 * numbers and break the "already contacted" guarantee from the outside.
 */
export function attemptDocumentId(jobId: string, attemptNumber: number): string {
  if (!jobId) throw new Error("dispatch persistence: jobId is required");
  if (!Number.isInteger(attemptNumber) || attemptNumber < 1) {
    throw new Error(`dispatch persistence: attemptNumber must be a positive integer, got ${attemptNumber}`);
  }
  return `dispatch_${jobId}_${attemptNumber}`;
}

/**
 * Serialise the newest attempt for writing.
 *
 * `state.contactedUids` is cumulative, so the document carries the whole ledger forward as the design
 * requires: "already contacted for this job" then costs one array read rather than a subcollection
 * query per candidate.
 */
export function serializeAttempt(
  state: DispatchState,
  attempt: AttemptRecord,
  extras: { createdAt: number; failureReason?: string | null; winnerUid?: string | null }
): AttemptDocument {
  return {
    jobId: state.jobId,
    attemptNumber: attempt.attemptNumber,
    radiusKm: attempt.radiusKm,
    status: attempt.status,
    candidateUids: [...attempt.candidateUids],
    declinedUids: [...(attempt.declinedUids ?? [])],
    contactedUids: [...new Set([...state.contactedUids, ...attempt.candidateUids])],
    deadline: attempt.deadline,
    createdAt: extras.createdAt,
    winnerUid: extras.winnerUid ?? null,
    // An attempt closed by every candidate declining carries that reason from the record; the extra
    // is only used to override it at close time, so a decline is not mislabelled as a timeout.
    failureReason: extras.failureReason ?? attempt.failureReason ?? null,
  };
}

const STATUSES: readonly AttemptStatus[] = ["ACTIVE", "EXPIRED", "FILLED", "CANCELLED"];

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string" && entry.length > 0);
}

/**
 * Rebuild the state machine's view of a job from its attempt documents.
 *
 * Unknown statuses are treated as `EXPIRED` rather than skipped: a row that cannot be understood must
 * not be able to hold the job's dispatch open, and dropping it entirely would let attempt numbering
 * restart at 1 and re-contact workers who are in that unreadable row's candidate list.
 */
export function deserializeDispatchState(
  jobId: string,
  documents: readonly Record<string, unknown>[],
  options: { fallbackStartedAt?: number } = {}
): DispatchState {
  const attempts: AttemptRecord[] = [];
  let contacted = new Set<string>();
  let startedAt: number | null = null;

  const parsed = documents
    .filter((document) => document != null && typeof document === "object")
    .map((document) => {
      const attemptNumber = Number(document.attemptNumber);
      const radiusKm = Number(document.radiusKm);
      const deadline = toEpochMs(document.deadline);
      const createdAt = toEpochMs(document.createdAt);
      const status = document.status as AttemptStatus;
      return { document, attemptNumber, radiusKm, deadline, createdAt, status };
    })
    // A row without a usable number, radius or deadline cannot be reasoned about.
    .filter(
      (row) =>
        Number.isInteger(row.attemptNumber) &&
        row.attemptNumber >= 1 &&
        Number.isFinite(row.radiusKm) &&
        row.deadline != null
    )
    // Order from the attempt number, not from the order Firestore returned.
    .sort((a, b) => a.attemptNumber - b.attemptNumber);

  for (const row of parsed) {
    const candidateUids = readStringArray(row.document.candidateUids);
    const declinedUids = readStringArray(row.document.declinedUids);
    const ledger = readStringArray(row.document.contactedUids);
    // The ledger and the candidate list are both sources of "already contacted"; union them so a
    // hand-repaired document that lost one cannot cause a re-contact.
    for (const uid of [...ledger, ...candidateUids]) contacted.add(uid);

    attempts.push({
      attemptNumber: row.attemptNumber,
      radiusKm: row.radiusKm,
      status: STATUSES.includes(row.status) ? row.status : "EXPIRED",
      candidateUids,
      deadline: row.deadline as number,
      declinedUids,
    });

    if (row.createdAt != null) {
      startedAt = startedAt == null ? row.createdAt : Math.min(startedAt, row.createdAt);
    }
  }

  contacted = new Set(contacted);

  // `?? 0` was the defect: a state with no usable timestamp started the dispatch epoch, so
  // `now - state.startedAt` was ~56 years, every `maxTotalDurationMs` comparison was immediately
  // true, and the dispatcher could never start another attempt. It failed CLOSED, which is why it
  // never paged anyone -- but it also meant a job whose timestamps were missing or misnamed could
  // never be dispatched again at all, silently and forever.
  //
  // Only reached when neither an attempt nor the caller supplied a timestamp. Nobody can reason
  // about how long a dispatch has been running if nothing recorded when it started, so the honest
  // answer is not a number: `null` makes the caller's duration check behave as "no deadline known"
  // rather than "deadline long past".
  return {
    jobId,
    startedAt: startedAt ?? options.fallbackStartedAt ?? null,
    attempts,
    contactedUids: [...contacted],
  };
}

/**
 * The attempt that is currently ACTIVE, or undefined.
 *
 * More than one ACTIVE document is a corrupt state, not a choice: it is exactly the overlap the
 * sequential invariant forbids. It is reported rather than resolved silently, because resolving it
 * would mean picking a winner by document order — the thing this module refuses to do.
 */
export function activeAttemptDocuments(
  documents: readonly Record<string, unknown>[]
): Record<string, unknown>[] {
  return documents.filter(
    (document) =>
      document != null &&
      typeof document === "object" &&
      (document as Record<string, unknown>).status === "ACTIVE"
  );
}

/** True when more than one attempt claims to be active. */
export function hasOverlappingAttempts(documents: readonly Record<string, unknown>[]): boolean {
  return activeAttemptDocuments(documents).length > 1;
}
