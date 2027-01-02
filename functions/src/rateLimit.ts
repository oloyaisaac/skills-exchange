/**
 * A general per-callable, per-caller rate limiter.
 *
 * REM-017 recorded that App Check was enforced on all 55 callables but there was **no general rate
 * limiter** — only domain-specific throttles (OTP per-phone/per-IP, SOS suppression, alert dedupe).
 * That leaves the ordinary callables unprotected: an authenticated caller with a valid App Check token
 * can invoke `claimJob`, `sendMessage` or `getWorkerWhereabouts` in a tight loop, and App Check proves
 * the *app* is genuine, not that the *person* is behaving.
 *
 * The design follows the OTP throttle that already exists in `otp.ts`, deliberately:
 *
 *   - the decision is a PURE function of (record, now, policy), so it is testable without Firestore and
 *     the boundary cases (exactly at the limit, exactly at the window edge) can be pinned;
 *   - the counter lives in one document per (callable, caller) and is advanced in a transaction, so two
 *     concurrent invocations cannot both observe "one slot left";
 *   - the caller is identified by UID, not IP: these are authenticated callables, a UID cannot be
 *     rotated as cheaply as an address, and two people behind one NAT are not one abuser.
 *
 * What this is NOT: a defence against a determined attacker with many accounts. It bounds the cost of
 * one compromised account and stops an accidental client loop from becoming a bill. Anything stronger
 * needs counter sharing across accounts, which is a product decision about innocent users being
 * throttled together.
 *
 * Fixed window, not sliding: a fixed window lets a caller spend the full budget twice across a boundary
 * (once at the end of one window, once at the start of the next). Sliding needs a timestamp list per
 * caller that grows with the budget. For these limits the burst is tolerable and the storage is not, so
 * the window is fixed and the limit is set low enough that a doubled burst is still bounded.
 */

/** How many calls one caller may make to one callable inside one window. */
export interface RatePolicy {
  /** Maximum calls per window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
}

/** The stored counter for one (callable, caller) pair. */
export interface RateRecord {
  windowStart?: number;
  count?: number;
}

export interface RateDecision {
  allowed: boolean;
  /** Present when `allowed` is false: which rule refused, for the caller-facing message. */
  reason?: "window_limit";
  /** The record to persist. Returned on refusal too, so a refusal does not reset the window. */
  next: RateRecord;
  /** Milliseconds until the current window ends; 0 when allowed. */
  retryAfterMs: number;
}

/**
 * The default policy applied to every callable that does not declare its own.
 *
 * 120 calls per minute is chosen to be far above any screen this app renders — the busiest is chat,
 * and a person typing cannot exceed a message every 500 ms — while still capping a runaway loop at two
 * calls a second. A policy that is tight enough to annoy a real user is worse than none, because it
 * gets disabled.
 */
export const DEFAULT_RATE_POLICY: RatePolicy = { limit: 120, windowMs: 60_000 };

/**
 * Decide whether a call is allowed, and what the stored counter should become.
 *
 * Pure: no Firestore, no clock. `now` and the record are arguments so a test can pin the exact
 * boundary — `now - windowStart === windowMs` opens a NEW window, matching the OTP evaluator's
 * `now - windowStart < windowMs` form rather than inventing a second convention.
 */
export function evaluateRate(
  record: RateRecord | undefined,
  now: number,
  policy: RatePolicy = DEFAULT_RATE_POLICY
): RateDecision {
  const current = record ?? {};
  const windowStart = current.windowStart ?? 0;
  // A windowStart LATER than `now` means the clock disagreed between two instances (or a record was
  // tampered with). Subtracting would give a negative age, which reads as "the window just opened" and,
  // with a full counter, would refuse every call until the clocks caught up -- an outage that looks like
  // a rate limit. Such a record is not trustworthy, so it is discarded rather than interpreted.
  const fromTheFuture = windowStart > now;
  const open = !fromTheFuture && now - windowStart < policy.windowMs;

  if (!open) {
    // A fresh window: this call is the first in it.
    return { allowed: true, next: { windowStart: now, count: 1 }, retryAfterMs: 0 };
  }

  const count = current.count ?? 0;
  if (count >= policy.limit) {
    return {
      allowed: false,
      reason: "window_limit",
      next: current,
      retryAfterMs: Math.max(0, windowStart + policy.windowMs - now),
    };
  }

  return { allowed: true, next: { windowStart, count: count + 1 }, retryAfterMs: 0 };
}

/**
 * Firestore ids cannot contain `/`, and a callable name or uid could.
 *
 * Written without a regex on purpose. The first version used `/[/\s]/g`, which is a character class
 * matching `/`, `\` and the letter `s` -- not "slash or whitespace". It turned `resolveDispute` into
 * `re_olveDi_pute`, corrupting every key that contained an `s`, and the unit test missed it because it
 * asserted only names without one. A silent key-rewrite is the worst failure this function can have: the
 * limiter would still "work" while splitting one caller's traffic across keys, and it would be invisible
 * until someone read the documents.
 */
export function sanitiseKeyPart(value: string): string {
  let out = "";
  for (const ch of value) {
    // `trim()` on a single character is empty exactly for whitespace, which avoids the regex entirely.
    out += ch === "/" || ch.trim() === "" ? "_" : ch;
  }
  return out;
}

export function rateDocId(callableName: string, uid: string): string {
  return `${sanitiseKeyPart(callableName)}__${sanitiseKeyPart(uid)}`;
}

/**
 * Policies that override the default, keyed by callable name.
 *
 * Narrow overrides are used where repeated calls have an explicit cost or expose bounded sensitive
 * projections: money movement, messaging, public-directory/location reads, and provider contact/review
 * actions. Everything else keeps the generous default, because a limit nobody can justify from a cost
 * model is a limit that will be raised the first time it is hit.
 */
export const RATE_POLICIES: Record<string, RatePolicy> = {
  // One payout request per job; a person does not legitimately request cashout 30 times a minute.
  requestWalletCashout: { limit: 10, windowMs: 60_000 },
  // Dispatch and release move escrow; a retry loop here is the expensive failure this guards.
  releaseEscrowToWorker: { limit: 20, windowMs: 60_000 },
  createMaterialAdvance: { limit: 10, windowMs: 60_000 },
  refundEscrow: { limit: 10, windowMs: 60_000 },
  resolveDispute: { limit: 10, windowMs: 60_000 },
  // REM-121: an appeal is a party action with a written case, not a stream. Ten a minute covers a person
  // submitting twice by accident and nothing more.
  appealDispute: { limit: 10, windowMs: 60_000 },
  createMoMoCollection: { limit: 10, windowMs: 60_000 },
  // A directory page can return derived, caller-specific distance; keep repeated origin probing bounded.
  getPublicProviderDirectory: { limit: 12, windowMs: 60_000 },
  getPublicProviderProfile: { limit: 24, windowMs: 60_000 },
  publishMyPublicProviderProfile: { limit: 10, windowMs: 60_000 },
  getMyPublicProviderProfile: { limit: 30, windowMs: 60_000 },
  createPublicProviderServiceRequest: { limit: 10, windowMs: 60_000 },
  getMyPublicProviderServiceRequests: { limit: 30, windowMs: 60_000 },
  respondPublicProviderServiceRequest: { limit: 20, windowMs: 60_000 },
  startPublicProviderContact: { limit: 20, windowMs: 60_000 },
  sendPublicProviderContactMessage: { limit: 60, windowMs: 60_000 },
  getMyPublicProviderContactThreads: { limit: 30, windowMs: 60_000 },
  // Review and safety reports create human-triage work; bounded while allowing a person to report
  // several genuine issues without making an emergency report impossible to file.
  reportReview: { limit: 10, windowMs: 60_000 },
  // GAP-013: one response per review is enforced by the write itself; this bounds retry loops and
  // probing of other people's review ids, at the same rate as reporting.
  respondToReview: { limit: 10, windowMs: 60_000 },
  reportIncident: { limit: 10, windowMs: 60_000 },
  getMySafetyRestrictions: { limit: 30, windowMs: 60_000 },
  // SMS has a per-message cost; the OTP path has its own stricter model and is not listed here.
  sendJobMessage: { limit: 60, windowMs: 60_000 },
  sendMessage: { limit: 60, windowMs: 60_000 },
};

export function policyFor(callableName: string): RatePolicy {
  return RATE_POLICIES[callableName] ?? DEFAULT_RATE_POLICY;
}

/**
 * Enforce a policy around a callable handler.
 *
 * Kept separate from the decision above so the handler does not have to know about Firestore. The
 * injected store atomically reserves a slot; a read followed by a separate write is not a rate limit
 * under concurrent calls. The production adapter uses a Firestore transaction.
 *
 * The caller is keyed by UID. An unauthenticated call has no UID to key on and is passed through: it has
 * nothing to abuse yet, and the handler above this refuses it with `unauthenticated` anyway. Failing
 * closed there would turn "no login" into "rate limited", which is a worse message for a real user.
 *
 * A refusal is `resource-exhausted`, the same code the OTP throttle uses, and it carries the retry
 * interval so a client can wait rather than guess.
 */
export interface RateStore {
  /** Atomically check and consume one slot; an allowed result must be durable before resolving. */
  consume(key: string, now: number, policy: RatePolicy): Promise<RateDecision>;
}

export async function enforceRate<T>(
  callableName: string,
  uid: string | undefined,
  store: RateStore,
  now: number,
  run: () => Promise<T>
): Promise<T> {
  if (!uid) return run();

  const key = rateDocId(callableName, uid);
  const policy = policyFor(callableName);
  const decision = await store.consume(key, now, policy);

  if (!decision.allowed) {
    const seconds = Math.ceil(decision.retryAfterMs / 1000);
    const error = new Error(
      `Too many requests. Please wait ${seconds} second${seconds === 1 ? "" : "s"} and try again.`
    ) as Error & { code?: string; details?: unknown };
    error.code = "resource-exhausted";
    error.details = { retryAfterMs: decision.retryAfterMs };
    throw error;
  }

  // `consume` has committed the allowance BEFORE the handler runs, not after. If it were written after,
  // a handler that throws (or times out) would never advance the counter, and an attacker could hammer a
  // failing endpoint for free -- the exact calls most worth limiting are the ones that fail.
  return run();
}
