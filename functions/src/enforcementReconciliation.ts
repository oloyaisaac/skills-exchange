// SAFETY-003 / INT-013: bounded reconciliation for the server-owned enforcement projection.
//
// This module intentionally is NOT a callable or a trigger. The only executable wrapper is the local
// emulator-only script in scripts/reconcile_enforcement_states.mjs. It repairs a projection from
// enforcement_records; audit/dispute fields are queried only as bounded markers that can refuse an
// ambiguous projection, never as policy or synthesized enforcement history.
//
// Concurrency contract: every live writer that creates or changes enforcement_records also changes the
// per-user enforcement state and enforcement_fences document in the same Firestore transaction. The
// initializer changes the state document, and account deactivation writers change the fence. Reconcile
// reads both versions before scanning history, checks them again in its commit transaction, and checks
// the user/provider versions that can carry legacy hold markers. A changed snapshot causes a full rescan;
// no stale plan can replace a concurrent decision. A malformed or policy-ambiguous account is reported,
// not guessed into an unrestricted state.

import { firestore } from "firebase-admin";
import {
  buildEnforcementState,
  enforcementStateDocumentPath,
  isWellFormedEnforcementState,
  RESTRICTABLE_CAPABILITIES,
  type EnforcementRecord,
  type EnforcementState,
} from "./enforcement";

type Firestore = FirebaseFirestore.Firestore;
type DocumentSnapshot = FirebaseFirestore.DocumentSnapshot;
type Transaction = FirebaseFirestore.Transaction;
type TimestampLike = { toMillis(): number; isEqual?(other: unknown): boolean };

type Outcome =
  | "WOULD_CREATE"
  | "WOULD_REBUILD"
  | "CREATED"
  | "REBUILT"
  | "UNCHANGED"
  | "NEEDS_REVIEW"
  | "ACCOUNT_MISSING";

export interface EnforcementReconciliationItem {
  uid: string;
  outcome: Outcome | "FAILED";
  /** Exact count unless historyCountCapped is true, in which case this is at least the reported value. */
  historyCount: number;
  historyCountCapped: boolean;
  attempts: number;
  reason?: string;
  decisionRequired?: string;
}

export interface EnforcementReconciliationReport {
  dryRun: boolean;
  scanned: number;
  pageSize: number;
  historyPageSize: number;
  afterUid: string | null;
  nextAfterUid: string | null;
  hasMore: boolean;
  retryRequired: boolean;
  items: EnforcementReconciliationItem[];
  counts: {
    wouldCreate: number;
    wouldRebuild: number;
    created: number;
    rebuilt: number;
    unchanged: number;
    needsReview: number;
    accountMissing: number;
    failed: number;
  };
}

export interface EnforcementReconciliationOptions {
  /** Safe default: inspect and report without writing. */
  dryRun?: boolean;
  /** Stable UID/document-ID cursor from the previous page. */
  afterUid?: string | null;
  /** Maximum users scanned in one invocation. */
  pageSize?: number;
  /** Maximum history/audit rows read per Firestore query. */
  historyPageSize?: number;
  /** Whole-user retries after transient failures or a changed concurrency fence. */
  maxRetries?: number;
  /** Base retry delay. Tests pass zero; the local tool uses the bounded default. */
  retryDelayMs?: number;
}

interface Inspection {
  uid: string;
  user: DocumentSnapshot;
  provider: DocumentSnapshot;
  state: DocumentSnapshot;
  fence: DocumentSnapshot;
  deletionLock: DocumentSnapshot;
  records: EnforcementRecord[];
  historyTruncated: boolean;
  auditHistoryTruncated: boolean;
  disputeHistoryTruncated: boolean;
  legacySuspensionAudit: boolean;
  legacyDisputeSuspension: boolean;
}

interface BoundedQueryRows {
  docs: FirebaseFirestore.QueryDocumentSnapshot[];
  truncated: boolean;
}

interface Plan {
  inspection: Inspection;
  desired: EnforcementState;
  change: "CREATE" | "REBUILD" | "NONE";
}

class ReconciliationConflict extends Error {
  readonly code = "reconciliation-conflict";
  constructor() {
    super("A user, provider, restriction projection, or enforcement fence changed during reconciliation.");
  }
}

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 100;
const DEFAULT_HISTORY_PAGE_SIZE = 100;
const MAX_HISTORY_PAGE_SIZE = 200;
// Do not let a single unusually large account or audit trail turn a bounded page invocation into an
// unbounded memory read. The query reads at most cap + 1 rows to distinguish complete history from a
// truncated scan; capped users are reported for review and never written.
const MAX_SOURCE_ROWS_PER_UID = 1_000;
const DEFAULT_RETRIES = 3;
const MAX_RETRIES = 5;
const DEFAULT_RETRY_DELAY_MS = 100;

const LEGACY_HOLD_FIELDS = ["suspended", "isSuspended", "isRestricted"] as const;

function requireBoundedInteger(value: number | undefined, fallback: number, max: number, label: string): number {
  const resolved = value ?? fallback;
  if (!Number.isSafeInteger(resolved) || resolved < 1 || resolved > max) {
    throw new Error(`${label} must be an integer between 1 and ${max}.`);
  }
  return resolved;
}

function requireCursor(value: string | null | undefined): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.includes("/") || value.trim() !== value) {
    throw new Error("afterUid must be a trimmed Firestore document ID without a slash.");
  }
  return value;
}

function hasNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function timestampMillis(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (value !== null && typeof value === "object" && typeof (value as TimestampLike).toMillis === "function") {
    try {
      const millis = (value as TimestampLike).toMillis();
      return typeof millis === "number" && Number.isFinite(millis) ? millis : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function sameVersion(left: unknown, right: unknown): boolean {
  if (left === undefined || left === null || right === undefined || right === null) {
    return (left === undefined || left === null) && (right === undefined || right === null);
  }
  const a = left as TimestampLike;
  if (typeof a.isEqual === "function") {
    try {
      return a.isEqual(right);
    } catch {
      return false;
    }
  }
  const leftMillis = timestampMillis(left);
  const rightMillis = timestampMillis(right);
  return leftMillis !== undefined && rightMillis !== undefined && leftMillis === rightMillis;
}

function normalizedProjection(state: unknown, uid: string): string | null {
  if (!isWellFormedEnforcementState(state, uid)) return null;
  const row = state as EnforcementState;
  const restrictionUntil: Record<string, number> = {};
  for (const capability of Object.keys(row.restrictionUntil).sort()) {
    const expiry = timestampMillis(row.restrictionUntil[capability as keyof typeof row.restrictionUntil]);
    if (expiry === undefined) return null;
    restrictionUntil[capability] = expiry;
  }
  return JSON.stringify({
    schemaVersion: row.schemaVersion,
    targetUid: row.targetUid,
    permanentCapabilities: [...row.permanentCapabilities].sort(),
    restrictionUntil,
  });
}

function projectionAtLeastAsRestrictive(next: EnforcementState, current: EnforcementState): boolean {
  const nextPermanent = new Set(next.permanentCapabilities);
  const currentPermanent = new Set(current.permanentCapabilities);
  for (const capability of RESTRICTABLE_CAPABILITIES) {
    if (currentPermanent.has(capability)) {
      if (!nextPermanent.has(capability)) return false;
      continue;
    }
    const currentExpiry = timestampMillis(current.restrictionUntil[capability]);
    if (currentExpiry === undefined) continue;
    if (nextPermanent.has(capability)) continue;
    const nextExpiry = timestampMillis(next.restrictionUntil[capability]);
    if (nextExpiry === undefined || nextExpiry < currentExpiry) return false;
  }
  return true;
}

function correlatedSafetyIncidentRecord(
  records: readonly EnforcementRecord[],
  uid: string,
  incidentId: unknown,
): EnforcementRecord | undefined {
  if (!hasNonEmptyString(incidentId) || incidentId.trim() !== incidentId || incidentId.includes("/")) {
    return undefined;
  }
  return records.find((record) => {
    const sourceIncidentId = (record as EnforcementRecord & { sourceIncidentId?: unknown }).sourceIncidentId;
    // `reportIncident` is the only writer that uses WORKER_SUSPEND for a canonical incident decision.
    // Require the complete persisted link, not a matching prose string or audit action alone.
    return sourceIncidentId === incidentId &&
      record.enforcementRef === `SAFETY-${incidentId}` &&
      record.targetUid === uid &&
      record.action === "SUSPENSION" &&
      record.actorUid === "system:safety-intake" &&
      record.evidenceRef === incidentId;
  });
}

function legacyMarkerReason(
  uid: string,
  user: Record<string, unknown>,
  provider: Record<string, unknown>,
  records: readonly EnforcementRecord[],
  legacySuspensionAudit: boolean,
  legacyDisputeSuspension: boolean,
): { reason: string; decisionRequired: string } | null {
  const markedOrMalformed = LEGACY_HOLD_FIELDS.some((field) =>
    [user[field], provider[field]].some((value) => value === true || (value !== undefined && typeof value !== "boolean"))
  );
  if (markedOrMalformed) {
    return {
      reason: "legacy_suspension_flag_without_canonical_semantics",
      decisionRequired: "Define whether legacy suspended/isSuspended/isRestricted flags become canonical enforcement records, including capabilities, duration, appeal route, and reactivation authority; repair non-boolean flag values rather than coercing them.",
    };
  }
  if (provider.isActivated !== undefined && typeof provider.isActivated !== "boolean") {
    return {
      reason: "malformed_legacy_provider_activation_state",
      decisionRequired: "Review the provider's non-boolean isActivated value and determine whether it represents an unapproved account or a legacy deactivation before rebuilding access state.",
    };
  }
  const incidentMarkerPresent = provider.suspendedByIncident !== undefined && provider.suspendedByIncident !== null;
  const incidentRecord = correlatedSafetyIncidentRecord(records, uid, provider.suspendedByIncident);
  // A canonical incident projection is safe to rebuild only when the provider's incident marker links to
  // the exact retained decision, not when a payload-provided UID happens to match it.
  if (incidentMarkerPresent && !incidentRecord) {
    return {
      reason: "legacy_incident_deactivation_marker",
      decisionRequired: "Reconcile the linked incident and determine its current appeal/expiry/reactivation state before changing the canonical projection.",
    };
  }
  if (provider.suspendedAt !== undefined && provider.suspendedAt !== null) {
    const suspendedAt = timestampMillis(provider.suspendedAt);
    if (!incidentRecord || suspendedAt === undefined || suspendedAt !== incidentRecord.issuedAt) {
      return {
        reason: "legacy_provider_suspension_timestamp",
        decisionRequired: "Identify the authoritative decision and its appeal/expiry/reactivation terms; do not infer a new expiry from this timestamp.",
      };
    }
  }
  if (legacyDisputeSuspension) {
    return {
      reason: "legacy_worker_suspension_dispute_without_canonical_mapping",
      decisionRequired: "Review the historical WORKER_SUSPENDED dispute decision and any appeal/provider transition; approve whether and how it maps to canonical enforcement action, capabilities, duration, appeal route, and reactivation authority. Do not infer current restrictions from the dispute label alone.",
    };
  }
  if (legacySuspensionAudit) {
    return {
      reason: "legacy_worker_suspension_audit_without_canonical_mapping",
      decisionRequired: "Review the unlinked WORKER_SUSPEND audit. If it represents an ordinary admin/dispute suspension, approve an explicit canonical action, capabilities, duration, appeal route, and reactivation authority; if it was incident-generated, verify or restore its canonical source record. Do not map the audit label itself into current restrictions.",
    };
  }
  // `isActivated: false` is also a normal pre-activation state. It is not enough to distinguish an
  // unapproved worker from an older flag-only suspension unless retained canonical history contains a
  // decision that could explain removing accept_job (including one later overturned by appeal). A
  // WARNING or unrelated record is not evidence that the old deactivation was reviewed.
  const hasCanonicalAcceptJobDecision = records.some((record) => {
    const actionRemovesAcceptJob = record.action === "RESTRICTION" ||
      record.action === "SUSPENSION" || record.action === "TERMINATION";
    return actionRemovesAcceptJob &&
      (Array.isArray(record.revoked) && record.revoked.includes("accept_job") ||
        hasNonEmptyString(record.liftedByAppeal));
  });
  if (provider.isActivated === false && !hasCanonicalAcceptJobDecision) {
    return {
      reason: "legacy_provider_deactivation_semantics_unresolved",
      decisionRequired: "Determine whether this inactive provider is merely unapproved or was suspended, and define whether that decision belongs in canonical enforcement history.",
    };
  }
  return null;
}

function nextFenceRevision(snapshot: DocumentSnapshot): Record<string, unknown> {
  const prior = snapshot.get("revision");
  const revision = typeof prior === "number" && Number.isSafeInteger(prior) && prior >= 0 ? prior : 0;
  return {
    revision: revision < Number.MAX_SAFE_INTEGER ? revision + 1 : 1,
    updatedAt: firestore.FieldValue.serverTimestamp(),
  };
}

function stateForFirestore(state: EnforcementState): Record<string, unknown> {
  const restrictionUntil: Record<string, FirebaseFirestore.Timestamp> = {};
  for (const [capability, expiry] of Object.entries(state.restrictionUntil)) {
    const millis = timestampMillis(expiry);
    if (millis === undefined) throw new Error("The rebuilt enforcement projection contains an invalid expiry.");
    restrictionUntil[capability] = firestore.Timestamp.fromMillis(millis);
  }
  return { ...state, restrictionUntil };
}

function transientError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 4 || code === 8 || code === 10 || code === 14 ||
    code === "deadline-exceeded" || code === "resource-exhausted" ||
    code === "aborted" || code === "unavailable";
}

function errorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" || typeof code === "number" ? String(code) : "unknown";
}

async function pauseBeforeRetry(attempt: number, baseDelayMs: number): Promise<void> {
  if (baseDelayMs <= 0) return;
  const delay = Math.min(1_000, baseDelayMs * (2 ** Math.max(0, attempt - 1)));
  await new Promise((resolve) => setTimeout(resolve, delay));
}

async function readAllByTargetUid(db: Firestore, uid: string, pageSize: number): Promise<BoundedQueryRows> {
  return readAllByUidField(db, "enforcement_records", "targetUid", uid, pageSize, []);
}

async function readAllByUidField(
  db: Firestore,
  collectionName: "enforcement_records" | "admin_audit" | "disputes",
  fieldPath: string,
  uid: string,
  pageSize: number,
  selectedFields: readonly string[],
): Promise<BoundedQueryRows> {
  const docs: FirebaseFirestore.QueryDocumentSnapshot[] = [];
  let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
  for (;;) {
    let query: FirebaseFirestore.Query = db.collection(collectionName)
      .where(fieldPath, "==", uid)
      .orderBy(firestore.FieldPath.documentId());
    if (selectedFields.length > 0) query = query.select(...selectedFields);
    if (cursor) query = query.startAfter(cursor);
    const remaining = MAX_SOURCE_ROWS_PER_UID - docs.length;
    // The extra row detects overflow without loading the rest of a large history into memory.
    const queryLimit = Math.min(pageSize, remaining + 1);
    const page = await query.limit(queryLimit).get();
    const availableBeforeOverflow = Math.max(0, remaining);
    docs.push(...page.docs.slice(0, availableBeforeOverflow));
    if (page.size > availableBeforeOverflow) return { docs, truncated: true };
    if (page.size < queryLimit) return { docs, truncated: false };
    cursor = page.docs[page.docs.length - 1];
  }
}

const DISPUTE_ENFORCEMENT_FIELDS = [
  "resolutionType",
  "decisionRecord.resolutionType",
  "appeal.originalDecision.resolutionType",
] as const;

function isWorkerSuspendedResolution(value: unknown): boolean {
  return typeof value === "string" && value.trim().toUpperCase() === "WORKER_SUSPENDED";
}

interface LegacySuspensionSourceRows {
  targetAudits: BoundedQueryRows;
  nestedDisputeAudits: BoundedQueryRows;
  reportedDisputes: BoundedQueryRows;
  respondentDisputes: BoundedQueryRows;
}

async function readLegacySuspensionSourceRows(
  db: Firestore,
  uid: string,
  pageSize: number,
): Promise<LegacySuspensionSourceRows> {
  const [targetAudits, nestedDisputeAudits, reportedDisputes, respondentDisputes] = await Promise.all([
    readAllByUidField(db, "admin_audit", "targetUid", uid, pageSize, ["action", "after.suspendedByIncident"]),
    // The older resolveDispute writer keyed DISPUTE_RESOLVE by the reporter, not the suspended worker;
    // its only subject link was after.suspendedWorker. Select that marker and action, never audit prose.
    readAllByUidField(db, "admin_audit", "after.suspendedWorker", uid, pageSize, ["action", "after.suspendedWorker"]),
    // Earlier dispute rows use reportedUserId; additive newer rows may also expose respondentUid.
    // Select only decision-type markers, not narrative, evidence, appeal grounds, or party contact data.
    readAllByUidField(db, "disputes", "reportedUserId", uid, pageSize, DISPUTE_ENFORCEMENT_FIELDS),
    readAllByUidField(db, "disputes", "respondentUid", uid, pageSize, DISPUTE_ENFORCEMENT_FIELDS),
  ]);
  return { targetAudits, nestedDisputeAudits, reportedDisputes, respondentDisputes };
}

function inspectLegacySuspensionSources(
  rows: LegacySuspensionSourceRows,
  uid: string,
  records: readonly EnforcementRecord[],
): {
  auditHistoryTruncated: boolean;
  disputeHistoryTruncated: boolean;
  legacySuspensionAudit: boolean;
  legacyDisputeSuspension: boolean;
} {
  const { targetAudits, nestedDisputeAudits, reportedDisputes, respondentDisputes } = rows;
  const legacySuspensionAudit = targetAudits.docs.some((document) => {
    if (document.get("action") !== "WORKER_SUSPEND") return false;
    const incidentId = document.get("after.suspendedByIncident");
    return correlatedSafetyIncidentRecord(records, uid, incidentId) === undefined;
  });
  const legacyDisputeSuspensionAudit = nestedDisputeAudits.docs.some((document) =>
    document.get("action") === "DISPUTE_RESOLVE" && document.get("after.suspendedWorker") === uid
  );
  const disputeDocuments = [...reportedDisputes.docs, ...respondentDisputes.docs];
  const legacyDisputeSuspension = legacyDisputeSuspensionAudit || disputeDocuments.some((document) =>
    [
      document.get("resolutionType"),
      document.get("decisionRecord.resolutionType"),
      document.get("appeal.originalDecision.resolutionType"),
    ].some(isWorkerSuspendedResolution)
  );

  return {
    auditHistoryTruncated: targetAudits.truncated || nestedDisputeAudits.truncated,
    disputeHistoryTruncated: reportedDisputes.truncated || respondentDisputes.truncated,
    legacySuspensionAudit,
    legacyDisputeSuspension,
  };
}

async function requireLegacySourcesUnchangedInTransaction(
  transaction: Transaction,
  db: Firestore,
  uid: string,
  records: readonly EnforcementRecord[],
): Promise<void> {
  const queryLimit = MAX_SOURCE_ROWS_PER_UID + 1;
  const [targetAudits, nestedDisputeAudits, reportedDisputes, respondentDisputes] = await Promise.all([
    transaction.get(db.collection("admin_audit")
      .where("targetUid", "==", uid)
      .orderBy(firestore.FieldPath.documentId())
      .select("action", "after.suspendedByIncident")
      .limit(queryLimit)),
    transaction.get(db.collection("admin_audit")
      .where("after.suspendedWorker", "==", uid)
      .orderBy(firestore.FieldPath.documentId())
      .select("action", "after.suspendedWorker")
      .limit(queryLimit)),
    transaction.get(db.collection("disputes")
      .where("reportedUserId", "==", uid)
      .orderBy(firestore.FieldPath.documentId())
      .select(...DISPUTE_ENFORCEMENT_FIELDS)
      .limit(queryLimit)),
    transaction.get(db.collection("disputes")
      .where("respondentUid", "==", uid)
      .orderBy(firestore.FieldPath.documentId())
      .select(...DISPUTE_ENFORCEMENT_FIELDS)
      .limit(queryLimit)),
  ]);
  const boundedRows = (snapshot: FirebaseFirestore.QuerySnapshot): BoundedQueryRows => ({
    docs: snapshot.docs.slice(0, MAX_SOURCE_ROWS_PER_UID),
    truncated: snapshot.size > MAX_SOURCE_ROWS_PER_UID,
  });
  const sourceMarkers = inspectLegacySuspensionSources({
    targetAudits: boundedRows(targetAudits),
    nestedDisputeAudits: boundedRows(nestedDisputeAudits),
    reportedDisputes: boundedRows(reportedDisputes),
    respondentDisputes: boundedRows(respondentDisputes),
  }, uid, records);
  if (sourceMarkers.auditHistoryTruncated || sourceMarkers.disputeHistoryTruncated ||
      sourceMarkers.legacySuspensionAudit || sourceMarkers.legacyDisputeSuspension) {
    // A legacy dispute writer updates the dispute before its provider/fence write, and audits are
    // appended separately. Re-read bounded marker-only queries in the commit transaction so a marker
    // created after inspection cannot race an empty projection into place. The caller rescans the UID;
    // a newly visible marker becomes NEEDS_REVIEW, and an overflow becomes the normal cap refusal.
    throw new ReconciliationConflict();
  }
}

async function inspectUser(db: Firestore, uid: string, historyPageSize: number): Promise<Inspection | null> {
  const userRef = db.collection("users").doc(uid);
  const providerRef = db.collection("providers").doc(uid);
  const stateRef = db.doc(enforcementStateDocumentPath(uid));
  const fenceRef = db.collection("enforcement_fences").doc(uid);
  const deletionLockRef = db.collection("account_deletion_locks").doc(uid);

  const [user, provider, state, fence, deletionLock, historyRows, legacySuspensionRows] = await Promise.all([
    userRef.get(),
    providerRef.get(),
    stateRef.get(),
    fenceRef.get(),
    deletionLockRef.get(),
    readAllByTargetUid(db, uid, historyPageSize),
    readLegacySuspensionSourceRows(db, uid, historyPageSize),
  ]);
  // The original page snapshot is only an enumeration cursor. A live edit after that query does not
  // make an existing account disappear: use this fresh snapshot as the read version, then verify it
  // again in the commit transaction. A genuine deletion is the only missing-account outcome.
  if (!user.exists) return null;

  const records = historyRows.docs.map((document) => ({
    ...(document.data() ?? {}),
    enforcementRef: document.id,
  } as EnforcementRecord));
  const legacySuspensionSources = inspectLegacySuspensionSources(legacySuspensionRows, uid, records);
  return {
    uid,
    user,
    provider,
    state,
    fence,
    deletionLock,
    records,
    historyTruncated: historyRows.truncated,
    ...legacySuspensionSources,
  };
}

function planForInspection(inspection: Inspection):
  | { kind: "PLAN"; plan: Plan }
  | { kind: "NOOP"; outcome: Outcome; reason?: string; decisionRequired?: string } {
  if (inspection.deletionLock.exists) {
    return { kind: "NOOP", outcome: "NEEDS_REVIEW", reason: "account_deletion_lock_present" };
  }
  if (inspection.historyTruncated) {
    return {
      kind: "NOOP",
      outcome: "NEEDS_REVIEW",
      reason: "enforcement_history_exceeds_reconciliation_cap",
      decisionRequired: `Review the complete authorized enforcement history outside this bounded tool; it reads at most ${MAX_SOURCE_ROWS_PER_UID} records plus one overflow sentinel and will not project partial history.`,
    };
  }
  if (inspection.auditHistoryTruncated) {
    return {
      kind: "NOOP",
      outcome: "NEEDS_REVIEW",
      reason: "admin_audit_history_exceeds_reconciliation_cap",
      decisionRequired: `Review the complete authorized audit history outside this bounded tool; each indexed marker query reads at most ${MAX_SOURCE_ROWS_PER_UID} rows plus one overflow sentinel and will not infer that no legacy suspension exists.`,
    };
  }
  if (inspection.disputeHistoryTruncated) {
    return {
      kind: "NOOP",
      outcome: "NEEDS_REVIEW",
      reason: "dispute_history_exceeds_reconciliation_cap",
      decisionRequired: `Review the complete authorized dispute history outside this bounded tool; each party-UID query reads at most ${MAX_SOURCE_ROWS_PER_UID} rows plus one overflow sentinel and will not project partial decision history.`,
    };
  }
  const user = inspection.user.data() ?? {};
  const provider = inspection.provider.data() ?? {};
  const legacy = legacyMarkerReason(
    inspection.uid,
    user,
    provider,
    inspection.records,
    inspection.legacySuspensionAudit,
    inspection.legacyDisputeSuspension,
  );
  if (legacy) {
    return { kind: "NOOP", outcome: "NEEDS_REVIEW", ...legacy };
  }

  let rebuilt: EnforcementState;
  try {
    // Revision is chosen below after validating the current projection. The pure builder does not depend
    // on time; expired records stay represented as expired deadlines, so replaying a dry run is stable.
    rebuilt = buildEnforcementState(inspection.records, inspection.uid, 1);
  } catch {
    return {
      kind: "NOOP",
      outcome: "NEEDS_REVIEW",
      reason: "malformed_or_inconsistent_authoritative_history",
      decisionRequired: "Review and repair the source enforcement records with an authorized audit trail; do not create a projection from partial or malformed history.",
    };
  }

  if (!inspection.state.exists) {
    return {
      kind: "PLAN",
      plan: { inspection, desired: { ...rebuilt, revision: 1 }, change: "CREATE" },
    };
  }

  const current = inspection.state.data();
  if (!isWellFormedEnforcementState(current, inspection.uid)) {
    return {
      kind: "NOOP",
      outcome: "NEEDS_REVIEW",
      reason: "malformed_canonical_projection",
      decisionRequired: "Validate the stored projection revision and fields against the full authoritative history before replacing the malformed state.",
    };
  }
  const currentState = current as EnforcementState;
  const desiredProjection = normalizedProjection(rebuilt, inspection.uid);
  const currentProjection = normalizedProjection(currentState, inspection.uid);
  if (desiredProjection === currentProjection) {
    return { kind: "NOOP", outcome: "UNCHANGED" };
  }
  if (!projectionAtLeastAsRestrictive(rebuilt, currentState)) {
    return {
      kind: "NOOP",
      outcome: "NEEDS_REVIEW",
      reason: "rebuild_would_remove_or_shorten_an_existing_restriction",
      decisionRequired: "Determine why canonical state is more restrictive than retained history; restore missing history or obtain an explicitly authorized lift before changing access.",
    };
  }
  if (currentState.revision >= Number.MAX_SAFE_INTEGER) {
    return {
      kind: "NOOP",
      outcome: "NEEDS_REVIEW",
      reason: "canonical_projection_revision_exhausted",
      decisionRequired: "Reconcile the projection revision without resetting its concurrency history.",
    };
  }
  return {
    kind: "PLAN",
    plan: {
      inspection,
      desired: { ...rebuilt, revision: currentState.revision + 1 },
      change: "REBUILD",
    },
  };
}

async function commitPlan(db: Firestore, plan: Plan): Promise<Outcome> {
  const { inspection, desired, change } = plan;
  const userRef = db.collection("users").doc(inspection.uid);
  const providerRef = db.collection("providers").doc(inspection.uid);
  const stateRef = db.doc(enforcementStateDocumentPath(inspection.uid));
  const fenceRef = db.collection("enforcement_fences").doc(inspection.uid);
  const deletionLockRef = db.collection("account_deletion_locks").doc(inspection.uid);

  return db.runTransaction(async (transaction: Transaction) => {
    const [user, provider, state, fence, deletionLock] = await Promise.all([
      transaction.get(userRef),
      transaction.get(providerRef),
      transaction.get(stateRef),
      transaction.get(fenceRef),
      transaction.get(deletionLockRef),
    ]);
    if (!user.exists) return "ACCOUNT_MISSING";
    if (deletionLock.exists) throw new ReconciliationConflict();
    if (!sameVersion(user.updateTime, inspection.user.updateTime) ||
        !sameVersion(provider.updateTime, inspection.provider.updateTime) ||
        !sameVersion(state.updateTime, inspection.state.updateTime) ||
        !sameVersion(fence.updateTime, inspection.fence.updateTime)) {
      throw new ReconciliationConflict();
    }
    await requireLegacySourcesUnchangedInTransaction(transaction, db, inspection.uid, inspection.records);
    const legacy = legacyMarkerReason(
      inspection.uid,
      user.data() ?? {},
      provider.data() ?? {},
      inspection.records,
      inspection.legacySuspensionAudit,
      inspection.legacyDisputeSuspension,
    );
    if (legacy) throw new ReconciliationConflict();

    const nextState = { ...stateForFirestore(desired) };
    const createdAt = state.get("createdAt");
    if (state.exists && createdAt !== undefined) nextState.createdAt = createdAt;
    else if (!state.exists) nextState.createdAt = firestore.FieldValue.serverTimestamp();
    nextState.updatedAt = firestore.FieldValue.serverTimestamp();

    transaction.set(stateRef, nextState);
    transaction.set(fenceRef, nextFenceRevision(fence));
    return change === "CREATE" ? "CREATED" : "REBUILT";
  });
}

async function reconcileOne(
  db: Firestore,
  uid: string,
  options: Required<Pick<EnforcementReconciliationOptions, "dryRun" | "historyPageSize" | "maxRetries" | "retryDelayMs">>,
): Promise<EnforcementReconciliationItem> {
  let lastErrorCode = "unknown";
  let lastHistoryCount = 0;
  let historyCountCapped = false;
  for (let attempt = 1; attempt <= options.maxRetries; attempt += 1) {
    try {
      const inspection = await inspectUser(db, uid, options.historyPageSize);
      if (!inspection) {
        return { uid, outcome: "ACCOUNT_MISSING", historyCount: 0, historyCountCapped: false, attempts: attempt };
      }
      lastHistoryCount = inspection.records.length + (inspection.historyTruncated ? 1 : 0);
      historyCountCapped = inspection.historyTruncated;
      const planned = planForInspection(inspection);
      if (planned.kind === "NOOP") {
        return {
          uid,
          outcome: planned.outcome,
          historyCount: lastHistoryCount,
          historyCountCapped,
          attempts: attempt,
          ...(planned.reason ? { reason: planned.reason } : {}),
          ...(planned.decisionRequired ? { decisionRequired: planned.decisionRequired } : {}),
        };
      }
      if (options.dryRun) {
        return {
          uid,
          outcome: planned.plan.change === "CREATE" ? "WOULD_CREATE" : "WOULD_REBUILD",
          historyCount: lastHistoryCount,
          historyCountCapped,
          attempts: attempt,
        };
      }
      const committed = await commitPlan(db, planned.plan);
      return {
        uid,
        outcome: committed,
        historyCount: lastHistoryCount,
        historyCountCapped,
        attempts: attempt,
      };
    } catch (error) {
      lastErrorCode = errorCode(error);
      const conflict = error instanceof ReconciliationConflict || lastErrorCode === "10" ||
        (error as { code?: unknown } | null)?.code === "reconciliation-conflict";
      if ((!conflict && !transientError(error)) || attempt === options.maxRetries) {
        return {
          uid,
          outcome: "FAILED",
          historyCount: lastHistoryCount,
          historyCountCapped,
          attempts: attempt,
          reason: conflict ? "concurrent_state_changed_retry_limit" : `firestore_operation_failed_${lastErrorCode}`,
          decisionRequired: conflict
            ? "Retry this UID from a fresh page; do not apply a stale plan. If contention persists, pause and review concurrent enforcement writers."
            : "Resolve the reported Firestore/query failure and rerun from the last contiguous cursor; no policy decision was inferred.",
        };
      }
      await pauseBeforeRetry(attempt, options.retryDelayMs);
    }
  }
  return {
    uid,
    outcome: "FAILED",
    historyCount: lastHistoryCount,
    historyCountCapped,
    attempts: options.maxRetries,
    reason: `firestore_operation_failed_${lastErrorCode}`,
  };
}

/**
 * Reconcile one stable users/{uid} page. It is dry-run by default, skips ambiguous/malformed cases, and
 * returns a contiguous resume cursor: if any UID fails, the cursor stops immediately before the first
 * failure so a retry cannot skip it. Successful later rows may be seen again; the operation is
 * idempotent and reports unchanged rows rather than incrementing their revisions.
 */
export async function reconcileEnforcementPage(
  db: Firestore,
  input: EnforcementReconciliationOptions = {},
): Promise<EnforcementReconciliationReport> {
  const dryRun = input.dryRun !== false;
  const afterUid = requireCursor(input.afterUid);
  const pageSize = requireBoundedInteger(input.pageSize, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, "pageSize");
  const historyPageSize = requireBoundedInteger(
    input.historyPageSize,
    DEFAULT_HISTORY_PAGE_SIZE,
    MAX_HISTORY_PAGE_SIZE,
    "historyPageSize",
  );
  const maxRetries = requireBoundedInteger(input.maxRetries, DEFAULT_RETRIES, MAX_RETRIES, "maxRetries");
  const retryDelayMs = input.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  if (!Number.isSafeInteger(retryDelayMs) || retryDelayMs < 0 || retryDelayMs > 10_000) {
    throw new Error("retryDelayMs must be an integer from 0 to 10000.");
  }

  let usersQuery: FirebaseFirestore.Query = db.collection("users")
    .orderBy(firestore.FieldPath.documentId());
  if (afterUid !== null) usersQuery = usersQuery.startAfter(afterUid);
  const users = await usersQuery.limit(pageSize).get();
  const items: EnforcementReconciliationItem[] = [];
  let contiguousCursor = afterUid;
  let firstFailureSeen = false;

  for (const pageUser of users.docs) {
    const uid = pageUser.id;
    const item = await reconcileOne(db, uid, { dryRun, historyPageSize, maxRetries, retryDelayMs });
    items.push(item);
    if (item.outcome === "FAILED") {
      if (!firstFailureSeen) firstFailureSeen = true;
    } else if (!firstFailureSeen) {
      contiguousCursor = uid;
    }
  }

  const retryRequired = items.some((item) => item.outcome === "FAILED");
  const hasMore = users.size === pageSize;
  const nextAfterUid = retryRequired
    ? contiguousCursor
    : hasMore
      ? (users.docs[users.docs.length - 1]?.id ?? afterUid)
      : null;
  const counts: EnforcementReconciliationReport["counts"] = {
    wouldCreate: 0,
    wouldRebuild: 0,
    created: 0,
    rebuilt: 0,
    unchanged: 0,
    needsReview: 0,
    accountMissing: 0,
    failed: 0,
  };
  for (const item of items) {
    if (item.outcome === "WOULD_CREATE") counts.wouldCreate += 1;
    else if (item.outcome === "WOULD_REBUILD") counts.wouldRebuild += 1;
    else if (item.outcome === "CREATED") counts.created += 1;
    else if (item.outcome === "REBUILT") counts.rebuilt += 1;
    else if (item.outcome === "UNCHANGED") counts.unchanged += 1;
    else if (item.outcome === "NEEDS_REVIEW") counts.needsReview += 1;
    else if (item.outcome === "ACCOUNT_MISSING") counts.accountMissing += 1;
    else counts.failed += 1;
  }
  return {
    dryRun,
    scanned: users.size,
    pageSize,
    historyPageSize,
    afterUid,
    nextAfterUid,
    hasMore: retryRequired || hasMore,
    retryRequired,
    items,
    counts,
  };
}
