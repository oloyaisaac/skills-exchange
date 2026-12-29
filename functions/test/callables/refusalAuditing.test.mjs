/**
 * GAP-006 §3: refusal auditing at the callable boundary.
 *
 * The pure planning rules are covered in `test/capabilityRefusal.test.mjs`. This file covers the three
 * properties that only exist once the recorder is wired into `requireCapability`:
 *
 *   1. A refused callable WRITES the entry and still refuses. Both, not either.
 *   2. A failure to write the entry does NOT turn the denial into a success. This is the one failure mode
 *      that matters most: an audit store that is down must not become an authorization bypass.
 *   3. The record contains no client-supplied data.
 *
 * The third property is tested by attempting a refusal with hostile input in every field a client
 * controls, then asserting none of it appears anywhere in the ledger.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const TOKEN = (uid, roles) => ({ auth: { uid, token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid, adminRoles: roles } } });
const AUDITOR = TOKEN("auditor_1", ["read_only_auditor"]);
const SUPPORT = TOKEN("support_1", ["support_officer"]);

const SEED = {
  platform_config: {
    callableCatalogue: {
      callables: ["assignAdminRole", "refundEscrow", "getDisputesQueue"],
    },
  },
};

/** Every ledger entry from every chain document in the store. */
function allEntries(store) {
  const chain = store.collections.get("sensitive_access_ledger");
  if (!chain) return [];
  return [...chain.values()].flatMap((doc) => doc.entries ?? []);
}

async function call(callable, caller, data, store = new FakeFirestore(SEED)) {
  const { lib } = await loadBackendWithFakeFirestore(store);
  return { promise: lib[callable].run(data, caller), store };
}

const refused = (promise) => promise.then(() => null, (error) => error);

/* --------------------------------------------- property 1: write AND refuse */

test("a refused role assignment writes a ledger entry AND is refused", async () => {
  // The whole feature. Before this, `assignAdminRole` threw and wrote nothing, so an insider attempting
  // to make themselves an administrator left no trace.
  const { promise, store } = await call(
    "assignAdminRole",
    AUDITOR,
    { targetUid: "someone_1", roles: ["super_admin"], reason: "trying it on" }
  );
  const error = await refused(promise);
  assert.ok(error, "the call must still be refused");
  assert.match(errorCodeDetails(error), /permission-denied/);

  const entries = allEntries(store);
  const refusal = entries.find((e) => e.action === "CAPABILITY_REFUSED");
  assert.ok(refusal, "the refusal must be recorded in the chained ledger");
  assert.equal(refusal.actorUid, "auditor_1");
  assert.equal(refusal.outcome, "DENIED");
  // `role.assign` is consequential, so it gets a full-fidelity entry.
  assert.equal(refusal.purposeRef, "capability:role.assign");
});

test("a refused refund writes an entry naming the payment capability", async () => {
  const { promise, store } = await call(
    "refundEscrow",
    SUPPORT,
    { jobId: "job_1", reason: "please refund this" }
  );
  const error = await refused(promise);
  assert.ok(error);
  const refusal = allEntries(store).find((e) => e.action === "CAPABILITY_REFUSED");
  assert.ok(refusal);
  assert.equal(refusal.purposeRef, "capability:payment.refund");
  assert.equal(refusal.actorUid, "support_1");
});

test("the recorded refusal attributes the ACTOR from the token, not from the request", async () => {
  const { promise, store } = await call(
    "assignAdminRole",
    AUDITOR,
    { targetUid: "someone_1", roles: ["super_admin"], reason: "x", actorUid: "somebody_else" }
  );
  await refused(promise);
  const refusal = allEntries(store).find((e) => e.action === "CAPABILITY_REFUSED");
  assert.equal(refusal.actorUid, "auditor_1", "a client-supplied actorUid must be ignored");
});

/* ------------------------------------- property 2: a failed audit cannot authorize */

test("a refusal is STILL refused when the ledger write throws", async () => {
  // The failure mode that would be catastrophic: an audit store outage becoming an authorization bypass.
  // `requireCapability` attempts the write, then throws unconditionally.
  const store = new FakeFirestore(SEED);
  const { lib } = await loadBackendWithFakeFirestore(store);

  // Make every ledger write throw. The recorder runs inside `requireCapability`, before the refusal.
  const originalRunTransaction = store.runTransaction.bind(store);
  store.runTransaction = async () => {
    throw new Error("simulated ledger outage");
  };
  const originalCollection = store.collection.bind(store);
  store.collection = (path) => {
    if (path === "sensitive_access_ledger" || path === "capability_refusal_counts") {
      throw new Error("simulated ledger outage");
    }
    return originalCollection(path);
  };

  const error = await refused(lib.assignAdminRole.run({ targetUid: "someone_1", roles: ["super_admin"], reason: "x" }, AUDITOR));
  store.runTransaction = originalRunTransaction;
  store.collection = originalCollection;

  assert.ok(error, "an audit failure must NOT let the operation through");
  assert.match(errorCodeDetails(error), /permission-denied/);
});

test("a failed refusal audit leaves a durable reconciliation marker", async () => {
  // Swallowing the failure silently is the defect `adminAuditFailSafe` exists for. The marker goes to the
  // queue whose rules are `write: false`, so an operator can find the gap.
  const store = new FakeFirestore(SEED);
  const { lib } = await loadBackendWithFakeFirestore(store);
  const originalCollection = store.collection.bind(store);
  store.collection = (path) => {
    if (path === "sensitive_access_ledger" || path === "capability_refusal_counts") {
      throw new Error("simulated ledger outage");
    }
    return originalCollection(path);
  };
  await refused(lib.assignAdminRole.run({ targetUid: "someone_1", roles: ["super_admin"], reason: "x" }, AUDITOR));
  store.collection = originalCollection;

  const queue = store.collections.get("admin_audit_reconciliation");
  const marker = [...(queue?.values() ?? [])].find((doc) => doc.operation === "CAPABILITY_REFUSAL");
  assert.ok(marker, "the failed audit must leave a marker, not vanish");
  assert.equal(marker.reason, "AUDIT_WRITE_FAILED");
  assert.equal(marker.actor, "auditor_1");
});

/* --------------------------------- property 3: no client data reaches the trail */

test("no client-supplied value appears in the REFUSAL entry", async () => {
  // A tamper-evident chain must not contain attacker-controlled text presented as evidence.
  //
  // Scoped to the refusal entries on purpose. `assignAdminRole` ALSO has its own pre-existing
  // `recordRoleChangeAudit`, which deliberately records the target uid and the attempted roles in
  // `admin_audit` -- that is a correct, separate record for a role-change attempt, and narrowing it here
  // would be a regression. What this test pins is that the generic refusal recorder, which every one of
  // the 40 capability-gated callables shares, adds nothing from the request.
  const hostile = {
    targetUid: "EVIL-UID-INJECTED",
    roles: ["super_admin", "EVIL-ROLE-INJECTED"],
    reason: "EVIL-REASON-INJECTED",
    note: "EVIL-NOTE-INJECTED",
    purposeRef: "EVIL-PURPOSE-INJECTED",
  };
  const { promise, store } = await call("assignAdminRole", AUDITOR, hostile);
  await refused(promise);

  const refusalEntries = allEntries(store).filter((e) => e.action === "CAPABILITY_REFUSED");
  assert.ok(refusalEntries.length > 0, "the refusal must have been recorded");
  const serialised = JSON.stringify(refusalEntries);
  for (const needle of ["EVIL-UID-INJECTED", "EVIL-ROLE-INJECTED", "EVIL-REASON-INJECTED", "EVIL-NOTE-INJECTED", "EVIL-PURPOSE-INJECTED"]) {
    assert.equal(serialised.includes(needle), false, `${needle} must not reach the refusal entry`);
  }
  // And the fields that ARE there are all server-constructed.
  const entry = refusalEntries[0];
  assert.equal(entry.subjectUid, "");
  assert.match(entry.purposeRef, /^capability:[a-z.]+$/);
  assert.equal(entry.resultCount, 0);
});

/* ----------------------------------------------- throttling and volume control */

test("repeated refusals by one actor do not grow the chain without bound", async () => {
  // The denial-of-service property at the callable level. `role.assign` is consequential, so the first
  // twenty produce entries and the rest only advance a counter.
  const store = new FakeFirestore(SEED);
  const { lib } = await loadBackendWithFakeFirestore(store);
  for (let i = 0; i < 30; i += 1) {
    await refused(lib.assignAdminRole.run({ targetUid: `someone_${i}`, roles: ["super_admin"], reason: "x" }, AUDITOR));
  }
  const entries = allEntries(store).filter((e) => e.action === "CAPABILITY_REFUSED");
  assert.equal(entries.length, 20, "the chain must stop growing at the per-actor hourly cap");

  // And the suppressed total is RECORDED, so "20 refusals" is not mistaken for the whole story.
  const counters = store.collections.get("capability_refusal_counts");
  const counter = [...(counters?.values() ?? [])].find((doc) => doc.capability === "role.assign");
  assert.ok(counter);
  assert.equal(counter.count, 30, "every attempt is counted, even the suppressed ones");
  assert.equal(counter.suppressed, 10);
});

test("an inconsequential refusal creates a counter and no chain entry", async () => {
  // `getDisputesQueue` requires `dispute.read`; an auditor does not hold it, and it is NOT on the
  // consequential list, so this exercises the counter tier end to end.
  const { promise, store } = await call("getDisputesQueue", AUDITOR, { purposeRef: "checking" });
  await refused(promise);

  assert.equal(allEntries(store).filter((e) => e.action === "CAPABILITY_REFUSED").length, 0);
  const counters = store.collections.get("capability_refusal_counts");
  const counter = [...(counters?.values() ?? [])].find((doc) => doc.capability === "dispute.read");
  assert.ok(counter, "the refusal must still be counted");
  assert.equal(counter.count, 1);
});

/* --------------------------------------------------------- chain integrity */

test("chained refusals verify with the existing chain verifier", async () => {
  // The refusal entries share the sensitive-read chain, so the SAME verification function must accept
  // them. A second chain format would mean an auditor running one check sees only half the trail.
  const { verifyChain } = await import("../../lib/sensitiveAccess.js");
  const store = new FakeFirestore(SEED);
  const { lib } = await loadBackendWithFakeFirestore(store);
  for (let i = 0; i < 3; i += 1) {
    await refused(lib.assignAdminRole.run({ targetUid: `someone_${i}`, roles: ["super_admin"], reason: "x" }, AUDITOR));
  }
  const chainDoc = [...(store.collections.get("sensitive_access_ledger")?.values() ?? [])][0];
  assert.ok(chainDoc, "a chain document must exist");
  const result = verifyChain(chainDoc.entries);
  assert.equal(result.ok, true, `the refusal chain must verify: ${JSON.stringify(result)}`);
});

function errorCodeDetails(error) {
  const details = errorCodeAndDetails(error);
  return `${details.code} ${error?.message ?? ""}`;
}
