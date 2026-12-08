/**
 * MSG-029 (S-2): the Africa's Talking fallback is now a provider like any other.
 *
 * The defect this locks down: the fallback leg of `sendSmsAlert` called `createSmsSender` directly and
 * returned `result.ok`, so a fallback send produced **no** `sms_messages` row, **no** `sms_cost_daily`
 * increment, **no** provider index entry and no dedupe. The tests below assert the adapter's contract
 * and then assert, end to end through `sendOne`, that a legacy send is costed and traceable exactly like
 * a modern one -- because that is the property the fix exists to establish.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  createLegacyProvider,
  classifyLegacyFailure,
  LEGACY_ESTIMATED_COST_PER_SEGMENT_UGX,
} from "../lib/messaging/legacyProvider.js";
import { sendOne, firestoreStore } from "../lib/messaging/service.js";
import { SmsProviderError } from "../lib/messaging/smsProvider.js";
import { DEFAULT_COST_LIMITS } from "../lib/messaging/deliveryTracking.js";

const ENV = { AFRICASTALKING_API_KEY: "test-key-0000000000", AFRICASTALKING_USERNAME: "SkillsExchange" };

/** An AT-shaped success body: 200 with a recipient entry, which is `parseSmsResponse`'s success shape. */
function atSuccess(messageId = "ATXid_abc123") {
  return {
    status: 200,
    data: { SMSMessageData: { Recipients: [{ status: "Success", messageId }] } },
  };
}

function inMemoryStore() {
  const docs = new Map();
  return {
    docs,
    get: async (path) => (docs.has(path) ? docs.get(path) : null),
    set: async (path, data) => {
      docs.set(path, data);
    },
    increment: async (path, field, by) => {
      const current = docs.get(path) ?? {};
      docs.set(path, { ...current, [field]: (Number(current[field]) || 0) + by });
    },
    create: async (path, data) => {
      if (docs.has(path)) return false;
      docs.set(path, data);
      return true;
    },
    list: async () => [],
  };
}

test("MSG-028: loadUgaTextConfig refuses a provider with no sender ID, which is why S-1 sent nothing", async () => {
  // The chain that made the defect invisible: credentials correct, sender ID empty, provider null, every
  // caller treating null as an ordinary state. Asserted here rather than only in the configuration test
  // because this is the *provider* contract the alert path depends on.
  const { loadUgaTextConfig } = await import("../lib/messaging/ugatextProvider.js");

  const credentials = { UGATEXT_CLIENT_ID: "abc1234567", UGATEXT_CLIENT_SECRET: "s".repeat(24) };
  assert.equal(loadUgaTextConfig(credentials), null, "no sender ID means no provider, not a broken one");

  const withSender = loadUgaTextConfig({ ...credentials, UGATEXT_SENDER_ID: "SKILLEX" });
  assert.ok(withSender, "a sender ID is what makes the provider constructible");
  assert.equal(withSender.senderId, "SKILLEX");

  // And a malformed one is refused just as firmly as a missing one -- the provider must never send under
  // a value UgaText cannot have approved.
  assert.equal(loadUgaTextConfig({ ...credentials, UGATEXT_SENDER_ID: "WAY-TOO-LONG-ID" }), null);
  assert.equal(loadUgaTextConfig({ ...credentials, UGATEXT_SENDER_ID: "SK" }), null);
});

test("a successful legacy send produces an acceptance receipt, not a delivery claim", async () => {
  const provider = createLegacyProvider({ transport: async () => atSuccess(), env: ENV });
  assert.ok(provider);
  assert.equal(provider.name, "africastalking", "the record must name the provider that actually sent");

  const receipt = await provider.send({
    to: "+256772123456",
    message: "Skills Exchange SOS: test",
    idempotencyKey: "alert-key",
    notificationId: "alert-key",
  });

  assert.equal(receipt.status, "queued", "AT answering Success is acceptance, never delivery");
  assert.equal(receipt.providerMessageId, "ATXid_abc123", "the id must be captured for correlation");
  assert.equal(receipt.currency, "UGX");
  assert.equal(receipt.sandbox, false);
  assert.equal(receipt.segments, 1);
  assert.equal(receipt.cost, LEGACY_ESTIMATED_COST_PER_SEGMENT_UGX);
});

test("a provider rejection throws a typed error rather than returning ok:false", async () => {
  const provider = createLegacyProvider({
    transport: async () => ({
      status: 200,
      data: { SMSMessageData: { Recipients: [{ status: "InvalidPhoneNumber" }] } },
    }),
    env: ENV,
  });
  assert.ok(provider);

  await assert.rejects(
    () =>
      provider.send({
        to: "+256772123456",
        message: "test",
        idempotencyKey: "k",
        notificationId: "k",
      }),
    (error) => {
      assert.ok(error instanceof SmsProviderError, "the shared vocabulary is what callers branch on");
      assert.equal(error.kind, "INVALID_NUMBER");
      return true;
    }
  );
});

test("a transport failure is classified, never swallowed into a success", async () => {
  const provider = createLegacyProvider({
    transport: async () => {
      throw new Error("socket hang up");
    },
    env: ENV,
  });
  assert.ok(provider);
  await assert.rejects(
    () => provider.send({ to: "+256772123456", message: "t", idempotencyKey: "k", notificationId: "k" }),
    (error) => error instanceof SmsProviderError && error.kind === "NETWORK"
  );
});

test("failure classification covers the shapes sms.ts actually produces", () => {
  assert.equal(classifyLegacyFailure("provider status 401"), "AUTH");
  assert.equal(classifyLegacyFailure("Insufficient credit"), "BALANCE");
  assert.equal(classifyLegacyFailure("no recipients in provider response"), "INVALID_NUMBER");
  assert.equal(classifyLegacyFailure("Invalid phone number"), "INVALID_NUMBER");
  assert.equal(classifyLegacyFailure("sender id not allowed"), "INVALID_SENDER");
  assert.equal(classifyLegacyFailure("rate limited"), "RATE_LIMIT");
  assert.equal(classifyLegacyFailure("request timed out"), "TIMEOUT");
  assert.equal(classifyLegacyFailure("something new"), "SERVER", "unknown must be retryable, not silent");
});

test("status and balance answer undefined rather than inventing a value", async () => {
  // The honest-answer rule: no AT status endpoint is wired and no balance call exists, so claiming
  // either would fabricate evidence. `undefined` is what `sweepSmsStatus` and the wallet monitor
  // already treat as "provider cannot answer".
  const provider = createLegacyProvider({ transport: async () => atSuccess(), env: ENV });
  assert.ok(provider);
  assert.equal(await provider.status("ATXid_abc123"), undefined);
  assert.equal(await provider.balance(), undefined);
});

test("an unconfigured environment yields no provider, not a provider that fails at send time", () => {
  assert.equal(createLegacyProvider({ transport: async () => atSuccess(), env: {} }), null);
  assert.equal(
    createLegacyProvider({ transport: async () => atSuccess(), env: { AFRICASTALKING_API_KEY: "x" } }),
    null,
    "a half-configured pair is not a provider"
  );
});

test("END TO END: a legacy send through sendOne writes a cost row and a traceable message", async () => {
  // This is the assertion the whole of S-2 reduces to. Before the fix, this send produced nothing in
  // either collection.
  const store = inMemoryStore();
  const provider = createLegacyProvider({ transport: async () => atSuccess("ATXid_e2e"), env: ENV });
  assert.ok(provider);

  const now = Date.UTC(2026, 10, 24, 9, 0, 0);
  const outcome = await sendOne({
    store,
    provider,
    limits: DEFAULT_COST_LIMITS,
    counters: {
      monthSpendUgx: 0,
      walletBalanceUgx: undefined,
      todayCount: 0,
      workerTodayCount: 0,
      clientTodayCount: 0,
      jobCount: 0,
    },
    message: {
      id: "alert-abc-legacy",
      notificationId: "alert-abc-legacy",
      purpose: "security_alert",
      to: "+256772123456",
      body: "Skills Exchange SOS: a participant raised an emergency.",
    },
    now,
  });

  assert.equal(outcome.ok, true);

  const record = store.docs.get("sms_messages/alert-abc-legacy");
  assert.ok(record, "a fallback send must leave a message record");
  assert.equal(record.provider, "africastalking", "the record must name the provider used");
  assert.equal(record.providerMessageId, "ATXid_e2e");
  assert.equal(record.cost, LEGACY_ESTIMATED_COST_PER_SEGMENT_UGX);
  assert.equal(record.status, "queued");
  assert.equal(record.sandbox, false);

  const cost = store.docs.get("sms_cost_daily/2026-11-24");
  assert.ok(cost, "a fallback send must contribute to the daily cost ledger");
  assert.equal(
    cost.costUgx ?? cost.totalCostUgx ?? cost.cost,
    LEGACY_ESTIMATED_COST_PER_SEGMENT_UGX,
    "the ledger must carry the amount, under whichever field name addToDay uses"
  );

  assert.ok(
    store.docs.has("sms_provider_index/ATXid_e2e"),
    "the provider id must be indexed, or no receipt can ever be correlated"
  );
});

test("a legacy send that the provider refuses still leaves a failed record, not silence", async () => {
  const store = inMemoryStore();
  const provider = createLegacyProvider({
    transport: async () => ({ status: 500, data: {} }),
    env: ENV,
  });
  assert.ok(provider);

  const outcome = await sendOne({
    store,
    provider,
    limits: DEFAULT_COST_LIMITS,
    counters: {
      monthSpendUgx: 0,
      walletBalanceUgx: undefined,
      todayCount: 0,
      workerTodayCount: 0,
      clientTodayCount: 0,
      jobCount: 0,
    },
    message: {
      id: "alert-fail-legacy",
      notificationId: "alert-fail-legacy",
      purpose: "security_alert",
      to: "+256772123456",
      body: "Skills Exchange SOS: test.",
    },
    now: Date.UTC(2026, 10, 24, 9, 5, 0),
  });

  assert.equal(outcome.ok, false);
  const record = store.docs.get("sms_messages/alert-fail-legacy");
  assert.ok(record, "a failed attempt is evidence and must be recorded");
  assert.notEqual(record.status, "delivered");
  assert.ok(!store.docs.has("sms_cost_daily/2026-11-24"), "nothing sent, so nothing is billed");
});

// ---- MSG-036 was WITHDRAWN: a replay guard here cannot tell a retry from a new alert -----------
//
// This block previously asserted that `sendOne` should reuse an already-accepted record for the same
// idempotency key instead of calling the provider. The reasoning looked sound -- Africa's Talking has no
// idempotency cache, so a re-send bills twice -- and it caused a worse bug, caught by the SOS emulator
// suite on PR #195:
//
// `alertIdempotencyKey` is `alert_{purpose}_{msisdn}_{minute}`. It is a time-bucket dedupe key, NOT a
// message identity, and `sms_messages/{key}` is deliberately overwritten on every attempt within that
// minute. So the guard found the record of a DIFFERENT, earlier, successful alert to the same numbers in
// the same minute, returned it as `ok: true`, and `sendSmsAlert` reported SENT for an alert whose own
// provider call had failed. The SOS incident page would then read SENT with delivered > 0 while nothing
// had reached the dispatch desk.
//
// That is strictly worse than the double-bill it prevented, and it is the same class as MSG-034: a
// safety-critical path reporting success it did not achieve. The guard is therefore withdrawn rather
// than patched, because no available signal distinguishes "a retry of this same send" from "a new alert
// that happens to share a bucket": the record carries no per-send identity to compare against.
//
// What actually limits the double-send today, and must be preserved:
//   - `fallbackPermitted` refuses to fall back on TIMEOUT and NETWORK (MSG-023), the two kinds where the
//     outcome is unknown. This is the real protection and it is tested.
//   - The other legs fail *before* reaching the provider (COST_REFUSED, UNSAFE_CONTENT, NOT_CONFIGURED),
//     so there is no first send to duplicate.
//
// A correct replay guard needs a per-send id in the message document (e.g. an incident id) and a
// caller that supplies it. That is a queue-identity change, not a guard, and it is out of scope here.
// Tracked as an open item rather than silently dropped.

// ---- MSG-034: the one sanctioned wording waiver, and its exact boundary ------------------------

function emptyStore() {
  return {
    docs: new Map(),
    get: async () => null,
    set: async () => {},
    increment: async () => {},
    create: async () => true,
    list: async () => [],
  };
}

const ALERT_COUNTERS = {
  monthSpendUgx: 0,
  walletBalanceUgx: undefined,
  todayCount: 0,
  workerTodayCount: 0,
  clientTodayCount: 0,
  jobCount: 0,
};

const UNLIMITED = {
  monthlyBudgetUgx: 0,
  minWalletBalanceUgx: 0,
  maxSmsPerWorkerPerDay: 0,
  maxSmsPerJob: 0,
  maxSmsPerClientPerDay: 0,
  maxSmsPerDay: 0,
};

test("MSG-034: an SOS body with an address-shaped district is SENT, not refused", async () => {
  // The regression this exists for: before the waiver, `sendOne` returned UNSAFE_CONTENT and the
  // emergency alert was never transmitted. A safety feature silently disabled by a copy rule.
  const provider = createLegacyProvider({ transport: async () => atSuccess(), env: ENV });
  assert.ok(provider);
  const outcome = await sendOne({
    store: emptyStore(),
    provider,
    limits: UNLIMITED,
    counters: ALERT_COUNTERS,
    message: {
      id: "sos-address-district",
      notificationId: "sos-address-district",
      purpose: "security_alert",
      to: "+256772123456",
      body: "Skills Exchange SOS: a participant raised an emergency. Job job_9, Plot 5 Kampala. Location 0.1000, 32.5000. Open the dispatch desk now.",
    },
    now: Date.UTC(2026, 10, 24, 10, 0, 0),
  });
  assert.equal(outcome.ok, true, "an emergency must not be refused for a street-address keyword");
});

test("MSG-034: the waiver NEVER covers a phone number, a National ID, or a false promise", async () => {
  // These are the rules with a privacy or consumer-protection consequence. They stay refused for every
  // purpose, including emergency alerts -- being in danger is not a reason to disclose a NIN.
  const provider = createLegacyProvider({ transport: async () => atSuccess(), env: ENV });
  assert.ok(provider);

  const bodies = {
    contains_phone_number: "SOS: call 0772123456 now.",
    contains_national_id: "SOS: NIN CM1234567890ABC on file.",
    promises_selection: "SOS: you have been selected.",
  };

  for (const [rule, body] of Object.entries(bodies)) {
    const outcome = await sendOne({
      store: emptyStore(),
      provider,
      limits: UNLIMITED,
      counters: ALERT_COUNTERS,
      message: {
        id: `sos-${rule}`,
        notificationId: `sos-${rule}`,
        purpose: "security_alert",
        to: "+256772123456",
        body,
      },
      now: Date.UTC(2026, 10, 24, 10, 5, 0),
    });
    assert.equal(outcome.ok, false, `${rule} must still refuse an alert`);
    assert.equal(outcome.errorKind, "UNSAFE_CONTENT", `${rule} must refuse as UNSAFE_CONTENT`);
  }
});

test("MSG-034: a job alert gains nothing from the waiver", async () => {
  // `job_alert` is not in the waivable set. A marketing/job body must still be refused for a street
  // address and for a second segment, exactly as before MSG-034.
  const provider = createLegacyProvider({ transport: async () => atSuccess(), env: ENV });
  assert.ok(provider);

  const multi = await sendOne({
    store: emptyStore(),
    provider,
    limits: UNLIMITED,
    counters: ALERT_COUNTERS,
    message: {
      id: "job-multi",
      notificationId: "job-multi",
      purpose: "job_alert",
      to: "+256772123456",
      body: "A".repeat(170),
    },
    now: Date.UTC(2026, 10, 24, 10, 10, 0),
  });
  assert.equal(multi.ok, false);
  assert.equal(multi.errorKind, "UNSAFE_CONTENT");
});

test("the legacy provider participates in the wording guard like every other provider", async () => {
  // The guard lives in `sendOne`, so making AT a provider gave it this for free -- which is the
  // structural argument for the adapter over a second ad-hoc call site. A body carrying a phone number
  // must be refused BEFORE the transport is reached, so no credit is spent on it.
  const store = inMemoryStore();
  let transportCalled = false;
  const provider = createLegacyProvider({
    transport: async () => {
      transportCalled = true;
      return atSuccess();
    },
    env: ENV,
  });
  assert.ok(provider);

  const outcome = await sendOne({
    store,
    provider,
    limits: DEFAULT_COST_LIMITS,
    counters: {
      monthSpendUgx: 0,
      walletBalanceUgx: undefined,
      todayCount: 0,
      workerTodayCount: 0,
      clientTodayCount: 0,
      jobCount: 0,
    },
    message: {
      id: "alert-unsafe",
      notificationId: "alert-unsafe",
      purpose: "job_district_alert",
      to: "+256772123456",
      body: "Call the client on 0772123456 about the job.",
    },
    now: Date.UTC(2026, 10, 24, 9, 10, 0),
  });

  assert.equal(outcome.ok, false);
  assert.equal(outcome.errorKind, "UNSAFE_CONTENT");
  assert.equal(transportCalled, false, "a refused body must never reach a billable provider call");
});
