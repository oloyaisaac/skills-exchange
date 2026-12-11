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

const TOKEN = (uid, roles) => ({ auth: { uid, token: { admin: true, uid, adminRoles: roles } } });
const PAYMENT = TOKEN("pay_1", ["payment_administrator"]);
const SAFETY = TOKEN("safety_1", ["safety_officer"]);
const AUDITOR = TOKEN("auditor_1", ["read_only_auditor"]);
const SUPPORT = TOKEN("support_1", ["support_officer"]);
const LEGACY = { auth: { uid: "legacy_1", token: { admin: true, uid: "legacy_1" } } };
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
  assert.equal(result.status, "PENDING");
});

test("readRefundStatus: the job's owner still reads it (party path intact)", async () => {
  const result = await run("readRefundStatus", JOB_OWNER, { refundRef: "REF-1" });
  assert.equal(result.status, "PENDING");
});

test("readRefundStatus: a payment_administrator reaches the admin branch", async () => {
  const result = await run("readRefundStatus", PAYMENT, { refundRef: "REF-1" });
  assert.equal(result.status, "PENDING");
});

test("readRefundStatus: a legacy administrator keeps access (migration not complete)", async () => {
  // Removing the fallback before the migration is done locks real operators out. The legacy token holds
  // every capability by design.
  const result = await run("readRefundStatus", LEGACY, { refundRef: "REF-1" });
  assert.equal(result.status, "PENDING");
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

test("getRefundStatus: a support_officer is REFUSED a refund read", async () => {
  // support holds recovery.review and bug.triage, not payment.read.
  const error = await refused(run("getRefundStatus", SUPPORT, { refundRef: "REF-1" }));
  assert.ok(error, "support must not read a refund");
  assert.match(errorCodeAndDetails(error).code, /permission-denied/);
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

test("getSosDispatchStatus: a safety_officer reaches the admin branch", async () => {
  const result = await run("getSosDispatchStatus", SAFETY, { incidentId: "SOS-1" });
  assert.equal(result.incidentId, "SOS-1");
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
