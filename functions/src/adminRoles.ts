// PHASE 8 / brief §21: "Role-based access. Use least-privilege access. A verification officer must
// not automatically have payment administration permissions. A customer support officer must not
// automatically access private KYC documents."
//
// Today the repository has a single flat boolean: `firestore.rules` calls `isAdmin()` and `admin.ts`
// exports one `ADMIN_AUDIT_ACTIONS` list. Every administrator is therefore a super-administrator: the
// person who approves a national ID can also move money and read private messages. The brief calls
// this out as a major requirement, and it is the single largest gap between what exists and what a
// real marketplace needs.
//
// This module is the pure authorisation core. It is deliberately *deny-by-default* and it separates
// two questions that are easy to conflate:
//
//   - May this role *perform* this capability?   -> `can()` / `authorize()`
//   - May this role *read* this sensitive record? -> `canAccessEvidence()`
//
// The second one exists because "dispute investigator" implies reading dispute evidence but not
// reading arbitrary users' KYC documents, and "support" implies neither. Encoding both in one flat
// "admin" flag cannot express that distinction at all.
//
// Pure: no Firestore, no clock, no I/O. The caller supplies the actor.

/**
 * Backend authorization roles. The three historical payment, safety, and audit-only roles remain
 * recognized for compatibility with existing server callables; the dashboard's current technical
 * role allowlist is defined below. Its approval status is not established by this module.
 */
export const ADMIN_ROLES = [
  "super_admin",
  "verification_officer",
  "dispute_investigator",
  "payment_administrator",
  "safety_officer",
  "support_officer",
  "read_only_auditor",
  "operations_manager",
] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

/**
 * The initial standalone-dashboard allowlist implemented for this engineering-review prototype. The
 * repository does not record product-owner approval for this exact set. Existing backend role IDs are
 * retained where their capability meaning is explicit; Operations Manager is a distinct least-privilege
 * role and is never an alias for Super Admin. The dashboard rejects tokens containing any other role.
 */
export const INITIAL_DASHBOARD_ROLES = [
  "super_admin",
  "verification_officer",
  "support_officer",
  "dispute_investigator",
  "operations_manager",
] as const satisfies readonly AdminRole[];

/**
 * Capabilities, one per administrative module in brief §21's list of twenty. Grouped by the data they
 * touch rather than by screen, because a screen can hold two kinds of data.
 */
export const ADMIN_CAPABILITIES = [
  "user.read",
  "user.suspend",
  "verification.review",
  "verification.licence",
  "kyc.document.read",
  "job.monitor",
  "dispute.read",
  "dispute.decide",
  "payment.read",
  "payment.refund",
  "commission.manage",
  "incident.read",
  "incident.investigate",
  "evidence.read",
  "message.read",
  "review.moderate",
  "appeal.decide",
  "privacy.request.read",
  "retention.manage",
  "audit.read",
  // REM-097: WRITING audit evidence, which `audit.read` does not and must not mean.
  //
  // Closing an audit reconciliation is not reading a trail — it appends a resolution to a marker that
  // records a failed audit write, and that append becomes part of the audit record. Without a
  // separate capability the only options were `audit.read` (which every role holds, including
  // `read_only_auditor`, whose whole definition is "can read audit evidence and do nothing else") or
  // `role.assign` (reserved to `super_admin`, but named for a different act). Both would have been
  // wrong: the first hands a read-only auditor the power to sign off a broken chain, the second says a
  // reconciliation is a role change.
  "audit.reconcile",
  "role.assign",
  // T7: account recovery review.
  //
  // Its own capability rather than `user.read`, for the same reason `audit.reconcile` is not `audit.read`:
  // a recovery grants access to an account, and the act of deciding one is not a read. `support_officer`
  // holds it because support is where a locked-out person arrives; `read_only_auditor` does not, because
  // its whole definition is "can read and do nothing else". The DECISION still requires a second approver
  // for number changes and lost SIMs (accountRecovery.ts), so this capability opens the workflow rather
  // than completing it.
  "recovery.review",
  "recovery.decide",
  // T43: triaging platform bug reports.
  //
  // Its own capability rather than `user.read`: a bug report is about the PLATFORM, not an account, and
  // conflating the two would either hand every support agent the whole defect queue or give the queue no
  // owner. `read_only_auditor` does not hold it -- triage changes a report's status, which is a write.
  "bug.triage",
  // REM-132: an ordinary account-support ticket is distinct from a product defect, dispute or incident.
  // `support_officer` may read and work this queue through audited callables, but gains no payment, KYC,
  // private-message or safety authority as a side effect.
  "support.ticket.manage",
  // Requirement 49: publishing a platform announcement.
  //
  // Its own capability rather than `user.read` or `bug.triage`, because an announcement is addressed to
  // EVERYONE, carries the platform's own voice, and cannot be recalled from anyone who has read it. A
  // support agent triaging tickets must not be able to address the whole market. Deliberately NOT held by
  // `support_officer`; held by `super_admin` only.
  "announcement.publish",
  // Item C: the platform-wide maintenance switch.
  //
  // Its own capability, held by `super_admin` alone. It is the most consequential switch here: it changes
  // what the whole market can do, immediately, and unlike an announcement it is felt as an outage. It is
  // NOT `role.assign` and NOT `bug.triage` -- neither names the act, and granting either to reach it would
  // hand out far more than the switch.
  "platform.maintenance",
] as const;

export type AdminCapability = (typeof ADMIN_CAPABILITIES)[number];

/**
 * The grant matrix. Read it as: "this role may do these things, and nothing else."
 *
 * Deliberate omissions worth stating, because each one is a decision the brief asked for:
 *
 *   - `verification_officer` has NO `payment.*`. They approve workers; they cannot move money.
 *   - `support_officer` has NO `kyc.document.read` and NO `message.read` and NO `payment.*`. Support
 *     can look at an account and resolve a complaint; they cannot open a national ID or a private
 *     conversation. This is the exact example the brief gives.
 *   - `payment_administrator` has NO `kyc.document.read`. Refunding a dispute needs the ledger, not
 *     the customer's ID document.
 *   - `dispute_investigator` has `message.read` and `evidence.read` but no money: investigating is
 *     not settling, and a decision is reviewed by an actor with `payment.refund`.
 *   - `safety_officer` has `user.suspend` (a safety hold is time-critical) but no refunds.
 *   - `read_only_auditor` has only read capabilities and no `role.assign`.
 *   - `operations_manager` has only account/job/audit metadata reads; it has no KYC, support, dispute,
 *     safety, or financial capability.
 *   - `super_admin` has everything. It is the only role that may assign roles, so role changes are
 *     always attributable to the most privileged account.
 */
// SEC-010: exported so `functions/test/firestoreRulesRoleParity.test.mjs` can prove the Firestore rules
// grant each collection to exactly the roles the server says may hold the corresponding capability.
// Rules cannot import TypeScript, so the mapping is written twice; this export is what makes the
// duplication checked rather than assumed.
export const GRANTS: Readonly<Record<AdminRole, readonly AdminCapability[]>> = {
  super_admin: ADMIN_CAPABILITIES,
  verification_officer: [
    "user.read",
    "verification.review",
    "verification.licence",
    "kyc.document.read",
    "audit.read",
  ],
  dispute_investigator: [
    "user.read",
    "job.monitor",
    "dispute.read",
    "dispute.decide",
    "evidence.read",
    "message.read",
    "appeal.decide",
    "audit.read",
  ],
  payment_administrator: [
    "user.read",
    "payment.read",
    "payment.refund",
    "commission.manage",
    "audit.read",
  ],
  safety_officer: [
    "user.read",
    "user.suspend",
    "incident.read",
    "incident.investigate",
    "evidence.read",
    "message.read",
    "audit.read",
    // T7: the FIRST approver of a recovery. Safety, not support, because a recovery request is how an
    // account changes hands -- and the second approver must be a different person from the agent who
    // collected the evidence, which `support_officer` (which holds only `recovery.review`) guarantees.
    "recovery.decide",
  ],
  // T7: `recovery.review` opens the workflow (see the capability's own note). `recovery.decide` is NOT
  // granted here: a recovery that changes a number needs a second approver, and giving support both would
  // make the dual-approval rule a formality one role can perform alone.
  support_officer: ["user.read", "privacy.request.read", "audit.read", "recovery.review", "bug.triage", "support.ticket.manage"],
  read_only_auditor: ["user.read", "audit.read"],
  // Initial-dashboard Operations Manager: operational metadata only. `job.monitor` is declared for the
  // role, but this dashboard release does not yet expose a job-read callable.
  operations_manager: ["user.read", "job.monitor", "audit.read"],
};

export interface AdminActor {
  uid: string;
  roles: readonly string[];
  /** An actor whose access was revoked keeps no capability, whatever roles it still lists. */
  revoked?: boolean;
}

export type AuthRefusalReason = "NO_ROLE" | "REVOKED" | "UNKNOWN_ROLE" | "NOT_GRANTED";

export type AuthorizationResult =
  | { ok: true; capability: AdminCapability }
  | { ok: false; reason: AuthRefusalReason };

function isKnownRole(value: string): value is AdminRole {
  return (ADMIN_ROLES as readonly string[]).includes(value);
}

/**
 * Capabilities for a set of role names, unioned. Unknown role names contribute nothing: a typo in a
 * hand-edited admin document must not grant anything, and must not silently grant everything either.
 */
export function capabilitiesFor(roles: readonly string[]): Set<AdminCapability> {
  const out = new Set<AdminCapability>();
  for (const role of roles) {
    if (!isKnownRole(role)) continue;
    for (const capability of GRANTS[role]) out.add(capability);
  }
  return out;
}

/** The single question most callers ask. */
export function can(actor: AdminActor, capability: AdminCapability): boolean {
  return authorize(actor, capability).ok;
}

/**
 * The full check, with a reason so an administrator can be told *why* they were refused rather than
 * just receiving `permission-denied`.
 */
export function authorize(actor: AdminActor, capability: AdminCapability): AuthorizationResult {
  if (!actor || typeof actor.uid !== "string" || actor.uid.trim() === "") {
    return { ok: false, reason: "NO_ROLE" };
  }
  if (actor.revoked === true) {
    return { ok: false, reason: "REVOKED" };
  }
  const roles = Array.isArray(actor.roles) ? actor.roles : [];
  if (roles.length === 0) return { ok: false, reason: "NO_ROLE" };
  if (!roles.some(isKnownRole)) return { ok: false, reason: "UNKNOWN_ROLE" };
  if (!capabilitiesFor(roles).has(capability)) return { ok: false, reason: "NOT_GRANTED" };
  return { ok: true, capability };
}

/**
 * Sensitive-record access, the second axis.
 *
 * `subjectUid` is the user whose record is being read and `purposeRef` is the dispute/incident/ticket
 * that justifies reading it. A capability without a purpose is not enough for the four record types
 * below: "an administrator may read KYC documents" must not mean "an administrator may browse".
 *
 * Returns the refusal reason so the caller can log a meaningful `DENIED` audit entry.
 */
export type SensitiveRecord =
  | "kyc_document"
  | "private_message"
  | "dispute_evidence"
  | "payment_record"
  // A live emergency: precise GPS, the district and the people involved, at the moment someone pressed
  // SOS. Added because the access ledger could only record "dispute_evidence" -- `recordSensitiveRead`
  // hardcoded it -- so recording an SOS read would have written a false record type into a
  // tamper-evident trail, which is worse than the missing record it replaced.
  | "sos_incident"
  // Requirement 48: the appeal queue discloses who is challenging an enforcement decision, not the
  // underlying incident. Keep its audit classification and role gate distinct from the incident queue.
  | "safety_appeal"
  // T7: a recovery request -- the claimant's phone number, their account of what happened, and the
  // evidence an operator collected. Reading it discloses someone else's account history, so it is
  // recorded rather than merely permitted.
  | "account_recovery"
  // T43: a bug report -- a screen, a job id and a free-text account of what the person was doing.
  | "bug_report"
  // REM-132: an ordinary support ticket and its private reply thread.
  | "support_ticket"
  // Requirement 50: a personal-data access request. Deciding one is not a read of a dispute or a payment;
  // it is the act that authorises releasing a copy of everything held about an account. Recording it as
  // `payment_record` or `dispute_evidence` would stamp a false type into the trail, which is the defect
  // this union already carries a comment about from the SOS case.
  | "data_access_request"
  // Requirement 49: the announcement history. Reading a withdrawn notice means reading the reason it was
  // withdrawn, which can name the thing that was wrong. Not the announcement CONTENT -- that is public by
  // design and is returned to every device that asks -- but the record of who addressed whom, and why it
  // was retracted, is an operator read.
  | "announcement"
  // Item C: a maintenance window. The reason is shown to every person the switch refuses, so reading the
  // ledger shows what the market was told and by whom -- and a denied attempt to enter maintenance is the
  // event that matters most when an account with no business doing so reaches for it.
  | "maintenance_window"
  // Scenario 3: a worker-incapacity report. The queue row deliberately carries no medical detail, but the
  // DETAIL view carries the reporter's own words and the job, and a support officer opening it is reading
  // somebody's emergency. Recorded so "who looked at this person's report, and why" has an answer -- the
  // same standard `sos_incident` is held to.
  | "worker_incapacity"
  // Scenario 8: an impersonation report. A person who has just been targeted describes what they were asked
  // for, and often pastes the code or number involved. Reading that is reading an account of a fraud attempt
  // against a named person, and it can contain what the attacker knows about them. Recorded for the same
  // reason as an SOS: "who looked at this, and why" must have an answer.
  | "support_impersonation"
  // GAP-010: a trade licence. The queue row carries a named person's trade and the reference number
  // on their licence -- a credential issued by a public authority, tied to an identity. Reading it is
  // the act of deciding whether that person may earn in their trade, so "who looked, and why" has to
  // be answerable. Added rather than reusing `kyc_document`: a licence is not an identity document,
  // and stamping the wrong type into a hash-chained trail is the defect the SOS case above records.
  | "trade_licence"
  // GAP-008 AC3: an age-eligibility refusal. Nothing was disclosed -- the entry exists because the
  // ledger is the only tamper-evident store, and "this account was turned away, and why" is the
  // record an age-policy review reads. Distinct from `admin_capability`, which records a REFUSED
  // CAPABILITY: this records a refused PERSON, and collapsing them would make "how many people were
  // stopped for age" unanswerable.
  | "age_eligibility"
  // GAP-006 §3: an authorization refusal. Not a record that was read -- nothing was disclosed -- but the
  // ledger is the only tamper-evident store the console has, and an attempt to use a capability an actor
  // does not hold is exactly the event an insider-threat review goes looking for.
  | "admin_capability"
  // Legacy mobile verification queue. It includes identity/status metadata and derived guarantor-risk
  // signals, but not the underlying KYC document contents or Storage paths.
  | "admin_verification_queue"
  // Standalone operator-dashboard queue summaries. These types distinguish status-only disclosures from
  // opening the underlying identity documents, dispute evidence, or private ticket thread.
  | "admin_dashboard_kyc_queue"
  | "admin_dashboard_training_queue"
  | "admin_dashboard_dispute_queue"
  | "admin_dashboard_support_queue"
  // REM-082: live-incident SUMMARY feed (state/timing only); precise location stays on getSosQueue.
  | "admin_dashboard_sos_queue";

const RECORD_CAPABILITY: Readonly<Record<SensitiveRecord, AdminCapability>> = {
  kyc_document: "kyc.document.read",
  private_message: "message.read",
  dispute_evidence: "evidence.read",
  payment_record: "payment.read",
  sos_incident: "incident.read",
  safety_appeal: "appeal.decide",
  account_recovery: "recovery.review",
  bug_report: "bug.triage",
  support_ticket: "support.ticket.manage",
  data_access_request: "privacy.request.read",
  // Requirement 49: only the publisher may read the announcement history, including withdrawal reasons.
  announcement: "announcement.publish",
  // Item C: only the operator who may pull the switch may read its ledger.
  maintenance_window: "platform.maintenance",
  // Scenario 3: the same capability that opens a live emergency also opens an incapacity report. Both are
  // "somebody may be hurt right now", and giving the queue a different capability would mean an officer
  // trusted with an SOS could not see the medical emergency reported ten minutes later.
  worker_incapacity: "incident.read",
  // Scenario 8: same capability as the other two emergency desks, and for the same reason -- a report where
  // money has ALREADY moved is the most urgent thing in the queue, not a routine support ticket.
  support_impersonation: "incident.read",
  // A refusal is not a read, so this mapping is never consulted for an access decision -- it exists
  // because `SensitiveRecord` is the type the ledger writes and the union must stay total. The capability
  // that was refused lives in the entry's `purposeRef`, not here.
  admin_capability: "audit.read",
  // A licence is decided by the same officer who decides identity documents, and `verification.licence`
  // is a distinct grant from `verification.review` precisely so that approving a passport does not
  // imply certifying a gas fitter.
  trade_licence: "verification.licence",
  // A refusal is not a read, so this mapping is never consulted for an access decision -- same
  // reasoning as `admin_capability` below. It exists because the union must stay total.
  age_eligibility: "user.read",
  // The mobile review queue's identity/status projection is capability-scoped to verification reviewers.
  admin_verification_queue: "verification.review",
  // Status-only dashboard queues are distinct from opening their underlying records and are still
  // capability-scoped to the role that owns each queue.
  admin_dashboard_kyc_queue: "verification.review",
  admin_dashboard_training_queue: "verification.review",
  admin_dashboard_dispute_queue: "dispute.read",
  admin_dashboard_support_queue: "support.ticket.manage",
  admin_dashboard_sos_queue: "incident.read",
  // NOTE: the invoice view reuses `payment_record` rather than adding a type. An invoice IS a payment
  // record, and a second type for the same fact would split the trail an auditor reads.

};

export type EvidenceAccessResult =
  | { ok: true; record: SensitiveRecord; purposeRef: string }
  | { ok: false; reason: AuthRefusalReason | "NO_PURPOSE" | "SELF_ACCESS" };

export function canAccessEvidence(
  actor: AdminActor,
  record: SensitiveRecord,
  subjectUid: string,
  purposeRef: string,
): EvidenceAccessResult {
  const capability = RECORD_CAPABILITY[record];
  const auth = authorize(actor, capability);
  if (!auth.ok) return auth;

  // An administrator may not use an administrative capability to read their own record: that would
  // let any administrator audit-proof their own account, and it produces no meaningful oversight.
  if (typeof subjectUid === "string" && subjectUid !== "" && subjectUid === actor.uid) {
    return { ok: false, reason: "SELF_ACCESS" };
  }

  // Purpose-based: a blank reference is how "just browsing" would present itself. Refuse it, and let
  // the caller log a denial, so a pattern of attempts is visible in the audit trail.
  if (typeof purposeRef !== "string" || purposeRef.trim() === "") {
    return { ok: false, reason: "NO_PURPOSE" };
  }

  return { ok: true, record, purposeRef: purposeRef.trim() };
}

/**
 * Whether `actor` may change `targetUid`'s roles.
 *
 * Two refusals beyond the capability check, both about accountability:
 *   - nobody may edit their own roles (self-promotion and self-demotion are both unauditable);
 *   - `super_admin` is the only role that may confer `super_admin`, so privilege cannot be escalated
 *     by a lesser administrator editing a document by hand.
 */
export type RoleChangeResult =
  | { ok: true }
  | { ok: false; reason: AuthRefusalReason | "SELF_EDIT" | "CANNOT_CONFER" };

export function canChangeRoles(
  actor: AdminActor,
  targetUid: string,
  nextRoles: readonly string[],
): RoleChangeResult {
  const auth = authorize(actor, "role.assign");
  if (!auth.ok) return auth;
  if (targetUid === actor.uid) return { ok: false, reason: "SELF_EDIT" };
  const actorIsSuper = Array.isArray(actor.roles) && actor.roles.includes("super_admin");
  if (nextRoles.includes("super_admin") && !actorIsSuper) {
    return { ok: false, reason: "CANNOT_CONFER" };
  }
  return { ok: true };
}

/**
 * An [AdminActor] built from a Firebase auth token.
 *
 * `adminRoles` was implemented, tested and unwired: every admin callable used the flat `admin: true`
 * claim, so a "support officer" and a "payment administrator" held identical power. The module could not
 * be wired because there was no role on the token to read.
 *
 * The honest resolution, and why it is not a migration: a token that carries NO roles array keeps exactly
 * the behaviour it has today. `LEGACY_ADMIN_ROLES` is the whole grant set, so an existing administrator
 * is not demoted by this change -- demotion would be a production outage dressed as a security fix. A
 * token that DOES carry roles gets real least privilege immediately, and provisioning is an operator task
 * recorded in the runbook rather than something this code can invent.
 *
 * `revoked` is read from the same token so an operator can revoke administrative access without needing a
 * deploy to take effect.
 */
export const LEGACY_ADMIN_ROLES: readonly AdminRole[] = [...ADMIN_ROLES];

export interface RoleSource {
  uid?: string;
  admin?: unknown;
  adminRoles?: unknown;
  adminRevoked?: unknown;
}

/**
 * Resolve the acting administrator, or `null` when the caller holds no admin claim at all.
 *
 * Returning `null` for a non-admin (rather than an empty-role actor) keeps the distinction the callers
 * already rely on: "not an administrator" is `permission-denied`, while "an administrator without this
 * capability" is a refusal that can name the missing capability.
 */
export function actorFromToken(token: unknown, fallbackUid?: string): AdminActor | null {
  if (typeof token !== "object" || token === null) return null;
  const source = token as RoleSource;
  if (source.admin !== true) return null;
  // A real ID token carries `uid`, but the claim object and the identity are not always delivered
  // together -- the emulator suite's admin fixture is `{ admin: true }` with the uid on `context.auth`,
  // and requiring `token.uid` made every capability check refuse a legitimate administrator with
  // `permission-denied`. Prefer the token's own uid, fall back to the authenticated one.
  const uid = typeof source.uid === "string" && source.uid.trim() !== "" ? source.uid : fallbackUid;
  if (typeof uid !== "string" || uid.trim() === "") return null;

  // SEC-012: ABSENT is not MALFORMED, and the difference decides who gets every backend role.
  //
  // The previous line was `Array.isArray(...) ? filter(...) : []`, followed by
  // `declared.length > 0 ? declared : LEGACY_ADMIN_ROLES`. Every malformed shape therefore landed in the
  // legacy branch and resolved to EVERY BACKEND ROLE: a claim of `"support_officer"` (a string, not an
  // array), `5`, `{}`, `[1,2,3]`, or a typo'd `null`. Verified by executing the real function, not by
  // reading it. A token minted by a buggy provisioner, a hand edit, or a partial write became a
  // superuser rather than a refused request.
  //
  // The rule now:
  //   - the claim is absent            -> LEGACY_ADMIN_ROLES (the documented pre-migration state)
  //   - the claim is an empty array    -> LEGACY_ADMIN_ROLES (same state, spelled explicitly)
  //   - the claim is a non-empty array -> those roles, strictly validated; any defect refuses
  //   - anything else                  -> refuse (the actor is malformed, not legacy)
  const declared = readAdminRolesClaim(source.adminRoles);
  if (declared.kind === "malformed") return null;
  const roles = declared.kind === "absent" ? LEGACY_ADMIN_ROLES : declared.roles;
  return {
    uid,
    roles,
    revoked: source.adminRevoked === true,
  };
}

/**
 * SEC-012: the strict parser for the `adminRoles` claim.
 *
 * Separated from [actorFromToken] so the malformed-versus-absent distinction is testable on its own,
 * without constructing a whole token, and so the failure taxonomy is stated in one place.
 *
 * `absent` covers both the missing claim and an empty array: an account that predates provisioning and an
 * account whose revocation wrote `[]` are both "no roles declared", and the legacy fallback is the
 * documented behaviour for that state until the migration completes. That is the ONLY leniency.
 *
 * Everything else must be a non-empty array of known role names, with no duplicates. Each rejected shape
 * is rejected for a specific reason:
 *
 *   - a string or number       -> not an array; the provisioner wrote the wrong type
 *   - `null`                   -> present but null; a partial write, not an absent claim
 *   - an array with a non-string-> a number or object cannot be a role
 *   - an unknown role name     -> `capabilitiesFor` would silently grant nothing, which reads to the
 *                                 operator as "my role was ignored"; refusing says the claim is wrong
 *   - a duplicate role         -> harmless for grants but indicates a broken writer; refusing makes the
 *                                 defect visible instead of silently unioning
 *   - an empty array           -> absorbed by `absent`, above
 *
 * Unknown roles are refused HERE rather than ignored, which is a deliberate change from
 * `capabilitiesFor`'s tolerance. That function must stay tolerant (a hand-edited admin document must not
 * grant everything), but a token is machine-written: an unknown role in a token means the writer and the
 * code disagree, and continuing would hide it.
 */
export type AdminRolesClaim =
  | { kind: "absent" }
  | { kind: "roles"; roles: readonly AdminRole[] }
  | { kind: "malformed"; reason: string };

export function readAdminRolesClaim(raw: unknown): AdminRolesClaim {
  if (raw === undefined) return { kind: "absent" };
  if (!Array.isArray(raw)) {
    return { kind: "malformed", reason: `adminRoles must be an array, got ${raw === null ? "null" : typeof raw}` };
  }
  if (raw.length === 0) return { kind: "absent" };
  const roles: AdminRole[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (typeof entry !== "string") {
      return { kind: "malformed", reason: `adminRoles contains a ${typeof entry}, not a string` };
    }
    if (!isKnownRole(entry)) {
      return { kind: "malformed", reason: `adminRoles contains an unknown role "${entry.slice(0, 40)}"` };
    }
    if (seen.has(entry)) {
      return { kind: "malformed", reason: `adminRoles lists "${entry}" more than once` };
    }
    seen.add(entry);
    roles.push(entry);
  }
  return { kind: "roles", roles };
}

/**
 * The capability check a callable should run, with the refusal reason preserved.
 *
 * Kept here rather than in `index.ts` so a unit test can exercise the migration boundary: a bare `admin:
 * true` token must still pass every check it passed before.
 */
export function actorCan(token: unknown, capability: AdminCapability, fallbackUid?: string): boolean {
  const actor = actorFromToken(token, fallbackUid);
  if (!actor) return false;
  return can(actor, capability);
}

/**
 * [canAccessEvidence], accepting either an [AdminActor] or a raw auth token.
 *
 * The two shapes differ only in field name (`roles` vs `adminRoles`), and mixing them up fails CLOSED
 * with `NO_ROLE` -- which reads as "this administrator has no role" and would deny a legitimate
 * investigator while looking like a provisioning problem. That is precisely the sort of silent denial a
 * caller will debug by adding a role that was already there. The overload removes the chance.
 */
export function evidenceAccessFor(
  actorOrToken: AdminActor | unknown,
  record: SensitiveRecord,
  subjectUid: string,
  purposeRef: string,
): EvidenceAccessResult {
  if (typeof actorOrToken !== "object" || actorOrToken === null) {
    return { ok: false, reason: "NO_ROLE" };
  }
  // An AdminActor has `roles`; a token has `adminRoles`. Prefer the actor shape when present so an
  // explicit actor is never reinterpreted.
  const asActor = actorOrToken as AdminActor;
  const actor = Array.isArray(asActor.roles) ? asActor : actorFromToken(actorOrToken);
  if (!actor) return { ok: false, reason: "NO_ROLE" };
  return canAccessEvidence(actor, record, subjectUid, purposeRef);
}
