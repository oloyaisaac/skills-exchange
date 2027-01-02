/**
 * SAFETY-014: an account recovery is decided by `recovery.decide`, by a different operator from every
 * persisted reviewer. The callables now write reviewer provenance from the authenticated actor and the
 * sensitive-read ledger in one transaction, then enforce separation in the decision transaction.
 *
 * Historical fixtures seeded `reviewedBy`/`reviewLog` directly and therefore did not prove that the
 * production review path could establish the separation data. The tests below exercise review -> stored
 * provenance -> decision, including atomic audit failure and concurrent review/decision behavior.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const TOKEN = (uid, roles) => ({ auth: { uid, token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid, adminRoles: roles } } });
const SAFETY_A = TOKEN("safety_a", ["safety_officer"]);
const SAFETY_B = TOKEN("safety_b", ["safety_officer"]);
const SUPPORT = TOKEN("support_1", ["support_officer"]);
const INVESTIGATOR = TOKEN("investigator_1", ["dispute_investigator"]);
const SUPER = TOKEN("super_1", ["super_admin"]);
const LEGACY = { auth: { uid: "legacy_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "legacy_1" } } };
const NOT_ADMIN = { auth: { uid: "worker_1", token: {} } };
/** A caller with no auth context: what the framework hands a callable from a signed-out client. */
const ANONYMOUS = { auth: undefined };

const HOUR = 3_600_000;

/**
 * A request that `decideRecovery` will GRANT: enough distinct, attributed evidence, and an objection
 * window that has already closed. `devices` plus `otp` clears the DEVICE_CHANGE bar; a NUMBER_CHANGE
 * needs more, so the kind is chosen per test.
 *
 * The reviewer must differ from the decider, so it is seeded, not left to the caller.
 */
function seeded({ kind = "DEVICE_CHANGE", reviewers = ["support_1"], status = "UNDER_REVIEW", applicant = "worker-9" } = {}) {
  const now = Date.now();
  return {
    account_recovery_requests: {
      "REQ-1": {
        applicantUid: applicant,
        kind,
        status,
        submittedAt: now - 72 * HOUR, // past every objection window
        claimedNumber: "+256700000000",
        // Real weights: OTP 60 + ID_DOCUMENT_MATCH 45 clears even the SIM_LOST bar of 70. Every item
        // names a collector and a reference, because `evidenceScore` ignores unattributed claims -- an
        // operated-looking form with no collector is worth zero, deliberately.
        evidence: [
          { kind: "OTP_AT_KNOWN_NUMBER", collectedBy: "support_1", collectedAt: now - 70 * HOUR, reference: "otp-ref" },
          { kind: "ID_DOCUMENT_MATCH", collectedBy: "support_1", collectedAt: now - 68 * HOUR, reference: "kyc-ref" },
        ],
        reviewedBy: reviewers[0] ?? undefined,
        reviewLog: reviewers.map((u) => ({ reviewedBy: u, reviewedAt: now - 2 * HOUR })),
      },
    },
  };
}

const REASON = "Evidence verified against the original KYC record and the provider callback.";

async function decide(caller, data = { requestId: "REQ-1", reason: REASON }, store = seeded()) {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore(store));
  return lib.decideAccountRecovery.run(data, caller);
}

function sensitiveEntries(store) {
  return [...store.rows("sensitive_access_ledger").values()].flatMap((doc) => doc.entries ?? []);
}

/* ---------------------------------------------------------------- capability */

test("safety_officer holds recovery.decide and can grant a reviewed request", async () => {
  // The positive case. Reviewed by support_1, decided by safety_a: the two-person rule, satisfied.
  const result = await decide(SAFETY_A);
  assert.equal(result.status, "GRANTED");
  assert.equal(result.decidedBy, "safety_a");
});

test("a recovery decision audit names the capability that authorized the grant", async () => {
  const store = new FakeFirestore(seeded());
  const { lib } = await loadBackendWithFakeFirestore(store);
  await lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A);
  const [audit] = store.rows("admin_audit").values();
  assert.equal(audit.action, "RECOVERY_DECIDE");
  assert.equal(audit.actor, "safety_a");
  assert.equal(audit.capability, "recovery.decide");
});

test("a support_officer may review but NOT decide (recovery.review is not recovery.decide)", async () => {
  // The privilege boundary. This caller reviewed the request in the fixture and is refused anyway; the
  // refusal is on the CAPABILITY, so it holds even for a request they never touched. The attempted
  // decision must also be attributed in the hash-chained access ledger, as SAFETY-014 requires.
  const store = new FakeFirestore(seeded());
  const { lib } = await loadBackendWithFakeFirestore(store);
  const error = await lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SUPPORT).then(
    () => null,
    (e) => e
  );
  assert.ok(error, "a support_officer must not be able to decide a recovery");
  assert.match(errorCodeAndDetails(error).code, /permission-denied/);
  assert.match(error.message, /recovery\.decide/);
  const ledger = store.rows("sensitive_access_ledger");
  const denial = [...ledger.values()].flatMap(doc => doc.entries ?? []).find(entry =>
    entry.actorUid === "support_1" && entry.outcome === "DENIED" && /recovery_decide:REQ-1/.test(entry.purposeRef ?? ""));
  assert.ok(denial, "the capability refusal must be recorded in the hash-chained ledger");
  assert.equal(denial.recordType, "account_recovery");
  assert.equal(store.rows("account_recovery_requests").get("REQ-1").status, "UNDER_REVIEW",
    "a refused decision must not mutate the request");
});

test("a dispute_investigator cannot decide a recovery", async () => {
  const error = await decide(INVESTIGATOR).then(() => null, (e) => e);
  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /permission-denied/);
});

test("a non-admin cannot decide a recovery", async () => {
  const error = await decide(NOT_ADMIN).then(() => null, (e) => e);
  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /permission-denied/);
});

test("an unauthenticated caller is refused before any capability is consulted", async () => {
  const error = await decide(ANONYMOUS).then(() => null, (e) => e);
  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /unauthenticated/);
});

/* ---------------------------------------------------- separation of duties */

test("the review callable persists authenticated provenance consumed by a different decider", async () => {
  const store = new FakeFirestore(seeded({ kind: "NUMBER_CHANGE", reviewers: [] }));
  const { lib } = await loadBackendWithFakeFirestore(store);

  const reviewed = await lib.reviewAccountRecovery.run({
    requestId: "REQ-1",
    // Neither field is trusted from the caller; reviewer identity comes from the signed admin context.
    reviewedBy: "safety_a",
    reviewLog: [{ reviewedBy: "safety_a", reviewedAt: Date.now() }],
  }, SUPPORT);
  assert.equal(reviewed.decision.kind, "GRANT");
  assert.equal(reviewed.decision.requiresDualApproval, true);

  const request = store.rows("account_recovery_requests").get("REQ-1");
  assert.equal(request.reviewedBy, "support_1");
  assert.ok(Number.isFinite(request.reviewedAt));
  assert.deepEqual(request.reviewLog, [{ reviewedBy: "support_1", reviewedAt: request.reviewedAt }]);
  const reviewAudit = sensitiveEntries(store).find(entry => entry.purposeRef === "recovery_review:REQ-1");
  assert.equal(reviewAudit.actorUid, "support_1");
  assert.equal(reviewAudit.outcome, "GRANTED");
  assert.equal(reviewAudit.recordType, "account_recovery");

  const decision = await lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A);
  assert.equal(decision.status, "GRANTED");
  assert.equal(decision.requiresDualApproval, true);
});

test("a dual-capability operator who reviews cannot decide using that same persisted identity", async () => {
  const store = new FakeFirestore(seeded({ kind: "NUMBER_CHANGE", reviewers: [] }));
  const { lib } = await loadBackendWithFakeFirestore(store);
  await lib.reviewAccountRecovery.run({ requestId: "REQ-1" }, SUPER);

  const error = await lib.decideAccountRecovery
    .run({ requestId: "REQ-1", reason: REASON }, SUPER)
    .then(() => null, (e) => e);
  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /permission-denied/);
  assert.match(error.message, /second operator/i);
  assert.equal(store.rows("account_recovery_requests").get("REQ-1").status, "UNDER_REVIEW");
  assert.ok(sensitiveEntries(store).some(entry =>
    entry.actorUid === "super_1" && entry.outcome === "DENIED" && /SELF_REVIEW/.test(entry.denialReason ?? "")));
});

test("review provenance and its sensitive-read audit roll back together when the ledger is unavailable", async () => {
  const store = new FakeFirestore(seeded({ kind: "NUMBER_CHANGE", reviewers: [] }));
  const { lib } = await loadBackendWithFakeFirestore(store);
  const runTransaction = store.runTransaction.bind(store);
  store.runTransaction = (callback, ...args) => runTransaction((transaction) => callback({
    ...transaction,
    get: async (reference) => {
      if (reference.collectionPath === "sensitive_access_ledger") {
        throw new Error("injected recovery review audit outage");
      }
      return transaction.get(reference);
    },
  }), ...args);

  await assert.rejects(
    () => lib.reviewAccountRecovery.run({ requestId: "REQ-1" }, SUPPORT),
    (error) => {
      assert.match(errorCodeAndDetails(error).code, /internal/);
      assert.match(error.message, /could not be audited/);
      assert.match(error.message, /no review result was returned/i);
      return true;
    }
  );
  const request = store.rows("account_recovery_requests").get("REQ-1");
  assert.equal(request.reviewedBy, undefined);
  assert.equal(request.reviewLog.length, 0);
  assert.equal(store.rows("sensitive_access_ledger").size, 0);
});

test("malformed persisted review provenance fails closed before a recovery decision", async () => {
  const seed = seeded({ kind: "NUMBER_CHANGE", reviewers: [] });
  seed.account_recovery_requests["REQ-1"].reviewLog = [{ reviewedBy: null, reviewedAt: Date.now() }];
  const store = new FakeFirestore(seed);
  const { lib } = await loadBackendWithFakeFirestore(store);
  const error = await lib.decideAccountRecovery
    .run({ requestId: "REQ-1", reason: REASON }, SAFETY_A)
    .then(() => null, (e) => e);

  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /failed-precondition/);
  assert.match(error.message, /review history is malformed/i);
  assert.equal(store.rows("account_recovery_requests").get("REQ-1").status, "UNDER_REVIEW");
});

test("a concurrent review cannot commit reviewer data after that same operator's decision", async () => {
  const store = new FakeFirestore(seeded({ kind: "NUMBER_CHANGE", reviewers: [] }));
  const { lib } = await loadBackendWithFakeFirestore(store);
  const results = await Promise.allSettled([
    lib.reviewAccountRecovery.run({ requestId: "REQ-1" }, SUPER),
    lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SUPER),
  ]);
  assert.equal(results[0].status, "fulfilled", "the review either commits first or retries after the decision");

  const request = store.rows("account_recovery_requests").get("REQ-1");
  if (results[1].status === "fulfilled") {
    assert.equal(request.status, "GRANTED");
    assert.notEqual(request.reviewedBy, "super_1", "a grant cannot commit after the same actor's review");
    assert.equal(request.reviewLog?.some(entry => entry.reviewedBy === "super_1"), false);
  } else {
    assert.equal(request.status, "UNDER_REVIEW", "a refused same-operator decision leaves the request open");
    assert.equal(request.reviewedBy, "super_1");
  }
});

test("the REVIEWER cannot also decide, even holding recovery.decide", async () => {
  // The collusion case the two-person rule exists for. safety_a both reviewed and decides -> refused,
  // and the refusal is recorded as SELF_REVIEW rather than silently dropped.
  const store = new FakeFirestore(seeded({ reviewers: ["safety_a"] }));
  const { lib } = await loadBackendWithFakeFirestore(store);
  const error = await lib.decideAccountRecovery
    .run({ requestId: "REQ-1", reason: REASON }, SAFETY_A)
    .then(() => null, (e) => e);
  assert.ok(error, "the same operator must not review and decide");
  assert.match(error.message, /second operator/i);

  // The request is untouched: a refused decision writes no status.
  const after = store.collections.get("account_recovery_requests").get("REQ-1");
  assert.equal(after.status, "UNDER_REVIEW", "a refused decision must not advance the request");

  // And the denial is in the ledger, not merely in the response.
  const ledger = store.collections.get("sensitive_access_ledger");
  const entries = [...(ledger?.values() ?? [])].flatMap((doc) => doc.entries ?? []);
  const denial = entries.find((e) => e.outcome === "DENIED" && /SELF_REVIEW/.test(e.denialReason ?? ""));
  assert.ok(denial, "the self-review attempt must be recorded in the access ledger");
  assert.equal(denial.actorUid, "safety_a");
});

test("a different safety officer may decide what another reviewed", async () => {
  const result = await decide(SAFETY_B, { requestId: "REQ-1", reason: REASON }, seeded({ reviewers: ["safety_a"] }));
  assert.equal(result.decidedBy, "safety_b");
});

test("an applicant cannot decide their own recovery", async () => {
  const error = await decide(SAFETY_A, { requestId: "REQ-1", reason: REASON }, seeded({ applicant: "safety_a" })).then(
    () => null,
    (e) => e
  );
  assert.ok(error);
  assert.match(error.message, /your own recovery/i);
});

test("a recovery that needs dual approval and has NO recorded review is refused", async () => {
  // `requiresDualApproval` is a property of the decision, not of the UI. A NUMBER_CHANGE that skipped the
  // review step must not be grantable by one operator.
  const error = await decide(
    SAFETY_A,
    { requestId: "REQ-1", reason: REASON },
    seeded({ kind: "NUMBER_CHANGE", reviewers: [] })
  ).then(() => null, (e) => e);
  assert.ok(error, "a dual-approval recovery with no reviewer must be refused");
  assert.match(error.message, /review by a different operator/i);
});

/* ---------------------------------------------------------------- the core */

test("a grant is refused while the objection window is still open", async () => {
  const now = Date.now();
  const store = seeded({ kind: "NUMBER_CHANGE" });
  store.account_recovery_requests["REQ-1"].submittedAt = now - 2 * HOUR; // window is 24h
  const error = await decide(SAFETY_A, { requestId: "REQ-1", reason: REASON }, store).then(() => null, (e) => e);
  assert.ok(error, "the objection window must be honoured by the writer, not only by the reader");
  assert.match(error.message, /objection window/i);
});

test("a grant is refused when the evidence does not clear the threshold", async () => {
  const store = seeded();
  store.account_recovery_requests["REQ-1"].evidence = [
    { kind: "SECURITY_QUESTIONS", collectedBy: "support_1", collectedAt: Date.now(), reference: "sq" }, // 10 < 30
  ];
  const error = await decide(SAFETY_A, { requestId: "REQ-1", reason: REASON }, store).then(() => null, (e) => e);
  assert.ok(error);
  assert.match(error.message, /cannot be granted yet/i);
});

/* ------------------------------------------- concurrency, replay, lifecycle */

test("deciding twice confirms the linked audit and never writes a second decision", async () => {
  const store = new FakeFirestore(seeded());
  const { lib } = await loadBackendWithFakeFirestore(store);
  const first = await lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A);
  const second = await lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A);
  assert.equal(first.alreadyDecided, false);
  assert.equal(second.alreadyDecided, true, "a replay must be reported as a replay, not as a fresh grant");
  assert.equal(second.status, "GRANTED");

  const request = store.rows("account_recovery_requests").get("REQ-1");
  assert.equal(typeof request.decisionAuditId, "string", "the grant must retain its atomic audit receipt");
  assert.equal(store.rows("admin_audit").size, 1, "a replay must not duplicate the decision audit");
  const audit = store.rows("admin_audit").get(request.decisionAuditId);
  assert.equal(audit.action, "RECOVERY_DECIDE");
  assert.equal(audit.actor, "safety_a");
  assert.equal(audit.after.requestId, "REQ-1");
  assert.equal(sensitiveEntries(store).filter(entry => entry.purposeRef === "recovery_decide:REQ-1").length, 2,
    "each successful disclosure, including a replay, must append one sensitive-read entry");
});

test("an admin-audit or sensitive-read write failure rolls back the grant and permits one audited retry", async () => {
  for (const failCollection of ["admin_audit", "sensitive_access_ledger"]) {
    const store = new FakeFirestore(seeded());
    const runTransaction = store.runTransaction.bind(store);
    let injectedFailure = true;
    store.runTransaction = (callback, ...args) => runTransaction((transaction) => callback({
      ...transaction,
      set(ref, value, options) {
        if (injectedFailure && ref.collectionPath === failCollection) {
          throw new Error(`injected recovery ${failCollection} write failure`);
        }
        return transaction.set(ref, value, options);
      },
    }), ...args);
    const { lib } = await loadBackendWithFakeFirestore(store);

    await assert.rejects(
      () => lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A),
      error => {
        assert.equal(error.code, "internal", `${failCollection} failure must be client-safe`);
        assert.match(error.message, /decision could not be (?:confirmed|audited)/i);
        return true;
      },
    );
    assert.equal(store.rows("account_recovery_requests").get("REQ-1").status, "UNDER_REVIEW",
      `${failCollection} failure must not leave a grant without its required evidence`);
    assert.equal(store.rows("admin_audit").size, 0, "a failed transaction must not leave a partial admin audit");
    assert.equal(store.rows("sensitive_access_ledger").size, 0,
      "a failed transaction must not leave a partial sensitive-read chain");
    assert.equal(store.rows("admin_audit_reconciliation").size, 0,
      "an uncommitted decision does not need a post-commit reconciliation marker");

    injectedFailure = false;
    const retry = await lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A);
    assert.equal(retry.alreadyDecided, false);
    assert.equal(store.rows("account_recovery_requests").get("REQ-1").status, "GRANTED");
    assert.equal(store.rows("admin_audit").size, 1);
    assert.equal(sensitiveEntries(store).filter(entry => entry.purposeRef === "recovery_decide:REQ-1").length, 1);
  }
});

test("a lost commit response is recovered from the atomic grant-and-audit receipt", async () => {
  const store = new FakeFirestore(seeded());
  const runTransaction = store.runTransaction.bind(store);
  let loseDecisionResponse = true;
  store.runTransaction = async (callback, ...args) => {
    const result = await runTransaction(callback, ...args);
    if (loseDecisionResponse && result?.status === "GRANTED" && result?.alreadyDecided === false) {
      loseDecisionResponse = false;
      const error = new Error("injected committed transaction response loss");
      error.code = "unavailable";
      throw error;
    }
    return result;
  };
  const { lib } = await loadBackendWithFakeFirestore(store);

  await assert.rejects(
    () => lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A),
    error => {
      assert.equal(error.code, "internal");
      assert.match(error.message, /decision could not be confirmed/i);
      return true;
    },
  );
  const committed = store.rows("account_recovery_requests").get("REQ-1");
  assert.equal(committed.status, "GRANTED");
  assert.equal(typeof committed.decisionAuditId, "string");
  assert.equal(store.rows("admin_audit").size, 1,
    "a lost response must not split the committed grant from its audit");

  store.runTransaction = runTransaction;
  const replay = await lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A);
  assert.equal(replay.alreadyDecided, true);
  assert.equal(replay.status, "GRANTED");
  assert.equal(store.rows("admin_audit").size, 1, "the replay must verify, not duplicate, the decision audit");
  assert.equal(sensitiveEntries(store).filter(entry => entry.purposeRef === "recovery_decide:REQ-1").length, 2);
});

test("a legacy GRANTED request links its unique matching audit before acknowledging a replay", async () => {
  const data = seeded({ status: "GRANTED" });
  const request = data.account_recovery_requests["REQ-1"];
  request.decidedBy = "safety_a";
  request.decisionReason = REASON;
  request.requiresDualApproval = false;
  data.admin_audit = {
    "legacy-recovery-audit": {
      action: "RECOVERY_DECIDE",
      targetUid: "worker-9",
      actor: "safety_a",
      capability: "recovery.decide",
      reason: REASON,
      after: { requestId: "REQ-1", status: "GRANTED", requiresDualApproval: false },
    },
  };
  const store = new FakeFirestore(data);
  const { lib } = await loadBackendWithFakeFirestore(store);

  const replay = await lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A);
  assert.equal(replay.alreadyDecided, true);
  assert.equal(store.rows("account_recovery_requests").get("REQ-1").decisionAuditId, "legacy-recovery-audit");
  assert.equal(store.rows("admin_audit").size, 1, "linking a historical audit must not write a duplicate");
  assert.equal(sensitiveEntries(store).filter(entry => entry.purposeRef === "recovery_decide:REQ-1").length, 1);
});

test("a legacy GRANTED request with missing, mismatched, or ambiguous audits is not an audited replay", async () => {
  const matchingAudit = {
    action: "RECOVERY_DECIDE",
    targetUid: "worker-9",
    actor: "safety_a",
    capability: "recovery.decide",
    reason: REASON,
    after: { requestId: "REQ-1", status: "GRANTED", requiresDualApproval: false },
  };
  const cases = [
    { label: "missing", audits: {} },
    { label: "mismatched actor", audits: { "wrong-actor": { ...matchingAudit, actor: "safety_b" } } },
    { label: "ambiguous", audits: { "candidate-a": matchingAudit, "candidate-b": matchingAudit } },
  ];

  for (const { label, audits } of cases) {
    const data = seeded({ status: "GRANTED" });
    data.account_recovery_requests["REQ-1"].decidedBy = "safety_a";
    data.account_recovery_requests["REQ-1"].decisionReason = REASON;
    data.account_recovery_requests["REQ-1"].requiresDualApproval = false;
    data.admin_audit = audits;
    const store = new FakeFirestore(data);
    const { lib } = await loadBackendWithFakeFirestore(store);

    const error = await lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A)
      .then(() => null, e => e);
    assert.ok(error, `${label} legacy audit must stop the replay`);
    assert.match(errorCodeAndDetails(error).code, /failed-precondition/);
    assert.match(error.message, /decision audit.*reconcil/i);
    assert.equal(store.rows("account_recovery_requests").get("REQ-1").decisionAuditId, undefined,
      `${label} legacy evidence must not be linked as a receipt`);
    assert.equal(sensitiveEntries(store).length, 0,
      `${label} legacy evidence must fail before acknowledging/logging a replay`);
    assert.equal(store.rows("admin_audit").size, Object.keys(audits).length,
      `${label} candidate evidence must not be rewritten or duplicated`);
    assert.equal(store.rows("account_recovery_requests").get("REQ-1").status, "GRANTED");
  }
});

test("a second operator deciding an already-decided request is refused", async () => {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore(seeded()));
  await lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A);
  const error = await lib.decideAccountRecovery
    .run({ requestId: "REQ-1", reason: REASON }, SAFETY_B)
    .then(() => null, (e) => e);
  assert.ok(error);
  assert.match(error.message, /already granted/i);
});

test("two operators racing produce exactly one decision", async () => {
  const store = new FakeFirestore(seeded());
  const { lib } = await loadBackendWithFakeFirestore(store);
  const results = await Promise.allSettled([
    lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A),
    lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_B),
  ]);
  const granted = results.filter((r) => r.status === "fulfilled");
  assert.equal(granted.length, 1, "exactly one concurrent decision may succeed");
  const after = store.collections.get("account_recovery_requests").get("REQ-1");
  assert.ok(["safety_a", "safety_b"].includes(after.decidedBy));
});

test("a withdrawn request cannot be decided", async () => {
  const error = await decide(SAFETY_A, { requestId: "REQ-1", reason: REASON }, seeded({ status: "WITHDRAWN" })).then(
    () => null,
    (e) => e
  );
  assert.ok(error);
  assert.match(error.message, /withdrawn/i);
});

test("an unknown request is not-found, not a permission error", async () => {
  const error = await decide(SAFETY_A, { requestId: "NOPE", reason: REASON }).then(() => null, (e) => e);
  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /not-found/);
});

test("a decision without a stated reason is refused", async () => {
  // The reason is delivered to the person; an unexplained grant of control over their account is not
  // reviewable. Same floor as the admin audit builder.
  const error = await decide(SAFETY_A, { requestId: "REQ-1", reason: "ok" }).then(() => null, (e) => e);
  assert.ok(error);
  assert.match(errorCodeAndDetails(error).code, /invalid-argument/);
});

test("a legacy admin passes the gate and the decision is recorded with the actor", async () => {
  const store = new FakeFirestore(seeded());
  const { lib } = await loadBackendWithFakeFirestore(store);
  const result = await lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, LEGACY);
  assert.equal(result.decidedBy, "legacy_1");
  assert.ok(store.writes.length > 0, "the decision must be persisted");
});
