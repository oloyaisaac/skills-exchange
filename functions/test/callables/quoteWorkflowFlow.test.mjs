import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
import { buildEnforcementState } from "../../lib/enforcement.js";
import { AGE_POLICY_VERSION } from "../../lib/ageEligibility.js";
import { blockIdFor } from "../../lib/blocking.js";
import { computeQuote, validateStoredQuote } from "../../lib/pricing.js";
const auth = uid => ({ auth: { uid, token: {} } });
const adult = { adultConfirmed: true, ageConfirmedAt: 1, agePolicyVersion: AGE_POLICY_VERSION };
const proposal = extra => ({ jobId: "job", proposedRate: 25000, proposedHours: 2, notes: "Labour only", ...extra });
const shown = quote => Object.fromEntries(["id", "jobId", "workerId", "workerName", "proposedRate", "proposedHours", "totalQuoteMinor", "notes", "submittedAt"].map(k => [k, quote[k]]));
async function fixture(extra = {}) {
  const history = Object.entries(extra.enforcement_records ?? {}).map(([enforcementRef, data]) => ({
    ...data,
    enforcementRef,
  }));
  const stateFor = uid => buildEnforcementState(history.filter(record => record.targetUid === uid), uid, 1);
  const store = new FakeFirestore({ users: { owner: { ...adult, fullName: "Owner" }, worker: { ...adult, fullName: "Worker" }, other: { ...adult, fullName: "Other" } },
    "users/owner/enforcement": { current: stateFor("owner") },
    "users/worker/enforcement": { current: stateFor("worker") },
    "users/other/enforcement": { current: stateFor("other") },
    providers: { worker: { isActivated: true }, other: { isActivated: true } },
    worker_kyc: { worker: { status: "APPROVED" }, other: { status: "APPROVED" } },
    jobs: { job: { postedByUid: "owner", status: "REQUESTED", escrowStatus: "QUOTE_PENDING", category: "Cleaning", title: "Clean", laborTotal: 1 } }, ...extra });
  const { lib } = await loadBackendWithFakeFirestore(store);
  const submit = (data = proposal(), uid = "worker") => lib.submitQuote.run(data, auth(uid));
  const decide = (quote, accept = true, uid = "owner", terms = shown(quote)) => lib.respondToQuote.run({ jobId: "job", quoteId: quote.id, accept, shownTerms: terms }, auth(uid));
  const get = (data = { jobId: "job" }, uid = "owner") => lib.getQuoteState.run(data, auth(uid));
  return { store, lib, submit, decide, get };
}
const row = (store, collection, id) => store.collections.get(collection)?.get(id);
const refused = e => ["failed-precondition", "not-found", "invalid-argument"].includes(e.code);
function injectAfterTransactionBody(store, change) {
  const original = store.runTransaction.bind(store);
  let injected = false;
  store.runTransaction = callback => original(async transaction => {
    const result = await callback(transaction);
    if (!injected) {
      injected = true;
      await change();
    }
    return result;
  });
  return () => injected;
}
async function seedSafetyJob(store) {
  await store.collection("jobs").doc("safety-job").set({
    postedByUid: "owner", assignedProviderUid: "worker", status: "IN_PROGRESS",
  });
}
async function reportWorkerRestriction(lib) {
  return lib.reportIncident.run({
    type: "assault_or_threat", severity: "HIGH",
    narrative: "The worker threatened me during the visit and would not leave when asked.",
    subjectUid: "worker", jobId: "safety-job",
  }, auth("owner"));
}

test("FULL-021 quotes: all three callables require auth before data reads", async () => {
  const { store, lib } = await fixture();
  for (const name of ["submitQuote", "respondToQuote", "getQuoteState"]) await assert.rejects(lib[name].run({}, {}), e => e.code === "unauthenticated");
  assert.equal(store.reads.length, 0); assert.equal(store.writes.length, 0);
});

test("FULL-021 quotes: proposal cannot impersonate or pre-seed money/assignment/status", async () => {
  const { submit, store } = await fixture();
  for (const extra of [{ workerId: "other" }, { workerName: "Fake" }, { status: "ACCEPTED" }, { totalQuoteMinor: 1 },
    { pricingPolicyVersion: "attacker-selected" }, { pricingCommissionBps: 0 },
    { assignedProviderUid: "worker" }, { proposedRate: "100" }, { proposedHours: true }, { proposedRate: 0 },
    { proposedRate: NaN }, { proposedRate: 1e100 }, { proposedHours: -1 }, { proposedRate: 1.125, proposedHours: 1 },
    { proposedRate: 0.1, proposedHours: 0.2 }, { notes: "x".repeat(501) }, { notes: null }, { jobId: "../job" }]) {
    await assert.rejects(submit(proposal(extra)), refused);
  }
  assert.equal(store.writes.length, 0);
});

test("A1 / FULL-021: canonical KYC authorizes quotes without a provider catalogue mirror", async () => {
  const { submit, store, get } = await fixture();
  assert.equal(row(store, "providers", "worker").kycStatus, undefined);
  assert.equal(row(store, "worker_kyc", "worker").status, "APPROVED");
  const first = await submit(proposal({ proposedRate: 12.5, proposedHours: 2 }));
  assert.equal(first.quote.totalQuoteMinor, 2500); assert.equal(first.quote.workerName, "Worker");
  assert.equal(first.job.status, "QUOTED"); assert.equal(first.alreadySubmitted, false);
  const writes = store.writes.length;
  const retry = await submit(proposal({ proposedRate: 12.5, proposedHours: 2 }));
  assert.deepEqual(retry.quote, first.quote); assert.equal(retry.alreadySubmitted, true); assert.equal(store.writes.length, writes);
  const read = await get(); assert.deepEqual(read.quotes, [first.quote]);
  await assert.rejects(submit(proposal({ notes: "Changed" })), refused);
  assert.equal(store.writes.length, writes);
});

test("FULL-021 quotes: exact acceptance atomically commits approved fee snapshot, identity and unfunded state", async () => {
  const { submit, decide, store, get, lib } = await fixture();
  const { quote } = await submit(); const accepted = await decide(quote);
  const job = row(store, "jobs", "job");
  assert.equal(accepted.quote.status, "ACCEPTED"); assert.equal(job.acceptedQuoteId, quote.id);
  assert.equal(job.assignedProviderUid, "worker"); assert.equal(job.status, "QUOTE_ACCEPTED");
  assert.equal(job.escrowStatus, "QUOTE_PENDING"); assert.equal(job.laborTotal, 50000);
  assert.equal(job.customerTotalUgx, 50000); assert.equal(job.grandTotal, 50000); assert.equal(job.platformFee, 0);
  assert.equal(job.platformFeeUgx, 5000); assert.equal(job.workerNetEarningsUgx, 45000);
  assert.equal(job.pricingPolicyVersion, "worker-deducted-v1");
  assert.equal(job.pricingSnapshotSource, "job-quote-accepted");
  const writes = store.writes.length;
  assert.equal((await decide(quote)).alreadyDecided, true); assert.equal(store.writes.length, writes);
  const remote = await get({}, "worker"); assert.equal(remote.jobs[0].assignedProviderUid, "worker");
  assert.equal(remote.jobs[0].customerTotalUgx, 50000);
  assert.deepEqual((await get()).quotes, [accepted.quote]);
  // A lost submission response after acceptance still returns the original identity, never a new bid.
  assert.equal((await submit()).quote.id, quote.id); assert.equal(store.writes.length, writes);

  // A later unrelated update to an already-accepted legacy job is not a new acceptance event. It must
  // not stamp today's policy or rewrite that job's historical customer fee/total.
  const legacyRef = store.collection("jobs").doc("legacy");
  const legacyJob = {
    ...computeQuote(100_000, 20_000),
    status: "ACCEPTED",
    escrowStatus: "QUOTE_PENDING",
    pricingPolicyVersion: null,
    postedByUid: "legacy-owner",
  };
  await legacyRef.set(legacyJob);
  const beforeLegacyEdit = await legacyRef.get();
  await legacyRef.update({ title: "Updated legacy metadata" });
  const afterLegacyEdit = await legacyRef.get();
  await lib.onJobPricedByQuote.run(
    { before: beforeLegacyEdit, after: afterLegacyEdit },
    { params: { jobId: "legacy" } },
  );
  const preservedLegacy = (await legacyRef.get()).data();
  assert.equal(preservedLegacy.pricingPolicyVersion, null);
  assert.equal(preservedLegacy.platformFee, 10_000);
  assert.equal(preservedLegacy.grandTotal, 130_000);
  for (const field of ["pricingSnapshotVersion", "pricingSnapshotSource", "customerTotalUgx", "commissionUgx",
    "maintenanceUgx", "platformFeeUgx", "workerNetEarningsUgx", "pricingCommissionBps", "pricingMaintenanceBps"]) {
    assert.equal(preservedLegacy[field], undefined, `unrelated updates must not create ${field}`);
  }
  assert.equal(validateStoredQuote(preservedLegacy).ok, true);

  // A transition into acceptance is the eligible boundary: new work is stamped once by the server.
  const newJobRef = store.collection("jobs").doc("newly-accepted");
  await newJobRef.set({
    status: "QUOTED",
    escrowStatus: "QUOTE_PENDING",
    laborTotal: 100_000,
    materialsSubtotal: 20_000,
    grandTotal: 120_000,
    budget: 120_000,
  });
  const beforeAcceptance = await newJobRef.get();
  await newJobRef.update({ status: "ACCEPTED" });
  const afterAcceptance = await newJobRef.get();
  await lib.onJobPricedByQuote.run(
    { before: beforeAcceptance, after: afterAcceptance },
    { params: { jobId: "newly-accepted" } },
  );
  const stampedNewJob = (await newJobRef.get()).data();
  assert.equal(stampedNewJob.pricingPolicyVersion, "worker-deducted-v1");
  assert.equal(stampedNewJob.pricingSnapshotVersion, "worker-deducted-v1");
  assert.equal(stampedNewJob.pricingSnapshotSource, "job-quote-accepted");
  assert.equal(stampedNewJob.platformFeeUgx, 10_000);
  assert.equal(stampedNewJob.commissionUgx, 5_000);
  assert.equal(stampedNewJob.maintenanceUgx, 5_000);
  assert.equal(stampedNewJob.additionalChargesUgx, 0);
  assert.equal(stampedNewJob.customerTotalUgx, stampedNewJob.laborTotal + stampedNewJob.materialsSubtotal + stampedNewJob.additionalChargesUgx);
  assert.equal(stampedNewJob.customerTotalUgx - stampedNewJob.platformFeeUgx, stampedNewJob.workerNetEarningsUgx);
  assert.equal(stampedNewJob.workerNetEarningsUgx, 110_000);

  // The server callable and the legacy QUOTED -> ACCEPTED handler must write the same policy snapshot
  // for the same accepted price. The handler is a migration/compatibility route; it may not derive a
  // different fee, omit a total component, or claim a different policy version.
  const equivalentRef = store.collection("jobs").doc("handler-equivalent");
  await equivalentRef.set({
    status: "QUOTED",
    escrowStatus: "QUOTE_PENDING",
    laborTotal: job.laborTotal,
    materialsSubtotal: job.materialsSubtotal,
    additionalChargesUgx: 0,
    grandTotal: job.customerTotalUgx,
    budget: job.customerTotalUgx,
    platformFee: 0,
  });
  const beforeEquivalent = await equivalentRef.get();
  await equivalentRef.update({ status: "ACCEPTED" });
  const afterEquivalent = await equivalentRef.get();
  const handlerEvent = { before: beforeEquivalent, after: afterEquivalent };
  const handlerContext = { params: { jobId: equivalentRef.id } };
  await lib.onJobPricedByQuote.run(handlerEvent, handlerContext);
  const handlerJob = (await equivalentRef.get()).data();
  const snapshotFields = ["laborTotal", "materialsSubtotal", "additionalChargesUgx", "customerTotalUgx",
    "commissionUgx", "maintenanceUgx", "platformFeeUgx", "workerNetEarningsUgx", "pricingPolicyVersion",
    "pricingCommissionBps", "pricingMaintenanceBps", "pricingSnapshotVersion", "pricingSnapshotSource"];
  assert.deepEqual(Object.fromEntries(snapshotFields.map(field => [field, handlerJob[field]])),
    Object.fromEntries(snapshotFields.map(field => [field, job[field]])));

  // Firestore trigger delivery is at-least-once. Replaying this exact event must not write a second snapshot.
  const firstSnapshot = { ...handlerJob };
  const writesAfterFirstDelivery = store.writes.length;
  await lib.onJobPricedByQuote.run(handlerEvent, handlerContext);
  assert.deepEqual((await equivalentRef.get()).data(), firstSnapshot);
  assert.equal(store.writes.length, writesAfterFirstDelivery);
});

test("FULL-023 quote acceptance refuses unsupported or malformed additional charges instead of erasing them", async () => {
  for (const additionalChargesUgx of [5_000, null, "0", -1, 0.5]) {
    const { submit, decide, store } = await fixture();
    const { quote } = await submit();
    row(store, "jobs", "job").additionalChargesUgx = additionalChargesUgx;
    const writes = store.writes.length;

    await assert.rejects(
      decide(quote),
      error => error.code === "failed-precondition" && /additional charges/i.test(error.message),
      `additionalChargesUgx=${String(additionalChargesUgx)} must not be silently replaced with zero`,
    );
    assert.equal(store.writes.length, writes, "a refused price must not change the job or quote decision");
    assert.equal(row(store, "jobs", "job").additionalChargesUgx, additionalChargesUgx);
    assert.equal(row(store, "job_quotes", quote.id).status, "PENDING");
  }

  const zero = await fixture();
  const { quote } = await zero.submit();
  row(zero.store, "jobs", "job").additionalChargesUgx = 0;
  const accepted = await zero.decide(quote);
  assert.equal(accepted.quote.status, "ACCEPTED");
  assert.equal(row(zero.store, "jobs", "job").additionalChargesUgx, 0);
});

test("FULL-021 quotes: every displayed term, parent and owner are checked before acceptance", async () => {
  const { submit, decide, store, lib } = await fixture(); const { quote } = await submit();
  const writes = store.writes.length;
  for (const [key, value] of Object.entries(shown(quote))) {
    await assert.rejects(decide(quote, true, "owner", { ...shown(quote), [key]: typeof value === "number" ? value + 1 : `${value}changed` }), refused);
  }
  await assert.rejects(decide(quote, true, "worker"), refused);
  await assert.rejects(decide(quote, true, "other"), refused);
  await assert.rejects(lib.respondToQuote.run({ jobId: "job", quoteId: quote.id, accept: true }, auth("owner")), refused);
  await assert.rejects(lib.respondToQuote.run({ jobId: "job", quoteId: quote.id, accept: "true", shownTerms: shown(quote) }, auth("owner")), refused);
  await assert.rejects(lib.respondToQuote.run({ jobId: "job", quoteId: quote.id, accept: true,
    shownTerms: shown(quote), pricingPolicyVersion: "attacker-selected" }, auth("owner")), refused);
  assert.equal(store.writes.length, writes); assert.equal(row(store, "jobs", "job").status, "QUOTED");

  // A legacy direct-client PENDING proposal has no server workflow receipt. It can never be upgraded
  // into an authoritative assignment by forging the displayed terms or calling the decision endpoint.
  const legacyProposal = {
    id: "client-created-legacy", jobId: "job", workerId: "worker", workerName: "Worker",
    proposedRate: 25_000, proposedHours: 2, totalQuoteMinor: 5_000_000,
    notes: "Legacy pending proposal", submittedAt: Date.now(), status: "PENDING", respondedAt: 0,
  };
  await store.collection("job_quotes").doc(legacyProposal.id).set(legacyProposal);
  const beforeLegacyDecision = { ...row(store, "jobs", "job") };
  const writesBeforeLegacyDecision = store.writes.length;
  await assert.rejects(decide(legacyProposal), refused);
  assert.deepEqual(row(store, "jobs", "job"), beforeLegacyDecision);
  assert.equal(row(store, "job_quotes", legacyProposal.id).status, "PENDING");
  assert.equal(store.writes.length, writesBeforeLegacyDecision);
});

test("FULL-021 quotes: account, activation, KYC, enforcement, block and current moderation gates refuse submission", async () => {
  const now = Date.now();
  const variants = [
    { providers: { worker: { isActivated: false } } },
    { worker_kyc: {} },
    { worker_kyc: { worker: { status: "REJECTED", kycStatus: "APPROVED" } },
      providers: { worker: { isActivated: true, kycStatus: "APPROVED" } } },
    { users: {} },
    { users: { worker: { ...adult, fullName: "Worker", suspended: true } } },
    { users: { worker: { ...adult, fullName: "Worker", isRestricted: "false" } } },
    { providers: { worker: { isActivated: true, isSuspended: null } } },
    { providers: { worker: { isActivated: true, isRestricted: "false" } } },
    { blocked_users: { [blockIdFor("owner", "worker")]: { blockerUid: "owner", blockedUid: "worker" } } },
    { blocked_users: { [blockIdFor("worker", "owner")]: { blockerUid: "worker", blockedUid: "owner" } } },
    { enforcement_records: { "active-suspension": {
      targetUid: "worker", action: "SUSPENSION", policyRef: "SAFETY_INCIDENT", actorUid: "safety",
      issuedAt: now - 1_000, expiresAt: now + 60_000, appealable: true,
      revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
    } } },
    { "users/worker/enforcement": { current: {
      schemaVersion: 1, targetUid: "worker", revision: 2, permanentCapabilities: [],
      restrictionUntil: { accept_job: "tomorrow" },
    } } },
    { platform_config: { features: { pausedCapabilities: ["NEW_WORK"] } } },
  ];
  for (const extra of variants) {
    const { submit, store } = await fixture(extra); await assert.rejects(submit(), refused);
    assert.equal(row(store, "jobs", "job").status, "REQUESTED"); assert.equal(store.writes.length, 0);
  }
  const expiredAt = now - 60_000;
  const expired = await fixture({ enforcement_records: { "expired-suspension": {
    targetUid: "worker", action: "SUSPENSION", policyRef: "SAFETY_INCIDENT", actorUid: "safety",
    issuedAt: now - 120_000, expiresAt: expiredAt, appealable: true,
    revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
  } } });
  const { quote: afterExpiry } = await expired.submit();
  assert.equal((await expired.decide(afterExpiry)).quote.status, "ACCEPTED");
  assert.equal(row(expired.store, "enforcement_records", "expired-suspension").expiresAt, expiredAt,
    "an expired record stays historical and does not need to be rewritten");

  const unavailable = await fixture();
  const run = unavailable.store.runTransaction.bind(unavailable.store);
  unavailable.store.runTransaction = callback => run(transaction => callback({
    ...transaction,
    get: async reference => {
      if (reference.collectionPath === "users/worker/enforcement" && reference.id === "current") {
        throw new Error("injected quote enforcement aggregate failure");
      }
      return transaction.get(reference);
    },
  }));
  await assert.rejects(unavailable.submit(), /injected quote enforcement aggregate failure/);
  assert.equal(row(unavailable.store, "jobs", "job").status, "REQUESTED");
  assert.equal(unavailable.store.rows("job_quotes").size, 0);
  assert.equal(unavailable.store.writes.length, 0, "failed enforcement reads cannot create a quote");

  for (const patch of [{ postedByUid: "worker" }, { moderationStatus: "REFUSED" }, { isVisible: false }, { status: "COMPLETED" },
    { moneyMovementFrozen: true }, { timersSuspended: true }, { expiresAt: 1 }, { expiresAt: "unknown" },
    { assignedProviderUid: "other" }, { escrowStatus: "FUNDS_LOCKED_IN_ESCROW" }, { activeCollectionId: "pending" }, { escrowAmount: 50000 }]) {
    const { submit, store } = await fixture(); Object.assign(row(store, "jobs", "job"), patch);
    await assert.rejects(submit(), refused); assert.equal(store.writes.length, 0);
  }
});

test("A1 / FULL-021: current canonical KYC is rechecked before a quote is accepted", async () => {
  const { submit, decide, store } = await fixture();
  const { quote } = await submit();
  await store.collection("worker_kyc").doc("worker").update({ status: "REJECTED", kycStatus: "APPROVED" });
  const writes = store.writes.length;
  await assert.rejects(decide(quote), refused);
  assert.equal(store.writes.length, writes);
  assert.equal(row(store, "jobs", "job").status, "QUOTED");
  assert.equal(row(store, "job_quotes", quote.id).status, "PENDING");
});

test("FULL-021 quotes: licensing checked at submission and again at acceptance", async () => {
  const { submit, decide, store } = await fixture(); row(store, "jobs", "job").category = "Electrical";
  await assert.rejects(submit(), refused);
  await store.collection("trade_licences").doc("worker_Electrical").set({ trade: "Electrical", status: "APPROVED", expiresAt: 0 });
  const { quote } = await submit();
  await store.collection("trade_licences").doc("worker_Electrical").update({ expiresAt: 1 });
  await assert.rejects(decide(quote), refused); assert.equal(row(store, "jobs", "job").status, "QUOTED");
});

test("FULL-021 quotes: stale eligibility and hidden historic money/dispute/agreement evidence prevent repricing", async () => {
  for (const collection of ["momo_transactions", "payouts", "momo_payouts", "refunds", "disputes", "agreements", "materialAdvances", "escrow_ledger"]) {
    const { submit, decide, store } = await fixture(); const { quote } = await submit();
    await store.collection(collection).doc(collection === "agreements" ? "historical-noncanonical-agreement" : "old").set({ jobId: "job", status: "PENDING" });
    const writes = store.writes.length;
    await assert.rejects(decide(quote), refused); assert.equal(store.writes.length, writes);
    assert.equal(row(store, "jobs", "job").laborTotal, 1); assert.equal(row(store, "job_quotes", quote.id).status, "PENDING");
  }
  const { submit, decide, store } = await fixture(); const { quote } = await submit();
  await store.collection("providers").doc("worker").update({ isActivated: false });
  await assert.rejects(decide(quote), refused);

  const restricted = await fixture();
  const { quote: pending } = await restricted.submit();
  const restrictedAt = Date.now();
  const newSuspension = {
    enforcementRef: "new-suspension",
    targetUid: "worker", action: "SUSPENSION", policyRef: "SAFETY_INCIDENT", actorUid: "safety",
    issuedAt: restrictedAt - 1_000, expiresAt: restrictedAt + 60_000,
    appealable: true, revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
  };
  await restricted.store.collection("enforcement_records").doc("new-suspension").set(newSuspension);
  const priorState = row(restricted.store, "users/worker/enforcement", "current");
  const existingHistory = [...restricted.store.rows("enforcement_records")]
    .map(([enforcementRef, data]) => ({ ...data, enforcementRef }));
  await restricted.store.collection("users/worker/enforcement").doc("current").set(
    buildEnforcementState(existingHistory, "worker", priorState.revision + 1),
  );
  const writesBeforeRefusal = restricted.store.writes.length;
  await assert.rejects(
    restricted.decide(pending),
    error => error.code === "failed-precondition" && /account restriction/i.test(error.message),
  );
  assert.equal(row(restricted.store, "jobs", "job").status, "QUOTED");
  assert.equal(row(restricted.store, "job_quotes", pending.id).status, "PENDING");
  assert.equal(restricted.store.writes.length, writesBeforeRefusal, "the newly restricted worker cannot be assigned");

  const unavailable = await fixture();
  const { quote: awaitingDecision } = await unavailable.submit();
  const run = unavailable.store.runTransaction.bind(unavailable.store);
  unavailable.store.runTransaction = callback => run(transaction => callback({
    ...transaction,
    get: async reference => {
      if (reference.collectionPath === "users/worker/enforcement" && reference.id === "current") {
        throw new Error("injected acceptance enforcement aggregate failure");
      }
      return transaction.get(reference);
    },
  }));
  const writesBeforeFailure = unavailable.store.writes.length;
  await assert.rejects(unavailable.decide(awaitingDecision), /injected acceptance enforcement aggregate failure/);
  assert.equal(row(unavailable.store, "jobs", "job").status, "QUOTED");
  assert.equal(row(unavailable.store, "job_quotes", awaitingDecision.id).status, "PENDING");
  assert.equal(unavailable.store.writes.length, writesBeforeFailure, "lookup failure cannot commit an assignment or price");
});

test("SAFETY-003 / INT-013: incident-created restrictions fence quote submission and acceptance", async () => {
  for (const stage of ["submission", "acceptance"]) {
    const f = await fixture();
    await seedSafetyJob(f.store);
    const quote = stage === "acceptance" ? (await f.submit()).quote : null;
    const injected = injectAfterTransactionBody(f.store, () => reportWorkerRestriction(f.lib));

    await assert.rejects(
      stage === "submission" ? f.submit() : f.decide(quote),
      error => error.code === "failed-precondition" && /account restriction/i.test(error.message),
    );
    assert.equal(injected(), true);
    assert.equal([...f.store.rows("enforcement_records").values()].some(record => record.targetUid === "worker"), true);
    assert.equal(f.store.rows("safety_incidents").size, 1);
    assert.equal(row(f.store, "enforcement_fences", "worker")?.revision, 1);
    assert.ok(f.store.reads.some(read => read.doc === "enforcement_fences/worker"),
      "both quote write paths must read the shared fence inside their transaction");
    assert.equal(row(f.store, "jobs", "job").status, stage === "submission" ? "REQUESTED" : "QUOTED");
    assert.equal(f.store.rows("job_quotes").size, stage === "submission" ? 0 : 1);
    if (quote) assert.equal(row(f.store, "job_quotes", quote.id).status, "PENDING");
  }
});

test("FULL-021 quotes: a retained legacy hold blocks acceptance after proposal submission", async () => {
  for (const [collection, patch] of [
    ["users", { isSuspended: true }],
    ["providers", { isRestricted: null }],
  ]) {
    const f = await fixture();
    const { quote } = await f.submit();
    await f.store.collection(collection).doc("worker").update(patch);
    const writesBefore = f.store.writes.length;
    await assert.rejects(f.decide(quote), refused);
    assert.equal(row(f.store, "jobs", "job").status, "QUOTED");
    assert.equal(row(f.store, "job_quotes", quote.id).status, "PENDING");
    assert.equal(f.store.writes.length, writesBefore, "the hold prevents assignment, price and quote writes");
  }
});

test("FULL-021: quote decision write gate treats every retained user hold as fail-closed", async () => {
  for (const hold of [
    { suspended: true },
    { isSuspended: true },
    { isRestricted: true },
    { suspended: "false" },
    { isRestricted: null },
  ]) {
    const f = await fixture();
    const { quote } = await f.submit();
    await f.store.collection("users").doc("owner").update(hold);
    const writesBefore = f.store.writes.length;
    await assert.rejects(f.decide(quote), refused, JSON.stringify(hold));
    assert.equal(row(f.store, "jobs", "job").status, "QUOTED", JSON.stringify(hold));
    assert.equal(row(f.store, "job_quotes", quote.id).status, "PENDING", JSON.stringify(hold));
    assert.equal(f.store.writes.length, writesBefore, `the customer hold prevents writes: ${JSON.stringify(hold)}`);
  }
});

test("FULL-021 quotes: partial pricing snapshots and inconsistent stored proposal refuse, no repair", async () => {
  for (const change of [{ totalQuoteMinor: 1 }, { laborTotal: 2 }, { materialsSubtotal: 5 }, { workflowVersion: "legacy" }]) {
    const { submit, decide, store } = await fixture(); const { quote } = await submit();
    await store.collection("job_quotes").doc(quote.id).update(change);
    await assert.rejects(decide({ ...quote, ...change }), refused);
    assert.equal(row(store, "jobs", "job").status, "QUOTED");
  }
  const { submit, decide, store } = await fixture(); const { quote } = await submit();
  row(store, "jobs", "job").commissionUgx = 0;
  await assert.rejects(decide(quote), refused);
  delete row(store, "jobs", "job").commissionUgx;
  row(store, "jobs", "job").materialsSubtotal = 1000;
  await assert.rejects(decide(quote), refused);
  row(store, "jobs", "job").materialsSubtotal = 0;
  row(store, "jobs", "job").escrowAmount = 10000;
  await assert.rejects(decide(quote), refused, "stale QUOTE_PENDING cannot erase positive escrow evidence");
  row(store, "jobs", "job").escrowAmount = 0;
  await decide(quote);
  row(store, "jobs", "job").customerTotalUgx = 1;
  await assert.rejects(decide(quote), refused, "a retry must not claim consistent state after pricing corruption");
});

test("FULL-021 quotes: rejection is exact-retry safe and can never turn into acceptance", async () => {
  const { submit, decide, store } = await fixture(); const { quote } = await submit();
  const result = await decide(quote, false); assert.equal(result.quote.status, "REJECTED");
  const writes = store.writes.length; assert.equal((await decide(quote, false)).alreadyDecided, true);
  await assert.rejects(decide(quote), refused); assert.equal(store.writes.length, writes);
  assert.equal(row(store, "jobs", "job").acceptedQuoteId, undefined);
});

test("FULL-021 quotes: concurrent submissions/acceptances yield one pending proposal per worker and one winner", async () => {
  const { submit, decide, store } = await fixture();
  const submissions = await Promise.allSettled([submit(), submit(proposal({ notes: "Different" }))]);
  assert.equal(submissions.filter(x => x.status === "fulfilled").length, 1);
  const a = submissions.find(x => x.status === "fulfilled").value.quote;
  const b = (await submit(proposal(), "other")).quote;
  const decisions = await Promise.allSettled([decide(a), decide(b)]);
  assert.equal(decisions.filter(x => x.status === "fulfilled").length, 1);
  const job = row(store, "jobs", "job"); assert.ok([a.id, b.id].includes(job.acceptedQuoteId));
  assert.equal([...store.collections.get("job_quotes").values()].filter(q => q.status === "ACCEPTED").length, 1);
});

test("FULL-021 quotes: failed atomic commit never leaves price/assignment without decision, retry recovers", async () => {
  const { submit, decide, store } = await fixture(); const { quote } = await submit();
  const original = store.collection.bind(store); let broken = true;
  store.collection = path => {
    const collection = original(path), doc = collection.doc.bind(collection);
    if (path === "job_quotes") collection.doc = id => {
      const ref = doc(id), update = ref.update.bind(ref);
      ref.update = async (...args) => { if (broken) throw new Error("Injected quote decision write failure"); return update(...args); };
      return ref;
    };
    return collection;
  };
  await assert.rejects(decide(quote), /Injected/);
  assert.equal(row(store, "jobs", "job").status, "QUOTED"); assert.equal(row(store, "jobs", "job").acceptedQuoteId, undefined);
  assert.equal(row(store, "job_quotes", quote.id).status, "PENDING"); broken = false;
  assert.equal((await decide(quote)).quote.status, "ACCEPTED");
});

test("FULL-021 quotes: bounded readback never exposes another bid to a worker or returns a truncated success", async () => {
  const { submit, decide, get, store } = await fixture(); const a = (await submit()).quote; const b = (await submit(proposal(), "other")).quote;
  assert.deepEqual((await get({ jobId: "job" }, "worker")).quotes, [a]);
  await decide(b);
  const losingBidder = await get({ jobId: "job" }, "worker");
  assert.deepEqual(losingBidder.quotes, [a]); assert.deepEqual(losingBidder.jobs, []);
  assert.deepEqual((await get({}, "worker")).jobs, []);
  assert.deepEqual(Object.keys((await submit()).job).sort(), ["id", "status"]);
  await assert.rejects(get({ jobId: "job" }, "stranger"), e => e.code === "not-found");
  await assert.rejects(get({ workerId: "other" }, "worker"), e => e.code === "invalid-argument");
  row(store, "jobs", "job").momoPhoneNumber = "PRIVATE"; row(store, "jobs", "job").doorstepPin = "PRIVATE";
  assert.ok(!JSON.stringify(await get()).includes("PRIVATE"));
  for (let i = 0; i < 201; i++) await store.collection("job_quotes").doc(`extra_${i}`).set({ ...a, workerId: `w${i}` });
  await assert.rejects(get(), e => e.code === "resource-exhausted");
  for (let i = 0; i < 3; i++) await store.collection("jobs").doc(`large_${i}`).set({
    ...row(store, "jobs", "job"), quoteWorkflowVersion: "server-quote-v1", description: "x".repeat(800000)
  });
  await assert.rejects(get({}), e => e.code === "resource-exhausted");
});

test("FULL-024 lifecycle: legacy participants read current state without quote migration, secrets or writes", async () => {
  const { store, get } = await fixture();
  Object.assign(row(store, "jobs", "job"), { assignedProviderUid: "worker", status: "IN_PROGRESS",
    escrowStatus: "WORK_IN_PROGRESS", isDoorstepVerified: true, doorstepPin: "PRIVATE", momoPhoneNumber: "PRIVATE", latitude: 1 });
  const writes = store.writes.length;
  for (const uid of ["owner", "worker"]) {
    const state = await get({}, uid);
    assert.equal(state.jobs.length, 1); assert.equal(state.jobs[0].status, "IN_PROGRESS");
    assert.equal(state.jobs[0].escrowStatus, "WORK_IN_PROGRESS"); assert.equal(state.jobs[0].isDoorstepVerified, true);
    assert.equal(state.jobs[0].quoteWorkflowVersion, undefined); assert.deepEqual(state.quotes, []);
    for (const field of ["doorstepPin", "momoPhoneNumber", "latitude"]) assert.equal(field in state.jobs[0], false);
  }
  assert.deepEqual((await get({}, "other")).jobs, []);
  await assert.rejects(get({ jobId: "job" }, "other"), e => e.code === "not-found");
  assert.equal(store.writes.length, writes);
  assert.equal(row(store, "jobs", "job").quoteWorkflowVersion, undefined);
});

test("FULL-024 lifecycle: bidder cannot read participant arrival verification even on open legacy job", async () => {
  const { store, get, submit } = await fixture();
  await submit();
  Object.assign(row(store, "jobs", "job"), { isDoorstepVerified: true });
  delete row(store, "jobs", "job").quoteWorkflowVersion;
  assert.equal((await get({ jobId: "job" }, "owner")).jobs[0].isDoorstepVerified, true);
  for (const scope of [{}, { jobId: "job" }]) {
    const state = await get(scope, "worker");
    assert.equal(state.jobs.length, 1); assert.equal("isDoorstepVerified" in state.jobs[0], false);
  }
});
