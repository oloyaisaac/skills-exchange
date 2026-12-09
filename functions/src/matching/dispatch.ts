/**
 * Dispatch progression for MATCH-007 and MATCH-012. Pure: the caller supplies candidates and a clock,
 * this decides what happens next.
 *
 * The single most important property is that at most **one** attempt is ACTIVE at a time. Two
 * simultaneous attempts can each be won by a different worker before either transaction observes the
 * job's new status, and a correct acceptance transaction does not save you from that: both can commit
 * against *different* attempt documents. Sequential dispatch removes the possibility rather than
 * relying on the transaction to clean it up.
 */

import { DISPATCH_DEFAULTS } from "./eligibility.js";
// The per-job spend ceiling lives with the other batch economics, not here. Importing the constant
// rather than copying `40` is the point: one number, one owner.
import { DEFAULT_BATCH_POLICY, shouldExpand, type BatchPolicy } from "../messaging/batching.js";

export type AttemptStatus = "ACTIVE" | "EXPIRED" | "FILLED" | "CANCELLED";

/**
 * Every way a dispatch can end, kept distinct. The brief is explicit that collapsing these into one
 * boolean is wrong: "nobody nearby" and "everyone declined" need different words to the customer and
 * different follow-up.
 */
export type DispatchOutcome =
  | "ASSIGNED"
  | "NO_ELIGIBLE_WORKERS"
  | "ALL_DECLINED"
  | "ALL_TIMED_OUT"
  | "RADII_EXHAUSTED"
  | "ATTEMPTS_EXHAUSTED"
  | "CANCELLED"
  | "JOB_EXPIRED"
  | "NO_LOCATION"
  | "ERROR";

export interface DispatchConfig {
  candidatesPerGroup: number;
  radiusLadderKm: readonly number[];
  acceptanceWindowMs: number;
  maxAttemptsPerRadius: number;
  /**
   * MSG-015: hard ceiling on workers contacted for one job, across every radius and attempt.
   *
   * Without it the worst case is `maxAttemptsPerRadius x radiusLadderKm.length x candidatesPerGroup`
   * -- 90 workers with the shipped defaults, each a billable SMS. `messaging/batching.ts` has carried
   * this number (`maxWorkersPerJob`, default 40) since the migration without a single caller.
   */
  maxWorkersPerJob: number;
  /** Hard stop on total dispatch duration, so a job cannot be dispatched forever. */
  maxTotalDurationMs: number;
  /**
   * MSG-024: the batch economics the response-rate gate and the SMS group size come from.
   *
   * `nextDispatchStep` has taken an optional `batchPolicy` since the migration, but no production
   * caller ever supplied one, and `batchPolicyFromEnv` -- which reads `SMS_PUSH_GROUP_SIZE`,
   * `SMS_SMS_GROUP_SIZE`, `SMS_MAX_RADIUS_KM` -- had no caller at all. So every dispatch ran on
   * `DEFAULT_BATCH_POLICY` and three documented knobs did nothing. Carrying the policy on the config
   * that the runner already threads through is what makes the knob and its reader the same object.
   */
  batchPolicy?: BatchPolicy;
}

export const DEFAULT_DISPATCH_CONFIG: DispatchConfig = {
  candidatesPerGroup: DISPATCH_DEFAULTS.candidatesPerGroup,
  radiusLadderKm: DISPATCH_DEFAULTS.radiusLadderKm,
  acceptanceWindowMs: DISPATCH_DEFAULTS.acceptanceWindowMs,
  maxAttemptsPerRadius: DISPATCH_DEFAULTS.maxAttemptsPerRadius,
  maxWorkersPerJob: DEFAULT_BATCH_POLICY.maxWorkersPerJob,
  maxTotalDurationMs: 10 * 60 * 1000,
};

export interface AttemptRecord {
  attemptNumber: number;
  radiusKm: number;
  status: AttemptStatus;
  candidateUids: readonly string[];
  deadline: number;
  /**
   * Workers in this group who said no.
   *
   * Recorded on the attempt rather than on the job because the question "did everyone decline *this
   * group*" is per-attempt; a worker who declined at 5 km may be worth asking again at 15 km if the
   * radius changed who they are competing with. `classifyAttemptEnd` has taken this list since it was
   * written and nothing produced one until MATCH-011.
   */
  declinedUids?: readonly string[];
  /** Why a closed attempt closed. Required for the customer-facing distinction the brief asks for. */
  failureReason?: string | null;
}

/**
 * Append a decline to an attempt. Pure, so the caller can transact around it.
 *
 * Only reachable through `decision.closesAttempt`/the decline decision, which has already checked
 * that the attempt is active, that the worker is a candidate, and that the window is open.
 */
export function withDecline(
  state: DispatchState,
  attemptNumber: number,
  workerUid: string,
  close: boolean,
  failureReason?: string | null
): DispatchState {
  const attempts = state.attempts.map((attempt) => {
    if (attempt.attemptNumber !== attemptNumber) return attempt;
    const declinedUids = [...new Set([...(attempt.declinedUids ?? []), workerUid])];
    return {
      ...attempt,
      declinedUids,
      status: close ? ("EXPIRED" as AttemptStatus) : attempt.status,
      failureReason: close ? failureReason ?? "ALL_DECLINED" : attempt.failureReason,
    };
  });
  return { ...state, attempts };
}

export interface DispatchState {
  jobId: string;
  /**
   * When this dispatch began, or `null` when nothing recorded it.
   *
   * The duration budget is measured from here. `null` is not "began at the epoch": it means the
   * budget cannot be evaluated, because no attempt carried a timestamp and the caller had none
   * either. Treating that as 0 made every `maxTotalDurationMs` comparison instantly true and stopped
   * the job from ever dispatching again -- see `deserializeDispatchState`.
   */
  startedAt: number | null;
  /** Attempts in creation order. */
  attempts: readonly AttemptRecord[];
  /** Cumulative across every attempt for this job. */
  contactedUids: readonly string[];
  cancelled?: boolean;
  jobExpired?: boolean;
}

/**
 * Validate a config once, at construction, rather than trusting it at every use site.
 *
 * A zero-radius ladder or an empty group size would silently dispatch to nobody, which reads exactly
 * like "no workers found" in the logs.
 */
export function resolveConfig(overrides: Partial<DispatchConfig> = {}): DispatchConfig {
  const config = { ...DEFAULT_DISPATCH_CONFIG, ...overrides };
  if (!Number.isInteger(config.candidatesPerGroup) || config.candidatesPerGroup < 1) {
    throw new Error(`dispatch: candidatesPerGroup must be a positive integer, got ${config.candidatesPerGroup}`);
  }
  if (config.radiusLadderKm.length === 0 || config.radiusLadderKm.some((r) => !(r > 0))) {
    throw new Error("dispatch: radiusLadderKm must be a non-empty list of positive radii");
  }
  const ascending = config.radiusLadderKm.every((r, i, all) => i === 0 || r > all[i - 1]);
  if (!ascending) throw new Error("dispatch: radiusLadderKm must be strictly ascending");
  if (!(config.acceptanceWindowMs > 0)) throw new Error("dispatch: acceptanceWindowMs must be positive");
  if (!Number.isInteger(config.maxAttemptsPerRadius) || config.maxAttemptsPerRadius < 1) {
    throw new Error("dispatch: maxAttemptsPerRadius must be a positive integer");
  }
  if (!(config.maxTotalDurationMs > 0)) throw new Error("dispatch: maxTotalDurationMs must be positive");
  return config;
}

/**
 * The per-job spend ceiling, read from an environment map.
 *
 * MSG-019: extracted from `dispatchConfigFromEnv` in `index.ts` so it can be tested directly rather
 * than re-implemented in the test. That distinction is the whole point — the defect was a reader
 * nobody called, and a test that copies the reader's logic would have passed against it.
 *
 * `DISPATCH_MAX_WORKERS_PER_JOB` wins over the older `SMS_MAX_WORKERS_PER_JOB`, which
 * `batchPolicyFromEnv` read while nothing called it. Unset or unparseable returns `undefined` so the
 * caller's default stands; a `0` is rejected rather than obeyed, because a ceiling of zero would
 * contact nobody and a job that contacts nobody looks exactly like a quiet city.
 */
export function maxWorkersPerJobFromEnv(env: Record<string, string | undefined>): number | undefined {
  const raw = env.DISPATCH_MAX_WORKERS_PER_JOB ?? env.SMS_MAX_WORKERS_PER_JOB;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 1) return undefined;
  return Math.floor(value);
}

export function activeAttempt(state: DispatchState): AttemptRecord | undefined {
  return state.attempts.find((attempt) => attempt.status === "ACTIVE");
}

/**
 * Whether the total dispatch budget has been exceeded.
 *
 * An unknown start is NOT an exceeded budget. The two failure modes are not symmetric: saying "no"
 * on an unknown start stops a job from ever being dispatched, while saying "yes" only risks one more
 * attempt on a dispatch nobody can date -- and the per-attempt deadline still applies to it.
 */
export function totalDurationExceeded(state: DispatchState, config: DispatchConfig, now: number): boolean {
  if (state.startedAt == null) return false;
  return now - state.startedAt > config.maxTotalDurationMs;
}

/** A new attempt may only start when nothing is active. This is the sequential-dispatch invariant. */
export function canStartAttempt(state: DispatchState, config: DispatchConfig, now: number): boolean {
  if (state.cancelled || state.jobExpired) return false;
  if (activeAttempt(state)) return false;
  if (state.attempts.some((attempt) => attempt.status === "FILLED")) return false;
  if (totalDurationExceeded(state, config, now)) return false;
  return true;
}

/**
 * The radius the next attempt should use.
 *
 * A radius is exhausted only when every eligible worker inside it has been contacted *and* the attempt
 * budget for it is spent. Advancing early is how a dispatcher skips the nearest workers, which is the
 * behaviour the brief explicitly forbids.
 */
export function nextRadiusKm(
  state: DispatchState,
  config: DispatchConfig,
  eligibleRemainingByRadius: ReadonlyMap<number, number>
): number | null {
  for (const radiusKm of config.radiusLadderKm) {
    const attemptsHere = state.attempts.filter((a) => a.radiusKm === radiusKm).length;
    const remaining = eligibleRemainingByRadius.get(radiusKm) ?? 0;
    const budgetLeft = attemptsHere < config.maxAttemptsPerRadius;
    if (remaining > 0 && budgetLeft) return radiusKm;
  }
  return null;
}

/**
 * Classify why the current attempt ended, from the responses recorded against it.
 *
 * Order matters: a single acceptance wins regardless of what anyone else did, and a decline plus a
 * timeout is still "everyone declined" only if nobody is still pending.
 */
export function classifyAttemptEnd(input: {
  acceptedUid: string | null;
  declinedUids: readonly string[];
  pendingUids: readonly string[];
  now: number;
  deadline: number;
}): "ACCEPTED" | "ALL_DECLINED" | "ALL_TIMED_OUT" | "STILL_OPEN" {
  if (input.acceptedUid) return "ACCEPTED";
  if (input.pendingUids.length > 0 && input.now < input.deadline) return "STILL_OPEN";
  if (input.declinedUids.length > 0 && input.declinedUids.length >= input.pendingUids.length) {
    return "ALL_DECLINED";
  }
  return "ALL_TIMED_OUT";
}

export interface NextStep {
  action: "DISPATCH" | "WAIT" | "STOP";
  radiusKm: number | null;
  candidateUids: string[];
  outcome?: DispatchOutcome;
  reason: string;
}

/**
 * Decide what to do next. The caller supplies the eligible candidates already grouped by radius and
 * already filtered for contact history by `eligibility.filterEligible`.
 */
export function nextDispatchStep(input: {
  state: DispatchState;
  config: DispatchConfig;
  now: number;
  /** Eligible, not-yet-contacted candidates per radius, best-ranked first. */
  candidatesByRadius: ReadonlyMap<number, readonly string[]>;
  /**
   * The batch economics. Optional so every existing caller and test keeps working; when absent the
   * response-rate gate is skipped and the dispatch behaves exactly as before.
   */
  batchPolicy?: BatchPolicy;
}): NextStep {
  const { state, config, now, candidatesByRadius } = input;
  const batchPolicy = input.batchPolicy ?? DEFAULT_BATCH_POLICY;

  if (state.cancelled) {
    return { action: "STOP", radiusKm: null, candidateUids: [], outcome: "CANCELLED", reason: "job cancelled by the customer" };
  }
  if (state.jobExpired) {
    return { action: "STOP", radiusKm: null, candidateUids: [], outcome: "JOB_EXPIRED", reason: "job expired" };
  }
  if (state.attempts.some((attempt) => attempt.status === "FILLED")) {
    return { action: "STOP", radiusKm: null, candidateUids: [], outcome: "ASSIGNED", reason: "a worker already won" };
  }
  if (totalDurationExceeded(state, config, now)) {
    return {
      action: "STOP",
      radiusKm: null,
      candidateUids: [],
      outcome: "ATTEMPTS_EXHAUSTED",
      reason: `total dispatch duration exceeded ${config.maxTotalDurationMs} ms`,
    };
  }

  const live = activeAttempt(state);
  if (live) {
    // Never open a second group while one is live, even if the deadline has passed: the attempt must
    // be expired explicitly so its outcome is recorded rather than silently abandoned.
    if (now < live.deadline) {
      return {
        action: "WAIT",
        radiusKm: live.radiusKm,
        candidateUids: [],
        reason: `attempt ${live.attemptNumber} is open until ${live.deadline}`,
      };
    }
    return {
      action: "WAIT",
      radiusKm: live.radiusKm,
      candidateUids: [],
      reason: `attempt ${live.attemptNumber} passed its deadline and must be expired before the next group`,
    };
  }

  const remainingByRadius = new Map<number, number>();
  for (const [radiusKm, uids] of candidatesByRadius) remainingByRadius.set(radiusKm, uids.length);
  const radiusKm = nextRadiusKm(state, config, remainingByRadius);
  if (radiusKm == null) {
    const anyEligible = [...candidatesByRadius.values()].some((uids) => uids.length > 0);
    return {
      action: "STOP",
      radiusKm: null,
      candidateUids: [],
      outcome: anyEligible ? "ATTEMPTS_EXHAUSTED" : "NO_ELIGIBLE_WORKERS",
      reason: anyEligible
        ? "every radius has used its attempt budget"
        : "no eligible worker in any configured radius",
    };
  }

  // MSG-015: the total-workers ceiling, which did not exist.
  //
  // The existing bounds are per-radius (`maxAttemptsPerRadius` x `radiusLadderKm.length` x
  // `candidatesPerGroup`), and with the shipped defaults that is 10 x 3 x 3 = **90 workers for one
  // job**. Each of those is a pay-per-message SMS. `messaging/batching.ts` has implemented
  // `maxWorkersPerJob` (default 40) since the migration and was never imported by anything -- the
  // module that caps spend was not on the spend path.
  //
  // The ceiling is checked before the ladder is walked further, so a job that has already contacted
  // its maximum stops even when a rung remains. That ordering is the one `shouldExpand` documents.
  const alreadyContacted = state.attempts.reduce((total, attempt) => total + attempt.candidateUids.length, 0);
  if (alreadyContacted >= config.maxWorkersPerJob) {
    return {
      action: "STOP",
      radiusKm: null,
      candidateUids: [],
      outcome: "ATTEMPTS_EXHAUSTED",
      reason: `contacted ${alreadyContacted} workers, at the per-job ceiling of ${config.maxWorkersPerJob}`,
    };
  }

  // MSG-015 (second half): the response-rate gate.
  //
  // Widening the radius is worth paying for when the last ring engaged; it is not when the last ring
  // ignored the job, because the wider ring is a weaker audience by construction. `shouldExpand` has
  // implemented exactly this since the migration -- max workers, radius exhaustion, and a
  // `minResponseRate` floor -- and had no caller. `declinedUids` has been written on every attempt
  // termination since MATCH-011, so the data the gate needs was already there; only the decision was
  // missing.
  //
  // Only an attempt that actually ran and expired can inform this. A FILLED attempt ends the dispatch
  // above, and a cancelled one never asked anyone.
  const finished = state.attempts.filter((attempt) => attempt.status === "EXPIRED");
  const lastFinished = finished[finished.length - 1];
  //
  // Only a genuine WIDENING is gated. Staying at the same radius means the same ring is being retried,
  // which is the ladder's normal behaviour within one ring -- gating that would stop a job at its first
  // radius whenever the first group had not yet responded, and the trim test caught exactly that.
  if (lastFinished && radiusKm > lastFinished.radiusKm) {
    // `lastGroupResponded` is how many ENGAGED, so it is the group minus the declines. Passing the
    // decline count directly inverted the gate: a ring nobody answered read as a 100% response and a
    // ring everyone answered read as zero. The predicate is unit-tested and correct; the mistake was
    // in what this call site handed it.
    const responded = lastFinished.candidateUids.length - (lastFinished.declinedUids?.length ?? 0);
    const gate = shouldExpand({
      totalContacted: alreadyContacted,
      lastGroupSize: lastFinished.candidateUids.length,
      lastGroupResponded: responded,
      nextRadiusKm: radiusKm,
      policy: batchPolicy,
    });
    if (!gate.expand) {
      return {
        action: "STOP",
        radiusKm: null,
        candidateUids: [],
        outcome: "ATTEMPTS_EXHAUSTED",
        reason: `not widening to ${radiusKm} km: ${gate.reason}`,
      };
    }
  }

  const pool = candidatesByRadius.get(radiusKm) ?? [];
  const remainingBudget = config.maxWorkersPerJob - alreadyContacted;
  // MSG-024: the group size stays `DISPATCH_CANDIDATES_PER_GROUP`. `BatchPolicy.smsGroupSize`
  // defaults to 10 against that knob's 3, so letting the policy win would silently triple the
  // billable messages per group on every existing deployment -- a cost regression dressed as a
  // wiring fix. One name owns the group size, exactly as MSG-019 settled the ladder.
  const candidateUids = pool.slice(0, Math.min(config.candidatesPerGroup, remainingBudget));
  if (candidateUids.length === 0) {
    return {
      action: "STOP",
      radiusKm,
      candidateUids: [],
      outcome: "NO_ELIGIBLE_WORKERS",
      reason: `no eligible worker within ${radiusKm} km`,
    };
  }
  return {
    action: "DISPATCH",
    radiusKm,
    candidateUids,
    reason: `contacting ${candidateUids.length} worker(s) within ${radiusKm} km`,
  };
}

/**
 * Does deciding this tick require knowing who is nearby?
 *
 * `nextDispatchStep` can reach WAIT, STOP and SKIPPED verdicts from `state`, `config` and `now`
 * alone, yet the runner used to discover every rung of the radius ladder before asking it. In a
 * 3-rung ladder that is three capped provider queries plus the stats read load for them, spent to
 * decide "the current group still has 12 s left". A 25 s window with a 5 s sweep is five wasted
 * discovery rounds per attempt, on every job, forever.
 *
 * This predicate mirrors the opening of `nextDispatchStep` and must be kept in step with it: it
 * returns true only when the step could actually act on candidates. It is deliberately a separate
 * pure function rather than an inlined early return in the runner, so the agreement between the two
 * is a testable property (`nextDispatchStep` may not return DISPATCH when this says false).
 */
export function discoveryNeeded(input: {
  state: DispatchState;
  config: DispatchConfig;
  now: number;
}): boolean {
  const { state, config, now } = input;
  if (state.cancelled) return false;
  if (state.jobExpired) return false;
  if (state.attempts.some((attempt) => attempt.status === "FILLED")) return false;
  if (totalDurationExceeded(state, config, now)) return false;
  // A live attempt never opens a second group, whatever it can see.
  if (activeAttempt(state)) return false;
  return true;
}

/** Append an attempt, enforcing the sequential invariant even if a caller gets it wrong. */
export function startAttempt(
  state: DispatchState,
  input: { radiusKm: number; candidateUids: readonly string[]; now: number; config: DispatchConfig }
): DispatchState {
  if (!canStartAttempt(state, input.config, input.now)) {
    throw new Error("dispatch: refusing to start an attempt while another is active or dispatch has stopped");
  }
  if (input.candidateUids.length === 0) {
    throw new Error("dispatch: refusing to create an empty attempt");
  }
  const attempt: AttemptRecord = {
    attemptNumber: state.attempts.length + 1,
    radiusKm: input.radiusKm,
    status: "ACTIVE",
    candidateUids: [...input.candidateUids],
    deadline: input.now + input.config.acceptanceWindowMs,
  };
  return {
    ...state,
    attempts: [...state.attempts, attempt],
    contactedUids: [...new Set([...state.contactedUids, ...input.candidateUids])],
  };
}

/** Close the active attempt with an explicit status and record the winner when there is one. */
export function closeAttempt(
  state: DispatchState,
  status: Exclude<AttemptStatus, "ACTIVE">,
  winnerUid: string | null = null
): DispatchState {
  let closed = false;
  const attempts = state.attempts.map((attempt) => {
    if (attempt.status !== "ACTIVE" || closed) return attempt;
    closed = true;
    return { ...attempt, status, ...(winnerUid ? { winnerUid } : {}) };
  });
  if (!closed) throw new Error("dispatch: there is no active attempt to close");
  return { ...state, attempts };
}

/** Expire whatever is active. Called on a deadline sweep so a dead attempt cannot block progress. */
export function expireStaleAttempts(state: DispatchState, now: number): DispatchState {
  const live = activeAttempt(state);
  if (!live || now < live.deadline) return state;
  return closeAttempt(state, "EXPIRED");
}

/**
 * Workers already contacted for this job, across every attempt. The dedupe input for the next group.
 * Derived rather than stored twice, so the two can never disagree.
 */
export function contactedForJob(state: DispatchState): string[] {
  const seen = new Set<string>(state.contactedUids);
  for (const attempt of state.attempts) for (const uid of attempt.candidateUids) seen.add(uid);
  return [...seen];
}
