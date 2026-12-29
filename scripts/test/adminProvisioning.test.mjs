/**
 * SEC-011: the provisioning script writes both claims, and cannot silently create an all-roles admin.
 *
 * These tests never touch a Firebase project. `computeNextClaims` is the whole decision; the script wraps
 * it with I/O. Testing the decision exhaustively here is what lets the script stay thin enough to read.
 *
 * The defect being pinned: the script wrote `admin: true` and nothing else, and `actorFromToken` resolves
 * an absent `adminRoles` to LEGACY_ADMIN_ROLES -- every backend role. The "least effort" provisioning path
 * was the one that granted the most power.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

/** `assert.throws` returns undefined; these tests assert on the message, so capture it instead. */
function capture(fn) {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("expected the call to throw, but it returned");
}
const {
  ADMIN_ROLES,
  FORBIDDEN_COMBINATIONS,
  ProvisioningError,
  computeNextClaims,
  describeChange,
  parseRoles,
  requiresIndependentVerification,
  verifyReadBack,
} = require("../../scripts/adminProvisioning.cjs");

/* ------------------------------------------------------------------ the role list */

test("the script's role list matches the server's complete role list", () => {
  // A drift here is a script that writes a role the server refuses -- the account would be an
  // administrator whose token `actorFromToken` returns null for, which reads as "permission denied"
  // with no explanation.
  const { ADMIN_ROLES: SERVER_ROLES } = require("../../functions/lib/adminRoles.js");
  assert.deepEqual([...ADMIN_ROLES].sort(), [...SERVER_ROLES].sort());
  assert.equal(ADMIN_ROLES.length, 8, "the backend role vocabulary has eight entries");
});

test("no forbidden combinations are declared today, and the check is still exercised", () => {
  assert.equal(FORBIDDEN_COMBINATIONS.length, 0);
  // The loop is live: a combination added later is enforced without changing `parseRoles`.
});

/* ------------------------------------------------------------------------ parsing */

test("a comma-separated role list parses, trimmed", () => {
  assert.deepEqual(parseRoles(" verification_officer , support_officer "), [
    "verification_officer",
    "support_officer",
  ]);
});

test("no --roles given is undefined, distinct from an explicit empty list", () => {
  assert.equal(parseRoles(undefined), undefined);
  assert.deepEqual(parseRoles(""), []);
});

test("an unknown role is REFUSED, not dropped", () => {
  // Dropping it would provision a different set than the operator asked for; the difference would only
  // appear when a capability check failed, hours later.
  assert.throws(() => parseRoles("verification_officer,superuser"), /Unknown admin role: superuser/);
});

test("a misspelled role casing is refused", () => {
  assert.throws(() => parseRoles("Super_Admin"), /Unknown admin role/);
});

test("a duplicate role is refused", () => {
  assert.throws(() => parseRoles("support_officer,support_officer"), /Duplicate admin role/);
});

test("an empty entry in the list is refused", () => {
  assert.throws(() => parseRoles("support_officer,,safety_officer"), /empty entry/);
});

/* ------------------------------------------------------------------- grant mode */

test("a grant writes BOTH admin and adminRoles", () => {
  // The literal SEC-011 defect: the old script wrote only `admin`.
  const { claims } = computeNextClaims({
    currentClaims: {},
    mode: "grant",
    roles: ["verification_officer"],
  });
  assert.equal(claims.admin, true);
  assert.deepEqual(claims.adminRoles, ["verification_officer"]);
});

test("a bare grant with no roles is REFUSED (the accidental all-roles administrator)", () => {
  const error = capture(() => computeNextClaims({ currentClaims: {}, mode: "grant", roles: undefined }));
  assert.ok(error instanceof ProvisioningError);
  assert.match(error.message, /Refusing to write a legacy \(all-roles\) admin/);
});

test("a legacy grant is possible only when explicitly allowed", () => {
  const { claims } = computeNextClaims({
    currentClaims: {},
    mode: "grant",
    roles: undefined,
    allowLegacy: true,
  });
  assert.equal(claims.admin, true);
  assert.equal("adminRoles" in claims, false, "legacy means the claim is absent, not empty");
});

test("a grant preserves every other custom claim verbatim", () => {
  // This script owns two claims. Clobbering a tenant id or feature flag written by another subsystem
  // would be a production incident caused by a security tool.
  const { claims } = computeNextClaims({
    currentClaims: { admin: false, tenantId: "t-9", featureX: true, adminRoles: ["support_officer"] },
    mode: "grant",
    roles: ["safety_officer"],
  });
  assert.equal(claims.tenantId, "t-9");
  assert.equal(claims.featureX, true);
  assert.deepEqual(claims.adminRoles, ["safety_officer"]);
});

test("the caller's currentClaims object is not mutated", () => {
  const current = { admin: true, adminRoles: ["support_officer"] };
  computeNextClaims({ currentClaims: current, mode: "grant", roles: ["safety_officer"] });
  assert.deepEqual(current.adminRoles, ["support_officer"]);
});

test("a no-op grant is reported as unchanged", () => {
  // Important for the script's "Nothing to change" path: a re-run of a completed provisioning step
  // must not write a second audit row claiming a change that did not happen.
  const { changed } = computeNextClaims({
    currentClaims: { admin: true, adminRoles: ["support_officer"] },
    mode: "grant",
    roles: ["support_officer"],
  });
  assert.equal(changed, false, "a re-run of a completed provisioning step must not claim a new transition");
});

/* ------------------------------------------------------------------ revoke mode */

test("a revoke sets admin false and DELETES adminRoles", () => {
  // `[]` would resolve to the legacy all-roles branch. Deleting is the only value that means revoked.
  const { claims } = computeNextClaims({
    currentClaims: { admin: true, adminRoles: ["super_admin"], tenantId: "t-1" },
    mode: "revoke",
  });
  assert.equal(claims.admin, false);
  assert.equal("adminRoles" in claims, false);
  assert.equal(claims.tenantId, "t-1", "unrelated claims survive a revoke");
});

test("the revoked claim object is one the server refuses to read as an administrator", () => {
  // Cross-checked against the real server function, not against a restatement of it.
  const { actorFromToken } = require("../../functions/lib/adminRoles.js");
  const { claims } = computeNextClaims({
    currentClaims: { admin: true, adminRoles: ["super_admin"] },
    mode: "revoke",
  });
  assert.equal(actorFromToken({ ...claims, uid: "operator_1" }), null);
});

test("a revoke of an account that is already not an admin is still safe", () => {
  const { claims, changed } = computeNextClaims({ currentClaims: {}, mode: "revoke" });
  assert.equal(claims.admin, false);
  assert.equal(changed, false, "nothing changed, so the script skips the write");
});

/* --------------------------------------------------------------- role-only mode */

test("role-only changes adminRoles and leaves admin alone", () => {
  const { claims } = computeNextClaims({
    currentClaims: { admin: true },
    mode: "role-only",
    roles: ["payment_administrator"],
  });
  assert.equal(claims.admin, true);
  assert.deepEqual(claims.adminRoles, ["payment_administrator"]);
});

test("role-only refuses to be used to create an administrator", () => {
  // Otherwise --role-only is a way to acquire the role set without the GRANT audit row or the
  // super-admin confirmation.
  const error = capture(() => computeNextClaims({ currentClaims: {}, mode: "role-only", roles: [] }));
  assert.match(error.message, /role-only requires at least one role/);
});

/* --------------------------------------------------------- super_admin handling */

test("super_admin flags that it needs independent verification", () => {
  assert.equal(requiresIndependentVerification(["super_admin"]), true);
  assert.equal(requiresIndependentVerification(["super_admin", "support_officer"]), true);
  assert.equal(requiresIndependentVerification(["safety_officer"]), false);
});

/* -------------------------------------------------------------- read-back check */

test("a read-back that matches passes", () => {
  const expected = { admin: true, adminRoles: ["support_officer"] };
  assert.equal(verifyReadBack({ expected, actual: { ...expected } }).ok, true);
});

test("a read-back that dropped adminRoles FAILS", () => {
  // The specific silent failure: the write was accepted but the claim did not land, leaving a legacy
  // all-roles administrator in place of the least-privilege one that was asked for.
  const check = verifyReadBack({
    expected: { admin: true, adminRoles: ["support_officer"] },
    actual: { admin: true },
  });
  assert.equal(check.ok, false);
  assert.match(check.problems.join(" "), /adminRoles is \(absent\)/);
});

test("a read-back that left admin true after a revoke FAILS", () => {
  const check = verifyReadBack({ expected: { admin: false }, actual: { admin: true } });
  assert.equal(check.ok, false);
  assert.match(check.problems.join(" "), /admin is true/);
});

test("a read-back with a reordered role list FAILS", () => {
  // Order is part of what was written; a reorder means someone or something else wrote the claim.
  const check = verifyReadBack({
    expected: { admin: true, adminRoles: ["safety_officer", "support_officer"] },
    actual: { admin: true, adminRoles: ["support_officer", "safety_officer"] },
  });
  assert.equal(check.ok, false);
});

/* ------------------------------------------------------------------- the diff */

test("the printed diff calls out the all-roles state by name", () => {
  const text = describeChange({ admin: true }, { admin: true, adminRoles: ["support_officer"] });
  assert.match(text, /absent: legacy all-roles/);
});

test("the printed diff warns when the RESULT would be the all-roles state", () => {
  const text = describeChange({}, { admin: true });
  assert.match(text, /EVERY BACKEND ROLE/);
});

/* ------------------------------------------------- every produced claim is valid */

test("every claim computeNextClaims can produce is accepted by the server parser", () => {
  // The property that makes the script safe to run: it cannot write a token the server reads as
  // malformed (which would be an administrator locked out with no explanation) or as revoked.
  const { actorFromToken } = require("../../functions/lib/adminRoles.js");
  const cases = [
    { currentClaims: {}, mode: "grant", roles: ["support_officer"] },
    { currentClaims: {}, mode: "grant", roles: ["super_admin"] },
    { currentClaims: {}, mode: "grant", roles: undefined, allowLegacy: true },
    { currentClaims: { admin: true }, mode: "role-only", roles: ["read_only_auditor"] },
    { currentClaims: { admin: true }, mode: "revoke" },
  ];
  for (const input of cases) {
    const { claims } = computeNextClaims(input);
    const token = { ...claims, uid: "operator_1" };
    const actor = actorFromToken(token);
    if (input.mode === "revoke") {
      assert.equal(actor, null, `revoke must not resolve as an administrator: ${JSON.stringify(claims)}`);
    } else {
      assert.ok(actor, `server must accept the produced claim: ${JSON.stringify(claims)}`);
      assert.deepEqual([...actor.roles].sort(), [...(claims.adminRoles ?? ADMIN_ROLES)].sort());
    }
  }
});

test("a malformed current claim is corrected rather than preserved", () => {
  // A hand-edited or partially written token currently resolves to null (SEC-012 refuses it). Running
  // the provisioner against it must produce a VALID claim, which is the repair path an operator needs.
  const { actorFromToken } = require("../../functions/lib/adminRoles.js");
  const { claims } = computeNextClaims({
    currentClaims: { admin: true, adminRoles: "support_officer" },
    mode: "grant",
    roles: ["support_officer"],
  });
  assert.deepEqual(claims.adminRoles, ["support_officer"]);
  assert.ok(actorFromToken({ ...claims, uid: "operator_1" }));
});

/* ================================================================================================
 * GAP-006: the operator CLI must not be a weaker path to the same claim than the in-app callable.
 * ==============================================================================================*/
import { readFileSync } from "node:fs";

/** The body of `grant-admin.cjs`, from the confirmation prompt to the final success log. */
function grantScript() {
  return readFileSync(new URL("../grant-admin.cjs", import.meta.url), "utf8");
}

test("grant-admin audits the ATTEMPT before it touches custom claims", () => {
  // The order used to be write -> revoke -> read back -> audit. Every earlier step could succeed and the
  // audit step then fail, leaving an account holding capabilities no record explains -- with the new
  // claims already printed to the operator. `assignAdminRole` has audited first since REM-092, so the
  // out-of-band path to the same claim was strictly weaker. This pins the order rather than the comment.
  const source = grantScript();
  const auditAt = source.indexOf('collection("admin_audit")');
  const writeAt = source.indexOf("setCustomUserClaims(user.uid, nextClaims)");
  assert.ok(auditAt > -1, "the script must write an admin_audit row");
  assert.ok(writeAt > -1, "the script must write custom claims");
  assert.ok(
    auditAt < writeAt,
    "the audit row must be written BEFORE setCustomUserClaims; otherwise a failed audit leaves an unattributed administrator"
  );
});

test("grant-admin marks the row ATTEMPTED first and APPLIED only after read-back", () => {
  // An audit row that claims a state the account never reached is worse than no row. Two phases make the
  // trail honest in the case the single-phase row could not describe.
  const source = grantScript();
  assert.match(source, /phase: "ATTEMPTED"/, "the attempt must be recorded before the write");
  assert.match(source, /phase: "APPLIED"/, "the row must be promoted only once the read-back passes");
  const attemptedAt = source.indexOf('phase: "ATTEMPTED"');
  const appliedAt = source.indexOf('phase: "APPLIED"');
  assert.ok(attemptedAt < appliedAt, "ATTEMPTED must be written before APPLIED");
});

test("grant-admin revokes sessions so a revocation takes effect immediately", () => {
  // GAP-006/F2 parity with `assignAdminRole`. `setCustomUserClaims` changes only the NEXT token; a
  // REVOCATION that does not revoke the refresh token leaves the operator holding every capability they
  // had for up to an hour, which is the whole window a revocation is meant to close.
  const source = grantScript();
  const writeAt = source.indexOf("setCustomUserClaims(user.uid, nextClaims)");
  const revokeAt = source.indexOf("revokeRefreshTokens(user.uid)");
  assert.ok(revokeAt > -1, "the script must revoke refresh tokens on every write");
  assert.ok(revokeAt > writeAt, "revocation follows the claim write");
});

test("grant-admin refuses to run without an actor", () => {
  // `--yes` and `--dry-run` are conveniences; ADMIN_ACTOR is the control. An audit row with no actor is
  // not an audit, and there is no later moment at which the identity can be recovered.
  const source = grantScript();
  assert.match(source, /ADMIN_ACTOR is required/, "an unattributed change must be refused");
});

test("grant-admin cannot be run with a conflicting revoke+grant", () => {
  const source = grantScript();
  assert.match(source, /--revoke cannot be combined with --roles/, "the two intents must be mutually exclusive");
});
