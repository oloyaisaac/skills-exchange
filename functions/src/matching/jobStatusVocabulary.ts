// REM-109/110: the job-status vocabulary, in one place, for every server module that gates on it.
//
// ## The defect this module exists to end
//
// Two vocabularies reach `jobs/{id}.status`:
//
//   1. the LOCAL `JobStatus` enum (`app/.../db/Entities.kt`): DRAFT, POSTED, QUOTING, WORKER_SELECTED,
//      ACCEPTED, ... -- used by the state machine and the kanban;
//   2. the FIRESTORE vocabulary (`firestore.rules`: REQUESTED / QUOTED / ACCEPTED_FUNDED / ...), which
//      `JobStatusVocabulary.firestoreValue` translates to before `syncJobToFirestore` writes.
//
// The server modules that decide what may happen to a job were written against the LOCAL spelling:
// `dispatchRunner` dispatched `{"POSTED","QUOTING"}`, `acceptance` accepted them, `decline` allowed a
// decline of them. The app writes `REQUESTED` for a posted job and `QUOTED` while quotes arrive, so on
// real data:
//
//   - dispatch never selected a job, and reported an empty service area;
//   - a worker who tapped "accept" on a real dispatch was refused `JOB_NOT_DISPATCHABLE`;
//   - a worker who tapped "decline" was refused the same way.
//
// Every unit test passed, because every fixture was written in the local spelling. Three modules held
// three independent copies of the same two strings, which is why fixing one would have left the others.
//
// ## The rule for this module
//
// It names statuses in BOTH vocabularies, and it is the ONLY place that does. A module that gates on a
// job status imports from here rather than writing a set literal, and
// `scripts/check_job_status_vocabulary_agreement.mjs` reads the Kotlin translation table and fails the
// build if a pre-hire local status ever maps to a Firestore value this file does not accept.

/**
 * Statuses at which a job is still open to workers: awaiting quotes, or receiving them.
 *
 * `REQUESTED`/`QUOTED` are what the app writes. `POSTED`/`QUOTING` are the local spellings, still
 * present on rows written by server-side paths and by any client before the translation existed.
 */
export const OPEN_TO_WORKERS: ReadonlySet<string> = new Set([
  "REQUESTED",
  "QUOTED",
  "POSTED",
  "QUOTING",
]);

/** The same set as a list, for a Firestore `in` query that must derive its filter rather than repeat it. */
export const OPEN_TO_WORKERS_LIST: readonly string[] = [...OPEN_TO_WORKERS];

/**
 * Statuses meaning the job is finished and must never be acted on again.
 *
 * Both spellings of "cancelled", because a US-spelled row exists in older data, and `EXPIRED` as its
 * own terminal state -- REM-110 stopped the app collapsing an expiry into a cancellation, and this keeps
 * the server honest about the distinction.
 */
export const CLOSED_STATUSES: ReadonlySet<string> = new Set([
  "CANCELLED",
  "CANCELED",
  "EXPIRED",
]);

/**
 * The normalised form of a raw status, or "" for a missing one.
 *
 * Normalising means upper-casing and trimming only. It deliberately does NOT translate one vocabulary
 * into the other: a server module that needs to know which state a job is in asks `isOpenToWorkers`,
 * which accepts both. Translating would make the stored value depend on which module read it last.
 */
export function normaliseStatus(raw: unknown): string {
  return String(raw ?? "").trim().toUpperCase();
}

/** Whether workers may still be contacted about, accept, or decline this job. */
export function isOpenToWorkers(raw: unknown): boolean {
  return OPEN_TO_WORKERS.has(normaliseStatus(raw));
}

/** Whether the job is finished, whatever ended it. */
export function isClosed(raw: unknown): boolean {
  return CLOSED_STATUSES.has(normaliseStatus(raw));
}

/**
 * FULL-044: only these exact terminal spellings clear the JOB lifecycle deletion check. Unknown,
 * missing, display-only and future states require review instead of disappearing from an `in` query.
 * This does NOT clear any payment, refund, dispute or investigation obligation on a finished job.
 */
export const DELETION_TERMINAL_STATUSES: ReadonlySet<string> = new Set([
  ...CLOSED_STATUSES, "COMPLETED", "PAYMENT_RELEASED", "RELEASED",
]);

export function isTerminalForAccountDeletion(raw: unknown): boolean {
  return typeof raw === "string" && DELETION_TERMINAL_STATUSES.has(raw);
}
