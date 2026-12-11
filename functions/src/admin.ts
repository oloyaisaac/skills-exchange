// REM-023: admin-claim provisioning and server-verified operator gating.
//
// The Android client used to flip a local boolean (`isAdminUnlocked = true`) to reveal the admin
// console. That was never an authorization boundary — it still is not; every admin callable checks
// the `admin` custom claim — but it let the UI pretend an unprovisioned device was an operator
// device. The callable below lets the client ask the server whether the signed-in account actually
// holds the claim, and the provisioning script leaves an audit record.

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
}

/**
 * AUDIT-R24: every administrative decision that changes what an account can do.
 *
 * `GRANT`/`REVOKE` are custom-claim provisioning (scripts/grant-admin.js). The rest are the console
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
  // two are governed by different modules and a narrower capability (`incident.investigate`). Folding them
  // together would make "which appeals did this officer decide" unanswerable across the two pipelines.
  | "SAFETY_APPEAL_DECIDE"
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
}

export function hasAdminClaim(token: unknown): boolean {
  return typeof token === "object" && token !== null && (token as Record<string, unknown>).admin === true;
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
export function evaluateAdminAccess(context: { auth?: { token?: unknown } } | null | undefined):
  | { ok: true; admin: boolean }
  | { ok: false; code: "unauthenticated"; message: string } {
  if (!context || !context.auth) {
    return { ok: false, code: "unauthenticated", message: "Sign in to check operator access" };
  }
  // Deliberately returns only the boolean: the client needs a gate, not a claims dump.
  return { ok: true, admin: hasAdminClaim(context.auth.token) };
}

export const ADMIN_AUDIT_ACTIONS: readonly AdminAuditAction[] = [
  "GRANT",
  "REVOKE",
  "KYC_APPROVE",
  "KYC_REJECT",
  "KYC_RESUBMIT",
  "WORKER_ACTIVATE",
  "WORKER_SUSPEND",
  "DISPUTE_RESOLVE",
  "RECONCILIATION_COMPLETE",
  "REVIEW_MODERATION",
  "DATA_CORRECTION",
  "DATA_ACCESS",
  "REFUND",
  "BUG_TRIAGE",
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
  // adding a sixth action made the test exercise the list. The comment stays so the next person adding an
  // action checks BOTH places -- and the test that compares the two is the real fix.
  "SAFETY_APPEAL_DECIDE",
  "MAINTENANCE_ENTERED",
  "MAINTENANCE_EXITED",
  "ANNOUNCEMENT_PUBLISHED",
  "ANNOUNCEMENT_WITHDRAWN",
  "INCAPACITY_REPORTED",
  "IMPERSONATION_REPORTED",
] as const;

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
  // Claim changes carry the resulting claim; other actions do not fabricate one.
  if (action === "GRANT" || action === "REVOKE") {
    record.claims = { admin: action === "GRANT" };
  }
  if (typeof input.reason === "string" && input.reason.trim().length > 0) {
    record.reason = input.reason.trim().slice(0, 500);
  }
  if (input.before !== undefined) record.before = input.before;
  if (input.after !== undefined) record.after = input.after;
  return record;
}
