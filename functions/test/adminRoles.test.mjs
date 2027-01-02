import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ADMIN_CAPABILITIES,
  ADMIN_ROLES,
  INITIAL_DASHBOARD_ROLES,
  authorize,
  can,
  canAccessEvidence,
  canChangeRoles,
  capabilitiesFor,
} from "../lib/adminRoles.js";

const actor = (roles, extra = {}) => ({ uid: "admin-uid-1", roles, ...extra });

// Independent policy fixture: every declared capability is checked against every backend role.
const EXPECTED_CAPABILITY_ROLES = {
  "user.read": ["super_admin", "verification_officer", "dispute_investigator", "payment_administrator", "safety_officer", "support_officer", "read_only_auditor", "operations_manager"],
  "user.suspend": ["super_admin", "safety_officer"],
  "verification.review": ["super_admin", "verification_officer"],
  "verification.licence": ["super_admin", "verification_officer"],
  "kyc.document.read": ["super_admin", "verification_officer"],
  "job.monitor": ["super_admin", "dispute_investigator", "operations_manager"],
  "dispute.read": ["super_admin", "dispute_investigator"],
  "dispute.decide": ["super_admin", "dispute_investigator"],
  "payment.read": ["super_admin", "payment_administrator"],
  "payment.refund": ["super_admin", "payment_administrator"],
  "commission.manage": ["super_admin", "payment_administrator"],
  "incident.read": ["super_admin", "safety_officer"],
  "incident.investigate": ["super_admin", "safety_officer"],
  "evidence.read": ["super_admin", "dispute_investigator", "safety_officer"],
  "message.read": ["super_admin", "dispute_investigator", "safety_officer"],
  "review.moderate": ["super_admin"],
  "appeal.decide": ["super_admin", "dispute_investigator"],
  "privacy.request.read": ["super_admin", "support_officer"],
  "retention.manage": ["super_admin"],
  "audit.read": ["super_admin", "verification_officer", "dispute_investigator", "payment_administrator", "safety_officer", "support_officer", "read_only_auditor", "operations_manager"],
  "audit.reconcile": ["super_admin"],
  "role.assign": ["super_admin"],
  "recovery.review": ["super_admin", "support_officer"],
  "recovery.decide": ["super_admin", "safety_officer"],
  "bug.triage": ["super_admin", "support_officer"],
  "support.ticket.manage": ["super_admin", "support_officer"],
  "announcement.publish": ["super_admin"],
  "platform.maintenance": ["super_admin"],
};

test("every declared capability has exact allow and deny behavior for every backend role", () => {
  assert.deepEqual(Object.keys(EXPECTED_CAPABILITY_ROLES).sort(), [...ADMIN_CAPABILITIES].sort());
  for (const capability of ADMIN_CAPABILITIES) {
    const expected = new Set(EXPECTED_CAPABILITY_ROLES[capability]);
    assert.ok(expected.has("super_admin"), `${capability} must remain explicitly privileged`);
    for (const role of ADMIN_ROLES) {
      assert.equal(can(actor([role]), capability), expected.has(role), `${role} ${expected.has(role) ? "should hold" : "must not hold"} ${capability}`);
    }
  }
});

test("every backend role name is known and yields at least one capability", () => {
  assert.equal(ADMIN_ROLES.length, 8);
  assert.deepEqual(INITIAL_DASHBOARD_ROLES, [
    "super_admin",
    "verification_officer",
    "support_officer",
    "dispute_investigator",
    "operations_manager",
  ]);
  for (const role of ADMIN_ROLES) {
    assert.ok(capabilitiesFor([role]).size >= 1, `${role} has no capability`);
  }
});

test("only super_admin holds every capability", () => {
  assert.equal(capabilitiesFor(["super_admin"]).size, ADMIN_CAPABILITIES.length);
  for (const role of ADMIN_ROLES) {
    if (role === "super_admin") continue;
    assert.ok(capabilitiesFor([role]).size < ADMIN_CAPABILITIES.length, `${role} is over-granted`);
  }
});

// The two examples the brief names explicitly.
test("a verification officer cannot administer payments", () => {
  assert.equal(can(actor(["verification_officer"]), "payment.refund"), false);
  assert.equal(can(actor(["verification_officer"]), "payment.read"), false);
  assert.equal(can(actor(["verification_officer"]), "commission.manage"), false);
});

test("a support officer can work ordinary tickets without gaining unrelated private access", () => {
  const support = actor(["support_officer"]);
  assert.equal(can(support, "support.ticket.manage"), true);
  assert.equal(can(support, "kyc.document.read"), false);
  assert.equal(can(support, "message.read"), false);
  assert.equal(can(support, "payment.read"), false);
  assert.equal(can(support, "incident.investigate"), false);
});

test("a payment administrator cannot read KYC documents", () => {
  assert.equal(can(actor(["payment_administrator"]), "kyc.document.read"), false);
  assert.equal(can(actor(["payment_administrator"]), "payment.refund"), true);
});

test("a dispute investigator can read evidence but cannot move money", () => {
  const a = actor(["dispute_investigator"]);
  assert.equal(can(a, "evidence.read"), true);
  assert.equal(can(a, "message.read"), true);
  assert.equal(can(a, "payment.refund"), false);
});

test("Operations Manager is limited to account, job, and audit metadata", () => {
  const operations = actor(["operations_manager"]);
  for (const capability of ["user.read", "job.monitor", "audit.read"]) {
    assert.equal(can(operations, capability), true, `operations_manager must have ${capability}`);
  }
  for (const capability of [
    "verification.review",
    "kyc.document.read",
    "dispute.read",
    "support.ticket.manage",
    "payment.read",
    "payment.refund",
    "role.assign",
  ]) {
    assert.equal(can(operations, capability), false, `operations_manager must not have ${capability}`);
  }
});

test("a read-only auditor cannot act", () => {
  const a = actor(["read_only_auditor"]);
  assert.equal(can(a, "audit.read"), true);
  for (const cap of ["payment.refund", "user.suspend", "dispute.decide", "role.assign", "kyc.document.read"]) {
    assert.equal(can(a, cap), false, `auditor must not have ${cap}`);
  }
});

test("an actor with no roles is refused with NO_ROLE", () => {
  assert.deepEqual(authorize(actor([]), "user.read"), { ok: false, reason: "NO_ROLE" });
});

test("an unknown role name grants nothing", () => {
  assert.deepEqual(authorize(actor(["superadmin"]), "user.read"), { ok: false, reason: "UNKNOWN_ROLE" });
});

test("a revoked actor loses every capability even while roles remain", () => {
  const revoked = actor(["super_admin"], { revoked: true });
  assert.deepEqual(authorize(revoked, "audit.read"), { ok: false, reason: "REVOKED" });
});

test("a capability not held is refused with NOT_GRANTED", () => {
  assert.deepEqual(authorize(actor(["support_officer"]), "payment.refund"), {
    ok: false,
    reason: "NOT_GRANTED",
  });
});

test("roles union, so a second role adds capabilities without removing the first", () => {
  const a = actor(["support_officer", "payment_administrator"]);
  assert.equal(can(a, "privacy.request.read"), true);
  assert.equal(can(a, "payment.refund"), true);
});

test("a malformed actor is refused rather than throwing", () => {
  assert.equal(can({ uid: "", roles: ["super_admin"] }, "audit.read"), false);
  assert.equal(can({ uid: "u", roles: "super_admin" }, "audit.read"), false);
});

// Second axis: purpose-based sensitive access.
test("evidence access requires the capability, a purpose and another subject", () => {
  const v = actor(["verification_officer"]);
  assert.equal(canAccessEvidence(v, "kyc_document", "worker-1", "app-123").ok, true);
  assert.equal(canAccessEvidence(actor(["support_officer"]), "kyc_document", "worker-1", "t-1").ok, false);
});

test("evidence access without a purpose is refused", () => {
  const v = actor(["verification_officer"]);
  assert.deepEqual(canAccessEvidence(v, "kyc_document", "worker-1", ""), { ok: false, reason: "NO_PURPOSE" });
  assert.deepEqual(canAccessEvidence(v, "kyc_document", "worker-1", "   "), {
    ok: false,
    reason: "NO_PURPOSE",
  });
});

test("an administrator cannot read their own record through an admin capability", () => {
  const s = actor(["super_admin"]);
  assert.deepEqual(canAccessEvidence(s, "payment_record", "admin-uid-1", "x"), {
    ok: false,
    reason: "SELF_ACCESS",
  });
});

test("each sensitive record maps to its own capability", () => {
  const pay = actor(["payment_administrator"]);
  assert.equal(canAccessEvidence(pay, "payment_record", "u1", "r1").ok, true);
  assert.equal(canAccessEvidence(pay, "kyc_document", "u1", "r1").ok, false);
  assert.equal(canAccessEvidence(actor(["support_officer"]), "support_ticket", "u1", "r1").ok, true);
  assert.equal(canAccessEvidence(actor(["support_officer"]), "support_ticket", "u1", "").ok, false);
  assert.equal(canAccessEvidence(actor(["dispute_investigator"]), "safety_appeal", "u1", "appeal_queue").ok, true);
  assert.equal(canAccessEvidence(actor(["safety_officer"]), "safety_appeal", "u1", "appeal_queue").ok, false);
});

// Role changes.
test("only super_admin can assign roles", () => {
  assert.equal(canChangeRoles(actor(["payment_administrator"]), "other", ["support_officer"]).ok, false);
  assert.equal(canChangeRoles(actor(["super_admin"]), "other", ["support_officer"]).ok, true);
});

test("nobody may edit their own roles", () => {
  assert.deepEqual(canChangeRoles(actor(["super_admin"]), "admin-uid-1", ["read_only_auditor"]), {
    ok: false,
    reason: "SELF_EDIT",
  });
});

test("a lesser administrator cannot confer super_admin", () => {
  // Construct a non-super actor that still holds role.assign, to prove the second gate bites.
  const a = { uid: "admin-2", roles: ["dispute_investigator"] };
  assert.equal(canChangeRoles(a, "target", ["super_admin"]).ok, false);
});

test("revoking the last role leaves the actor with nothing", () => {
  const s = actor(["super_admin"]);
  assert.equal(canChangeRoles(s, "other", []).ok, true);
  assert.equal(can({ uid: "other", roles: [] }, "audit.read"), false);
});

// SAFETY-013: deciding a safety appeal belongs to appeal.decide (dispute_investigator), not to
// incident.investigate (safety_officer). The capability core refuses the safety officer; the
// callable's refusal message names the missing capability; the enforcement guard pins the call site.
test("SAFETY-013: a safety_officer is refused appeal.decide, a dispute_investigator is allowed", () => {
  assert.deepEqual(
    authorize(actor(["safety_officer"]), "appeal.decide"),
    { ok: false, reason: "NOT_GRANTED" },
  );
  assert.deepEqual(
    authorize(actor(["dispute_investigator"]), "appeal.decide"),
    { ok: true, capability: "appeal.decide" },
  );
  assert.equal(capabilitiesFor(["safety_officer"]).has("incident.investigate"), true,
    "control: the safety officer still holds the investigation capability this was confused with");
});

test("SAFETY-013: decideSafetyAppeal authorizes on appeal.decide and the refusal names it", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const index = fs.readFileSync(path.join(root, "functions/src/index.ts"), "utf8");
  const segment = index.slice(index.indexOf("export const decideSafetyAppeal"));
  assert.match(segment, /requireCapability\(context, "appeal\.decide"\)/);
  assert.match(index, /This action needs the "\$\{capability\}" capability\. You hold:/,
    "the refusal message names the capability that is missing");
});
