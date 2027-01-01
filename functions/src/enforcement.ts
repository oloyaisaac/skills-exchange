// PHASE 7/8 / brief §18 (account suspension, termination and appeals) and §6 (versioned policies).
//
// Before this module the repository had *four* `ALREADY_*`/`SUSPENDED` strings and no enforcement
// workflow at all: `grep -ri appeal functions/src` returned nothing, and `SUSPENDED` existed only as
// a matching-exclusion reason with no way to produce it. So a worker could be described as suspended
// and nothing recorded who suspended them, why, for how long, or how they could answer it.
//
// Pure core: the caller supplies the act and the clock. Two properties matter more than any other, and
// both are easy to get wrong:
//
//   1. **Suspension may not destroy obligations.** §18 requires that suspension not erase transaction
//      history, outstanding payments, disputes or financial evidence. So enforcement is modelled as a
//      *capability restriction*, never as a data deletion, and there is no "delete user" action here.
//
//   2. **An expired suspension must actually expire.** A record with `expiresAt` in the past that still
//      restricts access is how a temporary restriction silently becomes permanent. `isRestrictedAt`
//      is the only function callers may use to decide access, and it compares against the clock.
//
// Appeals are separated from decisions so an appeal against an unreviewed decision cannot exist, and
// a decision can carry at most one outcome per appeal round.

export const ENFORCEMENT_ACTIONS = ["WARNING", "RESTRICTION", "SUSPENSION", "TERMINATION"] as const;
export type EnforcementAction = (typeof ENFORCEMENT_ACTIONS)[number];

/** Capabilities an account can lose. Coarse on purpose: fine-grained flags multiply without bound. */
export const RESTRICTABLE_CAPABILITIES = [
  "sign_in",
  "post_job",
  "accept_job",
  "send_message",
  "receive_payout",
  "submit_review",
] as const;
export type Capability = (typeof RESTRICTABLE_CAPABILITIES)[number];

/**
 * Retained pre-canonical account/provider hold markers. They remain a conservative access guard while
 * legacy records are reviewed; this helper does NOT synthesize or attribute a canonical decision.
 * Only an absent key or literal `false` is clear. True, null, and every malformed present value fail
 * closed, matching the direct quote Rules predicate.
 */
export const LEGACY_ENFORCEMENT_HOLD_FIELDS = ["suspended", "isSuspended", "isRestricted"] as const;

export function hasLegacyEnforcementHold(value: unknown): boolean {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return LEGACY_ENFORCEMENT_HOLD_FIELDS.some((field) => row[field] !== undefined && row[field] !== false);
}

/**
 * What each action removes.
 *
 * A WARNING removes nothing: it is a record, and recording it is the whole point. A SUSPENSION keeps
 * `sign_in` because §18(2) says the user must be able to see what was restricted and appeal it — an
 * account that cannot log in cannot appeal. TERMINATION removes sign-in too, which is why it is the
 * only action requiring an explicit, documented reason.
 */
const REMOVES: Readonly<Record<EnforcementAction, readonly Capability[]>> = {
  WARNING: [],
  RESTRICTION: ["post_job", "accept_job", "send_message", "submit_review"],
  SUSPENSION: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
  TERMINATION: RESTRICTABLE_CAPABILITIES,
};

export interface EnforcementAct {
  /** Stable reference, recorded in the audit log and shown to the user. */
  enforcementRef: string;
  targetUid: string;
  action: EnforcementAction;
  /** The policy clause violated. A free-text reason alone cannot be appealed meaningfully. */
  policyRef: string;
  /** Evidence the decision rested on. Required for TERMINATION. */
  evidenceRef?: string;
  /** The administrator who made the decision. */
  actorUid: string;
  /** Epoch milliseconds. */
  issuedAt: number;
  /** Epoch milliseconds; required for SUSPENSION and RESTRICTION, forbidden for TERMINATION. */
  expiresAt?: number;
  /** Whether the target may appeal. §18(1) requires an explanation and a route to challenge. */
  appealable: boolean;
}

export interface EnforcementRecord extends EnforcementAct {
  /** Capabilities actually removed, materialised so a later grant-matrix change cannot widen it. */
  revoked: readonly Capability[];
  /** Appeal reference when an operator changed the stored effect of this decision. */
  liftedByAppeal?: string;
}

/** A warning can never be the reason an account is blocked, so it revokes nothing. */
export function buildEnforcement(act: EnforcementAct): EnforcementRecord {
  if (!ENFORCEMENT_ACTIONS.includes(act.action)) {
    throw new Error(`unknown enforcement action: ${String(act.action)}`);
  }
  if (typeof act.enforcementRef !== "string" || act.enforcementRef.trim() === "") {
    throw new Error("an enforcement act must have a stable reference");
  }
  if (typeof act.targetUid !== "string" || act.targetUid.trim() === "") {
    throw new Error("an enforcement act must name its target account");
  }
  if (typeof act.actorUid !== "string" || act.actorUid.trim() === "") {
    throw new Error("an enforcement act must record the administrator who made it");
  }
  if (typeof act.appealable !== "boolean") {
    throw new Error("an enforcement act must state whether it is appealable");
  }
  if (act.targetUid === act.actorUid) {
    throw new Error("an administrator cannot enforce against their own account");
  }
  if (typeof act.policyRef !== "string" || act.policyRef.trim() === "") {
    throw new Error("policyRef is required: an unexplained restriction cannot be appealed");
  }
  if (!Number.isFinite(act.issuedAt)) {
    throw new Error("issuedAt must be an epoch-millisecond timestamp");
  }

  const timed = act.action === "SUSPENSION" || act.action === "RESTRICTION";
  if (timed) {
    if (!Number.isFinite(act.expiresAt)) {
      throw new Error(`${act.action} requires expiresAt: a restriction without an end date is permanent`);
    }
    if (act.expiresAt! <= act.issuedAt) {
      throw new Error("expiresAt must be after issuedAt");
    }
  }
  if (act.action === "TERMINATION") {
    if (act.expiresAt !== undefined) {
      throw new Error("TERMINATION cannot carry expiresAt; a permanent ban has no end date to set");
    }
    if (typeof act.evidenceRef !== "string" || act.evidenceRef.trim() === "") {
      throw new Error("TERMINATION requires evidenceRef: a permanent ban must cite its evidence");
    }
  }

  return { ...act, revoked: REMOVES[act.action] };
}

/** A runtime string is not valid evidence unless it carries a non-empty identifier. */
function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * Firestore is the trust boundary for a record read, not the TypeScript type assertion at its callsite.
 * Validate the complete durable shape before a timer or appeal-state field can grant a capability.
 */
function isWellFormedEnforcementRecord(value: unknown): value is EnforcementRecord {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (!isNonEmptyString(record.enforcementRef) || !isNonEmptyString(record.targetUid) ||
      !isNonEmptyString(record.actorUid) || record.targetUid === record.actorUid ||
      !isNonEmptyString(record.policyRef) || typeof record.issuedAt !== "number" ||
      !Number.isFinite(record.issuedAt) || typeof record.appealable !== "boolean" ||
      !ENFORCEMENT_ACTIONS.includes(record.action as EnforcementAction)) return false;

  if (record.evidenceRef !== undefined && !isNonEmptyString(record.evidenceRef)) return false;
  if (record.liftedByAppeal !== undefined && !isNonEmptyString(record.liftedByAppeal)) return false;
  if (!Array.isArray(record.revoked) || record.revoked.some((capability) =>
    typeof capability !== "string" || !(RESTRICTABLE_CAPABILITIES as readonly string[]).includes(capability)
  )) return false;

  const action = record.action as EnforcementAction;
  if (action === "TERMINATION") {
    if (record.expiresAt !== undefined || !isNonEmptyString(record.evidenceRef)) return false;
  } else if (action === "SUSPENSION" || action === "RESTRICTION") {
    if (typeof record.expiresAt !== "number" || !Number.isFinite(record.expiresAt) ||
        record.expiresAt <= record.issuedAt) return false;
  } else if (record.expiresAt !== undefined &&
      (typeof record.expiresAt !== "number" || !Number.isFinite(record.expiresAt))) {
    return false;
  }

  // A reviewed appeal may explicitly clear the stored revocations while retaining both the original
  // decision and the appeal reference. Every other action must retain exactly the capability set
  // produced by buildEnforcement; a truncated/empty suspension array must never turn into permission.
  const expected = REMOVES[action];
  if (record.revoked.length === 0 && isNonEmptyString(record.liftedByAppeal)) return true;
  if (record.revoked.length !== expected.length) return false;
  const actual = new Set(record.revoked);
  return actual.size === expected.length && expected.every((capability) => actual.has(capability));
}

function appealMatchesDecision(appeal: Appeal, record: EnforcementRecord): boolean {
  return isNonEmptyString(appeal.appealRef) &&
    isNonEmptyString(appeal.enforcementRef) && appeal.enforcementRef === record.enforcementRef &&
    isNonEmptyString(appeal.submittedBy) && appeal.submittedBy === record.targetUid &&
    Number.isFinite(appeal.submittedAt) && Number.isFinite(appeal.deadline) &&
    appeal.deadline > appeal.submittedAt;
}

/**
 * The Rules-readable per-user aggregate at `users/{uid}/enforcement/current`.
 *
 * Top-level `enforcement_records` remain durable history, but capability decisions read this one
 * server-owned document. A single finite `restrictionUntil` per capability is the maximum expiry among
 * overlapping timed records; permanent restrictions are represented separately. This makes expiry a
 * clock comparison, not a scheduled mutation, and lets Rules make the same decision as callables.
 */
export interface EnforcementState {
  schemaVersion: 1;
  targetUid: string;
  revision: number;
  permanentCapabilities: readonly Capability[];
  restrictionUntil: Readonly<Partial<Record<Capability, number | { toMillis(): number }>>>;
}

export const ENFORCEMENT_STATE_SUBCOLLECTION = "enforcement";
export const ENFORCEMENT_STATE_DOCUMENT_ID = "current";

/** A valid Firestore document path: users/{uid}/enforcement/current. */
export function enforcementStateDocumentPath(uid: string): string {
  if (!isNonEmptyString(uid) || uid.includes("/")) throw new Error("a valid UID is required for enforcement state");
  return `users/${uid}/${ENFORCEMENT_STATE_SUBCOLLECTION}/${ENFORCEMENT_STATE_DOCUMENT_ID}`;
}

function epochMillis(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (value !== null && typeof value === "object" && typeof (value as { toMillis?: unknown }).toMillis === "function") {
    try {
      const millis = (value as { toMillis: () => unknown }).toMillis();
      return typeof millis === "number" && Number.isFinite(millis) ? millis : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/** Validate the complete snapshot before an absent key can mean "not restricted". */
export function isWellFormedEnforcementState(value: unknown, uid: string): value is EnforcementState {
  if (value === null || typeof value !== "object" || Array.isArray(value) || !isNonEmptyString(uid)) return false;
  const state = value as Record<string, unknown>;
  if (state.schemaVersion !== 1 || state.targetUid !== uid ||
      typeof state.revision !== "number" || !Number.isSafeInteger(state.revision) || state.revision < 0 ||
      !Array.isArray(state.permanentCapabilities) ||
      !state.permanentCapabilities.every((capability) =>
        typeof capability === "string" && (RESTRICTABLE_CAPABILITIES as readonly string[]).includes(capability)
      ) || new Set(state.permanentCapabilities).size !== state.permanentCapabilities.length ||
      state.restrictionUntil === null || typeof state.restrictionUntil !== "object" ||
      Array.isArray(state.restrictionUntil)) return false;

  const permanent = new Set(state.permanentCapabilities as string[]);
  for (const [capability, expiry] of Object.entries(state.restrictionUntil as Record<string, unknown>)) {
    if (!(RESTRICTABLE_CAPABILITIES as readonly string[]).includes(capability) ||
        permanent.has(capability) || epochMillis(expiry) === undefined) return false;
  }
  return true;
}

/**
 * Rebuild the aggregate from durable decision history during an authorized writer or migration.
 *
 * This function is not an access check. Production capability gates use only `isRestrictedAt(state, ...)`;
 * durable history is read here solely to rebuild the projection after an authorized decision write or
 * during migration/reconciliation. Invalid same-subject history aborts the rebuild rather than producing
 * an accidentally permissive state. Expired timestamps are retained in the small projection: expiry is
 * evaluated against the caller's clock, so no scheduled cleanup or time-dependent migration is needed.
 */
export function buildEnforcementState(
  records: readonly EnforcementRecord[],
  uid: string,
  revision: number,
): EnforcementState {
  if (!Array.isArray(records) || !isNonEmptyString(uid) ||
      !Number.isSafeInteger(revision) || revision < 0) {
    throw new Error("enforcement state rebuild requires a valid subject and revision");
  }

  const permanent = new Set<Capability>();
  const restrictionUntil: Partial<Record<Capability, number>> = {};
  for (const candidate of records) {
    if (candidate === null || typeof candidate !== "object" || Array.isArray(candidate)) {
      throw new Error("enforcement history contains a malformed record");
    }
    const targetUid = (candidate as Record<string, unknown>).targetUid;
    if (!isNonEmptyString(targetUid)) throw new Error("enforcement history contains a record without a subject");
    if (targetUid !== uid) continue;
    if (!isWellFormedEnforcementRecord(candidate)) {
      throw new Error("enforcement history contains a malformed record for this subject");
    }
    if (candidate.revoked.length === 0 || candidate.action === "WARNING") continue;
    if (candidate.action === "TERMINATION") {
      for (const capability of candidate.revoked) permanent.add(capability);
      continue;
    }
    for (const capability of candidate.revoked) {
      restrictionUntil[capability] = Math.max(restrictionUntil[capability] ?? Number.NEGATIVE_INFINITY, candidate.expiresAt!);
    }
  }
  for (const capability of permanent) delete restrictionUntil[capability];

  return {
    schemaVersion: 1,
    targetUid: uid,
    revision,
    permanentCapabilities: [...permanent].sort(),
    restrictionUntil,
  };
}

/** The only capability access decision callers should make. Missing or malformed state fails closed. */
export function isRestrictedAt(
  state: unknown,
  uid: string,
  capability: Capability,
  now: number,
): boolean {
  if (!isWellFormedEnforcementState(state, uid) ||
      !(RESTRICTABLE_CAPABILITIES as readonly string[]).includes(capability) || !Number.isFinite(now)) return true;
  if (state.permanentCapabilities.includes(capability)) return true;
  const expiry = state.restrictionUntil[capability];
  if (expiry === undefined) return false;
  const expiryMillis = epochMillis(expiry);
  return expiryMillis === undefined || expiryMillis > now;
}

/** Which capabilities a user currently lacks, for the "what is restricted" explanation in §18(2). */
export function restrictedCapabilities(state: unknown, uid: string, now: number): Capability[] {
  return RESTRICTABLE_CAPABILITIES.filter((capability) => isRestrictedAt(state, uid, capability, now));
}

// ---------------------------------------------------------------------------------------------
// Appeals (§18: "be able to challenge decisions where applicable... receive an appeal outcome")
// ---------------------------------------------------------------------------------------------

export const APPEAL_OUTCOMES = ["UPHELD", "OVERTURNED", "REDUCED"] as const;
export type AppealOutcome = (typeof APPEAL_OUTCOMES)[number];

export interface Appeal {
  appealRef: string;
  enforcementRef: string;
  submittedBy: string;
  submittedAt: number;
  /** Epoch ms. After this the appeal is closed; §18 expects a time limit, not an open-ended one. */
  deadline: number;
  statement?: string;
  /** `null` is the stored PENDING value; `undefined` remains accepted for legacy appeal documents. */
  outcome?: AppealOutcome | null;
  decidedAt?: number;
  decidedBy?: string;
}

export type AppealCheck =
  | { ok: true }
  | { ok: false; reason: "NOT_APPEALABLE" | "WINDOW_CLOSED" | "ALREADY_DECIDED" | "WRONG_PARTY" | "SELF_REVIEW" };

/** Submit an appeal against a decision. */
export function submitAppeal(
  record: EnforcementRecord,
  input: { appealRef: string; submittedBy: string; submittedAt: number; windowMs: number },
): Appeal {
  if (!isWellFormedEnforcementRecord(record)) {
    throw new Error("the decision record is incomplete or malformed");
  }
  if (!record.appealable) {
    throw new Error("the decision is not appealable; it was issued as final");
  }
  if (input.submittedBy !== record.targetUid) {
    throw new Error("only the subject of a decision may appeal it");
  }
  if (!isNonEmptyString(input.appealRef)) {
    throw new Error("an appeal must have a stable reference");
  }
  if (!Number.isFinite(input.submittedAt)) {
    throw new Error("appeal submission time must be a finite epoch-millisecond timestamp");
  }
  if (!Number.isFinite(input.windowMs) || input.windowMs <= 0) {
    throw new Error("the appeal window must be a positive duration");
  }
  const deadline = input.submittedAt + input.windowMs;
  if (!Number.isFinite(deadline) || deadline <= input.submittedAt) {
    throw new Error("the appeal deadline must be a finite time after submission");
  }
  return {
    appealRef: input.appealRef,
    enforcementRef: record.enforcementRef,
    submittedBy: input.submittedBy,
    submittedAt: input.submittedAt,
    deadline,
    outcome: null,
  };
}

/** Decide an appeal. The deciding administrator may not be the one who issued the decision. */
export function decideAppeal(
  appeal: Appeal,
  record: EnforcementRecord,
  decision: { outcome: AppealOutcome; decidedBy: string; decidedAt: number },
): Appeal {
  const check = checkAppealDecidable(appeal, record, decision);
  if (!check.ok) throw new Error(`appeal cannot be decided: ${check.reason}`);
  return { ...appeal, outcome: decision.outcome, decidedBy: decision.decidedBy, decidedAt: decision.decidedAt };
}

export function checkAppealDecidable(
  appeal: Appeal,
  record: EnforcementRecord,
  decision: { outcome: AppealOutcome; decidedBy: string; decidedAt: number },
): AppealCheck {
  if (appeal.outcome !== undefined && appeal.outcome !== null) {
    return { ok: false, reason: "ALREADY_DECIDED" };
  }
  if (!isWellFormedEnforcementRecord(record) || !record.appealable) {
    return { ok: false, reason: "NOT_APPEALABLE" };
  }
  // REDUCED needs an existing timed restriction. A warning revokes nothing, and a termination has no
  // expiry to shorten; neither can be reduced by changing a deadline.
  if (decision.outcome === "REDUCED" &&
      record.action !== "RESTRICTION" && record.action !== "SUSPENSION") {
    return { ok: false, reason: "NOT_APPEALABLE" };
  }
  if (!appealMatchesDecision(appeal, record)) {
    return { ok: false, reason: appeal.submittedBy === record.targetUid ? "NOT_APPEALABLE" : "WRONG_PARTY" };
  }
  if (!APPEAL_OUTCOMES.includes(decision.outcome) || !isNonEmptyString(decision.decidedBy) ||
      !Number.isFinite(decision.decidedAt) || decision.decidedAt < appeal.submittedAt) {
    return { ok: false, reason: "NOT_APPEALABLE" };
  }
  if (decision.decidedAt > appeal.deadline) return { ok: false, reason: "WINDOW_CLOSED" };
  if (decision.decidedBy === record.actorUid) return { ok: false, reason: "SELF_REVIEW" };
  if (decision.decidedBy === appeal.submittedBy) return { ok: false, reason: "SELF_REVIEW" };
  return { ok: true };
}

/**
 * The enforcement in force after an appeal outcome.
 *
 * `OVERTURNED` lifts the restriction entirely: it returns a record whose `revoked` is empty rather
 * than deleting the decision, because §18 requires an auditable decision record to survive. Deleting
 * it would erase the fact that a mistake was made and corrected.
 */
export function applyAppealOutcome(
  record: EnforcementRecord,
  appeal: Appeal,
  reducedExpiresAt?: number,
): EnforcementRecord {
  if (appeal.outcome === undefined || appeal.outcome === null) {
    throw new Error("appeal has no outcome to apply");
  }
  if (!isWellFormedEnforcementRecord(record)) {
    throw new Error("the decision record is incomplete or malformed");
  }
  if (appeal.enforcementRef !== record.enforcementRef) {
    throw new Error("appeal does not belong to this decision");
  }
  if (appeal.outcome === "OVERTURNED") {
    // Keep the original decision but bind the cleared revocation list to its appeal reference. Without
    // that durable marker an empty suspension list is indistinguishable from a malformed record, which
    // the access gate must continue to treat as restrictive.
    return { ...record, revoked: [], liftedByAppeal: appeal.appealRef };
  }
  if (appeal.outcome === "REDUCED") {
    if (record.action !== "RESTRICTION" && record.action !== "SUSPENSION") {
      throw new Error("only a timed restriction can be reduced");
    }
    if (!Number.isFinite(appeal.decidedAt) || !Number.isFinite(reducedExpiresAt)) {
      throw new Error("REDUCED requires an explicit finite replacement expiry");
    }
    if (reducedExpiresAt! <= Math.max(record.issuedAt, appeal.decidedAt!) || reducedExpiresAt! >= record.expiresAt!) {
      throw new Error("a reduced expiry must remain in the future and precede the original expiry");
    }
    // The decision time and replacement deadline are distinct facts. Reusing `decidedAt` as the expiry
    // silently made every REDUCED decision an immediate lift, so the caller must supply the shortened
    // deadline explicitly. The deadline still expires by the same server-clock comparison.
    return { ...record, expiresAt: reducedExpiresAt, liftedByAppeal: appeal.appealRef };
  }
  return record;
}

/**
 * Requirement 48: what an operator needs to see about an appeal, and whether they may act on it.
 *
 * THE GAP THIS FILLS. `decideSafetyAppeal` was writable and unreachable: nothing in the codebase could
 * LIST pending appeals, so an operator could only decide one if somebody told them its reference out of
 * band. A decision function nobody can find work for is not a working decision process, and the person
 * who filed the appeal simply waits.
 *
 * This lives here, with the rest of the appeal rules, rather than in the callable, because the interesting
 * part is not the query -- it is deciding what an operator is ALLOWED to do with each row, and a mistake
 * there either blocks a legitimate reviewer or lets the original decision-maker review their own decision.
 *
 * `conflict` is the important field. `checkAppealDecidable` already refuses SELF_REVIEW at decision time,
 * and this surfaces the SAME fact up front so the queue can say "you cannot decide this one" instead of
 * offering a button that fails. Two places computing it differently would eventually disagree, and the
 * disagreement would land on the person whose income the decision controls -- so this calls the shared
 * predicate rather than re-deriving it.
 */
export interface AppealQueueRow {
  appealRef: string;
  enforcementRef: string;
  /** Who filed it. Operators do not need their statement to triage; they need to know it exists. */
  submittedBy: string;
  submittedAt: number;
  deadline: number;
  /** Decided already, so it belongs in history rather than the queue. */
  decided: boolean;
  outcome?: AppealOutcome;
  /** Milliseconds until the window shuts. Negative once it has. */
  msRemaining: number;
  /** The window has closed; a decision now would be refused as WINDOW_CLOSED. */
  expired: boolean;
  /**
   * True when THIS operator must not decide it, because they issued the original decision or they filed
   * the appeal. A queue row that offers an action the server will refuse is a trap.
   */
  conflict: boolean;
  /** Whether `decideAppeal` would accept a decision from this operator right now. */
  actionable: boolean;
  /** A sentence an operator can act on. Empty when actionable. */
  blockedReason: string;
}

/**
 * Project one appeal for a specific operator.
 *
 * `record` may be undefined when the underlying enforcement record has been deleted or never existed; that
 * is reported as blocked rather than thrown, because a queue that throws on one bad row shows the operator
 * nothing at all -- and the bad row is exactly the one somebody needs to see.
 */
export function toAppealQueueRow(input: {
  appeal: Appeal;
  record: EnforcementRecord | undefined;
  operatorUid: string;
  now: number;
}): AppealQueueRow {
  const { appeal, record, operatorUid, now } = input;
  const decided = appeal.outcome !== undefined && appeal.outcome !== null;
  const clockValid = Number.isFinite(now) && Number.isFinite(appeal.deadline);
  const msRemaining = clockValid ? appeal.deadline - now : 0;
  const expired = !decided && (!clockValid || msRemaining <= 0);
  const submittedAt = Number.isFinite(appeal.submittedAt) ? appeal.submittedAt : 0;
  const deadline = Number.isFinite(appeal.deadline) ? appeal.deadline : 0;

  let conflict = false;
  let blockedReason = "";
  if (decided) {
    blockedReason = "already decided";
  } else if (!record) {
    blockedReason = "the decision this appeals no longer exists";
  } else if (!isWellFormedEnforcementRecord(record)) {
    blockedReason = "the underlying decision record is malformed";
  } else if (!appealMatchesDecision(appeal, record)) {
    blockedReason = "the appeal record is incomplete or does not match this decision";
  } else if (!isNonEmptyString(operatorUid) || !Number.isFinite(now)) {
    blockedReason = "the reviewer identity or decision clock is unavailable";
  } else if (operatorUid === record.actorUid) {
    conflict = true;
    blockedReason = "you issued the decision being appealed";
  } else if (operatorUid === appeal.submittedBy) {
    conflict = true;
    blockedReason = "you filed this appeal";
  } else if (expired) {
    blockedReason = "the appeal window has closed";
  } else if (!record.appealable) {
    blockedReason = "the decision was issued as final";
  }

  return {
    appealRef: isNonEmptyString(appeal.appealRef) ? appeal.appealRef : "",
    enforcementRef: isNonEmptyString(appeal.enforcementRef) ? appeal.enforcementRef : "",
    submittedBy: isNonEmptyString(appeal.submittedBy) ? appeal.submittedBy : "",
    submittedAt,
    deadline,
    decided,
    ...(APPEAL_OUTCOMES.includes(appeal.outcome as AppealOutcome)
      ? { outcome: appeal.outcome as AppealOutcome }
      : {}),
    msRemaining,
    expired,
    conflict,
    actionable: blockedReason === "",
    blockedReason,
  };
}

/**
 * Order a queue so the most urgent appeal is first.
 *
 * Urgency is TIME REMAINING, not time filed. An appeal filed three weeks ago with two days left is less
 * urgent than one filed yesterday that closes tomorrow, and a queue sorted by arrival time -- the obvious
 * choice -- buries the deadlines. Rows that cannot be actioned by this operator are pushed to the end so
 * they do not occupy the top of a list somebody is working through.
 */
export function sortAppealQueue(rows: readonly AppealQueueRow[]): AppealQueueRow[] {
  return [...rows].sort((a, b) => {
    if (a.decided !== b.decided) return a.decided ? 1 : -1;
    if (a.actionable !== b.actionable) return a.actionable ? -1 : 1;
    return a.msRemaining - b.msRemaining;
  });
}
