/** REM-023: admin claim and audit-record rules. */
import test from "node:test";
import assert from "node:assert/strict";

import { hasAdminClaim, hasMfaSecondFactorClaim, buildAdminAuditRecord } from "../lib/admin.js";

test("only a boolean true admin claim grants access", () => {
  assert.equal(hasAdminClaim({ admin: true }), true);
  assert.equal(hasAdminClaim({ admin: "true" }), false);
  assert.equal(hasAdminClaim({ admin: false }), false);
  assert.equal(hasAdminClaim({}), false);
  assert.equal(hasAdminClaim(undefined), false);
});

test("MFA is proven only by a non-empty reserved Firebase sign_in_second_factor claim", () => {
  assert.equal(hasMfaSecondFactorClaim({ firebase: { sign_in_second_factor: "phone" } }), true);
  assert.equal(hasMfaSecondFactorClaim({ firebase: { sign_in_second_factor: "totp" } }), true);
  for (const token of [
    undefined,
    null,
    [],
    { firebase: { sign_in_provider: "password" } },
    { firebase: { sign_in_second_factor: "" } },
    { firebase: { sign_in_second_factor: "   " } },
    { firebase: { sign_in_second_factor: true } },
    { firebase: { sign_in_second_factor: ["phone"] } },
    { firebase: "phone" },
    { sign_in_second_factor: "phone" },
  ]) {
    assert.equal(hasMfaSecondFactorClaim(token), false, `must reject ${JSON.stringify(token)}`);
  }
});

test("audit records bind action, target, actor and resulting claim", () => {
  assert.deepEqual(
    buildAdminAuditRecord({ action: "GRANT", targetUid: "uid_123456", actor: "ops@example.com" }, 42),
    {
      action: "GRANT",
      targetUid: "uid_123456",
      actor: "ops@example.com",
      at: 42,
      claims: { admin: true },
    }
  );
  assert.equal(
    buildAdminAuditRecord({ action: "REVOKE", targetUid: "uid_123456", actor: "ops" }, 42).claims.admin,
    false
  );
});

test("a role-gated audit records only a declared server capability", () => {
  const record = buildAdminAuditRecord({
    action: "SAFETY_APPEAL_DECIDE",
    targetUid: "uid_123456",
    actor: "investigator_uid",
    reason: "reviewed evidence and upheld the decision",
    capability: "appeal.decide",
  }, 42);
  assert.equal(record.capability, "appeal.decide");
  assert.throws(() => buildAdminAuditRecord({
    action: "SAFETY_APPEAL_DECIDE",
    targetUid: "uid_123456",
    actor: "investigator_uid",
    reason: "reviewed evidence and upheld the decision",
    capability: "appeal.override",
  }, 42), /declared admin capability/);
});

test("malformed provisioning requests are rejected before any write", () => {
  assert.throws(() => buildAdminAuditRecord({ action: "MAKE_ADMIN", targetUid: "uid_123456", actor: "ops" }, 1));
  assert.throws(() => buildAdminAuditRecord({ action: "GRANT", targetUid: "x", actor: "ops" }, 1));
  assert.throws(() => buildAdminAuditRecord({ action: "GRANT", targetUid: "uid_123456", actor: "" }, 1));
});

// AUDIT-R24: the console's own decisions had NO audit trail. Only `scripts/grant-admin.js` wrote to
// `admin_audit`, so a worker could be suspended -- losing the job alerts that are their income -- with
// nothing naming the operator, and KYC approval recorded `reviewedAt` but no `reviewedBy`.
test("every console decision is a recognised audit action", () => {
  for (const action of [
    "KYC_APPROVE",
    "KYC_REJECT",
    "KYC_RESUBMIT",
    "WORKER_ACTIVATE",
    "WORKER_SUSPEND",
    "DISPUTE_RESOLVE",
  ]) {
    const record = buildAdminAuditRecord(
      { action, targetUid: "uid_123456", actor: "operator_uid", reason: "looks fine" },
      42
    );
    assert.equal(record.action, action);
    assert.equal(record.actor, "operator_uid");
    assert.equal(record.reason, "looks fine");
    // A decision about a worker must not fabricate an `admin` claim.
    assert.equal(record.claims, undefined);
  }
});

test("an unknown admin action is refused rather than written", () => {
  assert.throws(
    () => buildAdminAuditRecord({ action: "DELETE_EVERYTHING", targetUid: "uid_123456", actor: "op" }, 42),
    /action must be one of/
  );
});

test("an admin decision with no actor is refused, never recorded as 'admin'", () => {
  for (const actor of [undefined, "", "  ", "ab"]) {
    assert.throws(
      // A reason is supplied so the failure under test is the missing ACTOR, not the missing reason --
      // otherwise this test would pass for the wrong reason once the reason became required.
      () => buildAdminAuditRecord(
        { action: "WORKER_SUSPEND", targetUid: "uid_123456", actor, reason: "safety hold" },
        42
      ),
      /actor is required/
    );
  }
});

test("an audit record captures what changed, so a suspension can be reviewed later", () => {
  const record = buildAdminAuditRecord(
    {
      action: "WORKER_SUSPEND",
      targetUid: "uid_123456",
      actor: "operator_uid",
      reason: "chargeback reported by two residents",
      before: { isActivated: true },
      after: { isActivated: false },
    },
    42
  );
  assert.deepEqual(record.before, { isActivated: true });
  assert.deepEqual(record.after, { isActivated: false });
  assert.equal(record.reason, "chargeback reported by two residents");
});

test("a reason is bounded so a runaway client cannot write an unbounded field", () => {
  const record = buildAdminAuditRecord(
    { action: "KYC_REJECT", targetUid: "uid_123456", actor: "op_x", reason: "x".repeat(2000) },
    42
  );
  assert.ok(record.reason.length <= 500, `reason was ${record.reason.length} chars`);
});

test("GAP-010 trade-licence decisions are present in the runtime audit vocabulary", () => {
  const record = buildAdminAuditRecord({
    action: "TRADE_LICENCE_DECIDE",
    targetUid: "uid_123456",
    actor: "verification_uid",
    reason: "licence verified",
    before: { trade: "Electrical", status: "PENDING" },
    after: { trade: "Electrical", status: "APPROVED", expiresAt: 0 },
  }, 42);
  assert.equal(record.action, "TRADE_LICENCE_DECIDE");
  assert.deepEqual(record.before, { trade: "Electrical", status: "PENDING" });
  assert.deepEqual(record.after, { trade: "Electrical", status: "APPROVED", expiresAt: 0 });
});

test("REFUND is a recordable action, and the audit cannot invent a claim for it", () => {
  // GAP-004: refundEscrow moved money out of escrow and could not record it, because the action
  // vocabulary had KYC, activation, disputes and reconciliation -- everything except the one operation
  // that decrements a balance.
  const record = buildAdminAuditRecord(
    { action: "REFUND", targetUid: "uid_123456", actor: "ops@example.com", reason: "duplicate charge" },
    42
  );
  assert.equal(record.action, "REFUND");
  assert.equal(record.reason, "duplicate charge");
  // Only GRANT/REVOKE carry a claim. A refund that quietly asserted `{ admin: true }` would turn an
  // audit record into a privilege statement.
  assert.equal(record.claims, undefined);
});

test("REM-132: a support-ticket action is auditable without copying the private message", () => {
  const record = buildAdminAuditRecord({
    action: "SUPPORT_TICKET_ACTION",
    targetUid: "ticket_owner_1",
    actor: "support_uid_1",
    before: { reference: "SUP-261124-222", status: "OPEN" },
    after: { reference: "SUP-261124-222", status: "WAITING_FOR_USER", action: "SET_STATUS" },
  }, 42);
  assert.equal(record.action, "SUPPORT_TICKET_ACTION");
  assert.equal(record.targetUid, "ticket_owner_1");
  assert.deepEqual(record.before, { reference: "SUP-261124-222", status: "OPEN" });
  assert.deepEqual(record.after, { reference: "SUP-261124-222", status: "WAITING_FOR_USER", action: "SET_STATUS" });
  assert.equal("message" in record, false);
});

test("an action outside the vocabulary is refused rather than recorded", () => {
  assert.throws(
    () => buildAdminAuditRecord({ action: "REFUND_MONEY_FAST", targetUid: "uid_123456", actor: "ops" }, 42),
    /action must be one of/,
    "a typo in an action name must fail loudly, not write an unfindable audit row"
  );
});
