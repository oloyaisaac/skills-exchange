/**
 * Immutable job history (T9/§13 of the master audit).
 *
 * The job document holds ONE status. Every transition overwrites it, and `syncJobToFirestore` uses
 * `set()` with a full mapping, so the previous value is not merely unread -- it is gone. The
 * consequences are concrete rather than theoretical:
 *
 *   - A dispute asks "did the worker arrive before the resident cancelled?" Nobody can answer. The
 *     document says CANCELLED and says nothing about what came before it.
 *   - A reliability score counts cancellations, but a job that was posted, quoted, accepted, cancelled
 *     and reposted looks identical to one cancelled on the spot.
 *   - An audit of "who changed this and when" cannot exist, because each write destroys its own
 *     evidence.
 *
 * So history is APPEND-ONLY and lives beside the job rather than inside it:
 * `jobs/{jobId}/history/{entryId}`. A subcollection, because it grows without bound and the job
 * document is read on every screen -- putting an unbounded array in it would make every job read more
 * expensive over time, which is the failure mode that gets a feature removed.
 *
 * ## Why this is a pure core
 *
 * The decision "is this a transition worth recording, and what exactly should the entry say" is the part
 * with judgement in it. Keeping it here makes it testable without an emulator, and keeps the trigger a
 * thin writer. The trigger CANNOT be the authority on whether a transition was legal -- by the time it
 * runs, the write has happened. Enforcement belongs at the write path; this records what occurred.
 */

/** The 13-state system, in both spellings, because both reach the job document (REM-109). */
export const KNOWN_JOB_STATUSES: readonly string[] = [
  // Firestore vocabulary, written by JobStatusVocabulary.firestoreValue
  "DRAFT",
  "REQUESTED",
  "QUOTED",
  "ACCEPTED_FUNDED",
  "IN_PROGRESS",
  "COMPLETED",
  "RELEASED",
  "CANCELLED",
  "EXPIRED",
  // Local vocabulary, which older rows and some server writes still carry
  "POSTED",
  "QUOTING",
  "WORKER_SELECTED",
  "ACCEPTED",
  "WORK_COMPLETED",
  "PAYMENT_RELEASED",
  "CANCELED",
];

/** Statuses after which no further transition is expected. Recorded so a reopen is visible as one. */
export const TERMINAL_STATUSES: readonly string[] = [
  "RELEASED",
  "PAYMENT_RELEASED",
  "CANCELLED",
  "CANCELED",
  "EXPIRED",
];

export interface JobSnapshot {
  status?: unknown;
  escrowStatus?: unknown;
  assignedProviderUid?: unknown;
  assignedProviderId?: unknown;
  /** The fields whose change is meaningful enough to record even when status does not move. */
  grandTotal?: unknown;
  finalInvoiceTotal?: unknown;
  scheduledDate?: unknown;
  scheduledTime?: unknown;
}

export interface HistoryEntry {
  /** Sequence number, so entries can be ordered without trusting clock skew between writers. */
  seq: number;
  fromStatus: string;
  toStatus: string;
  /** Which other fields moved in the same write. Never the values: those live in the audit trail. */
  changedFields: string[];
  /** Epoch millis from the trigger's own clock, not the client's. */
  at: number;
  /** The uid that caused the write, when it can be attributed. Empty when it cannot. */
  actorUid: string;
  /** A stable id derived from the transition, so a retried trigger does not double-append. */
  idempotencyKey: string;
  /** What kind of event this was, so a UI can group it without re-deriving from two statuses. */
  kind: "STATUS_CHANGE" | "ESCROW_CHANGE" | "ASSIGNMENT" | "AMOUNT_CHANGE" | "SCHEDULE_CHANGE";
}

/** Fields we diff, and the label an entry gives the change. */
const WATCHED_FIELDS: ReadonlyArray<{ key: keyof JobSnapshot; kind: HistoryEntry["kind"] }> = [
  { key: "escrowStatus", kind: "ESCROW_CHANGE" },
  { key: "assignedProviderUid", kind: "ASSIGNMENT" },
  { key: "assignedProviderId", kind: "ASSIGNMENT" },
  { key: "grandTotal", kind: "AMOUNT_CHANGE" },
  { key: "finalInvoiceTotal", kind: "AMOUNT_CHANGE" },
  { key: "scheduledDate", kind: "SCHEDULE_CHANGE" },
  { key: "scheduledTime", kind: "SCHEDULE_CHANGE" },
];

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : value === null || value === undefined ? "" : String(value);
}

function asNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** Which of the watched fields differ between two snapshots. */
export function changedFields(before: JobSnapshot | undefined, after: JobSnapshot): string[] {
  if (!before) return [];
  return WATCHED_FIELDS.filter(({ key }) => asString(before[key]) !== asString(after[key])).map(
    ({ key }) => String(key)
  );
}

/**
 * Build the history entry for one write, or `null` when nothing worth recording changed.
 *
 * Returning `null` matters: `syncJobToFirestore` writes the whole document on every client-side edit,
 * including edits that change only a description or a photo URL. Appending an entry for each would make
 * the history unreadable and the collection expensive, which is how audit trails get switched off.
 */
export function buildHistoryEntry(
  before: JobSnapshot | undefined,
  after: JobSnapshot,
  at: number,
  actorUid: string,
  seq: number
): HistoryEntry | null {
  const fromStatus = asString(before?.status).toUpperCase();
  const toStatus = asString(after.status).toUpperCase();
  const changed = changedFields(before, after);
  const statusMoved = fromStatus !== toStatus;

  if (!statusMoved && changed.length === 0) return null;

  // A create is a transition from nothing. Recorded with an empty fromStatus rather than skipped, so the
  // first entry in every history is the job being created -- otherwise a history of a long job starts
  // mid-sentence.
  const kind: HistoryEntry["kind"] = statusMoved
    ? "STATUS_CHANGE"
    : WATCHED_FIELDS.find(({ key }) => changed.includes(String(key)))!.kind;

  // Deterministic, so a trigger retry (which Firestore guarantees is at-least-once) cannot append the
  // same transition twice. Includes the sequence so two genuine A->B->A cycles stay distinct.
  const idempotencyKey = `${fromStatus || "NONE"}>${toStatus || "NONE"}:${seq}`;

  return {
    seq,
    fromStatus: fromStatus || "",
    toStatus: toStatus || "",
    changedFields: changed,
    at: asNumber(at),
    actorUid,
    idempotencyKey,
    kind,
  };
}

/**
 * Validate a status against the vocabulary, so a typo is visible in the history rather than silent.
 *
 * Not a transition check: legality is enforced at the write path, and a trigger that refused would
 * reject a write that has already succeeded. This only answers "is this a status we recognise".
 */
export function isKnownStatus(status: unknown): boolean {
  return KNOWN_JOB_STATUSES.includes(asString(status).toUpperCase());
}

/**
 * A human-readable line for one entry. Used by the job timeline and by a support agent reading a
 * dispute, which is the audience that made this feature necessary.
 */
export function describeEntry(entry: HistoryEntry): string {
  const from = entry.fromStatus || "created";
  const to = entry.toStatus || from;
  switch (entry.kind) {
    case "STATUS_CHANGE":
      return `${from} to ${to}`;
    case "ESCROW_CHANGE":
      return `escrow changed (${entry.changedFields.join(", ")})`;
    case "ASSIGNMENT":
      return "worker assignment changed";
    case "AMOUNT_CHANGE":
      return "amount changed";
    case "SCHEDULE_CHANGE":
      return "schedule changed";
    default:
      return "job updated";
  }
}

/**
 * Order entries for display, repairing a sequence that a retry or an out-of-order trigger produced.
 *
 * Sorted by seq first and `at` second: `at` alone is not trustworthy, because two writers' clocks differ
 * and the Firestore emulator's clock is the host's. A timeline that renders out of order reads as a job
 * that went backwards.
 */
export function orderHistory(entries: HistoryEntry[]): HistoryEntry[] {
  return [...entries].sort((a, b) => (a.seq !== b.seq ? a.seq - b.seq : a.at - b.at));
}

/** The time a job spent between two statuses, in whole minutes. Zero rather than NaN when unknown. */
export function minutesBetween(entries: HistoryEntry[], fromStatus: string, toStatus: string): number {
  const ordered = orderHistory(entries);
  const start = ordered.find((entry) => entry.toStatus === fromStatus);
  const end = ordered.find((entry) => entry.toStatus === toStatus && (!start || entry.seq > start.seq));
  if (!start || !end) return 0;
  return Math.max(0, Math.round((end.at - start.at) / 60_000));
}
