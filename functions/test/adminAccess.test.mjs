import test from "node:test";
import assert from "node:assert/strict";

import { evaluateAdminAccess } from "../lib/admin.js";

/**
 * REM-023: the server-verified operator gate.
 *
 * This callable decides whether the client unlocks the admin console, and it had no test. The
 * function it delegates to (`hasAdminClaim`) was covered in `admin.test.mjs`, but the wrapper that
 * chooses between "unauthenticated" and "here is your answer" was not — and that wrapper is the only
 * thing standing between a signed-in stranger and an unlocked operator UI.
 *
 * The distinction these tests exist to pin: `hasAdminClaim` requires the claim to be the BOOLEAN
 * `true`. A string `"true"` is not the claim; a truthy object is not the claim. That matters because
 * a custom-claim value that arrives as a string is exactly what a mis-provisioned account looks
 * like, and the fail-closed answer must be "no".
 */

test("an unauthenticated caller is refused, not told they are not an admin", () => {
  // The difference is not cosmetic: "unauthenticated" tells the client to sign in, while
  // `{admin:false}` tells it that this account is signed in and lacks the claim. Returning the
  // latter for a signed-out caller would render an operator console the user cannot use and could
  // not explain.
  for (const context of [null, undefined, {}]) {
    const decision = evaluateAdminAccess(context);
    assert.equal(decision.ok, false);
    assert.equal(decision.code, "unauthenticated");
    assert.match(decision.message, /sign in/i);
  }
});

test("an authenticated caller without the claim is answered 'not an admin'", () => {
  const decision = evaluateAdminAccess({ auth: { token: {} } });
  assert.equal(decision.ok, true);
  assert.equal(decision.admin, false);
});

test("an authenticated administrator without an MFA second-factor claim is refused", () => {
  const decision = evaluateAdminAccess({ auth: { token: { admin: true } } });
  assert.equal(decision.ok, false);
  assert.equal(decision.code, "failed-precondition");
  assert.match(decision.message, /multi-factor/i);
});

test("an authenticated caller with admin:true and verified MFA is answered 'admin'", () => {
  const decision = evaluateAdminAccess({
    auth: { token: { admin: true, firebase: { sign_in_second_factor: "totp" } } },
  });
  assert.equal(decision.ok, true);
  assert.equal(decision.admin, true);
});

test("the claim must be the boolean true — a lookalike never unlocks the console", () => {
  // Every one of these is truthy or truthy-adjacent in JavaScript, and every one must be refused.
  // A provisioning script that writes "true", 1, or {admin: true} as a string produces an account
  // that LOOKS privileged to a careless check and is not privileged in the rules.
  for (const token of [
    { admin: "true" },
    { admin: 1 },
    { admin: {} },
    { admin: [true] },
    { admin: false },
    { admin: null },
    { admin: undefined },
    {},
  ]) {
    const decision = evaluateAdminAccess({ auth: { token } });
    assert.equal(decision.ok, true, `token ${JSON.stringify(token)} must still be answered`);
    assert.equal(decision.admin, false, `token ${JSON.stringify(token)} must NOT be treated as admin`);
  }
});

test("the answer carries no claims dump, only the administration claims", () => {
  // The client needs a gate and what it may render, not an introspection API. A response that echoed the
  // token would hand every signed-in user a readable copy of any future claim added to it.
  //
  // GAP-006 widened this from `{ok, admin}` to report effective capabilities, because a support_officer
  // and a super_admin both received `admin: true` and the console showed both every control. The
  // no-leak property is unchanged and is what this asserts: `email` and `role` never appear, and the
  // key set is exactly the five the contract names.
  const decision = evaluateAdminAccess({
    auth: { token: {
      admin: true,
      email: "ops@example.com",
      role: "superuser",
      firebase: { sign_in_second_factor: "phone" },
    } },
  });
  assert.deepEqual(Object.keys(decision).sort(), ["admin", "capabilities", "malformed", "ok", "provisioned", "roles"]);
  const serialised = JSON.stringify(decision);
  assert.equal(serialised.includes("ops@example.com"), false, "the email must not be echoed");
  assert.equal(serialised.includes("superuser"), false, "an unrelated claim must not be echoed");
  // A legacy token (no adminRoles) holds every backend role. The dashboard separately rejects this state.
  assert.equal(decision.provisioned, false);
  assert.equal(decision.roles.length, 8);
});
