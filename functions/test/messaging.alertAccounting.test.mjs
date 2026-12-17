import test from "node:test";
import assert from "node:assert/strict";

import { createUgaTextProvider, loadUgaTextConfig, classifyFailure as classifyUgaTextFailure } from "../lib/messaging/ugatextProvider.js";
import { sendOne, firestoreStore } from "../lib/messaging/service.js";
import { SmsProviderError } from "../lib/messaging/smsProvider.js";
import { DEFAULT_COST_LIMITS } from "../lib/messaging/deliveryTracking.js";

const ENV = { UGATEXT_CLIENT_ID: "client-id-0001", UGATEXT_CLIENT_SECRET: "secret-0000000000000001", UGATEXT_SENDER_ID: "SKILLS" };
const COST_PER_SEGMENT_UGX = 25;
function createConfiguredProvider({ transport, env }) {
  const config = loadUgaTextConfig(env);
  return config ? createUgaTextProvider(config, transport) : null;
}
function sendSuccess(messageId = "ugt_abc123") {
  return { status: 200, headers: {}, body: JSON.stringify({ success: true, message_id: messageId, status: "queued", segments: 1, cost_ugx: 25 }) };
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

test("a successful UgaText send produces an acceptance receipt, not a delivery claim", async () => {
  const provider = createConfiguredProvider({ transport: async () => sendSuccess(), env: ENV });
  assert.ok(provider);
  assert.equal(provider.name, "ugatext", "the record must name the provider that actually sent");

  const receipt = await provider.send({
    to: "+256772123456",
    message: "Skills Exchange SOS: test",
    idempotencyKey: "alert-key",
    notificationId: "alert-key",
  });

  assert.equal(receipt.status, "queued", "UgaText answering queued is acceptance, never delivery");
  assert.equal(receipt.providerMessageId, "ugt_abc123", "the id must be captured for correlation");
  assert.equal(receipt.currency, "UGX");
  assert.equal(receipt.sandbox, false);
  assert.equal(receipt.segments, 1);
  assert.equal(receipt.cost, COST_PER_SEGMENT_UGX);
});

test("a provider rejection throws a typed error rather than returning ok:false", async () => {
  const provider = createConfiguredProvider({
    transport: async () => ({
      status: 200,
      headers: {}, body: JSON.stringify({ success: false, error: { code: "INVALID_PHONE_NUMBER" } }),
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
  const provider = createConfiguredProvider({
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

test("failure classification preserves UgaText account, number and retryable errors", () => {
  assert.equal(classifyUgaTextFailure(401, "INVALID_API_KEY"), "AUTH");
  assert.equal(classifyUgaTextFailure(402, "INSUFFICIENT_BALANCE"), "BALANCE");
  assert.equal(classifyUgaTextFailure(422, "INVALID_PHONE_NUMBER"), "INVALID_NUMBER");
  assert.equal(classifyUgaTextFailure(403, "SENDER_ID_NOT_APPROVED"), "INVALID_SENDER");
  assert.equal(classifyUgaTextFailure(429, "RATE_LIMIT_EXCEEDED"), "RATE_LIMIT");
  assert.equal(classifyUgaTextFailure(500, "UNKNOWN"), "SERVER");
});

test("status and balance expose provider evidence, not invented delivery", async () => {
  const provider = createConfiguredProvider({ env: ENV, transport: async request => ({
    status: 200, headers: {}, body: JSON.stringify(request.url.includes("/balance")
      ? { balance_ugx: 5000, currency: "UGX" }
      : { message_id: "ugt_abc123", status: "queued" })
  }) });
  assert.equal((await provider.status("ugt_abc123")).status, "queued");
  assert.equal((await provider.balance()).currency, "UGX");
});

test("an unconfigured environment yields no provider, not a provider that fails at send time", () => {
  assert.equal(createConfiguredProvider({ transport: async () => sendSuccess(), env: {} }), null);
  assert.equal(
    createConfiguredProvider({ transport: async () => sendSuccess(), env: { UGATEXT_CLIENT_ID: "x" } }),
    null,
    "a half-configured pair is not a provider"
  );
});

test("END TO END: a UgaText send through sendOne writes a cost row and a traceable message", async () => {
  // This is the assertion the whole of S-2 reduces to. Before the fix, this send produced nothing in
  // either collection.
  const store = inMemoryStore();
  const provider = createConfiguredProvider({ transport: async () => sendSuccess("ugt_e2e"), env: ENV });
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
      id: "alert-abc-UgaText",
      notificationId: "alert-abc-UgaText",
      purpose: "security_alert",
      to: "+256772123456",
      body: "Skills Exchange SOS: a participant raised an emergency.",
    },
    now,
  });

  assert.equal(outcome.ok, true);

  const record = store.docs.get("sms_messages/alert-abc-UgaText");
  assert.ok(record, "a fallback send must leave a message record");
  assert.equal(record.provider, "ugatext", "the record must name the provider used");
  assert.equal(record.providerMessageId, "ugt_e2e");
  assert.equal(record.cost, COST_PER_SEGMENT_UGX);
  assert.equal(record.status, "queued");
  assert.equal(record.sandbox, false);

  const cost = store.docs.get("sms_cost_daily/2026-11-24");
  assert.ok(cost, "a fallback send must contribute to the daily cost ledger");
  assert.equal(
    cost.costUgx ?? cost.totalCostUgx ?? cost.cost,
    COST_PER_SEGMENT_UGX,
    "the ledger must carry the amount, under whichever field name addToDay uses"
  );

  assert.ok(
    store.docs.has("sms_provider_index/ugt_e2e"),
    "the provider id must be indexed, or no receipt can ever be correlated"
  );
});

test("a UgaText send that the provider refuses still leaves a failed record, not silence", async () => {
  const store = inMemoryStore();
  const provider = createConfiguredProvider({
    transport: async () => ({ status: 500, headers: {}, body: "{}" }),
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
      id: "alert-fail-UgaText",
      notificationId: "alert-fail-UgaText",
      purpose: "security_alert",
      to: "+256772123456",
      body: "Skills Exchange SOS: test.",
    },
    now: Date.UTC(2026, 10, 24, 9, 5, 0),
  });

  assert.equal(outcome.ok, false);
  const record = store.docs.get("sms_messages/alert-fail-UgaText");
  assert.ok(record, "a failed attempt is evidence and must be recorded");
  assert.notEqual(record.status, "delivered");
  assert.ok(!store.docs.has("sms_cost_daily/2026-11-24"), "nothing sent, so nothing is billed");
});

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
  const provider = createConfiguredProvider({ transport: async () => sendSuccess(), env: ENV });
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
  const provider = createConfiguredProvider({ transport: async () => sendSuccess(), env: ENV });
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
  const provider = createConfiguredProvider({ transport: async () => sendSuccess(), env: ENV });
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

test("the UgaText provider participates in the wording guard like every other provider", async () => {
  // The guard lives in `sendOne`, so using the UgaText provider gave it this for free -- which is the
  // structural argument for the adapter over a second ad-hoc call site. A body carrying a phone number
  // must be refused BEFORE the transport is reached, so no credit is spent on it.
  const store = inMemoryStore();
  let transportCalled = false;
  const provider = createConfiguredProvider({
    transport: async () => {
      transportCalled = true;
      return sendSuccess();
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
