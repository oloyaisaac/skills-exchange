/**
 * REM-092: `assignAdminRole` — the callable the role matrix assumed existed.
 *
 * `adminRoles.canChangeRoles` encoded the whole anti-escalation policy (only a `role.assign` holder
 * may change roles, nobody may edit their own, only a super_admin may confer super_admin), was
 * tested, and was called by nothing. There was no callable that changed roles at all: the only way
 * to create an administrator was an operator editing custom claims by hand in the Firebase console,
 * with no audit row and none of those rules enforced.
 *
 * These tests drive the assembled callable. The parts worth pinning at this level are the ones the
 * module tests cannot see: that the gate is `role.assign` and not the flat claim, that validation
 * happens before any write, and that a refused change is attributed (an attempt to escalate is
 * exactly what an insider-threat review wants to find).
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const SUPER = {
  auth: { uid: "super_admin_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "super_admin_1", adminRoles: ["super_admin"] } },
};
const SUPPORT = {
  auth: { uid: "support_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "support_1", adminRoles: ["support_officer"] } },
};
const NOT_ADMIN = { auth: { uid: "worker_1", token: {} } };

const TARGET = "target_admin_9";

function withBackend(seed = {}) {
  const fake = new FakeFirestore(seed);
  return { fake, load: () => loadBackendWithFakeFirestore(fake) };
}

test("a support officer cannot mint administrators", async () => {
  // The gate is `role.assign`, which support_officer does not hold. Without this, the flat `admin`
  // claim would have been enough -- which is the whole defect the module was written to fix.
  const { fake, load } = withBackend();
  const { lib } = await load();
  await assert.rejects(
    () => lib.assignAdminRole.run({ targetUid: TARGET, roles: ["support_officer"], reason: "cover for a shift" }, SUPPORT),
    (error) => {
      assert.match(String(error.message), /role\.assign/);
      return true;
    }
  );
  // Refused, and the attempt is RECORDED as a refusal -- not as a grant. An attempt by a support
  // officer to mint administrators is the single most interesting row an insider-threat review could
  // find, so it is written; what it must NOT be is a `GRANT`, or a `REVOKE` describing roles that
  // were never removed.
  const rows = [...fake.rows("admin_audit").values()];
  assert.equal(rows.length, 1, "a refused attempt is attributed");
  assert.equal(rows[0].action, "REFUSED");
  assert.equal(rows[0].after.refusalReason, "NOT_GRANTED");
  assert.deepEqual(rows[0].after.roles, ["support_officer"], "the roles ATTEMPTED, which is the finding");
});

test("an unauthenticated caller cannot assign roles", async () => {
  const { load } = withBackend();
  const { lib } = await load();
  await assert.rejects(
    () => lib.assignAdminRole.run({ targetUid: TARGET, roles: [], reason: "why not" }, NOT_ADMIN),
    (error) => {
      assert.ok(["permission-denied", "unauthenticated"].includes(String(error.code).replace("functions/", "")));
      return true;
    }
  );
});

test("a super_admin cannot edit their own roles", async () => {
  // Self-promotion is already impossible for a super_admin, but self-DEMOTION is the interesting
  // case: it would leave the platform with no administrator, and nobody could undo it. The module
  // refuses both, and that refusal has to survive the wiring.
  const { fake, load } = withBackend();
  const { lib } = await load();
  await assert.rejects(
    () =>
      lib.assignAdminRole.run(
        { targetUid: "super_admin_1", roles: ["read_only_auditor"], reason: "stepping down" },
        SUPER
      ),
    (error) => {
      assert.match(String(error.message), /your own roles/i);
      return true;
    }
  );
  const rows = [...fake.rows("admin_audit").values()];
  assert.equal(rows.length, 1, "a self-edit attempt is recorded as a refusal");
  assert.equal(rows[0].action, "REFUSED");
  assert.equal(rows[0].after.refusalReason, "SELF_EDIT");
  // The roles that were ATTEMPTED, not roles that were removed. The first version of the callable
  // recorded this as a REVOKE with an empty before-state, which reads as "no change" and means the
  // opposite of a demotion attempt.
  assert.deepEqual(rows[0].after.roles, ["read_only_auditor"]);
  assert.deepEqual(rows[0].before.roles, []);
});

test("a reason is required, and is checked before anything is read or written", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();
  await assert.rejects(
    () => lib.assignAdminRole.run({ targetUid: TARGET, roles: ["support_officer"] }, SUPER),
    (error) => {
      assert.match(String(error.message), /reason is required/i);
      return true;
    }
  );
  assert.equal(fake.rows("admin_audit").size, 0);
});

test("an unknown role is refused rather than silently dropped", async () => {
  // Dropping it would grant a different set than the operator asked for, and the difference would
  // only surface later when a capability the caller believed they had did not work.
  const { fake, load } = withBackend();
  const { lib } = await load();
  await assert.rejects(
    () => lib.assignAdminRole.run({ targetUid: TARGET, roles: ["support_officer", "wizard"], reason: "promo" }, SUPER),
    (error) => {
      assert.match(String(error.message), /Unknown admin role: wizard/);
      return true;
    }
  );
  assert.equal(fake.rows("admin_audit").size, 0);
});

test("a bad targetUid is refused before any directory call", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();
  await assert.rejects(
    () => lib.assignAdminRole.run({ targetUid: "x", roles: [], reason: "cleanup" }, SUPER),
    (error) => {
      assert.match(String(error.message), /valid targetUid/);
      return true;
    }
  );
  assert.equal(fake.rows("admin_audit").size, 0);
});

// --- the claim that lands -------------------------------------------------------------------------

test("revoking every role clears the admin claim, not just the role list", async () => {
  // The failure this prevents is silent and total. A token with `admin: true` and no `adminRoles` is
  // the PRE-MIGRATION shape, and `actorFromToken` resolves it to LEGACY_ADMIN_ROLES -- every
  // capability. So clearing only `adminRoles` would leave the person just revoked holding full
  // administrative power, while `admin_audit` recorded that they were revoked.
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore({}));
  const claims = lib.buildAdminClaims({ admin: true, adminRoles: ["support_officer"] }, []);
  assert.deepEqual(claims.adminRoles, []);
  assert.equal(claims.admin, false, "a revoked administrator must not resolve back to a legacy admin");
});

test("granting a role sets the admin claim and preserves other claims", async () => {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore({}));
  const claims = lib.buildAdminClaims({ admin: false, adminRoles: [], phone: "+256772000000" }, [
    "payment_administrator",
  ]);
  assert.deepEqual(claims.adminRoles, ["payment_administrator"]);
  assert.equal(claims.admin, true);
  // Only these two keys are owned by this callable; a claim it does not understand must survive.
  assert.equal(claims.phone, "+256772000000");
});

test("a target with no claims yet still gets a well-formed result", async () => {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore({}));
  assert.deepEqual(lib.buildAdminClaims(undefined, ["read_only_auditor"]), {
    adminRoles: ["read_only_auditor"],
    admin: true,
  });
  assert.deepEqual(lib.buildAdminClaims(null, []), { adminRoles: [], admin: false });
});

test("the returned role list is a copy, so a caller cannot mutate the claim after the fact", async () => {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore({}));
  const roles = ["support_officer"];
  const claims = lib.buildAdminClaims({}, roles);
  roles.push("super_admin");
  assert.deepEqual(claims.adminRoles, ["support_officer"]);
});
