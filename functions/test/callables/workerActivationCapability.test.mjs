/**
 * REM-094: `setWorkerActivationStatus` is two powers behind one callable and one flat claim.
 *
 * `activate: true` admits a worker: they can bid, appear in search and earn. `activate: false` is a
 * safety hold taken against a working person's income, immediately. The grant matrix separates these
 * on purpose -- `verification.review` is the officer who approves documents, `user.suspend` is the
 * safety officer's time-critical hold -- and until this change the flat `admin: true` claim let any
 * administrator do both.
 *
 * The interesting part is what a single capability would have done, because it *looks* like the safe
 * choice in either direction:
 *
 *   - gate both on `verification.review` and the officer who vets paperwork acquires the power to
 *     suspend anyone. That is a widening of authority presented as a hardening.
 *   - gate both on `user.suspend` and the officer who approves a worker can never admit one, so the
 *     approval step becomes a dead end and the verification queue stops moving.
 *
 * So the tests below check both directions, and check that the refusal happens before the write: a
 * suspended worker whose suspension was refused still has bidding rights, and an approved worker whose
 * approval was refused is still not activated.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";
import { buildEnforcementState } from "../../lib/enforcement.js";

const TOKEN = (uid, roles) => ({ auth: { uid, token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid, adminRoles: roles } } });

const VERIFIER = TOKEN("verifier_1", ["verification_officer"]);
const SAFETY = TOKEN("safety_1", ["safety_officer"]);
const SUPPORT = TOKEN("support_1", ["support_officer"]);
const LEGACY = { auth: { uid: "legacy_admin_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "legacy_admin_1" } } };

const WORKER = "worker_1";

/** A worker whose KYC and training are complete, so activation is allowed on the merits. */
function seeded(isActivated = false) {
  return {
    worker_kyc: { [WORKER]: { status: "APPROVED" } },
    worker_training: { [WORKER]: { status: "COMPLETED" } },
    providers: { [WORKER]: { isActivated, userId: WORKER } },
    users: { [WORKER]: { role: "worker" } },
    [`users/${WORKER}/enforcement`]: { current: buildEnforcementState([], WORKER, 1) },
  };
}

function withBackend(seed = seeded()) {
  const fake = new FakeFirestore(seed);
  return { fake, load: () => loadBackendWithFakeFirestore(fake) };
}

async function refusal(promise) {
  try {
    await promise;
  } catch (error) {
    return errorCodeAndDetails(error);
  }
  assert.fail("the callable resolved; it must have refused");
}

test("a verification officer may admit a worker but may not suspend one", async () => {
  // The asymmetry is the whole point. `verification_officer` holds `verification.review` and not
  // `user.suspend`; the grant matrix is explicit that a safety hold is not a paperwork decision.
  const { fake, load } = withBackend();
  const { lib } = await load();

  const approved = await lib.setWorkerActivationStatus.run(
    { userId: WORKER, activate: true, reason: "KYC approved and training completed" },
    VERIFIER
  );
  assert.equal(approved.success, true);
  assert.equal(fake.rows("providers").get(WORKER).isActivated, true);

  const refused = await refusal(
    lib.setWorkerActivationStatus.run({ userId: WORKER, activate: false, reason: "chargeback" }, VERIFIER)
  );
  assert.equal(refused.code, "permission-denied");
  assert.match(refused.message, /user\.suspend/);
  // Fail-before on the data: the worker still has their bidding rights.
  assert.equal(
    fake.rows("providers").get(WORKER).isActivated,
    true,
    "a refused suspension must not leave the worker suspended"
  );
});

test("a safety officer may suspend a worker but may not admit one", async () => {
  const { fake, load } = withBackend(seeded(true));
  const { lib } = await load();

  const suspended = await lib.setWorkerActivationStatus.run(
    { userId: WORKER, activate: false, reason: "safety hold" },
    SAFETY
  );
  assert.equal(suspended.success, true);
  assert.equal(fake.rows("providers").get(WORKER).isActivated, false);

  // Well-formed apart from the capability: the argument validation (which now includes the reason)
  // runs first by design, so a request missing its reason would be refused as `invalid-argument` and
  // this test would no longer be about the capability at all.
  const refused = await refusal(
    lib.setWorkerActivationStatus.run(
      { userId: WORKER, activate: true, reason: "KYC approved and training completed" },
      SAFETY
    )
  );
  assert.equal(refused.code, "permission-denied");
  assert.match(refused.message, /verification\.review/);
  assert.equal(fake.rows("providers").get(WORKER).isActivated, false);
});

test("a support officer can do neither, and the refusal names the capability for each direction", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();

  const toActivate = await refusal(
    lib.setWorkerActivationStatus.run(
      { userId: WORKER, activate: true, reason: "KYC approved and training completed" },
      SUPPORT
    )
  );
  assert.equal(toActivate.code, "permission-denied");
  assert.match(toActivate.message, /verification\.review/);

  const toSuspend = await refusal(
    lib.setWorkerActivationStatus.run({ userId: WORKER, activate: false, reason: "safety hold" }, SUPPORT)
  );
  assert.equal(toSuspend.code, "permission-denied");
  assert.match(toSuspend.message, /user\.suspend/);

  assert.equal(fake.rows("providers").get(WORKER).isActivated, false);
  assert.deepEqual(fake.writes.filter((w) => w.collection === "admin_audit"), []);
});

test("a malformed request is still an argument error, not a capability refusal", async () => {
  // The gate is after validation deliberately. A caller debugging a client bug should be told the
  // request is malformed; telling them they lack a capability sends them to the wrong person.
  const { load } = withBackend();
  const { lib } = await load();
  const refused = await refusal(lib.setWorkerActivationStatus.run({ userId: WORKER, activate: "yes" }, SUPPORT));
  assert.equal(refused.code, "invalid-argument");
});

test("a pre-migration admin token keeps both powers", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();
  await lib.setWorkerActivationStatus.run(
    { userId: WORKER, activate: true, reason: "KYC approved and training completed" },
    LEGACY
  );
  assert.equal(fake.rows("providers").get(WORKER).isActivated, true);
  await lib.setWorkerActivationStatus.run({ userId: WORKER, activate: false, reason: "safety hold" }, LEGACY);
  assert.equal(fake.rows("providers").get(WORKER).isActivated, false);

  // ...and both decisions are attributed.
  const actions = [...fake.rows("admin_audit").values()].map((row) => row.action);
  assert.deepEqual(actions.sort(), ["WORKER_ACTIVATE", "WORKER_SUSPEND"]);
});
