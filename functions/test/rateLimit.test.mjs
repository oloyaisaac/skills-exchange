/**
 * REM-017: a general per-callable rate limiter, and the boundaries that make one honest.
 *
 * The decision is a pure function so these tests can pin the exact edges a real limiter gets wrong: the
 * call that EXACTLY fills the budget, the call after it, and the call one millisecond before the window
 * reopens. A limiter with an off-by-one either refuses the last legitimate call or allows one too many,
 * and both are invisible in production until they are expensive.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  evaluateRate,
  enforceRate,
  rateDocId,
  policyFor,
  sanitiseKeyPart,
  DEFAULT_RATE_POLICY,
  RATE_POLICIES,
} from "../lib/rateLimit.js";

const POLICY = { limit: 3, windowMs: 1_000 };

test("a caller with no record is allowed and starts a window", () => {
  const decision = evaluateRate(undefined, 10_000, POLICY);
  assert.equal(decision.allowed, true);
  assert.deepEqual(decision.next, { windowStart: 10_000, count: 1 });
});

test("the call that exactly fills the budget is allowed; the next one is refused", () => {
  // Third call of three, inside the window: allowed, and the counter reaches the limit.
  const third = evaluateRate({ windowStart: 10_000, count: 2 }, 10_500, POLICY);
  assert.equal(third.allowed, true);
  assert.equal(third.next.count, 3);

  // Fourth: refused. This is the off-by-one that a `>` instead of `>=` gets wrong.
  const fourth = evaluateRate({ windowStart: 10_000, count: 3 }, 10_600, POLICY);
  assert.equal(fourth.allowed, false);
  assert.equal(fourth.reason, "window_limit");
});

test("a refusal does not reset the window, so hammering cannot extend the lockout", () => {
  const refused = evaluateRate({ windowStart: 10_000, count: 3 }, 10_600, POLICY);
  // The stored record is returned unchanged; if a refusal wrote `windowStart = now`, a caller in a tight
  // loop would push the window forward with every attempt and never be let back in.
  assert.deepEqual(refused.next, { windowStart: 10_000, count: 3 });
  assert.equal(refused.retryAfterMs, 400);
});

test("the window boundary opens a fresh window, matching the OTP evaluator's convention", () => {
  // At exactly windowMs the OTP evaluator treats the window as closed (`now - start < windowMs`).
  const atEdge = evaluateRate({ windowStart: 10_000, count: 3 }, 11_000, POLICY);
  assert.equal(atEdge.allowed, true);
  assert.deepEqual(atEdge.next, { windowStart: 11_000, count: 1 });

  // One millisecond earlier it is still the same window, and still refused.
  const justBefore = evaluateRate({ windowStart: 10_000, count: 3 }, 10_999, POLICY);
  assert.equal(justBefore.allowed, false);
  assert.equal(justBefore.retryAfterMs, 1);
});

test("an expired window is not charged against the new one", () => {
  const decision = evaluateRate({ windowStart: 10_000, count: 99 }, 20_000, POLICY);
  assert.equal(decision.allowed, true);
  assert.equal(decision.next.count, 1);
});

test("a corrupt record cannot block a caller forever", () => {
  // A future windowStart (clock skew between instances) would otherwise make `now - start` negative and
  // keep the window "open" indefinitely, refusing every call until the clock caught up.
  const decision = evaluateRate({ windowStart: 99_999_999, count: 999 }, 10_000, POLICY);
  assert.equal(decision.allowed, true, "a record from the future must not lock the caller out");
  assert.equal(decision.next.windowStart, 10_000);
  assert.equal(decision.next.count, 1);
});

test("the default policy is generous enough that no real screen hits it", () => {
  // 120/min is two per second sustained. Asserted as a floor rather than a magic number so lowering it
  // requires changing the justification in the source, not just this test.
  assert.ok(DEFAULT_RATE_POLICY.limit >= 60, "a limit under one call per second would throttle typing");
  assert.ok(DEFAULT_RATE_POLICY.windowMs <= 60_000);
});

test("money callables are narrower than the default, and every override is narrower", () => {
  for (const [name, policy] of Object.entries(RATE_POLICIES)) {
    const perMinute = policy.limit * (60_000 / policy.windowMs);
    const defaultPerMinute = DEFAULT_RATE_POLICY.limit * (60_000 / DEFAULT_RATE_POLICY.windowMs);
    assert.ok(
      perMinute < defaultPerMinute,
      `${name} is listed as a narrowed policy but is not narrower than the default`
    );
  }
  assert.equal(policyFor("releaseEscrowToWorker").limit, 20);
  assert.equal(policyFor("someOrdinaryCallable"), DEFAULT_RATE_POLICY);
});

test("a callable name or uid containing a slash still yields one document id", () => {
  // Firestore rejects `/` in a document id; a uid is normally opaque but this must not throw or split.
  const id = rateDocId("admin/jobs", "uid/with/slash");
  assert.equal(id.includes("/"), false);
  assert.equal(rateDocId("getWallet", "abc"), "getWallet__abc");
});

test("a name is preserved except for the characters that must be replaced", () => {
  // The regression this pins: the first implementation used `/[/\s]/g`, a character class matching
  // "/", "\" and the LETTER "s". `resolveDispute` became `re_olveDi_pute`, so every key containing an
  // "s" was corrupted -- and the old test above passed because it only used names without one. The
  // limiter would still have refused calls, while silently splitting one caller's traffic across keys.
  assert.equal(rateDocId("resolveDispute", "uid1"), "resolveDispute__uid1");
  assert.equal(sanitiseKeyPart("releaseEscrowToWorker"), "releaseEscrowToWorker");
  assert.equal(sanitiseKeyPart("sendMessage"), "sendMessage");
  assert.equal(sanitiseKeyPart("has spaces"), "has_spaces");
  assert.equal(sanitiseKeyPart("a/b"), "a_b");
  // Backslashes are legal in a Firestore id and are left alone; only `/` and whitespace are rewritten.
  assert.equal(sanitiseKeyPart("a\\b"), "a\\b");
});

// --- enforceRate: the I/O half, tested against a fake store so the refusal path is exercised without
// an emulator. The emulator suite covers the same handler end to end; this covers the logic in isolation
// so a break is attributable rather than "something in the emulator".

function fakeStore() {
  const docs = new Map();
  // Model the serialisation guarantee of the production Firestore transaction. Without a transaction,
  // concurrent read/check/write sequences can all observe the same final available slot.
  let queue = Promise.resolve();
  return {
    docs,
    async consume(key, now, policy) {
      const previous = queue;
      let release;
      queue = new Promise((resolve) => { release = resolve; });
      await previous;
      try {
        const decision = evaluateRate(docs.get(key), now, policy);
        if (decision.allowed) docs.set(key, decision.next);
        return decision;
      } finally {
        release();
      }
    },
  };
}

test("enforceRate refuses past the limit and leaves the stored record unchanged", async () => {
  const store = fakeStore();
  const calls = [];
  const hit = () => enforceRate("resolveDispute", "u1", store, 1_000, async () => {
    calls.push(1);
    return "ok";
  });

  for (let i = 0; i < 10; i += 1) await hit();
  assert.equal(calls.length, 10, "ten calls should reach the handler");

  await assert.rejects(hit(), (error) => {
    assert.equal(error.code, "resource-exhausted");
    assert.match(error.message, /Too many requests/);
    return true;
  });
  assert.equal(calls.length, 10, "the refused call must NOT reach the handler");
  assert.equal(store.docs.get("resolveDispute__u1").count, 10);
});

test("a handler that throws is still charged", async () => {
  // The allowance is consumed before the handler, so a failing handler cannot be hammered for free.
  // This is the property that makes the limiter useful against an endpoint an attacker is probing.
  const store = fakeStore();
  for (let i = 0; i < 3; i += 1) {
    await enforceRate("cancelJob", "u2", store, 2_000, async () => {
      throw new Error("handler failed");
    }).catch(() => undefined);
  }
  assert.equal(store.docs.get("cancelJob__u2").count, 3);
});

test("an unauthenticated call is not rate limited, because there is no caller to key on", async () => {
  // It will be refused as `unauthenticated` by the handler anyway; keying it would mean guessing an
  // identity, and failing closed here would turn "not signed in" into "rate limited".
  const store = fakeStore();
  const result = await enforceRate("getWallet", undefined, store, 3_000, async () => "passed");
  assert.equal(result, "passed");
  assert.equal(store.docs.size, 0);
});

test("two callers do not share a bucket", async () => {
  const store = fakeStore();
  const run = (uid) => enforceRate("resolveDispute", uid, store, 4_000, async () => "ok");
  for (let i = 0; i < 10; i += 1) await run("a");
  // `a` is now exhausted; `b` must be untouched.
  assert.equal(await run("b"), "ok");
  await assert.rejects(run("a"), (error) => error.code === "resource-exhausted");
});

test("concurrent public-directory calls cannot spend the same remaining slots", async () => {
  const store = fakeStore();
  const handlerCalls = [];
  const attempts = Array.from({ length: 40 }, (_, index) => enforceRate(
    "getPublicProviderDirectory",
    "caller-1",
    store,
    5_000,
    async () => {
      handlerCalls.push(index);
      return "ok";
    }
  ));
  const results = await Promise.allSettled(attempts);
  assert.equal(policyFor("getPublicProviderDirectory").limit, 12);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 12);
  assert.equal(results.filter((result) => result.status === "rejected").length, 28);
  assert.equal(handlerCalls.length, 12, "only reserved requests may reach the callable handler");
  assert.equal(store.docs.get("getPublicProviderDirectory__caller-1").count, 12);
});

test("the production rate store reserves allowances in a Firestore transaction", () => {
  const source = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const store = source.match(/const callableRateStore: RateStore = \{([\s\S]*?)\n\};/);
  assert.ok(store, "the production rate store must exist");
  assert.match(store[1], /db\.runTransaction/);
  assert.match(store[1], /transaction\.get\(ref\)/);
  assert.match(store[1], /evaluateRate\(/);
  assert.match(store[1], /transaction\.set\(ref, decision\.next\)/);
});
