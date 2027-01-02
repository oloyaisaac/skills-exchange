// D-86: the assembled collection-status entry point must keep provider verification disabled.
// Pure confirmation tests still exercise injected provider responses; this callable boundary must not.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const require = createRequire(import.meta.url);
const axios = require("axios");
const PROVIDER_ENV = {
  MOMO_ENVIRONMENT: "sandbox",
  MOMO_BASE_URL: "https://sandbox.momodeveloper.mtn.com",
  MTN_SUBSCRIPTION_KEY: "test-subscription",
  MTN_API_USER: "test-user",
  MTN_API_KEY: "test-key",
};
const WEBHOOK_SECRET = "test-only-collection-webhook-secret";
const successBody = { status: "SUCCESSFUL", amount: "50000.00", currency: "UGX", externalId: "job" };

async function fixture(t, { currency = "UGX", paymentExtra = {} } = {}) {
  const envKeys = [...Object.keys(PROVIDER_ENV), "MOMO_WEBHOOK_SECRET"];
  const priorEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
  Object.assign(process.env, PROVIDER_ENV, { MOMO_WEBHOOK_SECRET: WEBHOOK_SECRET });
  t.after(() => {
    for (const [key, value] of Object.entries(priorEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const http = { token: 0, query: 0 };
  t.mock.method(axios, "post", async () => {
    http.token += 1;
    return { status: 200, data: { access_token: "test-token" } };
  });
  t.mock.method(axios, "get", async () => {
    http.query += 1;
    return { status: 200, data: successBody };
  });
  t.mock.method(axios, "request", () => assert.fail("unexpected HTTP transport"));

  const originalPayment = {
    provider: "MTN_MOMO",
    providerReferenceId: "provider-reference",
    jobId: "job",
    clientUid: "owner",
    amount: 50000,
    currency,
    status: "PENDING",
    ...paymentExtra,
  };
  const store = new FakeFirestore({
    jobs: {
      job: {
        status: "REQUESTED",
        escrowStatus: "QUOTE_PENDING",
        postedByUid: "owner",
        assignedProviderId: "worker",
        grandTotal: 50000,
        budget: 50000,
        activeCollectionId: "payment",
        currency: "UGX",
      },
    },
    momo_transactions: { payment: originalPayment },
  });
  const { lib, admin } = await loadBackendWithFakeFirestore(store);
  const messaging = admin.messaging();
  t.mock.method(messaging, "send", async () => "test-message");
  t.mock.method(messaging, "sendEachForMulticast", async () => ({ successCount: 0, failureCount: 0 }));
  return {
    store,
    http,
    lib,
    originalPayment,
    poll: (uid = "owner") => lib.getMoMoCollectionStatus.run(
      { transactionRef: "payment" }, { auth: { uid, token: {} } }),
  };
}

function assertNoProviderContact(http) {
  assert.deepEqual(http, { token: 0, query: 0 }, "disabled status flow must not obtain a token or call MTN");
}

function isVerificationDisabled(error) {
  return error.code === "failed-precondition" && /automated collection status verification is unavailable/i.test(error.message);
}

test("D-86: a valid unresolved status request is refused before token exchange, provider query, or settlement writes", async t => {
  const { store, http, poll, originalPayment } = await fixture(t);
  for (let attempt = 0; attempt < 2; attempt += 1) await assert.rejects(poll(), isVerificationDisabled);
  assertNoProviderContact(http);
  assert.deepEqual(store.writes, []);
  assert.deepEqual(store.rows("momo_transactions").get("payment"), originalPayment);
  assert.equal(store.rows("jobs").get("job").escrowStatus, "QUOTE_PENDING");
});

test("D-86: malformed stored currency and reference cannot trigger verification or reconciliation writes", async t => {
  const malformedCurrency = ["UGX"];
  const { store, http, poll, originalPayment } = await fixture(t, {
    currency: malformedCurrency,
    paymentExtra: { providerReferenceId: " " },
  });
  await assert.rejects(poll(), isVerificationDisabled);
  assertNoProviderContact(http);
  assert.deepEqual(store.writes, []);
  assert.deepEqual(store.rows("momo_transactions").get("payment"), originalPayment);
  assert.equal(store.rows("jobs").get("job").escrowStatus, "QUOTE_PENDING");
});

test("D-86: an already versioned terminal result is read-only and requires no provider query", async t => {
  const terminalPayment = {
    status: "SUCCESSFUL",
    successEvidenceVersion: 1,
    jobReferenceEvidenceVersion: 1,
    providerExternalId: "job",
    escrowLockedAt: 1700000000000,
  };
  const { store, http, poll } = await fixture(t, { paymentExtra: terminalPayment });
  const out = await poll();
  assert.equal(out.status, "SUCCESSFUL");
  assert.equal(out.escrowLocked, true);
  assertNoProviderContact(http);
  assert.deepEqual(store.rows("momo_transactions").get("payment"), { ...{
    provider: "MTN_MOMO", providerReferenceId: "provider-reference", jobId: "job", clientUid: "owner",
    amount: 50000, currency: "UGX",
  }, ...terminalPayment });
});

test("D-86: status ownership still applies and authenticated callbacks stop before lookup or rate-limit writes", async t => {
  const { store, http, lib, poll } = await fixture(t);
  await assert.rejects(poll("stranger"), error => error.code === "permission-denied");
  await assert.rejects(poll(), isVerificationDisabled);

  const readsBeforeCallback = store.reads.length;
  const response = {
    statusCode: 0,
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    send(body) { this.body = body; return this; },
  };
  await lib.processMoMoWebhook({
    method: "POST",
    headers: { "x-momo-webhook-secret": WEBHOOK_SECRET },
    body: { timestamp: Date.now(), referenceId: "provider-reference", ...successBody },
  }, response);

  assert.equal(response.statusCode, 503);
  assert.equal(response.body?.code, "provider_verification_disabled");
  assert.equal(store.reads.length, readsBeforeCallback, "disabled webhook must stop before a Firestore lookup");
  assert.deepEqual(store.writes, [], "disabled webhook must not write callback rate-limit state");
  assertNoProviderContact(http);

  // Collection requests are separately disabled by D-86. They must not become reachable merely because
  // payout/refund switches are changed for an independent review, and the production callable must stop
  // before reading a job/ledger row or contacting the provider.
  const indexSource = readFileSync(new URL("../../src/index.ts", import.meta.url), "utf8");
  assert.match(indexSource, /const COLLECTION_REQUESTS_ENABLED = false;/,
    "collection initiation must stay behind its own hard-coded, non-environment gate");
  const createStart = indexSource.indexOf("export const createMoMoCollection");
  const createEnd = indexSource.indexOf("// PAY-002: trusted confirmation", createStart);
  assert.ok(createStart >= 0 && createEnd > createStart, "the assembled collection callable must be readable");
  const createSource = indexSource.slice(createStart, createEnd);
  const requestGate = createSource.indexOf("if (!COLLECTION_REQUESTS_ENABLED)");
  const collectionCore = createSource.indexOf("await initiateCollection(");
  assert.ok(requestGate >= 0 && collectionCore > requestGate,
    "the dedicated collection-request gate must precede the provider-capable core");
  assert.doesNotMatch(createSource, /if\s*\(\s*!OUTBOUND_PAYOUTS_ENABLED\s*\|\|\s*!REFUNDS_ENABLED\s*\)/,
    "collection initiation must not be coupled to payout/refund enablement");

  const readsBeforeCollection = store.reads.length;
  const writesBeforeCollection = store.writes.length;
  await assert.rejects(
    lib.createMoMoCollection.run({ jobId: "job" }, { auth: { uid: "owner", token: {} } }),
    error => error.code === "failed-precondition" && /new escrow collections are temporarily unavailable/i.test(error.message),
  );
  const collectionReads = store.reads.slice(readsBeforeCollection);
  const financialRead = read => ["jobs", "momo_transactions", "momo_transaction_reference_registry"]
    .some(name => read.collection === name || (typeof read.doc === "string" && read.doc.startsWith(`${name}/`)));
  assert.ok(collectionReads.every(read => !financialRead(read)),
    "disabled collection initiation must not read payment or job evidence");
  const collectionWrites = store.writes.slice(writesBeforeCollection);
  assert.ok(collectionWrites.every(write => write.collection === "callable_rate_limits"),
    "the gate may persist only its request-rate counter, not financial state");
  assertNoProviderContact(http);
});
