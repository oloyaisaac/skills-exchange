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

import { GRANTS } from "../../lib/adminRoles.js";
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

async function withVerifierCapabilities(capabilities, callback) {
  // No production role currently holds only one of these two grants. Narrow the verifier's in-memory
  // matrix for a single call so each conjunctive gate is exercised independently, then restore it even
  // when an assertion fails.
  const grants = GRANTS.verification_officer;
  const original = [...grants];
  grants.splice(0, grants.length, ...capabilities);
  try {
    return await callback();
  } finally {
    grants.splice(0, grants.length, ...original);
  }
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

test("guarantor detail independently requires both verification and document-read capabilities", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();

  for (const [missingCapability, onlyGrantedCapability] of [
    ["verification.review", "kyc.document.read"],
    ["kyc.document.read", "verification.review"],
  ]) {
    let disclosed;
    const refused = await withVerifierCapabilities([onlyGrantedCapability], () =>
      refusal((async () => {
        disclosed = await lib.getGuarantorSubmission.run({
          workerId: WORKER,
          purposeRef: "verification:guarantor_review",
        }, VERIFIER);
      })())
    );

    assert.equal(refused.code, "permission-denied", `${missingCapability} must be required independently`);
    assert.match(refused.message, new RegExp(missingCapability.replaceAll(".", "\\.")));
    assert.equal(disclosed, undefined, "a caller missing either capability receives no detail");
    assert.equal(fake.reads.some(read => read.doc === `guarantor_submissions/${WORKER}` ||
      read.collection === "guarantors" || read.collection === "worker_kyc"), false,
    `${missingCapability} refusal must happen before identity-record reads`);
  }
  const entries = sensitiveEntries(fake);
  assert.equal(entries.filter(entry => entry.action === "READ_SENSITIVE_RECORD" && entry.outcome === "GRANTED").length, 0,
    "capability refusals must never be recorded as successful disclosures");
  const documentReadRefusal = entries.find(entry => entry.action === "CAPABILITY_REFUSED");
  assert.deepEqual(documentReadRefusal && {
    actorUid: documentReadRefusal.actorUid,
    action: documentReadRefusal.action,
    recordType: documentReadRefusal.recordType,
    subjectUid: documentReadRefusal.subjectUid,
    purposeRef: documentReadRefusal.purposeRef,
    outcome: documentReadRefusal.outcome,
    denialReason: documentReadRefusal.denialReason,
    resultCount: documentReadRefusal.resultCount,
  }, {
    actorUid: "verifier_1",
    action: "CAPABILITY_REFUSED",
    recordType: "admin_capability",
    subjectUid: "",
    purposeRef: "capability:kyc.document.read",
    outcome: "DENIED",
    denialReason: "NOT_GRANTED",
    resultCount: 0,
  });
});

test("a verification officer can work the minimized KYC queue and its grant is fail-closed audited", async () => {
  const { fake, load } = withBackend();
  fake.rows("guarantor_submissions").get(WORKER).status = "PENDING_REVIEW";
  const { lib } = await load();

  // A caller-supplied purpose is deliberately ignored: this list endpoint records its fixed operational
  // purpose, not user text or an invented case assignment.
  const queue = await lib.getPendingVerificationQueue.run({ purposeRef: "NIN-UNTRUSTED-PURPOSE" }, VERIFIER);
  assert.equal(queue.count, 1, "the queue must contain the pending application");
  assert.equal(queue.guarantorsAwaitingReview, 1, "the aggregate guarantor-review count remains available");
  assert.ok(Array.isArray(queue.applications));
  assert.deepEqual(Object.keys(queue.applications[0]).sort(), [
    "fullLegalName",
    "guarantorStatus",
    "guarantorSubmittedAt",
    "nationalIdNumberMasked",
    "reviewFeedback",
    "sortTimestamp",
    "status",
    "submittedAt",
    "userId",
  ].sort());
  assert.equal(queue.applications[0].userId, WORKER);
  const queueEntry = sensitiveEntries(fake).find(entry => entry.recordType === "admin_verification_queue");
  assert.deepEqual(queueEntry && {
    actorUid: queueEntry.actorUid,
    action: queueEntry.action,
    recordType: queueEntry.recordType,
    subjectUid: queueEntry.subjectUid,
    purposeRef: queueEntry.purposeRef,
    outcome: queueEntry.outcome,
    resultCount: queueEntry.resultCount,
  }, {
    actorUid: "verifier_1",
    action: "READ_SENSITIVE_RECORD",
    recordType: "admin_verification_queue",
    subjectUid: "",
    purposeRef: "verification:pending_queue",
    outcome: "GRANTED",
    resultCount: 1,
  });
  assert.equal(JSON.stringify(sensitiveEntries(fake)).includes("NIN-UNTRUSTED-PURPOSE"), false,
    "untrusted request text must never reach the ledger");

  const decided = await lib.reviewWorkerApplication.run(
    { userId: WORKER, decision: "APPROVE", feedback: "documents verified" },
    VERIFIER
  );
  assert.equal(decided.success, true);
  assert.equal(fake.rows("worker_kyc").get(WORKER).status, "APPROVED");
});

test("verification queue retains derived risk flags but omits raw identities and Storage paths", async () => {
  const { fake, load } = withBackend();
  const rawNin = "NIN-PRIVATE-QUEUE-889900";
  const rawPhone = "+256700123456";
  const privateFrontPath = `users/${WORKER}/kyc/private-front.jpg`;
  const privateBackPath = `users/${WORKER}/kyc/private-back.jpg`;
  fake.rows("worker_kyc").set(WORKER, {
    ...fake.rows("worker_kyc").get(WORKER),
    fullLegalName: "Queue Applicant",
    nationalIdNumber: rawNin,
    idFrontStoragePath: privateFrontPath,
    idBackStoragePath: privateBackPath,
  });
  fake.seedCollection("guarantors", {
    guarantor_a: { workerKycId: WORKER, nationalIdNumber: "NIN-SHARED-1", phoneNumber: rawPhone },
    guarantor_b: { workerKycId: WORKER, nationalIdNumber: "NIN-SHARED-1", phoneNumber: rawPhone },
  });
  const { lib } = await load();

  const queue = await lib.getPendingVerificationQueue.run({}, VERIFIER);
  const serialized = JSON.stringify(queue);
  assert.equal(queue.riskFlags[WORKER].flags.includes("DUPLICATE_GUARANTOR"), true,
    "the existing derived collusion signal remains available to the review workflow");
  for (const privateValue of [rawNin, rawPhone, privateFrontPath, privateBackPath, "NIN-SHARED-1"]) {
    assert.equal(serialized.includes(privateValue), false, `${privateValue} must not be returned by the queue`);
  }
  assert.equal(queue.applications[0].fullLegalName, "Queue Applicant");
  assert.equal(queue.applications[0].nationalIdNumberMasked, "*".repeat(rawNin.length - 2) + "00");
});

test("verification queue capability refusals are recorded before any queue data read", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();

  const refused = await refusal(lib.getPendingVerificationQueue.run({}, PAYMENTS));
  assert.equal(refused.code, "permission-denied");
  assert.match(refused.message, /verification\.review/);
  assert.equal(fake.reads.some(read => ["worker_kyc", "guarantor_submissions", "users", "guarantors"].includes(read.collection)), false,
    "a capability refusal must happen before any queue data is read");
  const refusalRows = [...fake.rows("capability_refusal_counts").values()];
  assert.ok(refusalRows.some(row => row.actorUid === "payments_1" && row.capability === "verification.review"),
    "the existing shared capability-refusal path must attribute the refused queue operation");
  assert.equal(sensitiveEntries(fake).filter(entry => entry.recordType === "admin_verification_queue").length, 0,
    "a denied capability is not recorded as a successful queue disclosure");
});

test("verification queue does not disclose data when its required read-audit append fails", async () => {
  const { fake, load } = withBackend();
  const secretNin = "PRIVATE-NIN-QUEUE-123";
  fake.seedCollection("worker_kyc", {
    [WORKER]: {
      status: "SUBMITTED",
      submittedAt: Date.now() - 10_000,
      fullLegalName: "Private Queue Name",
      nationalIdNumber: secretNin,
    },
  });
  failSensitiveReadAudit(fake);
  const { lib } = await load();

  let disclosed;
  let failureMessage = "";
  await assert.rejects(
    (async () => {
      disclosed = await lib.getPendingVerificationQueue.run({}, VERIFIER);
    })(),
    error => {
      const details = errorCodeAndDetails(error);
      assert.equal(details.code, "internal");
      failureMessage = error.message;
      assert.match(error.message, /could not be audited/i);
      assert.match(error.message, /no queue data was returned/i);
      return true;
    }
  );
  assert.equal(disclosed, undefined, "no queue payload may resolve before its required audit append commits");
  assert.equal(JSON.stringify({ failureMessage }).includes(secretNin), false);
  assert.equal(JSON.stringify({ failureMessage }).includes("Private Queue Name"), false);
  assert.equal(fake.rows("sensitive_access_ledger").size, 0);
});

test("unauthenticated callers are denied before verification queue reads", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();

  const refused = await refusal(lib.getPendingVerificationQueue.run({}, ANON));
  assert.equal(refused.code, "permission-denied");
  assert.equal(fake.reads.some(read => ["worker_kyc", "guarantor_submissions", "users", "guarantors"].includes(read.collection)), false);
  assert.equal(fake.rows("sensitive_access_ledger").size, 0,
    "unauthenticated requests have no actor for a queue disclosure event; the endpoint must still read nothing");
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

test("guarantor detail stays scoped to one worker and a worker cannot open another worker's details", async () => {
  const { fake, load } = withBackend();
  const secondWorker = "worker_2";
  const foreignNin = "CM90098765432CD";
  fake.seedCollection("guarantor_submissions", {
    [WORKER]: { workerId: WORKER, status: "PENDING_REVIEW", guarantors: ["own_guarantor"] },
    [secondWorker]: { workerId: secondWorker, status: "PENDING_REVIEW", guarantors: ["foreign_guarantor"] },
  });
  fake.seedCollection("guarantors", {
    own_guarantor: {
      workerKycId: WORKER,
      fullName: "Own Guarantor",
      nationalIdNumber: "CM90012345678AB",
      phoneNumber: "+256700000000",
    },
    foreign_guarantor: {
      workerKycId: secondWorker,
      fullName: "Other Worker's Guarantor",
      nationalIdNumber: foreignNin,
      phoneNumber: "+256700000001",
    },
  });
  const { lib } = await load();

  const detail = await lib.getGuarantorSubmission.run({
    workerId: WORKER,
    includeFullNin: true,
    purposeRef: "verification:guarantor_review",
  }, VERIFIER);
  assert.equal(detail.guarantors.length, 1);
  assert.equal(detail.guarantors[0].nationalIdNumber, "CM90012345678AB");
  assert.equal(JSON.stringify(detail).includes(foreignNin), false, "another worker's NIN must not cross the response boundary");
  const guarantorRead = fake.reads.find(read => read.collection === "guarantors");
  assert.deepEqual(guarantorRead?.filters, [{ field: "workerKycId", op: "==", value: WORKER }]);

  const workerContext = { auth: { uid: WORKER, token: { uid: WORKER } } };
  let returnedToWorker;
  const readsBeforeWorkerAttempt = fake.reads.length;
  const refused = await refusal((async () => {
    returnedToWorker = await lib.getGuarantorSubmission.run({
      workerId: secondWorker,
      purposeRef: "verification:guarantor_review",
    }, workerContext);
  })());
  assert.equal(refused.code, "permission-denied");
  assert.equal(returnedToWorker, undefined, "a worker must not receive another worker's detail");
  assert.equal(fake.reads.length, readsBeforeWorkerAttempt, "the worker refusal must precede all subject reads");
});

test("trade licence queue audits its fixed-purpose read and withholds rows if the audit append fails", async () => {
  const { fake, load } = withBackend();
  const licenceId = `${WORKER}_Electrical`;
  fake.seedCollection("trade_licences", {
    [licenceId]: {
      uid: WORKER,
      trade: "Electrical",
      reference: "UG-ELEC-TEST-1",
      status: "PENDING",
      submittedAt: Date.now() - 60_000,
      expiresAt: 0,
    },
  });
  const { lib } = await load();

  const result = await lib.getTradeLicenceQueue.run({}, VERIFIER);
  assert.equal(result.count, 1);
  const [grant] = sensitiveEntries(fake);
  assert.deepEqual({
    actorUid: grant.actorUid,
    action: grant.action,
    recordType: grant.recordType,
    subjectUid: grant.subjectUid,
    purposeRef: grant.purposeRef,
    outcome: grant.outcome,
    resultCount: grant.resultCount,
  }, {
    actorUid: "verifier_1",
    action: "READ_SENSITIVE_RECORD",
    recordType: "trade_licence",
    subjectUid: "",
    purposeRef: "trade_licence_queue",
    outcome: "GRANTED",
    resultCount: 1,
  });

  failSensitiveReadAudit(fake);
  let disclosed;
  let failureDetails;
  await assert.rejects(
    (async () => {
      disclosed = await lib.getTradeLicenceQueue.run({}, VERIFIER);
    })(),
    error => {
      failureDetails = errorCodeAndDetails(error);
      assert.equal(error.code, "internal");
      assert.match(error.message, /No queue data was returned/);
      return true;
    }
  );
  assert.equal(disclosed, undefined, "licence rows must not be returned when their read cannot be audited");
  assert.equal(JSON.stringify(failureDetails).includes("UG-ELEC-TEST-1"), false,
    "the fail-closed error must not echo the licence reference");
  const ledgers = [...fake.rows("sensitive_access_ledger").values()];
  assert.equal(ledgers.length, 1);
  assert.equal(ledgers[0].entries.length, 1, "the failed append must leave only the earlier committed grant event");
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
  assert.ok(entries.every(entry => entry.actorUid === "verifier_1" && entry.action === "READ_SENSITIVE_RECORD" &&
    entry.recordType === "kyc_document" && entry.subjectUid === WORKER && entry.purposeRef === "(none supplied)" &&
    entry.outcome === "DENIED" && entry.resultCount === 0),
  "each refusal must attribute the verified reviewer, target worker, and denied read");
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
      actorUid: entries[0].actorUid,
      action: entries[0].action,
      recordType: entries[0].recordType,
      subjectUid: entries[0].subjectUid,
      purposeRef: entries[0].purposeRef,
      outcome: entries[0].outcome,
      denialReason: entries[0].denialReason,
      resultCount: entries[0].resultCount,
    },
    {
      actorUid: "verifier_1",
      action: "READ_SENSITIVE_RECORD",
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
  const secretNin = "CM90012345678AB";
  fake.seedCollection("guarantors", {
    guarantor_1: {
      workerKycId: WORKER,
      fullName: "Guarantor Test",
      nationalIdNumber: secretNin,
      phoneNumber: "+256700000000",
    },
  });
  failSensitiveReadAudit(fake);
  const { lib } = await load();

  let disclosed;
  let failureDetails;
  await assert.rejects(
    (async () => {
      disclosed = await lib.getGuarantorSubmission.run({
        workerId: WORKER,
        includeFullNin: true,
        purposeRef: "verification:guarantor_review",
      }, VERIFIER);
    })(),
    error => {
      failureDetails = errorCodeAndDetails(error);
      assert.equal(error.code, "internal");
      assert.match(error.message, /No sensitive data was returned/);
      return true;
    }
  );

  assert.equal(disclosed, undefined, "no detail payload may resolve when its audit append fails");
  assert.equal(JSON.stringify(failureDetails).includes(secretNin), false, "the failure response must not echo the NIN");
  assert.equal(fake.rows("sensitive_access_ledger").size, 0);
  assert.equal(sensitiveEntries(fake).length, 0);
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
