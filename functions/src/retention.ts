// R09-P2-04: retention, defined per category and enforced by a sweep.
//
// The review found no retention job, no TTL policy and no purge function anywhere in `functions/src`:
// KYC documents, chats, SOS incidents, notifications and consent records were kept for ever because
// nobody had decided how long they were needed. "We keep everything" is not a neutral default under
// the DPPA — it is a failure of storage limitation.
//
// The scheduled sweep reads `RETENTION_POLICY` for expiry. INT-011: live-dispute holds derived by
// `heldDocumentPaths` ARE consulted by the planner (`planRetentionSweep` checks the hold before the
// clock), so an open dispute blocks expiry for its job's records. `LEGAL_HOLDS` remains a declarative
// catalog of statutory floors: it is not applied as an expiry extension, and the known
// `reconciliation_reports` conflict (400-day sweep row vs 2,555-day declared hold) is still open for
// a legal decision rather than silently resolved here. Tests can detect collection-name overlaps
// between the two catalogs, but that check neither changes the sweep nor implements a held lifecycle.

export type RetentionAction = "PURGE" | "ANONYMISE";

export interface RetentionCategory {
  id: string;
  /** Firestore collection name. */
  collection: string;
  /** True for a `collectionGroup` sweep (e.g. chat messages under every job). */
  collectionGroup?: boolean;
  /** Timestamp field the cutoff is applied to (a number of epoch millis or a Timestamp). */
  timestampField: string;
  retentionDays: number;
  action: RetentionAction;
  /** Fields blanked when `action` is ANONYMISE. */
  blankFields?: string[];
  /** Why this window — the honest reason, not a legal slogan. */
  basis: string;
}

export interface LegalHold {
  id: string;
  /** Firestore collection or collection-group names covered by this declared hold. */
  collections: string[];
  /** Known name-level overlaps with RETENTION_POLICY; this metadata does not prevent the sweep. */
  sweepConflicts?: string[];
  retentionDays: number;
  /** Declared retention intent; this field does not implement expiry or pseudonymisation. */
  reason: string;
}

/** How long each sweeper category is kept, and what happens when the window closes. */
export const RETENTION_POLICY: readonly RetentionCategory[] = [
  {
    id: "notifications",
    collection: "notifications",
    timestampField: "createdAt",
    retentionDays: 90,
    action: "PURGE",
    basis: "Transactional notices are useful for a season, not for ever; the underlying job keeps the record.",
  },
  {
    // FULL-028: the durable push queue. A push no device accepted is retried for at most the
    // notification's own lifetime (60 minutes) and the 5 minute sweep deletes it then; this row is
    // the backstop for the case where that sweep is not running. It is a server-only collection and
    // it holds notification text, so it must not outlive the notification by more than a day.
    id: "push_outbox",
    collection: "push_outbox",
    timestampField: "createdAt",
    retentionDays: 1,
    action: "PURGE",
    basis: "A push that no device accepted has no value once its notification has expired.",
  },
  {
    id: "chat_messages",
    collection: "messages",
    collectionGroup: true,
    timestampField: "timestamp",
    retentionDays: 365,
    action: "ANONYMISE",
    blankFields: ["body", "text", "senderName", "attachmentUrl"],
    basis: "Chat is dispute evidence for a year; after that the thread is kept for context but the words are removed.",
  },
  {
    id: "sos_incidents",
    collection: "sosIncidents",
    // `raisedAt`, NOT `createdAt`. This read `createdAt` -- a field nothing in the product ever writes.
    // The client mirror writes `raisedAt` (`FirebaseService.syncSosIncidentToFirestore`) and the
    // `sosIncidents` create rule requires `raisedAt`; no server path adds `createdAt`. So the sweep's
    // query (`where(timestampField, "<", cutoff)`) matched NOTHING, forever, and every emergency kept
    // its precise latitude and longitude indefinitely while this table said "365 days".
    //
    // That is the worst kind of retention defect: silent, permanent, and in the opposite direction from
    // the usual one. It fails to minimise data the notice promises to minimise, and it fails at the one
    // category where the field is a person's location.
    timestampField: "raisedAt",
    retentionDays: 365,
    action: "ANONYMISE",
    blankFields: ["latitude", "longitude", "address", "landmark", "notes"],
    basis: "Safety incidents stay countable; precise location and free text are minimised once the year is out.",
  },
  {
    id: "rate_limits",
    // `otp_challenges`, not `otp_rate_limits`. The latter is a collection NOTHING in the product
    // writes -- it appears only in this policy row and in ROPA row 15, both of which described a
    // collection that does not exist. So the "2 days, then purged" promise in the privacy paperwork was
    // about nothing at all, while the collection that actually accumulates OTP state was swept by
    // nothing.
    //
    // What makes that more than untidy: `otp_challenges/{phone}` keys the document by the PHONE NUMBER
    // (`otpDocId` strips the `+`), and the body holds `requestId`, `attempts` and `sentAt` -- so an
    // unswept collection is an indefinite record of which numbers requested a verification code and
    // when. That is a processing record about people who may never have become users.
    collection: "otp_challenges",
    timestampField: "sentAt",
    retentionDays: 2,
    action: "PURGE",
    basis: "Abuse counters have no value after the window they protect.",
  },
  {
    // A separate collection from `otp_challenges`, and it was covered by NO row at all -- not even a
    // wrong one. `otp_ip_limits/{ipKey}` counts verification requests per network, keyed by IP, and is
    // the one store in the product that associates a network address with an authentication attempt.
    // It is written with `updatedAt` (index.ts, the `otp_ip_limits` transaction), so that is what ages
    // it out.
    id: "otp_ip_limits",
    collection: "otp_ip_limits",
    timestampField: "updatedAt",
    retentionDays: 2,
    action: "PURGE",
    basis: "An IP-level abuse counter outlives its purpose in days, not years -- and it is the only place a network address is tied to an authentication attempt.",
  },
  {
    id: "webhook_rate_limits",
    collection: "webhook_rate_limits",
    timestampField: "updatedAt",
    retentionDays: 2,
    action: "PURGE",
    basis: "Same as the OTP counters: the limit is per minute, the record is per day.",
  },
  {
    // This collection-wide target also reaches reports that account deletion classifies as financial.
    // The overlap with the seven-year payment catalog is exposed below; this row still executes and
    // `LEGAL_HOLDS` does not exempt any document from the 400-day purge.
    id: "reconciliation_reports",
    collection: "reconciliation_reports",
    timestampField: "generatedAt",
    retentionDays: 400,
    action: "PURGE",
    basis: "Operational reports have a 400-day age-out target, but this collection also contains financial reconciliation reports; resolve the catalog conflict before claiming seven-year retention.",
  },
  {
    id: "retention_reports",
    collection: "retention_reports",
    timestampField: "generatedAt",
    retentionDays: 400,
    action: "PURGE",
    basis: "Evidence of enforcement, kept a year and a month.",
  },
  {
    id: "account_deletions",
    collection: "account_deletions",
    timestampField: "at",
    retentionDays: 1095,
    action: "PURGE",
    basis: "Proof of erasure for three years, which is long enough to answer a regulator's question.",
  },
  {
    id: "account_deletion_locks",
    collection: "account_deletion_locks",
    timestampField: "completedAt",
    retentionDays: 1095,
    action: "PURGE",
    basis: "A UID-only anti-resurrection fence is kept for three years after successful erasure; incomplete-purge locks have no completion timestamp and remain until retry succeeds.",
  },
] as const;

/**
 * Declarative retention-intent catalog, separate from the scheduled sweep. The sweep executes only
 * `RETENTION_POLICY` and does not consult this list; `sweepConflicts` makes known name-level overlaps
 * explicit but does not prevent purges or implement post-window pseudonymisation/expiry.
 */
export const LEGAL_HOLDS: readonly LegalHold[] = [
  {
    id: "payments",
    collections: [
      "momo_transactions", "momo_transaction_reference_registry", "payouts", "momo_payouts", "refunds", "platform_fees",
      "reconciliation_reports", "wallet_entries", "wallets", "wallet_withdrawals",
    ],
    // Account-deletion source classifies this collection as financial, but the active 400-day sweep
    // above purges the collection without consulting this declaration.
    sweepConflicts: ["reconciliation_reports"],
    retentionDays: 2555,
    reason: "Seven-year financial retention is declared metadata only; financial pseudonymisation/expiry is not implemented, and reconciliation_reports conflicts with the 400-day sweep. The private collection-reference index follows the same hold intent.",
  },
  {
    id: "kyc",
    collections: ["worker_kyc", "guarantor_submissions", "guarantors", "verification"],
    retentionDays: 1825,
    reason: "Identity verification evidence is declared for five years after the relationship ends (AML), then review.",
  },
  {
    id: "consent_proof",
    collections: ["consents", "guarantor_consents"],
    retentionDays: 2190,
    reason: "Consent must be demonstrable for as long as processing relies on it.",
  },
] as const;

export function categoryById(id: string): RetentionCategory | undefined {
  return RETENTION_POLICY.find((category) => category.id === id);
}

const DAY_MS = 24 * 60 * 60 * 1000;

export interface RetentionDecision {
  categoryId: string;
  action: RetentionAction | "RETAIN";
  ageDays: number;
  /** Epoch millis at which the item becomes due, or null when the timestamp is unreadable. */
  dueAt: number | null;
}

/**
 * Decide one document's fate.
 *
 * An unreadable or missing timestamp is retained, never purged: a sweep must not delete something it
 * cannot date, and the fact that the item could not be dated is itself reportable.
 */
export function decideRetention(
  categoryId: string,
  timestampValue: unknown,
  now: number
): RetentionDecision {
  const category = categoryById(categoryId);
  const at = toMillis(timestampValue);
  if (!category) {
    return { categoryId, action: "RETAIN", ageDays: 0, dueAt: null };
  }
  if (at === null) {
    return { categoryId, action: "RETAIN", ageDays: 0, dueAt: null };
  }
  const ageMs = Math.max(0, now - at);
  const ageDays = Math.floor(ageMs / DAY_MS);
  const dueAt = at + category.retentionDays * DAY_MS;
  if (ageDays < category.retentionDays) {
    return { categoryId, action: "RETAIN", ageDays, dueAt };
  }
  return { categoryId, action: category.action, ageDays, dueAt };
}

/** Firestore Timestamps, epoch millis and ISO strings all arrive here; anything else is undated. */
export function toMillis(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  const candidate = value as { toMillis?: () => number; seconds?: number } | null;
  if (candidate && typeof candidate.toMillis === "function") {
    try {
      const millis = candidate.toMillis();
      return Number.isFinite(millis) && millis > 0 ? millis : null;
    } catch {
      return null;
    }
  }
  if (candidate && typeof candidate.seconds === "number") {
    const millis = candidate.seconds * 1000;
    return Number.isFinite(millis) && millis > 0 ? millis : null;
  }
  return null;
}

export interface SweepDoc {
  id: string;
  /** Full document path when the caller has it; needed to scope a hold to one document among
   *  same-id documents swept as a collection group (AUDIT-R28). */
  path?: string;
  data: Record<string, unknown>;
}

export interface SweepPlan {
  categoryId: string;
  action: RetentionAction;
  purgeIds: string[];
  anonymiseIds: string[];
  retained: number;
  undatedIds: string[];
}

/**
 * Plan one category's sweep over the documents that were read.
 *
 * `maxActions` bounds a single run so a backlog cannot turn into an unbounded write burst; whatever
 * is left over is planned again on the next run.
 *
 * INT-011: a document under a legal hold (`heldPaths`, from `heldDocumentPaths` over live disputes,
 * or `heldIds` for callers without paths) is RETAINED before the clock is consulted -- the same
 * ordering `dataRights.retentionDecision` states. The hold is checked per document PATH when paths
 * are supplied, because a bare id is not unique in a collection-group sweep: holding `jobs/a/.../m1`
 * must not retain `jobs/b/.../m1`, and vice versa. The execution loop in `index.ts` keeps its own
 * per-path check as defence in depth for exactly that shared-id case.
 */
export function planRetentionSweep(input: {
  categoryId: string;
  now: number;
  docs: SweepDoc[];
  maxActions?: number;
  heldPaths?: ReadonlySet<string>;
  heldIds?: ReadonlySet<string>;
}): SweepPlan {
  const category = categoryById(input.categoryId);
  if (!category) throw new Error(`unknown retention category '${input.categoryId}'`);
  const maxActions = Math.max(1, Math.floor(input.maxActions ?? 200));

  const plan: SweepPlan = {
    categoryId: category.id,
    action: category.action,
    purgeIds: [],
    anonymiseIds: [],
    retained: 0,
    undatedIds: [],
  };

  for (const doc of input.docs) {
    // Hold before clock (INT-011): an expired record under an active hold survives this sweep.
    const held = (doc.path !== undefined && input.heldPaths?.has(doc.path)) || input.heldIds?.has(doc.id);
    if (held) {
      plan.retained += 1;
      continue;
    }
    const decision = decideRetention(category.id, doc.data[category.timestampField], input.now);
    if (decision.dueAt === null) {
      plan.undatedIds.push(doc.id);
      continue;
    }
    if (decision.action === "RETAIN") {
      plan.retained += 1;
      continue;
    }
    if (plan.purgeIds.length + plan.anonymiseIds.length >= maxActions) {
      plan.retained += 1;
      continue;
    }
    if (decision.action === "PURGE") plan.purgeIds.push(doc.id);
    else plan.anonymiseIds.push(doc.id);
  }

  return plan;
}

/** The fields an anonymise step should blank, as a Firestore patch. */
export function anonymisePatch(categoryId: string): Record<string, unknown> {
  const category = categoryById(categoryId);
  if (!category || category.action !== "ANONYMISE") return {};
  const patch: Record<string, unknown> = { redactedBy: "retention_policy", redactedAt: Date.now() };
  for (const field of category.blankFields ?? []) patch[field] = "";
  return patch;
}

export interface RetentionReport {
  generatedAt: number;
  categories: Array<{
    id: string;
    action: RetentionAction;
    retentionDays: number;
    purged: number;
    anonymised: number;
    retained: number;
    undated: number;
    error?: string;
  }>;
  totalPurged: number;
  totalAnonymised: number;
}

export function summariseRetention(
  generatedAt: number,
  categories: RetentionReport["categories"]
): RetentionReport {
  return {
    generatedAt,
    categories,
    totalPurged: categories.reduce((total, entry) => total + entry.purged, 0),
    totalAnonymised: categories.reduce((total, entry) => total + entry.anonymised, 0),
  };
}

/**
 * Group candidates by their plan id, keeping EVERY document that shares one.
 *
 * A sweep plan carries bare Firestore document ids, which are unique only within a collection. The
 * `chat_messages` category is a collection-group sweep (`messages` under every job), where two jobs
 * can hold the same id. Resolving an id to a single ref there is a guess -- and the wrong guess
 * anonymises or purges a document the plan never selected. Grouping keeps every match, because each
 * one was individually decided as due.
 */
export function groupCandidatesById<T>(candidates: ReadonlyArray<{ id: string; ref: T }>): Map<string, T[]> {
  const byId = new Map<string, T[]>();
  for (const candidate of candidates) {
    const list = byId.get(candidate.id) ?? [];
    list.push(candidate.ref);
    byId.set(candidate.id, list);
  }
  return byId;
}

/** One line for the operator log: counts only, never a document id or a personal value. */
export function retentionReportLine(report: RetentionReport): string {
  return (
    `retention: purged=${report.totalPurged} anonymised=${report.totalAnonymised} ` +
    `categories=${report.categories.length}`
  );
}

/**
 * Which of a sweep's candidates a live dispute is relying on, by document path.
 *
 * The sweep used to decide by AGE ALONE. That is right for a notification and wrong for the chat
 * thread of a job whose dispute is open right now: `chat_messages` anonymises at 365 days, while
 * `dispute_evidence` is retained 1,095 days precisely because an investigation may still be running.
 * A job disputed on day 400 had its words removed on day 400-and-one, and the arbitrator inherited an
 * empty thread.
 *
 * `dataRights.retentionDecision` encoded the rule -- "a hold is checked before the clock, so a hold
 * created five minutes before a nightly job runs still prevents deletion" -- and nothing called it.
 * This is the piece of it the sweep needs, expressed over the documents it actually holds rather than
 * over a per-user model the sweep does not have.
 *
 * The `holdJobIds` set is supplied by the caller because finding it means a Firestore query, and this
 * function stays pure so the rule can be executed in a unit test instead of argued about.
 *
 * Deliberately NOT held: a candidate that names no job. Holding everything would make the sweep a
 * no-op and turn "we delete after a year" into a claim the code does not honour.
 */
export function heldDocumentPaths(
  candidates: readonly { id: string; path: string; data: Record<string, unknown> }[],
  holdJobIds: ReadonlySet<string>,
): Set<string> {
  const held = new Set<string>();
  if (holdJobIds.size === 0) return held;
  for (const candidate of candidates) {
    const jobId = jobIdOf(candidate);
    if (jobId && holdJobIds.has(jobId)) held.add(candidate.path);
  }
  return held;
}

/**
 * The job a swept document belongs to, or null.
 *
 * Two shapes exist: documents that carry `jobId` (`momo_transactions`, `disputes`), and documents
 * whose path says so (`jobs/{jobId}/messages/{id}`, swept as a collection group and carrying no
 * `jobId` field at all).
 */
export function jobIdOf(candidate: { id: string; path: string; data: Record<string, unknown> }): string | null {
  const explicit = candidate.data.jobId;
  if (typeof explicit === "string" && explicit.trim() !== "") return explicit.trim();
  // Path form: <collection>/<jobId>/<sub>/<id> -- one job segment above the swept document's parent.
  const segments = candidate.path.split("/");
  if (segments.length === 4 && segments[0] === "jobs") return segments[1];
  return null;
}
