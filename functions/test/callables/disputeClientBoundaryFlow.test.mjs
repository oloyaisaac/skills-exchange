import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
const OWNER = { auth: { uid: "owner", token: {} } };
const WORKER = { auth: { uid: "worker", token: {} } };
const request = { jobId: "job", category: "quality", description: "The agreed work was not completed properly." };
async function fixture(jobFields = {}) {
  const store = new FakeFirestore({ jobs: { job: { postedByUid: "owner", assignedProviderUid: "worker", status: "ACCEPTED_FUNDED", ...jobFields } } });
  const { lib } = await loadBackendWithFakeFirestore(store);
  return { store, file: (data = request, context = OWNER) => lib.fileDispute.run(data, context) };
}

test("FULL-040: filing receipt binds the job and both server-derived parties", async () => {
  const { store, file } = await fixture();
  const result = await file();
  assert.equal(result.jobId, "job");
  assert.equal(result.reportedBy, "owner");
  assert.equal(result.reportedUserId, "worker");
  assert.equal(result.status, "AWAITING_RESPONSE");
  const record = store.rows("disputes").get(result.disputeId);
  assert.equal(record.responseDeadline, result.responseDeadline);
  assert.equal(record.jobId, record.jobRef, "workflow job binding is additive to the live query key");
  assert.equal(record.reportedBy, record.raisedBy, "workflow filer is additive to the live rule key");
  assert.equal(record.reportedUserId, record.respondentUid, "workflow respondent is additive to the live party key");
  assert.ok(Number.isSafeInteger(result.responseDeadline) && result.responseDeadline > Date.now());
});

test("REM-144: a dispute reference is atomically stored, returned and included in the respondent notice", async () => {
  const { store, file } = await fixture();
  const result = await file();
  assert.match(result.reference, /^DSP-\d{6}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{3,}$/);
  const record = store.rows("disputes").get(result.disputeId);
  assert.equal(record.reference, result.reference);
  assert.equal(record.jobRef, record.jobId, "the reference addition must not replace live/migration aliases");
  assert.equal(record.raisedBy, record.reportedBy);
  assert.equal(record.respondentUid, record.reportedUserId);
  const sequenceRows = [...store.rows("case_reference_sequences").values()];
  assert.equal(sequenceRows.length, 1);
  assert.equal(sequenceRows[0].lastSequence, 1);
  const notification = [...store.rows("notifications").values()][0];
  assert.equal(notification.reference, result.reference);
  assert.match(notification.body, new RegExp(result.reference));
});

test("REM-144: concurrent filings allocate different references from the shared transactional sequence", async () => {
  const store = new FakeFirestore({ jobs: {
    job_1: { postedByUid: "owner_1", assignedProviderUid: "worker_1", status: "ACCEPTED_FUNDED" },
    job_2: { postedByUid: "owner_2", assignedProviderUid: "worker_2", status: "ACCEPTED_FUNDED" },
  } });
  const { lib } = await loadBackendWithFakeFirestore(store);
  const firstRequest = { ...request, jobId: "job_1" };
  const secondRequest = { ...request, jobId: "job_2" };
  const [first, second] = await Promise.all([
    lib.fileDispute.run(firstRequest, { auth: { uid: "owner_1", token: {} } }),
    lib.fileDispute.run(secondRequest, { auth: { uid: "owner_2", token: {} } }),
  ]);
  assert.notEqual(first.reference, second.reference);
  assert.equal(new Set([first.reference, second.reference]).size, 2);
  assert.equal([...store.rows("case_reference_sequences").values()][0].lastSequence, 2);
});

test("INT-008: the filing duplicate guard recognizes legacy ESCALATED disputes", async () => {
  const { store, file } = await fixture();
  await store.collection("disputes").doc("legacy-appeal").set({
    jobId: "job",
    reportedBy: "owner",
    reportedUserId: "worker",
    status: "ESCALATED",
  });
  await assert.rejects(file(), error => error.code === "already-exists");
  assert.equal(store.rows("disputes").size, 1, "the legacy dispute remains unchanged");
});

test("FULL-040: selector and authority injection are rejected before any business read", async () => {
  const { store, file } = await fixture();
  for (const data of [null, [], "invalid", { ...request, status: "RESOLVED" }, { ...request, reportedBy: "worker" },
    { ...request, reportedUserId: "stranger" }, { ...request, evidence: [] }, { ...request, jobId: 1 },
    { ...request, jobId: "job/nested/other" }, { ...request, jobId: ".." }, { ...request, jobId: " job" },
    { ...request, jobId: "x".repeat(129) }, { ...request, category: true }, { ...request, description: [] }]) {
    await assert.rejects(file(data), e => e.code === "invalid-argument");
  }
  assert.equal(store.reads.length, 0);
  assert.equal(store.writes.length, 0);
});

test("FULL-040: unauthorized and unrelated actors cannot create a dispute", async () => {
  const { store, file } = await fixture();
  await assert.rejects(file(request, {}), e => e.code === "unauthenticated");
  assert.equal(store.reads.length, 0);
  await assert.rejects(file(request, { auth: { uid: "stranger", token: {} } }), e => e.code === "permission-denied");
  assert.equal(store.rows("disputes").size, 0);
  assert.equal(store.writes.length, 0);
});

test("FULL-040: a competing filing committed before our commit leaves one record and respondent notice", async () => {
  const { store, file } = await fixture();
  // Fake commit application is not a real serializable scheduler. Force the competing commit
  // while our callback is suspended; the real emulator suite separately tests parallel callers.
  const run = store.runTransaction.bind(store);
  let competed = false;
  store.runTransaction = fn => run(async tx => {
    const result = await fn(tx);
    if (!competed) { competed = true; await file(); }
    return result;
  });
  await assert.rejects(file(), e => e.code === "already-exists");
  assert.equal(competed, true);
  assert.equal(store.rows("disputes").size, 1);
  assert.equal(store.rows("notifications").size, 1);
});

test("FULL-040: interruption before filing commit leaves no local-equivalent receipt or record", async () => {
  const { store, file } = await fixture();
  store.runTransaction = async () => { throw Error("filing commit interrupted"); };
  await assert.rejects(file(), /filing commit interrupted/);
  assert.equal(store.rows("disputes").size, 0);
  assert.equal(store.rows("dispute_filing_locks").size, 0);
  assert.equal(store.rows("notifications").size, 0);
});

test("FULL-040: lost filing response may leave a dispute and must not be interpreted as nothing recorded", async () => {
  const { store, file } = await fixture();
  const run = store.runTransaction.bind(store);
  let first = true;
  store.runTransaction = async fn => { const result = await run(fn); if (first) { first = false; throw Error("filing response lost"); } return result; };
  await assert.rejects(file(), /filing response lost/);
  assert.equal(store.rows("disputes").size, 1);
  await assert.rejects(file(), e => e.code === "already-exists");
  assert.equal(store.rows("disputes").size, 1);
});

test("FULL-040: a party change before transaction commit cannot create an obsolete dispute", async () => {
  const { store, file } = await fixture();
  const run = store.runTransaction.bind(store);
  let first = true;
  store.runTransaction = fn => run(async tx => {
    const result = await fn(tx);
    if (first) { first = false; await store.collection("jobs").doc("job").update({ assignedProviderUid: "replacement" }); }
    return result;
  });
  await assert.rejects(file(), e => e.code === "failed-precondition");
  assert.equal(store.rows("disputes").size, 0);
  assert.equal(store.rows("dispute_filing_locks").size, 0);
});

test("FULL-040: a worker filing receives the canonical owner as respondent", async () => {
  const { file } = await fixture();
  const result = await file(request, WORKER);
  assert.equal(result.reportedBy, "worker");
  assert.equal(result.reportedUserId, "owner");
});

test("FULL-040: malformed stored job parties cannot be coerced into a respondent receipt", async () => {
  for (const jobFields of [{ postedByUid: true }, { assignedProviderUid: true },
    { assignedProviderUid: 42 }, { assignedProviderUid: " worker" },
    { assignedProviderUid: "worker/nested" }, { assignedProviderUid: "" }]) {
    const { store, file } = await fixture(jobFields);
    await assert.rejects(file(), e => e.code === "failed-precondition");
    assert.equal(store.writes.length, 0);
  }
});

const root = new URL("../../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
test("REM-144 guard: registered customer case kinds all use the shared reference format", () => {
  const references = read("functions/src/caseReference.ts");
  const bugReports = read("functions/src/bugReporting.ts");
  const workflow = read("functions/src/disputeWorkflow.ts");
  const backend = read("functions/src/index.ts");
  const appReceipt = read("app/src/main/java/com/example/data/remote/DisputeFilingReceipt.kt");
  const appAdminSheet = read("app/src/main/java/com/example/ui/components/AdminDisputeArbitrationSheet.kt");

  assert.match(references, /CASE_REFERENCE_KINDS = \["BUG_REPORT", "IMPROVEMENT_SUGGESTION", "DISPUTE", "SUPPORT_TICKET"\] as const/);
  assert.match(references, /Record<CaseReferenceKind, CaseReferenceRule>/);
  assert.match(references, /BUG_REPORT: \{ kind: "CATEGORY_PREFIX" \}/);
  assert.match(references, /IMPROVEMENT_SUGGESTION: \{ kind: "FIXED_PREFIX", prefix: "IDE" \}/);
  assert.match(references, /DISPUTE: \{ kind: "FIXED_PREFIX", prefix: "DSP" \}/);
  assert.doesNotMatch(references, /BUG_REPORT:\s*null/);
  assert.match(bugReports, /makeCaseReferenceFor\("BUG_REPORT", now, sequence, category\)/);
  assert.match(bugReports, /makeCaseReferenceFor\("IMPROVEMENT_SUGGESTION", now, sequence\)/);
  assert.match(workflow, /reference\?: string/);
  assert.match(backend, /makeCaseReferenceFor\("DISPUTE", record\.submittedAt, nextSequence\)/);
  assert.match(backend, /reference: publicReference/);
  assert.match(backend, /where\("reference", "==", reference\)/);
  assert.match(appReceipt, /referencePattern = Regex\("\^DSP-/);
  assert.match(appAdminSheet, /admindispute_reference_search/);
});
test("FULL-040 source contract: disputes are server-only for every direct client mutation", () => {
  const rules = read("firestore.rules");
  const block = rules.slice(rules.indexOf("match /disputes/{disputeId}"), rules.indexOf("// PHASE 4 / §11: the digital job agreement"));
  assert.match(block, /allow create, update, delete:\s*if false;/);
  assert.ok(!block.includes("validLegacyDisputeCreate"));
});

test("FULL-040 source contract: legacy mirrors and queue replay cannot fabricate a filing", () => {
  const service = read("app/src/main/java/com/example/data/remote/FirebaseService.kt");
  const mirror = service.slice(service.indexOf("    suspend fun syncDisputeToFirestore("), service.indexOf("    suspend fun syncSosIncidentToFirestore("));
  assert.ok(mirror.startsWith("    suspend fun syncDisputeToFirestore(dispute: DisputeEntity): Boolean {\n        return false\n    }"));
  assert.ok(!service.includes('db.collection("disputes")'));
  const repo = read("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt");
  const legacyMirror = repo.slice(repo.indexOf("// FULL-040: a legacy mirror"), repo.indexOf("// 4. Anything else"));
  assert.match(legacyMirror, /updateActionStatus\(\s*action\.id,\s*"FAILED",\s*action\.retryCount,\s*"MANUAL_RECONCILIATION_REQUIRED"\s*\)/);
  assert.ok(!repo.includes("syncDispute(dispute)"));
  assert.ok(!repo.includes("enqueueDisputeMirrorRetry"));
  assert.ok(!repo.includes("db.disputeDao().updateDisputeStatus("));
});

test("FULL-040 source contract: live ViewModel filing is server-first without local status or notification fabrication", () => {
  const source = read("app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt");
  const vm = source.slice(source.indexOf("    fun submitDispute("), source.indexOf("    fun resetDisputeSubmissionState("));
  assert.ok(vm.includes("repository.fileDispute("));
  for (const forbidden of ["DisputeEntity(", "createDisputeWithRetry", "repository.createNotification", "repository.updateJobStatus", "repository.getDisputeForJob"]) assert.ok(!vm.includes(forbidden), forbidden);
  assert.ok(vm.includes("is com.example.data.remote.DisputeFiledResult.Filed"));
  assert.ok(vm.includes("evidenceUrls.isNotEmpty()"));
  assert.ok(vm.includes("if (generation != disputeSubmissionGeneration) return@launch"));
  assert.ok(source.includes("fun resetDisputeSubmissionState() {\n        disputeSubmissionGeneration++"));
});

test("FULL-040 source contract: bound receipt and uncertain response precede local projection", () => {
  const service = read("app/src/main/java/com/example/data/remote/FirebaseService.kt");
  assert.ok(service.includes("DisputeFilingReceipt.fromPayload(result.data, jobId, ownerUid)"));
  assert.ok(!service.includes("The dispute could not be filed. Nothing was recorded."));
  const repo = read("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt");
  const filing = repo.slice(repo.indexOf("    suspend fun fileDispute("), repo.indexOf("    suspend fun updateDisputeStatus("));
  assert.ok(filing.indexOf("firebaseService.fileDispute") < filing.indexOf("insertDisputeIfAbsent"));
  assert.ok(filing.includes("reportedBy = outcome.reportedBy"));
  assert.ok(filing.includes("reportedUserId = outcome.reportedUserId"));
  assert.ok(filing.includes("catch (cancelled:"));
});

test("REM-144 public dispute-reference labels exist in English and Swahili resources", () => {
  const english = read("app/src/main/res/values/strings.xml");
  const swahili = read("app/src/main/res/values-sw/strings.xml");
  const value = (xml, key) => {
    const match = xml.match(new RegExp(`<string name=\"${key}\">([^<]*)<\\/string>`));
    return match?.[1]?.replaceAll("&amp;", "&") ?? null;
  };

  assert.equal(value(english, "escrow_dispute_reference_value"), "Reference: %1$s");
  assert.equal(value(swahili, "escrow_dispute_reference_value"), "Namba ya rejea: %1$s");
  assert.equal(value(english, "admindispute_reference_label"), "Reference");
  assert.equal(value(swahili, "admindispute_reference_label"), "Namba ya rejea");
  assert.equal(value(english, "admindispute_reference_search"), "Search by dispute reference");
  assert.equal(value(swahili, "admindispute_reference_search"), "Tafuta kwa namba ya rejea ya mgogoro");
  assert.equal(value(english, "admindispute_reference_value"), "Reference: %1$s");
  assert.equal(value(swahili, "admindispute_reference_value"), "Namba ya rejea: %1$s");
});
