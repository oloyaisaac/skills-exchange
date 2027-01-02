// FULL-003: compiled initiation + reservation helper with fake Firestore and injected provider.
// Not an assembled callable, real provider, or real Firestore isolation claim.
import test from "node:test";
import assert from "node:assert/strict";
import { reserveCollectionTransaction, recordCollectionInitiationOutcome } from "../../lib/collectionReservation.js";
import { COLLECTION_REFERENCE_REGISTRY, collectionReferenceRegistryDocumentId } from "../../lib/collectionReferenceRegistry.js";
import { paymentAuditEventId, collectionIdempotencyKey, isCanonicalCollectionPayment } from "../../lib/paymentContract.js";
import { initiateCollection } from "../../lib/momoCollection.js";
import { FakeFirestore } from "../support/fakeFirestore.mjs";
const job = () => ({ postedByUid: "owner", status: "QUOTE_ACCEPTED", escrowStatus: "QUOTE_PENDING",
  grandTotal: 60000, budget: 60000, currency: "UGX", momoPhoneNumber: "+256772000111",
  laborTotal: 50000, materialsSubtotal: 10000, platformFee: 0 });
const input = { jobId: "job", callerUid: "owner", clientPhone: "+256772000111" };
const env = { MOMO_ENVIRONMENT: "sandbox", MOMO_BASE_URL: "https://sandbox.momodeveloper.mtn.com",
  MTN_SUBSCRIPTION_KEY: "test-subscription", MTN_API_USER: "test-user", MTN_API_KEY: "test-key" };
const prior = extra => ({ jobId: "other-job", clientUid: "other-payer", providerReferenceId: "other-reference", status: "UNKNOWN", ...extra });
const storeFor = (rows = {}, referenceClaims = {}) => new FakeFirestore({
  jobs: { job: job(), second: job() },
  momo_transactions: rows,
  [COLLECTION_REFERENCE_REGISTRY]: referenceClaims,
});
const reserve = (db, id = "new-payment", reference = "new-reference", request = input) => reserveCollectionTransaction(db, request, id, reference, 1700000000000, job());

test("FULL-003: reservation rejects every existing document/provider-alias collision without disclosing the other payer", async () => {
  for (const rows of [
    { legacy: prior({ providerReferenceId: "new-reference" }) },
    { legacy: prior({ providerReferenceId: "new-payment" }) },
    { "new-reference": prior() },
    { "new-payment": prior() },
  ]) {
    const db = storeFor(rows);const before = structuredClone([...db.rows("momo_transactions")]);
    const out = await reserve(db);
    assert.equal(out.ok, false);assert.equal(out.error.code, "invalid_job_state");
    assert.equal(out.error.transactionId, undefined, "do not expose a different job's private reference");
    assert.match(out.error.message, /reconciliation/i);
    assert.deepEqual([...db.rows("momo_transactions")], before);assert.deepEqual(db.writes, []);
    assert.equal(db.rows("jobs").get("job").activeCollectionId, undefined);
  }
});

test("FULL-003: an existing claim for either document ID or provider alias blocks a reservation", async () => {
  for (const reference of ["new-payment", "new-reference"]) {
    const id = collectionReferenceRegistryDocumentId(reference);
    const db = storeFor({}, {
      [id]: { registryVersion: 1, reference, transactionId: "another-payment", claimedAt: 1000 },
    });
    const out = await reserve(db);
    assert.equal(out.ok, false);
    assert.equal(out.error.code, "invalid_job_state");
    assert.equal(out.error.transactionId, undefined, "do not disclose the existing payment identity");
    assert.deepEqual(db.writes, []);
    assert.equal(db.rows("momo_transactions").size, 0);
    assert.equal(db.rows("jobs").get("job").activeCollectionId, undefined);
  }
});

test("FULL-003: reference claims roll back with the payment if the atomic reservation fails", async () => {
  const db = storeFor();
  await db.collection("momo_transactions/new-payment/events").doc(paymentAuditEventId(1)).set({
    sequence: 1, kind: "preexisting_collision",
  });

  await assert.rejects(reserve(db), /ALREADY_EXISTS/i);
  assert.equal(db.rows("momo_transactions").has("new-payment"), false);
  assert.equal(db.rows(COLLECTION_REFERENCE_REGISTRY).size, 0,
    "a failed payment/audit commit must not strand permanent alias claims");
  assert.equal(db.rows("jobs").get("job").activeCollectionId, undefined);
});

test("FULL-003: malformed minted reference identifiers fail before any Firestore read or mutation", async () => {
  for (const invalid of [null, undefined, 42, false, ["ref"], "", " ", " ref", "ref ", "a/b"]) for (const field of ["id", "reference"]) {
    const db = storeFor();const out = await reserveCollectionTransaction(db, input,
      field === "id" ? invalid : "new-payment", field === "reference" ? invalid : "new-reference", 1700000000000, job());
    assert.equal(out.ok, false);assert.equal(out.error.code, "invalid_job_state");
    assert.deepEqual(db.reads, []);assert.deepEqual(db.writes, []);
  }
});

test("FULL-003: unambiguous identifiers and same-row dual reference remain valid, with read-only duplicate refusal", async () => {
  for (const [id, reference] of [["new-payment", "new-reference"], ["same", "same"]]) {
    const db = storeFor({ legacy: prior() });const out = await reserve(db, id, reference);
    assert.equal(out.ok, true, JSON.stringify(out));assert.equal(out.amountUgx, 60000);
    assert.equal(db.rows("jobs").get("job").activeCollectionId, id);
    assert.equal(db.rows("momo_transactions").get(id).providerReferenceId, reference);
    const writes = db.writes.length;const again = await reserve(db, id, reference);
    assert.equal(again.ok, false);assert.equal(again.error.code, "duplicate_request");assert.equal(db.writes.length, writes);
    const aliasReads = db.reads.filter(r => r.filters?.some(f => f.field === "providerReferenceId"));
    assert.ok(aliasReads.length > 0);assert.ok(aliasReads.every(r => r.limit === 1));
  }
});

test("FULL-001: reservation writes the canonical contract and the first immutable audit event", async () => {
  const db = storeFor();
  const out = await reserve(db);
  assert.equal(out.ok, true);
  const payment = db.rows("momo_transactions").get("new-payment");
  assert.equal(isCanonicalCollectionPayment(payment), true);
  assert.equal(payment.paymentContractVersion, 1);
  assert.equal(payment.provider, "MTN_MOMO");
  assert.equal(payment.purpose, "ESCROW_COLLECTION");
  assert.equal(payment.currency, "UGX");
  assert.equal(payment.status, "INITIATED");
  assert.equal(payment.initiationState, "INITIATED");
  assert.equal(payment.auditSequence, 1);
  assert.equal(payment.idempotencyKey, collectionIdempotencyKey("job", "owner"));
  assert.equal(db.rows("momo_transactions/new-payment/events").get(paymentAuditEventId(1)).kind, "COLLECTION_RESERVED");
  const claims = db.rows(COLLECTION_REFERENCE_REGISTRY);
  assert.equal(claims.size, 2, "both public lookup aliases receive durable claims");
  assert.deepEqual(claims.get(collectionReferenceRegistryDocumentId("new-payment")), {
    registryVersion: 1, reference: "new-payment", transactionId: "new-payment", claimedAt: 1700000000000,
  });
  assert.deepEqual(claims.get(collectionReferenceRegistryDocumentId("new-reference")), {
    registryVersion: 1, reference: "new-reference", transactionId: "new-payment", claimedAt: 1700000000000,
  });
});

test("FULL-003/FULL-001: actual initiation outcome writer preserves ambiguity and blocks an actual retry", async () => {
  const acceptedDb = storeFor();
  assert.equal((await reserve(acceptedDb)).ok, true);
  assert.equal(await recordCollectionInitiationOutcome(acceptedDb, "new-payment", "new-reference", {
    kind: "ACCEPTED", statusCode: 202, recordedAt: 1700000000100,
  }), true);
  const accepted = acceptedDb.rows("momo_transactions").get("new-payment");
  assert.equal(accepted.status, "PENDING");
  assert.equal(accepted.initiationState, "ACCEPTED");
  assert.equal(accepted.reconciliationState, "NOT_REQUIRED");
  assert.equal(accepted.auditSequence, 2);
  assert.equal(acceptedDb.rows("momo_transactions/new-payment/events").get(paymentAuditEventId(2)).kind, "INITIATION_ACCEPTED");

  const unknownDb = storeFor();
  assert.equal((await reserve(unknownDb)).ok, true);
  assert.equal(await recordCollectionInitiationOutcome(unknownDb, "new-payment", "new-reference", {
    kind: "UNKNOWN", statusCode: 503, reason: "unexpected_http_status", recordedAt: 1700000000200,
  }), true);
  const unknown = unknownDb.rows("momo_transactions").get("new-payment");
  assert.equal(unknown.status, "UNKNOWN");
  assert.equal(unknown.initiationState, "UNKNOWN");
  assert.equal(unknown.reconciliationState, "OPEN");
  assert.equal(unknown.auditSequence, 2);
  const event = unknownDb.rows("momo_transactions/new-payment/events").get(paymentAuditEventId(2));
  assert.equal(event.kind, "INITIATION_UNKNOWN");
  assert.equal(event.providerStatusCode, 503);
  assert.equal(event.reason, "unexpected_http_status");
  assert.equal(await recordCollectionInitiationOutcome(unknownDb, "new-payment", "wrong-reference", {
    kind: "ACCEPTED", statusCode: 202, recordedAt: 1700000000300,
  }), false, "provider reference mismatch cannot update the reservation");

  // Exercise the full local initiation/reservation/outcome path with a stubbed provider. The first
  // request is deliberately ambiguous; an exact replay must find the durable idempotency record,
  // preserve its UNKNOWN state and stop before a second token or RequestToPay call.
  const flowDb = storeFor();
  let requests = 0;
  let tokens = 0;
  let jobReads = 0;
  let now = 1700000000400;
  const flowDeps = {
    randomUuid: () => "ambiguous-provider-reference",
    now: () => now++,
    async getJob(jobId) {
      jobReads += 1;
      const snapshot = await flowDb.collection("jobs").doc(jobId).get();
      return snapshot.exists ? snapshot.data() : null;
    },
    async findPendingCollection(jobId, clientUid) {
      const matches = await flowDb.collection("momo_transactions")
        .where("idempotencyKey", "==", collectionIdempotencyKey(jobId, clientUid))
        .limit(1)
        .get();
      return matches.empty ? null : { transactionId: matches.docs[0].id };
    },
    async acquireToken() {
      tokens += 1;
      return { ok: true, token: "local-test-token" };
    },
    async reserveCollection(request, transactionId, providerReferenceId, recordedAt, expectedJob) {
      return reserveCollectionTransaction(flowDb, request, transactionId, providerReferenceId, recordedAt, expectedJob);
    },
    async recordInitiationOutcome(transactionId, providerReferenceId, outcome) {
      return recordCollectionInitiationOutcome(flowDb, transactionId, providerReferenceId, outcome);
    },
    async requestToPay() {
      requests += 1;
      return { networkError: true, timeout: true, error: "injected local transport uncertainty" };
    },
  };
  const flowInput = { ...input, env };
  const first = await initiateCollection(flowInput, flowDeps);
  assert.equal(first.ok, false);
  assert.equal(first.error.code, "provider_timeout");
  assert.equal(first.error.transactionId, "MOMO-ambiguous-provider-reference");
  assert.match(first.error.message, /status is unknown/i);

  const paymentId = "MOMO-ambiguous-provider-reference";
  const uncertain = flowDb.rows("momo_transactions").get(paymentId);
  assert.equal(uncertain.status, "UNKNOWN");
  assert.equal(uncertain.reconciliationState, "OPEN");
  assert.equal(uncertain.auditSequence, 2);
  assert.equal(flowDb.rows("jobs").get("job").activeCollectionId, paymentId);
  assert.equal(flowDb.rows(COLLECTION_REFERENCE_REGISTRY).size, 2);
  const writesAfterUnknown = flowDb.writes.length;

  const retry = await initiateCollection(flowInput, flowDeps);
  assert.equal(retry.ok, false);
  assert.equal(retry.error.code, "duplicate_request");
  assert.equal(retry.error.transactionId, paymentId);
  assert.match(retry.error.message, /prior collection attempt/i);
  assert.doesNotMatch(retry.error.message, /already pending|await its confirmation/i,
    "an UNKNOWN attempt must not be misrepresented as a provider-pending state");
  assert.equal(requests, 1, "the ambiguous provider request must never be sent a second time");
  assert.equal(tokens, 1, "the durable duplicate is rejected before acquiring another provider token");
  assert.equal(jobReads, 1, "the duplicate is rejected before rereading or repricing the job");
  assert.equal(flowDb.writes.length, writesAfterUnknown, "retry does not mutate the original uncertain attempt");
  assert.equal(flowDb.rows("momo_transactions").get(paymentId).status, "UNKNOWN");
});

test("FULL-003: a collision discovered by the real reservation stops initiation before RequestToPay", async () => {
  const db = storeFor({ legacy: prior({ providerReferenceId: "generated-reference" }) });let requests = 0;let tokens = 0;
  const out = await initiateCollection({ ...input, env }, {
    randomUuid: () => "generated-reference", now: () => 1700000000000,
    getJob: async () => job(), findPendingCollection: async () => null,
    acquireToken: async () => { tokens++;return { ok: true, token: "test-token" }; },
    reserveCollection: (...args) => reserveCollectionTransaction(db, ...args),
    requestToPay: async () => { requests++;return { statusCode: 202 }; },
  });
  assert.equal(out.ok, false);assert.equal(out.error.code, "invalid_job_state");assert.equal(tokens, 1);assert.equal(requests, 0);
  assert.deepEqual(db.writes, []);
});

test("FULL-003: unavailable alias checking cannot fall back to creating a reference", async () => {
  const db = storeFor();const collection = db.collection.bind(db);const unavailable = Error("injected alias lookup outage");
  db.collection = name => {
    const ref = collection(name);const where = ref.where.bind(ref);
    if (name === "momo_transactions") ref.where = (...args) => {
      if (args[0] === "providerReferenceId") throw unavailable;return where(...args);
    };
    return ref;
  };
  await assert.rejects(reserve(db), error => error === unavailable);assert.deepEqual(db.writes, []);
});

test("FULL-003: competing cross-job reservations cannot reuse a provider reference under serialized fake commits", async () => {
  const db = storeFor();const run = db.runTransaction.bind(db);let queue = Promise.resolve();
  // The fake does not provide real commit isolation; serialize transactions explicitly here.
  db.runTransaction = fn => { const result = queue.then(() => run(fn));queue = result.then(() => undefined, () => undefined);return result; };
  const out = await Promise.all([reserve(db, "first", "shared"), reserve(db, "second", "shared", { ...input, jobId: "second" })]);
  assert.equal(out.filter(x => x.ok).length, 1);assert.equal(out.filter(x => !x.ok).length, 1);
  assert.equal(db.rows("momo_transactions").size, 1);
  assert.equal([...db.rows("jobs").values()].filter(j => j.activeCollectionId).length, 1);
});

test("FULL-003: registry claims serialize cross-job reservations even when both legacy alias queries read empty", async () => {
  const db = storeFor();
  const run = db.runTransaction.bind(db);
  let aliasReads = 0;
  let release;
  const bothReadEmptyAlias = new Promise(resolve => { release = resolve; });
  db.runTransaction = fn => run(transaction => fn({
    ...transaction,
    get: async reference => {
      const snapshot = await transaction.get(reference);
      const isProviderAliasQuery = reference?.collectionPath === "momo_transactions" &&
        reference.filters?.some(filter => filter.field === "providerReferenceId" && filter.op === "in");
      if (isProviderAliasQuery && snapshot.empty) {
        aliasReads += 1;
        if (aliasReads === 2) release();
        await bothReadEmptyAlias;
      }
      return snapshot;
    },
  }));

  const attempts = await Promise.all([
    reserve(db, "phantom-a", "shared-reference", { ...input, jobId: "job" }),
    reserve(db, "phantom-b", "shared-reference", { ...input, jobId: "second" }),
  ]);

  assert.equal(aliasReads, 2, "both reservations must observe the same absent provider alias before writes");
  assert.equal(attempts.filter(result => result.ok).length, 1,
    `one cross-job reservation should win, not both empty-query readers: ${JSON.stringify(attempts)}`);
  assert.equal(db.rows("momo_transactions").size, 1);
});
