// FULL-057: real compiled confirmation orchestration + update/commit helpers, injected provider and
// FakeFirestore. Not a real provider/callable authorization/emulator or Firestore-isolation proof.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FakeFirestore } from "../support/fakeFirestore.mjs";
import { verifyAndConfirmCollection, parseProviderStatusResponse } from "../../lib/momoConfirmation.js";
import { confirmationRevision, updateConfirmationIfUnchanged } from "../../lib/confirmationUpdate.js";
import { commitSuccessfulConfirmation } from "../../lib/confirmationSuccess.js";
import { commitFailedConfirmation } from "../../lib/confirmationFailure.js";
import { loadMomoConfig } from "../../lib/momoCollection.js";

const env = { MOMO_ENVIRONMENT: "sandbox", MOMO_BASE_URL: "https://sandbox.momodeveloper.mtn.com",
  MTN_SUBSCRIPTION_KEY: "test-subscription", MTN_API_USER: "test-user", MTN_API_KEY: "test-key" };
const input = { transactionRef: "payment", env };
const evidence = { status: "SUCCESSFUL", amount: "50000.00", currency: "UGX", externalId: "job" };
function fixture(body = evidence) {
  const store = new FakeFirestore({
    jobs: { job: { status: "REQUESTED", escrowStatus: "QUOTE_PENDING", postedByUid: "owner", assignedProviderId: "worker",
      grandTotal: 50000, budget: 50000, activeCollectionId: "payment", currency: "UGX" } },
    momo_transactions: { payment: { provider: "MTN_MOMO", providerReferenceId: "provider-reference", jobId: "job", clientUid: "owner",
      amount: 50000, currency: "UGX", status: "PENDING" } },
  });
  const batches = [];
  const run = store.runTransaction.bind(store);
  store.runTransaction = fn => run(async tx => {
    const writes = [];
    const wrapped = { ...tx, update: (ref, patch) => {
      writes.push({ path: `${ref.collectionPath}/${ref.id}`, patch });
      return tx.update(ref, patch);
    } };
    const result = await fn(wrapped); batches.push(writes); return result;
  });
  const deps = {
    now: () => 1700000000000, loadConfig: loadMomoConfig, providerStatusQueryEnabled: true,
    loadStoredTransaction: async () => {
      const snap = await store.collection("momo_transactions").doc("payment").get();
      return { transactionId: snap.id, ...snap.data(), revision: confirmationRevision(snap.updateTime) };
    },
    acquireToken: async () => ({ ok: true, token: "test-token" }),
    queryProviderStatus: async (_config, _token, reference) => {
      assert.equal(reference, "provider-reference");
      return parseProviderStatusResponse(200, body);
    },
    updateTransaction: (stored, patch) => updateConfirmationIfUnchanged(store, stored, patch),
    commitSuccess: (stored, patch) => commitSuccessfulConfirmation(store, stored, patch),
    commitFailure: (stored, patch) => commitFailedConfirmation(store, stored, patch),
  };
  return { store, batches, deps };
}

test("FULL-057: checked external job reference and provenance are staged with the actual escrow success commit", async () => {
  const { store, batches, deps } = fixture();
  const out = await verifyAndConfirmCollection(input, deps);
  assert.equal(out.status, "SUCCESSFUL");
  assert.equal(out.escrowLocked, true, JSON.stringify(out));
  const payment = store.rows("momo_transactions").get("payment");
  assert.equal(payment.providerExternalId, "job");
  assert.equal(payment.jobReferenceEvidenceVersion, 1);
  assert.equal(payment.successEvidenceVersion, 1);
  assert.equal(store.rows("jobs").get("job").escrowLockedByTransactionId, "payment");
  assert.ok(batches.some(writes => writes.some(w => w.path === "jobs/job") && writes.some(w =>
    w.path === "momo_transactions/payment" && w.patch.jobReferenceEvidenceVersion === 1 && w.patch.providerExternalId === "job")));
});

test("FULL-057: missing or conflicting provider job evidence cannot enter the actual success/escrow helper", async () => {
  for (const externalId of [undefined, null, "", "other-job"]) {
    const { store, batches, deps } = fixture({ ...evidence, externalId });
    const out = await verifyAndConfirmCollection(input, deps);
    assert.equal(out.status, externalId === "other-job" ? "NEEDS_RECONCILIATION" : "UNKNOWN");
    const payment = store.rows("momo_transactions").get("payment");
    assert.equal(payment.providerExternalId, undefined);
    assert.equal(payment.jobReferenceEvidenceVersion, undefined);
    assert.equal(payment.successEvidenceVersion, undefined);
    assert.equal(payment.escrowLockedAt, undefined);
    assert.equal(store.rows("jobs").get("job").escrowStatus, "QUOTE_PENDING");
    assert.ok(batches.every(writes => writes.every(w => w.path !== "jobs/job")));
  }
});

test("FULL-057: a payment binding changed during provider verification aborts instead of committing stale evidence", async () => {
  const { store, deps } = fixture();
  deps.queryProviderStatus = async () => {
    await store.collection("momo_transactions").doc("payment").update({ jobId: "other-job" });
    return parseProviderStatusResponse(200, evidence);
  };
  const out = await verifyAndConfirmCollection(input, deps);
  assert.equal(out.ok, false);
  assert.equal(out.error.code, "internal_error");
  const payment = store.rows("momo_transactions").get("payment");
  assert.equal(payment.jobId, "other-job");
  assert.equal(payment.status, "PENDING");
  assert.equal(payment.jobReferenceEvidenceVersion, undefined);
  assert.equal(store.rows("jobs").get("job").escrowStatus, "QUOTE_PENDING");
});

test("FULL-057: competing confirmation requests cannot apply checked job evidence and escrow twice", async () => {
  const { store, batches, deps } = fixture();
  // This stand-in applies staged writes with awaits and does not provide real commit isolation.
  // Serialize whole fake commits explicitly: two queries still observe the same old revision;
  // the real helper must reject the second commit. Real Firestore contention is a separate gate.
  const run = store.runTransaction.bind(store);
  let pending = Promise.resolve();
  store.runTransaction = fn => {
    const result = pending.then(() => run(fn));
    pending = result.then(() => undefined, () => undefined);
    return result;
  };
  const initialJobVersion = store.versionOf({ collectionPath: "jobs", id: "job" });
  let entered = 0;
  let release;
  const barrier = new Promise(resolve => { release = resolve; });
  deps.queryProviderStatus = async () => {
    entered += 1;
    if (entered === 2) release();
    await barrier;
    return parseProviderStatusResponse(200, evidence);
  };
  const outcomes = await Promise.all([verifyAndConfirmCollection(input, deps), verifyAndConfirmCollection(input, deps)]);
  assert.equal(outcomes.filter(out => out.ok && out.escrowLocked).length, 1);
  assert.equal(outcomes.filter(out => !out.ok && out.error.code === "internal_error").length, 1, JSON.stringify(outcomes));
  const payment = store.rows("momo_transactions").get("payment");
  assert.equal(payment.providerExternalId, "job");
  assert.equal(payment.jobReferenceEvidenceVersion, 1);
  // The fake may retry a staged transaction; count successful state/version, not attempted batches.
  assert.equal(store.versionOf({ collectionPath: "jobs", id: "job" }), initialJobVersion + 1);
  assert.ok(batches.some(writes => writes.length === 2));
});

// SOURCE-only mapper contract. This does not execute the assembled callable or axios/Firebase SDK.
test("FULL-057: live stored-transaction mapper cannot coerce malformed job identifiers into reference evidence", () => {
  const source = readFileSync(new URL("../../src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("async function loadStoredTransactionByRef(");
  const end = source.indexOf("  const docSnap =", start);
  assert.ok(start >= 0 && end > start);
  const mapper = source.slice(start, end);
  assert.match(mapper, /jobId: typeof data\.jobId === "string" \? data\.jobId : ""/);
  assert.doesNotMatch(mapper, /jobId: String\(/);
});
