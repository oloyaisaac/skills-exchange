// REM-023: admin-claim provisioning and server-verified operator gating.
//
// The Android client used to flip a local boolean (`isAdminUnlocked = true`) to reveal the admin
// console. That was never an authorization boundary — it still is not; every admin callable checks
// the `admin` custom claim — but it let the UI pretend an unprovisioned device was an operator
// device. The callable below lets the client ask the server whether the signed-in account actually
// holds the claim, and the provisioning script leaves an audit record.

import {
  ADMIN_CAPABILITIES,
  LEGACY_ADMIN_ROLES,
  capabilitiesFor,
  readAdminRolesClaim,
  type AdminCapability,
} from "./adminRoles";

export interface AdminAuditRecord {
  action: AdminAuditAction;
  targetUid: string;
  actor: string;
  at: number;
  /** Present for claim changes only; absent for a decision about a worker. */
  claims?: { admin: boolean };
  /** Free-text reason an operator supplied, when the action takes one. */
  reason?: string;
  /** The values that changed, for actions that mutate a record. */
  before?: unknown;
  after?: unknown;
  /** The server-enforced capability authorizing this decision, when the path is role-gated. */
  capability?: AdminCapability;
}

/**
 * AUDIT-R24: every administrative decision that changes what an account can do.
 *
 * `GRANT`/`REVOKE` are custom-claim provisioning (scripts/grant-admin.cjs). The rest are the console
 * actions, which until now recorded NO actor at all: a worker could be suspended -- losing the job
 * alerts that are their income -- with nothing anywhere naming the operator or the reason.
 */
export type AdminAuditAction =
  | "GRANT"
  | "REVOKE"
  | "KYC_APPROVE"
  | "KYC_REJECT"
  | "KYC_RESUBMIT"
  | "WORKER_ACTIVATE"
  | "WORKER_SUSPEND"
  | "WORKER_TRAINING_REVIEW"
  | "DISPUTE_RESOLVE"
  // GAP-005: closing out a reconciliation record whose original decision could not be audited.
  | "RECONCILIATION_COMPLETE"
  // GAP-004: money leaving escrow. `refundEscrow` was the last unaudited admin mutation that moves
  // value, and it had no action it could record -- the vocabulary had KYC, activation, disputes and
  // reconciliation, but nothing for a refund. `refunds/{id}` does carry an `actor` field, so the money
  // movement was attributable, but it was absent from the operator's `admin_audit` trail: you could not
  // ask "what did this administrator do" and get an answer that included the refunds they issued.
  | "REFUND"
  // REVIEW-MOD: hiding or restoring a review changes a worker's public aggregate, which is the number
  // a resident uses to decide whether to hire them.
  | "REVIEW_MODERATION"
  // INT-012: approving a rectification REWRITES an identity or payout field -- a KYC legal name, a
  // verified phone number. That is the most consequential thing an operator can do to an account
  // without the account holder's live consent (they asked, but they do not get to decide), so it needs
  // its own action rather than being folded into a generic profile edit.
  | "DATA_CORRECTION"
  // Requirement 50: an operator verified (or refused) a personal-data ACCESS request.
  //
  // Its own action rather than part of `DATA_CORRECTION`: allowing a correction is a write to one field,
  // while granting access releases a copy of everything the platform holds about a person. They are the
  // two halves of the same statutory right and they are not the same risk, and an audit trail that
  // conflated them could not answer "who released a full copy of this account, and to whom".
  | "DATA_ACCESS"
  // T43: an operator moved a bug report through its lifecycle. Recorded because "who marked this fixed"
  // is the question a reporter asking about their report is really asking, and because a "FIXED" that
  // nobody can attribute is a claim rather than a fact.
  | "BUG_TRIAGE"
  // REM-132: an operator replied to or changed the state of an ordinary support ticket. The free-text
  // message is never copied into this ledger; ticket reference and status delta are sufficient evidence.
  | "SUPPORT_TICKET_ACTION"
  // REM-121: an appeal. The RAISE action is a PARTY action rather than an operator one, and it is here
  // because raising it freezes settlement of the job -- the same money-stopping consequence as a
  // resolution, and one a worker's income can be parked behind for as long as nobody looks at it.
  | "DISPUTE_APPEAL_RAISE"
  // REM-121: the appeal decided. An OVERTURN WITHDRAWS a resolution, so this is the record that a
  // decision which had released or refunded money no longer stands.
  | "DISPUTE_APPEAL_DECIDE"
  // Requirement 48: a safety restriction was appealed, or an appeal against one was decided.
  //
  // DECIDE is the operator action and shares the dispute-appeal shape, but it is a separate value because the
  // two are governed by different modules and narrower capabilities (`appeal.decide` versus `dispute.decide`).
  // Folding them together would make "which appeals did this officer decide" unanswerable across the pipelines.
  | "SAFETY_APPEAL_DECIDE"
  // SAFETY-014: the final decision on an account recovery. Its own action rather than reusing
  // DATA_ACCESS, because a recovery changes who controls an account and the audit must name that act.
  | "RECOVERY_DECIDE"
  // GAP-010: a decision on a professional licence. Its own value rather than reusing
  // VERIFICATION_REVIEW, because this decides whether a person may EARN IN A TRADE -- which is a
  // different act from approving a KYC document, and folding them would make "which licences were
  // refused, and why" unanswerable.
  | "TRADE_LICENCE_DECIDE"
  // Requirement 49: an announcement was published, or withdrawn.
  //
  // Separate values from every other operator action because an announcement is the only act on this
  // platform that addresses an AUDIENCE rather than a person -- and the only one that cannot be recalled
  // from anyone who has already read it. "What did we announce, who said it, and did we take any of it
  // back" has to be answerable from the audit trail alone.
  // Item C: the maintenance switch was pulled or released.
  //
  // Separate from every other operator action because this is the only one that changes what the WHOLE
  // market can do, and because the two halves have different consequences: entering is an outage with a
  // promise attached, and exiting reopens a path that was closed for a reason worth remembering.
  | "MAINTENANCE_ENTERED"
  | "MAINTENANCE_EXITED"
  | "ANNOUNCEMENT_PUBLISHED"
  | "ANNOUNCEMENT_WITHDRAWN"
  // Scenario 3, once it was wired: a worker became incapacitated during a job.
  //
  // A PARTY action rather than an operator one, like DISPUTE_APPEAL_RAISE, and here for the same reason:
  // raising it freezes a resident's escrow and stops the timers on their job. The person who did that may
  // be the resident or the worker, so the record must name them without pretending an administrator acted.
  // "Why did this job stop for two days" is answerable from this row and nothing else.
  | "INCAPACITY_REPORTED"
  // Scenario 8: a report that somebody claimed to be platform staff. Like the incapacity raise, this is a
  // PARTY action rather than an operator one -- it is filed by the person who was targeted -- and it is
  // recorded because a report about a claimed member of staff is a report about the platform itself.
  | "IMPERSONATION_REPORTED";

export interface AdminAuditInput {
  action?: unknown;
  income?: unknown;
  targetUid?: unknown;
  actor?: unknown;
  reason?: unknown;
  before?: unknown;
  after?: unknown;
  capability?: unknown;
}

export function hasAdminClaim(token: unknown): boolean {
  return typeof token === "object" && token !== null && (token as Record<string, unknown>).admin === true;
}

/**
 * Firebase sets this reserved, signed token field only after the current sign-in completed a second
 * factor. An enrollment on the account, a client-side MFA flag, or `sign_in_provider` alone is not proof
 * that this session used MFA.
 */
export function hasMfaSecondFactorClaim(token: unknown): boolean {
  if (typeof token !== "object" || token === null || Array.isArray(token)) return false;
  const firebase = (token as Record<string, unknown>).firebase;
  if (typeof firebase !== "object" || firebase === null || Array.isArray(firebase)) return false;
  const factor = (firebase as Record<string, unknown>).sign_in_second_factor;
  return typeof factor === "string" && factor.trim().length > 0;
}

/**
 * REM-023: the decision half of `getAdminAccess`, exported so it can be tested.
 *
 * Same reason as `dispatchSosIncident`: an `.onCall` handler takes a runtime context that no unit
 * test can fabricate honestly, and this was the one security-relevant callable in the backend with
 * NO test at all — the function it delegates to (`hasAdminClaim`) is tested, but the wrapper that
 * decides between "unauthenticated" and "here is your answer" was not, and that wrapper is what the
 * client's entire operator gate trusts.
 *
 * Returns the answer rather than throwing, so the caller maps it to HttpsError and a test can assert
 * on a value instead of on a thrown runtime error.
 */
/**
 * GAP-006 / F4: what the console may show, and whether the account is on legacy access.
 *
 * The callable used to return `{ admin: boolean }` and nothing else. That is a gate, not an answer to the
 * question the console actually has: a `support_officer` and a `super_admin` both received `true` and both
 * were shown all 27 admin controls, so a restricted operator could press buttons the server would refuse.
 * The client had no way to render "you may read this, not edit it" because the server never said which
 * capabilities it would honour.
 *
 * What it returns now:
 *   - `admin`                  the existing gate, unchanged, so old clients keep working;
 *   - `provisioned`            false means the account holds NO `adminRoles` claim and is resolving to
 *                              LEGACY_ADMIN_ROLES. The console can say so instead of implying the operator
 *                              was deliberately scoped;
 *   - `capabilities`           exactly the capabilities the server will honour for this token, sorted.
 *                              Computed with `capabilitiesFor`, the same table `requireCapability` uses, so
 *                              the client cannot offer an action the server refuses.
 *   - `roles`                  the role names. This is NOT a secret -- the caller is the holder of the
 *                              token, and a client that does not know its own role set cannot render a
 *                              role-appropriate console -- but the milestone asked for no unnecessary
 *                              leakage, so it is the role NAMES only and only for the caller's own token.
 *   - `malformed`              true when the `adminRoles` claim is present but unusable. `admin` stays
 *                              true (it reflects the claim) while `capabilities` is EMPTY, because that is
 *                              what the server will do: `actorFromToken` returns null for such a token, so
 *                              every capability check refuses it. Reporting `admin: true` with an empty
 *                              capability list is the honest answer, and the client shows an error rather
 *                              than a console that fails button by button.
 *
 * Admin access details are returned only after Firebase's signed second-factor claim is present on the
 * current session; the client cannot assert MFA by sending a local flag.
 */
export function evaluateAdminAccess(context: { auth?: { token?: unknown } } | null | undefined):
  | {
      ok: true;
      admin: boolean;
      provisioned: boolean;
      malformed: boolean;
      capabilities: string[];
      roles: string[];
    }
  | { ok: false; code: "unauthenticated" | "failed-precondition"; message: string } {
  if (!context || !context.auth) {
    return { ok: false, code: "unauthenticated", message: "Sign in to check operator access" };
  }
  const token = context.auth.token;
  const admin = hasAdminClaim(token);
  if (!admin) {
    // Not an administrator: the old response shape, plus empty detail. A non-admin must not learn the
    // capability vocabulary from a probe -- the list would tell them what an administrator can do and
    // which roles exist, which is reconnaissance, not a feature.
    return { ok: true, admin: false, provisioned: false, malformed: false, capabilities: [], roles: [] };
  }
  if (!hasMfaSecondFactorClaim(token)) {
    return {
      ok: false,
      code: "failed-precondition",
      message: "A verified Firebase multi-factor sign-in is required for operator access.",
    };
  }

  const declared = readAdminRolesClaim((token as Record<string, unknown> | undefined)?.adminRoles);
  if (declared.kind === "malformed") {
    // The claim is present and unusable. The SERVER refuses this token entirely (`actorFromToken` returns
    // null), so the console must not offer anything. Saying `admin: true, capabilities: []` describes
    // exactly that: the account holds the claim and none of it is honoured.
    return { ok: true, admin: true, provisioned: true, malformed: true, capabilities: [], roles: [] };
  }

  const roles = declared.kind === "absent" ? [...LEGACY_ADMIN_ROLES] : [...declared.roles];
  return {
    ok: true,
    admin: true,
    // `absent` is the pre-migration state. An EMPTY array is absorbed into `absent` by the parser, which
    // is the documented behaviour -- so both report `provisioned: false`, and the console states that the
    // operator is on legacy access rather than pretending a role set was chosen.
    provisioned: declared.kind === "roles",
    malformed: false,
    capabilities: [...capabilitiesFor(roles)].sort(),
    roles: roles.sort(),
  };
}

export const ADMIN_AUDIT_ACTIONS: readonly AdminAuditAction[] = [
  "GRANT",
  "REVOKE",
  "KYC_APPROVE",
  "KYC_REJECT",
  "KYC_RESUBMIT",
  "WORKER_ACTIVATE",
  "WORKER_SUSPEND",
  "WORKER_TRAINING_REVIEW",
  "DISPUTE_RESOLVE",
  "RECONCILIATION_COMPLETE",
  "REVIEW_MODERATION",
  "DATA_CORRECTION",
  "DATA_ACCESS",
  "REFUND",
  "BUG_TRIAGE",
  "SUPPORT_TICKET_ACTION",
  "DISPUTE_APPEAL_RAISE",
  "DISPUTE_APPEAL_DECIDE",
  // THE LIST HAD GONE STALE, and nothing noticed until a new action was used for the first time.
  //
  // `buildAdminAuditRecord` validates against this array, so any action in the TYPE but not in the ARRAY
  // throws at runtime -- inside an audit path, after the decision has already been made. Every one of the
  // five below was already being written by shipped code and each would have thrown the first time it ran:
  // `SAFETY_APPEAL_DECIDE` (Requirement 48), `MAINTENANCE_ENTERED`/`MAINTENANCE_EXITED` (Item C) and
  // `ANNOUNCEMENT_PUBLISHED`/`ANNOUNCEMENT_WITHDRAWN` (Requirement 49).
  //
  // That is a latent defect of exactly the kind this repository's guards exist to catch, found only because
  // adding a sixth action made the test exercise the list. The same review also found that GAP-010 declared
  // `TRADE_LICENCE_DECIDE` in the type and callable but omitted it from this runtime array, so its first audit
  // attempt failed validation. Keep every typed action in this array and exercise new actions through tests.
  "SAFETY_APPEAL_DECIDE",
  "RECOVERY_DECIDE",
  "TRADE_LICENCE_DECIDE",
  "MAINTENANCE_ENTERED",
  "MAINTENANCE_EXITED",
  "ANNOUNCEMENT_PUBLISHED",
  "ANNOUNCEMENT_WITHDRAWN",
  "INCAPACITY_REPORTED",
  "IMPERSONATION_REPORTED",
] as const;

/**
 * Actions where the audit line is useless without a stated reason.
 *
 * `WORKER_ACTIVATE` and `WORKER_SUSPEND` both decide whether a person can be alerted about work --
 * their income. `WORKER_SUSPEND` is the more consequential of the two (it takes an earning worker off
 * the market immediately) and `WORKER_ACTIVATE` is the one that readmits them. An audit row that names
 * the operator and the target but not the reason answers "who" and "what" and leaves the only question
 * a reviewer actually has. This set is what makes the reason non-optional for those two, and
 * `buildAdminAuditRecord` refuses rather than writing a row with a hole in it.
 *
 * Deliberately narrow. Every other action keeps `reason` optional, because requiring one everywhere
 * would push call sites towards padding a placeholder in to satisfy a validator -- an audit trail full
 * of `"—"` is worse than one with an honest absence.
 */
export const ACTIONS_REQUIRING_REASON: readonly AdminAuditAction[] = ["WORKER_ACTIVATE", "WORKER_SUSPEND"];

/**
 * The bound on a stored reason, in characters.
 *
 * Long enough for an operator to explain a suspension ("chargeback reported by two residents, job
 * #4412") and short enough that the field cannot be used as free storage in the audit collection.
 */
export const REASON_MAX_LENGTH = 500;

/** The minimum length a stated reason must have to count as one. Matches the client's rule. */
export const REASON_MIN_LENGTH = 5;

/**
 * Normalise an operator-supplied reason so the stored value is what a reviewer can read.
 *
 * `buildAdminAuditRecord` used to do `input.reason.trim().slice(0, 500)` and nothing else, which left
 * three problems in a field that only humans ever read:
 *
 *   - **Control characters survived.** A reason is typed into a free-text box. A newline, a tab or a
 *     stray NUL is invisible in storage and hostile in a log viewer, and a terminal escape sequence in
 *     an audit line is a way to make it render as something it is not.
 *   - **Runs of whitespace survived**, so a reason could be padded to look like more evidence than it
 *     is, or pushed past the length bound by spaces that carry no meaning.
 *   - **Truncation could split a surrogate pair**, leaving a lone half of an emoji in a document that
 *     must round-trip cleanly to JSON.
 *
 * Returns `""` for anything that is not a non-empty string after normalisation, so the caller decides
 * whether an empty reason is a refusal or an omission.
 */
export function sanitizeReason(input: unknown): string {
  if (typeof input !== "string") return "";
  const withoutFormatChars = input.replace(/\p{Cf}/gu, "");
  const collapsed = withoutFormatChars.replace(/[\s\p{Cc}]+/gu, " ").trim();
  if (collapsed.length <= REASON_MAX_LENGTH) return collapsed;
  // Cut at the bound, then step back one place if the cut split a surrogate pair.
  let cut = collapsed.slice(0, REASON_MAX_LENGTH);
  const lastCode = cut.charCodeAt(cut.length - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) cut = cut.slice(0, -1);
  return cut.trim();
}

/**
 * Whether this action cannot be recorded honestly without a reason.
 *
 * Exported so the callables can refuse BEFORE they write anything, with a message that tells the
 * operator what to do. `buildAdminAuditRecord` enforces the same rule afterwards as a backstop, because
 * a rule that only guards the front door is not a rule.
 */
export function actionRequiresReason(action: AdminAuditAction): boolean {
  return ACTIONS_REQUIRING_REASON.includes(action);
}

export function buildAdminAuditRecord(input: AdminAuditInput, now: number): AdminAuditRecord {
  const action = input.action;
  if (typeof action !== "string" || !ADMIN_AUDIT_ACTIONS.includes(action as AdminAuditAction)) {
    throw new Error(`action must be one of ${ADMIN_AUDIT_ACTIONS.join(", ")}`);
  }
  const targetUid = typeof input.targetUid === "string" ? input.targetUid.trim() : "";
  if (!/^[A-Za-z0-9_-]{6,128}$/.test(targetUid)) {
    throw new Error("targetUid is not a valid Firebase uid");
  }
  // The actor is the whole point of the record, so a missing one is an error rather than an
  // "admin"/"system" placeholder that would defeat the audit.
  const actor = typeof input.actor === "string" ? input.actor.trim() : "";
  if (actor.length < 3) {
    throw new Error("actor is required for the audit trail");
  }
  const record: AdminAuditRecord = { action: action as AdminAuditAction, targetUid, actor, at: now };
  if (input.capability !== undefined) {
    if (typeof input.capability !== "string" || !(ADMIN_CAPABILITIES as readonly string[]).includes(input.capability)) {
      throw new Error("capability must be a declared admin capability");
    }
    record.capability = input.capability as AdminCapability;
  }
  // Claim changes carry the resulting claim; other actions do not fabricate one.
  if (action === "GRANT" || action === "REVOKE") {
    record.claims = { admin: action === "GRANT" };
  }
  const reason = sanitizeReason(input.reason);
  if (actionRequiresReason(action as AdminAuditAction)) {
    // Refused here as well as at the callable: this builder is the single funnel every administrative
    // decision goes through, and `setWorkerActivationStatus` shipped for months writing a reason that
    // could never be supplied. A backstop at the funnel is what makes that unrepeatable -- a later
    // caller of `recordAdminDecision` would otherwise walk straight past the callable's check.
    if (reason.length < REASON_MIN_LENGTH) {
      throw new Error(
        `${action} requires a stated reason of at least ${REASON_MIN_LENGTH} characters; ` +
          "an audit row that does not say why is not an audit of the decision."
      );
    }
    record.reason = reason;
  } else if (reason.length > 0) {
    // Every other action keeps its previous behaviour exactly: a reason is optional, and one that was
    // supplied is normalised and stored. Narrow on purpose -- requiring one everywhere would push call
    // sites to pad in a placeholder, and an audit trail full of placeholders is worse than an honest
    // absence.
    record.reason = reason;
  }
  if (input.before !== undefined) record.before = input.before;
  if (input.after !== undefined) record.after = input.after;
  return record;
}
