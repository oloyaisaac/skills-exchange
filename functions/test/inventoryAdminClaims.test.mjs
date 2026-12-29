/**
 * The inventory tool must not disagree with the server it inventories.
 *
 * `scripts/inventory-admin-claims.cjs` re-implements the three-case `adminRoles` model so it can run
 * standalone with no build step. Re-implementing a decision is how the milestone's own rules inversion
 * happened (`adminRoles: []` read as a denial when the server reads it as the legacy grant), so the
 * duplication is checked here against the REAL compiled server module rather than trusted.
 *
 * If this fails, the inventory would mis-report who holds what -- and an operator reading "scoped" for an
 * account the server treats as a super user is exactly the mistake this milestone exists to prevent.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

import { actorFromToken } from "../lib/adminRoles.js";

const require = createRequire(import.meta.url);
const { classify } = require("../../scripts/inventory-admin-claims.cjs");

/** Claim shapes covering every branch of `readAdminRolesClaim`, including the ones that bit us. */
const SHAPES = [
  {},
  { admin: false },
  { admin: true },
  { admin: true, adminRoles: [] },              // the inversion: legacy grant, NOT a denial
  { admin: true, adminRoles: ["support_officer"] },
  { admin: true, adminRoles: ["super_admin"] },
  { admin: true, adminRoles: ["super_admin", "support_officer"] },
  { admin: true, adminRoles: ["operations_manager"] },
  { admin: true, adminRoles: ["cto"] },          // unknown role
  { admin: true, adminRoles: "x" },              // not a list
  { admin: true, adminRoles: null },
  { admin: true, adminRoles: ["support_officer", "support_officer"] },
  { admin: true, adminRoles: [42] },
];

test("the inventory's resolved roles equal what the server resolves, for every claim shape", () => {
  for (const claims of SHAPES) {
    const mine = classify(claims).resolved.slice().sort();
    const actor = actorFromToken({ ...claims }, "uid-1");
    const server = actor ? [...actor.roles].sort() : [];
    assert.deepEqual(
      mine,
      server,
      `inventory and server disagree for ${JSON.stringify(claims)}: ` +
        `inventory says ${mine.length} role(s) [${mine.join(",")}], server says ${server.length} [${server.join(",")}]`
    );
  }
});

test("an empty adminRoles list is the LEGACY grant in the inventory, not a denial", () => {
  // Stated on its own because it is the exact defect the rules had: the tool must not repeat it.
  const result = classify({ admin: true, adminRoles: [] });
  assert.equal(result.risk, "legacy");
  assert.equal(result.resolved.length, 8, "an empty list grants every backend role, as the server does");
});

test("a malformed claim resolves to NO capability, and is flagged rather than silently empty", () => {
  for (const bad of ["x", null, ["cto"], [42], ["support_officer", "support_officer"]]) {
    const result = classify({ admin: true, adminRoles: bad });
    assert.equal(result.risk, "malformed", `${JSON.stringify(bad)} must be flagged malformed`);
    assert.equal(result.resolved.length, 0, `${JSON.stringify(bad)} must resolve to no capability`);
  }
});

test("an account without the admin claim is not an administrator whatever its roles say", () => {
  const result = classify({ admin: false, adminRoles: ["super_admin"] });
  assert.equal(result.risk, "not-an-admin");
  assert.equal(result.resolved.length, 0);
});
