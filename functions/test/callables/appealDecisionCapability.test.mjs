/**
 * SAFETY-013: an appeal is decided by `appeal.decide`, not by `incident.investigate`.
 *
 * `decideSafetyAppeal` authorised on `incident.investigate`. The grant matrix gives `appeal.decide` to
 * `dispute_investigator` and gives `safety_officer` `incident.investigate` but deliberately NOT
 * `appeal.decide`, so a safety officer could decide an appeal the matrix reserves to a dispute
 * investigator. The capability existed and was enforced at zero call sites.
 *
 * These tests are at the callable level because the module-level `decideAppeal` was already correct --
 * the defect was which capability the callable asked for, which no unit test of the core could see.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const TOKEN = (uid, roles) => ({ auth: { uid, token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid, adminRoles: roles } } });
const SAFETY = TOKEN("safety_1", ["safety_officer"]);
const INVESTIGATOR = TOKEN("investigator_1", ["dispute_investigator"]);
const SUPPORT = TOKEN("support_1", ["support_officer"]);
const AUDITOR = TOKEN("auditor_1", ["read_only_auditor"]);
const SUPER = TOKEN("super_1", ["super_admin"]);
const LEGACY = { auth: { uid: "legacy_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "legacy_1" } } };
const NOT_ADMIN = { auth: { uid: "worker_1", token: {} } };

/** The sanction an appeal is about, plus the appeal itself, both seeded in the fake store. */
function seeded(overrides = {}) {
  const now = Date.now();
  return {
    enforcement_records: {
      "SAFETY-1": {
        targetUid: "worker-1",
        action: "SUSPENSION",
        policyRef: "SAFETY_INCIDENT",
        evidenceRef: "inc-1",
        actorUid: "officer-1",       // the officer who ISSUED the sanction
        issuedAt: now - 86_400_000,
        expiresAt: now + 86_400_000,
        appealable: true,
        status: "ACTIVE",
      },
    },
    enforcement_appeals: {
      "APPEAL-1": {
        enforcementRef: "SAFETY-1",
        submittedBy: "worker-1",     // a different party; self-review is a separate rule
        submittedAt: now - 3_600_000,
        // No `outcome` key: the core treats a PRESENT outcome as ALREADY_DECIDED, so "PENDING" is not
        // the undecided state -- absence is. The deadline is what closes the window.
        deadline: now + 3_600_000,
      },
    },
    ...overrides,
  };
}

const DECISION = { appealRef: "APPEAL-1", outcome: "UPHELD", rationale: "The evidence supports the sanction that was imposed." };

async function decide(caller, data = DECISION, store = seeded()) {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore(store));
  return lib.decideSafetyAppeal.run(data, caller);
}

test("a dispute_investigator may decide an appeal (appeal.decide is theirs)", async () => {
  const result = await decide(INVESTIGATOR);
  assert.equal(typeof result, "object");
});

test("a safety_officer is REFUSED an appeal decision", async () => {
  // The regression. This caller previously succeeded because the gate asked for incident.investigate.
  await assert.rejects(
    () => decide(SAFETY),
    (error) => {
      const { code, message } = errorCodeAndDetails(error);
      assert.equal(code, "permission-denied");
      assert.match(message, /appeal\.decide/, "the refusal must name the capability the operator needs");
      return true;
    },
  );
});

test("a support officer cannot decide an appeal", async () => {
  await assert.rejects(() => decide(SUPPORT), (e) => errorCodeAndDetails(e).code === "permission-denied");
});

test("a read-only auditor cannot decide an appeal", async () => {
  await assert.rejects(() => decide(AUDITOR), (e) => errorCodeAndDetails(e).code === "permission-denied");
});

test("a non-administrator cannot decide an appeal", async () => {
  await assert.rejects(() => decide(NOT_ADMIN), (e) => errorCodeAndDetails(e).code === "permission-denied");
});

test("super_admin retains the ability to decide", async () => {
  assert.equal(typeof (await decide(SUPER)), "object");
});

test("a legacy admin token still passes the migration boundary", async () => {
  // The fallback must keep working until the migration completes; otherwise this hardening would be
  // the outage the design warns about.
  assert.equal(typeof (await decide(LEGACY)), "object");
});

test("a refusal writes nothing: the appeal is still PENDING afterwards", async () => {
  const store = new FakeFirestore(seeded());
  const { lib } = await loadBackendWithFakeFirestore(store);
  await assert.rejects(() => lib.decideSafetyAppeal.run(DECISION, SAFETY));
  const after = store.collections.get("enforcement_appeals").get("APPEAL-1");
  assert.equal("outcome" in after, false, "a refused decision must not record an outcome");
});
