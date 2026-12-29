/**
 * SEC-012: the adminRoles claim parser must fail CLOSED.
 *
 * Before this test file, `actorFromToken` computed
 *
 *     const declared = Array.isArray(t.adminRoles) ? t.adminRoles.filter(isString) : [];
 *     const roles    = declared.length > 0 ? declared : LEGACY_ADMIN_ROLES;   // all backend roles
 *
 * so every malformed shape fell into the legacy branch and became a SUPERUSER. That was found by
 * executing the function, not by reading it, and these cases are the ones that were wrong.
 *
 * The distinction under test is ABSENT (pre-migration, fallback is documented and required) versus
 * MALFORMED (a broken writer; refuse).
 */
import test from "node:test";
import assert from "node:assert/strict";

import { actorFromToken, readAdminRolesClaim, ADMIN_ROLES } from "../lib/adminRoles.js";

const tok = (claims) => ({ admin: true, uid: "admin-1", ...claims });

test("an ABSENT claim keeps the legacy fallback: every backend role", () => {
  const actor = actorFromToken(tok({}));
  assert.ok(actor, "a bare admin:true token must still resolve");
  assert.deepEqual([...actor.roles].sort(), [...ADMIN_ROLES].sort());
});

test("an explicitly EMPTY array is still the pre-migration state, not a malformed claim", () => {
  // A revocation writes `admin: false`, so `[]` with `admin: true` cannot arise from the supported
  // writers -- but it is the same *absence* of declared roles, and the migration depends on that
  // branch continuing to work. Refusing it would be a behaviour change disguised as hardening.
  const actor = actorFromToken(tok({ adminRoles: [] }));
  assert.ok(actor);
  assert.equal(actor.roles.length, ADMIN_ROLES.length);
});

test("a VALID role array is honoured exactly, with no legacy widening", () => {
  const actor = actorFromToken(tok({ adminRoles: ["support_officer"] }));
  assert.ok(actor);
  assert.deepEqual(actor.roles, ["support_officer"]);
  assert.equal(actor.roles.length, 1, "a provisioned role must never be widened to every backend role");
});

test("a multi-role array is preserved in order without duplicates", () => {
  const actor = actorFromToken(tok({ adminRoles: ["support_officer", "safety_officer"] }));
  assert.ok(actor);
  assert.deepEqual(actor.roles, ["support_officer", "safety_officer"]);
});

test("MALFORMED shapes are refused, never widened to every backend role", () => {
  // Each of these previously produced an actor holding every capability.
  const malformed = [
    ["a string instead of an array", "support_officer"],
    ["a number", 5],
    ["zero", 0],
    ["true", true],
    ["an object", { role: "support_officer" }],
    ["null", null],
    ["a nested array", [["support_officer"]]],
    ["a number in the array", ["support_officer", 7]],
    ["an object in the array", [{ role: "support_officer" }]],
    ["null in the array", ["support_officer", null]],
    ["an unknown role", ["super_admn"]],
    ["an unknown role mixed with a known one", ["support_officer", "super_admn"]],
    ["a duplicated role", ["support_officer", "support_officer"]],
    ["a role name with different case", ["Support_Officer"]],
    ["an empty-string role", [""]],
  ];
  for (const [label, adminRoles] of malformed) {
    assert.equal(
      actorFromToken(tok({ adminRoles })),
      null,
      `${label} must be refused, not treated as legacy`,
    );
  }
});

test("the parser reports why a claim is malformed, for the operator and for the log", () => {
  assert.equal(readAdminRolesClaim(undefined).kind, "absent");
  assert.equal(readAdminRolesClaim([]).kind, "absent");

  const stringClaim = readAdminRolesClaim("support_officer");
  assert.equal(stringClaim.kind, "malformed");
  assert.match(stringClaim.reason, /must be an array/);

  const nullClaim = readAdminRolesClaim(null);
  assert.equal(nullClaim.kind, "malformed");
  assert.match(nullClaim.reason, /null/);

  const unknown = readAdminRolesClaim(["nope"]);
  assert.equal(unknown.kind, "malformed");
  assert.match(unknown.reason, /unknown role/);

  const dupe = readAdminRolesClaim(["user.read"]);
  assert.equal(dupe.kind, "malformed");

  const dup = readAdminRolesClaim(["safety_officer", "safety_officer"]);
  assert.equal(dup.kind, "malformed");
  assert.match(dup.reason, /more than once/);
});

test("a malformed claim is refused even when the token is otherwise a valid admin", () => {
  // The regression that matters: this exact token used to be a superuser.
  assert.equal(actorFromToken({ admin: true, uid: "u1", adminRoles: "super_admin" }), null);
});

test("a non-admin is refused regardless of a well-formed role claim", () => {
  assert.equal(actorFromToken({ admin: false, uid: "u1", adminRoles: ["super_admin"] }), null);
  assert.equal(actorFromToken({ uid: "u1", adminRoles: ["super_admin"] }), null);
});

test("a revoked admin is refused, and revocation is reported rather than flattened", () => {
  const actor = actorFromToken(tok({ adminRoles: ["super_admin"], adminRevoked: true }));
  assert.ok(actor, "the actor resolves so the refusal can name REVOKED");
  assert.equal(actor.revoked, true);
});
