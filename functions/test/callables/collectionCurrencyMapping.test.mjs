// FULL-061: assembled callable, mapper, HTTP adapter/parser and real commit helpers.
// Only Firestore and axios I/O are substituted. No real provider or network acceptance.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
const require = createRequire(import.meta.url);
const axios = require("axios");
const { FieldValue, Timestamp } = require("firebase-admin/firestore");
const env = { MOMO_ENVIRONMENT: "sandbox", MOMO_BASE_URL: "https://sandbox.momodeveloper.mtn.com",
  MTN_SUBSCRIPTION_KEY: "test-subscription", MTN_API_USER: "test-user", MTN_API_KEY: "test-key" };
const providerBody = { status: "SUCCESSFUL", amount: "50000.00", currency: "UGX", externalId: "job" };
async function fixture(t, currency = "UGX") {
  const priorEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  Object.assign(process.env, env);
  t.after(() => { for (const [key, value] of Object.entries(priorEnv)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  } });
  const http = { token: 0, query: 0 };let body = providerBody;
  t.mock.method(axios, "post", async url => {
    assert.equal(url, `${env.MOMO_BASE_URL}/collection/token/`);
    http.token++;return { status: 200, data: { access_token: "test-token" } };
  });
  t.mock.method(axios, "get", async url => {
    assert.equal(url, `${env.MOMO_BASE_URL}/collection/v1_0/requesttopay/provider-reference`);
    http.query++;return { status: 200, data: body };
  });
  // Fail any unexpected generic transport call rather than permitting network access.
  t.mock.method(axios, "request", () => assert.fail("unexpected HTTP transport"));
  const store = new FakeFirestore({
    jobs: { job: { status: "REQUESTED", escrowStatus: "QUOTE_PENDING", postedByUid: "owner", assignedProviderId: "worker",
      grandTotal: 50000, budget: 50000, activeCollectionId: "payment", currency: "UGX" } },
    momo_transactions: { payment: { provider: "MTN_MOMO", providerReferenceId: "provider-reference", jobId: "job", clientUid: "owner",
      amount: 50000, currency, status: "PENDING" } },
  });
  // Model only this fixture's server timestamp transform at the substituted write boundary.
  // FakeFirestore otherwise retains the sentinel, which is not a persisted Firestore Timestamp.
  const run = store.runTransaction.bind(store);
  const ServerTimestamp = FieldValue.serverTimestamp().constructor;
  store.runTransaction = fn => run(tx => fn({ ...tx, update: (ref, patch) => tx.update(ref,
    Object.fromEntries(Object.entries(patch).map(([key, value]) => [key,
      value instanceof ServerTimestamp ? Timestamp.fromMillis(1700000000000) : value]))) }));
  const { lib, admin } = await loadBackendWithFakeFirestore(store);
  const messaging = admin.messaging();
  t.mock.method(messaging, "send", async () => "test-message");
  t.mock.method(messaging, "sendEachForMulticast", () => assert.fail("unexpected multicast transport"));
  return { store, http, setBody: value => { body = value; },
    poll: () => lib.getMoMoCollectionStatus.run({ transactionRef: "payment" }, { auth: { uid: "owner", token: {} } }) };
}

test("FULL-061: coercible stored currency cannot certify provider success through the assembled adapter", async t => {
  const { store, http, poll } = await fixture(t, ["UGX"]);
  const out = await poll();
  assert.equal(out.status, "NEEDS_RECONCILIATION");assert.equal(out.escrowLocked, false);
  const payment = store.rows("momo_transactions").get("payment");
  assert.equal(payment.lastStatusCheckReason, "invalid_stored_amount_or_currency");
  assert.equal(payment.successEvidenceVersion, undefined);assert.equal(payment.jobReferenceEvidenceVersion, undefined);
  assert.equal(payment.providerExternalId, undefined);assert.equal(payment.escrowLockedAt, undefined);
  assert.deepEqual(payment.currency, ["UGX"], "preserve original malformed durable currency");
  assert.equal(store.rows("jobs").get("job").escrowStatus, "QUOTE_PENDING");
  assert.equal(http.query, 1);assert.equal(http.token, 1);
  const replay = await poll();assert.equal(replay.status, "NEEDS_RECONCILIATION");assert.equal(http.query, 1);
});

test("FULL-061: exact stored currency still commits checked success and escrow once via actual wiring", async t => {
  const { store, http, poll } = await fixture(t);
  const out = await poll();assert.equal(out.status, "SUCCESSFUL");assert.equal(out.escrowLocked, true);
  const payment = store.rows("momo_transactions").get("payment");
  assert.equal(payment.successEvidenceVersion, 1);assert.equal(payment.jobReferenceEvidenceVersion, 1);
  assert.equal(payment.providerExternalId, "job");
  assert.equal(store.rows("jobs").get("job").escrowLockedByTransactionId, "payment");
  const writes = store.writes.length;
  const replay = await poll();assert.equal(replay.status, "SUCCESSFUL");assert.equal(replay.escrowLocked, true);
  assert.equal(http.query, 1);assert.equal(http.token, 1);assert.equal(store.writes.length, writes);
});

test("FULL-001: assembled status callable commits a verified failure through the dedicated writer", async t => {
  const { store, http, poll, setBody } = await fixture(t);
  setBody({ status: "FAILED", amount: "50000.00", currency: "UGX", externalId: "job", financialTransactionId: "failure-ftx" });
  const failed = await poll();
  assert.equal(failed.status, "FAILED");
  assert.equal(failed.escrowLocked, false);
  const payment = store.rows("momo_transactions").get("payment");
  assert.equal(payment.failureEvidenceVersion, 1);
  assert.equal(payment.providerStatusEvidenceVersion, 1);
  assert.equal(payment.providerExternalId, "job");
  assert.equal(payment.providerFinancialTransactionId, "failure-ftx");
  assert.equal(payment.escrowLockedAt, undefined);
  assert.equal(store.rows("jobs").get("job").escrowStatus, "QUOTE_PENDING");
  const writes = store.writes.length;
  const replay = await poll();
  assert.equal(replay.status, "FAILED");
  assert.equal(http.query, 1);
  assert.equal(store.writes.length, writes);
});

test("FULL-061: uncertain provider evidence stays recoverable and does not certify malformed stored currency", async t => {
  const { store, http, poll, setBody } = await fixture(t, ["UGX"]);
  setBody({ status: "SUCCESSFUL", currency: "UGX", externalId: "job" });
  const uncertain = await poll();assert.equal(uncertain.status, "UNKNOWN");assert.equal(uncertain.escrowLocked, false);
  assert.equal(store.rows("momo_transactions").get("payment").successEvidenceVersion, undefined);
  setBody(providerBody);
  const checked = await poll();assert.equal(checked.status, "NEEDS_RECONCILIATION");assert.equal(checked.escrowLocked, false);
  const payment = store.rows("momo_transactions").get("payment");
  assert.equal(payment.lastStatusCheckReason, "invalid_stored_amount_or_currency");
  assert.equal(payment.successEvidenceVersion, undefined);assert.equal(payment.escrowLockedAt, undefined);
  assert.equal(store.rows("jobs").get("job").escrowStatus, "QUOTE_PENDING");assert.equal(http.query, 2);
});
