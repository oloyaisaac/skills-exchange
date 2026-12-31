/** Integrated read-only dashboard callables: auth/MFA, role gates, minimized rows, and fail-closed audit. */
import test from "node:test";
import assert from "node:assert/strict";

import { errorCodeAndDetails, FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const NOW = Date.now();
const MFA = { firebase: { sign_in_second_factor: "phone" } };
const OPERATOR = (uid, roles) => ({
  auth: {
    uid,
    token: { uid, admin: true, adminRoles: roles, auth_time: Math.floor(NOW / 1000), ...MFA },
  },
});
const CALLABLES = ["getAdminAccess", "getOperatorDashboardQueue"];

function seed(extra = {}) {
  return {
    platform_config: { callableCatalogue: { callables: CALLABLES } },
    session_revocations: {},
    ...extra,
  };
}

async function harness(extra = {}) {
  const store = new FakeFirestore(seed(extra));
  const { lib } = await loadBackendWithFakeFirestore(store);
  return { store, queue: (data, caller) => lib.getOperatorDashboardQueue.run(data, caller) };
}

function codeIs(expected) {
  return (error) => {
    assert.equal(errorCodeAndDetails(error).code, expected);
    return true;
  };
}

function sensitiveEntries(store) {
  return [...store.rows("sensitive_access_ledger").values()].flatMap((row) => row.entries ?? []);
}

test("queue callable refuses anonymous and non-MFA admin requests before reading queue data", async () => {
  const { store, queue } = await harness({ worker_kyc: { private_worker: { status: "SUBMITTED" } } });
  await assert.rejects(() => queue({ kind: "kyc" }, {}), codeIs("unauthenticated"));
  await assert.rejects(
    () => queue({ kind: "kyc" }, { auth: { uid: "no_mfa", token: { admin: true, adminRoles: ["verification_officer"] } } }),
    (error) => {
      assert.equal(errorCodeAndDetails(error).code, "failed-precondition");
      assert.match(error.message, /multi-factor/i);
      return true;
    }
  );
  assert.equal(store.reads.some((read) => read.collection === "worker_kyc"), false);
  assert.equal(sensitiveEntries(store).length, 0);
});

test("the capability gate and five-role allowlist both run before queue reads", async () => {
  const { store, queue } = await harness({ support_tickets: {
    ticket_private: { ownerUid: "customer", reference: "SUP-261124-222", status: "OPEN", updatedAt: NOW },
  } });

  // Operations Manager is in the dashboard allowlist, but job.monitor does not imply support access.
  await assert.rejects(
    () => queue({ kind: "support" }, OPERATOR("ops_1", ["operations_manager"])),
    codeIs("permission-denied")
  );
  // A mixed set can hold the capability but is outside the current dashboard role allowlist.
  await assert.rejects(
    () => queue({ kind: "support" }, OPERATOR("mixed_1", ["support_officer", "payment_administrator"])),
    codeIs("permission-denied")
  );
  assert.equal(store.reads.some((read) => read.collection === "support_tickets"), false);
  assert.equal(sensitiveEntries(store).length, 0);
  const refusalCounts = [...store.rows("capability_refusal_counts").values()];
  assert.equal(refusalCounts.length, 2);
  assert.deepEqual(refusalCounts.map((row) => row.actorUid).sort(), ["mixed_1", "ops_1"]);
  assert.ok(refusalCounts.every((row) => row.capability === "support.ticket.manage" && row.count === 1));
});

test("all four read callables return minimized allowlist projections and append sensitive-read audit entries", async () => {
  const { store, queue } = await harness({
    worker_kyc: {
      worker_private_kyc: {
        status: "SUBMITTED",
        submittedAt: NOW - 5_000,
        fullLegalName: "KYC Private Name",
        nationalIdNumber: "NIN-PRIVATE-123456",
        idFrontStoragePath: "users/worker_private_kyc/kyc/front.jpg",
        idBackStoragePath: "users/worker_private_kyc/kyc/back.jpg",
        reviewFeedback: "KYC private reviewer note",
        phoneNumber: "UG_TEST_PHONE_PRIVATE_FIELD",
      },
    },
    guarantor_submissions: {
      worker_private_guarantor: {
        status: "PENDING_REVIEW",
        submittedAt: NOW - 8_000,
        workerId: "worker_private_guarantor",
        guarantors: [{ fullName: "Guarantor Private Name", nationalIdNumber: "NIN-GUARANTOR-123" }],
        groupPhotoStoragePath: "users/worker_private_guarantor/guarantors/group.jpg",
        reviewFeedback: "Guarantor private note",
      },
    },
    worker_training: {
      worker_private_training: {
        reviewStatus: "PENDING_REVIEW",
        status: "IN_PROGRESS",
        reviewRequestedAt: NOW - 7_000,
        workerId: "worker_private_training",
        trainingEvidencePath: "private/training/evidence.mp4",
        reviewerNote: "Training private note",
      },
    },
    disputes: {
      internal_dispute_document_id: {
        reference: "DSP-261124-222",
        status: "ESCALATED",
        createdAt: NOW - 6_000,
        updatedAt: NOW - 3_000,
        responseDeadline: NOW + 60_000,
        appeal: { submittedAt: NOW - 1_000, outcome: "FILED", grounds: "Private appeal grounds" },
        reportedBy: "customer_private_uid",
        reportedUserId: "worker_private_uid",
        description: "Private dispute statement",
        evidence: [{ path: "private/dispute/evidence.jpg" }],
        amountUgx: 800_000,
        paymentReference: "secret-payment-reference",
      },
      unrelated_dispute_document_id: {
        reference: "DSP-261124-223",
        status: "OPEN",
        createdAt: NOW - 7_000,
        reportedBy: "unrelated_private_uid",
        description: "Unrelated private dispute statement",
      },
    },
    support_tickets: {
      support_ticket_private_id: {
        reference: "SUP-261124-223",
        ownerUid: "customer_private_uid",
        status: "OPEN",
        createdAt: NOW - 9_000,
        updatedAt: NOW - 4_000,
        subject: "Private support subject",
        message: "Private support message",
        email: "person@example.invalid",
      },
      support_own_ticket: {
        reference: "SUP-261124-224",
        ownerUid: "support_1",
        status: "OPEN",
        createdAt: NOW - 11_000,
        updatedAt: NOW - 2_000,
        subject: "The operator's own ticket is not part of their queue",
      },
    },
  });

  const kyc = await queue({ kind: "kyc", limit: 50 }, OPERATOR("verifier_1", ["verification_officer"]));
  assert.equal(kyc.kind, "kyc");
  assert.equal(kyc.count, 2);
  assert.equal(kyc.hasMore, false);
  assert.deepEqual(kyc.rows.map((row) => row.reviewType).sort(), ["GUARANTOR", "KYC"]);
  for (const row of kyc.rows) {
    assert.deepEqual(Object.keys(row).sort(), ["createdAt", "deadline", "reviewType", "status", "updatedAt"]);
    assert.equal(row.updatedAt, null);
  }

  const training = await queue({ kind: "training", limit: 50 }, OPERATOR("verifier_1", ["verification_officer"]));
  assert.deepEqual(training.rows, [{
    status: "IN_PROGRESS",
    createdAt: NOW - 7_000,
    updatedAt: null,
    deadline: null,
  }]);
  assert.equal(training.count, 1);

  const disputes = await queue(
    { kind: "disputes", limit: 50, purposeRef: "dsp-261124-222" },
    OPERATOR("dispute_1", ["dispute_investigator"])
  );
  assert.equal(disputes.count, 1);
  assert.equal(disputes.hasMore, false);
  assert.deepEqual(disputes.rows, [{
    reference: "DSP-261124-222",
    status: "ESCALATED",
    createdAt: NOW - 6_000,
    updatedAt: NOW - 3_000,
    deadline: NOW + 60_000,
    appealState: "FILED",
  }]);

  const support = await queue({ kind: "support", limit: 50 }, OPERATOR("support_1", ["support_officer"]));
  assert.deepEqual(support.rows, [{
    reference: "SUP-261124-223",
    status: "OPEN",
    createdAt: NOW - 9_000,
    updatedAt: NOW - 4_000,
    deadline: null,
  }]);

  const serialized = JSON.stringify({ kyc, training, disputes, support });
  assert.doesNotMatch(serialized, /worker_private|customer_private|KYC Private|NIN-|NationalId|nationalIdNumber|\.jpg|\.mp4|Private (?:reviewer|note|appeal|dispute|support)|secret-payment|person@example/);
  assert.doesNotMatch(serialized, /internal_dispute_document_id|support_ticket_private_id|support_own_ticket/);

  const entries = sensitiveEntries(store);
  assert.equal(entries.length, 4);
  assert.deepEqual(entries.map((entry) => entry.recordType).sort(), [
    "admin_dashboard_dispute_queue",
    "admin_dashboard_kyc_queue",
    "admin_dashboard_support_queue",
    "admin_dashboard_training_queue",
  ]);
  assert.ok(entries.every((entry) => entry.outcome === "GRANTED" && entry.resultCount > 0));
  assert.ok(entries.every((entry) => entry.actorUid && entry.subjectUid === ""));
  assert.equal(entries.find((entry) => entry.recordType === "admin_dashboard_dispute_queue").purposeRef,
    "operator_dashboard:disputes:DSP-261124-222");
  assert.ok(entries.every((entry) => !/worker_private|customer_private|NIN-|@|\+256|Private|secret/i.test(entry.purposeRef)));

  const expectedSelectedFields = {
    worker_kyc: ["status", "submittedAt"],
    guarantor_submissions: ["status", "submittedAt"],
    worker_training: ["status", "reviewRequestedAt"],
    disputes: [
      "reference",
      "status",
      "workflowStatus",
      "createdAt",
      "submittedAt",
      "updatedAt",
      "responseDeadline",
      "appeal.submittedAt",
      "appeal.outcome",
    ],
    support_tickets: ["reference", "status", "createdAt", "updatedAt", "ownerUid"],
  };
  for (const [collection, fields] of Object.entries(expectedSelectedFields)) {
    const read = store.reads.find((entry) => entry.collection === collection);
    assert.ok(read, `${collection} must be read server-side by the callable`);
    assert.ok(Number.isInteger(read.limit) && read.limit >= 1 && read.limit <= 100, `${collection} query is bounded`);
    assert.deepEqual(read.selectedFields, fields, `${collection} must fetch only its approved summary fields`);
  }
  const disputeQuery = store.reads.find((entry) => entry.collection === "disputes");
  assert.deepEqual(disputeQuery.filters, [{ field: "reference", op: "==", value: "DSP-261124-222" }]);
});

test("dispute purpose input accepts only opaque DSP references or fixed non-personal purpose codes", async () => {
  const { store, queue } = await harness({ disputes: {
    internal_dispute_id: { reference: "DSP-261124-222", status: "OPEN", createdAt: NOW },
    unrelated_dispute_id: { reference: "DSP-261124-223", status: "OPEN", createdAt: NOW - 1 },
  } });
  const operator = OPERATOR("dispute_1", ["dispute_investigator"]);
  for (const purposeRef of [
    "Jane Doe",
    "person@example.invalid",
    "UG_TEST_PHONE_PRIVATE_FIELD",
    "NIN-123456789",
    "customer_private_uid",
    "DSP-261124-PRIVATE",
  ]) {
    await assert.rejects(
      () => queue({ kind: "disputes", purposeRef }, operator),
      codeIs("invalid-argument")
    );
  }
  assert.equal(store.reads.some((read) => read.collection === "disputes"), false);
  assert.equal(sensitiveEntries(store).length, 0);

  const accepted = await queue({ kind: "disputes", purposeRef: "daily_triage" }, operator);
  assert.equal(accepted.count, 2);
  assert.equal(accepted.hasMore, false);
  assert.equal(sensitiveEntries(store)[0].purposeRef, "operator_dashboard:disputes:DAILY_TRIAGE");
});

test("dashboard queue data is withheld when the sensitive-read audit commit fails", async () => {
  const { store, queue } = await harness({ support_tickets: {
    support_private_id: {
      reference: "SUP-261124-223",
      ownerUid: "customer_private_uid",
      status: "OPEN",
      createdAt: NOW - 1_000,
      updatedAt: NOW,
      message: "Do not disclose without a durable audit row.",
    },
  } });
  const originalRunTransaction = store.runTransaction.bind(store);
  store.runTransaction = (callback, ...args) => originalRunTransaction((tx) => callback({
    ...tx,
    get: async (ref) => {
      if (ref.collectionPath === "sensitive_access_ledger") throw new Error("injected sensitive-read audit failure");
      return tx.get(ref);
    },
  }), ...args);

  await assert.rejects(
    () => queue({ kind: "support" }, OPERATOR("support_1", ["support_officer"])),
    (error) => {
      assert.equal(errorCodeAndDetails(error).code, "internal");
      assert.match(error.message, /could not be audited/i);
      assert.match(error.message, /no queue data was returned/i);
      return true;
    }
  );
  assert.equal(store.rows("sensitive_access_ledger").size, 0);
});

test("all four dashboard queues withhold results when their sensitive-read audit append fails", async () => {
  const cases = [
    {
      kind: "kyc",
      data: { kind: "kyc" },
      operator: OPERATOR("verifier_1", ["verification_officer"]),
      seed: { worker_kyc: { kyc_private: { status: "SUBMITTED", submittedAt: NOW - 1_000 } } },
    },
    {
      kind: "training",
      data: { kind: "training" },
      operator: OPERATOR("verifier_1", ["verification_officer"]),
      seed: { worker_training: { training_private: { reviewStatus: "PENDING_REVIEW", status: "IN_PROGRESS", reviewRequestedAt: NOW - 1_000 } } },
    },
    {
      kind: "disputes",
      data: { kind: "disputes", purposeRef: "DAILY_TRIAGE" },
      operator: OPERATOR("dispute_1", ["dispute_investigator"]),
      seed: { disputes: { dispute_private: { reference: "DSP-261124-222", status: "OPEN", createdAt: NOW } } },
    },
    {
      kind: "support",
      data: { kind: "support" },
      operator: OPERATOR("support_1", ["support_officer"]),
      seed: { support_tickets: {
        support_private: {
          reference: "SUP-261124-223",
          ownerUid: "customer_private_uid",
          status: "OPEN",
          createdAt: NOW - 1_000,
          updatedAt: NOW,
        },
      } },
    },
  ];

  for (const entry of cases) {
    const { store, queue } = await harness(entry.seed);
    const originalRunTransaction = store.runTransaction.bind(store);
    store.runTransaction = (callback, ...args) => originalRunTransaction((tx) => callback({
      ...tx,
      get: async (ref) => {
        if (ref.collectionPath === "sensitive_access_ledger") throw new Error("injected sensitive-read audit failure");
        return tx.get(ref);
      },
    }), ...args);

    await assert.rejects(
      () => queue(entry.data, entry.operator),
      (error) => {
        assert.equal(errorCodeAndDetails(error).code, "internal", `${entry.kind} must fail closed`);
        assert.match(error.message, /could not be audited/i);
        assert.match(error.message, /no queue data was returned/i);
        return true;
      }
    );
    assert.equal(store.rows("sensitive_access_ledger").size, 0, `${entry.kind} must not claim a committed audit`);
  }
});

test("queue argument validation rejects extra fields, invalid limits, and missing dispute purposes", async () => {
  const { store, queue } = await harness();
  const operator = OPERATOR("verifier_1", ["verification_officer"]);
  for (const data of [
    { kind: "kyc", extra: true },
    { kind: "support", capabilities: ["support.ticket.manage"] },
    { kind: "support", adminRoles: ["support_officer"] },
    { kind: "unknown" },
    { kind: "kyc", limit: 0 },
    { kind: "kyc", limit: 101 },
    { kind: "disputes" },
    { kind: "support", purposeRef: "DAILY_TRIAGE" },
  ]) {
    await assert.rejects(() => queue(data, operator), codeIs("invalid-argument"));
  }
  assert.equal(store.reads.some((read) => ["worker_kyc", "worker_training", "disputes", "support_tickets"].includes(read.collection)), false);
  assert.equal(sensitiveEntries(store).length, 0);
});
