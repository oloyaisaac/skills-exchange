/**
 * SAFETY-014: an account recovery is decided by `recovery.decide`, by a SECOND operator.
 *
 * `reviewAccountRecovery` only reads and reports. Nothing in the backend wrote a decision, so
 * `recovery.decide` was enforced at zero call sites: the capability was declared, granted to
 * `safety_officer`, and never asked for. The two-person rule the grant matrix documents -- a support
 * officer opens the request, a safety officer decides it -- existed only in prose.
 *
 * These tests exercise the callable, because the pure `decideRecovery` core was already correct: the
 * defects were (a) no writer at all, and (b) nothing that could see WHO was asking, which is where
 * separation of duties lives.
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

test("deciding twice returns the recorded outcome instead of writing a second decision", async () => {
  const { lib } = await loadBackendWithFakeFirestore(new FakeFirestore(seeded()));
  const first = await lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A);
  const second = await lib.decideAccountRecovery.run({ requestId: "REQ-1", reason: REASON }, SAFETY_A);
  assert.equal(first.alreadyDecided, false);
  assert.equal(second.alreadyDecided, true, "a replay must be reported as a replay, not as a fresh grant");
  assert.equal(second.status, "GRANTED");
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
