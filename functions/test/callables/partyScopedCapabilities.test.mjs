/**
 * Item I of the milestone: three party-scoped callables had an administrator branch on the FLAT claim.
 *
 * `getRefundStatus`, `readRefundStatus` and `getSosDispatchStatus` each serve two kinds of caller: the
 * party to the record (the requester, the job's owner, the reporter, the assigned provider) and an
 * administrator. The party paths are correct and unchanged. The administrator path was
 * `hasAdminClaim(token)` / `isAdmin(context)`, which meant **any** administrator -- a verification
 * officer, a safety officer, a read-only auditor -- could read a payment record or a live SOS incident.
 *
 * These tests exist for two reasons that pull in opposite directions:
 *
 *   1. The narrowing must actually narrow: a role without the capability is refused.
 *   2. The narrowing must NOT break the party path: the requester and the job's owner still read their
 *      own record with no administrative claim at all. A fix that turns a party-scoped read into an
 *      admin-only one is a regression, and it is the one a naive "add a capability check at the top"
 *      would introduce.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const MFA = { firebase: { sign_in_second_factor: "phone" } };
const TOKEN = (uid, roles) => ({ auth: { uid, token: { admin: true, uid, adminRoles: roles, ...MFA } } });
const PAYMENT = TOKEN("pay_1", ["payment_administrator"]);
const PAYMENT_NO_MFA = { auth: { uid: "pay_no_mfa", token: { admin: true, uid: "pay_no_mfa", adminRoles: ["payment_administrator"] } } };
const SAFETY = TOKEN("safety_1", ["safety_officer"]);
const SAFETY_NO_MFA = { auth: { uid: "safety_no_mfa", token: { admin: true, uid: "safety_no_mfa", adminRoles: ["safety_officer"] } } };
const AUDITOR = TOKEN("auditor_1", ["read_only_auditor"]);
const SUPPORT = TOKEN("support_1", ["support_officer"]);
const LEGACY = { auth: { uid: "legacy_1", token: { admin: true, uid: "legacy_1", ...MFA } } };
const REQUESTER = { auth: { uid: "requester_1", token: { uid: "requester_1" } } };
const JOB_OWNER = { auth: { uid: "owner_1", token: { uid: "owner_1" } } };
const STRANGER = { auth: { uid: "stranger_1", token: { uid: "stranger_1" } } };

const SEED = {
  platform_config: {
    callableCatalogue: {
      callables: ["getRefundStatus", "readRefundStatus", "getSosDispatchStatus"],
    },
  },
  refunds: {
    "REF-1": { jobId: "JOB-1", requestedBy: "requester_1", amount: 50000, currency: "UGX", status: "PENDING" },
  },
  jobs: {
    "JOB-1": { postedByUid: "owner_1", assignedProviderUid: "worker_1", status: "CANCELLED" },
  },
  sosIncidents: {
    "SOS-1": {
      postedByUid: "reporter_1",
      assignedProviderUid: "worker_1",
      dispatch: { state: "DISPATCHED", dispatchedAt: Date.now() },
    },
  },
};

async function run(callable, caller, data) {
  const store = new FakeFirestore(SEED);
  const { lib } = await loadBackendWithFakeFirestore(store);
  return lib[callable].run(data, caller);
}

const refused = (promise) =>
  promise.then(
    () => null,
    (error) => error
  );

/* ------------------------------------------------------- readRefundStatus */

test("readRefundStatus: the requester still reads their own refund (party path intact)", async () => {
  const result = await run("readRefundStatus", REQUESTER, { refundRef: "REF-1" });
  assert.equal(result.status, "NEEDS_RECONCILIATION");
});

test("readRefundStatus: the job's owner still reads it (party path intact)", async () => {
  const result = await run("readRefundStatus", JOB_OWNER, { refundRef: "REF-1" });
  assert.equal(result.status, "NEEDS_RECONCILIATION");
});

test("readRefundStatus: a payment_administrator reaches the MFA-gated admin branch", async () => {
  const result = await run("readRefundStatus", PAYMENT, { refundRef: "REF-1" });
  assert.equal(result.status, "NEEDS_RECONCILIATION");
  const noMfa = await refused(run("readRefundStatus", PAYMENT_NO_MFA, { refundRef: "REF-1" }));
  assert.equal(errorCodeAndDetails(noMfa).code, "permission-denied");
});

test("readRefundStatus: a legacy administrator keeps access (migration not complete)", async () => {
  // Removing the fallback before the migration is done locks real operators out. The legacy token holds
  // every capability by design.
  const result = await run("readRefundStatus", LEGACY, { refundRef: "REF-1" });
  assert.equal(result.status, "NEEDS_RECONCILIATION");
});

test("readRefundStatus: a safety_officer is REFUSED (the narrowing)", async () => {
  // The regression this change closes: a safety officer could read any refund.
  const error = await refused(run("readRefundStatus", SAFETY, { refundRef: "REF-1" }));
  assert.ok(error, "a safety officer must not read a payment record they have no role for");
  assert.match(errorCodeAndDetails(error).code, /permission-denied/);
});

test("readRefundStatus: a read_only_auditor is REFUSED", async () => {
  const error = await refused(run("readRefundStatus", AUDITOR, { refundRef: "REF-1" }));
  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /permission-denied/);
});

test("readRefundStatus: a stranger is REFUSED", async () => {
  const error = await refused(run("readRefundStatus", STRANGER, { refundRef: "REF-1" }));
  assert.ok(error);
});

test("readRefundStatus: an unauthenticated caller is refused as unauthenticated", async () => {
  const error = await refused(run("readRefundStatus", { auth: undefined }, { refundRef: "REF-1" }));
  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /unauthenticated/);
});

/* -------------------------------------------------------- getRefundStatus */

test("getRefundStatus: role scope and MFA both gate the admin refund path", async () => {
  // support holds recovery.review and bug.triage, not payment.read.
  const supportError = await refused(run("getRefundStatus", SUPPORT, { refundRef: "REF-1" }));
  assert.ok(supportError, "support must not read a refund");
  assert.match(errorCodeAndDetails(supportError).code, /permission-denied/);
  const noMfa = await refused(run("getRefundStatus", PAYMENT_NO_MFA, { refundRef: "REF-1" }));
  assert.ok(noMfa, "a payment role without a signed second-factor claim must not use the admin path");
  assert.match(errorCodeAndDetails(noMfa).code, /permission-denied/);
});

test("getRefundStatus: the party path still admits the requester", async () => {
  // The refreshing callable reaches the provider, which the fake environment cannot complete; what
  // matters is that the AUTHORIZATION step is not what refused it.
  const error = await refused(run("getRefundStatus", REQUESTER, { refundRef: "REF-1" }));
  if (error) {
    assert.doesNotMatch(String(error.message), /may not view this refund/i, "the requester must pass the gate");
  }
});

/* --------------------------------------------------- getSosDispatchStatus */

test("getSosDispatchStatus: the reporter still reads their own alert", async () => {
  const result = await run("getSosDispatchStatus", { auth: { uid: "reporter_1", token: { uid: "reporter_1" } } }, { incidentId: "SOS-1" });
  assert.equal(result.incidentId, "SOS-1");
});

test("getSosDispatchStatus: the assigned provider still reads it", async () => {
  const result = await run("getSosDispatchStatus", { auth: { uid: "worker_1", token: { uid: "worker_1" } } }, { incidentId: "SOS-1" });
  assert.equal(result.incidentId, "SOS-1");
});

test("getSosDispatchStatus: a safety_officer reaches the MFA-gated admin branch", async () => {
  const result = await run("getSosDispatchStatus", SAFETY, { incidentId: "SOS-1" });
  assert.equal(result.incidentId, "SOS-1");
  const noMfa = await refused(run("getSosDispatchStatus", SAFETY_NO_MFA, { incidentId: "SOS-1" }));
  assert.ok(noMfa, "a safety role without a signed second-factor claim must not use the admin path");
  assert.match(errorCodeAndDetails(noMfa).code, /permission-denied/);
});

test("getSosDispatchStatus: a payment_administrator is REFUSED a live SOS alert", async () => {
  // The narrowing. An SOS document is precise GPS, a district and the people involved at the moment
  // someone pressed the button; a payment role has nothing to do with it.
  const error = await refused(run("getSosDispatchStatus", PAYMENT, { incidentId: "SOS-1" }));
  assert.ok(error, "a payment administrator must not read a live emergency");
  assert.match(errorCodeAndDetails(error).code, /permission-denied/);
});

test("getSosDispatchStatus: a read_only_auditor is REFUSED", async () => {
  const error = await refused(run("getSosDispatchStatus", AUDITOR, { incidentId: "SOS-1" }));
  assert.ok(error);
});

test("getSosDispatchStatus: a stranger is REFUSED", async () => {
  const error = await refused(run("getSosDispatchStatus", STRANGER, { incidentId: "SOS-1" }));
  assert.ok(error);
});

/* ---------------------------------------------------- readJobRefundStatus */
//
// REM-027. The Android client used to derive `REFUND-<jobId>` and read that document directly. That
// was only correct while a job could hold ONE refund; a partial refund followed by the rest is two
// documents with ids that carry the amount and the attempt, so the client cannot derive them. These
// tests pin the replacement: same party scope, same no-provider-call guarantee, and -- the case the
// old client could not express -- multiple records that cannot safely be represented as one.

const SEED_MULTI = {
  jobs: {
    "JOB-1": { postedByUid: "owner_1", assignedProviderUid: "worker_1", status: "CANCELLED" },
  },
  refunds: {
    // Two partial refunds on one job. Neither id is derivable from the job id alone.
    "REFUND-JOB-1-20000-0": { jobId: "JOB-1", requestedBy: "admin_1", amount: 20000, currency: "UGX", status: "SUCCESS" },
    "REFUND-JOB-1-30000-0": { jobId: "JOB-1", requestedBy: "admin_1", amount: 30000, currency: "UGX", status: "PENDING" },
  },
};

const SEED_SINGLE = { ...SEED_MULTI, refunds: {
  "REFUND-1": { jobId: "JOB-1", status: "PENDING", amount: 20000, currency: "UGX" },
} };

async function runOn(seed, callable, caller, data) {
  const store = new FakeFirestore(seed);
  const { lib } = await loadBackendWithFakeFirestore(store);
  return lib[callable].run(data, caller);
}

test("readJobRefundStatus: multiple attempts are not represented as the largest or latest", async () => {
  const error = await refused(runOn(SEED_MULTI, "readJobRefundStatus", JOB_OWNER, { jobId: "JOB-1" }));
  assert.match(errorCodeAndDetails(error).code, /failed-precondition/);
  assert.match(error.message, /multiple refund records.*reconciliation/i);
  // A failed historical attempt must not be filtered out, even before a later active record.
  const refunds = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [
    `failed-${i}`, { jobId: "JOB-1", amount: 99999, status: "FAILED" },
  ]));
  refunds.latest = { jobId: "JOB-1", amount: 1, status: "PENDING" };
  const crowded = await refused(runOn({ jobs: SEED_MULTI.jobs, refunds }, "readJobRefundStatus", JOB_OWNER, { jobId: "JOB-1" }));
  assert.match(errorCodeAndDetails(crowded).code, /failed-precondition/);
});

test("readJobRefundStatus: the job's owner reads it, a stranger does not", async () => {
  const ok = await runOn(SEED_SINGLE, "readJobRefundStatus", JOB_OWNER, { jobId: "JOB-1" });
  assert.ok(ok.refundRef);

  const error = await refused(runOn(SEED_MULTI, "readJobRefundStatus", STRANGER, { jobId: "JOB-1" }));
  assert.ok(error, "a stranger must not read another person's refund");
  assert.match(errorCodeAndDetails(error).code, /permission-denied/);
});

test("readJobRefundStatus: role scope and MFA both gate the admin refund path", async () => {
  const ok = await runOn(SEED_SINGLE, "readJobRefundStatus", PAYMENT, { jobId: "JOB-1" });
  assert.ok(ok.refundRef);

  const noMfa = await refused(runOn(SEED_SINGLE, "readJobRefundStatus", PAYMENT_NO_MFA, { jobId: "JOB-1" }));
  assert.ok(noMfa, "a payment role without a signed second-factor claim must not use the admin path");
  assert.match(errorCodeAndDetails(noMfa).code, /permission-denied/);

  const error = await refused(runOn(SEED_MULTI, "readJobRefundStatus", SAFETY, { jobId: "JOB-1" }));
  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /permission-denied/);
});

test("refund status views do not coerce malformed amounts or assert unverified outcomes", async () => {
  for (const status of ["RESERVED", "PENDING", "SUCCESS", "FAILED", "NEEDS_RECONCILIATION", "UNKNOWN"]) {
    const seed = { jobs: { "JOB-1": { postedByUid: "owner_1" } }, refunds: {
      "REFUND-1": { jobId: "JOB-1", requestedBy: "owner_1", amount: 20000, status },
    } };
    for (const [name, data] of [
      ["getRefundStatus", { refundRef: "REFUND-1" }],
      ["readRefundStatus", { refundRef: "REFUND-1" }],
      ["readJobRefundStatus", { jobId: "JOB-1" }],
    ]) {
      const result = await runOn(seed, name, JOB_OWNER, data);
      assert.equal(result.status, "NEEDS_RECONCILIATION", `${name}: ${status}`);
      assert.equal(result.amount, 20000, `${name} preserves the exact stored numeric amount`);
      assert.match(result.message, /do not assume/i);
    }
  }

  // Persisted legacy rows are untrusted too: strings, booleans, null, nonpositive, fractional and
  // unsafe amounts must not be converted into a plausible financial display value.
  for (const amount of ["20000", true, null, 0, -1, 20000.5, Number.MAX_SAFE_INTEGER + 1]) {
    const seed = { jobs: { "JOB-1": { postedByUid: "owner_1" } }, refunds: {
      "REFUND-1": { jobId: "JOB-1", requestedBy: "owner_1", amount, status: "PENDING" },
    } };
    for (const [name, data] of [
      ["getRefundStatus", { refundRef: "REFUND-1" }],
      ["readRefundStatus", { refundRef: "REFUND-1" }],
      ["readJobRefundStatus", { jobId: "JOB-1" }],
    ]) {
      const error = await refused(runOn(seed, name, JOB_OWNER, data));
      assert.ok(error, `${name} must reject stored amount ${String(amount)}`);
      assert.match(errorCodeAndDetails(error).code, /failed-precondition/);
      assert.match(error.message, /amount.*reconciliation/i);
    }
  }
});

test("readJobRefundStatus: an unauthenticated caller is refused", async () => {
  const error = await refused(runOn(SEED_MULTI, "readJobRefundStatus", { auth: undefined }, { jobId: "JOB-1" }));
  assert.ok(error);
});

test("readJobRefundStatus: a missing jobId is an invalid argument, not a permission answer", async () => {
  const error = await refused(runOn(SEED_MULTI, "readJobRefundStatus", JOB_OWNER, {}));
  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /invalid-argument/);
});
