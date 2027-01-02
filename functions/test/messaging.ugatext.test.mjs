/**
 * UgaText provider: request shape, response handling, error taxonomy.
 *
 * No network, no credits. Every case here is one of the brief's Part G sandbox scenarios, expressed
 * against the provider's *documented* behaviour (taken from openapi.json on 2026-11-24) rather than
 * against a guess about it.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  createUgaTextProvider,
  loadUgaTextConfig,
  classifyFailure,
  parseSendResponse,
  parseStatusResponse,
  parseBalanceResponse,
  mapStatus,
  UGATEXT_BASE_URL,
  UGATEXT_SANDBOX_NUMBERS,
} from "../lib/messaging/ugatextProvider.js";
import {
  SmsProviderError,
  normaliseUgandanMsisdn,
  requireUgandanMsisdn,
  maskMsisdn,
  advanceStatus,
  isTransient,
  isBatchFatal,
  TRANSIENT_ERRORS,
} from "../lib/messaging/smsProvider.js";

const CONFIG = {
  clientId: "uga_client_id_example",
  clientSecret: "sk_test_0123456789abcdef",
  senderId: "SKILLSX",
};

/** A transport that records the request and returns a canned response. */
function stub(response = {}) {
  const calls = [];
  const transport = async (request) => {
    calls.push(request);
    return {
      status: response.status ?? 200,
      headers: response.headers ?? {},
      body: response.body ?? JSON.stringify({ success: true, message_id: "msg_1", status: "queued" }),
    };
  };
  return { transport, calls };
}

function message(overrides = {}) {
  return {
    to: "+256772123456",
    message: "Skills Exchange: new Plumbing job near Kawempe.",
    idempotencyKey: "jobalert_job1_uid1_1",
    notificationId: "jobalert_job1_uid1_1",
    ...overrides,
  };
}

/** The documented success body, field for field. */
const DOCUMENTED_SUCCESS = JSON.stringify({
  success: true,
  message_id: "msg_1760425200000_a1b2c3d4",
  status: "queued",
  recipient: "+256750625684",
  sender_id: "UGATEXT",
  segments: 1,
  encoding: "GSM-7",
  rate_per_sms: 25,
  cost_ugx: 25,
  currency: "UGX",
  country: "Uganda",
  network: "Airtel",
  mode: "live",
  created_at: "2026-10-14T07:00:00.000Z",
});

// ---------------------------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------------------------

test("configuration requires both credential parts and an approved sender ID", () => {
  assert.deepEqual(
    loadUgaTextConfig({
      UGATEXT_CLIENT_ID: CONFIG.clientId,
      UGATEXT_CLIENT_SECRET: CONFIG.clientSecret,
      UGATEXT_SENDER_ID: "SKILLSX",
    }),
    CONFIG
  );

  // A half-configured provider is null, not a provider that fails at send time.
  assert.equal(loadUgaTextConfig({ UGATEXT_CLIENT_ID: CONFIG.clientId }), null);
  assert.equal(loadUgaTextConfig({ UGATEXT_CLIENT_SECRET: CONFIG.clientSecret }), null);
  assert.equal(loadUgaTextConfig({}), null);

  // Credentials without an approved sender ID cannot send: assuming one is the defect the brief names.
  assert.equal(
    loadUgaTextConfig({
      UGATEXT_CLIENT_ID: CONFIG.clientId,
      UGATEXT_CLIENT_SECRET: CONFIG.clientSecret,
    }),
    null
  );

  // A sender ID longer than the documented 11 characters is not a sender ID.
  assert.equal(
    loadUgaTextConfig({
      UGATEXT_CLIENT_ID: CONFIG.clientId,
      UGATEXT_CLIENT_SECRET: CONFIG.clientSecret,
      UGATEXT_SENDER_ID: "SKILLSEXCHANGE",
    }),
    null
  );
});

test("isConfigured reflects the three required parts", () => {
  const { transport } = stub();
  assert.equal(createUgaTextProvider(CONFIG, transport).isConfigured(), true);
});

// ---------------------------------------------------------------------------------------------
// Request shape
// ---------------------------------------------------------------------------------------------

test("a send uses the documented endpoint, auth headers and idempotency key", async () => {
  const { transport, calls } = stub({ body: DOCUMENTED_SUCCESS });
  const provider = createUgaTextProvider(CONFIG, transport);

  await provider.send(message());

  assert.equal(calls.length, 1);
  const request = calls[0];
  assert.equal(request.method, "POST");
  assert.equal(request.url, `${UGATEXT_BASE_URL}/sms/send`);
  assert.equal(request.headers["Client-ID"], CONFIG.clientId);
  assert.equal(request.headers["Client-Secret"], CONFIG.clientSecret);
  assert.equal(request.headers["Content-Type"], "application/json");
  // Without this header the retry story is false.
  assert.equal(request.headers["Idempotency-Key"], "jobalert_job1_uid1_1");

  const body = JSON.parse(request.body);
  assert.deepEqual(body, {
    to: "+256772123456",
    message: "Skills Exchange: new Plumbing job near Kawempe.",
    sender_id: "SKILLSX",
  });
});

test("the recipient is normalised to E.164 before it reaches the provider", async () => {
  const { transport, calls } = stub();
  const provider = createUgaTextProvider(CONFIG, transport);

  await provider.send(message({ to: "0772123456" }));
  assert.equal(JSON.parse(calls[0].body).to, "+256772123456");
});

test("a number that cannot be a Ugandan mobile fails before any request is made", async () => {
  const { transport, calls } = stub();
  const provider = createUgaTextProvider(CONFIG, transport);

  for (const bad of ["+254712345678", "not-a-number", "0772123", "+25677212345678", ""]) {
    await assert.rejects(
      () => provider.send(message({ to: bad })),
      (error) => error instanceof SmsProviderError && error.kind === "INVALID_NUMBER",
      `expected ${JSON.stringify(bad)} to be rejected`
    );
  }
  // The point of validating locally: no round trip, and no provider billing event.
  assert.equal(calls.length, 0);
});

test("an over-long idempotency key is refused rather than silently truncated", async () => {
  const { transport, calls } = stub();
  const provider = createUgaTextProvider(CONFIG, transport);

  await assert.rejects(
    () => provider.send(message({ idempotencyKey: "x".repeat(129) })),
    (error) => error instanceof SmsProviderError && error.kind === "REJECTED"
  );
  assert.equal(calls.length, 0);
});

// ---------------------------------------------------------------------------------------------
// Success handling
// ---------------------------------------------------------------------------------------------

test("a documented 200 response is parsed into a receipt, and queued is not delivered", async () => {
  const { transport } = stub({ body: DOCUMENTED_SUCCESS });
  const provider = createUgaTextProvider(CONFIG, transport);

  const receipt = await provider.send(message());

  assert.equal(receipt.providerMessageId, "msg_1760425200000_a1b2c3d4");
  // The whole point of the delivery model: accepted is not delivered.
  assert.equal(receipt.status, "queued");
  assert.notEqual(receipt.status, "delivered");
  assert.equal(receipt.segments, 1);
  assert.equal(receipt.cost, 25);
  assert.equal(receipt.currency, "UGX");
  assert.equal(receipt.sandbox, false);
  assert.equal(receipt.replayed, false);
  assert.equal(receipt.network, "Airtel");
  assert.equal(receipt.encoding, "GSM-7");
  assert.equal(receipt.ratePerSegment, 25);
});

test("a sandbox send is flagged and costs nothing", async () => {
  const { transport } = stub({
    body: JSON.stringify({
      success: true,
      message_id: "msg_test_1",
      status: "queued",
      recipient: "+256700000000",
      segments: 1,
      cost_ugx: 0,
      currency: "UGX",
      mode: "sandbox",
    }),
  });
  const provider = createUgaTextProvider(CONFIG, transport);

  const receipt = await provider.send(message({ to: "+256700000000" }));

  assert.equal(receipt.sandbox, true);
  assert.equal(receipt.cost, 0);
  assert.equal(UGATEXT_SANDBOX_NUMBERS.has("+256700000000"), true);
});

test("a replayed request is detectable from the idempotency cache header", async () => {
  const { transport } = stub({
    headers: { "x-cache-lookup": "HIT (Idempotent)" },
    body: DOCUMENTED_SUCCESS,
  });
  const provider = createUgaTextProvider(CONFIG, transport);

  const receipt = await provider.send(message());
  assert.equal(receipt.replayed, true);
});

test("200 with success:false is a failure, not an accepted message", () => {
  // The provider returns HTTP 200 with success:false on some endpoints when it did not do the work,
  // so the status code alone is not a success signal.
  assert.throws(
    () =>
      parseSendResponse(
        200,
        {},
        JSON.stringify({ success: false, error: { code: "INVALID_REQUEST", message: "bad" } }),
        "+256772123456"
      ),
    (error) => error instanceof SmsProviderError
  );
});

test("a success without a message id is not usable and is not recorded as one", () => {
  assert.throws(
    () => parseSendResponse(200, {}, JSON.stringify({ success: true, status: "queued" }), "+256772123456"),
    (error) => error instanceof SmsProviderError && error.kind === "SERVER"
  );
});

test("an unrecognised status becomes unknown rather than being inferred as sent", async () => {
  const { transport } = stub({
    body: JSON.stringify({ success: true, message_id: "msg_1", status: "teleported" }),
  });
  const provider = createUgaTextProvider(CONFIG, transport);
  const receipt = await provider.send(message());
  assert.equal(receipt.status, "unknown");
});

// ---------------------------------------------------------------------------------------------
// The error taxonomy — Part G "provider error handling"
// ---------------------------------------------------------------------------------------------

test("credentials failure is permanent and batch-fatal", () => {
  const { transport } = stub({
    status: 401,
    body: JSON.stringify({
      success: false,
      error: { code: "INVALID_API_KEY", message: "Authentication failed." },
    }),
  });
  const provider = createUgaTextProvider(CONFIG, transport);

  return assert.rejects(
    () => provider.send(message()),
    (error) => {
      assert.ok(error instanceof SmsProviderError);
      assert.equal(error.kind, "AUTH");
      assert.equal(error.httpStatus, 401);
      assert.equal(error.providerCode, "INVALID_API_KEY");
      assert.equal(isTransient(error.kind), false);
      assert.equal(isBatchFatal(error.kind), true);
      return true;
    }
  );
});

test("insufficient balance is permanent and batch-fatal", () => {
  assert.equal(classifyFailure(402, "INSUFFICIENT_BALANCE"), "BALANCE");
  assert.equal(isTransient("BALANCE"), false);
  assert.equal(isBatchFatal("BALANCE"), true);
});

test("an invalid phone number is permanent but only fails that recipient", () => {
  assert.equal(classifyFailure(422, "INVALID_PHONE_NUMBER"), "INVALID_NUMBER");
  assert.equal(isTransient("INVALID_NUMBER"), false);
  // Not batch-fatal: one bad number must not stop the group.
  assert.equal(isBatchFatal("INVALID_NUMBER"), false);
});

/**
 * MSG-021: HTTP 422 carries two different meanings and they must not collapse.
 *
 * `docs.ugatext.com/errors` lists both `INVALID_PHONE_NUMBER` and
 * `NUMBER_SUPPRESSED_ON_OPT_OUT_LIST` under 422. The classifier used to key on the status alone, so a
 * recipient who had replied STOP was recorded as a broken phone number -- the audit trail then blames
 * the contact data for a decision the person made, and any retry offered for "bad numbers" would text
 * someone who asked us to stop.
 */
test("a 422 that means the recipient opted out is SUPPRESSED, not a bad number", () => {
  assert.equal(classifyFailure(422, "NUMBER_SUPPRESSED_ON_OPT_OUT_LIST"), "SUPPRESSED");
  // Still correctly a number problem when that is what it says.
  assert.equal(classifyFailure(422, "INVALID_PHONE_NUMBER"), "INVALID_NUMBER");
  // A bare 422 with no code falls back to the number reading rather than inventing a suppression.
  assert.equal(classifyFailure(422, ""), "INVALID_NUMBER");
});

test("a suppressed recipient is never retried and never failed over to another provider", async () => {
  const routing = await import("../lib/messaging/alertRouting.js");
  assert.equal(isTransient("SUPPRESSED"), false, "an opt-out is not a transient fault");
  assert.equal(isBatchFatal("SUPPRESSED"), false, "one opt-out must not stop the group");
  assert.equal("fallbackPermitted" in routing, false, "no secondary provider path may bypass STOP");
});

test("an unapproved sender ID is permanent and batch-fatal", () => {
  assert.equal(classifyFailure(403, "SENDER_ID_NOT_APPROVED"), "INVALID_SENDER");
  assert.equal(isBatchFatal("INVALID_SENDER"), true);
});

test("a rate limit carries the provider's own retry delay", async () => {
  const { transport } = stub({
    status: 429,
    body: JSON.stringify({
      success: false,
      retry_after_seconds: 42,
      error: { code: "RATE_LIMIT_EXCEEDED", message: "Too many requests", retry_after_seconds: 42 },
    }),
  });
  const provider = createUgaTextProvider(CONFIG, transport);

  await assert.rejects(
    () => provider.send(message()),
    (error) => {
      assert.ok(error instanceof SmsProviderError);
      assert.equal(error.kind, "RATE_LIMIT");
      assert.equal(isTransient(error.kind), true);
      // Inventing a backoff when the provider was explicit is how a client gets throttled harder.
      assert.equal(error.retryAfterMs, 42_000);
      return true;
    }
  );
});

test("a provider 5xx is transient", () => {
  assert.equal(classifyFailure(500, "INTERNAL"), "SERVER");
  assert.equal(classifyFailure(503, "UNAVAILABLE"), "SERVER");
  assert.equal(isTransient("SERVER"), true);
});

test("a timeout and a network failure are distinct and both transient", async () => {
  for (const [code, expected] of [
    ["ETIMEDOUT", "TIMEOUT"],
    ["ECONNREFUSED", "NETWORK"],
  ]) {
    const transport = async () => {
      const error = new Error(`boom ${code}`);
      error.code = code;
      throw error;
    };
    const provider = createUgaTextProvider(CONFIG, transport);
    await assert.rejects(
      () => provider.send(message()),
      (error) => {
        assert.ok(error instanceof SmsProviderError);
        assert.equal(error.kind, expected);
        assert.equal(isTransient(expected), true);
        return true;
      }
    );
  }
});

test("the transient set contains exactly the safe-to-retry kinds", () => {
  assert.deepEqual([...TRANSIENT_ERRORS].sort(), ["NETWORK", "RATE_LIMIT", "SERVER", "TIMEOUT"]);
});

test("an unreadable error body still produces a typed error", () => {
  assert.throws(
    () => parseSendResponse(500, {}, "<html>gateway error</html>", "+256772123456"),
    (error) => error instanceof SmsProviderError && error.kind === "SERVER"
  );
});

// ---------------------------------------------------------------------------------------------
// Status and balance
// ---------------------------------------------------------------------------------------------

test("status polling reads the documented lifecycle fields", async () => {
  const { transport, calls } = stub({
    body: JSON.stringify({
      success: true,
      message_id: "msg_1",
      status: "delivered",
      recipient: "+256772123456",
      segments: 1,
      cost_ugx: 25,
      currency: "UGX",
      network: "MTN",
      delivered_at: "2026-10-14T07:00:00.720Z",
    }),
  });
  const provider = createUgaTextProvider(CONFIG, transport);

  const observation = await provider.status("msg_1");

  assert.equal(calls[0].url, `${UGATEXT_BASE_URL}/sms/status/msg_1`);
  assert.equal(observation?.status, "delivered");
  assert.equal(observation?.providerMessageId, "msg_1");
  assert.equal(observation?.cost, 25);
});

test("status polling refuses an id that could break out of the path", async () => {
  const { transport, calls } = stub();
  const provider = createUgaTextProvider(CONFIG, transport);

  assert.equal(await provider.status("../../auth/keys"), undefined);
  assert.equal(calls.length, 0);
});

test("balance reads the documented alias fields", async () => {
  const { transport } = stub({
    body: JSON.stringify({
      success: true,
      currency: "UGX",
      balance: 150000,
      balance_ugx: 150000,
      sms_balance_units: 6000,
      sms_price: 25,
      account_status: "active",
    }),
  });
  const provider = createUgaTextProvider(CONFIG, transport);

  const balance = await provider.balance();
  assert.equal(balance?.balance, 150000);
  assert.equal(balance?.segmentsRemaining, 6000);
  assert.equal(balance?.ratePerSegment, 25);
  assert.equal(balance?.accountStatus, "active");
});

test("an unreadable balance body returns undefined rather than zero", () => {
  // Zero would read as "out of credit" and trip the low-balance alert on a transient parse failure.
  assert.equal(parseBalanceResponse("not json"), undefined);
  assert.equal(parseStatusResponse("not json"), undefined);
});

test("status mapping covers the documented vocabulary and defaults to unknown", () => {
  assert.equal(mapStatus("QUEUED"), "queued");
  assert.equal(mapStatus("Sent"), "sent");
  assert.equal(mapStatus("delivered"), "delivered");
  assert.equal(mapStatus("FAILED"), "failed");
  assert.equal(mapStatus("undelivered"), "failed");
  assert.equal(mapStatus(undefined), "unknown");
  assert.equal(mapStatus("weird"), "unknown");
});

// ---------------------------------------------------------------------------------------------
// Shared vocabulary
// ---------------------------------------------------------------------------------------------

test("status advances monotonically and never walks backwards", () => {
  assert.equal(advanceStatus("queued", "sent"), "sent");
  assert.equal(advanceStatus("sent", "delivered"), "delivered");
  // A late poll must not un-deliver a delivered message.
  assert.equal(advanceStatus("delivered", "queued"), "delivered");
  // A stale queued must not erase a failure.
  assert.equal(advanceStatus("failed", "queued"), "failed");
  // Unknown observations change nothing.
  assert.equal(advanceStatus("sent", "unknown"), "sent");
});

test("phone normalisation accepts the shapes that actually arrive", () => {
  assert.equal(normaliseUgandanMsisdn("0772123456"), "+256772123456");
  assert.equal(normaliseUgandanMsisdn("+256772123456"), "+256772123456");
  assert.equal(normaliseUgandanMsisdn("256772123456"), "+256772123456");
  assert.equal(normaliseUgandanMsisdn("0772 123 456"), "+256772123456");
  assert.equal(normaliseUgandanMsisdn("0772-123-456"), "+256772123456");
  assert.equal(normaliseUgandanMsisdn("(0772) 123456"), "+256772123456");
});

test("phone normalisation rejects what cannot be contacted", () => {
  for (const bad of [
    "077212345",     // short
    "07721234567",   // long
    "+256877212345", // 8-prefix is not mobile
    "+254712345678", // Kenya: outside this platform's market
    "0772ABC456",
    "",
    "   ",
    null,
    undefined,
    42,
  ]) {
    assert.equal(normaliseUgandanMsisdn(bad), null, `expected ${String(bad)} to be rejected`);
  }
});

test("requireUgandanMsisdn throws the typed error, not a bare Error", () => {
  assert.throws(
    () => requireUgandanMsisdn("nope"),
    (error) => error instanceof SmsProviderError && error.kind === "INVALID_NUMBER"
  );
});

test("a masked number cannot be used to reconstruct the original", () => {
  const masked = maskMsisdn("+256772123456");
  assert.equal(masked, "+2567•••3456");
  assert.equal(masked.includes("72123456"), false);
  assert.equal(maskMsisdn("123"), "***");
});

// ---------------------------------------------------------------------------------------------
// MSG-014: the batch-stopping decision is made by the predicate, not restated at the call site
// ---------------------------------------------------------------------------------------------

test("the SMS send loop stops on every batch-fatal kind, including the two it used to miss", () => {
  // The bug was not in the predicate -- `isBatchFatal` was correct and unit-tested throughout. It was
  // at the call site, which hand-wrote `AUTH || BALANCE` and therefore missed `INVALID_SENDER` and
  // `NOT_CONFIGURED`. An unapproved sender ID made one failing API call per candidate.
  //
  // A behavioural test of the loop is not possible here without a Firebase harness, so this pins the
  // structural property instead: the loop must consult `isBatchFatal`, and must NOT contain a
  // hand-written subset of the kinds. The second half is the part that would have caught the defect;
  // testing only the first would have passed on the buggy code, since a partial check still reads as a
  // check.
  const source = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");

  assert.ok(
    source.includes("isBatchFatal(outcome.errorKind"),
    "the send loop must ask the predicate rather than restating the fatal kinds"
  );

  // No `errorKind === "AUTH"`-style hand-comparison may survive: any such list is a subset that can
  // silently fall behind BATCH_FATAL_ERRORS.
  const handWritten = /outcome\.errorKind\s*===\s*"(?:AUTH|BALANCE|INVALID_SENDER|NOT_CONFIGURED)"/g;
  const found = source.match(handWritten) ?? [];
  assert.deepEqual(
    found,
    [],
    `batch-fatal kinds must come from isBatchFatal, not a hand-written list (found: ${found.join(", ")})`
  );

  // And the predicate's own set must remain the four the comment promises.
  for (const kind of ["AUTH", "BALANCE", "INVALID_SENDER", "NOT_CONFIGURED"]) {
    assert.equal(isBatchFatal(kind), true, `${kind} must halt the batch`);
  }
  assert.equal(isBatchFatal("UNSAFE_CONTENT"), false, "one unsafe message must not halt the others");
  assert.equal(isBatchFatal("INVALID_NUMBER"), false, "one bad number must not halt the others");
});

test("accepted SMS distinguishes a missing or malformed charge from confirmed free delivery",()=>{
  const parse=fields=>parseSendResponse(200,{},JSON.stringify({success:true,message_id:"ugt_charge",status:"queued",...fields}),"+256772123456");
  for(const fields of [{},{cost_ugx:null},{cost_ugx:""},{cost_ugx:" "},{cost_ugx:false},{cost_ugx:-1},{cost_ugx:0.5},{cost_ugx:"invalid"},{cost_ugx:25,currency:"USD"}]){
    const receipt=parse(fields);assert.equal(receipt.costConfirmed,false,JSON.stringify(fields));assert.equal(receipt.cost,0);
  }
  assert.equal(parse({cost_ugx:0}).costConfirmed,true);assert.equal(parse({cost_ugx:"25"}).cost,25);
});
