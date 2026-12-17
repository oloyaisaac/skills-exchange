/**
 * Webhook security, delivery tracking, cost accounting and batching.
 *
 * Every case here maps to a listed Part G requirement: "valid, invalid, missing signature, replayed,
 * duplicate, unknown ID" for webhooks, and the cost/abuse caps. All executed.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

import {
  canonicalDeliveryEvent,
  computeSignature,
  parseSignatureHeader,
  verifyWebhook,
  ReplayCache,
  WEBHOOK_TOLERANCE_SECONDS,
} from "../lib/messaging/webhookSignature.js";
import {
  recordAccepted,
  recordFailed,
  applyObservation,
  webhookDedupeKey,
  isStale,
  countsAsReached,
  dayKey,
  addToDay,
  costRefusal,
  costLimitsFromEnv,
  walletHealth,
  DEFAULT_COST_LIMITS,
} from "../lib/messaging/deliveryTracking.js";
import {
  resolveBatchPolicy,
  batchPolicyFromEnv,
  nextGroup,
  shouldExpand,
  chunk,
  assertSingleProvider,
  DEFAULT_BATCH_POLICY,
} from "../lib/messaging/batching.js";

const SECRET = "whsec_test_0123456789abcdef";
const NOW_SECONDS = 1_760_425_200;

/** A documented envelope, byte-for-byte as the provider sends it. */
const RAW_BODY = JSON.stringify({
  event: "sms.delivered",
  event_id: "evt_test_9a8b7c6d5e4f",
  timestamp: "2026-10-31T08:00:00.000Z",
  data: {
    message_id: "msg_test_1a2b3c4d",
    recipient: "+256750625684",
    sender_id: "UGATEXT",
    status: "delivered",
    network: "MTN_UGANDA",
    mode: "live",
    segments: 1,
    units_used: 1,
    cost_ugx: 25,
    currency: "UGX",
    provider_reference: "pdr_test_1a2b3c4d",
    delivered_at: "2026-10-31T08:00:00.000Z",
    failure_reason: null,
  },
});

function sign(body, timestamp = NOW_SECONDS, secret = SECRET) {
  return `t=${timestamp},v1=${computeSignature(secret, timestamp, body)}`;
}

// ---------------------------------------------------------------------------------------------
// Webhook: signature header parsing
// ---------------------------------------------------------------------------------------------

test("the signature header parses the documented t=...,v1=... form", () => {
  const parsed = parseSignatureHeader("t=1760425200,v1=5d41402abc4b2a76");
  assert.deepEqual(parsed, { timestamp: 1760425200, signature: "5d41402abc4b2a76" });
});

test("a reversed pair order still parses, because member order is not part of the contract", () => {
  const parsed = parseSignatureHeader("v1=5d41402abc,v1b=ignored,t=1760425200");
  assert.equal(parsed?.timestamp, 1760425200);
  assert.equal(parsed?.signature, "5d41402abc");
});

test("malformed headers are rejected, never passed through", () => {
  for (const header of [undefined, "", "   ", "garbage", "t=,v1=", "t=abc,v1=def", "t=1760425200", "v1=abc"]) {
    assert.equal(parseSignatureHeader(header), null, `expected ${String(header)} to be rejected`);
  }
  // A non-hex digest cannot be a SHA-256 hex output.
  assert.equal(parseSignatureHeader("t=1760425200,v1=zzzz"), null);
});

// ---------------------------------------------------------------------------------------------
// Webhook: verification
// ---------------------------------------------------------------------------------------------

test("a correctly signed request is accepted", () => {
  const result = verifyWebhook({
    signatureHeader: sign(RAW_BODY),
    rawBody: RAW_BODY,
    secret: SECRET,
    nowSeconds: NOW_SECONDS,
  });
  assert.equal(result.ok, true);
  assert.equal(result.timestamp, NOW_SECONDS);
});

test("the digest matches the provider's documented construction", () => {
  // Independently recompute what the docs describe: HMAC-SHA256 over "<t>.<rawBody>".
  const expected = createHmac("sha256", SECRET).update(`${NOW_SECONDS}.${RAW_BODY}`).digest("hex");
  assert.equal(computeSignature(SECRET, NOW_SECONDS, RAW_BODY), expected);
});

test("a missing signature is rejected", () => {
  const result = verifyWebhook({
    signatureHeader: undefined,
    rawBody: RAW_BODY,
    secret: SECRET,
    nowSeconds: NOW_SECONDS,
  });
  assert.deepEqual(result, { ok: false, reason: "missing_signature" });
});

test("an invalid signature is rejected", () => {
  const result = verifyWebhook({
    signatureHeader: sign(RAW_BODY, NOW_SECONDS, "whsec_the_wrong_secret_value"),
    rawBody: RAW_BODY,
    secret: SECRET,
    nowSeconds: NOW_SECONDS,
  });
  assert.deepEqual(result, { ok: false, reason: "invalid_signature" });
});

test("a body altered after signing is rejected", () => {
  const tampered = RAW_BODY.replace('"delivered"', '"failed"');
  const result = verifyWebhook({
    signatureHeader: sign(RAW_BODY),
    rawBody: tampered,
    secret: SECRET,
    nowSeconds: NOW_SECONDS,
  });
  assert.deepEqual(result, { ok: false, reason: "invalid_signature" });
});

test("re-serialising the JSON breaks verification, which is why the raw body is required", () => {
  const reserialised = JSON.stringify(JSON.parse(RAW_BODY), null, 2);
  const result = verifyWebhook({
    signatureHeader: sign(RAW_BODY),
    rawBody: reserialised,
    secret: SECRET,
    nowSeconds: NOW_SECONDS,
  });
  assert.equal(result.ok, false);
});

test("an unconfigured secret fails closed rather than trusting everything", () => {
  for (const secret of [undefined, ""]) {
    const result = verifyWebhook({
      signatureHeader: sign(RAW_BODY),
      rawBody: RAW_BODY,
      secret,
      nowSeconds: NOW_SECONDS,
    });
    assert.deepEqual(result, { ok: false, reason: "missing_secret" });
  }
});

test("a timestamp older than the 5-minute window is a replay and is rejected", () => {
  const old = NOW_SECONDS - WEBHOOK_TOLERANCE_SECONDS - 1;
  const result = verifyWebhook({
    signatureHeader: sign(RAW_BODY, old),
    rawBody: RAW_BODY,
    secret: SECRET,
    nowSeconds: NOW_SECONDS,
  });
  assert.deepEqual(result, { ok: false, reason: "timestamp_too_old" });
});

test("a timestamp just inside the window is still accepted", () => {
  const fresh = NOW_SECONDS - WEBHOOK_TOLERANCE_SECONDS + 1;
  const result = verifyWebhook({
    signatureHeader: sign(RAW_BODY, fresh),
    rawBody: RAW_BODY,
    secret: SECRET,
    nowSeconds: NOW_SECONDS,
  });
  assert.equal(result.ok, true);
});

test("a far-future timestamp is rejected so a captured request cannot stay fresh forever", () => {
  const result = verifyWebhook({
    signatureHeader: sign(RAW_BODY, NOW_SECONDS + 10_000),
    rawBody: RAW_BODY,
    secret: SECRET,
    nowSeconds: NOW_SECONDS,
  });
  assert.deepEqual(result, { ok: false, reason: "timestamp_in_future" });
});

test("the signature is checked before the clock, so the clock cannot be used as an oracle", () => {
  // Wrong signature AND an old timestamp: the reported reason must be the signature, not the age.
  const result = verifyWebhook({
    signatureHeader: sign(RAW_BODY, NOW_SECONDS - 10_000, "whsec_wrong"),
    rawBody: RAW_BODY,
    secret: SECRET,
    nowSeconds: NOW_SECONDS,
  });
  assert.deepEqual(result, { ok: false, reason: "invalid_signature" });
});

test("a signature of the wrong length is rejected without throwing", () => {
  const result = verifyWebhook({
    signatureHeader: `t=${NOW_SECONDS},v1=abcd`,
    rawBody: RAW_BODY,
    secret: SECRET,
    nowSeconds: NOW_SECONDS,
  });
  assert.deepEqual(result, { ok: false, reason: "invalid_signature" });
});

test("the replay cache accepts once and refuses thereafter, and stays bounded", () => {
  const cache = new ReplayCache(3, 1_000);
  assert.equal(cache.accept("del_1", 1000), true);
  assert.equal(cache.accept("del_1", 1001), false);
  assert.equal(cache.accept("del_2", 1002), true);
  assert.equal(cache.accept("del_3", 1003), true);
  assert.equal(cache.accept("del_4", 1004), true);
  // Bounded: an attacker-chosen id must not grow the map without limit.
  assert.equal(cache.size, 3);
  // Entries expire.
  assert.equal(cache.accept("del_1", 10_000), true);
});

// ---------------------------------------------------------------------------------------------
// Delivery tracking
// ---------------------------------------------------------------------------------------------

const baseMessage = {
  id: "jobalert_job1_uid1_1",
  notificationId: "jobalert_job1_uid1_1",
  provider: "ugatext",
  recipientMasked: "+2567•••3456",
  purpose: "job_alert",
  idempotencyKey: "jobalert_job1_uid1_1",
  createdAt: NOW_SECONDS * 1000,
};

const acceptedReceipt = {
  providerMessageId: "msg_1",
  status: "queued",
  recipient: "+256772123456",
  segments: 1,
  cost: 25,
  currency: "UGX",
  sandbox: false,
  replayed: false,
};

test("an accepted message starts queued and is not counted as reached", () => {
  const record = recordAccepted(baseMessage, acceptedReceipt);
  assert.equal(record.status, "queued");
  assert.equal(record.providerMessageId, "msg_1");
  assert.equal(record.cost, 25);
  assert.equal(countsAsReached(record), false);
});

test("a failed send keeps an honest unknown status and invents no provider id", () => {
  const record = recordFailed(baseMessage, {
    kind: "TIMEOUT",
    reason: "no response",
    attempts: 3,
    at: NOW_SECONDS * 1000 + 5,
  });
  assert.equal(record.status, "unknown");
  assert.equal(record.cost, 0);
  assert.equal(record.attempts, 3);
  assert.equal(record.providerMessageId, undefined);
  // An unknown outcome must not be reported as a delivery failure.
  assert.notEqual(record.status, "failed");
});

test("a delivered webhook advances the message and marks it reached", () => {
  const record = recordAccepted(baseMessage, acceptedReceipt);
  const next = applyObservation(record, {
    providerMessageId: "msg_1",
    status: "delivered",
    cost: 25,
    segments: 1,
    occurredAt: NOW_SECONDS * 1000 + 500,
    eventId: "evt_1",
  });
  assert.ok(next);
  assert.equal(next.status, "delivered");
  assert.equal(countsAsReached(next), true);
  // The internal notification id survives every transition.
  assert.equal(next.notificationId, "jobalert_job1_uid1_1");
});

test("a duplicate webhook changes nothing and returns null", () => {
  const record = recordAccepted(baseMessage, acceptedReceipt);
  const observation = {
    providerMessageId: "msg_1",
    status: "delivered",
    occurredAt: NOW_SECONDS * 1000 + 500,
  };
  const first = applyObservation(record, observation);
  assert.ok(first);
  // Second application of the same fact: no document write, so no updatedAt churn.
  assert.equal(applyObservation(first, observation), null);
});

test("an out-of-order queued observation cannot un-deliver a delivered message", () => {
  const delivered = applyObservation(recordAccepted(baseMessage, acceptedReceipt), {
    providerMessageId: "msg_1",
    status: "delivered",
    occurredAt: NOW_SECONDS * 1000 + 500,
  });
  assert.ok(delivered);
  assert.equal(
    applyObservation(delivered, {
      providerMessageId: "msg_1",
      status: "sent",
      occurredAt: NOW_SECONDS * 1000 + 900,
    }),
    // `sent` is below `delivered` in the ordering, so this is a no-op.
    null
  );
});

test("an observation for a different message cannot mutate this one", () => {
  const record = recordAccepted(baseMessage, acceptedReceipt);
  assert.equal(
    applyObservation(record, {
      providerMessageId: "msg_OTHER",
      status: "failed",
      failureReason: "someone else's message",
      occurredAt: NOW_SECONDS * 1000,
    }),
    null
  );
});

test("a failure keeps the provider's reason", () => {
  const next = applyObservation(recordAccepted(baseMessage, acceptedReceipt), {
    providerMessageId: "msg_1",
    status: "failed",
    failureReason: "unallocated number",
    occurredAt: NOW_SECONDS * 1000 + 100,
  });
  assert.ok(next);
  assert.equal(next.status, "failed");
  assert.equal(next.failureReason, "unallocated number");
});

test("webhook de-duplication prefers the provider event id and falls back deterministically", () => {
  assert.equal(
    webhookDedupeKey({ providerMessageId: "m", status: "delivered", occurredAt: 1, eventId: "evt_9" }),
    "evt_evt_9"
  );
  const fallback = webhookDedupeKey({ providerMessageId: "m", status: "delivered", occurredAt: 7 });
  assert.equal(fallback, webhookDedupeKey({ providerMessageId: "m", status: "delivered", occurredAt: 7 }));
});

test("a message stuck in queued becomes stale so it stops counting as merely slow", () => {
  const record = recordAccepted(baseMessage, acceptedReceipt);
  assert.equal(isStale(record, record.createdAt + 1000, 60_000), false);
  assert.equal(isStale(record, record.createdAt + 61_000, 60_000), true);
});

// ---------------------------------------------------------------------------------------------
// Cost accounting
// ---------------------------------------------------------------------------------------------

test("the day key is UTC so a host timezone cannot shift a billing day", () => {
  assert.equal(dayKey(Date.UTC(2026, 10, 24, 23, 59)), "2026-11-24");
  assert.equal(dayKey(Date.UTC(2026, 10, 25, 0, 1)), "2026-11-25");
});

test("a day's totals accumulate messages, segments and real spend only", () => {
  const paid = recordAccepted(baseMessage, acceptedReceipt);
  const sandbox = recordAccepted(
    { ...baseMessage, id: "jobalert_job2_uid2_1", idempotencyKey: "jobalert_job2_uid2_1" },
    { ...acceptedReceipt, sandbox: true, cost: 0 }
  );

  const first = addToDay(undefined, paid);
  const second = addToDay(first, sandbox);

  assert.equal(second.messages, 2);
  assert.equal(second.sandboxMessages, 1);
  // Sandbox traffic is visible but contributes no spend.
  assert.equal(second.costUgx, 25);
  assert.equal(second.segments, 2);
});

test("cost caps refuse in the documented order", () => {
  const base = {
    monthSpendUgx: 0,
    walletBalanceUgx: 100_000,
    todayCount: 0,
    workerTodayCount: 0,
    clientTodayCount: 0,
    jobCount: 0,
    estimatedCostUgx: 25,
  };

  assert.equal(costRefusal(base, DEFAULT_COST_LIMITS), undefined);

  // Budget first: it stops everything.
  assert.equal(
    costRefusal({ ...base, monthSpendUgx: DEFAULT_COST_LIMITS.monthlyBudgetUgx }, DEFAULT_COST_LIMITS),
    "monthly_budget_exhausted"
  );
  // Then the wallet.
  assert.equal(
    costRefusal({ ...base, walletBalanceUgx: DEFAULT_COST_LIMITS.minWalletBalanceUgx }, DEFAULT_COST_LIMITS),
    "wallet_below_minimum"
  );
  // Then the per-scope caps.
  assert.equal(
    costRefusal({ ...base, todayCount: DEFAULT_COST_LIMITS.maxSmsPerDay }, DEFAULT_COST_LIMITS),
    "daily_cap"
  );
  assert.equal(
    costRefusal(
      { ...base, workerTodayCount: DEFAULT_COST_LIMITS.maxSmsPerWorkerPerDay },
      DEFAULT_COST_LIMITS
    ),
    "worker_cap"
  );
  assert.equal(
    costRefusal(
      { ...base, clientTodayCount: DEFAULT_COST_LIMITS.maxSmsPerClientPerDay },
      DEFAULT_COST_LIMITS
    ),
    "client_cap"
  );
  assert.equal(costRefusal({ ...base, jobCount: DEFAULT_COST_LIMITS.maxSmsPerJob }, DEFAULT_COST_LIMITS), "job_cap");
});

test("an unknown wallet balance does not block sending", () => {
  // A provider outage on the balance endpoint must not stop job alerts.
  const reason = costRefusal(
    {
      monthSpendUgx: 0,
      walletBalanceUgx: undefined,
      todayCount: 0,
      workerTodayCount: 0,
      clientTodayCount: 0,
      jobCount: 0,
      estimatedCostUgx: 25,
    },
    DEFAULT_COST_LIMITS
  );
  assert.equal(reason, undefined);
});

test("cost limits are configurable from the environment", () => {
  const limits = costLimitsFromEnv({
    SMS_MONTHLY_BUDGET_UGX: "500000",
    SMS_MAX_PER_WORKER_DAY: "2",
    SMS_MIN_WALLET_BALANCE_UGX: "nonsense",
  });
  assert.equal(limits.monthlyBudgetUgx, 500_000);
  assert.equal(limits.maxSmsPerWorkerPerDay, 2);
  // An unparseable value falls back rather than becoming zero (which would block every send).
  assert.equal(limits.minWalletBalanceUgx, DEFAULT_COST_LIMITS.minWalletBalanceUgx);
});

test("a zero limit means unlimited, not disabled", () => {
  const limits = { ...DEFAULT_COST_LIMITS, maxSmsPerDay: 0, monthlyBudgetUgx: 0 };
  assert.equal(
    costRefusal(
      {
        monthSpendUgx: 9_999_999,
        walletBalanceUgx: 1_000_000,
        todayCount: 9_999,
        workerTodayCount: 0,
        clientTodayCount: 0,
        jobCount: 0,
        estimatedCostUgx: 25,
      },
      limits
    ),
    undefined
  );
});

test("wallet health distinguishes low from critical and never reports a failed read as empty", () => {
  assert.equal(walletHealth(undefined, DEFAULT_COST_LIMITS).level, "unknown");
  assert.equal(
    walletHealth({ balance: 2_000, ratePerSegment: 25 }, DEFAULT_COST_LIMITS).level,
    "critical"
  );
  assert.equal(walletHealth({ balance: 10_000, ratePerSegment: 25 }, DEFAULT_COST_LIMITS).level, "low");
  assert.equal(walletHealth({ balance: 900_000, ratePerSegment: 25 }, DEFAULT_COST_LIMITS).level, "ok");

  // The message count is derived when the provider does not state it.
  assert.equal(walletHealth({ balance: 25_000, ratePerSegment: 25 }, DEFAULT_COST_LIMITS).estimatedMessages, 1000);
});

// ---------------------------------------------------------------------------------------------
// Batching
// ---------------------------------------------------------------------------------------------

test("an invalid policy throws instead of failing later as 'nobody found'", () => {
  assert.throws(() => resolveBatchPolicy({ radiusLadderKm: [10, 5] }));
  assert.throws(() => resolveBatchPolicy({ radiusLadderKm: [] }));
  assert.throws(() => resolveBatchPolicy({ pushGroupSize: 0 }));
  assert.throws(() => resolveBatchPolicy({ smsGroupSize: 0 }));
  assert.throws(() => resolveBatchPolicy({ maxWorkersPerJob: 0 }));
  assert.throws(() => resolveBatchPolicy({ minResponseRate: 2 }));
});

test("a ladder rung beyond the ceiling is dropped so the runner terminates", () => {
  const policy = resolveBatchPolicy({ radiusLadderKm: [3, 6, 50], maxRadiusKm: 10 });
  assert.deepEqual(policy.radiusLadderKm, [3, 6]);
});

test("an invalid environment override falls back to defaults rather than stopping alerts", () => {
  // A descending ladder is the classic silent killer: it fails as "nobody nearby", not as an error.
  // The ladder is owned by `DISPATCH_RADIUS_LADDER_KM` (one name, one owner), so this asserts the
  // fallback on the knobs this function actually reads.
  const policy = batchPolicyFromEnv({ SMS_MAX_WORKERS_PER_JOB: "0", SMS_PUSH_GROUP_SIZE: "nonsense" });
  assert.deepEqual(policy, DEFAULT_BATCH_POLICY);
});

test("environment overrides are applied when valid", () => {
  const policy = batchPolicyFromEnv({
    SMS_PUSH_GROUP_SIZE: "3",
    SMS_SMS_GROUP_SIZE: "8",
    SMS_MAX_WORKERS_PER_JOB: "25",
    SMS_MAX_RADIUS_KM: "8",
  });
  assert.equal(policy.pushGroupSize, 3);
  assert.equal(policy.smsGroupSize, 8);
  assert.equal(policy.maxWorkersPerJob, 25);
});

test("a group is taken from the head of the ranking, skipping anyone already contacted", () => {
  const group = nextGroup({
    ranked: ["u1", "u2", "u3", "u4", "u5", "u6"],
    alreadyContacted: ["u2", "u3"],
    channel: "sms",
    policy: { ...DEFAULT_BATCH_POLICY, smsGroupSize: 3 },
  });
  // The best candidates go first; skipping the contacted ones is what prevents a repeat SMS.
  assert.deepEqual(group, ["u1", "u4", "u5"]);
});

test("the group is empty when everyone has been contacted", () => {
  assert.deepEqual(
    nextGroup({
      ranked: ["u1", "u2"],
      alreadyContacted: ["u1", "u2"],
      channel: "push",
      policy: DEFAULT_BATCH_POLICY,
    }),
    []
  );
});

test("the total worker ceiling stops expansion even when the ladder has rungs left", () => {
  const result = shouldExpand({
    totalContacted: 40,
    lastGroupSize: 10,
    lastGroupResponded: 5,
    nextRadiusKm: 12,
    policy: { ...DEFAULT_BATCH_POLICY, maxWorkersPerJob: 40 },
  });
  assert.equal(result.expand, false);
  assert.equal(result.reason, "max_workers_reached");
});

test("expansion stops when the radius ladder is exhausted", () => {
  const result = shouldExpand({
    totalContacted: 10,
    lastGroupSize: 5,
    lastGroupResponded: 3,
    nextRadiusKm: undefined,
    policy: DEFAULT_BATCH_POLICY,
  });
  assert.equal(result.expand, false);
  assert.equal(result.reason, "radius_exhausted");
});

test("expansion stops when the last group ignored the alert", () => {
  const result = shouldExpand({
    totalContacted: 10,
    lastGroupSize: 10,
    lastGroupResponded: 0,
    nextRadiusKm: 12,
    policy: DEFAULT_BATCH_POLICY,
  });
  assert.equal(result.expand, false);
  assert.equal(result.reason, "response_below_threshold");
});

test("expansion continues while the last group engaged", () => {
  const result = shouldExpand({
    totalContacted: 10,
    lastGroupSize: 10,
    lastGroupResponded: 3,
    nextRadiusKm: 12,
    policy: DEFAULT_BATCH_POLICY,
  });
  assert.equal(result.expand, true);
});

test("an empty ring at this radius still allows a wider one", () => {
  const result = shouldExpand({
    totalContacted: 0,
    lastGroupSize: 0,
    lastGroupResponded: 0,
    nextRadiusKm: 6,
    policy: DEFAULT_BATCH_POLICY,
  });
  assert.equal(result.expand, true);
  assert.equal(result.reason, "no_candidates_at_this_radius");
});

test("chunking is exact and refuses a zero size", () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunk([], 3), []);
  assert.throws(() => chunk([1], 0));
});

test("two providers for one logical send is refused — the no-duplicate rule", () => {
  assert.throws(
    () => assertSingleProvider(["ugatext", "unsupported-provider"], "dual send"),
    /one provider/
  );
  // The same provider twice is still one provider (a retry).
  assert.doesNotThrow(() => assertSingleProvider(["ugatext", "ugatext"], "retry"));
  assert.doesNotThrow(() => assertSingleProvider(["ugatext"], "single"));
});


// ---------------------------------------------------------------------------------------------
// MSG-025: the provider accepts `message.*` as a documented alias of `sms.*`
// ---------------------------------------------------------------------------------------------
//
// `https://docs.ugatext.com/sms/webhooks` says it outright: "The `message.*` names are accepted
// aliases of the `sms.*` names." The handler gated on the literal `sms.` prefix, so a
// `message.delivered` webhook was answered 200 `{ignored}` and discarded. The provider stops
// retrying, the delivery is never recorded, and the message ages into `unknown` at the staleness
// sweep -- a delivery that demonstrably happened reported as "no confirmation".

test("a documented message.* alias resolves to the canonical sms.* event", () => {
  for (const [alias, canonical] of [
    ["message.sent", "sms.sent"],
    ["message.delivered", "sms.delivered"],
    ["message.failed", "sms.failed"],
  ]) {
    assert.equal(canonicalDeliveryEvent(alias), canonical, `${alias} is the documented alias of ${canonical}`);
  }
});

test("the sms.* names still resolve to themselves", () => {
  for (const name of ["sms.sent", "sms.delivered", "sms.failed"]) {
    assert.equal(canonicalDeliveryEvent(name), name);
  }
});

test("a non-delivery event is not invented into one", () => {
  // `wallet.topup`, `payment.completed` and `balance.low` are acknowledged, not acted on. An
  // unknown `sms.*` must not become an observation either -- that would mutate a message on a name
  // nobody documented.
  for (const event of ["wallet.topup", "payment.completed", "balance.low", "sms.unknown", "message.unknown", "", null, 42]) {
    assert.equal(canonicalDeliveryEvent(event), null, `${String(event)} is not a delivery observation`);
  }
});

test("the alias is matched case- and whitespace-insensitively", () => {
  // The provider's own enum is lowercase, but a header or a test payload arrives however it does;
  // being strict about nothing costs a dropped delivery.
  assert.equal(canonicalDeliveryEvent("  Message.Delivered  "), "sms.delivered");
});
