/**
 * Group sizing, expansion and the stop threshold.
 *
 * The dispatch engine already contacts workers in sequential groups (`matching/dispatch.ts`): one
 * ACTIVE attempt at a time, so two workers cannot both be told they are the only candidate. This module
 * adds the two things a *paid* channel needs that an unpaid one does not:
 *
 *   1. **A cost-aware ceiling.** Push is free per message; SMS costs UGX 25 each. A batch that is fine
 *      over FCM is a wallet event over SMS, so the number of workers contacted per group has to be
 *      bounded by a configurable maximum rather than by however many candidates happen to be in range.
 *
 *   2. **A stop threshold.** Dispatching to a large radius is how a platform spends money telling
 *      people who will never accept. The ladder stops when the marginal worker is too far away to be a
 *      realistic match, and that decision is policy (configurable), not UI.
 *
 * The brief requires batching to be "configurable ... with expansion and stop threshold", and
 * explicitly requires the policy not to be hardcoded in the UI. It is also required to be *validated*:
 * `matching/dispatch.ts` learned this the hard way — a descending radius ladder or a zero group size
 * fails as "nobody nearby", which reads exactly like a quiet city.
 */

import { SmsProviderError } from "./smsProvider.js";

export interface BatchPolicy {
  /**
   * Workers contacted per group over push. Small groups keep the first attempt honest: the first few
   * workers are the most likely to accept, so telling forty people about a job one of them will take
   * in the first minute is noise.
   */
  readonly pushGroupSize: number;
  /**
   * Workers contacted per group over SMS. Larger than `pushGroupSize` because SMS is the channel for
   * people who will not see a push, and a group of three reaches almost none of them; bounded above
   * so one job cannot drain the wallet.
   */
  readonly smsGroupSize: number;
  /** Radius expansion ladder, strictly ascending, in km. */
  readonly radiusLadderKm: readonly number[];
  /** Stop expanding when the next radius would exceed this. */
  readonly maxRadiusKm: number;
  /**
   * Stop when the fraction of the previous group who responded falls below this.
   *
   * A second wider ring is worth paying for when the first ring engaged; it is not when the first ring
   * ignored it, because the wider ring is a weaker audience by construction.
   */
  readonly minResponseRate: number;
  /** Hard ceiling on workers contacted for one job, across every group and channel. */
  readonly maxWorkersPerJob: number;
}

/**
 * Defaults chosen against the platform's economics, not guessed.
 *
 * At UGX 25/segment, one SMS group of 10 costs UGX 250. A job that runs three SMS groups costs UGX 750;
 * a busy day of 40 such jobs would cost UGX 30,000 — which is why `maxWorkersPerJob` exists as a hard
 * stop independent of the ladder.
 */
export const DEFAULT_BATCH_POLICY: BatchPolicy = {
  pushGroupSize: 5,
  smsGroupSize: 10,
  radiusLadderKm: [3, 6, 12, 25],
  maxRadiusKm: 25,
  minResponseRate: 0.1,
  maxWorkersPerJob: 40,
};

/**
 * Validate and clamp a policy.
 *
 * Throws rather than silently correcting for the cases that would be indistinguishable from "no
 * workers found": a descending ladder, a zero group size, a negative ceiling. A configuration error
 * must fail loudly at startup, not at 09:00 on a Monday when the alerts stop.
 */
export function resolveBatchPolicy(overrides: Partial<BatchPolicy> = {}): BatchPolicy {
  const merged: BatchPolicy = { ...DEFAULT_BATCH_POLICY, ...overrides };

  if (!Number.isFinite(merged.pushGroupSize) || merged.pushGroupSize < 1) {
    throw new SmsProviderError("REJECTED", "pushGroupSize must be at least 1");
  }
  if (!Number.isFinite(merged.smsGroupSize) || merged.smsGroupSize < 1) {
    throw new SmsProviderError("REJECTED", "smsGroupSize must be at least 1");
  }
  if (merged.radiusLadderKm.length === 0) {
    throw new SmsProviderError("REJECTED", "radiusLadderKm must not be empty");
  }
  for (let i = 1; i < merged.radiusLadderKm.length; i += 1) {
    if (!(merged.radiusLadderKm[i] > merged.radiusLadderKm[i - 1])) {
      throw new SmsProviderError("REJECTED", "radiusLadderKm must be strictly ascending");
    }
  }
  if (!(merged.maxRadiusKm > 0)) {
    throw new SmsProviderError("REJECTED", "maxRadiusKm must be positive");
  }
  if (merged.minResponseRate < 0 || merged.minResponseRate > 1) {
    throw new SmsProviderError("REJECTED", "minResponseRate must be between 0 and 1");
  }
  if (!Number.isFinite(merged.maxWorkersPerJob) || merged.maxWorkersPerJob < 1) {
    throw new SmsProviderError("REJECTED", "maxWorkersPerJob must be at least 1");
  }

  return {
    ...merged,
    // A ladder rung beyond the ceiling can never be reached; dropping it here means the runner's loop
    // terminates rather than spinning on an unreachable rung.
    radiusLadderKm: merged.radiusLadderKm.filter((km) => km <= merged.maxRadiusKm),
  };
}

/**
 * Read the batch policy from the environment, ignoring anything unparseable rather than throwing.
 *
 * ## Two vocabularies, and why neither is a duplicate
 *
 * This reads `SMS_*`. The dispatcher's own shape is read by `dispatchConfigFromEnv` in `index.ts`
 * from `DISPATCH_*`. They overlap on exactly two concepts — the radius ladder and the per-group
 * candidate count — which is a real conflict, not an accident, and it is resolved by direction:
 *
 *   - **`maxWorkersPerJob` has no `DISPATCH_` equivalent and never did.** Before MSG-019 the per-job
 *     spend ceiling could not be changed without a redeploy: `DISPATCH_MAX_*` covered attempts and
 *     duration, and nothing covered the number of *people* a single job may contact. On a
 *     pay-per-message channel that is the knob an operator reaches for first when a runaway job is
 *     draining the wallet, so it is now honoured through the policy.
 *   - **The ladder** is deliberately `DISPATCH_RADIUS_LADDER_KM`. Two names for one ladder would let
 *     an operator set one and watch the other silently win.
 */
export function batchPolicyFromEnv(env: Record<string, string | undefined>): BatchPolicy {
  const overrides: Partial<BatchPolicy> = {};
  const push = Number(env.SMS_PUSH_GROUP_SIZE);
  if (Number.isFinite(push) && push >= 1) (overrides as any).pushGroupSize = Math.floor(push);
  const sms = Number(env.SMS_SMS_GROUP_SIZE);
  if (Number.isFinite(sms) && sms >= 1) (overrides as any).smsGroupSize = Math.floor(sms);
  const maxWorkers = Number(env.SMS_MAX_WORKERS_PER_JOB);
  if (Number.isFinite(maxWorkers) && maxWorkers >= 1) {
    (overrides as any).maxWorkersPerJob = Math.floor(maxWorkers);
  }
  const maxRadius = Number(env.SMS_MAX_RADIUS_KM);
  if (Number.isFinite(maxRadius) && maxRadius > 0) (overrides as any).maxRadiusKm = maxRadius;
  try {
    return resolveBatchPolicy(overrides);
  } catch {
    // An invalid environment override must not stop the platform from alerting workers at all.
    console.error("Invalid batch policy in environment; using defaults");
    return DEFAULT_BATCH_POLICY;
  }
}

export interface BatchInput {
  /** Candidate uids in rank order, from `matching/eligibility.ts`. */
  readonly ranked: readonly string[];
  /** uids already contacted for this job, on any channel, across earlier groups. */
  readonly alreadyContacted: readonly string[];
  readonly channel: "push" | "sms";
  readonly policy: BatchPolicy;
}

/**
 * The next group to contact.
 *
 * Deterministic: same inputs, same group. Ranking is already stable in `eligibility.ts`, and taking
 * from the head means the best candidates are contacted first rather than an arbitrary subset.
 */
export function nextGroup(input: BatchInput): string[] {
  const contacted = new Set(input.alreadyContacted);
  const size = input.channel === "sms" ? input.policy.smsGroupSize : input.policy.pushGroupSize;
  const group: string[] = [];
  for (const uid of input.ranked) {
    if (group.length >= size) break;
    if (contacted.has(uid)) continue;
    group.push(uid);
  }
  return group;
}

/**
 * Whether another group is worth sending.
 *
 * The total ceiling is checked *before* the radius, because a job that has already contacted its
 * maximum must stop even if the ladder still has rungs — this is the rule that actually caps spend.
 */
export function shouldExpand(input: {
  readonly totalContacted: number;
  readonly lastGroupSize: number;
  readonly lastGroupResponded: number;
  readonly nextRadiusKm: number | undefined;
  readonly policy: BatchPolicy;
}): { readonly expand: boolean; readonly reason: string } {
  if (input.totalContacted >= input.policy.maxWorkersPerJob) {
    return { expand: false, reason: "max_workers_reached" };
  }
  if (input.nextRadiusKm === undefined || input.nextRadiusKm > input.policy.maxRadiusKm) {
    return { expand: false, reason: "radius_exhausted" };
  }
  if (input.lastGroupSize === 0) {
    return { expand: true, reason: "no_candidates_at_this_radius" };
  }
  const rate = input.lastGroupResponded / input.lastGroupSize;
  if (rate < input.policy.minResponseRate) {
    return { expand: false, reason: "response_below_threshold" };
  }
  return { expand: true, reason: "response_sufficient" };
}

/**
 * Split a large list into provider-sized chunks.
 *
 * UgaText accepts 5,000 recipients per bulk request, but this platform never sends a bulk request: the
 * brief requires bulk to be server-side, queued and deduplicated, and a single message must carry a
 * per-worker idempotency key so one worker's retry cannot duplicate another's message. So "bulk" here
 * means a bounded loop of single sends, chunked only to keep a Cloud Function within its deadline.
 */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  if (size < 1) throw new SmsProviderError("REJECTED", "chunk size must be at least 1");
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** The rule the brief states outright: never let both providers send the same message. */
export function assertSingleProvider(providers: readonly string[], message: string): void {
  const unique = new Set(providers);
  if (unique.size > 1) {
    throw new SmsProviderError(
      "REJECTED",
      `${message}: a logical send must have exactly one provider, saw ${[...unique].join(", ")}`
    );
  }
}
