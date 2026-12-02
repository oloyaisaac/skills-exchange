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
  /** Hard stop on total dispatch duration, so a job cannot be dispatched forever. */
  maxTotalDurationMs: number;
}

export const DEFAULT_DISPATCH_CONFIG: DispatchConfig = {
  candidatesPerGroup: DISPATCH_DEFAULTS.candidatesPerGroup,
  radiusLadderKm: DISPATCH_DEFAULTS.radiusLadderKm,
  acceptanceWindowMs: DISPATCH_DEFAULTS.acceptanceWindowMs,
  maxAttemptsPerRadius: DISPATCH_DEFAULTS.maxAttemptsPerRadius,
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
}): NextStep {
  const { state, config, now, candidatesByRadius } = input;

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

  const pool = candidatesByRadius.get(radiusKm) ?? [];
  const candidateUids = pool.slice(0, config.candidatesPerGroup);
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
