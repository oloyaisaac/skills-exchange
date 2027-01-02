/**
 * R07: executable Firestore security-rules tests.
 *
 * The review's verdict rested on rules behaviour that nobody had executed: "no public read",
 * "the owner cannot forge escrow", "deletion is possible". Those were read from source. This file
 * runs them against the local emulator for every actor the rules distinguish: anonymous, an
 * unrelated signed-in account, the job owner, the assigned provider, the account owner and an admin.
 *
 * Each negative test changes exactly one thing relative to a request the rules accept, so a failure
 * names the rule that denied it (escrow, money, ownership or PIN) rather than "some rule".
 *
 * Run with `npm test` inside `rules-test/`; CI wraps it in `firebase emulators:exec`.
 * Storage rules cannot run here (they need the Storage emulator) and are covered by
 * `storage.rules.check.mjs`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import { addDoc, doc, getDoc, setDoc, updateDoc, deleteDoc, deleteField, collection, getDocs, runTransaction, query, where, orderBy, documentId, limit, limitToLast, startAfter, getDocsFromServer, writeBatch } from "firebase/firestore";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..");

const OWNER = "owner_uid";
const WORKER = "worker_uid";
const STRANGER = "stranger_uid";
const ADMIN = "admin_uid";
const JOB = "job_completed";     // COMPLETED, proof submitted: the escrow-forgery scenario
const JOB_LIVE = "job_live";     // ACCEPTED_FUNDED: the provider's own progress scenario
const JOB_REQUEST = "job_request"; // REQUESTED: the owner's own pricing scenario
const QUOTE = "quote_1";         // N8: a PENDING quote owned by WORKER

let env;

const nowSeconds = () => Math.floor(Date.now() / 1000);
const freshAuth = () => ({ auth_time: nowSeconds() });
const staleAuth = () => ({ auth_time: nowSeconds() - 3600 });
const adminAuth = () => ({ admin: true, auth_time: nowSeconds() });
const roleAuth = (...roles) => ({ admin: true, adminRoles: roles, auth_time: nowSeconds() });
const enforcementState = (uid, overrides = {}) => ({
  schemaVersion: 1,
  targetUid: uid,
  revision: 1,
  permanentCapabilities: [],
  restrictionUntil: {},
  ...overrides,
});

const baseJob = (overrides = {}) => ({
  postedByUid: OWNER,
  assignedProviderUid: WORKER,
  assignedProviderId: WORKER,
  status: "COMPLETED",
  escrowStatus: "PROOF_SUBMITTED",
  postedByResident: "Resident",
  budget: 50000,
  grandTotal: 55000,
  platformFee: 5000,
  laborTotal: 50000,
  materialsSubtotal: 0,
  ...overrides,
});

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-skills-exchange",
    firestore: { rules: readFileSync(join(repoRoot, "firestore.rules"), "utf8") },
  });
});

test.after(async () => {
  await env?.cleanup();
});

test.beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "jobs", JOB), baseJob());
    await setDoc(doc(db, "jobs", JOB_LIVE), baseJob({ status: "ACCEPTED_FUNDED", escrowStatus: "FUNDS_LOCKED_IN_ESCROW" }));
    await setDoc(doc(db, "jobs", JOB_REQUEST), baseJob({
      status: "REQUESTED",
      escrowStatus: "QUOTE_PENDING",
      assignedProviderUid: null,
      assignedProviderId: null,
    }));
    await setDoc(doc(db, "users", OWNER), { fullName: "Owner", phoneNumber: "+256700000001" });
    // Client write gates consult only this bounded, server-owned aggregate. History remains separate.
    for (const uid of [OWNER, WORKER, STRANGER, ADMIN]) {
      await setDoc(doc(db, "users", uid, "enforcement", "current"), enforcementState(uid));
    }
    // Legacy-only rows remain in fixtures so the compatibility fallback is exercised, but only
    // when canonical `status` is absent. A conflicting `status` always wins; the dedicated KYC
    // authorization test below pins the current server-written shape and stale-alias rejection.
    await setDoc(doc(db, "worker_kyc", OWNER), { kycStatus: "APPROVED" });
    await setDoc(doc(db, "worker_kyc", WORKER), { kycStatus: "APPROVED" });
    // F-4.2: the real field is `status` (the activation gate reads exactly that); the old fixture
    // used `completed`, so a test could not have caught a rule that gated on the wrong field.
    await setDoc(doc(db, "worker_training", OWNER), { status: "IN_PROGRESS", totalModules: 3 });
    await setDoc(doc(db, "worker_training", WORKER), { status: "COMPLETED", totalModules: 3 });
    await setDoc(doc(db, "providers", OWNER), { name: "Provider", neighborhood: "Kawempe" });
    // A suspended worker's catalogue row: the state `resolveDispute`/admin writes, which the owner
    // must not be able to undo from a client.
    await setDoc(doc(db, "providers", WORKER), {
      name: "Worker", neighborhood: "Kawempe", isActivated: false,
    });
    await setDoc(doc(db, "notifications", "n1"), { userId: OWNER, body: "hello" });
    await setDoc(doc(db, "momo_transactions", "t1"), { userId: OWNER, amountUgx: 1000 });
    await setDoc(doc(db, "momo_transactions", "t2"), { clientUid: OWNER, amount: 1000, currency: "UGX" });
    await setDoc(doc(db, "momo_transactions", "t2", "events", "event_0000000001"), {
      sequence: 1, kind: "COLLECTION_RESERVED", transactionId: "t2", clientUid: OWNER,
    });
    await setDoc(doc(db, "payment_receipts", "receipt_owner"), {
      receiptType: "COLLECTION", payerUid: OWNER, jobId: JOB, amountUgx: 1000,
      currency: "UGX", status: "SUCCESSFUL", historyAtMillis: 1,
    });
    await setDoc(doc(db, "job_secrets", JOB), { pinHash: "hash", salt: "salt", attempts: 0 });
    // R08: the money books.
    await setDoc(doc(db, "wallets", WORKER), { uid: WORKER, balanceUgx: 25000 });
    await setDoc(doc(db, "wallet_entries", "e1"), { uid: WORKER, kind: "EARNING", amountUgx: 25000, direction: "CREDIT" });
    await setDoc(doc(db, "wallet_withdrawals", "w1"), { uid: WORKER, amountUgx: 10000, status: "PROCESSING" });
    await setDoc(doc(db, "payouts", "PAYOUT-1"), { payoutId: "PAYOUT-1", jobId: JOB, workerId: WORKER, amount: 50000 });
    await setDoc(doc(db, "materialAdvances", JOB), { jobId: JOB, requestedBy: OWNER, workerId: WORKER, advanceAmount: 20000, status: "PENDING" });
    await setDoc(doc(db, "platform_fees", "FEE-1"), { jobId: JOB, platformFeeUgx: 5000 });
    await setDoc(doc(db, "reconciliation_reports", "r1"), { checked: 1 });
    await setDoc(doc(db, "reconciliation_cases", "case1"), { status: "AWAITING_EVIDENCE", openedBy: ADMIN });
    await setDoc(doc(db, "reconciliation_cases", "case1", "evidence_fingerprints", "e1"), { sha256: "a".repeat(64) });
    // AUDIT-R39 / REM-050: the payload must mirror `FirebaseService.sendChatMessage` EXACTLY —
    // `senderId`, `text`, `timestamp`, `jobId`, and nothing else. This seed used to carry a
    // `senderName` the client had stopped sending, which made the seed match the rule instead of
    // the app: the rule demanded that field, the client never wrote it, every real send was denied,
    // and this file stayed green. A seed that is easier to satisfy than reality hides the bug it
    // is supposed to catch.
    await setDoc(doc(db, "jobs", JOB, "messages", "m1"), {
      senderId: OWNER, text: "hi", jobId: JOB, timestamp: 1,
    });
    // AUDIT-R35: these four collections carried real access rules and appeared in no test at all.
    await setDoc(doc(db, "disputes", "d1"), {
      jobId: JOB, reportedBy: OWNER, reportedUserId: WORKER, status: "OPEN",
    });
    // REM-037: what `deleteMyAccount` leaves behind when the REPORTER has departed -- their uid and
    // words replaced, the complaint itself and its subject intact.
    await setDoc(doc(db, "disputes", "d_redacted"), {
      jobId: JOB,
      reportedBy: "[deleted account]",
      reportedUserId: WORKER,
      disputeReason: "WORK_NOT_DONE",
      description: "[deleted account]",
      status: "OPEN",
      redactedForDeletion: true,
    });
    // PHASE 4 / §11: one agreement, with both parties named. Written here as the Admin SDK would
    // leave it -- the collection takes no client writes at all.
    await setDoc(doc(db, "agreements", `AGREEMENT-${JOB}`), {
      agreementRef: `AGREEMENT-${JOB}`,
      jobId: JOB,
      parties: [{ uid: OWNER, role: "client" }, { uid: WORKER, role: "provider" }],
      versions: [],
      acceptances: [],
    });
    await setDoc(doc(db, "refunds", "r1"), { jobId: JOB, amount: 50000, status: "PENDING" });
    await setDoc(doc(db, "momo_payouts", "p1"), { jobId: JOB, workerId: WORKER, amount: 25000 });
    await setDoc(doc(db, "admin_audit", "a1"), {
      action: "WORKER_SUSPEND", targetUid: WORKER, actor: ADMIN, reason: "audit",
    });
    // N8: a PENDING quote on the live job, submitted by WORKER.
    await setDoc(doc(db, "job_quotes", QUOTE), {
      jobId: JOB_LIVE,
      workerId: WORKER,
      workerName: "Worker",
      proposedRate: 20000,
      proposedHours: 2,
      totalQuoteMinor: 40000,
      status: "PENDING",
    });
  });
});

const seedEnforcementState = async (uid, overrides = {}) => env.withSecurityRulesDisabled(async (context) => {
  await setDoc(doc(context.firestore(), "users", uid, "enforcement", "current"), enforcementState(uid, overrides));
});

// Rules seed data only: the production activation writer is the atomic Admin callable. Direct quote tests
// that are about a different gate must explicitly establish this prerequisite rather than inheriting an
// inactive/default provider row and passing for the wrong reason.
const seedActivatedProviders = async (...uids) => env.withSecurityRulesDisabled(async (context) => {
  const db = context.firestore();
  for (const uid of uids) {
    await setDoc(doc(db, "users", uid), { fullName: "Worker" }, { merge: true });
    await setDoc(doc(db, "providers", uid), { name: "Worker", isActivated: true }, { merge: true });
  }
});

const as = (uid, token) => env.authenticatedContext(uid, token).firestore();

/**
 * GAP-008 AC3: give an account the server-stamped age confirmation that job creation now requires.
 *
 * `withSecurityRulesDisabled` because `confirmAgeEligibility` writes these fields through the Admin
 * SDK -- the rules deliberately REFUSE a client write to any of the three, which the tests below
 * assert separately. Seeding with rules disabled is therefore the same shape as the real write path,
 * not a bypass invented for the test.
 */
const confirmAge = async (uid) => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(
      doc(context.firestore(), "users", uid),
      { adultConfirmed: true, ageConfirmedAt: Date.now() - 60_000, agePolicyVersion: "2026-11-24" },
      { merge: true }
    );
  });
};

const anon = () => env.unauthenticatedContext().firestore();

test("the canonical enforcement aggregate is readable only by its subject and never client-writable", async () => {
  const own = doc(as(OWNER, freshAuth()), "users", OWNER, "enforcement", "current");
  const other = doc(as(STRANGER, freshAuth()), "users", OWNER, "enforcement", "current");
  await assertSucceeds(getDoc(own));
  await assertFails(getDoc(other));
  await assertFails(setDoc(own, enforcementState(OWNER)));
  await assertFails(updateDoc(own, { permanentCapabilities: ["post_job"] }));
  await assertFails(deleteDoc(own));
});

test("post_job Rules gate uses the canonical aggregate, fails closed, and honors expiry", async () => {
  await confirmAge(OWNER);
  const create = (id) => setDoc(doc(as(OWNER, freshAuth()), "jobs", id), {
    postedByUid: OWNER, status: "REQUESTED", escrowStatus: "QUOTE_PENDING", budget: 50000,
  });

  await seedEnforcementState(OWNER, { restrictionUntil: { post_job: new Date(Date.now() + 60_000) } });
  await assertFails(create("job_post_job_restricted"));

  await seedEnforcementState(OWNER, { restrictionUntil: { post_job: new Date(Date.now() - 60_000) } });
  await assertSucceeds(create("job_post_job_expired"));

  await env.withSecurityRulesDisabled(ctx => deleteDoc(doc(ctx.firestore(), "users", OWNER, "enforcement", "current")));
  await assertFails(create("job_post_job_missing_state"));

  await seedEnforcementState(OWNER, { restrictionUntil: { post_job: 1 } });
  await assertFails(create("job_post_job_malformed_state"));

  // A present null is not an omitted expiry. It is malformed canonical state and must not fall
  // through the Rules reader as though the capability had no deadline.
  await seedEnforcementState(OWNER, { restrictionUntil: { post_job: null } });
  await assertFails(create("job_post_job_null_deadline"));
});

test("send_message Rules gate the direct job-chat write on canonical state", async () => {
  const create = (id) => setDoc(doc(as(OWNER, freshAuth()), "jobs", JOB, "messages", id), {
    senderId: OWNER, text: "message", jobId: JOB, timestamp: 7,
  });
  await seedEnforcementState(OWNER, { restrictionUntil: { send_message: new Date(Date.now() + 60_000) } });
  await assertFails(create("message_restricted"));

  await seedEnforcementState(OWNER, { restrictionUntil: { send_message: new Date(Date.now() - 60_000) } });
  await assertSucceeds(create("message_expired"));

  await env.withSecurityRulesDisabled(ctx => deleteDoc(doc(ctx.firestore(), "users", OWNER, "enforcement", "current")));
  await assertFails(create("message_missing_state"));

  await seedEnforcementState(OWNER, { restrictionUntil: { send_message: "not-a-timestamp" } });
  await assertFails(create("message_malformed_state"));

  await seedEnforcementState(OWNER, { restrictionUntil: { send_message: null } });
  await assertFails(create("message_null_deadline"));
});

test("accept_job Rules gate blocks direct quote creation from a restricted worker", async () => {
  const quote = (id) => setDoc(doc(as(WORKER, freshAuth()), "job_quotes", id), {
    jobId: JOB_REQUEST, workerId: WORKER, workerName: "Worker", proposedRate: 20000,
    proposedHours: 2, totalQuoteMinor: 40000, status: "PENDING",
  });

  await seedActivatedProviders(WORKER);
  await seedEnforcementState(WORKER, { restrictionUntil: { accept_job: new Date(Date.now() + 60_000) } });
  await assertFails(quote("quote_accept_job_restricted"));

  await seedEnforcementState(WORKER, { restrictionUntil: { accept_job: new Date(Date.now() - 60_000) } });
  await assertSucceeds(quote("quote_accept_job_expired"));

  await env.withSecurityRulesDisabled(ctx => deleteDoc(doc(ctx.firestore(), "users", WORKER, "enforcement", "current")));
  await assertFails(quote("quote_accept_job_missing_state"));

  await seedEnforcementState(WORKER, { permanentCapabilities: ["accept_job"] });
  await assertFails(quote("quote_accept_job_permanent"));

  await seedEnforcementState(WORKER, { restrictionUntil: { accept_job: null } });
  await assertFails(quote("quote_accept_job_null_deadline"));
});

test("reconciliation cases require fresh admin reads and are client-immutable", async () => {
  const caseDoc = (db) => doc(db, "reconciliation_cases", "case1");
  await assertFails(getDoc(caseDoc(anon())));
  await assertFails(getDoc(caseDoc(as(OWNER, freshAuth()))));
  await assertSucceeds(getDoc(caseDoc(as(ADMIN, adminAuth()))));
  const evidenceDoc = (db) => doc(db, "reconciliation_cases", "case1", "evidence_fingerprints", "e1");
  await assertFails(getDoc(evidenceDoc(anon())));
  await assertFails(getDoc(evidenceDoc(as(OWNER, freshAuth()))));
  await assertSucceeds(getDoc(evidenceDoc(as(ADMIN, adminAuth()))));
  for (const token of [{ admin: true }, { admin: true, auth_time: nowSeconds() - 3600 },
    { admin: true, auth_time: nowSeconds() + 120 }, { admin: true, auth_time: "not-a-time" }]) {
    const db = as(ADMIN, token);
    await assertFails(getDoc(caseDoc(db)));
    await assertFails(getDoc(evidenceDoc(db)));
    await assertFails(getDocs(collection(db, "reconciliation_cases")));
    await assertFails(getDocs(collection(db, "reconciliation_cases", "case1", "evidence_fingerprints")));
  }
  await assertSucceeds(getDocs(collection(as(ADMIN, adminAuth()), "reconciliation_cases")));
  await assertSucceeds(getDocs(collection(as(ADMIN, adminAuth()), "reconciliation_cases", "case1", "evidence_fingerprints")));
  for (const client of [as(OWNER, freshAuth()), as(ADMIN, adminAuth())]) {
    await assertFails(setDoc(doc(client, "reconciliation_cases", "case1", "evidence_fingerprints", "new"), { sha256: "fake" }));
    await assertFails(updateDoc(evidenceDoc(client), { sha256: "fake" }));
    await assertFails(deleteDoc(evidenceDoc(client)));
    await assertFails(setDoc(doc(client, "reconciliation_cases", "new"), { status: "APPROVED" }));
    await assertFails(updateDoc(caseDoc(client), { status: "APPROVED" }));
    await assertFails(deleteDoc(caseDoc(client)));
  }
});

// ---------------------------------------------------------------- public reads (REM-010)

test("job documents are not world-readable and not readable by unrelated accounts", async () => {
  await assertFails(getDoc(doc(anon(), "jobs", JOB)));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "jobs", JOB)));
  await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), "jobs", JOB)));
  await assertSucceeds(getDoc(doc(as(WORKER, freshAuth()), "jobs", JOB)));
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "jobs", JOB)));
});

test("an agreement is readable by its two parties and nobody else", async () => {
  // PHASE 4 / §11. The point of an immutable, content-addressed agreement is that either party can
  // download the exact text they signed; it is not a public document, and an unrelated account has no
  // business reading the price two other people settled on.
  const ref = `AGREEMENT-${JOB}`;
  await assertFails(getDoc(doc(anon(), "agreements", ref)));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "agreements", ref)));
  await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), "agreements", ref)));
  await assertSucceeds(getDoc(doc(as(WORKER, freshAuth()), "agreements", ref)));
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "agreements", ref)));
});

test("a client cannot write the agreed total it will later dispute against", async () => {
  // PHASE 4 / §11. `agreedTotalUgx` is written by `acceptJobAgreement` when both parties accept. It is
  // the figure a dispute is argued against, so a client that could write it could name any price and
  // then dispute the difference. `serverOwnedJobFieldsTouched` enumerates names, so this test is what
  // keeps that list honest for the three fields this feature added.
  for (const actor of [OWNER, WORKER]) {
    for (const field of ["agreedTotalUgx", "agreementBindingVersion", "agreementContentHash"]) {
      await assertFails(updateDoc(doc(as(actor, freshAuth()), "jobs", JOB), { [field]: 1 }));
    }
  }
  // No positive control here on purpose. `jobs` update carries several other constraints (ownership,
  // escrow state, priced-amount pins) that a control write would have to satisfy, and any field I
  // picked would be asserting that unrelated rule rather than this one. The three denials above are
  // specific: each fails because `serverOwnedJobFieldsTouched` names the field, and removing an entry
  // from that list makes exactly one of them pass..
});

test("D-2026-11-24-48: a client cannot write the payout it would be paid", async () => {
  // `escrowRelease` pays `workerNetEarningsUgx` VERBATIM rather than recomputing, which is exactly what
  // makes a committed price trustworthy -- and exactly what makes this field the most valuable thing a
  // client could ever write on a job. A forged snapshot names its own payout and the release path
  // honours it.
  //
  // The whole snapshot is enumerated in `serverOwnedJobFieldsTouched`, and each denial below fails for
  // that reason: removing one entry from the list makes exactly one of these pass.
  const snapshotFields = [
    "workerNetEarningsUgx",
    "customerTotalUgx",
    "commissionUgx",
    "maintenanceUgx",
    "platformFeeUgx",
    "pricingSnapshotVersion",
    "pricingSnapshotSource",
    "pricingPolicyVersion",
    "pricingCommissionBps",
    "pricingMaintenanceBps",
    "additionalChargesUgx",
  ];
  for (const actor of [OWNER, WORKER]) {
    for (const field of snapshotFields) {
      await assertFails(updateDoc(doc(as(actor, freshAuth()), "jobs", JOB), { [field]: 1 }));
    }
  }
  // No positive control, for the same reason the agreed-total test gives: a `jobs` update has other
  // preconditions, so an allowed write would prove those and not this rule.
});

test("no client may write an agreement, including a party", async () => {
  // This is the §11 authorization rule that rules CANNOT express: the document holds both parties'
  // acceptances in one blob, so a client that could write it could accept on the other party's
  // behalf. Therefore the whole collection is Admin SDK only -- `proposeJobAgreement` and
  // `acceptJobAgreement`, which run `acceptAgreement()` and refuse an actor who is not the party
  // whose acceptance it is.
  const ref = `AGREEMENT-${JOB}`;
  const forged = { parties: [{ uid: OWNER, role: "client" }, { uid: WORKER, role: "provider" }], acceptances: [] };
  for (const actor of [OWNER, WORKER]) {
    await assertFails(setDoc(doc(as(actor, freshAuth()), "agreements", ref), forged));
    await assertFails(updateDoc(doc(as(actor, freshAuth()), "agreements", ref), { acceptances: [] }));
    await assertFails(deleteDoc(doc(as(actor, freshAuth()), "agreements", ref)));
  }
});

test("an unfiltered job listing is denied, so jobs cannot be enumerated", async () => {
  await assertFails(getDocs(collection(as(OWNER, freshAuth()), "jobs")));
  await assertFails(getDocs(collection(anon(), "jobs")));
});

test("public profiles and verification decisions are server-only; contact threads are participant-readable and append-only", async () => {
  const threadId = "public_contact_thread_rule_test";
  await seed("users", "users", OWNER, { initialRole: "RESIDENT" });
  await seed("users", "users", WORKER, { initialRole: "WORKER" });
  await seed("provider_directory", "provider_directory", WORKER, { published: true, photoStoragePath: "private" });
  await seed("verified_provider_skills", "verified_provider_skills", "skill_rule_test", {
    workerUid: WORKER, serviceId: "srv_008", status: "APPROVED",
  });
  await seed("public_provider_service_requests", "public_provider_service_requests", "request_rule_test", {
    requesterUid: OWNER, providerUid: WORKER, participantUids: [OWNER, WORKER], serviceId: "srv_008", message: "Fix a leak", status: "OPEN",
  });
  await seed("provider_contact_threads", "provider_contact_threads", threadId, {
    requesterUid: OWNER,
    providerUid: WORKER,
    participantUids: [OWNER, WORKER],
    providerDisplayName: "Worker",
    lastMessageAt: Date.now(),
    lastMessagePreview: "Hello",
  });
  await seed(`provider_contact_threads/${threadId}/messages`, "provider_contact_threads", "message_rule_test", {
    authorUid: OWNER, body: "Hello", createdAt: Date.now(),
  });

  await assertFails(getDoc(doc(as(OWNER, {}), "provider_directory", WORKER)));
  // The profile callable projects verified service decisions; raw evidence and decisions are never a
  // client-readable source of truth. Pin every direct access mode for ordinary users and admins.
  const verifiedSkillRef = (db) => doc(db, "verified_provider_skills", "skill_rule_test");
  for (const client of [anon(), as(OWNER, {}), as(WORKER, {}), as(ADMIN, adminAuth())]) {
    await assertFails(getDoc(verifiedSkillRef(client)));
  }
  for (const client of [as(WORKER, {}), as(ADMIN, adminAuth())]) {
    await assertFails(getDocs(collection(client, "verified_provider_skills")));
    await assertFails(setDoc(doc(client, "verified_provider_skills", "forged"), {
      workerUid: WORKER, serviceId: "srv_008", status: "APPROVED",
    }));
    await assertFails(updateDoc(verifiedSkillRef(client), { status: "REVOKED" }));
    await assertFails(deleteDoc(verifiedSkillRef(client)));
  }
  await assertFails(getDoc(doc(as(WORKER, {}), "public_provider_service_requests", "request_rule_test")));
  await assertFails(getDoc(doc(as(OWNER, {}), "public_provider_service_requests", "request_rule_test")));
  await assertSucceeds(getDoc(doc(as(OWNER, {}), "provider_contact_threads", threadId)));
  await assertSucceeds(getDoc(doc(as(WORKER, {}), "provider_contact_threads", threadId)));
  await assertFails(getDoc(doc(as(STRANGER, {}), "provider_contact_threads", threadId)));
  await assertSucceeds(getDoc(doc(as(OWNER, {}), "provider_contact_threads", threadId, "messages", "message_rule_test")));
  await assertSucceeds(getDoc(doc(as(WORKER, {}), "provider_contact_threads", threadId, "messages", "message_rule_test")));
  await assertFails(getDoc(doc(as(STRANGER, {}), "provider_contact_threads", threadId, "messages", "message_rule_test")));

  // The Admin-SDK-only UID fence applies both to thread parents/children and the public-photo owner
  // upload path. It is deliberately not client-readable or removable.
  await seed("account_deletion_locks", "account_deletion_locks", WORKER, {
    uid: WORKER, status: "PURGING", startedAt: Date.now(),
  });
  await assertFails(getDoc(doc(as(OWNER, {}), "provider_contact_threads", threadId)));
  await assertFails(getDoc(doc(as(OWNER, {}), "provider_contact_threads", threadId, "messages", "message_rule_test")));
  await assertFails(getDoc(doc(as(WORKER, {}), "account_deletion_locks", WORKER)));
  await assertFails(updateDoc(doc(as(WORKER, {}), "account_deletion_locks", WORKER), { status: "PURGED" }));
  await env.withSecurityRulesDisabled(async (context) => {
    await deleteDoc(doc(context.firestore(), "account_deletion_locks", WORKER));
  });

  await assertFails(setDoc(doc(as(OWNER, {}), "provider_contact_threads", "forged"), {
    requesterUid: OWNER, providerUid: STRANGER, participantUids: [OWNER, STRANGER],
  }));
  await assertFails(addDoc(collection(as(OWNER, {}), "provider_contact_threads", threadId, "messages"), {
    authorUid: OWNER, body: "forged client write", createdAt: Date.now(),
  }));
  await assertFails(updateDoc(doc(as(OWNER, {}), "provider_contact_threads", threadId), { participantUids: [OWNER, STRANGER] }));

  const purgingThreadId = "public_contact_thread_purging_rule_test";
  await seed("provider_contact_threads", "provider_contact_threads", purgingThreadId, {
    requesterUid: OWNER,
    providerUid: WORKER,
    participantUids: [OWNER, WORKER],
    deletionStatus: "PURGING",
  });
  await seed(`provider_contact_threads/${purgingThreadId}/messages`, "provider_contact_threads", "message_purging_rule_test", {
    authorUid: OWNER, body: "Being removed", createdAt: Date.now(),
  });
  await assertFails(getDoc(doc(as(OWNER, {}), "provider_contact_threads", purgingThreadId)));
  await assertFails(getDoc(doc(as(WORKER, {}), "provider_contact_threads", purgingThreadId, "messages", "message_purging_rule_test")));
});

test("chat messages are readable only by a job participant or the author", async () => {
  await assertFails(getDoc(doc(anon(), "jobs", JOB, "messages", "m1")));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "jobs", JOB, "messages", "m1")));
  await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), "jobs", JOB, "messages", "m1")));
  await assertSucceeds(getDoc(doc(as(WORKER, freshAuth()), "jobs", JOB, "messages", "m1")));

  // FULL-029: real query/rules contract for the bounded live tail + strictly older pages.
  // Equal timestamps deliberately span the 200-row live boundary. No Android SDK claim.
  await env.withSecurityRulesDisabled(async context => {
    const adminDb = context.firestore();
    const batch = writeBatch(adminDb);
    for (let i = 0; i < 205; i++) {
      batch.set(doc(adminDb, "jobs", JOB, "messages", `history_${String(i).padStart(3, "0")}`), {
        senderId: OWNER, text: `message ${i}`, jobId: JOB, timestamp: 10,
      });
    }
    await batch.commit();
  });
  const reader = as(OWNER, freshAuth());
  const messages = collection(reader, "jobs", JOB, "messages");
  const tail = await assertSucceeds(getDocsFromServer(query(messages,
    orderBy("timestamp"), orderBy(documentId()), limitToLast(200))));
  assert.equal(tail.size, 200);
  assert.equal(tail.docs[0].id, "history_005");
  assert.equal(tail.docs.at(-1).id, "history_204");
  const before = { id: tail.docs[0].id, timestamp: tail.docs[0].get("timestamp") };
  const olderQuery = query(messages, orderBy("timestamp", "desc"), orderBy(documentId(), "desc"),
    startAfter(before.timestamp, before.id), limit(101));
  const older = await assertSucceeds(getDocsFromServer(olderQuery));
  assert.deepEqual(older.docs.map(row => row.id),
    ["history_004", "history_003", "history_002", "history_001", "history_000", "m1"]);
  assert.equal(new Set([...tail.docs, ...older.docs].map(row => row.id)).size, 206);
  // Value cursors survive legitimate retention removing the cursor row after it was displayed.
  await env.withSecurityRulesDisabled(context => deleteDoc(doc(context.firestore(), "jobs", JOB, "messages", before.id)));
  const replay = await assertSucceeds(getDocsFromServer(olderQuery));
  assert.deepEqual(replay.docs.map(row => row.id), older.docs.map(row => row.id));
  const stranger = as(STRANGER, freshAuth());
  await assertFails(getDocsFromServer(query(collection(stranger, "jobs", JOB, "messages"),
    orderBy("timestamp", "desc"), orderBy(documentId(), "desc"), limit(101))));
  const worker = as(WORKER, freshAuth());
  await assertSucceeds(getDocsFromServer(query(collection(worker, "jobs", JOB, "messages"),
    orderBy("timestamp", "desc"), orderBy(documentId(), "desc"), limit(101))));

});

test("a chat message is append-only: the author cannot rewrite it or move it", async () => {
  // AUDIT-R39: `update` was granted to the author with only `senderId` pinned. That let an author
  // rewrite the words after the other party had read them, and — because `update` cannot change
  // which document a write targets but CAN change a field the rules compare — move the message to
  // another `jobId`, where a different set of participants could read it. Nothing in this repo
  // updates a message, so the grant was dead code that widened the attack surface.
  await assertFails(updateDoc(doc(as(OWNER, freshAuth()), "jobs", JOB, "messages", "m1"), { text: "rewritten" }));
  await assertFails(updateDoc(doc(as(OWNER, freshAuth()), "jobs", JOB, "messages", "m1"), { jobId: JOB_LIVE }));
  // Not even a participant who is not the author.
  await assertFails(updateDoc(doc(as(WORKER, freshAuth()), "jobs", JOB, "messages", "m1"), { text: "x" }));
  // Not an admin either: the conversation is evidence, and an operator must not be able to edit it.
  await assertFails(updateDoc(doc(as(ADMIN, adminAuth()), "jobs", JOB, "messages", "m1"), { text: "x" }));
});

test("a chat message cannot be deleted, by anyone", async () => {
  // Deletion would destroy the record the other party is relying on. The `delete: if false` was
  // already correct; it simply had no test, so a future edit could have removed it silently.
  await assertFails(deleteDoc(doc(as(OWNER, freshAuth()), "jobs", JOB, "messages", "m1")));
  await assertFails(deleteDoc(doc(as(WORKER, freshAuth()), "jobs", JOB, "messages", "m1")));
  await assertFails(deleteDoc(doc(as(ADMIN, adminAuth()), "jobs", JOB, "messages", "m1")));
});

test("account documents, notifications and the money ledger are owner-scoped", async () => {
  for (const [collectionName, id] of [
    ["users", OWNER],
    ["worker_kyc", OWNER],
    ["notifications", "n1"],
    ["momo_transactions", "t1"],
  ]) {
    await assertFails(getDoc(doc(anon(), collectionName, id)));
    await assertFails(getDoc(doc(as(STRANGER, freshAuth()), collectionName, id)));
    await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), collectionName, id)));
    await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), collectionName, id)));
  }
});

// ---------------------------------------------------------------- R07-P2-03 escrow and money

test("the owner cannot forge a payout: RELEASED + RELEASED_TO_WORKER is denied", async () => {
  const db = as(OWNER, freshAuth());
  // The status transition alone is legal (Case 4). Only the escrow rule may deny this.
  await assertFails(
    updateDoc(doc(db, "jobs", JOB), { status: "RELEASED", escrowStatus: "RELEASED_TO_WORKER" })
  );
});

test("the owner cannot forge payment received: FUNDS_LOCKED_IN_ESCROW is denied", async () => {
  const db = as(OWNER, freshAuth());
  await assertFails(
    updateDoc(doc(db, "jobs", JOB_REQUEST), {
      status: "ACCEPTED_FUNDED",
      escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    })
  );
});

// AUDIT-R20 (Offline/sync): `REQUESTED` used to be the ONLY source that could reach `QUOTED`, so a
// job that had advanced to QUOTED was stuck at the server boundary -- QUOTED could go nowhere but
// CANCELLED/DISPUTED. Hiring the selected worker writes QUOTED -> ACCEPTED_FUNDED, which no case
// permitted. The client allows QUOTING -> WORKER_SELECTED and mirrors it, so the denial was invisible
// and local/server state silently diverged.
test("QUOTED can advance to ACCEPTED_FUNDED so hiring a selected worker is mirrored", async () => {
  const db = as(OWNER, freshAuth());
  // GAP-008 AC3: job creation now needs a recorded age confirmation. Confirmed up front so a failure
  // below is about the state transition this test is named for, not about an unrelated precondition.
  await confirmAge(OWNER);
  // A job can only be CREATED as REQUESTED (the create rule says so), so reach QUOTED the way the
  // product does: create, then let the owner move it one edge.
  await setDoc(doc(db, "jobs", "job_quoted"), baseJob({
    status: "REQUESTED",
    escrowStatus: "QUOTE_PENDING",
    budget: 50000,
    grandTotal: 55000,
  }));
  await assertSucceeds(
    updateDoc(doc(db, "jobs", "job_quoted"), { status: "QUOTED", escrowStatus: "QUOTE_PENDING" })
  );
  // The edge the bug blocked: hiring the selected worker.
  await assertSucceeds(
    updateDoc(doc(db, "jobs", "job_quoted"), { status: "ACCEPTED_FUNDED", escrowStatus: "QUOTE_PENDING" })
  );
});

// FOUND BY CI run 48863643737 (published to `ci-logs-rules`), and the reason this test exists is that
// the suite could not see it: the emulator logged
//
//     evaluation error at L1276:24 for 'update' @ L1276, Property escrowStatus is undefined on object.
//
// A bare `resource.data.<field>` on a document that lacks the field RAISES rather than comparing. A
// rule that raises DENIES, so every `assertFails` assertion around the jobs-update path kept passing --
// the suite was green while the rule was throwing on an ordinary document shape. The defect was only
// visible because an operation that must SUCCEED was performed against a document with the field absent.
//
// So the assertion here is a must-succeed, not a must-fail. A must-fail would pass on an error too.
test("a job with no escrowStatus is decided by the rules, not thrown on", async () => {
  // The shape: priced and QUOTED, but never deposited, so `escrowStatus` is absent entirely.
  // Before the fix, `jobMoneyPinned()` read `resource.data.escrowStatus` directly and raised.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "jobs", "job_no_escrow"), {
      postedByUid: OWNER,
      status: "QUOTED",
      budget: 50000,
      grandTotal: 55000,
      platformFee: 5000,
      laborTotal: 50000,
      materialsSubtotal: 0,
    });
  });
  const db = as(OWNER, freshAuth());
  // Moving QUOTED -> ACCEPTED_FUNDED carrying an escrowStatus is a legal owner edge. If the absent field
  // on the EXISTING document still raises, this is refused and the test fails by name.
  await assertSucceeds(
    updateDoc(doc(db, "jobs", "job_no_escrow"), { status: "ACCEPTED_FUNDED", escrowStatus: "QUOTE_PENDING" })
  );
});

test("a QUOTED job still cannot be advanced by anyone but its owner", async () => {
  // Seed via the rules-admin context: the create rule pins status to REQUESTED, and an unrelated
  // account cannot move the job to QUOTED either.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "jobs", "job_quoted_2"), baseJob({
      status: "QUOTED",
      escrowStatus: "QUOTE_PENDING",
      budget: 50000,
      grandTotal: 55000,
    }));
  });
  const db = as(STRANGER, freshAuth());
  await assertFails(
    updateDoc(doc(db, "jobs", "job_quoted_2"), { status: "ACCEPTED_FUNDED", escrowStatus: "QUOTE_PENDING" })
  );
});

// AUDIT-R20: the reverse direction the state machine deliberately supports is COMPLETED -> DISPUTED.
// It stays legal, and escrow must be unchanged by it, so a finished job cannot be walked back into a
// payable state.
test("a completed job may be disputed, but the dispute does not move escrow", async () => {
  const db = as(OWNER, freshAuth());
  await assertSucceeds(
    updateDoc(doc(db, "jobs", JOB), { status: "DISPUTED", escrowStatus: "PROOF_SUBMITTED" })
  );
});

test("an unrelated account cannot move escrow or status", async () => {
  const db = as(STRANGER, freshAuth());
  await assertFails(updateDoc(doc(db, "jobs", JOB_LIVE), { status: "IN_PROGRESS", escrowStatus: "WORK_IN_PROGRESS" }));
});

test("the assigned provider may record its own non-terminal progress", async () => {
  const db = as(WORKER, freshAuth());
  await assertSucceeds(
    updateDoc(doc(db, "jobs", JOB_LIVE), { status: "IN_PROGRESS", escrowStatus: "WORK_IN_PROGRESS" })
  );
});

test("server-owned release and PIN fields cannot be written by a client", async () => {
  const db = as(OWNER, freshAuth());
  for (const patch of [
    { acceptedQuoteId: "forged" },
    { quoteWorkflowVersion: "server-quote-v1" },
    { quoteRevision: 123 },
    { releasedAt: 123 },
    { releasedBy: STRANGER },
    { payoutAmountUgx: 999999 },
    { platformFeeUgx: 0 },
    { remainingEscrowUgx: 999999 },
    { refundedUgx: 1 },
    { lastRefundRef: "forged" },
    { refundEscrowReconciliationRequired: false },
    { releasePayoutRef: "forged" },
    { releaseProviderReferenceId: "forged" },
    { moneyMovementFrozen: false },
    { timersSuspended: false },
    { incapacityReportId: "forged" },
    { incapacityRaisedAt: 1 },
    { incapacityClearedAt: 1 },
    { doorstepPin: "1234" },
    { doorstepPinHash: "forged" },
    { doorstepPinAttempts: 0 },
    { doorstepPinLockedUntil: 0 },
  ]) {
    await assertFails(updateDoc(doc(db, "jobs", JOB), { status: "DISPUTED", ...patch }));
  }

  // Show that the same status transitions are otherwise legal, then try to clear the server freeze
  // as either job party. This detects bypass during a valid transition, not just a generic denial.
  const freeze = { moneyMovementFrozen: true, timersSuspended: true, incapacityReportId: "report-1",
    incapacityRaisedAt: 123, incapacityClearedAt: 456 };
  await env.withSecurityRulesDisabled(async ctx => {
    for (const id of ["freeze_owner", "freeze_owner_control"]) {
      await setDoc(doc(ctx.firestore(), "jobs", id), baseJob({ ...freeze, status: "REQUESTED", escrowStatus: "QUOTE_PENDING" }));
    }
    for (const id of ["freeze_worker", "freeze_worker_control"]) {
      await setDoc(doc(ctx.firestore(), "jobs", id), baseJob({ ...freeze, status: "ACCEPTED_FUNDED", escrowStatus: "FUNDS_LOCKED_IN_ESCROW" }));
    }
  });
  await assertSucceeds(updateDoc(doc(db, "jobs", "freeze_owner_control"), { status: "QUOTED" }));
  const worker = as(WORKER, freshAuth());
  await assertSucceeds(updateDoc(doc(worker, "jobs", "freeze_worker_control"), { status: "IN_PROGRESS", escrowStatus: "WORK_IN_PROGRESS" }));
  for (const field of Object.keys(freeze)) {
    await assertFails(updateDoc(doc(db, "jobs", "freeze_owner"), { status: "QUOTED", [field]: deleteField() }));
    await assertFails(updateDoc(doc(worker, "jobs", "freeze_worker"), { status: "IN_PROGRESS", escrowStatus: "WORK_IN_PROGRESS", [field]: deleteField() }));
  }
  await assertFails(updateDoc(doc(db, "jobs", "freeze_owner"), { status: "QUOTED", moneyMovementFrozen: false }));
  await assertFails(updateDoc(doc(worker, "jobs", "freeze_worker"), { status: "IN_PROGRESS", escrowStatus: "WORK_IN_PROGRESS", moneyMovementFrozen: false }));
});

test("priced amounts are frozen once money is attached, editable while only requested", async () => {
  const db = as(OWNER, freshAuth());
  await assertFails(updateDoc(doc(db, "jobs", JOB), { status: "DISPUTED", grandTotal: 1 }));
  await assertSucceeds(
    updateDoc(doc(db, "jobs", JOB_REQUEST), { status: "QUOTED", budget: 60000 })
  );
});

test("price cannot change after a payment prompt or funding even if job status is REQUESTED", async () => {
  const owner = as(OWNER, freshAuth());
  for (const escrowStatus of ["DEPOSIT_PROMPTED", "FUNDS_LOCKED_IN_ESCROW", "RELEASED_TO_WORKER"]) {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "jobs", `stale_${escrowStatus}`), baseJob({
        status: "REQUESTED", escrowStatus,
      }));
    });
    await assertFails(updateDoc(doc(owner, "jobs", `stale_${escrowStatus}`), {
      status: "QUOTED", budget: 1,
    }));
  }
});

test("canonical new request with validated price shape satisfies the create rule", async () => {
  const owner = as(OWNER, freshAuth());
  // GAP-008 AC3: this test's POINT is the price shape, so both accounts get past the age gate first.
  // Confirming only one of them (as an earlier version did) makes the positive case fail for a reason
  // that has nothing to do with what is being proven.
  await confirmAge(OWNER);
  await assertSucceeds(setDoc(doc(owner, "jobs", "new_priced"), baseJob({
    status: "REQUESTED", escrowStatus: "QUOTE_PENDING", assignedProviderId: null,
    assignedProviderUid: null, budget: 27506, laborTotal: 25005, materialsSubtotal: 0,
    platformFee: 2501, grandTotal: 27506,
  })));
  for (const field of ["remainingEscrowUgx", "refundedUgx", "lastRefundRef", "refundEscrowReconciliationRequired", "releasePayoutRef", "releaseProviderReferenceId"]) {
    await assertFails(setDoc(doc(owner, "jobs", `forged_${field}`), baseJob({
      status: "REQUESTED", escrowStatus: "QUOTE_PENDING", assignedProviderId: null,
      assignedProviderUid: null, budget: 27506, laborTotal: 25005, materialsSubtotal: 0,
      platformFee: 2501, grandTotal: 27506, [field]: 1,
    })));
  }
  for (const field of ["moneyMovementFrozen", "timersSuspended", "incapacityReportId", "incapacityRaisedAt", "incapacityClearedAt"]) {
    await assertFails(setDoc(doc(owner, "jobs", `freeze_${field}`), baseJob({
      status: "REQUESTED", escrowStatus: "QUOTE_PENDING", assignedProviderId: null,
      assignedProviderUid: null, budget: 27506, laborTotal: 25005, materialsSubtotal: 0,
      platformFee: 2501, grandTotal: 27506, [field]: false,
    })));
  }
  // The same otherwise-valid create must fail for each server-owned snapshot field. The trigger
  // skips an already-present pricingSnapshotVersion, so update-only protection is insufficient.
  for (const field of ["workerNetEarningsUgx", "customerTotalUgx", "commissionUgx", "maintenanceUgx",
    "platformFeeUgx", "pricingSnapshotVersion", "pricingSnapshotSource", "pricingPolicyVersion",
    "pricingCommissionBps", "pricingMaintenanceBps", "additionalChargesUgx", "acceptedQuoteId", "quoteWorkflowVersion", "quoteRevision"]) {
    await assertFails(setDoc(doc(owner, "jobs", `snapshot_${field}`), baseJob({
      status: "REQUESTED", escrowStatus: "QUOTE_PENDING", assignedProviderId: null,
      assignedProviderUid: null, budget: 27506, laborTotal: 25005, materialsSubtotal: 0,
      platformFee: 2501, grandTotal: 27506, [field]: 1,
    })));
  }
  // GAP-008 AC3: the refusal below must be about the forged price, so the age precondition is met
  // first -- otherwise this test would pass for the wrong reason.
  await confirmAge(STRANGER);
  await assertFails(setDoc(doc(as(STRANGER, freshAuth()), "jobs", "forged_priced"), baseJob({
    status: "REQUESTED", escrowStatus: "QUOTE_PENDING",
  })));
});

test("a client cannot create or change collection reservations or alter a reserved job", async () => {
  const owner = as(OWNER, freshAuth());
  // GAP-008 AC3: the refusal below is about the forged reservation. Without a confirmation the job
  // would be refused by the age gate instead, and this test would keep its name while no longer
  // testing reservations at all.
  await confirmAge(OWNER);
  await assertFails(setDoc(doc(owner, "jobs", "forged_lock"), baseJob({
    status: "REQUESTED", escrowStatus: "QUOTE_PENDING", activeCollectionId: "forged",
  })));
  await assertFails(updateDoc(doc(owner, "jobs", JOB_REQUEST), { status: "QUOTED", activeCollectionId: "forged" }));
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "jobs", "reserved_job"), baseJob({
      status: "REQUESTED", escrowStatus: "QUOTE_PENDING", activeCollectionId: "MOMO-real",
    }));
  });
  for (const patch of [
    { status: "QUOTED", grandTotal: 1 },
    { status: "QUOTED", momoPhoneNumber: "+256700000001" },
    { status: "QUOTED" },
    { status: "CANCELLED" },
    { status: "QUOTED", activeCollectionId: "" },
  ]) await assertFails(updateDoc(doc(owner, "jobs", "reserved_job"), patch));
});

test("a client cannot forge cancellation amounts or cancel a paused job", async () => {
  // REM-027: `cancelJob` computes `refundOwedUgx` and `providerOwedUgx` server-side. Those are amounts
  // an operator will pay out, so a client that could write them could ask to be refunded any figure it
  // liked -- the same class of forgery R07-P2-03 closed for `escrowStatus` and the priced amounts.
  //
  // The owner CAN still cancel their own job (Case 5), which is asserted here too: this test is about
  // the amounts travelling with the cancellation, not about taking the cancel button away.
  const owner = as(OWNER, freshAuth());
  for (const [i, pause] of [{ moneyMovementFrozen: true }, { timersSuspended: true },
    { moneyMovementFrozen: false, timersSuspended: false }].entries()) {
    const id = `cancel_pause_${i}`;
    await env.withSecurityRulesDisabled(async context => {
      await setDoc(doc(context.firestore(), "jobs", id), baseJob({
        status: "IN_PROGRESS", escrowStatus: "WORK_IN_PROGRESS", ...pause,
      }));
    });
    if (i < 2) {
      await assertFails(updateDoc(doc(owner, "jobs", id), { status: "CANCELLED" }));
      await assertSucceeds(updateDoc(doc(owner, "jobs", id), { beforePhotoUrl: "https://example.com/before.jpg" }));
      await assertSucceeds(updateDoc(doc(owner, "jobs", id), { status: "DISPUTED" }));
    } else {
      await assertSucceeds(updateDoc(doc(owner, "jobs", id), { status: "CANCELLED" }));
    }
  }
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "jobs", "cancellable_job"), baseJob({
      status: "ACCEPTED_FUNDED",
      escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
      grandTotal: 400_000,
      escrowAmount: 400_000,
      escrowLockedAt: 1_700_000_000_000,
      escrowLockedByTransactionId: "MOMO-real",
      activeCollectionId: "MOMO-real",
    }));
  });
  const ref = doc(owner, "jobs", "cancellable_job");

  for (const patch of [
    { status: "CANCELLED", refundOwedUgx: 999_999 },
    { status: "CANCELLED", providerOwedUgx: 999_999 },
    { status: "CANCELLED", refundAuthority: "CLIENT" },
    { status: "CANCELLED", splitSettlementRequired: false },
    { status: "CANCELLED", cancelledByUid: "someone-else" },
    { status: "CANCELLED", cancellationPolicyVersion: "approved-0-fee" },
    { refundOwedUgx: 999_999 },
  ]) {
    await assertFails(updateDoc(ref, patch));
  }

  // The honest cancellation still works: the status alone, written by the owner.
  await assertSucceeds(updateDoc(ref, { status: "CANCELLED" }));
});

test("a recorded escrow lock allows normal transitions but not money or assignment changes", async () => {
  const owner = as(OWNER, freshAuth());
  // GAP-008 AC3: as above -- the refusal must be about the forged lock marker, not about age.
  await confirmAge(OWNER);
  await assertFails(setDoc(doc(owner, "jobs", "forged_locked_marker"), baseJob({
    status: "REQUESTED", escrowStatus: "QUOTE_PENDING", escrowLockedByTransactionId: "fake",
  })));
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "jobs", "funded_reservation"), baseJob({
      status: "REQUESTED", escrowStatus: "FUNDS_LOCKED_IN_ESCROW", activeCollectionId: "MOMO-real",
      escrowLockedByTransactionId: "MOMO-real", escrowLockedAt: 1234,
    }));
  });
  const ref = doc(owner, "jobs", "funded_reservation");
  for (const patch of [
    { status: "QUOTED", assignedProvider: "stranger" },
    { status: "QUOTED", assignedWorkerId: "stranger" },
    { status: "QUOTED", escrowAmount: 999999 },
    { status: "QUOTED", escrowLockedByTransactionId: "other" },
  ]) await assertFails(updateDoc(ref, patch));
  await assertSucceeds(updateDoc(ref, { status: "QUOTED" }));
});

test("ownership can never be transferred, and jobs are never deleted from a client", async () => {
  const db = as(OWNER, freshAuth());
  await assertFails(updateDoc(doc(db, "jobs", JOB), { status: "DISPUTED", postedByUid: STRANGER }));
  await assertFails(deleteDoc(doc(db, "jobs", JOB)));
});

// ---------------------------------------------------------------- R07-P2-01 PIN material

test("doorstep PIN material is unreachable from every client, admin included", async () => {
  for (const actor of [
    anon(),
    as(OWNER, freshAuth()),
    as(WORKER, freshAuth()),
    as(ADMIN, adminAuth()),
  ]) {
    await assertFails(getDoc(doc(actor, "job_secrets", JOB)));
    await assertFails(setDoc(doc(actor, "job_secrets", JOB), { pinHash: "forged" }));
  }
});

// ---------------------------------------------------------------- R07-P2-02 erasure

test("unverified profile deletion requires fresh auth while decision records require server erasure", async () => {
  // REM-122: the erase path is about an UNVERIFIED account leaving under its own steam. OWNER is seeded
  // as KYC-APPROVED, and a verified identity is deliberately NOT self-erasable (otherwise deleting the
  // profile and recreating it sheds the approved legal name). Account erasure for a verified worker runs
  // through `deleteMyAccount`, which writes with the Admin SDK and clears `worker_kyc` too. Using OWNER
  // here asserted that a verified account COULD shed its own profile, which is the hole the rule closes.
  const ERASER = "uid_self_erase";
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users", ERASER), { fullName: "Leaving Person", phoneNumber: "+256700000010" });
    // Not approved: `worker_kyc` exists but the status is the in-progress one a new applicant has.
    await setDoc(doc(db, "worker_kyc", ERASER), { kycStatus: "PENDING" });
    await setDoc(doc(db, "worker_training", ERASER), { status: "IN_PROGRESS", totalModules: 3 });
    await setDoc(doc(db, "providers", ERASER), { name: "Leaving Person" });
  });

  await assertFails(deleteDoc(doc(as(ERASER, staleAuth()), "users", ERASER)));
  await assertFails(deleteDoc(doc(as(ERASER, staleAuth()), "worker_kyc", ERASER)));
  await assertFails(deleteDoc(doc(as(STRANGER, freshAuth()), "users", ERASER)));

  await assertSucceeds(deleteDoc(doc(as(ERASER, freshAuth()), "users", ERASER)));
  // FULL-039: direct decision-record erasure bypasses the server's evidence/hold checks.
  await assertFails(deleteDoc(doc(as(ERASER, freshAuth()), "worker_kyc", ERASER)));
  await assertFails(deleteDoc(doc(as(ERASER, freshAuth()), "worker_training", ERASER)));
  // FULL-039: a provider row can carry safety/trust state even for an unverified account.
  // Direct deletion is not erasure; use the server erasure workflow for that decision-bearing row.
  await assertFails(deleteDoc(doc(as(ERASER, freshAuth()), "providers", ERASER)));

  // And the half that matters for a verified worker: the profile is NOT self-erasable, because deleting
  // and recreating it would shed the name the KYC was approved against.
  await assertFails(deleteDoc(doc(as(OWNER, freshAuth()), "users", OWNER)));
});

test("an unverified owner cannot erase a legacy enforcement hold by deleting their profile", async () => {
  const cases = [
    { uid: "hold_delete_suspended", marker: { suspended: true } },
    { uid: "hold_delete_is_suspended", marker: { isSuspended: true } },
    { uid: "hold_delete_is_restricted", marker: { isRestricted: true } },
    // Null and malformed markers are holds; deletion must not turn them into absent/clear fields.
    { uid: "hold_delete_null", marker: { suspended: null } },
    { uid: "hold_delete_malformed", marker: { isSuspended: "false" } },
  ];
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const entry of cases) {
      await setDoc(doc(db, "users", entry.uid), {
        fullName: "Unverified account",
        phoneNumber: "+256700000010",
        ...entry.marker,
      });
    }
  });

  for (const entry of cases) {
    await assertFails(deleteDoc(doc(as(entry.uid, freshAuth()), "users", entry.uid)));
  }

  // An active server erasure lock also refuses a client-side partial profile deletion.
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users", "hold_delete_locked"), {
      fullName: "Unverified account",
      phoneNumber: "+256700000012",
    });
    await setDoc(doc(db, "account_deletion_locks", "hold_delete_locked"), {
      uid: "hold_delete_locked",
      status: "PURGING",
    });
  });
  await assertFails(deleteDoc(doc(as("hold_delete_locked", freshAuth()), "users", "hold_delete_locked")));

  // Missing fields and literal false are both clear; the new guard must not block ordinary erasure.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", "hold_delete_clear"), {
      fullName: "Unverified account",
      phoneNumber: "+256700000011",
      suspended: false,
      isSuspended: false,
      isRestricted: false,
    });
  });
  await assertSucceeds(deleteDoc(doc(as("hold_delete_clear", freshAuth()), "users", "hold_delete_clear")));
});

test("nobody can grant or clear a privileged or legacy suspension flag", async () => {
  const db = as(OWNER, freshAuth());
  await assertFails(updateDoc(doc(db, "users", OWNER), { admin: true }));
  await assertFails(updateDoc(doc(db, "users", OWNER), { isWorkerActivated: true }));
  await assertFails(updateDoc(doc(db, "users", OWNER), { workerKycStatus: "APPROVED" }));

  const legacyHoldFields = ["suspended", "isSuspended", "isRestricted"];
  for (const field of legacyHoldFields) {
    await assertFails(updateDoc(doc(db, "users", OWNER), { [field]: true }));
  }
  // Clearing a flag is just as sensitive as setting it: an old hold cannot be laundered away by
  // editing the profile before the canonical-state reconciliation scans the account.
  await env.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), "users", OWNER), {
      suspended: true,
      isSuspended: true,
      isRestricted: true,
    });
  });
  for (const field of legacyHoldFields) {
    await assertFails(updateDoc(doc(db, "users", OWNER), { [field]: false }));
  }
});

// FINDING SEC-1 (final review): the payout destination was owner-writable, which defeated both
// controls `decideCashoutDestination` relies on.
//
// The gate refuses a withdrawal unless `phoneVerified === true || momoNumberVerified === true`, and
// refuses one made inside DESTINATION_COOLOFF_MS of `momoNumberUpdatedAt`. Neither field was in
// `touchesPrivilegedUserFields()`, so the account being protected could set them itself: verify without
// an OTP, change the payout number to any number, and withdraw before the cool-off could apply.
test("SEC-1: a user cannot mark their own phone or MoMo number verified", async () => {
  const db = as(OWNER, freshAuth());
  await assertFails(updateDoc(doc(db, "users", OWNER), { phoneVerified: true }));
  await assertFails(updateDoc(doc(db, "users", OWNER), { momoNumberVerified: true }));
});

test("SEC-1: a user cannot rewrite the payout number or reset the cool-off clock", async () => {
  const db = as(OWNER, freshAuth());
  // The destination itself.
  await assertFails(updateDoc(doc(db, "users", OWNER), { momoNumber: "+256772999888" }));
  // And the timestamp the cool-off is measured from -- setting it to 0 would skip the wait entirely.
  await assertFails(updateDoc(doc(db, "users", OWNER), { momoNumberUpdatedAt: 0 }));
});

test("SEC-1: ordinary profile edits are still allowed, which is why this fix costs nothing", async () => {
  // The client's `saveUserIdentity` writes exactly these fields. If the fix blocked them, profile sync
  // would break -- so this test is the guard against over-tightening.
  //
  // REM-122: this used to run as OWNER, and OWNER is seeded `worker_kyc/{OWNER}.kycStatus = APPROVED`
  // in `beforeEach` so that the worker-progress rules somewhere else have an approved worker. That made
  // this test claim to be about an ORDINARY (unverified) account while actually using a VERIFIED one --
  // and once identity fields really are frozen for verified accounts, it asserted the opposite of the
  // rule. A verified account editing `fullName` SHOULD be refused; that is the whole feature, and the
  // dedicated test below checks it. What this test exists to prove is that an ordinary, unverified
  // person can still edit their own profile, so it uses one.
  const ORDINARY = "uid_ordinary_profile";
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", ORDINARY), {
      fullName: "Ordinary Person",
      phoneNumber: "+256700000009",
      district: "Nakawa",
    });
  });

  const db = as(ORDINARY, freshAuth());
  await assertSucceeds(updateDoc(doc(db, "users", ORDINARY), { fullName: "New Name" }));
  await assertSucceeds(updateDoc(doc(db, "users", ORDINARY), { district: "Kira" }));
  await assertSucceeds(updateDoc(doc(db, "users", ORDINARY), { avatarUrl: "https://example.test/a.jpg" }));
  // `phoneNumber` is written by the client at sign-in, before any verification exists. It must stay
  // writable: it is the *claim*, while `phoneVerified` is the server's *conclusion* about it.
  await assertSucceeds(updateDoc(doc(db, "users", ORDINARY), { phoneNumber: "+256700000009" }));

  // And the other half of the same claim: for an account that IS verified, the identity fields are the
  // ones that are frozen. Asserted here so the pair cannot drift into "everything is allowed".
  await assertFails(updateDoc(doc(as(OWNER, freshAuth()), "users", OWNER), { fullName: "Claimed By Someone" }));
  await assertSucceeds(updateDoc(doc(as(OWNER, freshAuth()), "users", OWNER), { district: "Kira" }));
});

test("SEC-1: a brand-new account cannot be created already verified for payout", async () => {
  // The create path has its own field helper; protecting only `update` would leave the same bypass one
  // step earlier. A sign-up that carries `phoneVerified` and a `momoNumber` skips verification just as
  // completely as an update does.
  const db = as("newbie_verified", freshAuth());
  await assertFails(
    setDoc(doc(db, "users", "newbie_verified"), {
      fullName: "New",
      phoneNumber: "+256700000002",
      phoneVerified: true,
    })
  );
  await assertFails(
    setDoc(doc(db, "users", "newbie_verified"), {
      fullName: "New",
      phoneNumber: "+256700000002",
      momoNumber: "+256772999888",
      momoNumberUpdatedAt: 0,
    })
  );
});

// AUDIT-R19 (Admin): `create` was owner-only with no field restriction, so the very first write of a
// brand-new account could carry a privileged flag that `update` would refuse. The same denylist guards
// both paths, including the legacy suspension markers.
test("a brand-new account cannot be created with privileged or legacy suspension flags", async () => {
  for (const userId of [
    "newbie_admin", "newbie_kyc", "newbie_activated", "newbie_training",
    "newbie_suspended", "newbie_is_suspended", "newbie_restricted",
  ]) {
    const db = as(userId, freshAuth());
    const privileged = {
      newbie_admin: { admin: true },
      newbie_kyc: { workerKycStatus: "APPROVED" },
      newbie_activated: { isWorkerActivated: true },
      newbie_training: { trainingCompleted: true },
      newbie_suspended: { suspended: true },
      newbie_is_suspended: { isSuspended: true },
      newbie_restricted: { isRestricted: true },
    }[userId];
    await assertFails(
      setDoc(doc(db, "users", userId), { fullName: "New", phoneNumber: "+256700000009", ...privileged })
    );
    // The ordinary sign-up document (exactly what `saveUserIdentity` writes) still succeeds.
    await assertSucceeds(
      setDoc(doc(db, "users", userId), {
        uid: userId,
        fullName: "New",
        phoneNumber: "+256700000009",
        district: "Kampala",
        initialRole: "CLIENT",
      })
    );
  }
});

// AUDIT-R23: the revocation record is server-only. A client able to write `revokedAt` could clear
// its own revocation; one able to read it would learn when another account last signed out.
test("session revocations are server-written and unreadable from a client", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "session_revocations", OWNER), { uid: OWNER, revokedAt: Date.now() });
  });
  const owner = as(OWNER, freshAuth());
  await assertFails(getDoc(doc(owner, "session_revocations", OWNER)));
  await assertFails(setDoc(doc(owner, "session_revocations", OWNER), { revokedAt: 0 }));
  await assertFails(updateDoc(doc(owner, "session_revocations", OWNER), { revokedAt: 0 }));
  const stranger = as(STRANGER, freshAuth());
  await assertFails(getDoc(doc(stranger, "session_revocations", OWNER)));
});

test("notifications are server-written; owners may only mark them read", async () => {
  const db = as(OWNER, freshAuth());
  await assertFails(setDoc(doc(db, "notifications", "forged"), { userId: OWNER, body: "x" }));
  await assertSucceeds(updateDoc(doc(db, "notifications", "n1"), { read: true }));
  await assertFails(updateDoc(doc(db, "notifications", "n1"), { body: "rewritten" }));
});

test("FULL-001: canonical payments are payer-readable through clientUid, but audit events are server-only", async () => {
  await assertFails(getDoc(doc(anon(), "momo_transactions", "t2")));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "momo_transactions", "t2")));
  await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), "momo_transactions", "t2")));
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "momo_transactions", "t2")));

  const event = doc(as(OWNER, freshAuth()), "momo_transactions", "t2", "events", "event_0000000001");
  await assertFails(getDoc(event));
  await assertFails(setDoc(event, { sequence: 2 }));
  await assertFails(updateDoc(event, { kind: "forged" }));
  await assertFails(deleteDoc(event));
});

test("GAP-011: immutable payment receipts are payer-readable and never client-writable", async () => {
  const owner = as(OWNER, freshAuth());
  const stranger = as(STRANGER, freshAuth());
  const receipt = doc(owner, "payment_receipts", "receipt_owner");
  await assertSucceeds(getDoc(receipt));
  await assertSucceeds(getDocs(query(collection(owner, "payment_receipts"), where("payerUid", "==", OWNER))));
  await assertFails(getDoc(doc(stranger, "payment_receipts", "receipt_owner")));
  await assertFails(getDocs(collection(stranger, "payment_receipts")));
  await assertFails(setDoc(doc(owner, "payment_receipts", "forged"), {
    payerUid: OWNER, amountUgx: 999999, status: "SUCCESSFUL",
  }));
  await assertFails(updateDoc(receipt, { amountUgx: 2 }));
  await assertFails(deleteDoc(receipt));
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "payment_receipts", "receipt_owner")));
});

test("the MoMo ledger is server-only, including for settlement administrators", async () => {
  const actors = [
    { uid: OWNER, token: freshAuth() },
    { uid: ADMIN, token: adminAuth() },
    { uid: "ledger_legacy_empty_roles", token: roleAuth() },
    ...[
      "super_admin",
      "verification_officer",
      "dispute_investigator",
      "payment_administrator",
      "safety_officer",
      "support_officer",
      "read_only_auditor",
      "operations_manager",
    ].map((role) => ({ uid: `ledger_${role}`, token: roleAuth(role) })),
  ];

  for (const { uid, token } of actors) {
    const db = as(uid, token);
    await assertFails(
      setDoc(doc(db, "momo_transactions", `forged_${uid}`), { userId: OWNER, amountUgx: 1 })
    );
    await assertFails(updateDoc(doc(db, "momo_transactions", "t1"), { amountUgx: 1 }));
    await assertFails(deleteDoc(doc(db, "momo_transactions", "t1")));
  }
});

test("FULL-003: collection-reference registry claims are Admin-SDK-only", async () => {
  const actors = [
    { uid: OWNER, token: freshAuth() },
    { uid: ADMIN, token: adminAuth() },
    { uid: "reference_legacy_admin", token: roleAuth() },
    ...[
      "super_admin",
      "verification_officer",
      "dispute_investigator",
      "payment_administrator",
      "safety_officer",
      "support_officer",
      "read_only_auditor",
      "operations_manager",
    ].map(role => ({ uid: `reference_${role}`, token: roleAuth(role) })),
  ];

  for (const { uid, token } of actors) {
    const db = as(uid, token);
    const claim = doc(db, "momo_transaction_reference_registry", `claim_${uid}`);
    await assertFails(getDoc(claim));
    await assertFails(setDoc(claim, { reference: "private-reference", transactionId: "payment" }));
    await assertFails(updateDoc(claim, { transactionId: "rebound-payment" }));
    await assertFails(deleteDoc(claim));
  }
});

test("a chat message using the payload the app actually sends is accepted", async () => {
  // REM-050 regression. `FirebaseService.sendChatMessage` writes exactly these four fields.
  // The rule previously required a fifth (`senderName`) that no build had sent since R39, so the
  // real client was denied while this suite passed on a seed that supplied it. This test is the
  // one that ties the rule to the client: if either side drifts again, it fails here.
  const db = as(OWNER, freshAuth());
  await assertSucceeds(
    setDoc(doc(db, "jobs", JOB, "messages", "real_payload"), {
      senderId: OWNER, text: "see you at the gate", jobId: JOB, timestamp: 2,
    })
  );
  const worker = as(WORKER, freshAuth());
  await assertSucceeds(
    setDoc(doc(worker, "jobs", JOB, "messages", "real_payload_worker"), {
      senderId: WORKER, text: "on my way", jobId: JOB, timestamp: 3,
    })
  );

  // FULL-029: the Android adapter now uses get-before-create with an immutable, retry-stable
  // document ID. Exercise the real SDK/rules shape, including a missing-document read, replay,
  // conflicting terms, concurrent creates and unchanged append-only denials. This is not an
  // Android SDK execution test. Existing direct-create controls above remain intentional.
  const payload = { senderId: OWNER, text: "transactional message", jobId: JOB, timestamp: 4 };
  const ref = doc(db, "jobs", JOB, "messages", "stable_send_intent");
  const sendOnce = (client, data = payload) => runTransaction(client, async transaction => {
    const target = doc(client, "jobs", JOB, "messages", "stable_send_intent");
    const existing = await transaction.get(target);
    if (existing.exists()) return Object.entries(data).every(([key, value]) => existing.get(key) === value);
    transaction.set(target, data);
    return true;
  });
  assert.equal(await assertSucceeds(sendOnce(db)), true);
  assert.equal(await assertSucceeds(sendOnce(db)), true, "lost-response replay is read-only");
  assert.equal(await assertSucceeds(sendOnce(db, { ...payload, text: "changed" })), false);
  assert.deepEqual((await assertSucceeds(getDoc(ref))).data(), payload);
  await assertFails(updateDoc(ref, payload)); // even a same-value write is still an update
  const competingRef = doc(db, "jobs", JOB, "messages", "concurrent_send_intent");
  const competing = () => runTransaction(db, async transaction => {
    const snap = await transaction.get(competingRef);
    if (snap.exists()) return snap.get("text") === payload.text;
    transaction.set(competingRef, payload);
    return true;
  });
  assert.deepEqual(await assertSucceeds(Promise.all([competing(), competing()])), [true, true]);
  assert.deepEqual((await assertSucceeds(getDoc(competingRef))).data(), payload);
  await assertFails(sendOnce(as(STRANGER, freshAuth())));
  await assertFails(runTransaction(worker, async transaction => {
    const forged = doc(worker, "jobs", JOB, "messages", "transaction_forged");
    await transaction.get(forged);
    transaction.set(forged, payload);
  }));
});

test("a chat message still needs an author, a body and a matching job", async () => {
  // Dropping the stale `senderName` requirement must not have loosened the rule into
  // "any document a participant writes". Each field below is load-bearing for attribution.
  const db = as(OWNER, freshAuth());
  // no author
  await assertFails(setDoc(doc(db, "jobs", JOB, "messages", "no_author"), {
    text: "x", jobId: JOB, timestamp: 4,
  }));
  // no body
  await assertFails(setDoc(doc(db, "jobs", JOB, "messages", "no_body"), {
    senderId: OWNER, jobId: JOB, timestamp: 5,
  }));
  // body is not a string
  await assertFails(setDoc(doc(db, "jobs", JOB, "messages", "bad_body"), {
    senderId: OWNER, text: 42, jobId: JOB, timestamp: 6,
  }));
  // jobId disagrees with the path
  await assertFails(setDoc(doc(db, "jobs", JOB, "messages", "wrong_job"), {
    senderId: OWNER, text: "x", jobId: JOB_LIVE, timestamp: 7,
  }));
});

test("a chat message cannot be posted as another account", async () => {
  const db = as(STRANGER, freshAuth());
  await assertFails(
    setDoc(doc(db, "jobs", JOB, "messages", "forged"), { senderId: OWNER, text: "x", jobId: JOB, timestamp: 1 })
  );
});

// ---------------------------------------------------------------- R08 money books

test("the wallet balance and its ledger are never readable from a client, not even by the owner", async () => {
  for (const actor of [anon(), as(WORKER, freshAuth()), as(OWNER, freshAuth())]) {
    await assertFails(getDoc(doc(actor, "wallets", WORKER)));
    await assertFails(getDoc(doc(actor, "wallet_entries", "e1")));
    await assertFails(getDoc(doc(actor, "wallet_withdrawals", "w1")));
  }
  // An administrator may read the books for support, and nobody may write them.
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "wallets", WORKER)));
  for (const actor of [as(WORKER, freshAuth()), as(ADMIN, adminAuth())]) {
    await assertFails(setDoc(doc(actor, "wallets", WORKER), { balanceUgx: 999999 }));
    await assertFails(setDoc(doc(actor, "wallet_entries", "forged"), { uid: WORKER, amountUgx: 999999, direction: "CREDIT" }));
    await assertFails(setDoc(doc(actor, "wallet_withdrawals", "forged"), { uid: WORKER, amountUgx: 1 }));
    await assertFails(updateDoc(doc(actor, "wallets", WORKER), { balanceUgx: 999999 }));
  }
});

test("payout, fee and reconciliation records are admin-readable and never client-written", async () => {
  for (const path of [["payouts", "PAYOUT-1"], ["platform_fees", "FEE-1"], ["reconciliation_reports", "r1"]]) {
    await assertFails(getDoc(doc(as(WORKER, freshAuth()), path[0], path[1])));
    await assertFails(getDoc(doc(as(OWNER, freshAuth()), path[0], path[1])));
    await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), path[0], path[1])));
    await assertFails(setDoc(doc(as(ADMIN, adminAuth()), path[0], "forged"), { forged: true }));
  }
  // Reservation locks are internal serialization machinery; even an admin client cannot write them.
  for (const actor of [as(OWNER, freshAuth()), as(ADMIN, adminAuth())]) {
    await assertFails(setDoc(doc(actor, "refund_reservation_locks", JOB), { version: 0 }));
    await assertFails(getDoc(doc(actor, "refund_reservation_locks", JOB)));
  }
});

test("a material advance is visible to the resident and the worker, and writable by neither", async () => {
  await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), "materialAdvances", JOB)));
  await assertSucceeds(getDoc(doc(as(WORKER, freshAuth()), "materialAdvances", JOB)));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "materialAdvances", JOB)));

  const owner = as(OWNER, freshAuth());
  await assertFails(setDoc(doc(owner, "materialAdvances", "forged"), { jobId: "forged", advanceAmount: 1 }));
  await assertFails(updateDoc(doc(owner, "materialAdvances", JOB), { advanceAmount: 999999 }));
});

// ------------------------------------------------------------------ R09 privacy & consent

const guarantorPayload = (overrides = {}) => ({
  workerKycId: WORKER,
  fullName: "Third Party",
  nationalIdNumber: "CM90012345678ABC",
  phoneNumber: "+256772198420",
  relationship: "Sister",
  district: "Nakawa",
  guarantorPhotoStoragePath: `users/${WORKER}/guarantors/guarantor_1.jpg`,
  workerWithGuarantorPhotoStoragePath: `users/${WORKER}/guarantors/with_worker_1.jpg`,
  consentProvided: true,
  consentVersion: "2026-11-19",
  consentRecordedAt: 1_760_000_000_000,
  ninVerificationStatus: "PENDING",
  ...overrides,
});

const submissionPayload = (overrides = {}) => ({
  workerId: WORKER,
  guarantorCount: 2,
  consentConfirmed: true,
  consentVersion: "2026-11-19",
  consentRecordedAt: 1_760_000_000_000,
  groupPhotoStoragePath: `users/${WORKER}/guarantors/group_1.jpg`,
  status: "PENDING_REVIEW",
  ...overrides,
});

test("guarantor records are server-written, so a client cannot bypass the duplicate checks", async () => {
  const worker = as(WORKER, freshAuth());

  // R10-P2-04: the duplicate/collusion checks need to see every account's guarantors, which a client
  // cannot. The callable owns the write; every client write is denied — including one that looks
  // perfectly valid, which is the point.
  await assertFails(setDoc(doc(worker, "guarantors", "g_valid"), guarantorPayload()));
  await assertFails(setDoc(doc(worker, "guarantor_submissions", WORKER), submissionPayload()));
  await assertFails(setDoc(doc(as(ADMIN, adminAuth()), "guarantors", "g_admin"), guarantorPayload()));

  // The worker may still read their own rows, and nobody else may.
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "guarantors", "g_seed"), guarantorPayload());
    await setDoc(doc(db, "guarantor_submissions", WORKER), submissionPayload());
  });
  await assertSucceeds(getDoc(doc(worker, "guarantors", "g_seed")));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "guarantors", "g_seed")));
  await assertSucceeds(getDoc(doc(worker, "guarantor_submissions", WORKER)));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "guarantor_submissions", WORKER)));

  // Nor can a client edit or delete what the server filed.
  await assertFails(updateDoc(doc(worker, "guarantors", "g_seed"), { ninVerificationStatus: "VERIFIED" }));
  await assertFails(deleteDoc(doc(worker, "guarantors", "g_seed")));
  await assertFails(updateDoc(doc(worker, "guarantor_submissions", WORKER), { status: "APPROVED" }));
});

test("consent receipts are readable by their owner and forgeable by nobody", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users", WORKER, "consents", "2026-11-19"), { version: "2026-11-19", acceptedAt: 1 });
    await setDoc(doc(db, "users", WORKER, "guarantor_consents", "2026-11-19"), { version: "2026-11-19", recordedAt: 1 });
  });

  await assertSucceeds(getDoc(doc(as(WORKER, freshAuth()), "users", WORKER, "consents", "2026-11-19")));
  await assertSucceeds(
    getDoc(doc(as(WORKER, freshAuth()), "users", WORKER, "guarantor_consents", "2026-11-19"))
  );
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "users", WORKER, "consents", "2026-11-19")));
  await assertFails(
    getDoc(doc(as(STRANGER, freshAuth()), "users", WORKER, "guarantor_consents", "2026-11-19"))
  );

  const worker = as(WORKER, freshAuth());
  await assertFails(setDoc(doc(worker, "users", WORKER, "consents", "2026-11-20"), { acceptedAt: 2 }));
  await assertFails(
    setDoc(doc(worker, "users", WORKER, "guarantor_consents", "2026-11-20"), { recordedAt: 2 })
  );
  await assertFails(deleteDoc(doc(worker, "users", WORKER, "consents", "2026-11-19")));
  await assertFails(deleteDoc(doc(worker, "users", WORKER, "guarantor_consents", "2026-11-19")));
  // Withdrawal is a server-written revocation on the same receipt, not a client edit.
  await assertFails(
    updateDoc(doc(worker, "users", WORKER, "consents", "2026-11-19"), { revokedAt: 3 })
  );
});

test("the retention and erasure reports are admin evidence, never client data", async () => {
  // REM-085 added `retention_deletions` to this family: an immutable per-record log of what the sweep
  // destroyed. It belongs in the same assertion because it has the same requirement -- admin-readable,
  // and writable by nobody, since a deletion log a client can write is not a log.
  for (const [collectionName, id] of [
    ["retention_reports", "r1"],
    ["account_deletions", "d1"],
    ["retention_deletions", "x1"],
  ]) {
    await assertFails(getDoc(doc(as(WORKER, freshAuth()), collectionName, id)));
    await assertFails(getDoc(doc(as(OWNER, freshAuth()), collectionName, id)));
    await assertFails(getDoc(doc(anon(), collectionName, id)));
    await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), collectionName, id)));
    await assertFails(setDoc(doc(as(WORKER, freshAuth()), collectionName, "forged"), { forged: true }));
    await assertFails(setDoc(doc(as(ADMIN, adminAuth()), collectionName, "forged"), { forged: true }));
  }
});

// ------------------------------------------------------- R10 safety, reports and ratings

test("reports are server-written and readable only by the reporter or an operator", async () => {
  const report = {
    reportedBy: OWNER,
    subjectUid: WORKER,
    subjectName: "Provider Two",
    jobId: JOB,
    category: "SAFETY",
    details: "They would not leave the compound.",
    priority: "P0",
    status: "OPEN",
    createdAt: 1_760_000_000_000,
    slaDueAt: 1_760_000_003_600,
  };
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "reports", "r1"), report);
  });

  await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), "reports", "r1")));
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "reports", "r1")));
  await assertFails(getDoc(doc(as(WORKER, freshAuth()), "reports", "r1")));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "reports", "r1")));
  await assertFails(getDoc(doc(anon(), "reports", "r1")));

  // Filing and triage are callables; no client may write a report by hand.
  for (const actor of [as(OWNER, freshAuth()), as(ADMIN, adminAuth())]) {
    await assertFails(setDoc(doc(actor, "reports", "forged"), report));
    await assertFails(updateDoc(doc(actor, "reports", "r1"), { status: "DISMISSED" }));
    await assertFails(deleteDoc(doc(actor, "reports", "r1")));
  }
});

test("ratings and the reputation aggregate are server-owned", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "ratings", `${JOB}_${OWNER}`), {
      jobId: JOB, fromUid: OWNER, toUid: WORKER, stars: 5, review: "Good work", createdAt: 1,
    });
    await setDoc(doc(db, "worker_stats", WORKER), { count: 1, sum: 5, average: 5, updatedAt: 1 });
  });

  // Participants may read the rating they gave or received; a stranger may not.
  await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), "ratings", `${JOB}_${OWNER}`)));
  await assertSucceeds(getDoc(doc(as(WORKER, freshAuth()), "ratings", `${JOB}_${OWNER}`)));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "ratings", `${JOB}_${OWNER}`)));

  // The aggregate is public to signed-in accounts, and writable by none of them.
  await assertSucceeds(getDoc(doc(as(STRANGER, freshAuth()), "worker_stats", WORKER)));
  for (const actor of [as(OWNER, freshAuth()), as(WORKER, freshAuth()), as(ADMIN, adminAuth())]) {
    await assertFails(setDoc(doc(actor, "worker_stats", WORKER), { count: 999, sum: 4995, average: 5 }));
    await assertFails(setDoc(doc(actor, "ratings", `${JOB}_${OWNER}`), { stars: 1 }));
    await assertFails(setDoc(doc(actor, "ratings", "forged"), { jobId: JOB, fromUid: OWNER, toUid: WORKER, stars: 1 }));
  }
});

test("guarantor intake audit is operator evidence, never client data", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "guarantor_intake_audit", "a1"), {
      workerUid: WORKER, at: 1, accepted: false, rejectionCodes: "DUPLICATE_GUARANTOR", flags: [],
    });
  });
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "guarantor_intake_audit", "a1")));
  await assertFails(getDoc(doc(as(WORKER, freshAuth()), "guarantor_intake_audit", "a1")));
  await assertFails(setDoc(doc(as(WORKER, freshAuth()), "guarantor_intake_audit", "forged"), { accepted: true }));
});

// ---- REM-015: quote READS are scoped to the author, the job owner and admins ---------------
//
// The update rule below was tested; the READ rule was not tested at all, and the story's second
// criterion is exactly "unrelated authenticated read denied". A quote carries a worker's price and
// terms before the job owner has hired them, so an unscoped read leaks every bidder's number.

test("a quote is not readable by an unrelated signed-in account", async () => {
  await assertFails(getDoc(doc(as(STRANGER), "job_quotes", QUOTE)));
});

test("a quote is readable by its author and by the owner of the job", async () => {
  await assertSucceeds(getDoc(doc(as(WORKER), "job_quotes", QUOTE)));
  await assertSucceeds(getDoc(doc(as(OWNER), "job_quotes", QUOTE)));
});

test("an unauthenticated reader cannot read a quote, and an admin can", async () => {
  await assertFails(getDoc(doc(anon(), "job_quotes", QUOTE)));
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "job_quotes", QUOTE)));
});

test("quoting on someone else's job does not make the quote yours to read", async () => {
  // The read branch keys on `workerId == request.auth.uid` -- the author -- not on who is looking at
  // it. Seeded with the rules disabled so this measures the READ rule alone rather than the create
  // rule that would have refused the write.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "job_quotes", "quote_foreign"), {
      jobId: JOB_LIVE, workerId: STRANGER, proposedRate: 1, proposedHours: 1, totalQuoteMinor: 100,
      status: "PENDING",
    });
  });
  // STRANGER authored it, so they may read it; WORKER is a participant in the job but did not author
  // this one and is not its owner, so they may not.
  await assertSucceeds(getDoc(doc(as(STRANGER), "job_quotes", "quote_foreign")));
  await assertFails(getDoc(doc(as(WORKER), "job_quotes", "quote_foreign")));
});

test("a quote whose parent job is missing cannot be read by a non-owner", async () => {
  // The owner branch dereferences the parent job. `get()` on a document that does not exist returns
  // null, and `null.postedByUid` is an evaluation error -- which denies, so the safe direction. This
  // pins that it denies rather than throwing open.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "job_quotes", "quote_orphan"), {
      jobId: "job_that_does_not_exist", workerId: WORKER,
      proposedRate: 1, proposedHours: 1, totalQuoteMinor: 100, status: "PENDING",
    });
  });
  await assertFails(getDoc(doc(as(OWNER), "job_quotes", "quote_orphan")));
  // The author still reads their own, because that branch never dereferences the job.
  await assertSucceeds(getDoc(doc(as(WORKER), "job_quotes", "quote_orphan")));
});

// ---- N8: the job_quotes update rule -------------------------------------------------------

test("N8: a client cannot edit the priced terms of a pending quote", async () => {
  // The rule used to be `hasOnly([])`: true only when nothing changed, so it allowed the no-op and
  // denied real edits. Widening it must not mean letting a worker rewrite their own price.
  await assertFails(
    updateDoc(doc(as(WORKER), "job_quotes", QUOTE), { totalQuoteMinor: 1 })
  );
  await assertFails(
    updateDoc(doc(as(WORKER), "job_quotes", QUOTE), { proposedRate: 1, proposedHours: 1 })
  );
});

test("N8: a client cannot decide their own quote", async () => {
  // A worker must not mark their quote ACCEPTED. The repository's Room-only response is not
  // a server acceptance endpoint; the connected decision workflow is still unfinished.
  await assertFails(
    updateDoc(doc(as(WORKER), "job_quotes", QUOTE), { status: "ACCEPTED" })
  );
});

test("N8: a no-op update is denied, which is exactly what the old rule allowed", async () => {
  // `hasOnly([])` was true here and false for every real edit — the inverse of an allowlist. The
  // no-op must be refused too, so that "the rule permits only nothing" can never come back.
  await assertFails(
    updateDoc(doc(as(WORKER), "job_quotes", QUOTE), { workerName: "Worker" })
  );
});

test("N8: the resident cannot rewrite a worker's quote", async () => {
  await assertFails(
    updateDoc(doc(as(OWNER, freshAuth()), "job_quotes", QUOTE), { totalQuoteMinor: 1 })
  );
});

test("N8: an unrelated account cannot touch the quote at all", async () => {
  await assertFails(
    updateDoc(doc(as(STRANGER), "job_quotes", QUOTE), { status: "REJECTED" })
  );
});

test("N8: an admin client cannot resolve a quote through an unaudited direct update", async () => {
  // Oversight capability is not an audited quote decision. Admin SDK writers are unaffected.
  await assertFails(
    updateDoc(doc(as(ADMIN, adminAuth()), "job_quotes", QUOTE), { status: "REJECTED" })
  );
});

test("N8: a worker cannot erase a stored quote even with fresh auth", async () => {
  await assertFails(
    deleteDoc(doc(as(WORKER, freshAuth()), "job_quotes", QUOTE))
  );
});

// ---- F-4.2: worker_training is server-authoritative ---------------------------------------

test("F-4.2: a worker cannot self-certify their own training", async () => {
  // `setWorkerActivationStatus` refuses to activate anyone whose training status is not COMPLETED,
  // so this single field is the gate between an untrained worker and a paid, activated account.
  await assertFails(
    updateDoc(doc(as(OWNER), "worker_training", OWNER), { status: "COMPLETED" })
  );
});

test("F-4.2: a worker cannot create a COMPLETED training record for themselves", async () => {
  // create was equally unguarded, so the update fix alone would have left the same hole open.
  await assertFails(
    setDoc(doc(as(STRANGER), "worker_training", STRANGER), { status: "COMPLETED", totalModules: 3 })
  );
});

test("F-4.2: a worker cannot fabricate a module completion either", async () => {
  await assertFails(
    updateDoc(doc(as(OWNER), "worker_training", OWNER), {
      completedModulesCsv: "1,2,3",
      currentModuleIndex: 3,
    })
  );
});

test("F-4.2: another account cannot touch a worker's training record", async () => {
  await assertFails(
    updateDoc(doc(as(STRANGER), "worker_training", OWNER), { status: "COMPLETED" })
  );
});

test("F-4.2: an admin client cannot certify training outside an authoritative workflow", async () => {
  await assertFails(
    updateDoc(doc(as(ADMIN, adminAuth()), "worker_training", OWNER), { status: "COMPLETED" })
  );
});

test("F-4.2: the owner reads training but cannot reset a decision by direct erasure", async () => {
  // Account erasure is the separately gated server workflow, not deletion of individual grants.
  await assertSucceeds(getDoc(doc(as(OWNER), "worker_training", OWNER)));
  await assertFails(deleteDoc(doc(as(OWNER, freshAuth()), "worker_training", OWNER)));
});

test("users/{uid}/verification is not a client-writable forgery bucket", async () => {
  // It had no reader, writer or server consumer, so it protected nothing — but it was an
  // owner-writable document named "verification", one wiring change away from being trusted.
  await assertFails(
    setDoc(doc(as(OWNER), "users", OWNER, "verification", "kyc"), { status: "APPROVED" })
  );
  // Another account could never reach it before or after; assert that too.
  await assertFails(
    setDoc(doc(as(STRANGER), "users", OWNER, "verification", "kyc"), { status: "APPROVED" })
  );
  // The owner may still READ their own verification data; only the write is closed.
  await assertSucceeds(getDoc(doc(as(OWNER), "users", OWNER, "verification", "kyc")));
});

// ---- providers: the catalogue row is owned, the decisions about it are not -----------------

test("a worker cannot self-activate through their own catalogue row", async () => {
  // `isActivated` is what setWorkerActivationStatus refuses to grant without approved KYC and
  // completed training, and what the client reads back to unlock the worker dashboard.
  await assertFails(
    updateDoc(doc(as(WORKER), "providers", WORKER), { isActivated: true })
  );
});

test("a suspended worker cannot un-suspend themselves", async () => {
  // resolveDispute (WORKER_SUSPENDED) and admin action both write isActivated: false. If the owner
  // could write it, every suspension would be advisory.
  await assertFails(
    updateDoc(doc(as(WORKER), "providers", WORKER), { isActivated: true, updatedAt: Date.now() })
  );
});

test("a worker cannot self-approve their KYC through the catalogue row", async () => {
  await assertFails(
    updateDoc(doc(as(WORKER), "providers", WORKER), { kycStatus: "APPROVED" })
  );
});

test("a provider cannot be created pre-activated", async () => {
  await assertFails(
    setDoc(doc(as(STRANGER), "providers", STRANGER), { name: "New", isActivated: true })
  );
});

test("a worker cannot make themselves available — availability is a server decision", async () => {
  // MATCH-003. `isAvailable` must come from the setWorkerAvailability callable: if the owner could
  // write it, a modified client could appear dispatchable while its consent UI says otherwise, and
  // the server's "publish only while available" check would be reading a flag the client chose.
  await assertFails(updateDoc(doc(as(WORKER), "providers", WORKER), { isAvailable: true }));
});

test("a worker cannot plant a temporary unavailability marker in the provider row", async () => {
  // The bounded pause and its timestamp are server-owned just like isAvailable/lastLocationAt; a
  // modified client must not create an effectively permanent or forged-expiry marker.
  await assertFails(updateDoc(doc(as(WORKER), "providers", WORKER), {
    unavailableUntil: Date.now() + 60_000,
    unavailabilitySetAt: Date.now(),
  }));
});

test("a worker cannot publish their own location through the catalogue row", async () => {
  // The freshness check is `lastLocationAt`, stamped by the server. A client write could set it to
  // any value, including one that never goes stale, so the position and its timestamp are
  // callable-only.
  await assertFails(
    updateDoc(doc(as(WORKER), "providers", WORKER), {
      latitude: 0.3476,
      longitude: 32.5825,
      geohash: "s0x4",
      lastLocationAt: Date.now(),
    })
  );
});

test("a worker cannot erase a suspension by writing their own location block", async () => {
  // The blocked reason and its timestamp are server-owned too: a client that could clear them would
  // make "why is nobody contacting me" a state it could hide.
  await assertFails(
    updateDoc(doc(as(WORKER), "providers", WORKER), {
      availabilityBlockedReason: null,
      availabilitySetAt: Date.now(),
    })
  );
});

test("a provider may still edit their own catalogue details", async () => {
  // The allowlist must match what syncProviderToFirestore actually writes, or the app breaks.
  await assertSucceeds(
    updateDoc(doc(as(WORKER), "providers", WORKER), {
      name: "Worker Renamed",
      tagline: "Plumber",
      bio: "Fifteen years",
      hourlyRate: 30000,
    })
  );
});

test("a provider may still create their own plain catalogue row", async () => {
  await assertSucceeds(
    setDoc(doc(as(STRANGER), "providers", STRANGER), {
      id: STRANGER,
      name: "New Worker",
      category: "PLUMBING",
      neighborhood: "Kawempe",
      hourlyRate: 25000,
    })
  );
});

test("a worker cannot set their own reputation", async () => {
  // AUDIT-R39: `rating` and `completedJobsCount` were in the self-editable allowlist, and nothing
  // on the server writes either -- `syncProviderToFirestore` runs on the worker's own device. Every
  // screen that shows a provider reads `rating`, so a modified client could award itself 5.0 stars.
  await assertFails(
    updateDoc(doc(as(WORKER), "providers", WORKER), { rating: 5.0 })
  );
  await assertFails(
    updateDoc(doc(as(WORKER), "providers", WORKER), { completedJobsCount: 9999 })
  );
  // Not smuggled alongside a legitimate edit: the diff is checked, not the document.
  await assertFails(
    updateDoc(doc(as(WORKER), "providers", WORKER), { bio: "Fifteen years", rating: 5.0 })
  );
});

test("a provider cannot be created with a reputation already attached", async () => {
  // A brand-new row claiming 5.0 stars and a job history it never had.
  await assertFails(
    setDoc(doc(as(STRANGER), "providers", STRANGER), {
      id: STRANGER,
      name: "New Worker",
      rating: 5.0,
      completedJobsCount: 500,
    })
  );
});

test("an admin client cannot rewrite server-derived provider reputation", async () => {
  // FULL-039 intentionally closes this unaudited override. The Admin SDK aggregate is unaffected.
  await assertFails(
    updateDoc(doc(as(ADMIN, adminAuth()), "providers", WORKER), { rating: 4.2 })
  );
});

test("one provider cannot edit another provider's row", async () => {
  await assertFails(
    updateDoc(doc(as(WORKER), "providers", OWNER), { name: "Hijacked" })
  );
});

test("an admin client must suspend through the authoritative callable, not a provider write", async () => {
  // FULL-039: client privilege is not an audited Admin SDK decision. No override is restored here.
  await assertFails(
    updateDoc(doc(as(ADMIN, adminAuth()), "providers", OWNER), { isActivated: false })
  );
});

test("a merged catalogue sync leaves the server-owned fields untouched", async () => {
  // `syncProviderToFirestore` writes exactly this shape with SetOptions.merge(). The allowlist must
  // accept it, and the merge must not disturb isActivated/kycStatus -- otherwise a worker re-saving
  // their profile would silently un-suspend themselves.
  const db = as(WORKER);
  await assertSucceeds(
    setDoc(doc(db, "providers", WORKER), {
      id: WORKER,
      name: "Worker",
      tagline: "Plumber",
      category: "PLUMBING",
      neighborhood: "Kawempe",
      hourlyRate: 30000,
      // AUDIT-R39: `rating` and `completedJobsCount` are deliberately NOT here any more. They were
      // in the allowlist and in the mirror, which is exactly how a worker could set their own
      // reputation; the client no longer sends them and this rule no longer accepts them. This
      // fixture has to describe the payload the app sends TODAY or it tests a sync that cannot run.
      // FULL-039 likewise removed the self-issued isVerifiedResident badge from the catalogue map.
      bio: "Fifteen years",
      skillsCsv: "Plumbing",
    }, { merge: true })
  );

  // The suspension recorded by the admin/dispute path must still be there.
  await env.withSecurityRulesDisabled(async (context) => {
    const snap = await getDoc(doc(context.firestore(), "providers", WORKER));
    assert.equal(snap.data().isActivated, false, "a catalogue sync must not clear a suspension");
  });
});

// ---- sosIncidents: either party may raise, so "the raiser is a party" is the rule ----------

test("a WORKER may raise an SOS and the mirror is accepted", async () => {
  // This is the case that was broken: `postedByUid` carries the JOB OWNER, so the old
  // `postedByUid == request.auth.uid` create rule denied the worker's alarm and queued it for
  // retry forever -- and the worker is the likeliest person to press the panic button.
  await assertSucceeds(
    setDoc(doc(as(WORKER), "sosIncidents", "sos_worker"), {
      postedByUid: OWNER,
      jobOwnerUid: OWNER,
      jobId: JOB_LIVE,
      status: "ACTIVE",
      assignedProviderUid: WORKER,
    })
  );
});

test("a STRANGER cannot raise an SOS on someone else's job", async () => {
  await assertFails(
    setDoc(doc(as(STRANGER), "sosIncidents", "sos_foreign"), {
      postedByUid: OWNER,
      jobId: JOB_LIVE,
      status: "ACTIVE",
    })
  );
});

test("an SOS cannot be mirrored against a job that does not exist", async () => {
  await assertFails(
    setDoc(doc(as(WORKER), "sosIncidents", "sos_none"), {
      postedByUid: OWNER,
      jobId: "job_that_does_not_exist",
      status: "ACTIVE",
    })
  );
});

test("an unassigned job's owner can raise an SOS although there is no provider uid yet", async () => {
  // THE CASE THAT WAS BROKEN, and it is the common one: a resident presses panic on a job nobody has
  // accepted yet, so there is no `assignedProviderUid` to send. The client mirror wrote that field as
  // a raw `null` (the job mirror uses `?: ""`, the SOS mirror did not), and this rule read
  // `request.resource.data.assignedProviderUid` -- a null -- inside a read branch. Rules do not treat
  // that as false; the comparison errors, the whole create is denied, and the mirror is retried
  // forever while the alarm never reaches the admin queue. The person at risk is the resident who
  // pressed the button, and the failure is invisible: the local incident still shows as raised.
  await assertSucceeds(
    setDoc(doc(as(OWNER), "sosIncidents", "sos_unassigned"), {
      postedByUid: OWNER,
      jobOwnerUid: OWNER,
      jobId: JOB_REQUEST,
      status: "ACTIVE",
      assignedProviderUid: null,
      assignedProviderId: null,
    })
  );
});

test("a provider who does not hold the job cannot read the owner's incident by asserting a field", async () => {
  // ACCEPTANCE CRITERION "provider-only field rejected", measured. `assignedProviderUid` was taken
  // from whoever wrote the document, and the read rule trusts it -- so an account that is a party to
  // NO job could read another household's emergency if the create rule ever let it write that field.
  // The create rule binds the RAISER through `isJobParticipant(jobId)` on the job document, which is
  // the real fix; this pins the consequence so a future relaxation of create cannot quietly open the
  // read side.
  await assertFails(
    setDoc(doc(as(WORKER), "sosIncidents", "sos_forged_provider"), {
      postedByUid: OWNER,
      jobOwnerUid: OWNER,
      jobId: JOB_REQUEST,          // WORKER is not a participant: no assignment, not the owner
      status: "ACTIVE",
      assignedProviderUid: WORKER, // the self-asserted field this used to trust
    })
  );
  await assertFails(getDoc(doc(as(WORKER), "sosIncidents", "sos_forged_provider")));
});

test("either party of the job can read its incident, a stranger cannot", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "sosIncidents", "sos_worker"), {
      postedByUid: OWNER, jobOwnerUid: OWNER, jobId: JOB_LIVE, status: "ACTIVE",
      assignedProviderUid: WORKER,
    });
    await setDoc(doc(context.firestore(), "sosIncidents", "sos_owner"), {
      postedByUid: OWNER, jobOwnerUid: OWNER, jobId: JOB_LIVE, status: "ACTIVE",
      assignedProviderUid: WORKER,
    });
  });

  await assertSucceeds(getDoc(doc(as(WORKER), "sosIncidents", "sos_worker")));
  await assertSucceeds(getDoc(doc(as(OWNER), "sosIncidents", "sos_worker")));
  await assertSucceeds(getDoc(doc(as(OWNER), "sosIncidents", "sos_owner")));
  await assertSucceeds(getDoc(doc(as(WORKER), "sosIncidents", "sos_owner")));
  await assertFails(getDoc(doc(as(STRANGER), "sosIncidents", "sos_worker")));
});

test("a client cannot mutate an incident's lifecycle", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "sosIncidents", "sos_worker"), {
      postedByUid: OWNER, jobOwnerUid: OWNER, jobId: JOB_LIVE, status: "ACTIVE",
    });
  });
  await assertFails(
    updateDoc(doc(as(WORKER), "sosIncidents", "sos_worker"), { status: "CLEARED" })
  );
  await assertFails(
    updateDoc(doc(as(OWNER), "sosIncidents", "sos_worker"), { status: "CLEARED" })
  );
});

test("an admin can still clear an incident", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "sosIncidents", "sos_worker"), {
      postedByUid: OWNER, jobOwnerUid: OWNER, jobId: JOB_LIVE, status: "ACTIVE",
    });
  });
  await assertSucceeds(
    updateDoc(doc(as(ADMIN, adminAuth()), "sosIncidents", "sos_worker"), { status: "CLEARED" })
  );
});

test("a worker cannot redirect dispatch by writing dispatchTopic", async () => {
  // `jobAlertDispatch.selectSmsRecipients` reads `dispatchTopic` to choose which SMS topic a
  // worker's job alerts go to. It is server-owned; a client write would redirect dispatch.
  await assertFails(
    updateDoc(doc(as(WORKER), "providers", WORKER), { dispatchTopic: "someone_elses_topic" })
  );
  await assertFails(
    updateDoc(doc(as(WORKER), "providers", WORKER), { dispatchPhone: "+256700000000" })
  );
});

test("a worker cannot re-suspend-proof their own row while editing the catalogue", async () => {
  // The allowlist is EXACTLY the fields the client syncs, so bundling a server-owned field with a
  // legitimate edit must be rejected wholesale rather than applied partially.
  await assertFails(
    updateDoc(doc(as(WORKER), "providers", WORKER), {
      name: "Worker",
      isActivated: true,
    })
  );
});

// ---------------------------------------------------------------- AUDIT-R35 coverage gaps
//
// These four collections had non-trivial rules and were referenced by no test. A rule nobody
// exercises is a rule nobody has verified -- the emulator would have said "green" whether the
// scoping below worked or not.

test("a dispute is readable only by its own parties and an admin", async () => {
  const dispute = (db) => doc(db, "disputes", "d1");
  await assertFails(getDoc(dispute(anon())));
  await assertFails(getDoc(dispute(as(STRANGER, freshAuth()))));
  // Both sides of the dispute, not just the filer.
  await assertSucceeds(getDoc(dispute(as(OWNER, freshAuth()))));
  await assertSucceeds(getDoc(dispute(as(WORKER, freshAuth()))));
  await assertSucceeds(getDoc(dispute(as(ADMIN, adminAuth()))));
});

test("a redacted dispute stays readable by the surviving party, and by nobody else", async () => {
  // REM-037: account deletion redacts a dispute instead of deleting it, so the complaint outlives
  // whoever closed their account. Two things must hold afterwards.
  //
  // 1. The surviving party can still read it. The worker who was complained about is the person the
  //    record exists to be fair to, and they must be able to see that the complaint against them is
  //    still on file (with the reporter's identity replaced) rather than watch it vanish.
  // 2. A stranger still cannot. Redaction replaces uids with a sentinel; if the rule matched on a
  //    sentinel value rather than a uid, every redacted dispute would become world-readable.
  // `d1` is seeded in beforeEach with the rules disabled: reportedBy OWNER, reportedUserId WORKER.
  // `d_redacted` is the shape the deletion function leaves behind when the reporter has departed --
  // their uid replaced by the sentinel, the complaint and its subject untouched.
  //
  // as(WORKER) is the reported party and is still a party to the record.
  await assertSucceeds(getDoc(doc(as(WORKER, freshAuth()), "disputes", "d_redacted")));
  // The reporter is gone; the sentinel is not a uid, so nobody "is" the reporter any more. If the rule
  // matched on the sentinel rather than a uid, every redacted dispute would become world-readable.
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "disputes", "d_redacted")));
  await assertFails(getDoc(doc(anon(), "disputes", "d_redacted")));
  // The desk can still read it, which is the point of keeping it.
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "disputes", "d_redacted")));
});

test("direct dispute filing and direct operator resolution are both refused", async () => {
  const asOwner = as(OWNER, freshAuth());
  // Filing against someone else's identity is refused at the boundary.
  await assertFails(
    setDoc(doc(asOwner, "disputes", "forged"), { jobId: JOB, reportedBy: WORKER, status: "OPEN" })
  );
  // FULL-040: even correctly attributed intake must go through the callable.
  await assertFails(
    setDoc(doc(asOwner, "disputes", "mine"), { jobId: JOB, reportedBy: OWNER, reportedUserId: WORKER, status: "OPEN" })
  );
  // Nobody resolves their own dispute from a client.
  await assertFails(updateDoc(doc(asOwner, "disputes", "d1"), { status: "RESOLVED" }));
  await assertFails(updateDoc(doc(as(ADMIN, adminAuth()), "disputes", "d1"), { status: "RESOLVED" }));
});

test("legacy direct dispute intake is retired, including otherwise correctly attributed reports", async () => {
  const owner = as(OWNER, freshAuth());
  const worker = as(WORKER, freshAuth());
  const base = { id: "legacy", jobId: JOB, reportedBy: OWNER, reportedUserId: WORKER,
    disputeReason: "quality", description: "The work was not completed as agreed.", evidenceUrlsCsv: "",
    status: "OPEN", adminNotes: "", resolutionType: "", resolutionAmount: 0,
    createdAt: 1, updatedAt: 1, resolvedAt: 0, resolvedBy: "" };
  await assertFails(setDoc(doc(owner, "disputes", "legacy"), base));
  await assertFails(setDoc(doc(worker, "disputes", "worker-report"),
    { ...base, id: "worker-report", reportedBy: WORKER, reportedUserId: OWNER }));
  const denied = [
    { status: "RESOLVED" }, { resolutionType: "RELEASE_TO_PROVIDER" }, { resolutionAmount: 1 },
    { resolvedAt: 1 }, { resolvedBy: ADMIN }, { adminNotes: "forged" },
    { decision: { outcome: "NO_ACTION" } }, { reportedUserId: STRANGER },
    { jobId: "missing-job" }, { reportedBy: STRANGER }, { id: "different-id" },
  ];
  for (let i = 0; i < denied.length; i++) {
    await assertFails(setDoc(doc(owner, "disputes", `bad-${i}`), { ...base, id: `bad-${i}`, ...denied[i] }));
  }
  await assertFails(setDoc(doc(as(STRANGER, freshAuth()), "disputes", "stranger"),
    { ...base, id: "stranger", reportedBy: STRANGER, reportedUserId: OWNER }));
});

test("the refund ledger, the audit trail, the reconciliation markers and the sensitive-read ledger are admin-read and never client-written", async () => {
    for (const [collectionName, id] of [["refunds", "r1"], ["admin_audit", "a1"], ["admin_audit_reconciliation", "rec1"], ["sensitive_access_ledger", "u1_2026-11-24"]]) {
    const ref = (db) => doc(db, collectionName, id);
    await assertFails(getDoc(ref(anon())));
    await assertFails(getDoc(ref(as(OWNER, freshAuth()))));
    await assertFails(getDoc(ref(as(WORKER, freshAuth()))));
    await assertSucceeds(getDoc(ref(as(ADMIN, adminAuth()))));

    // Not writable by anyone through the client, including an admin -- only the Admin SDK writes
    // these, which bypasses rules entirely.
    await assertFails(setDoc(ref(as(ADMIN, adminAuth())), { forged: true }));
    await assertFails(updateDoc(ref(as(ADMIN, adminAuth())), { forged: true }));
    await assertFails(getDoc(ref(as(OWNER, freshAuth()))));
  }
});

test("job creation accepts an absent or numeric location pair, but rejects null and half-pairs", async () => {
  // D-2026-11-24-2: latitude/longitude are the point the matching engine distances from. A job with
  // one and not the other is not a location, it is a bug -- and the dispatcher would answer
  // NO_LOCATION for it while the customer believed they had pinned a spot.
  const draft = (extra) => ({
    postedByUid: OWNER,
    postedByResident: "Resident",
    status: "REQUESTED",
    escrowStatus: "QUOTE_PENDING",
    budget: 50000,
    ...extra,
  });

  // GAP-008 AC3: job creation now requires a recorded age confirmation, and this test is about the
  // dispatch location. Confirming up front means a failure below is about the pin, not about a
  // precondition that has nothing to do with what is being proven.
  await confirmAge(OWNER);

  // Both present: allowed.
  await assertSucceeds(
    setDoc(doc(as(OWNER, freshAuth()), "jobs", "job_located"), draft({ latitude: 0.3476, longitude: 32.5825 }))
  );
  // Neither present: allowed for a user without a current fix; dispatch remains NO_LOCATION.
  await assertSucceeds(setDoc(doc(as(OWNER, freshAuth()), "jobs", "job_unlocated"), draft({})));
  // Explicit nulls are not absence. The mirror must omit both keys when it has no fix.
  await assertFails(
    setDoc(doc(as(OWNER, freshAuth()), "jobs", "job_null_pair"), draft({ latitude: null, longitude: null }))
  );
  // Half a pair: denied, in both directions.
  await assertFails(
    setDoc(doc(as(OWNER, freshAuth()), "jobs", "job_half_lat"), draft({ latitude: 0.3476 }))
  );
  await assertFails(
    setDoc(doc(as(OWNER, freshAuth()), "jobs", "job_half_lng"), draft({ longitude: 32.5825 }))
  );
  // Present but not a number: denied, so a string cannot reach `resolveCentre`.
  await assertFails(
    setDoc(doc(as(OWNER, freshAuth()), "jobs", "job_bad_lat"), draft({ latitude: "0.3476", longitude: 32.5825 }))
  );
});

test("the SOS throttle counter is not writable or readable from any client", async () => {
  // REM-038: this document is the per-user raise counter. A client that could write it could reset
  // its own throttle, which is the same as not having one; a client that could read it could watch
  // somebody else's emergency history. Only the Admin SDK in the trigger touches it.
  const rate = (db) => doc(db, "users", WORKER, "sosRateLimits", "sos");
  await assertFails(getDoc(rate(anon())));
  await assertFails(getDoc(rate(as(WORKER, freshAuth()))));
  await assertFails(getDoc(rate(as(ADMIN, adminAuth()))));
  for (const actor of [anon(), as(WORKER, freshAuth()), as(ADMIN, adminAuth())]) {
    await assertFails(setDoc(rate(actor), { windowStart: 0, count: 0 }));
    await assertFails(setDoc(rate(actor), { windowStart: Date.now(), count: 99 }));
  }
});

test("momo payouts are limited to the parties and created only by an admin", async () => {
  const payout = (db) => doc(db, "momo_payouts", "p1");
  await assertFails(getDoc(payout(anon())));
  await assertFails(getDoc(payout(as(STRANGER, freshAuth()))));
  await assertSucceeds(getDoc(payout(as(WORKER, freshAuth()))));
  await assertSucceeds(getDoc(payout(as(ADMIN, adminAuth()))));

  // A client cannot mint a payout, and nobody can delete one.
  await assertFails(setDoc(doc(as(OWNER, freshAuth()), "momo_payouts", "forged"), { amount: 1 }));
  await assertFails(deleteDoc(doc(as(ADMIN, adminAuth()), "momo_payouts", "p1")));
});

// ---- dispatch_attempts: written by the sweep, read by its candidates ------------------------

/** A dispatch attempt, as the Admin SDK writes it. */
const attemptDoc = (overrides = {}) => ({
  jobId: "job_completed",
  attemptNumber: 1,
  radiusKm: 5,
  status: "ACTIVE",
  candidateUids: [WORKER],
  contactedUids: [WORKER, "another_worker"],
  deadline: Date.now() + 25_000,
  createdAt: Date.now(),
  winnerUid: null,
  failureReason: null,
  ...overrides,
});

test("a candidate can read the attempt that contacted them", async () => {
  // The opportunity screen needs it: deadline and radius come from here.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "dispatch_attempts", "dispatch_job_completed_1"), attemptDoc());
  });
  await assertSucceeds(getDoc(doc(as(WORKER, {}), "dispatch_attempts", "dispatch_job_completed_1")));
});

test("a worker who was not contacted cannot read the attempt", async () => {
  // It would reveal which other workers were contacted, i.e. the ledger for the whole job.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "dispatch_attempts", "dispatch_job_completed_1"), attemptDoc());
  });
  await assertFails(getDoc(doc(as(STRANGER, {}), "dispatch_attempts", "dispatch_job_completed_1")));
});

test("the job owner cannot read the dispatch ledger", async () => {
  // The customer does not need to see which individual workers were approached and declined; that
  // is other users' data. They get the outcome, which is recorded on the job.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "dispatch_attempts", "dispatch_job_completed_1"), attemptDoc());
  });
  await assertFails(getDoc(doc(as(OWNER, {}), "dispatch_attempts", "dispatch_job_completed_1")));
});

test("an admin can read the dispatch ledger", async () => {
  // Support needs it to answer "why was nobody sent this job".
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "dispatch_attempts", "dispatch_job_completed_1"), attemptDoc());
  });
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "dispatch_attempts", "dispatch_job_completed_1")));
});

test("no client can create a dispatch attempt", async () => {
  // A writable attempt would let a worker add themselves to a group or extend their own deadline.
  await assertFails(
    setDoc(doc(as(WORKER, {}), "dispatch_attempts", "dispatch_forged_1"), attemptDoc({ candidateUids: [WORKER] }))
  );
});

test("no client can extend their own acceptance deadline", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "dispatch_attempts", "dispatch_job_completed_1"), attemptDoc());
  });
  await assertFails(
    updateDoc(doc(as(WORKER, {}), "dispatch_attempts", "dispatch_job_completed_1"), {
      deadline: Date.now() + 3_600_000,
    })
  );
});

// ---- SMS messaging: server-only collections -----------------------------------------------
//
// Every one of these is written by a Cloud Function through the Admin SDK, which bypasses rules
// entirely. So the rule's job is not to permit the writer — it is to prove that no *client* has any
// access at all. A readable `sms_messages` would expose other workers' alerts and a masked phone
// number; a writable `sms_suppressions` would let a device silence a worker's alerts or re-subscribe
// one who had opted out.

/** A message record, as `sendOne` writes it. */
const smsMessageDoc = (overrides = {}) => ({
  notificationId: "jobalert_job_1_worker_uid_1",
  provider: "ugatext",
  providerMessageId: "msg_1",
  recipientMasked: "+2567•••3456",
  purpose: "job_alert",
  status: "queued",
  segments: 1,
  cost: 25,
  currency: "UGX",
  sandbox: false,
  idempotencyKey: "jobalert_job_1_worker_uid_1",
  attempts: 1,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  ...overrides,
});

/** Seed a server-owned document with rules disabled, mirroring the Admin SDK. */
async function seed(path, collection, id, data) {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), path, id), data);
  });
}

test("no client can read a sent message, not even its own worker", async () => {
  // The worker was told about `job_1`, but the record also names the cost, the provider id and every
  // status transition. Reading it would leak the platform's spend and other workers' alert keys.
  await seed("sms_messages", "sms_messages", "jobalert_job_1_worker_uid_1", smsMessageDoc());
  await assertFails(getDoc(doc(as(WORKER, {}), "sms_messages", "jobalert_job_1_worker_uid_1")));
  await assertFails(getDoc(doc(as(OWNER, {}), "sms_messages", "jobalert_job_1_worker_uid_1")));
});

test("an admin cannot read messages from the client SDK either", async () => {
  // The admin view is a callable (`getSmsMessagingOverview`), not a direct read. Allowing an admin
  // token here would be a second, unaudited path to the same data.
  await seed("sms_messages", "sms_messages", "jobalert_job_1_worker_uid_1", smsMessageDoc());
  await assertFails(getDoc(doc(as(ADMIN, adminAuth()), "sms_messages", "jobalert_job_1_worker_uid_1")));
});

test("no client can create or overwrite a message record", async () => {
  await assertFails(setDoc(doc(as(WORKER, {}), "sms_messages", "forged_1"), smsMessageDoc()));
  await seed("sms_messages", "sms_messages", "jobalert_job_1_worker_uid_1", smsMessageDoc());
  await assertFails(
    updateDoc(doc(as(WORKER, {}), "sms_messages", "jobalert_job_1_worker_uid_1"), { status: "delivered" })
  );
});

test("MSG-031: an OTP challenge is not readable by any client, including its own phone owner", async () => {
  // The record holds the live verification id, the attempt counter and the send timestamp. A client
  // that could read it learns when a code exists and for which number; a client that could write it
  // could reset the attempt counter and turn the 5-try limit into an unlimited one.
  const challenge = {
    requestId: "v_1760425200000_8fa12bc3901d",
    attempts: 0,
    sentAt: Date.now(),
    verified: false,
  };
  await seed("otp_challenges", "otp_challenges", "+256772123456", challenge);

  await assertFails(getDoc(doc(as(WORKER, {}), "otp_challenges", "+256772123456")));
  await assertFails(getDoc(doc(as(OWNER, {}), "otp_challenges", "+256772123456")));
  await assertFails(getDoc(doc(as(ADMIN, adminAuth()), "otp_challenges", "+256772123456")));
});

test("REM-017: no client can read or reset its own rate-limit counter", async () => {
  // The limiter is only a limit if the limited party cannot clear it. Reading is denied too, and not
  // for tidiness: the counter tells a caller exactly how much budget is left, which is the one number a
  // script would probe to pace itself just under the limit.
  const counter = { windowStart: Date.now(), count: 10 };
  await seed("callable_rate_limits", "callable_rate_limits", "resolveDispute__uid_1", counter);

  await assertFails(getDoc(doc(as(OWNER, {}), "callable_rate_limits", "resolveDispute__uid_1")));
  await assertFails(getDoc(doc(as(WORKER, {}), "callable_rate_limits", "resolveDispute__uid_1")));
  // Administrators included: the console and the callable reach this collection through admin rights,
  // which bypass rules, so a rule that admits an admin claim would only widen the client surface.
  await assertFails(getDoc(doc(as(ADMIN, adminAuth()), "callable_rate_limits", "resolveDispute__uid_1")));

  // And a caller cannot reset their own counter to zero, which is the whole game.
  await assertFails(setDoc(doc(as(OWNER, {}), "callable_rate_limits", "resolveDispute__uid_1"), { count: 0 }));
  await assertFails(updateDoc(doc(as(OWNER, {}), "callable_rate_limits", "resolveDispute__uid_1"), { count: 0 }));
  await assertFails(deleteDoc(doc(as(OWNER, {}), "callable_rate_limits", "resolveDispute__uid_1")));
});

test("MSG-031: no client can create or reset an OTP challenge", async () => {
  const forged = { requestId: "forged", attempts: 0, sentAt: Date.now(), verified: true };
  await assertFails(setDoc(doc(as(WORKER, {}), "otp_challenges", "+256772999999"), forged));

  await seed("otp_challenges", "otp_challenges", "+256772123456", {
    requestId: "v_1",
    attempts: 4,
    sentAt: Date.now(),
    verified: false,
  });
  // The attempt counter is the whole guess limit. Resetting it is the attack.
  await assertFails(
    updateDoc(doc(as(WORKER, {}), "otp_challenges", "+256772123456"), { attempts: 0 })
  );
  await assertFails(
    updateDoc(doc(as(WORKER, {}), "otp_challenges", "+256772123456"), { verified: true })
  );
});

test("MSG-031: the per-IP OTP throttle is server-only", async () => {
  await seed("otp_ip_limits", "otp_ip_limits", "203.0.113.7", { windowStart: Date.now(), count: 3 });
  await assertFails(getDoc(doc(as(WORKER, {}), "otp_ip_limits", "203.0.113.7")));
  await assertFails(setDoc(doc(as(WORKER, {}), "otp_ip_limits", "203.0.113.8"), { count: 0 }));
  // Clearing the counter is how an attacker rotating numbers turns the OTP endpoint into an
  // SMS-cost amplifier, which is what this collection exists to prevent.
  await assertFails(updateDoc(doc(as(WORKER, {}), "otp_ip_limits", "203.0.113.7"), { count: 0 }));
});

test("the provider id index is not client-readable", async () => {
  await seed("sms_provider_index", "sms_provider_index", "msg_1", { messageId: "jobalert_1", indexedAt: Date.now() });
  await assertFails(getDoc(doc(as(WORKER, {}), "sms_provider_index", "msg_1")));
  await assertFails(setDoc(doc(as(WORKER, {}), "sms_provider_index", "msg_2"), { messageId: "x" }));
});

test("webhook event records are write-only to the server", async () => {
  // A client that could write here could suppress a genuine delivery receipt by pre-claiming its id.
  await assertFails(setDoc(doc(as(STRANGER, {}), "sms_webhook_events", "evt_1"), { status: "delivered" }));
  await seed("sms_webhook_events", "sms_webhook_events", "evt_1", { status: "delivered", receivedAt: Date.now() });
  await assertFails(getDoc(doc(as(STRANGER, {}), "sms_webhook_events", "evt_1")));
});

test("daily and monthly cost rows are not client-readable", async () => {
  // These hold the platform's entire spend. Reading them is an admin-callable operation only.
  await seed("sms_cost_daily", "sms_cost_daily", "2026-11-24", { messages: 10, costUgx: 250 });
  await seed("sms_cost_month", "sms_cost_month", "2026-11", { costUgx: 5_000 });
  await assertFails(getDoc(doc(as(WORKER, {}), "sms_cost_daily", "2026-11-24")));
  await assertFails(getDoc(doc(as(OWNER, {}), "sms_cost_month", "2026-11")));
  await assertFails(setDoc(doc(as(WORKER, {}), "sms_cost_month", "2026-11"), { costUgx: 0 }));
  // Reservation/rollup documents use the default-deny boundary: no mobile caller may forge a
  // release, reset a cap, inspect a recipient hash, or pre-claim an accounting posting.
  for (const collection of ["sms_spend_reservations", "sms_spend_windows", "sms_cost_postings", "sms_user_preferences", "sos_dispatch_claims", "sos_dispatch_jobs"]) {
    await seed(collection, collection, "test_1", { heldUgx: 25 });
    for (const caller of [as(WORKER, {}), as(OWNER, {}), as(STRANGER, {admin:true})]) {
      await assertFails(getDoc(doc(caller, collection, "test_1")));
      await assertFails(setDoc(doc(caller, collection, "test_1"), { heldUgx: 0 }));
      await assertFails(deleteDoc(doc(caller, collection, "test_1")));
    }
  }
});

test("wallet alerts are admin-callable only, not client-readable or forgeable", async () => {
  // MSG-012. Two distinct harms, both worth a test:
  //   - reading them exposes the provider balance and the platform's spend posture;
  //   - writing them lets a device fabricate a "recovered" alert that buries a real low-balance one,
  //     which is worse than exposing them, because it disables the monitor silently.
  await seed("sms_admin_alerts", "sms_admin_alerts", "2026-11-24_critical", {
    kind: "wallet_balance",
    severity: "critical",
    level: "critical",
    createdAt: 1_764_000_000_000,
    acknowledgedAt: null,
  });
  await assertFails(getDoc(doc(as(WORKER, {}), "sms_admin_alerts", "2026-11-24_critical")));
  await assertFails(getDoc(doc(as(OWNER, {}), "sms_admin_alerts", "2026-11-24_critical")));
  await assertFails(
    setDoc(doc(as(WORKER, {}), "sms_admin_alerts", "2026-11-24_ok"), {
      kind: "wallet_balance",
      severity: "warning",
      level: "ok",
    })
  );
  await assertFails(deleteDoc(doc(as(OWNER, {}), "sms_admin_alerts", "2026-11-24_critical")));
});

test("a client cannot opt a worker out, or opt one back in", async () => {
  // Both directions matter: silence is a denial of the platform's core service, and a forced
  // re-subscription overrides an explicit STOP.
  await assertFails(
    setDoc(doc(as(STRANGER, {}), "sms_suppressions", "256772123456"), { active: true, reason: "stop" })
  );
  await seed("sms_suppressions", "sms_suppressions", "256772123456", { active: true, reason: "stop" });
  await assertFails(getDoc(doc(as(STRANGER, {}), "sms_suppressions", "256772123456")));
  await assertFails(deleteDoc(doc(as(STRANGER, {}), "sms_suppressions", "256772123456")));
});

test("the pending-SMS queue is not client-readable or writable", async () => {
  // A client that could write here could schedule an SMS to any worker, or withdraw one it disliked.
  // The row deliberately carries a masked number, so even the server-side record is not a contact list.
  await seed("sms_pending", "sms_pending", "pending_jobalert_job_1_worker_uid_1", {
    messageId: "jobalert_job_1_worker_uid_1",
    notificationId: "jobalert_job_1_worker_uid_1",
    jobId: "job_1",
    workerUid: WORKER,
    attemptNumber: 1,
    recipientMasked: "+2567•••3456",
    body: "Skills Exchange: new Plumbing job near Kawempe.",
    dueAt: Date.now() + 90_000,
    createdAt: Date.now(),
    status: "pending",
  });
  await assertFails(getDoc(doc(as(WORKER, {}), "sms_pending", "pending_jobalert_job_1_worker_uid_1")));
  await assertFails(getDoc(doc(as(ADMIN, adminAuth()), "sms_pending", "pending_jobalert_job_1_worker_uid_1")));
  await assertFails(
    setDoc(doc(as(WORKER, {}), "sms_pending", "pending_forged"), { status: "pending", jobId: "job_1" })
  );
  await assertFails(deleteDoc(doc(as(WORKER, {}), "sms_pending", "pending_jobalert_job_1_worker_uid_1")));
});

test("issued deep-link references are closed to every client, including an admin", async () => {
  // The reference index is the map from an opaque link back to its job and worker. If a client could
  // read it, the opacity of the URL would be decorative: enumerate this collection and you have every
  // live link plus the posting it names. Admin included -- the admin view is a callable that projects
  // what it wants, so there is no legitimate read of the raw row from a device.
  await seed("opportunity_refs", "opportunity_refs", "Er5JcMinPDsR5lY2", {
    reference: "Er5JcMinPDsR5lY2",
    jobId: "job_1",
    uid: WORKER,
    day: "2026-11-24",
    createdAt: Date.now(),
  });
  await assertFails(getDoc(doc(as(WORKER, {}), "opportunity_refs", "Er5JcMinPDsR5lY2")));
  await assertFails(getDoc(doc(as(ADMIN, adminAuth()), "opportunity_refs", "Er5JcMinPDsR5lY2")));
  await assertFails(
    setDoc(doc(as(WORKER, {}), "opportunity_refs", "AAAAAAAAAAAAAAAA"), {
      jobId: "job_someone_else",
      uid: WORKER,
    })
  );
  await assertFails(deleteDoc(doc(as(WORKER, {}), "opportunity_refs", "Er5JcMinPDsR5lY2")));
});

test("a worker can read their own notification preferences", async () => {
  await seed(
    "users/" + WORKER + "/notification_prefs",
    "notification_prefs",
    "current",
    { jobAlerts: true, smsEnabled: true, pushEnabled: true, categories: [] }
  );
  await assertSucceeds(
    getDoc(doc(as(WORKER, {}), "users", WORKER, "notification_prefs", "current"))
  );
});

test("another worker cannot read someone else's preferences", async () => {
  await seed(
    "users/" + WORKER + "/notification_prefs",
    "notification_prefs",
    "current",
    { jobAlerts: true }
  );
  await assertFails(getDoc(doc(as(STRANGER, {}), "users", WORKER, "notification_prefs", "current")));
});

test("a worker cannot write their own preferences from the device", async () => {
  // Consent is recorded by the callable that also writes the audit trail. A device-side write would
  // leave no record of when or how a worker agreed to receive marketing or SMS.
  await assertFails(
    setDoc(doc(as(WORKER, {}), "users", WORKER, "notification_prefs", "current"), { jobAlerts: false })
  );
});

test("no client can mark themselves the dispatch winner", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "dispatch_attempts", "dispatch_job_completed_1"), attemptDoc());
  });
  await assertFails(
    updateDoc(doc(as(WORKER, {}), "dispatch_attempts", "dispatch_job_completed_1"), {
      winnerUid: WORKER,
      status: "FILLED",
    })
  );
});

// ---- job assignment: only the owner path, never a worker assigning themselves ---------------

test("a worker cannot assign themselves to a job they were dispatched for", async () => {
  // MATCH-008. Acceptance goes through the `acceptDispatch` transaction, which writes these fields
  // from the Admin SDK. Directly writing them would bypass the race check entirely, so the rules
  // must keep refusing it even though dispatch now exists.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "jobs", "job_dispatched"), {
      postedByUid: OWNER,
      status: "POSTED",
      escrowStatus: "QUOTE_PENDING",
      budget: 50000,
    });
  });
  await assertFails(
    updateDoc(doc(as(WORKER, {}), "jobs", "job_dispatched"), {
      assignedProviderUid: WORKER,
      assignedProviderId: WORKER,
      status: "ACCEPTED_FUNDED",
    })
  );
});

test("dispatch bookkeeping fields on a job are not client-writable either", async () => {
  // `dispatchOutcome` is what the customer's screen reads to explain "nobody was found". A client
  // that could set it could claim a dispatch result that never happened.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "jobs", "job_dispatched"), {
      postedByUid: OWNER,
      status: "POSTED",
      escrowStatus: "QUOTE_PENDING",
      budget: 50000,
    });
  });
  await assertFails(
    updateDoc(doc(as(OWNER, {}), "jobs", "job_dispatched"), {
      dispatchOutcome: "ASSIGNED",
      assignedProviderUid: WORKER,
    })
  );
});

// ---- MATCH-013: the location-bearing provider row and the dispatch records -------------------

test("a signed-in user cannot read another worker's live position", async () => {
  // MATCH-003 put a live GPS fix on this row. `allow read: if isAuthenticated()` therefore
  // published every on-duty worker's real-time position to every signed-in account -- a stalking
  // primitive and a contradiction of the location-minimisation rule. Rules cannot hide individual
  // fields, so the boundary is the document.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "providers", WORKER), {
      name: "Worker",
      isAvailable: true,
      latitude: 0.3476,
      longitude: 32.5825,
      geohash: "s8p1",
      lastLocationAt: Date.now(),
    });
  });
  await assertFails(getDoc(doc(as(OWNER, {}), "providers", WORKER)));
});

test("a worker can still read their own availability row", async () => {
  // The worker's own screen shows "you are available, last fix 20 s ago". Losing that would make
  // the toggle unexplainable.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "providers", WORKER), {
      name: "Worker",
      isAvailable: true,
      latitude: 0.3476,
      longitude: 32.5825,
    });
  });
  await assertSucceeds(getDoc(doc(as(WORKER, {}), "providers", WORKER)));
});

test("an admin can still read any provider row", async () => {
  // Support needs the position to answer "the worker says they were nearby".
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "providers", WORKER)));
});

test("a client cannot write a worker's availability even as the owner", async () => {
  // Criterion 3 says "availability is writable only by its owner", and this implementation is
  // STRICTER: it is writable by nobody on the client. A client write could set `lastLocationAt`
  // itself, which is the freshness check the whole dispatcher depends on.
  await assertFails(updateDoc(doc(as(WORKER, {}), "providers", WORKER), { isAvailable: true }));
  await assertFails(updateDoc(doc(as(WORKER, {}), "providers", WORKER), { lastLocationAt: Date.now() }));
});

test("a candidate can read the attempt that contacted them", async () => {
  // They need the deadline and the attempt number to render the opportunity and to accept it.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "dispatch_attempts", "dispatch_j1_1"), {
      jobId: "j1",
      attemptNumber: 1,
      radiusKm: 5,
      status: "ACTIVE",
      candidateUids: [WORKER, "other_worker"],
      contactedUids: [WORKER, "other_worker"],
      deadline: Date.now() + 25_000,
    });
  });
  await assertSucceeds(getDoc(doc(as(WORKER, {}), "dispatch_attempts", "dispatch_j1_1")));
});

test("a client cannot list the dispatch collection", async () => {
  // A listen would map the platform's whole dispatch activity: who is contacted, where, how often.
  // The rule grants reads of a document the caller is a candidate in; it grants no query.
  await assertFails(getDocs(collection(as(WORKER, {}), "dispatch_attempts")));
});

test("an admin may list dispatch attempts", async () => {
  // Support answers "why was nobody contacted for this job" by querying them.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "dispatch_attempts", "dispatch_j1_1"), {
      jobId: "j1",
      attemptNumber: 1,
      radiusKm: 5,
      status: "ACTIVE",
      candidateUids: [WORKER],
      contactedUids: [WORKER],
      deadline: Date.now() + 25_000,
    });
  });
  await assertSucceeds(getDocs(collection(as(ADMIN, adminAuth()), "dispatch_attempts")));
});

// --- SEC-008: ground-proof photographs -----------------------------------------------------------
//
// `EscrowAndProofSheet` shows "before" and "after" proof and the resident releases escrow against it.
// Two defects made that evidence fictional: the sheet answered "no photo yet" with a drawable bundled
// in the APK, and tapping the "after" card wrote the literal "img_after_repair" as though it were an
// uploaded URL. The fix files a real Storage object and mirrors its URL into the job document, which
// is the write these tests execute: without a branch for it, the mirror is denied while the worker's
// screen shows the picture, and local/server diverge exactly as they did for the SOS mirror.
//
// The positive assertions matter as much as the negative ones. A rule that denied everything would
// pass a deny-only test while making the feature impossible, which is the shape this suite exists to
// refuse.

test("a filed ground-proof photo is mirrored by the assigned provider, the owner, and nobody else", async () => {
  const proofUpdate = { beforePhotoUrl: "https://example.invalid/jobs/job_live/before_proof/a.jpg" };
  const afterUpdate = { afterPhotoUrl: "https://example.invalid/jobs/job_live/after_proof/b.jpg" };

  // The worker who did the job files the evidence.
  await assertSucceeds(updateDoc(doc(as(WORKER, freshAuth()), "jobs", JOB_LIVE), proofUpdate));
  await assertSucceeds(updateDoc(doc(as(WORKER, freshAuth()), "jobs", JOB_LIVE), afterUpdate));
  // The owner may attach what they captured while posting.
  await assertSucceeds(
    updateDoc(doc(as(OWNER, freshAuth()), "jobs", JOB_LIVE), {
      beforePhotoUrl: "https://example.invalid/jobs/job_live/before_proof/owner.jpg",
    })
  );
  // A stranger is not a participant.
  await assertFails(updateDoc(doc(as(STRANGER, freshAuth()), "jobs", JOB_LIVE), proofUpdate));
  // Anonymous callers cannot write proof at all.
  await assertFails(updateDoc(doc(anon(), "jobs", JOB_LIVE), proofUpdate));
});

test("filing proof cannot carry a status, money or assignment change alongside it", async () => {
  // The branch is intentionally narrow. If it let these through, "file a photo" would become a way to
  // move a job or a price -- the whole reason the update rule is a state machine.
  await assertFails(
    updateDoc(doc(as(WORKER, freshAuth()), "jobs", JOB_LIVE), {
      beforePhotoUrl: "https://example.invalid/x.jpg",
      status: "COMPLETED",
    })
  );
  await assertFails(
    updateDoc(doc(as(WORKER, freshAuth()), "jobs", JOB_LIVE), {
      beforePhotoUrl: "https://example.invalid/x.jpg",
      grandTotal: 1,
    })
  );
  await assertFails(
    updateDoc(doc(as(WORKER, freshAuth()), "jobs", JOB_LIVE), {
      afterPhotoUrl: "https://example.invalid/x.jpg",
      assignedProviderUid: STRANGER,
    })
  );
});

test("proof cannot be filed on a job that has not started", async () => {
  // JOB_REQUEST is REQUESTED with no provider. Ground proof describes work, so there is no state in
  // which it can be filed there -- and a provider who could would be marking work done on a job they
  // were never hired for.
  await assertFails(
    updateDoc(doc(as(OWNER, freshAuth()), "jobs", JOB_REQUEST), {
      afterPhotoUrl: "https://example.invalid/x.jpg",
    })
  );
  await assertFails(
    updateDoc(doc(as(WORKER, freshAuth()), "jobs", JOB_REQUEST), {
      afterPhotoUrl: "https://example.invalid/x.jpg",
    })
  );
});

test("quote authorization follows canonical KYC status and only falls back to legacy when absent", async () => {
  // The reviewer writes `status`; `kycStatus` exists only on legacy rows. A stale legacy approval
  // must not grant the quote rule after a canonical rejection, but status-less legacy rows remain
  // compatible until they receive a current decision.
  const openJob = "job_open_for_quotes";
  const approvable = "worker_kyc_approved_by_admin";
  const rejectedWithStaleApproval = "worker_kyc_rejected_with_stale_alias";
  const approvedWithStaleRejection = "worker_kyc_approved_with_stale_alias";
  const malformedCanonical = "worker_kyc_malformed_canonical";
  const paddedCanonical = "worker_kyc_padded_canonical";
  const legacyOnly = "worker_kyc_legacy_only";
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "jobs", openJob), baseJob({
      // `REQUESTED`, because that is what the app writes. The fixture used `QUOTE_PENDING`, which is an
      // ESCROW state and never a job status -- seeding it made a rule that could never pass in
      // production look like a working gate. A fixture must use a state a real writer produces.
      status: "REQUESTED",
      escrowStatus: "QUOTE_PENDING",
      postedByUid: OWNER,
      assignedProviderUid: null,
      assignedProviderId: null,
    }));
    // Exactly what `kyc_review` writes (index.ts, `{ status: newStatus, reviewedAt, reviewedBy }`).
    await setDoc(doc(db, "worker_kyc", approvable), {
      status: "APPROVED",
      reviewFeedback: "",
      reviewedAt: new Date(),
      reviewedBy: ADMIN,
    });
    await setDoc(doc(db, "worker_kyc", rejectedWithStaleApproval), {
      status: "REJECTED", kycStatus: "APPROVED",
    });
    await setDoc(doc(db, "worker_kyc", approvedWithStaleRejection), {
      status: "APPROVED", kycStatus: "REJECTED",
    });
    await setDoc(doc(db, "worker_kyc", malformedCanonical), {
      status: null, kycStatus: "APPROVED",
    });
    await setDoc(doc(db, "worker_kyc", paddedCanonical), {
      status: " APPROVED ", kycStatus: "APPROVED",
    });
    await setDoc(doc(db, "worker_kyc", legacyOnly), { kycStatus: "APPROVED" });
    for (const uid of [approvable, rejectedWithStaleApproval, approvedWithStaleRejection,
      malformedCanonical, paddedCanonical, legacyOnly]) {
      await setDoc(doc(db, "users", uid, "enforcement", "current"), enforcementState(uid));
    }
  });
  await seedActivatedProviders(approvable, rejectedWithStaleApproval, approvedWithStaleRejection,
    malformedCanonical, paddedCanonical, legacyOnly);

  const quote = {
    jobId: openJob,
    workerId: approvable,
    workerName: "Worker",
    proposedRate: 20000,
    proposedHours: 2,
    totalQuoteMinor: 40000,
    status: "PENDING",
  };
  await assertSucceeds(
    setDoc(doc(as(approvable, freshAuth()), "job_quotes", "quote_from_approved_worker"), quote)
  );
  await assertFails(setDoc(
    doc(as(rejectedWithStaleApproval, freshAuth()), "job_quotes", "quote_stale_alias_must_not_grant"),
    { ...quote, workerId: rejectedWithStaleApproval }
  ));
  await assertSucceeds(setDoc(
    doc(as(approvedWithStaleRejection, freshAuth()), "job_quotes", "quote_current_status_wins"),
    { ...quote, workerId: approvedWithStaleRejection }
  ));
  await assertFails(setDoc(
    doc(as(malformedCanonical, freshAuth()), "job_quotes", "quote_malformed_canonical_fails_closed"),
    { ...quote, workerId: malformedCanonical }
  ));
  await assertFails(setDoc(
    doc(as(paddedCanonical, freshAuth()), "job_quotes", "quote_padded_canonical_fails_closed"),
    { ...quote, workerId: paddedCanonical }
  ));
  await assertSucceeds(setDoc(
    doc(as(legacyOnly, freshAuth()), "job_quotes", "quote_legacy_only_fallback"),
    { ...quote, workerId: legacyOnly }
  ));

  // And the gate still does its job: a worker the admin has NOT approved cannot quote.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "worker_kyc", "worker_kyc_pending"), { status: "PENDING" });
    await setDoc(doc(db, "users", "worker_kyc_pending", "enforcement", "current"),
      enforcementState("worker_kyc_pending"));
  });
  await seedActivatedProviders("worker_kyc_pending");
  await assertFails(
    setDoc(doc(as("worker_kyc_pending", freshAuth()), "job_quotes", "quote_from_unapproved"), {
      ...quote,
      workerId: "worker_kyc_pending",
    })
  );
});

test("FULL-021: direct Firestore quote creates require current provider activation, not KYC alone", async () => {
  const inactive = "worker_quote_inactive_activation";
  const active = "worker_quote_active_activation";
  const missingProvider = "worker_quote_missing_provider";
  const malformedProvider = "worker_quote_malformed_provider";
  const legacyHoldCases = ["users", "providers"].flatMap((collectionName) =>
    ["suspended", "isSuspended", "isRestricted"].map((field) => ({
      collectionName,
      field,
      uid: `worker_quote_legacy_${collectionName}_${field}`,
    })));
  const workerIds = [inactive, active, missingProvider, malformedProvider,
    ...legacyHoldCases.map(({ uid }) => uid)];
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const uid of workerIds) {
      await setDoc(doc(db, "worker_kyc", uid), { status: "APPROVED" });
      await setDoc(doc(db, "users", uid), { fullName: "Worker" });
      await setDoc(doc(db, "users", uid, "enforcement", "current"), enforcementState(uid));
    }
    await setDoc(doc(db, "providers", inactive), { isActivated: false });
    await setDoc(doc(db, "providers", active), { isActivated: true });
    // Deliberately no providers/{uid} document for missingProvider.
    await setDoc(doc(db, "providers", malformedProvider), { isActivated: "true" });
    for (const { collectionName, field, uid } of legacyHoldCases) {
      await setDoc(doc(db, "providers", uid), { isActivated: true });
      await updateDoc(doc(db, collectionName, uid), { [field]: true });
    }
  });

  const quote = (workerId, id) => setDoc(doc(as(workerId, freshAuth()), "job_quotes", id), {
    jobId: JOB_REQUEST,
    workerId,
    workerName: "Worker",
    proposedRate: 20000,
    proposedHours: 2,
    totalQuoteMinor: 40000,
    status: "PENDING",
  });

  // Approved KYC and a clear enforcement aggregate do not grant direct Rules authority while the
  // provider is inactive/absent/malformed, or when a legacy server-owned hold remains on either row.
  await assertFails(quote(inactive, "quote_inactive_provider_refused"));
  await assertFails(quote(missingProvider, "quote_missing_provider_refused"));
  await assertFails(quote(malformedProvider, "quote_malformed_provider_refused"));
  for (const { collectionName, field, uid } of legacyHoldCases) {
    await assertFails(quote(uid, `quote_legacy_${collectionName}_${field}_refused`));
  }
  await assertSucceeds(quote(active, "quote_active_provider_control"));

  // A later server-side deactivation closes a fresh direct-create attempt; the earlier proposal is not
  // rewritten, and the Rules path does not cache its first eligibility decision.
  await env.withSecurityRulesDisabled(context => updateDoc(doc(context.firestore(), "providers", active), {
    isActivated: false,
  }));
  await assertFails(quote(active, "quote_after_provider_deactivation_refused"));
});

/**
 * GAP-009: a job the content moderator refused is not quotable.
 *
 * `onJobContentModeration` marks a refused job with `moderationStatus: 'REFUSED'` and
 * `isVisible: false`. It deliberately does NOT rewrite `status`, which stays 'REQUESTED' -- so the
 * quote rule's own `status in ['REQUESTED','QUOTED']` check was TRUE for exactly the postings the
 * platform had screened out as prohibited services. A worker could take a financial stake in a job
 * the platform had refused to carry, and the resident would be quoted for work nobody should do.
 *
 * These fixtures are written WITH RULES BYPASSED, because that is the only way to produce the state:
 * the marker is server-owned by design, and a client that could set it could also clear it.
 */
test("a refused job cannot be quoted on, and an ordinary job still can", async () => {
  const openJob = "job_open_for_quote_gap009";
  const refusedJob = "job_refused_gap009";
  const quoter = "worker_gap009";

  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "jobs", openJob), baseJob({
      status: "REQUESTED",
      escrowStatus: "QUOTE_PENDING",
      assignedProviderUid: null,
      assignedProviderId: null,
    }));
    await setDoc(doc(db, "jobs", refusedJob), baseJob({
      status: "REQUESTED",
      escrowStatus: "QUOTE_PENDING",
      assignedProviderUid: null,
      assignedProviderId: null,
      // Exactly what the trigger writes.
      moderationStatus: "REFUSED",
      moderationCategory: "WEAPONS",
      moderationMatchedTerm: "pistol",
      moderationReason: "This posting offers a prohibited service.",
      moderationDecidedBy: "policy",
      isVisible: false,
    }));
    await setDoc(doc(db, "worker_kyc", quoter), { status: "APPROVED" });
    await setDoc(doc(db, "users", quoter, "enforcement", "current"), enforcementState(quoter));
  });
  await seedActivatedProviders(quoter);

  const quote = (jobId) => ({
    jobId,
    workerId: quoter,
    workerName: "Worker",
    proposedRate: 20000,
    proposedHours: 2,
    totalQuoteMinor: 40000,
    status: "PENDING",
  });

  // CONTROL: the same request against an ordinary open job is accepted. Without this, a rule that
  // denied every quote would pass the assertion below and the test would prove nothing.
  await assertSucceeds(
    setDoc(doc(as(quoter, freshAuth()), "job_quotes", "quote_gap009_control"), quote(openJob))
  );

  // THE GAP: the refused job has status 'REQUESTED' too, so only the marker stops this.
  await assertFails(
    setDoc(doc(as(quoter, freshAuth()), "job_quotes", "quote_gap009_refused"), quote(refusedJob))
  );
});

test("a job hidden without the REFUSED marker is also not quotable", async () => {
  // Two independent fields, and the rule must read both: an operator can hide a posting for a reason
  // that is not content policy (a dispute, a duplicate), and `isVisible: false` alone must close the
  // quote path. Reading only `moderationStatus` would leave that job open to quotes.
  const hiddenJob = "job_hidden_gap009";
  const quoter = "worker_gap009b";
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "jobs", hiddenJob), baseJob({
      status: "REQUESTED",
      escrowStatus: "QUOTE_PENDING",
      assignedProviderUid: null,
      assignedProviderId: null,
      isVisible: false,
    }));
    await setDoc(doc(db, "worker_kyc", quoter), { status: "APPROVED" });
    await setDoc(doc(db, "users", quoter, "enforcement", "current"), enforcementState(quoter));
  });
  await seedActivatedProviders(quoter);
  await assertFails(
    setDoc(doc(as(quoter, freshAuth()), "job_quotes", "quote_gap009_hidden"), {
      jobId: hiddenJob,
      workerId: quoter,
      workerName: "Worker",
      proposedRate: 20000,
      proposedHours: 2,
      totalQuoteMinor: 40000,
      status: "PENDING",
    })
  );
});

/**
 * GAP-010: a regulated trade needs a licence before a worker may quote.
 *
 * The taxonomy has carried `qualExpected: "CERTIFICATE"` since SKILL-001 and NOTHING has ever read
 * it -- the field was a comment with a type. This is the gate that reads a licence instead.
 *
 * The licence document is keyed `<uid>_<trade>`, which is what lets a rule answer "does this worker
 * hold an APPROVED licence for THIS trade" in one get(): a rule cannot query by field.
 */
test("GAP-010: an unlicensed worker cannot quote for a regulated trade, and can for an unregulated one", async () => {
  const licensed = "worker_licensed_gap010";
  const unlicensed = "worker_unlicensed_gap010";
  const electricalJob = "job_electrical_gap010";
  const carpentryJob = "job_carpentry_gap010";

  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const openJob = (category) => baseJob({
      status: "REQUESTED",
      escrowStatus: "QUOTE_PENDING",
      assignedProviderUid: null,
      assignedProviderId: null,
      category,
    });
    await setDoc(doc(db, "jobs", electricalJob), openJob("Electrical"));
    await setDoc(doc(db, "jobs", carpentryJob), openJob("Carpentry"));
    await setDoc(doc(db, "worker_kyc", licensed), { status: "APPROVED" });
    await setDoc(doc(db, "worker_kyc", unlicensed), { status: "APPROVED" });
    await setDoc(doc(db, "users", licensed), { fullName: "Worker" });
    await setDoc(doc(db, "users", unlicensed), { fullName: "Worker" });
    await setDoc(doc(db, "users", licensed, "enforcement", "current"), enforcementState(licensed));
    await setDoc(doc(db, "users", unlicensed, "enforcement", "current"), enforcementState(unlicensed));
    await setDoc(doc(db, "providers", licensed), { isActivated: true });
    await setDoc(doc(db, "providers", unlicensed), { isActivated: true });
    // Only the licensed worker holds one, and only for Electrical.
    await setDoc(doc(db, "trade_licences", `${licensed}_Electrical`), {
      trade: "Electrical",
      reference: "ERA/2019/44821",
      status: "APPROVED",
      expiresAt: 0,
    });
  });

  const quote = (jobId, workerId) => ({
    jobId,
    workerId,
    workerName: "Worker",
    proposedRate: 20000,
    proposedHours: 2,
    totalQuoteMinor: 40000,
    status: "PENDING",
  });

  // CONTROL: the same worker, same shape of quote, on an UNREGULATED trade is accepted. Without this,
  // a rule that denied every quote would pass the assertions below.
  await assertSucceeds(
    setDoc(doc(as(unlicensed, freshAuth()), "job_quotes", "quote_gap010_carpentry"), quote(carpentryJob, unlicensed))
  );

  // THE GATE: no licence, regulated trade.
  await assertFails(
    setDoc(doc(as(unlicensed, freshAuth()), "job_quotes", "quote_gap010_unlicensed"), quote(electricalJob, unlicensed))
  );

  // ...and the licence the worker DOES hold opens exactly its own trade.
  await assertSucceeds(
    setDoc(doc(as(licensed, freshAuth()), "job_quotes", "quote_gap010_licensed"), quote(electricalJob, licensed))
  );
});

test("GAP-010: a licence for the wrong trade, an unapproved licence and an expired one are all refused", async () => {
  const plumber = "worker_plumber_gap010";
  const pending = "worker_pending_gap010";
  const expired = "worker_expired_gap010";
  const electricalJob = "job_electrical_gap010b";

  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "jobs", electricalJob), baseJob({
      status: "REQUESTED",
      escrowStatus: "QUOTE_PENDING",
      assignedProviderUid: null,
      assignedProviderId: null,
      category: "Electrical",
    }));
    for (const uid of [plumber, pending, expired]) {
      await setDoc(doc(db, "worker_kyc", uid), { status: "APPROVED" });
      await setDoc(doc(db, "users", uid), { fullName: "Worker" });
      await setDoc(doc(db, "users", uid, "enforcement", "current"), enforcementState(uid));
      await setDoc(doc(db, "providers", uid), { isActivated: true });
    }
    // A plumbing licence on an electrical job. A single "has a licence" boolean would let this through.
    await setDoc(doc(db, "trade_licences", `${plumber}_Plumbing`), {
      trade: "Plumbing", reference: "NWSC/1", status: "APPROVED", expiresAt: 0,
    });
    // An electrical licence nobody has approved yet.
    await setDoc(doc(db, "trade_licences", `${pending}_Electrical`), {
      trade: "Electrical", reference: "ERA/2", status: "PENDING", expiresAt: 0,
    });
    // APPROVED, but the date has passed. A reviewer wrote APPROVED and nothing sweeps it on expiry,
    // so this is a real state and trusting the status alone would honour a lapsed licence forever.
    await setDoc(doc(db, "trade_licences", `${expired}_Electrical`), {
      trade: "Electrical", reference: "ERA/3", status: "APPROVED", expiresAt: 1,
    });
  });

  const quote = (workerId) => ({
    jobId: electricalJob,
    workerId,
    workerName: "Worker",
    proposedRate: 20000,
    proposedHours: 2,
    totalQuoteMinor: 40000,
    status: "PENDING",
  });

  await assertFails(setDoc(doc(as(plumber, freshAuth()), "job_quotes", "q_gap010_wrong_trade"), quote(plumber)));
  await assertFails(setDoc(doc(as(pending, freshAuth()), "job_quotes", "q_gap010_pending"), quote(pending)));
  await assertFails(setDoc(doc(as(expired, freshAuth()), "job_quotes", "q_gap010_expired"), quote(expired)));
});

test("GAP-010: a licence record is readable by its owner and writable by nobody", async () => {
  const worker = "worker_own_licence_gap010";
  const other = "worker_other_licence_gap010";
  const licenceId = `${worker}_Electrical`;

  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "trade_licences", licenceId), {
      trade: "Electrical", reference: "ERA/9", status: "APPROVED", expiresAt: 0,
    });
  });

  // The worker can see their own decision.
  await assertSucceeds(getDoc(doc(as(worker, freshAuth()), "trade_licences", licenceId)));
  // Another worker cannot: a licence reference is an identifying number issued by an authority.
  await assertFails(getDoc(doc(as(other, freshAuth()), "trade_licences", licenceId)));
  await assertFails(getDoc(doc(anon(), "trade_licences", licenceId)));
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "trade_licences", licenceId)));

  // AND THE OWNER CANNOT APPROVE THEMSELVES. This is the assertion that makes the gate real: if a
  // worker could write this document they would write status APPROVED and quote anything.
  await assertFails(setDoc(doc(as(worker, freshAuth()), "trade_licences", licenceId), {
    trade: "Electrical", reference: "SELF/1", status: "APPROVED", expiresAt: 0,
  }));
  await assertFails(updateDoc(doc(as(worker, freshAuth()), "trade_licences", licenceId), { status: "APPROVED" }));
  // Nor may they fill in a trade they do not hold.
  await assertFails(setDoc(doc(as(worker, freshAuth()), "trade_licences", `${worker}_Plumbing`), {
    trade: "Plumbing", reference: "SELF/2", status: "APPROVED", expiresAt: 0,
  }));
});

test("KP2-001: scoped direct licence reads require verification.licence", async () => {
  const worker = "worker_trade_licence_role_matrix";
  const licenceId = `${worker}_Electrical`;
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "trade_licences", licenceId), {
      uid: worker, trade: "Electrical", reference: "SYNTHETIC-LICENCE-REF", status: "PENDING", expiresAt: 0,
    });
  });

  const licence = (uid, token) => getDoc(doc(as(uid, token), "trade_licences", licenceId));
  await assertSucceeds(licence("verification_reviewer", roleAuth("verification_officer")));
  await assertSucceeds(licence("break_glass_super_admin", roleAuth("super_admin")));

  for (const role of [
    "dispute_investigator",
    "payment_administrator",
    "safety_officer",
    "support_officer",
    "read_only_auditor",
    "operations_manager",
  ]) {
    await assertFails(licence(`unrelated_${role}`, roleAuth(role)));
  }
  await assertFails(licence("role_without_admin_claim", { adminRoles: ["verification_officer"] }));
  await assertFails(licence("malformed_roles", { admin: true, adminRoles: "verification_officer" }));

  // Compatibility remains exactly as SEC-010 documents until the separate admin migration is approved.
  await assertSucceeds(licence("legacy_admin", adminAuth()));
});

test("the owner attaches posting photos only while the job is open", async () => {
  const photos = ["https://example.invalid/jobs/job_request/initial_photos/a.jpg"];
  await assertSucceeds(updateDoc(doc(as(OWNER, freshAuth()), "jobs", JOB_REQUEST), { photos }));
  // Not by the assigned worker, and not by anyone else.
  await assertFails(updateDoc(doc(as(WORKER, freshAuth()), "jobs", JOB_REQUEST), { photos }));
  await assertFails(updateDoc(doc(as(STRANGER, freshAuth()), "jobs", JOB_REQUEST), { photos }));
  // Once the job is live the list is no longer the owner's to rewrite: the same branch is the one
  // that would let evidence already on a completed job be replaced.
  await assertFails(updateDoc(doc(as(OWNER, freshAuth()), "jobs", JOB), { photos }));
  // A status transition is allowed to CARRY the current attachment list -- the client mirrors the
  // whole job document on every write, so requiring the list to be absent would deny every hire. What
  // must not happen is the list changing as a side effect of moving the job, so the assertion is on
  // the transition itself: it succeeds, and both keys land.
  await assertSucceeds(
    updateDoc(doc(as(OWNER, freshAuth()), "jobs", JOB_REQUEST), {
      photos,
      status: "ACCEPTED_FUNDED",
    })
  );
  // The property that DOES hold: a participant cannot file ground proof and rewrite the posting
  // attachment list in the same write. Case 3b accepts proof fields only (see `firestore.rules`),
  // which is why `photos` is absent from its allowlist.
  await assertFails(
    updateDoc(doc(as(WORKER, freshAuth()), "jobs", JOB_LIVE), {
      beforePhotoUrl: "https://example.invalid/jobs/job_live/before_proof/sneaky.jpg",
      photos: ["https://example.invalid/jobs/job_live/initial_photos/x.jpg"],
    })
  );
});

/**
 * INCIDENT-01: a safety incident is not a document anyone can write, and not one the subject can read.
 *
 * `reports` already has a shipped pipeline (`fileReport`); an incident is a different record because
 * it carries a severity that freezes an account, so it lives in its own collection. The callable now writes it with the Admin SDK, which bypasses
 * these rules -- so what these tests hold is the boundary around that: a client still cannot forge a
 * report, and the person a report names cannot read it.
 *
 * The subject's exclusion is the point. A report may name someone who has not been told they are the
 * subject; letting them read it would turn a confidential safety channel into an accusation with no
 * investigation behind it. They learn only when an enforcement record exists for them, which is a
 * separate document with a separate rule.
 */
test("a client cannot forge a safety report, and its subject cannot read one", async () => {
  // Written the way the callable writes it, with rules disabled, so the tests below are about read
  // and write permission rather than about who could create the fixture.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "safety_incidents", "inc_1"), {
      reporterUid: OWNER,
      subjectUid: WORKER,
      type: "assault_or_threat",
      severity: "CRITICAL",
      narrative: "something happened that this test does not need to restate",
      status: "REPORTED",
      enforcementRef: "SAFETY-inc_1",
      createdAt: 1_700_000_000_000,
    });
  });

  // The reporter may read their own report back.
  await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), "safety_incidents", "inc_1")));
  // An admin may read it, because they have to investigate it.
  await assertSucceeds(getDoc(doc(as(ADMIN, { admin: true }), "safety_incidents", "inc_1")));

  // The SUBJECT may not: a report about somebody is not their document to read.
  await assertFails(getDoc(doc(as(WORKER, freshAuth()), "safety_incidents", "inc_1")));
  // Nor may an unrelated account.
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "safety_incidents", "inc_1")));
  // Nor an anonymous one.
  await assertFails(getDoc(doc(anon(), "safety_incidents", "inc_1")));

  // Nobody writes a report from a client, not even its own author: the callable is the only path,
  // because it is what runs the severity policy and creates the freeze.
  await assertFails(
    setDoc(doc(as(OWNER, freshAuth()), "safety_incidents", "inc_forged"), {
      reporterUid: OWNER,
      subjectUid: STRANGER,
      type: "fraud_or_scam",
      severity: "CRITICAL",
      narrative: "a forged report that would freeze an innocent account",
      status: "REPORTED",
    })
  );
  // And the author cannot edit their own report after filing -- a safety record must be immutable.
  await assertFails(
    updateDoc(doc(as(OWNER, freshAuth()), "safety_incidents", "inc_1"), { severity: "LOW" })
  );
});

test("an enforcement record is server-written and readable only by its target and admins", async () => {
  // This is what `enforcement.isRestrictedAt` reads to decide whether an account is frozen. A client
  // that could write here could lift its own suspension by deleting the record.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "enforcement_records", "SAFETY-inc_1"), {
      enforcementRef: "SAFETY-inc_1",
      targetUid: WORKER,
      action: "SUSPENSION",
      policyRef: "SAFETY_INCIDENT",
      actorUid: "system:safety-intake",
      issuedAt: 1_700_000_000_000,
      expiresAt: 1_700_259_200_000,
      appealable: true,
      revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
    });
    await setDoc(doc(ctx.firestore(), "enforcement_fences", WORKER), { revision: 1 });
  });

  // §18(2): the restricted account must be able to see what was restricted and appeal it.
  await assertSucceeds(getDoc(doc(as(WORKER, freshAuth()), "enforcement_records", "SAFETY-inc_1")));
  await assertSucceeds(getDoc(doc(as(ADMIN, { admin: true }), "enforcement_records", "SAFETY-inc_1")));

  // Everyone else is refused.
  await assertFails(getDoc(doc(as(OWNER, freshAuth()), "enforcement_records", "SAFETY-inc_1")));
  await assertFails(getDoc(doc(anon(), "enforcement_records", "SAFETY-inc_1")));

  // And the frozen account cannot lift its own suspension.
  await assertFails(
    deleteDoc(doc(as(WORKER, freshAuth()), "enforcement_records", "SAFETY-inc_1"))
  );
  await assertFails(
    updateDoc(doc(as(WORKER, freshAuth()), "enforcement_records", "SAFETY-inc_1"), {
      expiresAt: 1,
    })
  );

  // The fence is transaction coordination, not a user-facing safety record. Even the subject and an
  // administrator cannot inspect or alter the per-account revision marker from a client.
  await assertFails(getDoc(doc(as(WORKER, freshAuth()), "enforcement_fences", WORKER)));
  await assertFails(getDoc(doc(as(ADMIN, { admin: true }), "enforcement_fences", WORKER)));
  await assertFails(setDoc(doc(as(WORKER, freshAuth()), "enforcement_fences", WORKER), { revision: 0 }));
  await assertFails(deleteDoc(doc(as(ADMIN, { admin: true }), "enforcement_fences", WORKER)));
});

/**
 * REVIEW-MOD: a review report is filed by the callable and read by its author or an admin.
 *
 * Reviews are readable by both parties to the job and the aggregate is readable by everyone, so a
 * defamatory review is public the moment it is written. Before moderation was wired nothing could
 * report one and nothing could hide one, which made the review permanent.
 */
test("a review report cannot be forged, and only its reporter or an admin may read it", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "review_reports", "rr_1"), {
      reportId: "rr_1",
      reviewId: "rating_1",
      reportedBy: WORKER,
      reason: "UNFAIR_OR_UNTRUE",
      evidenceRef: "jobs/job_completed",
      createdAt: 1_700_000_000_000,
      status: "OPEN",
    });
  });

  await assertSucceeds(getDoc(doc(as(WORKER, freshAuth()), "review_reports", "rr_1")));
  await assertSucceeds(getDoc(doc(as(ADMIN, { admin: true }), "review_reports", "rr_1")));

  // The review's author is not the reporter and is not told about reports by reading them here.
  await assertFails(getDoc(doc(as(OWNER, freshAuth()), "review_reports", "rr_1")));
  await assertFails(getDoc(doc(anon(), "review_reports", "rr_1")));

  // A client cannot file one directly: the callable is what enforces the report window, the
  // conflict-of-interest rule and the evidence requirement.
  await assertFails(
    setDoc(doc(as(WORKER, freshAuth()), "review_reports", "rr_forged"), {
      reportId: "rr_forged",
      reviewId: "rating_1",
      reportedBy: WORKER,
      reason: "SPAM_OR_ADVERTISING",
      createdAt: 1,
      status: "OPEN",
    })
  );
  // Nor decide one: moderation is an admin action.
  await assertFails(
    updateDoc(doc(as(WORKER, freshAuth()), "review_reports", "rr_1"), { status: "UPHELD" })
  );
  await assertFails(
    updateDoc(doc(as(WORKER, freshAuth()), "ratings", "rating_assert"), { visibility: "HIDDEN" })
  );
});

// GAP-007: blocking. The rule is deliberately ASYMMETRIC, and the asymmetry is the security property.
test("blocked_users: you can read your own blocks, never someone else's, and never write one", async () => {
  const OWNER = "uid_owner";
  const OTHER = "uid_other";
  const TARGET = "uid_target";

  // The documents have to EXIST for a read rule to be exercised: a read of an absent document is
  // denied whatever the rule says, so an empty collection would make every assertion below pass for
  // the wrong reason. Seeded with rules bypassed, exactly as `blockUser` would write them.
  // Ids are opaque hashes in production (`blockIdFor`), and these fixtures use ids that are NOT
  // derived from the uids on purpose: the rule must read the stored `blockerUid` field, never parse the
  // id. A uid may itself contain an underscore, so `${blocker}_${blocked}` both collides and breaks
  // parsing -- an earlier version of this rule split the id on "_" and could not read a single block.
  const OWNER_BLOCK = "b7f1c0de9a2e4d6f8b3a5c7e9d1f2a4c";
  const OWNER_BLOCK_TARGET = "0a9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c";
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "blocked_users", OWNER_BLOCK), {
      blockerUid: OWNER, blockedUid: OTHER, reason: "harassment", createdAt: 1,
    });
    await setDoc(doc(db, "blocked_users", OWNER_BLOCK_TARGET), {
      blockerUid: OWNER, blockedUid: TARGET, reason: "safety", createdAt: 1,
    });
  });

  // Your own block list is readable -- the app needs it to hide blocked people.
  await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), "blocked_users", OWNER_BLOCK)));

  // Someone else's block list is not. Knowing who a third party has blocked is information about that
  // third party's safety decisions.
  await assertFails(getDoc(doc(as(OTHER, freshAuth()), "blocked_users", OWNER_BLOCK)));

  // The person who was BLOCKED cannot read the block that names them. This is the half that matters
  // most: "you have been blocked" is itself contact, and it tells someone who is being avoided which
  // relationship to route around next.
  await assertFails(getDoc(doc(as(OTHER, freshAuth()), "blocked_users", OWNER_BLOCK_TARGET)));
  // ... and a block naming them as the target, written by someone else, is invisible too.
  await assertFails(getDoc(doc(as(TARGET, freshAuth()), "blocked_users", OWNER_BLOCK_TARGET)));

  // Anonymous callers see nothing at all.
  await assertFails(getDoc(doc(anon(), "blocked_users", OWNER_BLOCK)));

  // A client cannot write its own block, even a well-formed one: dispatch reads this collection to
  // decide who NOT to contact, so a row written without `createBlock` would be a safety decision made
  // from unchecked input.
  await assertFails(
    setDoc(doc(as(OWNER, freshAuth()), "blocked_users", OWNER_BLOCK), {
      blockerUid: OWNER,
      blockedUid: OTHER,
      reason: "harassment",
      createdAt: 1,
    })
  );
  // Nor delete one, which is what unblocking is: `unblockUser` is the only path.
  await assertFails(deleteDoc(doc(as(OWNER, freshAuth()), "blocked_users", OWNER_BLOCK)));
});

// INT-012: the right to RECTIFICATION. A correction request is readable by the person it is about and by
// an admin, and writable by nobody: approving one is what rewrites a KYC legal name or a payout phone
// number, so a client-writable request collection would be a client-writable path into exactly the
// fields that were deliberately made un-self-serviceable.
test("data_correction_requests: readable by the subject and an admin, writable by no client", async () => {
  const SUBJECT = "uid_subject";
  const STRANGER = "uid_stranger";
  const REQ = "uid_subject__correct__phoneNumber";

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "data_correction_requests", REQ), {
      requestId: REQ,
      uid: SUBJECT,
      field: "phoneNumber",
      currentValue: "+256700000001",
      requestedValue: "+256700000002",
      explanation: "the number was ported",
      status: "OPEN",
      createdAt: 1,
      dueAt: 2,
    });
  });

  await assertSucceeds(getDoc(doc(as(SUBJECT, freshAuth()), "data_correction_requests", REQ)));
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "data_correction_requests", REQ)));
  // Your correction request is not another user's business.
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "data_correction_requests", REQ)));
  await assertFails(getDoc(doc(anon(), "data_correction_requests", REQ)));

  // Nor can the subject file or decide one from the client: `requestDataCorrection` reads the CURRENT
  // value from the profile, so a hand-written request would carry a value nobody verified.
  await assertFails(
    setDoc(doc(as(SUBJECT, freshAuth()), "data_correction_requests", "uid_subject__correct__fullName"), {
      requestId: "uid_subject__correct__fullName",
      uid: SUBJECT,
      field: "fullName",
      currentValue: "Whoever",
      requestedValue: "Someone Else",
      explanation: "forged",
      status: "OPEN",
      createdAt: 1,
      dueAt: 2,
    })
  );
  await assertFails(
    updateDoc(doc(as(ADMIN, adminAuth()), "data_correction_requests", REQ), { status: "APPROVED" })
  );
});

// REQUIREMENT 48: an appeal is readable by its author only, and writable by nobody.
//
// The appeal is the answer to a decision made against the reader. Reading it back is a right; changing it is
// not, because the deadline and the conflict-of-interest rule live in the callable.
test("enforcement_appeals: only the appellant reads it, and no client writes", async () => {
  const APPELLANT = "uid_appealing_worker";
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "enforcement_appeals", "APL-SAFETY-1"), {
      appealRef: "APL-SAFETY-1",
      enforcementRef: "SAFETY-1",
      submittedBy: APPELLANT,
      submittedAt: 1,
      deadline: 2,
    });
  });

  await assertSucceeds(getDoc(doc(as(APPELLANT, freshAuth()), "enforcement_appeals", "APL-SAFETY-1")));
  // The person the decision was AGAINST may not read somebody else's appeal, and neither may a stranger.
  await assertFails(getDoc(doc(as(WORKER, freshAuth()), "enforcement_appeals", "APL-SAFETY-1")));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "enforcement_appeals", "APL-SAFETY-1")));
  await assertFails(getDoc(doc(anon(), "enforcement_appeals", "APL-SAFETY-1")));
  // Nor may the appellant rewrite their own deadline or record an outcome.
  await assertFails(
    updateDoc(doc(as(APPELLANT, freshAuth()), "enforcement_appeals", "APL-SAFETY-1"), {
      outcome: "OVERTURNED",
    })
  );
});

// REQUIREMENT 42: the durable event queue is server-only.
//
// A client-readable queue leaks provider transaction references (the identifiers that reconcile money), and a
// client-writable one could forge a settled payment event or mark a real one DONE so it is never retried.
test("event_queue: no client can read or write it, not even an admin", async () => {
  const UID = "uid_queue_reader";
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "event_queue", "evt_deadbeef"), {
      eventId: "evt_deadbeef",
      source: "PAYMENT_WEBHOOK",
      status: "PENDING",
      attempts: 1,
      providerRef: "TXN-12345",
      nextAttemptAt: 1,
    });
  });

  await assertFails(getDoc(doc(as(UID, freshAuth()), "event_queue", "evt_deadbeef")));
  await assertFails(getDoc(doc(anon(), "event_queue", "evt_deadbeef")));
  // An operator does not read the raw queue from a client either -- the monitoring view is server-built.
  await assertFails(getDoc(doc(as(ADMIN, adminAuth()), "event_queue", "evt_deadbeef")));
  await assertFails(
    setDoc(doc(as(UID, freshAuth()), "event_queue", "evt_forged"), {
      eventId: "evt_forged",
      source: "PAYMENT_WEBHOOK",
      status: "DONE",
    })
  );
  // Marking a real event DONE from a client would silence the retry that is meant to recover it.
  await assertFails(
    updateDoc(doc(as(UID, freshAuth()), "event_queue", "evt_deadbeef"), { status: "DONE" })
  );
});

// REQUIREMENT 38: referral codes, attributions and the code lookup table.
//
// The lookup table is the sharp one: every code maps to a uid, so a client-readable index would be an
// enumeration oracle for the entire platform. And a client-writable attribution would let anyone award
// themselves a referral -- which is the fraud the module exists to prevent, so the write rule IS the
// control.
test("referral collections: server-only, and a client cannot award itself a referral", async () => {
  const OWNER = "uid_ref_owner";
  const STRANGER = "uid_ref_stranger";

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "referral_codes", OWNER), {
      uid: OWNER,
      code: "ABCDEFG",
      salt: 0,
    });
    await setDoc(doc(context.firestore(), "referral_code_index", "ABCDEFG"), { uid: OWNER });
    await setDoc(doc(context.firestore(), "referral_attributions", "uid_invitee"), {
      referrerUid: OWNER,
      inviteeUid: "uid_invitee",
      qualifying: false,
    });
  });

  // You may see your own code.
  await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), "referral_codes", OWNER)));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "referral_codes", OWNER)));
  // The index is not readable at all: reading it would enumerate accounts.
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "referral_code_index", "ABCDEFG")));
  await assertFails(getDoc(doc(as(OWNER, freshAuth()), "referral_code_index", "ABCDEFG")));

  // The invitee may see their attribution; the referrer may not.
  await assertSucceeds(getDoc(doc(as("uid_invitee", freshAuth()), "referral_attributions", "uid_invitee")));
  await assertFails(getDoc(doc(as(OWNER, freshAuth()), "referral_attributions", "uid_invitee")));

  // And nobody can award themselves a referral, or edit one to qualifying.
  await assertFails(
    setDoc(doc(as(STRANGER, freshAuth()), "referral_attributions", "uid_ref_stranger"), {
      referrerUid: OWNER,
      inviteeUid: "uid_ref_stranger",
      qualifying: true,
    })
  );
  await assertFails(
    updateDoc(doc(as("uid_invitee", freshAuth()), "referral_attributions", "uid_invitee"), {
      qualifying: true,
    })
  );
});

// REQUIREMENT 37: a resident's saved workers are private to them.
//
// The privacy property is the whole feature. A saved worker is a relationship the resident chose and the
// worker did not, so if the worker could read it, saving would become a signal that changes how they
// respond -- and an unwanted save would be a way to monitor someone's availability. The test below proves
// BOTH halves: the owner can read their own list, and nobody else can, including the worker who was saved.
// Requirement 49: announcements are addressed to the market, so the CONTENT is readable by any signed-in
// account -- but only the server may write one. A client that could write here could speak in the
// platform's voice to everybody, which is the misuse the whole capability exists to prevent.
test("announcements: any signed-in account may read, no client may write", async () => {
  const ANYONE = "uid_any_customer";
  const IMPERSONATOR = "uid_impersonator";
  const ANNOUNCEMENT = "ann_water_points";

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "announcements", ANNOUNCEMENT), {
      title: "Water points closed tomorrow",
      body: "The district water points are closed for repair tomorrow from 8am until 6pm.",
      priority: "IMPORTANT",
      audience: "EVERYONE",
      district: "",
      startsAt: 1,
      endsAt: 2,
      publishedBy: "admin_1",
      publishedAt: 1,
      withdrawnAt: 0,
    });
  });

  await assertSucceeds(getDoc(doc(as(ANYONE, freshAuth()), "announcements", ANNOUNCEMENT)));
  // Signed out: not addressed to them, and the list is not public web content.
  await assertFails(getDoc(doc(anon(), "announcements", ANNOUNCEMENT)));

  // Nobody may publish by writing the collection directly.
  await assertFails(
    setDoc(doc(as(IMPERSONATOR, freshAuth()), "announcements", "ann_forged"), {
      title: "Platform is closing",
      body: "This message was not written by the platform but would look like it was.",
      priority: "CRITICAL",
      audience: "EVERYONE",
      district: "",
      startsAt: 1,
      endsAt: 2,
      publishedBy: IMPERSONATOR,
      publishedAt: 1,
      withdrawnAt: 0,
    })
  );
  // Nor may anyone edit or withdraw one from a device.
  await assertFails(
    updateDoc(doc(as(IMPERSONATOR, freshAuth()), "announcements", ANNOUNCEMENT), { title: "edited" })
  );
  await assertFails(deleteDoc(doc(as(IMPERSONATOR, freshAuth()), "announcements", ANNOUNCEMENT)));
});

// Requirement 49: a read receipt is private to the person it is about. If another account could read it,
// read state would become a way to watch who is paying attention to safety notices; if anyone could write
// it, an account could claim to have read a notice it never saw.
test("announcement_reads: private to the reader, and no client may write a receipt", async () => {
  const READER = "uid_reader";
  const NOSY = "uid_nosy";
  const ANNOUNCEMENT = "ann_water_points";

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), `users/${READER}/announcement_reads`, ANNOUNCEMENT), {
      acknowledgedAt: 1,
    });
  });

  const path = `users/${READER}/announcement_reads`;
  await assertSucceeds(getDoc(doc(as(READER, freshAuth()), path, ANNOUNCEMENT)));
  await assertFails(getDoc(doc(as(NOSY, freshAuth()), path, ANNOUNCEMENT)));
  await assertFails(getDoc(doc(anon(), path, ANNOUNCEMENT)));

  // A forged receipt -- including one the reader writes for themselves -- is refused. The server records
  // these only after re-reading the announcement and confirming it was addressed to the caller.
  await assertFails(
    setDoc(doc(as(READER, freshAuth()), path, "ann_never_seen"), { acknowledgedAt: 1 })
  );
  await assertFails(
    setDoc(doc(as(NOSY, freshAuth()), path, ANNOUNCEMENT), { acknowledgedAt: 1 })
  );
});

test("saved_workers: only the resident who saved can read it, and no client can write it", async () => {
  const OWNER = "uid_saver";
  const OTHER_RESIDENT = "uid_other_resident";
  const SAVED_WORKER = "uid_saved_worker";
  const SAVE = `${OWNER}__prov_plumber`;

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "saved_workers", SAVE), {
      ownerUid: OWNER,
      providerId: "prov_plumber",
      providerUid: SAVED_WORKER,
      savedAt: 1,
      hireCount: 2,
    });
  });

  await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), "saved_workers", SAVE)));
  // The worker who was saved must NOT be able to see that they were saved.
  await assertFails(getDoc(doc(as(SAVED_WORKER, freshAuth()), "saved_workers", SAVE)));
  // Nor another resident.
  await assertFails(getDoc(doc(as(OTHER_RESIDENT, freshAuth()), "saved_workers", SAVE)));
  await assertFails(getDoc(doc(anon(), "saved_workers", SAVE)));

  // No client may write a save -- including planting one in somebody else's list.
  await assertFails(
    setDoc(doc(as(OWNER, freshAuth()), "saved_workers", `${OWNER}__prov_other`), {
      ownerUid: OWNER,
      providerId: "prov_other",
      savedAt: 1,
      hireCount: 99,
    })
  );
  await assertFails(
    setDoc(doc(as(OTHER_RESIDENT, freshAuth()), "saved_workers", `${OWNER}__prov_planted`), {
      ownerUid: OWNER,
      providerId: "prov_planted",
      savedAt: 1,
    })
  );
  // And the derived hire count cannot be edited, because it is what labels a "repeat hire".
  await assertFails(
    updateDoc(doc(as(OWNER, freshAuth()), "saved_workers", SAVE), { hireCount: 99 })
  );
});

// REQUIRMENT 50: a personal-data access request replaced the one-button export.
//
// This is the collection that controls whether a copy of EVERYTHING held about a person may leave the
// building, so the rule is the same shape as the correction collection beside it and for a sharper
// reason: if a client could write `status`, it could set its own request to VERIFIED and then call the
// export itself. The server-only write rule is what makes the officer's verification the only path.
test("data_access_requests: readable by the subject and an admin, writable by no client", async () => {
  const SUBJECT = "uid_requester";
  const STRANGER = "uid_stranger";
  const REQ = "acc_20261124_abc123";

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "data_access_requests", REQ), {
      requestId: REQ,
      uid: SUBJECT,
      reason: "COPY_OF_MY_DATA",
      status: "RECEIVED",
      requestedAt: 1,
      dueAt: 2,
    });
  });

  await assertSucceeds(getDoc(doc(as(SUBJECT, freshAuth()), "data_access_requests", REQ)));
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "data_access_requests", REQ)));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "data_access_requests", REQ)));
  await assertFails(getDoc(doc(anon(), "data_access_requests", REQ)));

  // The requester cannot grant themselves a copy by writing VERIFIED, which is the whole point.
  await assertFails(
    updateDoc(doc(as(SUBJECT, freshAuth()), "data_access_requests", REQ), { status: "VERIFIED" })
  );
  // Nor can an admin bypass the callable from a client: the status moves through the audited path only.
  await assertFails(
    updateDoc(doc(as(ADMIN, adminAuth()), "data_access_requests", REQ), { status: "VERIFIED" })
  );
  // And no client can open a request against somebody else's account.
  await assertFails(
    setDoc(doc(as(STRANGER, freshAuth()), "data_access_requests", "acc_forged"), {
      requestId: "acc_forged",
      uid: SUBJECT,
      reason: "COPY_OF_MY_DATA",
      status: "VERIFIED",
      requestedAt: 1,
      dueAt: 2,
    })
  );
});

// TASK-19 / INT-012: verified identity must not be freely editable after verification.
test("a verified worker cannot rewrite the name their KYC was approved against", async () => {
  // `fullName` is the ONLY place an approved legal name is stored -- `worker_kyc` carries photographs and
  // no name -- so while it was owner-writable a verified worker could change the identity they were
  // verified under, from the client SDK, with no request and no audit record. It is what a dispute, a
  // payout and a police enquiry are resolved against.
  const WORKER_UID = "uid_identity";
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", WORKER_UID), {
      fullName: "Jhon Ssemakula", // the name on the approved KYC
      phoneNumber: "+256700000001",
      district: "Kawempe",
      workerKycStatus: "APPROVED",
    });
  });

  await assertFails(
    updateDoc(doc(as(WORKER_UID, freshAuth()), "users", WORKER_UID), { fullName: "Someone Else Entirely" })
  );
  // The other half of the same rule, and the one that actually matters: a verified account cannot SHED
  // the profile and write a fresh one, which is the delete-and-recreate route around the update rule.
  // Both halves are refused, so the name the KYC was approved against cannot be replaced by any client
  // sequence -- only by `requestDataCorrection`, which goes through the Admin SDK with a record.
  await assertFails(deleteDoc(doc(as(WORKER_UID, freshAuth()), "users", WORKER_UID)));

  // NOT asserted here: that a brand-new account cannot create a profile carrying a name. It must be able
  // to -- that is sign-up, and the person supplies their own name on the very first write. `beforeEach`
  // comments and `saveUserIdentity` both rely on it. An earlier draft of this test asserted the opposite
  // and was simply wrong; it passed review because a test that fails closed looks like a passing test
  // until something exercises the allowed path.
  await assertSucceeds(
    setDoc(doc(as("uid_new_identity", freshAuth()), "users", "uid_new_identity"), {
      fullName: "A Brand New Person",
      phoneNumber: "+256700000011",
    })
  );

  // The ORDINARY profile fields stay editable: the person is the authority on where they live, and a
  // wrong district is a clerical error, not a claim about who they are.
  await assertSucceeds(
    updateDoc(doc(as(WORKER_UID, freshAuth()), "users", WORKER_UID), { district: "Nakawa" })
  );
  await assertSucceeds(
    updateDoc(doc(as(WORKER_UID, freshAuth()), "users", WORKER_UID), { neighborhood: "Kigoowa" })
  );

  // And the server-side correction path is unaffected: it writes through the Admin SDK, which these
  // rules do not govern, so an APPROVED `requestDataCorrection` can still apply a name change with an
  // audit record behind it. Asserted here as a positive control so the rule is not read as "a name can
  // never be corrected".
  await env.withSecurityRulesDisabled(async (context) => {
    await updateDoc(doc(context.firestore(), "users", WORKER_UID), { fullName: "John Ssemakula" });
  });
  await assertSucceeds(getDoc(doc(as(WORKER_UID, freshAuth()), "users", WORKER_UID)));
});

test("identity verification uses canonical KYC status ahead of stale aliases", async () => {
  const rejected = "uid_identity_rejected";
  const approved = "uid_identity_approved";
  const legacy = "uid_identity_legacy";
  const profileOnly = "uid_profile_only_verified";
  const malformedCanonical = "uid_identity_padded_canonical";
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "users", rejected), {
      fullName: "Rejected Applicant", workerKycStatus: "APPROVED",
    });
    await setDoc(doc(db, "worker_kyc", rejected), {
      status: "REJECTED", kycStatus: "APPROVED",
    });
    await setDoc(doc(db, "users", approved), {
      fullName: "Approved Applicant", workerKycStatus: "REJECTED",
    });
    await setDoc(doc(db, "worker_kyc", approved), {
      status: "APPROVED", kycStatus: "REJECTED",
    });
    await setDoc(doc(db, "users", legacy), { fullName: "Legacy Applicant" });
    await setDoc(doc(db, "worker_kyc", legacy), { kycStatus: "APPROVED" });
    await setDoc(doc(db, "users", profileOnly), {
      fullName: "Profile-only Applicant", workerKycStatus: "APPROVED",
    });
    await setDoc(doc(db, "users", malformedCanonical), {
      fullName: "Malformed Canonical Applicant", workerKycStatus: "APPROVED",
    });
    await setDoc(doc(db, "worker_kyc", malformedCanonical), {
      status: " APPROVED ", kycStatus: "APPROVED",
    });
  });

  // A canonical rejection wins over both the stale KYC alias and stale user-profile mirror.
  await assertSucceeds(
    updateDoc(doc(as(rejected, freshAuth()), "users", rejected), { fullName: "Corrected Name" })
  );
  // Conversely, the canonical approval remains authoritative over stale rejected mirrors.
  await assertFails(
    updateDoc(doc(as(approved, freshAuth()), "users", approved), { fullName: "Forged Name" })
  );
  // A whitespace-padded canonical value is malformed, not approval; its stale alias and profile mirror
  // cannot be consulted once the canonical field exists.
  await assertSucceeds(
    updateDoc(doc(as(malformedCanonical, freshAuth()), "users", malformedCanonical), { fullName: "Corrected Name" })
  );
  // Legacy-only records and profile-only verified accounts remain frozen for compatibility.
  await assertFails(
    updateDoc(doc(as(legacy, freshAuth()), "users", legacy), { fullName: "Forged Legacy Name" })
  );
  await assertFails(
    updateDoc(doc(as(profileOnly, freshAuth()), "users", profileOnly), {
      fullName: "Forged Profile Name",
    })
  );
});

// T46/T47: operational configuration is the input to every gate, so it is the least writable document.
test("a client cannot write the feature flags or end a maintenance window", async () => {
  // This collection did not exist and the flags were about to read it. Without a rule the default is
  // deny, which is the right default -- but `isAdmin()` had to be written deliberately, because the next
  // step was an admin console and an "allow write: if isAuthenticated()" would have been the easy
  // mistake. Any signed-in user writing this could switch off fraud scoring.
  const ADMIN_UID = "uid_platform_admin";
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "platform_config", "features"), {
      maintenance: { enabled: true, message: "Back at 14:00" },
      flags: { "fraud.scoring": { disabled: true } },
    });
  });

  const configPath = ["platform_config", "features"];

  // An ordinary signed-in user cannot read it (it names who is allowlisted) and cannot write it.
  await assertFails(getDoc(doc(as("uid_plain_user", freshAuth()), ...configPath)));
  await assertFails(
    setDoc(doc(as("uid_plain_user", freshAuth()), ...configPath), {
      maintenance: { enabled: false },
      flags: { "fraud.scoring": { disabled: false } },
    })
  );
  // Nor by creating a NEW config document, which is how a client would try to bypass an update rule.
  await assertFails(
    setDoc(doc(as("uid_plain_user", freshAuth()), "platform_config", "features_shadow"), {
      flags: {},
    })
  );
  // Nor by deleting, which would make the config unreadable and every gate fail closed -- a denial of
  // service dressed as a cleanup.
  await assertFails(deleteDoc(doc(as("uid_plain_user", freshAuth()), ...configPath)));

  // The admin console works.
  await assertSucceeds(getDoc(doc(as(ADMIN_UID, adminAuth()), ...configPath)));

  // The change HISTORY is append-only: "who switched off payments at 02:00" is a question someone will
  // ask, and a change log that can be edited is not a log. An admin may append and read; nobody may
  // rewrite or remove an entry.
  const historyPath = ["platform_config", "features", "history", "entry_1"];
  await assertSucceeds(
    setDoc(doc(as(ADMIN_UID, adminAuth()), ...historyPath), {
      changedBy: ADMIN_UID,
      changedAt: 1_700_000_000_000,
      change: "maintenance.enabled true",
    })
  );
  await assertSucceeds(getDoc(doc(as(ADMIN_UID, adminAuth()), ...historyPath)));
  await assertFails(
    updateDoc(doc(as(ADMIN_UID, adminAuth()), ...historyPath), { change: "a different story" })
  );
  await assertFails(deleteDoc(doc(as(ADMIN_UID, adminAuth()), ...historyPath)));
  // And a plain user cannot even read it.
  await assertFails(getDoc(doc(as("uid_plain_user", freshAuth()), ...historyPath)));
  await assertSucceeds(
    setDoc(doc(as(ADMIN_UID, adminAuth()), "platform_config", "features_second"), { flags: {} })
  );
});

// T9: job history is evidence. If a client can edit it, a dispute is decided on whatever was last written.
test("job history is append-only by the server and readable only by the job's participants", async () => {
  const OWNER = "uid_hist_owner";
  const WORKER = "uid_hist_worker";
  const STRANGER = "uid_hist_stranger";
  const JOB = "job_history_1";

  await env.withSecurityRulesDisabled(async (context) => {
    const store = context.firestore();
    await setDoc(doc(store, "jobs", JOB), {
      postedByUid: OWNER,
      assignedProviderUid: WORKER,
      status: "IN_PROGRESS",
    });
    // The trigger writes through the Admin SDK, so this is what a real entry looks like.
    await setDoc(doc(store, "jobs", JOB, "history", "0001"), {
      seq: 1,
      fromStatus: "ACCEPTED_FUNDED",
      toStatus: "IN_PROGRESS",
      changedFields: [],
      at: 1_700_000_000_000,
      actorUid: "",
      idempotencyKey: "ACCEPTED_FUNDED>IN_PROGRESS:1",
      kind: "STATUS_CHANGE",
    });
  });

  const entry = ["jobs", JOB, "history", "0001"];

  // Both participants can read the timeline; a stranger cannot. A job's history is a record of two
  // people's conduct, not public data.
  await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), ...entry)));
  await assertSucceeds(getDoc(doc(as(WORKER, freshAuth()), ...entry)));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), ...entry)));

  // Nobody may write or delete an entry from a client -- not even the owner. A log a client can edit is
  // not a log, and this one is the evidence a dispute is decided on.
  await assertFails(
    setDoc(doc(as(OWNER, freshAuth()), "jobs", JOB, "history", "0002"), {
      seq: 2,
      fromStatus: "IN_PROGRESS",
      toStatus: "COMPLETED",
    })
  );
  await assertFails(
    updateDoc(doc(as(OWNER, freshAuth()), ...entry), { toStatus: "CANCELLED" })
  );
  await assertFails(deleteDoc(doc(as(OWNER, freshAuth()), ...entry)));
  await assertFails(deleteDoc(doc(as(WORKER, freshAuth()), ...entry)));
});

// T7: recovery is the one place an account can change hands, so the applicant may only file it.
test("an applicant can file a recovery request but cannot grant it or attach their own evidence", async () => {
  const APPLICANT = "uid_recovery_applicant";
  const STRANGER = "uid_recovery_stranger";
  const ADMIN = "uid_recovery_admin";

  // Filing is legitimate: the person is locked out and this is their only route in.
  await assertSucceeds(
    setDoc(doc(as(APPLICANT, freshAuth()), "account_recovery_requests", "req_1"), {
      applicantUid: APPLICANT,
      kind: "SIM_LOST",
      status: "SUBMITTED",
      submittedAt: 1_700_000_000_000,
      claimedNumber: "+256700000001",
      note: "My phone was stolen on the taxi to Kira.",
      evidence: [],
    })
  );

  // Filing ON BEHALF of someone else -- the opening move of a takeover.
  await assertFails(
    setDoc(doc(as(STRANGER, freshAuth()), "account_recovery_requests", "req_2"), {
      applicantUid: APPLICANT,
      kind: "SIM_LOST",
      status: "SUBMITTED",
      submittedAt: 1,
      evidence: [],
    })
  );

  // Born already granted.
  await assertFails(
    setDoc(doc(as(STRANGER, freshAuth()), "account_recovery_requests", "req_3"), {
      applicantUid: STRANGER,
      kind: "DEVICE_CHANGE",
      status: "GRANTED",
      submittedAt: 1,
      evidence: [],
    })
  );

  // Born carrying the evidence that decides it -- the applicant marking their own exam.
  await assertFails(
    setDoc(doc(as(STRANGER, freshAuth()), "account_recovery_requests", "req_4"), {
      applicantUid: STRANGER,
      kind: "SIM_LOST",
      status: "SUBMITTED",
      submittedAt: 1,
      evidence: [{ kind: "OTP_AT_KNOWN_NUMBER", collectedBy: "support", collectedAt: 1, reference: "x" }],
    })
  );

  // Granting own recovery.
  await assertFails(
    updateDoc(doc(as(APPLICANT, freshAuth()), "account_recovery_requests", "req_1"), { status: "GRANTED" })
  );

  // A stranger cannot read it at all -- it names the applicant's claimed number.
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), "account_recovery_requests", "req_1")));
  await assertSucceeds(getDoc(doc(as(APPLICANT, freshAuth()), "account_recovery_requests", "req_1")));

  // The operator moves it, through the Admin SDK.
  await assertSucceeds(
    updateDoc(doc(as(ADMIN, adminAuth()), "account_recovery_requests", "req_1"), { status: "UNDER_REVIEW" })
  );
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "account_recovery_requests", "req_1")));
});

// T43: a bug report is a person's account of what they were doing when something broke.
test("a bug report is written only by the server, and read only by its reporter or an admin", async () => {
  const REPORTER = "uid_bug_reporter";
  const OTHER = "uid_bug_other";
  const ADMIN = "uid_bug_admin";

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "bug_reports", "PAY-261124-2"), {
      reporterUid: REPORTER,
      category: "PAYMENT",
      title: "Payment screen spins",
      description: "Spinner never stops after tapping Pay.",
      status: "SUBMITTED",
      reference: "PAY-261124-2",
      createdAt: 1_700_000_000_000,
      diagnostics: { accepted: { appVersion: "1.2.3" }, dropped: [] },
    });
  });

  await assertSucceeds(getDoc(doc(as(REPORTER, freshAuth()), "bug_reports", "PAY-261124-2")));
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "bug_reports", "PAY-261124-2")));
  // Another user must not read it: the description routinely names a screen, a job and what the person
  // was doing at the time.
  await assertFails(getDoc(doc(as(OTHER, freshAuth()), "bug_reports", "PAY-261124-2")));

  // A client write would put the RAW description in the document before any server code saw it, bypassing
  // the redaction that is the entire point of routing this through a callable.
  await assertFails(
    setDoc(doc(as(REPORTER, freshAuth()), "bug_reports", "LOG-261124-9"), {
      reporterUid: REPORTER,
      category: "LOGIN",
      title: "Cannot sign in",
      description: "My OTP is 483920 and my password is hunter2",
      status: "SUBMITTED",
      reference: "LOG-261124-9",
      createdAt: 1,
    })
  );
  // Nor can a reporter move their own report to FIXED.
  await assertFails(
    updateDoc(doc(as(REPORTER, freshAuth()), "bug_reports", "PAY-261124-2"), { status: "FIXED" })
  );
  await assertFails(deleteDoc(doc(as(ADMIN, adminAuth()), "bug_reports", "PAY-261124-2")));
});

// REM-132: the ticket body is read only through callables so operator reads can be purpose-audited.
test("support tickets, replies, action rows and idempotency records are callable-only", async () => {
  const owner = "uid_support_owner";
  const reference = "SUP-261124-222";
  await env.withSecurityRulesDisabled(async (context) => {
    const store = context.firestore();
    await setDoc(doc(store, "support_tickets", reference), {
      reference,
      ownerUid: owner,
      subject: "Please correct my account name",
      status: "OPEN",
      messageCount: 1,
      createdAt: 1,
      updatedAt: 1,
    });
    await setDoc(doc(store, "support_tickets", reference, "messages", "initial"), {
      authorUid: owner,
      authorKind: "CUSTOMER",
      message: "My profile shows the wrong spelling and I need help correcting it.",
      createdAt: 1,
    });
  });

  const customer = as(owner, freshAuth());
  const supportOfficer = as("uid_support_operator", roleAuth("support_officer"));
  const admin = as(ADMIN, adminAuth());
  for (const actor of [customer, supportOfficer, admin]) {
    await assertFails(getDoc(doc(actor, "support_tickets", reference)));
    await assertFails(getDoc(doc(actor, "support_tickets", reference, "messages", "initial")));
    await assertFails(setDoc(doc(actor, "support_tickets", "forged"), { ownerUid: owner, status: "OPEN" }));
    await assertFails(updateDoc(doc(actor, "support_tickets", reference), { status: "CLOSED" }));
    await assertFails(deleteDoc(doc(actor, "support_tickets", reference)));
    await assertFails(setDoc(doc(actor, "support_tickets", reference, "operator_actions", "forged"), { action: "CLOSE" }));
    await assertFails(setDoc(doc(actor, "support_ticket_requests", "forged"), { reference }));
    await assertFails(setDoc(doc(actor, "support_ticket_sequences", "261124"), { nextSequence: 99 }));
  }
});

// T49: whoever can write the approval field controls the price.
test("a price revision can be read by the job's parties but written by nobody from a client", async () => {
  const OWNER = "uid_rev_owner";
  const WORKER = "uid_rev_worker";
  const STRANGER = "uid_rev_stranger";
  const JOB = "job_rev_1";

  await env.withSecurityRulesDisabled(async (context) => {
    const store = context.firestore();
    await setDoc(doc(store, "jobs", JOB), { postedByUid: OWNER, assignedProviderUid: WORKER, status: "IN_PROGRESS" });
    await setDoc(doc(store, "jobs", JOB, "revisions", "rev_1"), {
      id: "rev_1",
      reason: "The pump was seized and needed replacing",
      amountDelta: 40_000,
      status: "PROPOSED",
      proposedBy: WORKER,
      proposedAt: 1,
      approvedBy: "",
      approvedAt: 0,
    });
  });

  const path = ["jobs", JOB, "revisions", "rev_1"];
  await assertSucceeds(getDoc(doc(as(OWNER, freshAuth()), ...path)));
  await assertSucceeds(getDoc(doc(as(WORKER, freshAuth()), ...path)));
  await assertFails(getDoc(doc(as(STRANGER, freshAuth()), ...path)));

  // The attack that matters: a worker writing APPROVED on their own proposal, which raises the bill and
  // the total that may be paid.
  await assertFails(
    updateDoc(doc(as(WORKER, freshAuth()), ...path), { status: "APPROVED", approvedBy: WORKER })
  );
  // The resident approving from the client would equally bypass the callable's checks (self-dealing,
  // double approval), so it is refused too -- approval goes through `decideRevision`.
  await assertFails(
    updateDoc(doc(as(OWNER, freshAuth()), ...path), { status: "APPROVED", approvedBy: OWNER })
  );
  // Nor can a client invent a revision.
  await assertFails(
    setDoc(doc(as(WORKER, freshAuth()), "jobs", JOB, "revisions", "rev_2"), {
      id: "rev_2",
      reason: "An invented charge",
      amountDelta: 999_000,
      status: "APPROVED",
      proposedBy: WORKER,
    })
  );
});

// REM-118: the assigned worker must be able to move a job forward. Cases 2 and 3 compared the caller's
// uid against `assignedProviderId`, which holds a CATALOGUE id ("prov_1"), so no worker could ever reach
// IN_PROGRESS or COMPLETED -- and a worker who cannot mark COMPLETED cannot be paid.
test("the assigned worker can start and finish the work they were hired for", async () => {
  const OWNER = "uid_flow_owner";
  const WORKER = "uid_flow_worker";

  await env.withSecurityRulesDisabled(async (context) => {
    const store = context.firestore();
    // The KYC record Case 2 requires.
    await setDoc(doc(store, "worker_kyc", WORKER), { status: "APPROVED", workerId: WORKER });
    await setDoc(doc(store, "jobs", "job_flow_1"), {
      postedByUid: OWNER,
      // BOTH fields present, exactly as the app writes them: a catalogue id in `assignedProviderId` and
      // the canonical uid in `assignedProviderUid`. This is the shape that made the old rule unsatisfiable.
      assignedProviderId: "prov_1",
      assignedProviderUid: WORKER,
      assignedProvider: WORKER,
      status: "ACCEPTED_FUNDED",
      escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    });
  });

  const jobRef = ["jobs", "job_flow_1"];

  // Case 2: ACCEPTED_FUNDED -> IN_PROGRESS by the assigned worker.
  await assertSucceeds(
    updateDoc(doc(as(WORKER, freshAuth()), ...jobRef), { status: "IN_PROGRESS", updatedAt: 1 })
  );

  // Case 3: IN_PROGRESS -> COMPLETED by the same worker.
  await assertSucceeds(
    updateDoc(doc(as(WORKER, freshAuth()), ...jobRef), { status: "COMPLETED", updatedAt: 2 })
  );

  // And the negative control: a stranger with approved KYC still cannot finish someone else's job. Without
  // this, the fix would have replaced a rule that denied everyone with one that admitted everyone.
  const STRANGER = "uid_flow_stranger";
  await env.withSecurityRulesDisabled(async (context) => {
    const store = context.firestore();
    await setDoc(doc(store, "worker_kyc", STRANGER), { status: "APPROVED", workerId: STRANGER });
    await setDoc(doc(store, "jobs", "job_flow_2"), {
      postedByUid: OWNER,
      assignedProviderId: "prov_1",
      assignedProviderUid: WORKER,
      assignedProvider: WORKER,
      status: "IN_PROGRESS",
      escrowStatus: "FUNDS_LOCKED_IN_ESCROW",
    });
  });
  await assertFails(
    updateDoc(doc(as(STRANGER, freshAuth()), "jobs", "job_flow_2"), { status: "COMPLETED", updatedAt: 3 })
  );
  // Nor may the owner mark work complete on the worker's behalf.
  await assertFails(
    updateDoc(doc(as(OWNER, freshAuth()), "jobs", "job_flow_2"), { status: "COMPLETED", updatedAt: 4 })
  );
});

// Requirement 39: completion evidence is server-written and server-read only.
//
// Even the job's own parties cannot read it directly. The path names a photograph of somebody's home, and
// direct read access would let a party enumerate evidence for jobs they are not currently looking at.
// Both parties go through `getJobEvidence`, which checks the relationship to the job first.
test("job_evidence: no client may read or write it, not even the job's own parties", async () => {
  const RESIDENT = "uid_evidence_resident";
  const WORKER = "uid_evidence_worker";
  const STRANGER = "uid_evidence_stranger";
  const EVIDENCE = "job_evid_1__AFTER";

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "job_evidence", EVIDENCE), {
      jobId: "job_evid_1",
      slot: "AFTER",
      storagePath: "proof/job_evid_1/after_proof/b.jpg",
      filedAt: 1,
      filedBy: WORKER,
    });
  });

  for (const who of [RESIDENT, WORKER, STRANGER]) {
    await assertFails(getDoc(doc(as(who, freshAuth()), "job_evidence", EVIDENCE)));
  }
  await assertFails(getDoc(doc(anon(), "job_evidence", EVIDENCE)));

  // A client filing its own "evidence" is the historical defect -- `img_after_repair` was written from the
  // device and displayed as proof. The record is written by `fileCompletionEvidence` only.
  await assertFails(
    setDoc(doc(as(WORKER, freshAuth()), "job_evidence", "job_evid_1__BEFORE"), {
      jobId: "job_evid_1",
      slot: "BEFORE",
      storagePath: "img_before_repair",
      filedAt: 1,
      filedBy: WORKER,
    })
  );
  await assertFails(deleteDoc(doc(as(RESIDENT, freshAuth()), "job_evidence", EVIDENCE)));
});

// Item C: maintenance windows are the single most consequential switch on the platform.
//
// A client that could write here could take the whole market down -- or, worse, reopen PAYMENTS in the
// middle of the outage the switch was pulled for. Both directions are capability-gated callables.
test("maintenance_windows: no client may read or write them", async () => {
  const OPERATOR_LOOKALIKE = "uid_claims_to_be_admin";
  const WINDOW = "mw_payments";

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "maintenance_windows", WINDOW), {
      capability: "PAYMENTS",
      reason: "MTN mobile money is refusing collections, so no money can be taken or released.",
      startedAt: 1,
      expectedEndAt: 2,
      startedBy: "operator_1",
      endedAt: 0,
      endedBy: "",
    });
  });

  await assertFails(getDoc(doc(as(OPERATOR_LOOKALIKE, freshAuth()), "maintenance_windows", WINDOW)));
  await assertFails(getDoc(doc(anon(), "maintenance_windows", WINDOW)));

  // Pulling the switch, or quietly releasing it, from a device is refused.
  await assertFails(
    setDoc(doc(as(OPERATOR_LOOKALIKE, freshAuth()), "maintenance_windows", "mw_forged"), {
      capability: "PAYMENTS",
      reason: "forged",
      startedAt: 1,
      expectedEndAt: 2,
      startedBy: OPERATOR_LOOKALIKE,
      endedAt: 0,
      endedBy: "",
    })
  );
  await assertFails(
    updateDoc(doc(as(OPERATOR_LOOKALIKE, freshAuth()), "maintenance_windows", WINDOW), {
      endedAt: 99,
      endedBy: OPERATOR_LOOKALIKE,
    })
  );
  await assertFails(deleteDoc(doc(as(OPERATOR_LOOKALIKE, freshAuth()), "maintenance_windows", WINDOW)));
});

// Item C: NEW_WORK is enforced HERE and nowhere else, because the client writes a new job straight to
// Firestore -- no callable ever sees the write.
test("Item C: a paused NEW_WORK capability refuses a new job and allows the existing ones", async () => {
  const owner = as("uid_owner", freshAuth());
  // GAP-008 AC3: without this, the refusal below would pass because of the age gate rather than
  // because NEW_WORK is paused -- the test would keep its name and stop testing what it names.
  await confirmAge("uid_owner");

  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users", "uid_owner", "enforcement", "current"), enforcementState("uid_owner"));
    await setDoc(doc(db, "platform_config", "features"), {
      pausedCapabilities: ["NEW_WORK"],
    });
  });

  await assertFails(
    setDoc(doc(owner, "jobs", "job_new"), {
      postedByUid: "uid_owner",
      status: "REQUESTED",
      escrowStatus: "QUOTE_PENDING",
    })
  );

  // Clearing the projection reopens the platform: the mirror is written in BOTH directions by the
  // callables, and a stale mirror would keep the market closed after the operator said it was open.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "platform_config", "features"), {
      pausedCapabilities: [],
    });
  });

  await assertSucceeds(
    setDoc(doc(owner, "jobs", "job_ok"), {
      postedByUid: "uid_owner",
      status: "REQUESTED",
      escrowStatus: "QUOTE_PENDING",
    })
  );
});

test("Item C: a MISSING pausedCapabilities field means open, not closed", async () => {
  // The dangerous default. If absence meant "paused", recreating the config document would take the whole
  // platform offline with no switch having been pulled.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "platform_config", "features"), { flags: {} });
  });

  await confirmAge("uid_owner");
  await seedEnforcementState("uid_owner");
  await assertSucceeds(
    setDoc(doc(as("uid_owner", freshAuth()), "jobs", "job_missing_field"), {
      postedByUid: "uid_owner",
      status: "REQUESTED",
      escrowStatus: "QUOTE_PENDING",
    })
  );
});

// Item C: MESSAGING and ONBOARDING, enforced where the writes actually happen.
//
// Both are client-written Firestore paths -- chat is `.add()`ed under the job, and a new account writes its
// own `users/{uid}` profile -- so rules are the only code that runs before either document exists.

test("Item C: a paused MESSAGING capability refuses a new message but leaves the thread readable", async () => {
  const member = as("uid_worker", freshAuth());

  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "jobs", "job_chat"), {
      postedByUid: "uid_client",
      assignedProviderUid: "uid_worker",
      status: "IN_PROGRESS",
    });
    await setDoc(doc(db, "users", "uid_worker", "enforcement", "current"), enforcementState("uid_worker"));
    // An existing message must stay readable: hiding a conversation someone needs for a dispute is its
    // own harm, and the whole point of pausing MESSAGING is to stop NEW traffic.
    await setDoc(doc(db, "jobs", "job_chat", "messages", "msg_old"), {
      senderId: "uid_client",
      text: "I am outside",
      jobId: "job_chat",
    });
    await setDoc(doc(db, "platform_config", "features"), { pausedCapabilities: ["MESSAGING"] });
  });

  await assertFails(
    addDoc(collection(member, "jobs", "job_chat", "messages"), {
      senderId: "uid_worker",
      text: "On my way",
      jobId: "job_chat",
    })
  );
  await assertSucceeds(getDoc(doc(member, "jobs", "job_chat", "messages", "msg_old")));
});

test("Item C: a paused ONBOARDING capability refuses a NEW account and leaves existing ones alone", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users", "uid_existing"), { fullName: "Existing Person" });
    await setDoc(doc(db, "platform_config", "features"), { pausedCapabilities: ["ONBOARDING"] });
  });

  await assertFails(
    setDoc(doc(as("uid_newcomer", freshAuth()), "users", "uid_newcomer"), {
      fullName: "New Person",
    })
  );

  // The people already here keep working. Pausing ONBOARDING must not freeze the existing market.
  const existing = as("uid_existing", freshAuth());
  await assertSucceeds(
    updateDoc(doc(existing, "users", "uid_existing"), { fullName: "Existing Person Renamed" })
  );
});

test("Item C: with NO config document at all, the platform is OPEN (fail-open on a missing banner)", async () => {
  // The dangerous default in the other direction. If a missing `platform_config/features` denied writes,
  // the first deploy of this feature would refuse every sign-up, every job and every message -- the
  // maintenance switch taking the platform down by being absent.
  await assertSucceeds(
    setDoc(doc(as("uid_fresh", freshAuth()), "users", "uid_fresh"), { fullName: "Fresh Person" })
  );
});

test("Item C: reopening one capability does not reopen or close the others", async () => {
  const owner = as("uid_owner2", freshAuth());
  // GAP-008 AC3: this test proves a job CAN still be posted while a different capability is paused.
  await confirmAge("uid_owner2");
  await seedEnforcementState("uid_owner2");

  await env.withSecurityRulesDisabled(async (context) => {
    // PAYMENTS still paused; MESSAGING reopened. A single shared boolean would get this wrong, which is
    // why the projection is an array of capabilities.
    await setDoc(doc(context.firestore(), "platform_config", "features"), {
      pausedCapabilities: ["PAYMENTS"],
    });
  });

  await assertSucceeds(
    setDoc(doc(owner, "jobs", "job_fine"), {
      postedByUid: "uid_owner2",
      status: "REQUESTED",
      escrowStatus: "QUOTE_PENDING",
    })
  );
});

// Requirement 49 follow-up: the idempotency claim that stops a retried publish duplicating a push.
test("announcement_idempotency: no client may read, write or delete a claim", async () => {
  const operatorLookalike = as("uid_claims_admin", freshAuth());

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "announcement_idempotency", "claim-1"), {
      announcementId: "a1",
      publishedBy: "operator_1",
      claimedAt: 1,
    });
  });

  // Reading a claim would reveal which notices exist before they are published.
  await assertFails(getDoc(doc(operatorLookalike, "announcement_idempotency", "claim-1")));
  // Deleting one is the attack: the next transport retry would publish the same notice again.
  await assertFails(deleteDoc(doc(operatorLookalike, "announcement_idempotency", "claim-1")));
  await assertFails(
    setDoc(doc(operatorLookalike, "announcement_idempotency", "claim-2"), { announcementId: "a2" })
  );
});

// Scenario 3: worker-incapacity reports.
//
// The collection is written ONLY by the `reportWorkerIncapacity` callable, which runs with admin
// credentials and therefore bypasses these rules. That is deliberate and it is the point: the callable is
// what binds the report to a job the caller is a party to, freezes the escrow in the same transaction, and
// writes the audit row. If a client could write here, it could freeze somebody else's money by inventing a
// medical emergency, which is the most damaging single write in the entire schema.
//
// There is no `match` block for this collection, and Firestore denies every undeclared path. That makes the
// denial CORRECT BUT IMPLICIT -- it rests on nobody ever adding a permissive wildcard, and on the reader
// knowing that an absent rule means "no". This test turns the implicit into something executed, so a future
// catch-all that opens the collection fails here rather than in production.
test("worker_incapacity_reports: no client may read, create, update or delete a report", async () => {
  const reporter = as("uid_worker_incapacity", freshAuth());
  const subject = as("uid_resident_incapacity", freshAuth());
  const operatorLookalike = as("uid_incapacity_admin", freshAuth());

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "worker_incapacity_reports", "report-1"), {
      reportId: "report-1",
      jobId: JOB_LIVE,
      reportedByUid: "uid_worker_incapacity",
      reporterRole: "WORKER",
      note: "Collapsed and not responding",
      status: "OPEN",
      createdAt: 1,
    });
  });

  // READING is the disclosure test: the note is somebody's account of a medical emergency.
  for (const [who, db] of [
    ["the reporter", reporter],
    ["the other party", subject],
    ["an account with an operator-looking claim", operatorLookalike],
  ]) {
    await assertFails(getDoc(doc(db, "worker_incapacity_reports", "report-1")));
    await assertFails(getDocs(collection(db, "worker_incapacity_reports")));
  }

  // CREATING is the money test: a forged report would set `moneyMovementFrozen` through the callable path
  // or, without the callable, simply exist as a claim nobody can verify.
  await assertFails(
    setDoc(doc(reporter, "worker_incapacity_reports", "forged"), {
      reportId: "forged",
      jobId: JOB_LIVE,
      reportedByUid: "uid_worker_incapacity",
      reporterRole: "WORKER",
      note: "forged",
      status: "OPEN",
      createdAt: 1,
    })
  );

  // UPDATING is the close-the-case test: a reporter who can set their own report to RESOLVED withdraws a
  // hold on the money without any operator ever seeing it.
  await assertFails(
    updateDoc(doc(reporter, "worker_incapacity_reports", "report-1"), { status: "RESOLVED" })
  );

  // DELETING destroys the record of why a payment was frozen.
  await assertFails(deleteDoc(doc(reporter, "worker_incapacity_reports", "report-1")));
  await assertFails(deleteDoc(doc(operatorLookalike, "worker_incapacity_reports", "report-1")));
});

// Scenario 8: support-impersonation reports.
//
// Same shape of risk as the incapacity collection, with a different payload: this one holds an account of a
// fraud attempt against a named person, and often the number the attacker used. There is no `match` block, so
// Firestore denies every undeclared path -- correct, but implicit. This test executes the denial so a future
// permissive wildcard fails here rather than in production.
test("support_impersonation_reports: no client may read, create, update or delete a report", async () => {
  const reporter = as("uid_impersonation_reporter", freshAuth());
  const stranger = as("uid_impersonation_stranger", freshAuth());
  const operatorLookalike = as("uid_impersonation_admin", freshAuth());

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "support_impersonation_reports", "report-1"), {
      reportId: "report-1",
      reportedByUid: "uid_impersonation_reporter",
      severity: "FRAUD_LOSS",
      attackerContact: "+256780000000",
      note: "They asked for my PIN",
      status: "OPEN",
      createdAt: 1,
    });
  });

  // Reading discloses that a named person was targeted, and what they were asked for.
  for (const db of [reporter, stranger, operatorLookalike]) {
    await assertFails(getDoc(doc(db, "support_impersonation_reports", "report-1")));
    await assertFails(getDocs(collection(db, "support_impersonation_reports")));
  }

  // Creating a report directly would let an account fabricate a fraud claim, or plant one against a number
  // to get it watched. The callable is what binds the report to the reporter and redacts the note.
  await assertFails(
    setDoc(doc(reporter, "support_impersonation_reports", "forged"), {
      reportId: "forged",
      reportedByUid: "uid_impersonation_reporter",
      severity: "FRAUD_LOSS",
      status: "OPEN",
      createdAt: 1,
    })
  );

  // Closing your own report would remove it from the fraud queue without an operator seeing it.
  await assertFails(
    updateDoc(doc(reporter, "support_impersonation_reports", "report-1"), { status: "CLOSED" })
  );

  // Deleting destroys the record of a loss.
  await assertFails(deleteDoc(doc(reporter, "support_impersonation_reports", "report-1")));
  await assertFails(deleteDoc(doc(operatorLookalike, "support_impersonation_reports", "report-1")));
});

// ---------------------------------------------------------------------------------------------------
// SEC-010: administrators are not interchangeable.
//
// Every rule below was `isAdmin()` before this change, which gave a `read_only_auditor` the same access
// as a `super_admin` to identity documents, dispute files, safety records, recovery requests and the
// kill switch. These cases are written in the SERVER's vocabulary: a role token is
// `{ admin: true, adminRoles: [...] }`, and an absent `adminRoles` is the legacy administrator who
// resolves to all eight (the pre-migration state, preserved deliberately until the migration flag is
// set). Each pair asserts the permit AND the denial, because a rule that says yes to everything passes
// half a test.
// ---------------------------------------------------------------------------------------------------

test("SEC-010: a verification officer reads KYC; a support officer does not", async () => {
  const verifier = as("verifier_uid", roleAuth("verification_officer"));
  const support = as("support_uid", roleAuth("support_officer"));
  const auditor = as("auditor_uid", roleAuth("read_only_auditor"));

  // Seeded above: worker_kyc/{OWNER} and {WORKER} carry kycStatus APPROVED.
  await assertSucceeds(getDoc(doc(verifier, "worker_kyc", OWNER)));
  // brief §21, verbatim: "A customer support officer must not automatically access private KYC documents."
  await assertFails(getDoc(doc(support, "worker_kyc", OWNER)));
  await assertFails(getDoc(doc(auditor, "worker_kyc", OWNER)));
});

test("SEC-010: the legacy administrator still reads KYC (absent adminRoles)", async () => {
  // The migration is not complete. Refusing this locks every existing administrator out of the console
  // the moment the rules deploy -- a production outage dressed as a security fix.
  await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), "worker_kyc", OWNER)));
  // An empty array is the same state to the server, so it must be the same state here.
  await assertSucceeds(getDoc(doc(as(ADMIN, roleAuth()), "worker_kyc", OWNER)));
});

test("SEC-010: malformed, mixed, duplicate and non-string adminRoles are refused in full", async () => {
  // `readAdminRolesClaim` rejects every listed shape. The Rules layer must also reject the WHOLE claim:
  // before the strict validator, a known role beside an unknown, duplicate or non-string item still
  // passed `hasRole`/`hasAnyRole` and could read KYC while the server refused the same token.
  const malformed = [
    { admin: true, adminRoles: "verification_officer", auth_time: nowSeconds() },
    { admin: true, adminRoles: 5, auth_time: nowSeconds() },
    { admin: true, adminRoles: { role: "super_admin" }, auth_time: nowSeconds() },
    { admin: true, adminRoles: ["verification_officer", "not_a_real_role"], auth_time: nowSeconds() },
    { admin: true, adminRoles: ["verification_officer", "verification_officer"], auth_time: nowSeconds() },
    { admin: true, adminRoles: ["verification_officer", 7], auth_time: nowSeconds() },
  ];
  for (const [index, token] of malformed.entries()) {
    await assertFails(getDoc(doc(as(`malformed_${index}`, token), "worker_kyc", OWNER)));
  }
});

test("SEC-010: an unknown role grants nothing", async () => {
  const wizard = as("wizard_uid", roleAuth("wizard"));
  await assertFails(getDoc(doc(wizard, "worker_kyc", OWNER)));
  await assertFails(getDoc(doc(wizard, "admin_audit", "a1")));
});

test("SEC-010: platform_config is writable by super_admin only", async () => {
  // Every gate in the platform reads this document. A read_only_auditor ending a maintenance window or
  // switching off a fraud check is the whole point of least privilege missed.
  const superAdmin = as("super_uid", roleAuth("super_admin"));
  const auditor = as("auditor_uid", roleAuth("read_only_auditor"));
  const payment = as("payment_uid", roleAuth("payment_administrator"));

  await assertSucceeds(setDoc(doc(superAdmin, "platform_config", "features"), { pausedCapabilities: [] }));
  await assertFails(setDoc(doc(auditor, "platform_config", "features"), { pausedCapabilities: [] }));
  await assertFails(setDoc(doc(payment, "platform_config", "features"), { pausedCapabilities: [] }));
  // Reading it stays admin-wide: every role needs to know whether the platform is in a window.
  await assertSucceeds(getDoc(doc(auditor, "platform_config", "features")));
});

test("SEC-010: the audit trail is readable by every role and writable by none", async () => {
  // A role that cannot read its own footprint cannot be audited.
  for (const role of [
    "super_admin", "verification_officer", "dispute_investigator",
    "payment_administrator", "safety_officer", "support_officer", "read_only_auditor",
    "operations_manager",
  ]) {
    await assertSucceeds(getDoc(doc(as(`auditor_${role}`, roleAuth(role)), "admin_audit", "a1")));
  }
  // And still unwritable, including by a super_admin: the trail is the Admin SDK's.
  await assertFails(
    setDoc(doc(as("super_uid", roleAuth("super_admin")), "admin_audit", "a2"), { action: "GRANT" })
  );
});

test("SEC-010/G: refusal counters are readable by administrators and writable by none", async () => {
  // GAP-006 §3. The counter is the rate limit's state. A client that could write it could reset its own
  // count and suppress the record of its own refusals, which makes the throttling marker never fire --
  // so it is as unwritable as the hash chain it protects.
  const auditor = as("auditor_uid", roleAuth("read_only_auditor"));
  const superAdmin = as("super_uid", roleAuth("super_admin"));

  // Seeded through the Admin SDK in production; here the default rules-test context writes it.
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "capability_refusal_counts", "op_role.assign_2026-11-24"), {
      actorUid: "op", capability: "role.assign", count: 7,
    });
  });

  await assertSucceeds(getDoc(doc(auditor, "capability_refusal_counts", "op_role.assign_2026-11-24")));
  await assertSucceeds(getDoc(doc(superAdmin, "capability_refusal_counts", "op_role.assign_2026-11-24")));
  await assertFails(getDoc(doc(as(OWNER, freshAuth()), "capability_refusal_counts", "op_role.assign_2026-11-24")));
  // Nobody writes it, including a super_admin: the Admin SDK does, and it bypasses these rules.
  await assertFails(
    setDoc(doc(superAdmin, "capability_refusal_counts", "forged"), { actorUid: "x", capability: "role.assign", count: 0 })
  );
  await assertFails(
    updateDoc(doc(superAdmin, "capability_refusal_counts", "op_role.assign_2026-11-24"), { count: 0 })
  );
});

/**
 * GAP-008 AC3: a resident who never confirmed their age cannot post a job.
 *
 * THE DEFECT THIS CLOSES. `adultConfirmed` and `dateOfBirth` were written only on `worker_kyc`, which
 * exists only once a WORKER applies for verification. So "unconfirmed" was the default state of every
 * resident, and nothing objected: a resident account that never touched KYC could post a job, and no
 * line in this codebase would have noticed. `firestore.rules` contained no reference to either field.
 *
 * Each assertion below is paired with a control. A rule that refused every job would pass the
 * refusals and break the product, which is exactly the mistake the GAP-010 tests are shaped against.
 */
test("GAP-008: a job cannot be posted by an account with no age confirmation", async () => {
  const unconfirmed = "uid_unconfirmed_gap008";
  const confirmed = "uid_confirmed_gap008";
  await confirmAge(confirmed);
  await seedEnforcementState(confirmed);

  const draft = (owner) => ({
    postedByUid: owner,
    postedByResident: "Resident",
    status: "REQUESTED",
    escrowStatus: "QUOTE_PENDING",
    budget: 50000,
  });

  // THE GATE: no confirmation record at all.
  await assertFails(
    setDoc(doc(as(unconfirmed, freshAuth()), "jobs", "job_gap008_unconfirmed"), draft(unconfirmed))
  );

  // CONTROL: the same draft from an account that DID confirm is accepted. Without this, a rule that
  // denied every job creation would satisfy the assertion above.
  await assertSucceeds(
    setDoc(doc(as(confirmed, freshAuth()), "jobs", "job_gap008_confirmed"), draft(confirmed))
  );
});

test("GAP-008: an affirmation with no timestamp does not count as confirmed", async () => {
  // The difference between "we have a record" and "somebody typed a boolean". A client that writes
  // `adultConfirmed: true` on its own document produces exactly this shape, and it must not work.
  const noStamp = "uid_agestamp_missing";
  const future = "uid_agestamp_future";
  const zero = "uid_agestamp_zero";

  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users", noStamp), { adultConfirmed: true });
    await setDoc(doc(db, "users", future), {
      adultConfirmed: true,
      ageConfirmedAt: Date.now() + 86_400_000,
      agePolicyVersion: "2026-11-24",
    });
    await setDoc(doc(db, "users", zero), {
      adultConfirmed: true,
      ageConfirmedAt: 0,
      agePolicyVersion: "2026-11-24",
    });
    for (const uid of [noStamp, future, zero]) {
      await setDoc(doc(db, "users", uid, "enforcement", "current"), enforcementState(uid));
    }
  });

  const draft = (owner) => ({
    postedByUid: owner,
    postedByResident: "Resident",
    status: "REQUESTED",
    escrowStatus: "QUOTE_PENDING",
  });

  for (const uid of [noStamp, future, zero]) {
    await assertFails(setDoc(doc(as(uid, freshAuth()), "jobs", `job_gap008_${uid}`), draft(uid)));
  }
});

test("GAP-008: the age confirmation is not client-writable, on create or on update", async () => {
  // The whole gate rests on `confirmAgeEligibility` stamping this with the SERVER's clock. If a client
  // could write the three fields, it could stamp a confirmation dated before the policy it accepts --
  // or simply set one on an account that never confirmed.
  const uid = "uid_agefields_gap008";

  // Cannot be BORN carrying them: the create-side twin of the update check, because a field refused
  // on update was previously accepted on create (AUDIT-R19 records exactly that asymmetry).
  await assertFails(
    setDoc(doc(as(uid, freshAuth()), "users", uid), {
      uid,
      adultConfirmed: true,
      ageConfirmedAt: Date.now(),
      agePolicyVersion: "2026-11-24",
    })
  );

  // Create the document WITHOUT them, which is what onboarding legitimately does...
  await assertSucceeds(
    setDoc(doc(as(uid, freshAuth()), "users", uid), { uid, fullName: "Resident", district: "Kira" })
  );

  // ...and then every one of the three is refused on update, including one at a time, because a
  // partial write is enough to forge the shape in the test above.
  for (const [field, value] of [
    ["adultConfirmed", true],
    ["ageConfirmedAt", Date.now()],
    ["agePolicyVersion", "2026-11-24"],
  ]) {
    await assertFails(updateDoc(doc(as(uid, freshAuth()), "users", uid), { [field]: value }));
  }

  // CONTROL: an ordinary profile field is still freely editable, so this is a field-level restriction
  // rather than a lock on the whole document.
  await assertSucceeds(updateDoc(doc(as(uid, freshAuth()), "users", uid), { district: "Mukono" }));
});

/**
 * GAP-026 / REM-099: the fee-policy stamp on a quote.
 *
 * `computeStampedQuote` has existed since REM-099 and no production code called it, so the stamp was
 * written on no document. These prove the two things that can actually be enforced at the write
 * boundary: a stamp that IS present must be internally consistent, and the same fields cannot be
 * edited onto a job after the fact.
 *
 * The absent case is asserted too, and deliberately: quotes live in Room and never reach Firestore
 * today, so requiring a stamp would gate a path nothing writes. Denying legacy data would be a
 * permanent deny dressed as a gate -- the defect this file already records once.
 */
test("GAP-026: a quote's fee stamp must be internally consistent, and legacy quotes still work", async () => {
  const worker = "worker_stamp_gap0026";
  const job = "job_stamp_gap0026";

  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "worker_kyc", worker), { status: "APPROVED" });
    await setDoc(doc(db, "providers", worker), { isActivated: true });
    await setDoc(doc(db, "users", worker), {
      adultConfirmed: true,
      ageConfirmedAt: Date.now() - 60_000,
      agePolicyVersion: "2026-11-24",
    });
    await setDoc(doc(db, "users", worker, "enforcement", "current"), enforcementState(worker));
    await setDoc(doc(db, "jobs", job), baseJob({
      status: "REQUESTED",
      escrowStatus: "QUOTE_PENDING",
      assignedProviderUid: null,
      assignedProviderId: null,
      category: "Carpentry",
    }));
  });

  const quote = (id, extra = {}) => setDoc(doc(as(worker, freshAuth()), "job_quotes", id), {
    jobId: job,
    workerId: worker,
    workerName: "Worker",
    proposedRate: 20000,
    proposedHours: 2,
    totalQuoteMinor: 40000,
    status: "PENDING",
    ...extra,
  });

  // A quote with NO stamp is legacy data and is accepted -- the write path the app actually uses
  // today, and the shape of every quote that predates the field.
  await assertSucceeds(quote("quote_stamp_absent"));

  // A consistent stamp is accepted.
  await assertSucceeds(quote("quote_stamp_valid", {
    platformFeePolicyVersion: "legacy-customer-surcharge-v1",
    platformFeeBps: 1000,
  }));

  // A version with no rate beside it is the shape that makes `quoteUnderStampedPolicy` throw, which
  // is what stops the platform recording any fee on the job.
  await assertFails(quote("quote_stamp_no_bps", {
    platformFeePolicyVersion: "legacy-customer-surcharge-v1",
  }));

  // A rate with no version names a policy that does not exist.
  await assertFails(quote("quote_stamp_no_version", { platformFeeBps: 1000 }));

  // The obvious abuse: keep the fee, label it 0 bps. `quoteUnderStampedPolicy` re-derives the fee
  // FROM the stamp, so a wrong number here becomes a wrong fee at settlement.
  await assertFails(quote("quote_stamp_zero_bps", {
    platformFeePolicyVersion: "legacy-customer-surcharge-v1",
    platformFeeBps: 0,
  }));

  // An invented policy version is refused: a stamp is a reference to a known policy, not free text.
  await assertFails(quote("quote_stamp_unknown_version", {
    platformFeePolicyVersion: "my-own-rate",
    platformFeeBps: 1000,
  }));

  // A string rate is refused rather than coerced -- "1000" is not 1000.
  await assertFails(quote("quote_stamp_string_bps", {
    platformFeePolicyVersion: "legacy-customer-surcharge-v1",
    platformFeeBps: "1000",
  }));
});

test("GAP-026: the fee stamp cannot be edited onto a job after it is priced", async () => {
  // The create rule governs a NEW quote; this is the other door. `serverOwnedJobFieldsTouched` names
  // the fields explicitly, and the file already carries a warning that an unlisted field stays
  // client-writable -- so this asserts the two are actually listed.
  const owner = as(OWNER, freshAuth());
  const jobId = "job_stamp_edit_gap0026";

  await confirmAge(OWNER);
  await assertSucceeds(setDoc(doc(owner, "jobs", jobId), baseJob({
    status: "REQUESTED",
    escrowStatus: "QUOTE_PENDING",
    assignedProviderUid: null,
    assignedProviderId: null,
  })));

  for (const patch of [
    { platformFeePolicyVersion: "legacy-customer-surcharge-v1" },
    { platformFeeBps: 1000 },
    { platformFeePolicyVersion: "legacy-customer-surcharge-v1", platformFeeBps: 1000 },
  ]) {
    await assertFails(updateDoc(doc(owner, "jobs", jobId), patch));
  }

  // CONTROL: a legitimate update to the same job still succeeds, so the refusals above are about the
  // stamp and not a lock on the document.
  //
  // It has to be a STATUS TRANSITION, not a bare field edit: the jobs update rule is a state machine
  // whose cases all require a specific status edge, so patching `budget` alone matches no case and is
  // denied for a reason that has nothing to do with fees. My first version of this control asserted
  // exactly that and CI failed on it -- which is the same "assertion passes for the wrong reason"
  // trap this file keeps recording, except in the opposite direction: it failed for the wrong reason.
  await assertSucceeds(
    updateDoc(doc(owner, "jobs", jobId), { status: "QUOTED", escrowStatus: "QUOTE_PENDING" })
  );
});

test("GAP-026: a fee stamp cannot be forged onto a NEW job", async () => {
  // The test above guards the UPDATE door. The CREATE door was open: `serverOwnedJobFieldsTouched()`
  // diffs `request.resource.data` against `resource.data`, and on create there is no `resource.data`,
  // so the helper does not apply and the two stamp fields were unchecked on the one write that makes
  // a job exist. A client could create a job stamped `platformFeeBps: 0`, which `stampedFeePolicy`
  // then trusts -- `validateStoredQuote` honours a stamp it did not issue, so a zero-fee quote would
  // validate.
  const owner = as(OWNER, freshAuth());
  await confirmAge(OWNER);
  const requestShape = {
    status: "REQUESTED",
    escrowStatus: "QUOTE_PENDING",
    assignedProviderUid: null,
    assignedProviderId: null,
  };

  // CONTROL FIRST: an ordinary create still succeeds, so every refusal below is about the stamp and
  // not about some other precondition of the create rule (age, maintenance, prohibited services).
  await assertSucceeds(setDoc(doc(owner, "jobs", "job_stamp_create_ok"), baseJob(requestShape)));

  // The attack: claim a rate that charges no fee at all.
  for (const [label, stamp] of [
    ["0 bps", { platformFeePolicyVersion: "made-up", platformFeeBps: 0 }],
    ["half rate", { platformFeePolicyVersion: "made-up", platformFeeBps: 500 }],
    ["legacy version, forged rate", { platformFeePolicyVersion: "legacy-customer-surcharge-v1", platformFeeBps: 0 }],
    ["version only, no rate", { platformFeePolicyVersion: "legacy-customer-surcharge-v1" }],
    ["rate only, no version", { platformFeeBps: 1000 }],
  ]) {
    await assertFails(setDoc(doc(owner, "jobs", `job_stamp_create_${label.replace(/\W+/g, "_")}`), baseJob({ ...requestShape, ...stamp })));
  }

  // And the one stamp this build can honour is still accepted, so the rule is a gate and not a wall.
  await assertSucceeds(setDoc(doc(owner, "jobs", "job_stamp_create_legacy"), baseJob({
    ...requestShape,
    platformFeePolicyVersion: "legacy-customer-surcharge-v1",
    platformFeeBps: 1000,
  })));
});

test("D-2026-11-24-3: a client cannot seed dispatch authorization or outcomes on create", async () => {
  const owner = as(OWNER, freshAuth());
  await confirmAge(OWNER);
  const requestShape = {
    status: "REQUESTED",
    escrowStatus: "QUOTE_PENDING",
    assignedProviderUid: null,
    assignedProviderId: null,
  };
  const fields = [
    ["dispatchEnabled", true],
    ["dispatchEnabled", false],
    ["dispatchOptInAt", 1],
    ["dispatchOptInByUid", OWNER],
    ["dispatchOptOutAt", 1],
    ["dispatchOptOutByUid", OWNER],
    ["dispatchOutcome", "ASSIGNED"],
    ["dispatchOutcomeReason", "forged"],
    ["dispatchOutcomeAt", 1],
  ];

  // CONTROL: the ordinary job shape still creates, proving the refusals below are about dispatch fields.
  await assertSucceeds(setDoc(doc(owner, "jobs", "job_dispatch_create_control"), baseJob(requestShape)));
  for (const [index, [field, value]] of fields.entries()) {
    await assertFails(setDoc(
      doc(owner, "jobs", `job_dispatch_create_${index}`),
      baseJob({ ...requestShape, [field]: value })
    ));
  }
});

test("D-2026-11-24-3: client updates cannot change server-owned dispatch fields", async () => {
  const owner = as(OWNER, freshAuth());
  const fields = [
    ["dispatchEnabled", true],
    ["dispatchOptInAt", 1],
    ["dispatchOptInByUid", OWNER],
    ["dispatchOptOutAt", 1],
    ["dispatchOptOutByUid", OWNER],
    ["dispatchOutcome", "ASSIGNED"],
    ["dispatchOutcomeReason", "forged"],
    ["dispatchOutcomeAt", 1],
  ];

  // A valid status edge is the positive control. Without it, the denial for every forged field could
  // be caused by the job state machine instead of serverOwnedJobFieldsTouched().
  const controlId = "job_dispatch_update_control";
  await env.withSecurityRulesDisabled((context) => {
    return setDoc(doc(context.firestore(), "jobs", controlId), baseJob({
      status: "REQUESTED",
      escrowStatus: "QUOTE_PENDING",
      assignedProviderUid: null,
      assignedProviderId: null,
    }));
  });
  await assertSucceeds(updateDoc(doc(owner, "jobs", controlId), { status: "QUOTED" }));

  for (const [index, [field, value]] of fields.entries()) {
    const jobId = `job_dispatch_update_${index}`;
    await env.withSecurityRulesDisabled((context) => {
      return setDoc(doc(context.firestore(), "jobs", jobId), baseJob({
        status: "REQUESTED",
        escrowStatus: "QUOTE_PENDING",
        assignedProviderUid: null,
        assignedProviderId: null,
      }));
    });
    await assertFails(updateDoc(doc(owner, "jobs", jobId), { status: "QUOTED", [field]: value }));
  }
});

test("D-2026-11-24-48: only a policy this build can honour may be stamped on a job", async () => {
  // The approved policy replaced the customer surcharge. The rules pin the stamp to a known set, so a
  // client cannot mint `my-zero-fee-policy` and have the pricing code trust it. Both legitimate
  // policies must pass (legacy jobs stay readable) and every invented one must fail.
  const owner = as(OWNER, freshAuth());
  await confirmAge(OWNER);
  const requestShape = {
    status: "REQUESTED",
    escrowStatus: "QUOTE_PENDING",
    assignedProviderUid: null,
    assignedProviderId: null,
  };

  // CONTROL: the approved policy is accepted, so the refusals below are about the stamp value and not
  // some unrelated precondition of the create rule.
  await assertSucceeds(setDoc(doc(owner, "jobs", "job_stamp_approved"), baseJob({
    ...requestShape,
    platformFeePolicyVersion: "worker-deducted-v1",
    platformFeeBps: 1000,
  })));
  // And the legacy policy stays valid: historical jobs must remain readable and reconcilable.
  await assertSucceeds(setDoc(doc(owner, "jobs", "job_stamp_legacy"), baseJob({
    ...requestShape,
    platformFeePolicyVersion: "legacy-customer-surcharge-v1",
    platformFeeBps: 1000,
  })));

  for (const [label, stamp] of [
    ["invented policy", { platformFeePolicyVersion: "my-zero-fee-policy", platformFeeBps: 0 }],
    ["approved version, zero rate", { platformFeePolicyVersion: "worker-deducted-v1", platformFeeBps: 0 }],
    ["approved version, half rate", { platformFeePolicyVersion: "worker-deducted-v1", platformFeeBps: 500 }],
    ["approved version, no rate", { platformFeePolicyVersion: "worker-deducted-v1" }],
    ["rate only, no version", { platformFeeBps: 1000 }],
  ]) {
    await assertFails(setDoc(doc(owner, "jobs", `job_stamp_bad_${label.replace(/\W+/g, "_")}`), baseJob({
      ...requestShape,
      ...stamp,
    })));
  }
});


test("FULL-037: clients cannot forge or erase protected KYC correction history", async () => {
  const id = "worker_correction";
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(), "worker_kyc", id), {
      workerId: id, status: "CHANGES_REQUIRED", correctionReceipts: { prior: { action: "KYC_CORRECTION_SUBMITTED" } }
    });
  });
  const owner = env.authenticatedContext(id).firestore();
  await assertSucceeds(getDoc(doc(owner, "worker_kyc", id)));
  await assertFails(updateDoc(doc(owner, "worker_kyc", id), { status: "SUBMITTED", correctionReceipts: {} }));
  await assertFails(updateDoc(doc(owner, "worker_kyc", id), { correctionReceipts: deleteField() }));
  await assertFails(getDoc(doc(env.authenticatedContext(STRANGER).firestore(), "worker_kyc", id)));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "worker_kyc", id)));
});


// FULL-039 provider boundary: WRITTEN NOT RUN locally, requires the real Firestore emulator.
const providerRoleClaims = [
  {}, { admin: true },
  ...["super_admin", "verification_officer", "dispute_investigator", "safety_officer",
    "support_officer", "payment_administrator", "read_only_auditor", "operations_manager"]
    .map(role => ({ admin: true, adminRoles: [role] })),
];

test("FULL-039: owner and admin clients cannot rewrite or erase provider decisions", async () => {
  for (const claims of providerRoleClaims) {
    const ref = doc(as(WORKER, { ...freshAuth(), ...claims }), "providers", WORKER);
    // Same actor/row can make an ordinary catalogue edit: deny-all is not a passing boundary.
    await assertSucceeds(updateDoc(ref, { bio: "Owner catalogue edit" }));
    for (const patch of [{ isActivated: true }, { isActivated: deleteField() },
      { kycStatus: "APPROVED" }, { isSuspended: false }, { isAvailable: true },
      { dispatchTopic: "redirect" }, { rating: 5 }, { isVerifiedResident: true }]) {
      await assertFails(updateDoc(ref, patch));
    }
    await assertFails(setDoc(ref, { name: "Replacement removing decisions" }));
  }
});

test("FULL-039: no admin token can create a preauthorized provider row", async () => {
  for (const claims of providerRoleClaims) {
    const ref = doc(as(STRANGER, { ...freshAuth(), ...claims }), "providers", STRANGER);
    await assertFails(setDoc(ref, { id: STRANGER, name: "Forged", isActivated: true }));
    await assertFails(setDoc(ref, { id: STRANGER, name: "Forged", isVerifiedResident: true }));
    // A worker with this same token still has ordinary owner catalogue create authority.
    await assertSucceeds(setDoc(ref, { id: STRANGER, name: "Plain catalogue" }));
    await env.withSecurityRulesDisabled(c => deleteDoc(doc(c.firestore(), "providers", STRANGER)));
  }
});

test("FULL-039: all provider deletion goes through server erasure even for fresh admin clients", async () => {
  for (const claims of providerRoleClaims) {
    const ref = doc(as(WORKER, { ...freshAuth(), ...claims }), "providers", WORKER);
    await assertSucceeds(getDoc(ref));
    await assertFails(deleteDoc(ref));
  }
});

test("FULL-039: provider catalogue identity cannot be changed or created under another payload id", async () => {
  await assertFails(updateDoc(doc(as(WORKER), "providers", WORKER), { id: STRANGER }));
  await assertFails(setDoc(doc(as(STRANGER), "providers", STRANGER), { id: WORKER, name: "Spoof" }));
  await assertSucceeds(updateDoc(doc(as(WORKER), "providers", WORKER), {
    id: WORKER, name: "Worker", tagline: "Plumber", category: "PLUMBING", neighborhood: "Kawempe",
    hourlyRate: 25000, bio: "Owner catalogue", skillsCsv: "plumbing",
  }));
});

test("FULL-039: an administrator cannot edit or create somebody else's catalogue directly", async () => {
  const db = as(ADMIN, adminAuth());
  await assertFails(updateDoc(doc(db, "providers", WORKER), { name: "Unattributed operator edit" }));
  await assertFails(setDoc(doc(db, "providers", STRANGER), { id: STRANGER, name: "Operator created" }));
  await assertSucceeds(setDoc(doc(db, "providers", ADMIN), { id: ADMIN, name: "Own catalogue" }));
});

test("FULL-039: unauthenticated requests have no provider write path", async () => {
  const ref = doc(anon(), "providers", WORKER);
  await assertFails(updateDoc(ref, { bio: "anonymous edit" }));
  await assertFails(deleteDoc(ref));
  await assertFails(setDoc(doc(anon(), "providers", "new_anon"), { name: "Anonymous" }));
});


// FULL-040: WRITTEN NOT RUN locally; real rules execution required before rollout.
test("FULL-040: every owner and admin role is denied direct dispute create update and delete", async () => {
  for (const claims of providerRoleClaims) {
    const db = as(OWNER, { ...freshAuth(), ...claims });
    // Same actor can still read the existing dispute: removing writes must not remove party access.
    await assertSucceeds(getDoc(doc(db, "disputes", "d1")));
    await assertFails(setDoc(doc(db, "disputes", "direct_forgery"), {
      jobId: JOB, reportedBy: OWNER, reportedUserId: WORKER, status: "AWAITING_RESPONSE",
      category: "quality", description: "The work was not completed properly.",
    }));
    await assertFails(updateDoc(doc(db, "disputes", "d1"), { status: "RESOLVED" }));
    await assertFails(deleteDoc(doc(db, "disputes", "d1")));
  }
});

test("FULL-040: respondent stranger and anonymous clients cannot mutate dispute evidence or attribution", async () => {
  for (const db of [as(WORKER, freshAuth()), as(STRANGER, freshAuth()), anon()]) {
    await assertFails(updateDoc(doc(db, "disputes", "d1"), { evidence: [{ evidenceRef: "forged" }] }));
    await assertFails(updateDoc(doc(db, "disputes", "d1"), { reportedBy: STRANGER }));
    await assertFails(deleteDoc(doc(db, "disputes", "d1")));
  }
});

// FULL-046: progress can name a phone-keyed OTP document; no browser/Android actor may see or forge it.
// This relies on the existing default deny, not an admin-readable catch-all.
test("retention sweep checkpoints are unreadable and unwritable by every client actor", async () => {
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), "retention_sweep_cursors", "rate_limits"), {
    version: 1, afterAt: 1, afterPath: "otp_challenges/private-boundary", policy: "test",
  }));
  for (const db of [
    env.unauthenticatedContext().firestore(),
    env.authenticatedContext(OWNER).firestore(),
    env.authenticatedContext(WORKER).firestore(),
    env.authenticatedContext(ADMIN, adminAuth()).firestore(),
  ]) {
    const ref = doc(db, "retention_sweep_cursors", "rate_limits");
    await assertFails(getDoc(ref));
    await assertFails(setDoc(ref, { afterPath: "otp_challenges/forged" }));
    await assertFails(updateDoc(ref, { afterAt: 999 }));
    await assertFails(deleteDoc(ref));
    await assertFails(setDoc(doc(db, "retention_sweep_cursors", "new"), { afterAt: 999 }));
  }
});

// FULL-039: job oversight and authentication freshness must not create an unaudited quote writer.
test("quote updates are denied to legacy and every role-scoped administrator", async () => {
  const claims = [adminAuth(), roleAuth(), ...[
    "super_admin", "verification_officer", "dispute_investigator", "payment_administrator",
    "safety_officer", "support_officer", "read_only_auditor", "operations_manager",
  ].map(role => roleAuth(role))];
  for (const token of claims) {
    const ref = doc(as(ADMIN, token), "job_quotes", QUOTE);
    for (const patch of [
      { status: "ACCEPTED" }, { status: "REJECTED" }, { totalQuoteMinor: 1 },
      { workerId: STRANGER }, { jobId: JOB_REQUEST },
      { platformFeePolicyVersion: "worker-deducted-v1", platformFeeBps: 1000 },
    ]) await assertFails(updateDoc(ref, patch));
  }
});

test("pending and accepted quotes cannot be deleted by any client actor", async () => {
  const clients = [anon(), as(STRANGER, freshAuth()), as(OWNER, freshAuth()), as(WORKER, freshAuth()),
    as(ADMIN, adminAuth()), as(ADMIN, roleAuth()), ...[
      "super_admin", "verification_officer", "dispute_investigator", "payment_administrator",
      "safety_officer", "support_officer", "read_only_auditor", "operations_manager",
    ].map(role => as(ADMIN, roleAuth(role)))];
  for (const status of ["PENDING", "ACCEPTED"]) {
    await env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(), "job_quotes", QUOTE), { status }));
    for (const db of clients) await assertFails(deleteDoc(doc(db, "job_quotes", QUOTE)));
    await env.withSecurityRulesDisabled(async ctx => {
      const snap = await getDoc(doc(ctx.firestore(), "job_quotes", QUOTE));
      assert.equal(snap.exists(), true, "the stored quote must survive denied deletions");
      assert.equal(snap.data().status, status);
    });
  }
});

test("quote mutation denial retains the legacy pending-create and party-read controls", async () => {
  await seedActivatedProviders(WORKER);
  const id = "full039_quote_control";
  await assertSucceeds(setDoc(doc(as(WORKER), "job_quotes", id), {
    jobId: JOB_REQUEST, workerId: WORKER, workerName: "Worker",
    proposedRate: 20000, proposedHours: 2, totalQuoteMinor: 4000000, status: "PENDING",
  }));
  for (const db of [as(WORKER), as(OWNER), as(ADMIN, adminAuth())]) {
    await assertSucceeds(getDoc(doc(db, "job_quotes", id)));
  }
  await assertFails(getDoc(doc(as(STRANGER), "job_quotes", id)));
  await assertFails(getDoc(doc(anon(), "job_quotes", id)));
});

const pendingQuoteSubmission = (extra = {}) => ({
  jobId: JOB_REQUEST, workerId: WORKER, proposedRate: 20000,
  proposedHours: 2, totalQuoteMinor: 4000000, status: "PENDING", ...extra,
});

test("quote creation is an explicit pending proposal, never a pre-decided case", async () => {
  await seedActivatedProviders(WORKER);
  const db = as(WORKER);
  await assertSucceeds(setDoc(doc(db, "job_quotes", "q17_pending_control"), pendingQuoteSubmission()));
  let counter = 0;
  for (const status of ["ACCEPTED", "REJECTED", "WITHDRAWN", "PENDING ", "pending", "", null, 1, { value: "PENDING" }]) {
    await assertFails(setDoc(doc(db, "job_quotes", `q17_status_${counter++}`), pendingQuoteSubmission({ status })));
  }
  const missing = pendingQuoteSubmission();
  delete missing.status;
  await assertFails(setDoc(doc(db, "job_quotes", "q17_status_missing"), missing));
  for (const respondedAt of [1, Date.now(), -1, "0", null, { seconds: 0 }]) {
    await assertFails(setDoc(doc(db, "job_quotes", `q17_response_${counter++}`), pendingQuoteSubmission({ respondedAt })));
  }
});

test("quote creation cannot smuggle authority fields or a different payload id, even for privileged clients", async () => {
  // Own-worker positive controls matter: a missing KYC or worker-id mismatch must not mask the gate.
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), "worker_kyc", ADMIN), { status: "APPROVED" }));
  await seedActivatedProviders(WORKER, ADMIN);
  let counter = 0;
  for (const [uid, db] of [
    [WORKER, as(WORKER)], [ADMIN, as(ADMIN, adminAuth())],
    [ADMIN, as(ADMIN, roleAuth("super_admin"))], [ADMIN, as(ADMIN, roleAuth("dispute_investigator"))],
  ]) {
    const goodId = `q17_actor_control_${counter++}`;
    await assertSucceeds(setDoc(doc(db, "job_quotes", goodId), pendingQuoteSubmission({ workerId: uid, id: goodId })));
    for (const injected of [
      { acceptedBy: OWNER }, { status: "ACCEPTED" }, { respondedAt: 1 },
      { assignedProviderUid: uid }, { pricingSnapshot: { customerTotalUgx: 1 } },
      { acceptedQuoteId: "other" }, { auditId: "fake" }, { serverDecision: { status: "ACCEPTED" } },
      { arbitraryFutureField: true }, { id: "other-document" },
    ]) await assertFails(setDoc(doc(db, "job_quotes", `q17_injection_${counter++}`), pendingQuoteSubmission({ workerId: uid, ...injected })));
  }
});

test("quote creation admits optional proposal metadata but rejects malformed or unsafe numeric values", async () => {
  await seedActivatedProviders(WORKER);
  const db = as(WORKER);
  await assertSucceeds(setDoc(doc(db, "job_quotes", "q17_metadata_control"), pendingQuoteSubmission({
    id: "q17_metadata_control", workerName: "Worker", notes: "Two hours", submittedAt: Date.now(), respondedAt: 0,
    platformFeePolicyVersion: "worker-deducted-v1", platformFeeBps: 1000,
  })));
  await assertSucceeds(setDoc(doc(db, "job_quotes", "q17_fractional_terms_control"), pendingQuoteSubmission({
    proposedRate: 10000.5, proposedHours: 2, totalQuoteMinor: 2000100,
  })));
  let counter = 0;
  const bad = [
    ...[0, -1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, 9007199254740992, "4000000", null]
      .map(totalQuoteMinor => ({ totalQuoteMinor })),
    ...["proposedRate", "proposedHours"].flatMap(field =>
      [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 9007199254740992, "2", null].map(value => ({ [field]: value }))),
    { workerName: {} }, { notes: [] }, { submittedAt: -1 }, { submittedAt: 0.5 },
    { submittedAt: "now" }, { submittedAt: 9007199254740992 }, { submittedAt: null },
  ];
  for (const patch of bad) await assertFails(setDoc(doc(db, "job_quotes", `q17_shape_${counter++}`), pendingQuoteSubmission(patch)));
});

// FULL-039: all SDK actors, including document reviewers, must use authoritative workflows.
// Real rules cases, not the SOURCE contracts in functions/test. SDK-disabled controls do not
// prove a callable's authorization, legal erasure, training programme or audit atomicity.
test("FULL-039: KYC and training creation cannot bypass server intake or certify a prerequisite", async () => {
  await env.withSecurityRulesDisabled(async context => {
    for (const uid of [OWNER, STRANGER, ADMIN]) for (const name of ["worker_kyc", "worker_training"]) {
      await deleteDoc(doc(context.firestore(), name, uid));
    }
  });
  for (const [uid, claims] of [[OWNER, freshAuth()], [STRANGER, freshAuth()], ...providerRoleClaims.map(claims => [ADMIN, { ...freshAuth(), ...claims }])]) {
    for (const name of ["worker_kyc", "worker_training"]) {
      for (const payload of name === "worker_kyc"
        ? [{ workerId: uid, kycStatus: "PENDING", submissionTimestamp: 1, photos: [] }, { workerId: uid, status: "APPROVED" }]
        : [{ userId: uid, status: "IN_PROGRESS" }, { userId: uid, status: "COMPLETED" }]) {
        await assertFails(setDoc(doc(as(uid, claims), name, uid), payload));
      }
    }
  }
});

test("FULL-039: fresh owners, strangers and admin clients cannot rewrite or erase identity decisions", async () => {
  for (const name of ["worker_kyc", "worker_training"]) {
    const target = doc(as(OWNER, freshAuth()), name, OWNER);
    await assertSucceeds(getDoc(target));
    await assertSucceeds(getDoc(doc(as(ADMIN, adminAuth()), name, OWNER)));
    await assertFails(getDoc(doc(as(STRANGER, freshAuth()), name, OWNER)));
    for (const [uid, claims] of [[OWNER, freshAuth()], [STRANGER, freshAuth()], ...providerRoleClaims.map(claims => [ADMIN, { ...freshAuth(), ...claims }])]) {
      const ref = doc(as(uid, claims), name, OWNER);
      await assertFails(updateDoc(ref, { status: name === "worker_kyc" ? "APPROVED" : "COMPLETED", reviewedBy: uid }));
      await assertFails(updateDoc(ref, { status: "PENDING", photos: {} }));
      await assertFails(setDoc(ref, { status: "PENDING" }));
      await assertFails(deleteDoc(ref));
    }
  }
});

test("FULL-039: rules narrowing preserves server SDK creation, correction, review and erasure", async () => {
  await env.withSecurityRulesDisabled(async context => {
    for (const name of ["worker_kyc", "worker_training"]) {
      const ref = doc(context.firestore(), name, "server_identity_control");
      await assertSucceeds(setDoc(ref, { status: "PENDING" }));
      await assertSucceeds(updateDoc(ref, { status: "NEEDS_CORRECTION" }));
      await assertSucceeds(updateDoc(ref, { status: name === "worker_kyc" ? "APPROVED" : "COMPLETED" }));
      await assertSucceeds(deleteDoc(ref));
    }
  });
});

// FULL-039: an unused nested verification bucket is not an unaudited admin decision store.
test("FULL-039: no SDK actor can create, replace, rewrite or erase nested verification claims", async () => {
  const clients = [anon(), as(OWNER, freshAuth()), as(STRANGER, freshAuth()),
    ...providerRoleClaims.map(claims => as(ADMIN, { ...freshAuth(), ...claims }))];
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "users", OWNER, "verification", "existing"), {
      status: "PENDING", nationalIdNumber: "synthetic-identity", reviewedBy: "server_control",
    });
  });
  for (const db of clients) {
    await assertFails(setDoc(doc(db, "users", OWNER, "verification", "new"), { status: "APPROVED" }));
    const ref = doc(db, "users", OWNER, "verification", "existing");
    await assertFails(updateDoc(ref, { status: "APPROVED", reviewedBy: "client" }));
    await assertFails(setDoc(ref, { status: "REJECTED" }));
    await assertFails(deleteDoc(ref));
  }
  await env.withSecurityRulesDisabled(async context => {
    const snap = await getDoc(doc(context.firestore(), "users", OWNER, "verification", "existing"));
    assert.deepEqual(snap.data(), { status: "PENDING", nationalIdNumber: "synthetic-identity", reviewedBy: "server_control" });
  });
});

test("FULL-039: nested verification keeps owner and identity-reviewer reads without a client writer", async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "users", OWNER, "verification", "existing"), { status: "PENDING" });
  });
  const target = db => doc(db, "users", OWNER, "verification", "existing");
  await assertSucceeds(getDoc(target(as(OWNER, freshAuth()))));
  await assertSucceeds(getDoc(target(as(ADMIN, adminAuth()))));
  // Empty roles is the documented legacy full-admin shape, identical to an absent claim.
  // This is read compatibility only: the preceding test denies every SDK mutation for both.
  await assertSucceeds(getDoc(target(as(ADMIN, roleAuth()))));
  for (const role of ["super_admin", "verification_officer"]) {
    await assertSucceeds(getDoc(target(as(ADMIN, roleAuth(role)))));
  }
  for (const db of [anon(), as(STRANGER, freshAuth()), ...[
    "dispute_investigator", "payment_administrator", "safety_officer", "support_officer", "read_only_auditor",
    "operations_manager",
  ].map(role => as(ADMIN, roleAuth(role))), ...[
    "verification_officer", 42, {}, ["unknown_role"],
  ].map(adminRoles => as(ADMIN, { ...adminAuth(), adminRoles }))]) await assertFails(getDoc(target(db)));
  // Bypass control only: not proof of an implemented nested verification workflow or legal erasure.
  await env.withSecurityRulesDisabled(async context => {
    const ref = target(context.firestore());
    await assertSucceeds(updateDoc(ref, { status: "APPROVED" }));
    await assertSucceeds(deleteDoc(ref));
  });
});


test("a job participant cannot prepopulate server SOS dispatch evidence", async () => {
  for (const extra of [{dispatch:{attemptedAt:1,status:"SENT"}}, {dispatch:{}}]) {
    await assertFails(setDoc(doc(as(WORKER), "sosIncidents", "sos_forged_evidence"), {
      postedByUid:OWNER,jobOwnerUid:OWNER,jobId:JOB_LIVE,status:"ACTIVE",...extra,
    }));
  }
});

test("a forged historical SOS owner field cannot grant another household read access", async () => {
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(),"sosIncidents","sos_bad_owner"), {
      postedByUid:STRANGER,jobOwnerUid:STRANGER,jobId:JOB_LIVE,status:"ACTIVE",
    });
  });
  await assertFails(getDoc(doc(as(STRANGER),"sosIncidents","sos_bad_owner")));
  await assertSucceeds(getDoc(doc(as(OWNER),"sosIncidents","sos_bad_owner")));
});
