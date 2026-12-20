/** REM-027: refund policy. */
import test from "node:test";
import assert from "node:assert/strict";
import { decideRefund, buildRefundPayload, summariseRefundHistory } from "../lib/refund.js";
import { requestRefundFromProvider } from "../lib/refundProviderRequest.js";

const settled = {
  amount: 50000,
  currency: "UGX",
  status: "SUCCESSFUL",
  successEvidenceVersion: 1,
  escrowLockedAt: 1234,
  providerReferenceId: "ref-1",
};

test("a partial or full refund of a settled payment is allowed", () => {
  assert.deepEqual(decideRefund(settled, 20000), {
    kind: "REFUND",
    amount: 20000,
    providerReferenceId: "ref-1",
    currency: "UGX",
  });
  assert.equal(decideRefund(settled, 50000).kind, "REFUND");
});

test("unsettled, over-amount, duplicate and missing references are rejected", () => {
  for (const decision of [
    decideRefund(undefined, 1000),
    decideRefund({ ...settled, status: "PENDING" }, 1000),
    decideRefund(settled, 50001),
    decideRefund(settled, 0),
    decideRefund(settled, 1000, true),
    decideRefund({ ...settled, providerReferenceId: "" }, 1000),
  ]) {
    assert.equal(decision.kind, "REJECT");
  }
});

test("the provider payload carries a stable external id", () => {
  assert.deepEqual(buildRefundPayload(15000, "UGX", "job_1"), {
    amount: "15000",
    currency: "UGX",
    externalId: "job_1",
    payerMessage: "Skills Exchange escrow refund",
    payeeNote: "Refund for a cancelled or disputed job",
  });
});

// ---------------------------------------------------------------------------------------------
// REM-027: the cap is the money LEFT, not the settled amount.
//
// The bug these pin: `requested <= settled` was the only ceiling, so 20,000 then 50,000 returned
// 70,000 against a 50,000 collection. The per-job claim did not catch it either -- it refused the
// second refund outright, which stranded the resident's remaining money instead of over-refunding.
// ---------------------------------------------------------------------------------------------

const settled50 = {
  amount: 50000,
  currency: "UGX",
  status: "SUCCESSFUL",
  successEvidenceVersion: 1,
  escrowLockedAt: 1234,
  providerReferenceId: "ref-1",
};

test("a second refund is capped at what is left after the first", () => {
  // 20,000 already committed, so at most 30,000 remains of a 50,000 collection.
  const history = { settledOrInFlightUgx: 20000 };
  assert.equal(decideRefund(settled50, 30000, false, history).kind, "REFUND");
  assert.equal(decideRefund(settled50, 30001, false, history).kind, "REJECT",
    "one unit over what is left must be refused");
});

test("the over-refund this defect produced is refused", () => {
  // The exact sequence: 20,000 refunded, then a full 50,000 requested on the same collection.
  // Before the fix this was the settled-amount check and it PASSED.
  const decision = decideRefund(settled50, 50000, false, { settledOrInFlightUgx: 20000 });
  assert.equal(decision.kind, "REJECT");
  assert.match(decision.message, /30000/);
});

test("a fully refunded collection has nothing left to refund", () => {
  const decision = decideRefund(settled50, 1, false, { settledOrInFlightUgx: 50000 });
  assert.equal(decision.kind, "REJECT");
  assert.match(decision.message, /Nothing left to refund/);

  // ...and neither does one whose committed refunds exceed the collection, which is the state a
  // historical over-refund leaves behind. It must still refuse rather than compute a negative.
  assert.equal(decideRefund(settled50, 1, false, { settledOrInFlightUgx: 70000 }).kind, "REJECT");
});

test("no history means the full settled amount is still available", () => {
  // The default argument must not silently make the function stricter for every existing caller.
  assert.deepEqual(decideRefund(settled50, 50000), {
    kind: "REFUND",
    amount: 50000,
    providerReferenceId: "ref-1",
    currency: "UGX",
  });
});

test("a failed refund history remains blocked until reconciliation evidence exists", () => {
  // A status label alone is not proof that the provider moved no money. Production reservation
  // refuses failed rows for reconciliation; the pure policy must not let one silently free balance.
  const history = summariseRefundHistory([{ amount: 20000, status: "FAILED" }]);
  assert.equal(history.failedUgx, 20000);
  assert.equal(history.settledOrInFlightUgx, 0);
  const decision = decideRefund(settled50, 50000, false, history);
  assert.equal(decision.kind, "REJECT");
  assert.match(decision.message, /reconcil/i);
});

test("in-flight and unverifiable refunds count against the balance", () => {
  const rows = [
    { amount: 10000, status: "SUCCESS" },
    { amount: 5000, status: "PENDING" },
    { amount: 3000, status: "RESERVED" },
    { amount: 2000, status: "NEEDS_RECONCILIATION" },
    { amount: 7000, status: "something_new" },
    { amount: 1000, status: "FAILED" },
  ];
  const history = summariseRefundHistory(rows);
  assert.equal(history.settledOrInFlightUgx, 27000, "every non-FAILED state is committed");
  assert.equal(history.failedUgx, 1000);
  assert.equal(decideRefund(settled50, 23000, false, history).kind, "REJECT",
    "a failed row without independent non-payment evidence requires reconciliation");

  // Without the failed row, 27,000 committed leaves 23,000 of the original 50,000.
  const resolvedRows = summariseRefundHistory(rows.filter(row => row.status !== "FAILED"));
  assert.equal(decideRefund(settled50, 23000, false, resolvedRows).kind, "REFUND");
  assert.equal(decideRefund(settled50, 23001, false, resolvedRows).kind, "REJECT");
});

test("malformed or unsafe history amounts cannot be coerced to zero and unlock a refund", () => {
  for (const amount of ["garbage", -5000, null, undefined, 0, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(
      () => summariseRefundHistory([{ amount, status: "SUCCESS" }]),
      /invalid.*amount/i,
      `history amount ${String(amount)} must be rejected`,
    );
  }
  for (const history of [
    { settledOrInFlightUgx: "garbage" },
    { settledOrInFlightUgx: -1 },
    { settledOrInFlightUgx: 1.5 },
    { settledOrInFlightUgx: Number.MAX_SAFE_INTEGER + 1 },
    { failedUgx: "garbage" },
    { failedUgx: -1 },
    null,
    [],
  ]) {
    assert.equal(decideRefund(settled50, 50000, false, history).kind, "REJECT",
      `invalid refund history ${String(history)} must not open the full balance`);
  }
});

test("a history total beyond safe integer precision requires reconciliation", () => {
  assert.throws(
    () => summariseRefundHistory([
      { amount: Number.MAX_SAFE_INTEGER, status: "SUCCESS" },
      { amount: 1, status: "SUCCESS" },
    ]),
    /total.*safe integer/i,
  );
});

test("refunds require positive safe whole-shilling settlement and request amounts", () => {
  const tx = { status: "SUCCESSFUL", successEvidenceVersion: 1, escrowLockedAt: 1234, amount: 100_000, providerReferenceId: "ref", currency: "UGX" };
  for (const amount of [0, -1, 0.5, 1.5, Number.MAX_SAFE_INTEGER + 1, Infinity, NaN]) {
    assert.equal(decideRefund(tx, amount).kind, "REJECT");
  }
  assert.equal(decideRefund(tx, 1).kind, "REFUND");
  assert.equal(decideRefund(tx, 100_000).kind, "REFUND");
  assert.equal(decideRefund(tx, 100_001).kind, "REJECT");
  assert.equal(decideRefund({ ...tx, amount: 100_000.5 }, 1).kind, "REJECT");
});

test("provider refund transport binds the request and fails closed on uncertain outcomes", async () => {
  const { refundRequestDisposition } = await import("../lib/refund.js");
  for (const code of [200, 201, 202]) assert.equal(refundRequestDisposition(code), "ACCEPTED");
  for (const code of [0, 400, 404, 408, 429, 500, 503]) assert.equal(refundRequestDisposition(code), "RECONCILE");

  const request = {
    jobId: "job_1",
    refundRef: "REFUND-job_1-25000-0",
    amount: 25000,
    currency: "UGX",
    providerReferenceId: "collection-ref",
    config: {
      baseUrl: "https://sandbox.example",
      apiUser: "test-user",
      apiKey: "test-key",
      subscriptionKey: "test-subscription-key",
      environment: "sandbox",
    },
  };
  const calls = [];
  const accepted = await requestRefundFromProvider(request, async (url, body, options) => {
    calls.push({ url, body, options });
    return calls.length === 1
      ? { status: 200, data: { access_token: "test-access-token" } }
      : { status: 202 };
  });
  assert.deepEqual(accepted, { kind: "ACCEPTED", providerStatus: 202 });
  assert.equal(calls.length, 2, "token is fetched before exactly one refund request");
  assert.equal(calls[0].url, "https://sandbox.example/collection/token/");
  assert.deepEqual(calls[0].body, {});
  assert.equal(calls[0].options.headers.Authorization,
    `Basic ${Buffer.from("test-user:test-key").toString("base64")}`);
  assert.equal(calls[0].options.headers["Ocp-Apim-Subscription-Key"], "test-subscription-key");
  assert.equal(calls[0].options.timeout, 15000);
  assert.equal(calls[0].options.validateStatus(), true);
  assert.equal(calls[1].url,
    "https://sandbox.example/collection/v1_0/requesttopay/collection-ref/refund");
  assert.deepEqual(calls[1].body, buildRefundPayload(25000, "UGX", "job_1"));
  assert.equal(calls[1].options.headers.Authorization, "Bearer test-access-token");
  assert.equal(calls[1].options.headers["X-Reference-Id"], request.refundRef);
  assert.equal(calls[1].options.headers["X-Target-Environment"], "sandbox");
  assert.equal(calls[1].options.headers["Ocp-Apim-Subscription-Key"], "test-subscription-key");
  assert.equal(calls[1].options.timeout, 20000);

  const tokenFailureCases = [
    async () => { throw new Error("stub token transport failure"); },
    async () => ({ status: 401, data: {} }),
    async () => ({ status: 200, data: {} }),
  ];
  for (const respondToToken of tokenFailureCases) {
    let tokenCalls = 0;
    const outcome = await requestRefundFromProvider(request, async () => {
      tokenCalls += 1;
      return respondToToken();
    });
    assert.deepEqual(outcome, { kind: "TOKEN_FAILED" });
    assert.equal(tokenCalls, 1, "failed authentication must not send a refund request");
  }

  for (const providerResponse of [
    { status: 400 }, { status: 408 }, { status: 429 }, { status: 500 }, { status: 503 },
  ]) {
    let providerCalls = 0;
    const outcome = await requestRefundFromProvider(request, async () => {
      providerCalls += 1;
      return providerCalls === 1
        ? { status: 200, data: { access_token: "test-access-token" } }
        : providerResponse;
    });
    assert.deepEqual(outcome, { kind: "OUTCOME_UNVERIFIED", providerStatus: providerResponse.status });
    assert.equal(providerCalls, 2);
  }

  let disconnectedCalls = 0;
  const disconnected = await requestRefundFromProvider(request, async () => {
    disconnectedCalls += 1;
    if (disconnectedCalls === 1) return { status: 200, data: { access_token: "test-access-token" } };
    throw new Error("stub refund transport timeout");
  });
  assert.deepEqual(disconnected, { kind: "OUTCOME_UNVERIFIED", providerStatus: 0 });
  assert.equal(disconnectedCalls, 2);
});
