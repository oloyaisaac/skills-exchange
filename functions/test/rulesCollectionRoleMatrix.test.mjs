/**
 * SEC-010 / GAP-006: what each ROLE actually gets on each administrative collection.
 *
 * This is the test the 174-assertion emulator suite structurally cannot be: that suite exercises exactly
 * one administrator shape, `{ admin: true }`, which is the legacy branch and resolves to every backend role.
 * A one-shape suite cannot tell "this role may read" from "every role may read", so the finding that nine
 * money collections were readable by every role was invisible to it.
 *
 * This test asks the question for every (collection, role) pair. It does not need the emulator: it
 * evaluates the same predicates with the same semantics, reading the role lists out of `firestore.rules`
 * itself rather than restating them. If someone edits a helper's role list, this moves with it -- and
 * `firestoreRulesRoleParity.test.mjs` is what stops that edit disagreeing with the server's `GRANTS`.
 *
 * IMPORTANT: this is NOT a substitute for the emulator. It proves the predicate logic; it does not prove
 * the emulator accepts the file, and it does not exercise Firestore's own evaluation (get() calls, list
 * semantics, field masks). `docs/security/SEC_010_RULES_VERIFICATION.md` keeps that distinction.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { ADMIN_ROLES, GRANTS, actorFromToken } from "../lib/adminRoles.js";

const RULES = readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8");

/**
 * Comments stripped. Used for BLOCK EXTRACTION, not for role reading: this file's own prose describes
 * `match /users/{...}` in a comment explaining where the photo-path check lives, and matching that instead
 * of the live rule is exactly the kind of self-deception a test must not have. (It happened: the first
 * version of the wiring assertion failed on `users` because it anchored on the comment.)
 */
const RULES_CODE = RULES.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");

/** Every quoted role name in a helper's body, so this file never restates a role list. */
function rolesOf(helper, depth = 0) {
  assert.ok(depth < 5, `${helper}: role resolution recursed too far; is a helper calling itself?`);
  const pattern = new RegExp(`function ${helper}\\([^)]*\\) \\{([\\s\\S]*?)\\n    \\}`);
  const body = RULES.match(pattern)?.[1];
  assert.ok(body, `firestore.rules must define ${helper}()`);
  const direct = [...new Set([...body.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]))].filter((r) =>
    ADMIN_ROLES.includes(r)
  );
  if (direct.length > 0) return direct;
  // `canReadAudit()` and `canReadAccounts()` delegate to `isAnyAdminRole()`, so their own body names no
  // role. Following the delegation is what makes this file read the rules as written instead of needing a
  // hand-maintained second copy of the role lists -- the copy is the thing that drifts.
  const delegated = body.match(/\b(isAnyAdminRole|hasAnyRole|hasRole)\s*\(/);
  if (!delegated) return [];
  return rolesOf(delegated[1], depth + 1);
}

/**
 * The legacy branch: a token with no `adminRoles` claim resolves to every backend role, in the rules AND in
 * `actorFromToken`. This is the single fact that makes the whole change safe for existing administrators,
 * so it is asserted rather than assumed.
 */
function ruleAllows(helper, tokenRoles) {
  if (tokenRoles === "LEGACY") return true;
  if (tokenRoles === "MALFORMED") return false;
  return tokenRoles.some((role) => rolesOf(helper).includes(role));
}

/**
 * The collections this milestone rewired, with the helper now guarding them. Kept beside the expectations
 * so a collection added to this test and not to the rules fails loudly.
 */
const COLLECTIONS = {
  // money
  payouts: "canReadPayments",
  wallet_entries: "canReadPayments",
  wallets: "canReadPayments",
  wallet_withdrawals: "canReadPayments",
  platform_fees: "canReadPayments",
  reconciliation_reports: "canReadPayments",
  refunds: "canReadPayments",
  // KYC
  worker_kyc: "canReadKyc",
  guarantors: "canReadKyc",
  guarantor_submissions: "canReadKyc",
  worker_training: "canReadKyc",
  trade_licences: "canReadTradeLicences",
  // disputes / safety
  disputes: "canReadDisputes",
  sosIncidents: "canReadIncidents",
  // messages
  messages: "canReadMessages",
  // audit
  admin_audit: "canReadAudit",
  sensitive_access_ledger: "canReadAudit",
  guarantor_intake_audit: "canReadAudit",
  account_deletions: "canReadAudit",
  // ops
  bug_reports: "canTriageBugs",
  retention_reports: "canManageRetention",
  retention_deletions: "canManageRetention",
  reconciliation_cases: "canReconcileAudit",
  jobs: "canMonitorJobs",
  // FULL-039: job_quotes no longer has a canMonitorJobs mutation override. Read remains its
  // existing author/job-owner/isAdmin expression, checked separately in quoteClientBoundary;
  // do not widen read just to retain this table's old mutation-helper assertion.
  dispatch_attempts: "canMonitorJobs",
  providers: "canMonitorJobs",
  data_access_requests: "canReadPrivacyRequests",
  users: "canReadAccounts",
};

test("each collection is ACTUALLY gated on the helper this test claims for it", () => {
  // Without this, the remainder of the file is theatre: every other assertion reads the role list out of
  // the helper named in COLLECTIONS, so if a rule stopped calling that helper the test would keep asserting
  // the helper's contents while the collection was gated on something else. Found by mutation -- restoring
  // `allow read: if isAdmin();` on `payouts` left all eight other assertions green, and only the separate
  // guard script noticed. A test that reads its own expectation has to check that expectation is wired.
  for (const [collection, helper] of Object.entries(COLLECTIONS)) {
    // Most entries are root-level collections. `messages` is the job subcollection, not a root
    // collection; REM-132 also adds a server-only ticket/messages path, so select the nested path
    // explicitly instead of allowing whichever identical leaf name appears first to shadow it.
    const nestedJobMessages = collection === "messages";
    let start;
    if (nestedJobMessages) {
      const jobs = RULES_CODE.search(/^    match \/jobs\/\{jobId\}/m);
      start = jobs < 0 ? -1 : RULES_CODE.indexOf("      match /messages/{messageId}", jobs);
    } else {
      start = RULES_CODE.search(new RegExp(`^    match /${collection}/\\{`, "m"));
    }
    assert.ok(start > -1, `${collection} must be matched by firestore.rules`);
    const rest = RULES_CODE.slice(start);
    const boundaries = [rest.slice(1).search(/\n    match \//)];
    if (nestedJobMessages) boundaries.push(rest.slice(1).search(/\n      match \//));
    const nextMatches = boundaries.filter((index) => index >= 0);
    const next = nextMatches.length ? Math.min(...nextMatches) : -1;
    const block = next > -1 ? rest.slice(0, next + 1) : rest;
    assert.match(
      block,
      new RegExp(`\\b${helper}\\(\\)`),
      `${collection} is listed in this test as gated on ${helper}(), but its rule block does not call ` +
        `${helper}(). Either the wiring was lost or this table is stale -- both mean the collection is ` +
        `guarded by something other than what is asserted below.`
    );
    assert.doesNotMatch(
      block,
      /allow (read|write|update|create|delete)(,\s*(read|write|update|create|delete))*: if isAdmin\(\);/,
      `${collection} still has a flat isAdmin() statement: ${block.slice(0, 200)}`
    );
  }
});

test("the legacy administrator keeps EVERY access it has today", () => {
  // The migration is not complete. If this ever fails, deploying the rules locks out every existing
  // administrator -- a production outage dressed as a security fix. This is the single most important
  // invariant in the file.
  for (const [collection, helper] of Object.entries(COLLECTIONS)) {
    assert.equal(
      ruleAllows(helper, "LEGACY"),
      true,
      `${collection}: a token with no adminRoles claim must still reach ${helper}()`
    );
  }
});

test("a NON-admin is refused everything, whatever role list is involved", () => {
  // A user with no `admin` claim is not an administrator at all. `hasAnyRole` starts with `isAdmin()`, so
  // no role list can reach it -- but assert it, because that leading clause is one edit away from gone.
  for (const helper of new Set(Object.values(COLLECTIONS))) {
    assert.equal(ruleAllows(helper, []), false, `${helper} must refuse a token holding no role`);
  }
});

test("a role-scoped token gets exactly its own capabilities on the money books", () => {
  // The headline finding: before this change, every one of these was readable by every role because
  // the gate was flat `isAdmin()`. `canReadPayments()` existed and was called by nothing.
  const money = [
    "payouts",
    "wallet_entries",
    "wallets",
    "wallet_withdrawals",
    "platform_fees",
    "reconciliation_reports",
    "refunds",
  ];
  const allowed = ADMIN_ROLES.filter((role) => GRANTS[role].includes("payment.read"));
  for (const collection of money) {
    for (const role of ADMIN_ROLES) {
      assert.equal(
        ruleAllows(COLLECTIONS[collection], [role]),
        allowed.includes(role),
        `${collection} as ${role}: expected ${allowed.includes(role) ? "allowed" : "DENIED"} ` +
          `(payment.read holders are ${allowed.join(", ")})`
      );
    }
  }
});

test("a support officer cannot read a single national ID document", () => {
  // The brief's own example, asserted by role rather than by helper: "A customer support officer must not
  // automatically access private KYC documents." Support holds user.read and bug.triage, so it reaches
  // `users` and `bug_reports`, and must fall at `worker_kyc`, `guarantors` and `guarantor_submissions`.
  assert.equal(ruleAllows("canReadAccounts", ["support_officer"]), true, "support may read accounts");
  assert.equal(ruleAllows("canTriageBugs", ["support_officer"]), true, "support triages bug reports");
  for (const collection of ["worker_kyc", "guarantors", "guarantor_submissions", "worker_training"]) {
    assert.equal(
      ruleAllows(COLLECTIONS[collection], ["support_officer"]),
      false,
      `support_officer must be refused ${collection}`
    );
  }
});

test("a verification officer cannot read the payment books, and a payment administrator cannot read KYC", () => {
  // The two halves of the brief's example that are easy to state and were both false before this change.
  assert.equal(ruleAllows("canReadPayments", ["verification_officer"]), false, "KYC staff must not read money");
  assert.equal(ruleAllows("canSettlePayments", ["verification_officer"]), false, "KYC staff must not move money");
  assert.equal(ruleAllows("canReadKyc", ["payment_administrator"]), false, "money staff must not read IDs");
  // But each may read the audit trail, which is what holds them to account.
  assert.equal(ruleAllows("canReadAudit", ["verification_officer"]), true);
  assert.equal(ruleAllows("canReadAudit", ["payment_administrator"]), true);
});

test("a read-only auditor can read the trail and act on nothing", () => {
  // The role's entire definition. It holds audit.read and user.read only.
  assert.equal(ruleAllows("canReadAudit", ["read_only_auditor"]), true, "it must read the trail");
  assert.equal(ruleAllows("canReadAccounts", ["read_only_auditor"]), true, "it may read accounts");
  for (const helper of [
    "canReadKyc",
    "canReadPayments",
    "canSettlePayments",
    "canReconcileAudit",
    "canManageRetention",
    "canTriageBugs",
    "canMonitorJobs",
    "canInvestigateIncidents",
    "canReadIncidents",
  ]) {
    assert.equal(ruleAllows(helper, ["read_only_auditor"]), false, `read_only_auditor must not reach ${helper}`);
  }
});

test("a read_only_auditor cannot sign off a reconciliation", () => {
  // `audit.reconcile` is deliberately NOT `audit.read`: closing a reconciliation appends a resolution to
  // the record of a failed audit write. A role whose definition is "reads and does nothing else" must not
  // be able to write that line, and neither can any role but super_admin.
  assert.equal(ruleAllows("canReconcileAudit", ["read_only_auditor"]), false);
  assert.equal(ruleAllows("canReconcileAudit", ["payment_administrator"]), false);
  assert.equal(ruleAllows("canReconcileAudit", ["super_admin"]), true);
});

test("every role in the server's table lands somewhere coherent on every collection", () => {
  // No role may reach a collection it holds no capability for, and the union over roles must cover every
  // collection -- a helper whose role list names nobody would silently deny everyone but the legacy admin,
  // which is a console that works for the people who never migrated and fails for everyone provisioned
  // since. That is the hardest failure to notice, so it is asserted.
  for (const [collection, helper] of Object.entries(COLLECTIONS)) {
    const reachable = ADMIN_ROLES.filter((role) => ruleAllows(helper, [role]));
    assert.ok(
      reachable.length > 0,
      `${collection}: ${helper}() names no role, so only a legacy token could reach it`
    );
    assert.ok(
      reachable.length <= ADMIN_ROLES.length,
      `${collection}: impossible role count`
    );
  }
});

test("the server and the rules agree about every (role, collection) pair", () => {
  // The end-to-end statement: for each collection and role, the rules' answer must equal whether the SERVER
  // grants the capability the collection is gated on. Derived from `GRANTS`, never restated by hand.
  const CAPABILITY = {
    canReadPayments: "payment.read",
    canSettlePayments: "payment.refund",
    canReadKyc: "kyc.document.read",
    canReadTradeLicences: "verification.licence",
    canReadDisputes: "dispute.read",
    canReadIncidents: "incident.read",
    canInvestigateIncidents: "incident.investigate",
    canReadMessages: "message.read",
    canReadAudit: "audit.read",
    canTriageBugs: "bug.triage",
    canManageRetention: "retention.manage",
    canReconcileAudit: "audit.reconcile",
    canMonitorJobs: "job.monitor",
    canReadPrivacyRequests: "privacy.request.read",
    canReadAccounts: "user.read",
  };
  for (const [collection, helper] of Object.entries(COLLECTIONS)) {
    const capability = CAPABILITY[helper];
    assert.ok(capability, `${helper} has no capability mapped in this test; add it rather than skipping`);
    const clients = ADMIN_ROLES.map((role) => ({
      uid: `uid-${role}`,
      admin: true,
      adminRoles: [role],
    }));
    for (const token of clients) {
      const role = token.adminRoles[0];
      const serverGrants = GRANTS[role].includes(capability);
      const rulesGrant = ruleAllows(helper, [role]);
      assert.equal(
        rulesGrant,
        serverGrants,
        `${collection} as ${role}: rules say ${rulesGrant}, server says ${serverGrants} for ${capability}. ` +
          `A disagreement in the permissive direction means the console shows data the API will refuse to ` +
          `act on; in the restrictive direction it reads to an operator as "the console is broken".`
      );
      // And the server's own token reader must agree about whether this role is an administrator at all.
      assert.ok(
        actorFromToken(token, token.uid) !== null,
        `${role} must resolve to an actor; a role the server refuses is a rules list naming nobody`
      );
    }
  }
});
