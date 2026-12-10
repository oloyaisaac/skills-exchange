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

import { evaluateRate, rateDocId, policyFor, DEFAULT_RATE_POLICY, RATE_POLICIES } from "../lib/rateLimit.js";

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
