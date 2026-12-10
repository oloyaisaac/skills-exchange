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
  | "REVIEW_MODERATION";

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
  "REFUND",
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
