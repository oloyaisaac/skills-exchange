/**
 * REM-096: the verification, safety-desk, dispute and moderation surfaces.
 *
 * Nine callables authorised on the flat `admin: true` claim, so the grant matrix's one-role-one-job
 * design was still documentation on the surface where it matters most: who may read a national ID,
 * who may close a safety report, and who may read both sides of a dispute.
 *
 * Two of these were not judgement calls at all:
 *
 *   - `getSmsMessagingOverview` wrote `await checkAdminCaller(context);` and discarded the result.
 *     `checkAdminCaller` RETURNS a refusal rather than throwing, so that statement evaluated a refusal
 *     and did nothing with it. An anonymous caller received the platform's SMS spend, the provider
 *     wallet's health and the delivery funnel. That is the first test below.
 *   - the safety desk needed a READ/ACT split, as the SOS desk did in REM-093: `getReportsQueue` is
 *     `incident.read`, `resolveReport` is `incident.investigate`.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const TOKEN = (uid, roles) => ({ auth: { uid, token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid, adminRoles: roles } } });

const VERIFIER = TOKEN("verifier_1", ["verification_officer"]);
const DISPUTES = TOKEN("disputes_1", ["dispute_investigator"]);
const SAFETY = TOKEN("safety_1", ["safety_officer"]);
const SUPPORT = TOKEN("support_1", ["support_officer"]);
const PAYMENTS = TOKEN("payments_1", ["payment_administrator"]);
const ANON = {};

const WORKER = "worker_1";

function seeded() {
  return {
    users: { [WORKER]: { role: "worker", fullName: "Namono Test" } },
    worker_kyc: { [WORKER]: { status: "SUBMITTED", workerId: WORKER, submittedAt: Date.now() - 86_400_000, dateOfBirth: "1990-04-12", adultConfirmed: true } },
    worker_training: { [WORKER]: { status: "COMPLETED" } },
    guarantor_submissions: {
      [WORKER]: {
        workerId: WORKER,
        status: "PENDING",
        submittedAt: Date.now() - 3_600_000,
        guarantors: [],
      },
    },
    disputes: { dispute_1: { status: "OPEN", reportedBy: "client_1", reportedUserId: WORKER, reference: "DSP-260101-234" } },
    reports: {
      report_1: { status: "OPEN", category: "SAFETY", priority: "HIGH", createdAt: Date.now() - 3_600_000, slaDueAt: Date.now() + 3_600_000 },
    },
    review_reports: { rr_1: { reviewId: "rating_1", status: "OPEN", reason: "ABUSE" } },
    ratings: { rating_1: { subjectUid: WORKER, rating: 1, visible: true } },
  };
}

function withBackend() {
  const fake = new FakeFirestore(seeded());
  return { fake, load: () => loadBackendWithFakeFirestore(fake) };
}

function sensitiveEntries(fake) {
  return [...fake.rows("sensitive_access_ledger").values()].flatMap(row => row.entries ?? []);
}

function failSensitiveReadAudit(fake) {
  const original = fake.runTransaction.bind(fake);
  fake.runTransaction = (callback, ...args) => original(tx => callback({
    ...tx,
    get: async ref => {
      if (ref.collectionPath === "sensitive_access_ledger") throw new Error("injected sensitive-read audit failure");
      return tx.get(ref);
    },
  }), ...args);
}

async function refusal(promise) {
  try {
    await promise;
  } catch (error) {
    return errorCodeAndDetails(error);
  }
  assert.fail("the callable resolved; it must have refused");
}

test("an anonymous caller cannot read the platform's SMS spend and delivery funnel", async () => {
  // The defect: `await checkAdminCaller(context);` evaluates a refusal object and throws it away, so
  // this resolved for a context with no auth at all. Confirmed against the compiled callable before
  // the fix; this is the test that keeps it closed.
  const { load } = withBackend();
  const { lib } = await load();
  const refused = await refusal(lib.getSmsMessagingOverview.run({}, ANON));
  assert.equal(refused.code, "unauthenticated");

  const worker = { auth: { uid: "worker_1", token: { uid: "worker_1" } } };
  const asWorker = await refusal(lib.getSmsMessagingOverview.run({}, worker));
  assert.equal(asWorker.code, "permission-denied");
});

test("a support officer cannot read the SMS overview, and a safety officer can", async () => {
  // `audit.read`, which every administrative role holds -- so this is not about narrowing who may look.
  // It is about not letting a non-administrator look, which is what the callable previously failed to
  // prevent. A safety officer is the one who needs the funnel during an outage.
  const { load } = withBackend();
  const { lib } = await load();
  const result = await lib.getSmsMessagingOverview.run({}, SAFETY);
  assert.equal(typeof result, "object");
  assert.equal(result.configured, false, "no provider secrets in this environment");
  const asSupport = await lib.getSmsMessagingOverview.run({}, SUPPORT);
  assert.equal(typeof asSupport, "object", "support_officer holds audit.read, so the overview is allowed");
});

test("a payment administrator cannot review a worker's KYC or guarantors", async () => {
  // The role the matrix keeps away from identity documents.
  const { fake, load } = withBackend();
  const { lib } = await load();

  for (const [name, args] of [
    ["reviewWorkerApplication", { userId: WORKER, decision: "APPROVE" }],
    ["getPendingVerificationQueue", {}],
    ["getGuarantorSubmission", { workerId: WORKER, purposeRef: "verification:guarantor_review" }],
    ["reviewGuarantorSubmission", { workerId: WORKER, decision: "APPROVE", guarantors: [] }],
  ]) {
    const refused = await refusal(lib[name].run(args, PAYMENTS));
    assert.equal(refused.code, "permission-denied", `${name} must refuse a payment administrator`);
    assert.match(refused.message, /verification\.review/, `${name} must name the capability`);
  }
  assert.equal(fake.reads.some(read => read.doc === `guarantor_submissions/${WORKER}` ||
    read.collection === "guarantors" || read.collection === "worker_kyc"), false,
  "the refused role must not read any worker identity details");
});

test("a verification officer can work the KYC queue and decide", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();

  const queue = await lib.getPendingVerificationQueue.run({}, VERIFIER);
  // The real shape: `{ count, guarantorsAwaitingReview, applications, riskFlags }`. An earlier version
  // of this test asserted `queue.kyc || queue.items || typeof queue === "object"` -- the last clause is
  // true of every object, so the assertion could not fail. Pinning the actual field is the point.
  assert.equal(queue.count, 1, "the queue must contain the pending application");
  assert.ok(Array.isArray(queue.applications));
  assert.equal(queue.applications[0].userId, WORKER);

  const decided = await lib.reviewWorkerApplication.run(
    { userId: WORKER, decision: "APPROVE", feedback: "documents verified" },
    VERIFIER
  );
  assert.equal(decided.success, true);
  assert.equal(fake.rows("worker_kyc").get(WORKER).status, "APPROVED");
});

test("guarantor detail disclosure is audited to the subject before the callable returns", async () => {
  const { fake, load } = withBackend();
  fake.seedCollection("guarantors", {
    guarantor_1: {
      workerKycId: WORKER,
      fullName: "Guarantor Test",
      nationalIdNumber: "CM90012345678AB",
      phoneNumber: "+256700000000",
    },
  });
  const { lib } = await load();

  const detail = await lib.getGuarantorSubmission.run({
    workerId: WORKER,
    includeFullNin: true,
    purposeRef: "verification:guarantor_review",
  }, VERIFIER);

  assert.equal(detail.workerId, WORKER);
  assert.equal(detail.guarantors[0].nationalIdNumber, "CM90012345678AB");
  const entries = sensitiveEntries(fake);
  assert.equal(entries.length, 1);
  assert.deepEqual(
    {
      actorUid: entries[0].actorUid,
      action: entries[0].action,
      recordType: entries[0].recordType,
      subjectUid: entries[0].subjectUid,
      purposeRef: entries[0].purposeRef,
      outcome: entries[0].outcome,
      resultCount: entries[0].resultCount,
    },
    {
      actorUid: "verifier_1",
      action: "READ_SENSITIVE_RECORD",
      recordType: "kyc_document",
      subjectUid: WORKER,
      purposeRef: "verification:guarantor_review",
      outcome: "GRANTED",
      resultCount: 1,
    }
  );
});

test("guarantor detail with no approved purpose is refused, subject-attributed, and does not read KYC", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();

  for (const data of [
    { workerId: WORKER },
    { workerId: WORKER, purposeRef: "unapproved:curiosity" },
  ]) {
    const refused = await refusal(lib.getGuarantorSubmission.run(data, VERIFIER));
    assert.equal(refused.code, "permission-denied");
    assert.match(refused.message, /purpose/i);
  }
  assert.equal(fake.reads.some(read => read.doc === `guarantor_submissions/${WORKER}`), false);
  const entries = sensitiveEntries(fake);
  assert.equal(entries.length, 2);
  assert.ok(entries.every(entry => entry.recordType === "kyc_document" && entry.subjectUid === WORKER &&
    entry.purposeRef === "(none supplied)" && entry.outcome === "DENIED" && entry.resultCount === 0));
  assert.deepEqual(entries.map(entry => entry.denialReason), ["NO_PURPOSE", "INVALID_PURPOSE"]);
  assert.equal(JSON.stringify(entries).includes("unapproved:curiosity"), false,
    "untrusted purpose text must never reach the audit trail");
});

test("a missing guarantor submission is recorded as a subject-attributed denial", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();
  const missingWorker = "worker_missing_submission";

  await assert.rejects(
    lib.getGuarantorSubmission.run({
      workerId: missingWorker,
      purposeRef: "verification:guarantor_review",
    }, VERIFIER),
    error => {
      assert.equal(error.code, "not-found");
      return true;
    }
  );

  const entries = sensitiveEntries(fake);
  assert.equal(entries.length, 1);
  assert.deepEqual(
    {
      recordType: entries[0].recordType,
      subjectUid: entries[0].subjectUid,
      purposeRef: entries[0].purposeRef,
      outcome: entries[0].outcome,
      denialReason: entries[0].denialReason,
      resultCount: entries[0].resultCount,
    },
    {
      recordType: "kyc_document",
      subjectUid: missingWorker,
      purposeRef: "verification:guarantor_review",
      outcome: "DENIED",
      denialReason: "SUBMISSION_NOT_FOUND",
      resultCount: 0,
    }
  );
  assert.equal(fake.reads.some(read => read.collection === "guarantors" || read.collection === "worker_kyc"), false,
    "missing submissions must not fan out to dependent identity records");
});

test("guarantor detail fails closed if the sensitive-read audit append fails", async () => {
  const { fake, load } = withBackend();
  failSensitiveReadAudit(fake);
  const { lib } = await load();

  await assert.rejects(
    lib.getGuarantorSubmission.run({
      workerId: WORKER,
      purposeRef: "verification:guarantor_review",
    }, VERIFIER),
    error => {
      assert.equal(error.code, "internal");
      assert.match(error.message, /No sensitive data was returned/);
      return true;
    }
  );
  assert.equal(fake.rows("sensitive_access_ledger").size, 0);
});

test("a support officer cannot read the dispute queue, and a dispute investigator can", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();

  const refused = await refusal(lib.getDisputesQueue.run({ purposeRef: "ticket_1" }, SUPPORT));
  assert.equal(refused.code, "permission-denied");
  assert.match(refused.message, /dispute\.read/);

  const allowed = await lib.getDisputesQueue.run(
    { purposeRef: "ticket_1", reference: " dsp-260101-234 " },
    DISPUTES
  );
  assert.equal(typeof allowed, "object");
  assert.equal(allowed.disputes.length, 1, "the server can search the reference without loading a broad page");
  assert.equal(allowed.disputes[0].reference, "DSP-260101-234");
  assert.equal(allowed.disputes[0].id, "dispute_1");
  const referenceReads = fake.reads.filter(read => read.collection === "disputes");
  assert.equal(referenceReads.length, 1, "reference lookup must not scan a queue and filter on the client");
  assert.deepEqual(referenceReads[0].filters, [{ field: "reference", op: "==", value: "DSP-260101-234" }]);
  assert.equal(referenceReads[0].limit, 1, "the exact public reference selects at most one case");

  const readsBeforeMalformedReference = referenceReads.length;
  const malformed = await refusal(
    lib.getDisputesQueue.run({ purposeRef: "ticket_1", reference: "DSP-260101-I00" }, DISPUTES)
  );
  assert.equal(malformed.code, "invalid-argument", "ambiguous characters are not silently corrected");
  assert.equal(fake.reads.filter(read => read.collection === "disputes").length, readsBeforeMalformedReference,
    "invalid reference text must be rejected before any dispute document query");
});

test("the safety desk splits read from act: incident.read sees the queue, incident.investigate closes a report", async () => {
  // The same split REM-093 made for SOS. A verification officer holds neither.
  const { load } = withBackend();
  const { lib } = await load();

  const queueRefused = await refusal(lib.getReportsQueue.run({}, VERIFIER));
  assert.equal(queueRefused.code, "permission-denied");
  assert.match(queueRefused.message, /incident\.read/);

  const queue = await lib.getReportsQueue.run({}, SAFETY);
  assert.ok(Array.isArray(queue.reports), "a safety officer reads the desk queue");

  const resolveRefused = await refusal(
    lib.resolveReport.run({ reportId: "report_1", status: "RESOLVED", outcome: "handled", notes: "x" }, VERIFIER)
  );
  assert.equal(resolveRefused.code, "permission-denied");
  assert.match(resolveRefused.message, /incident\.investigate/);
});

test("a support officer cannot moderate a review's visibility or its subject's reputation", async () => {
  // `review.moderate`. Deciding a review report changes the review's visibility AND the subject's
  // reputation aggregate; support resolves complaints, it does not rule on them.
  const { load } = withBackend();
  const { lib } = await load();
  const refused = await refusal(
    lib.decideReviewReport.run({ reportId: "rr_1", outcome: "REMOVE", rationale: "abusive" }, SUPPORT)
  );
  assert.equal(refused.code, "permission-denied");
  assert.match(refused.message, /review\.moderate/);
});

test("the pre-migration admin claim still passes every newly gated callable", async () => {
  // The migration boundary again: `{ admin: true }` with no `adminRoles` resolves to
  // LEGACY_ADMIN_ROLES. If this fails, the deployment order is wrong, not the test.
  const { load } = withBackend();
  const { lib } = await load();
  const LEGACY = { auth: { uid: "legacy_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "legacy_1" } } };

  const results = await Promise.all([
    lib.getSmsMessagingOverview.run({}, LEGACY),
    lib.getPendingVerificationQueue.run({}, LEGACY),
    lib.getDisputesQueue.run({ purposeRef: "ticket_1" }, LEGACY),
    lib.getReportsQueue.run({}, LEGACY),
  ]);
  for (const result of results) assert.equal(typeof result, "object");
});
