/**
 * GAP-006 / F4: `getAdminAccess` reports effective capabilities, not just a boolean.
 *
 * The callable returned `{ admin: boolean }`. A `support_officer` and a `super_admin` both received
 * `true`, and the Android console showed all 27 admin controls to both. A restricted operator could
 * press buttons the server would refuse, and the client had no way to render a narrower console because
 * the server never said which capabilities it would honour.
 *
 * Two things are being pinned here, and they are separate:
 *
 *   1. The capability list is EXACTLY what `capabilitiesFor` computes for the token's roles -- the same
 *      table `requireCapability` consults. Anything else and the client offers actions the server denies.
 *   2. A non-admin learns nothing. The capability vocabulary and the role names are not returned for a
 *      caller who is not an administrator; that is reconnaissance, not a feature.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const MFA = { firebase: { sign_in_second_factor: "totp" } };
const TOKEN = (uid, roles) => ({ auth: { uid, token: { admin: true, uid, adminRoles: roles, ...MFA } } });
const LEGACY = { auth: { uid: "legacy_1", token: { admin: true, uid: "legacy_1", ...MFA } } };
const NOT_ADMIN = { auth: { uid: "worker_1", token: {} } };

/**
 * A REPLAY has no catalogue. `getAdminAccess` is under the `onCallConfig()` default-deny that the
 * catalogue module installs; the fake store has to carry the catalogue or the callable is refused before
 * it reaches the code under test. This mirrors `test/callables/adminSurfaceCapabilities.test.mjs`.
 */
const SEED = {
  platform_config: {
    callableCatalogue: {
      callables: [
        "getAdminAccess",
        "assignAdminRole",
        "reviewAccountRecovery",
        "decideAccountRecovery",
      ],
    },
  },
};

async function access(caller) {
  const store = new FakeFirestore(SEED);
  const { lib } = await loadBackendWithFakeFirestore(store);
  return lib.getAdminAccess.run({}, caller);
}

test("an admin without the reserved Firebase second-factor claim is refused", async () => {
  await assert.rejects(
    () => access({ auth: { uid: "no_mfa", token: { admin: true, adminRoles: ["super_admin"] } } }),
    (error) => {
      assert.equal(String(error.code).replace("functions/", ""), "failed-precondition");
      assert.match(error.message, /multi-factor/i);
      return true;
    }
  );
});

test("a super_admin is told every capability", async () => {
  const result = await access(TOKEN("super_1", ["super_admin"]));
  assert.equal(result.admin, true);
  assert.equal(result.provisioned, true);
  assert.equal(result.malformed, false);
  assert.deepEqual(result.roles, ["super_admin"]);
  // 28 declared capabilities in the server's matrix.
  assert.equal(result.capabilities.length, 28);
});

test("a read_only_auditor is told only the read capabilities, and can render no other control", async () => {
  const result = await access(TOKEN("auditor_1", ["read_only_auditor"]));
  assert.deepEqual(result.capabilities, ["audit.read", "user.read"]);
  // The specific regression: a restricted operator was shown every control.
  assert.equal(result.capabilities.includes("payment.refund"), false);
  assert.equal(result.capabilities.includes("user.suspend"), false);
});

test("a support_officer cannot be shown a KYC read or a recovery decision", async () => {
  const result = await access(TOKEN("support_1", ["support_officer"]));
  assert.equal(result.capabilities.includes("kyc.document.read"), false);
  assert.equal(result.capabilities.includes("recovery.decide"), false);
  // ...but keeps what support genuinely does.
  assert.equal(result.capabilities.includes("recovery.review"), true);
  assert.equal(result.capabilities.includes("privacy.request.read"), true);
  assert.equal(result.capabilities.includes("support.ticket.manage"), true);
});

test("a safety_officer cannot decide an appeal", async () => {
  // The SAFETY-013 boundary, visible to the client so it does not offer the button.
  const result = await access(TOKEN("safety_1", ["safety_officer"]));
  assert.equal(result.capabilities.includes("appeal.decide"), false);
  assert.equal(result.capabilities.includes("recovery.decide"), true);
});

test("the capability list equals capabilitiesFor(roles) exactly", async () => {
  // Not a paraphrase of the table: the real function, over every role.
  const { capabilitiesFor } = await import("../../lib/adminRoles.js");
  for (const role of [
    "super_admin",
    "verification_officer",
    "dispute_investigator",
    "payment_administrator",
    "safety_officer",
    "support_officer",
    "read_only_auditor",
    "operations_manager",
  ]) {
    const result = await access(TOKEN(`op_${role}`, [role]));
    assert.deepEqual(
      result.capabilities,
      [...capabilitiesFor([role])].sort(),
      `${role}: the client must be told exactly what the server will honour`
    );
  }
});

test("multiple roles union their capabilities", async () => {
  const result = await access(TOKEN("multi_1", ["support_officer", "verification_officer"]));
  assert.equal(result.capabilities.includes("kyc.document.read"), true);
  assert.equal(result.capabilities.includes("recovery.review"), true);
});

test("a legacy administrator is reported as NOT provisioned, holding every backend role", async () => {
  // The console must be able to say "you are on legacy access" rather than implying a role set was
  // chosen. The migration flag is not set, so this state is real and must not be hidden.
  const result = await access(LEGACY);
  assert.equal(result.admin, true);
  assert.equal(result.provisioned, false);
  assert.equal(result.malformed, false);
  assert.equal(result.roles.length, 8);
  assert.equal(result.capabilities.length, 28);
});

test("an empty adminRoles array is the legacy state, not a provisioned empty role set", async () => {
  const result = await access(TOKEN("emptied_1", []));
  assert.equal(result.provisioned, false);
  assert.equal(result.roles.length, 8);
});

test("a MALFORMED claim reports admin true with NO capabilities", async () => {
  // The honest answer. The claim says this is an administrator, and the server refuses every capability
  // check for the token (`actorFromToken` returns null). The client must render an error, not a console
  // whose buttons each fail in turn.
  for (const bad of ["support_officer", 5, { role: "super_admin" }, ["wizard"], ["super_admin", "super_admin"]]) {
    const result = await access({ auth: { uid: "broken_1", token: { admin: true, uid: "broken_1", adminRoles: bad, ...MFA } } });
    assert.equal(result.admin, true, `admin reflects the claim for ${JSON.stringify(bad)}`);
    assert.equal(result.malformed, true, `${JSON.stringify(bad)} must be reported as malformed`);
    assert.deepEqual(result.capabilities, [], `${JSON.stringify(bad)} must yield no capabilities`);
    assert.deepEqual(result.roles, [], `${JSON.stringify(bad)} must not be reported as holding roles`);
  }
});

test("a non-admin learns nothing about roles or capabilities", async () => {
  const result = await access(NOT_ADMIN);
  assert.equal(result.admin, false);
  assert.equal(result.provisioned, false);
  assert.equal(result.malformed, false);
  assert.deepEqual(result.capabilities, []);
  assert.deepEqual(result.roles, []);
});

test("an unauthenticated caller is refused", async () => {
  await assert.rejects(() => access({ auth: undefined }), /unauthenticated|Sign in/i);
});

test("the response never leaks the full claim object", async () => {
  // Only the two admin claims are reported. A token can carry a tenant id, an internal staff flag or a
  // feature enrolment; echoing the claims dump back to the client would leak the shape of provisioning.
  const store = new FakeFirestore(SEED);
  const { lib } = await loadBackendWithFakeFirestore(store);
  const result = await lib.getAdminAccess.run({}, {
    auth: {
      uid: "op_1",
      token: {
        admin: true, uid: "op_1", adminRoles: ["support_officer"], ...MFA,
        tenantId: "t-secret", internalStaffFlag: true, email: "someone@example.com",
      },
    },
  });
  assert.deepEqual(Object.keys(result).sort(), ["admin", "capabilities", "malformed", "provisioned", "roles"]);
  assert.equal(JSON.stringify(result).includes("t-secret"), false);
  assert.equal(JSON.stringify(result).includes("someone@example.com"), false);
});
