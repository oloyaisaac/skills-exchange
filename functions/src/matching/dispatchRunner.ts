/**
 * Dispatch orchestration (MATCH-007). Pure: every side effect arrives through `DispatchPorts`.
 *
 * This is the seam that turns four proven pieces into one decision:
 *
 *   discovery   -> who is in range
 *   eligibility -> who may be contacted, and why the rest may not
 *   ranking     -> in what order
 *   dispatch    -> whether to open a group, wait, or stop
 *
 * It is pure for a reason that is not stylistic. The orchestration is the part most likely to be
 * wrong, and it is the part an emulator test can least easily cover: the interesting cases are
 * "attempt expired and the next radius has nobody", "two ticks raced", "the job was cancelled
 * mid-attempt". Each is a two-line unit test here and a fixture nightmare against a real database.
 *
 * ## Idempotence
 *
 * A scheduled tick and a trigger can both fire for the same job. The runner is written so a second
 * run at the same instant sees the first run's ACTIVE attempt and returns WAIT: `startAttempt`
 * refuses to open a second group, and the attempt id is deterministic, so a *repeated* write
 * overwrites rather than appending.
 *
 * ## The sequential invariant is enforced three times
 *
 * At the state machine (`startAttempt` throws), at the persistence layer (overlapping ACTIVE rows are
 * surfaced, not resolved), and here (a tick that finds an overlap stops with ERROR rather than
 * picking a winner by document order).
 */

import {
  DEFAULT_DISPATCH_CONFIG,
  activeAttempt,
  closeAttempt,
  expireStaleAttempts,
  nextDispatchStep,
  discoveryNeeded,
  startAttempt,
  type AttemptRecord,
  type DispatchConfig,
  type DispatchOutcome,
  type DispatchState,
} from "./dispatch.js";
import { filterEligible, rankCandidates, type Candidate, type JobRequirement } from "./eligibility.js";
import { discoverInRadius } from "./discovery.js";
import { OPEN_TO_WORKERS } from "./jobStatusVocabulary.js";
import type { LatLng } from "./geohash.js";
import {
  activeAttemptDocuments,
  deserializeDispatchState,
  hasOverlappingAttempts,
  serializeAttempt,
  type AttemptDocument,
} from "./persistence.js";

/** Everything the runner needs from the outside world. */
export interface DispatchPorts {
  /** The job, as the dispatcher needs it. Null when the job has been deleted. */
  loadJob: (jobId: string) => Promise<DispatchJob | null>;
  /** Every attempt document for the job, unordered. */
  loadAttempts: (jobId: string) => Promise<readonly Record<string, unknown>[]>;
  /** Provider rows whose geohash is in `cells`. Implemented as one `in` query. */
  fetchByCells: (cells: readonly string[]) => Promise<readonly Candidate[]>;
  /**
   * GAP-007: uids the JOB POSTER has blocked, or who have blocked the poster.
   *
   * Optional so existing test doubles keep compiling, and defaulted to "nobody" -- but the production
   * port at `dispatchPorts()` supplies it. A block that dispatch does not consult is a block that did
   * not work: the whole point is that the platform stops contacting that person about your work.
   *
   * Returned as one set rather than a predicate because the rule is MUTUAL: either party blocking the
   * other stops contact in both directions, so production queries both top-level relationship directions. A read failure or
   * incomplete result must propagate rather than default to an empty list.
   */
  loadBlockedUids?: (jobId: string, posterUid: string) => Promise<readonly string[]>;
  /** Server-maintained statistics by uid. Missing entries mean "no history". */
  loadStats: (uids: readonly string[]) => Promise<Readonly<Record<string, Record<string, number>>>>;
  /** Persistent write of one attempt. Must be idempotent on `attemptNumber`. */
  saveAttempt: (document: AttemptDocument) => Promise<void>;
  /** Record why dispatch stopped, for the customer and for support. */
  recordOutcome: (jobId: string, outcome: DispatchOutcome, reason: string) => Promise<void>;
  /** Ask the contacted workers. MATCH-009 owns delivery; the runner only names recipients. */
  notifyCandidates?: (input: {
    jobId: string;
    attemptNumber: number;
    candidateUids: readonly string[];
    deadline: number;
    radiusKm: number;
    /** What the worker is told the job is. Never the customer's address (MATCH-009). */
    serviceLabel: string;
  }) => Promise<void>;
  /**
   * MSG-022: tell the contacted workers that a lapsed group closed with no winner.
   *
   * Optional so a test double that does not care can omit it, exactly like `notifyCandidates`. The
   * runner names the recipients; delivery belongs to the caller (MATCH-009), which is why this is a
   * port and not an import of the FCM sender.
   */
  notifyAttemptExpired?: (input: {
    jobId: string;
    attemptNumber: number;
    candidateUids: readonly string[];
    serviceLabel: string;
  }) => Promise<void>;
}

/** The slice of a job the dispatcher is allowed to read. */
export interface DispatchJob {
  jobId: string;
  status: string;
  /** Per-job switch (D-2026-11-24-3). Absent or false means "do not dispatch". */
  dispatchEnabled?: boolean;
  moneyMovementFrozen?: boolean;
  timersSuspended?: boolean;
  category: string;
  skill: string;
  /** Pinned at creation (D-2026-11-24-2). */
  latitude?: number | null;
  longitude?: number | null;
  /** Epoch ms, used as the fallback start time when no attempt exists yet. */
  createdAtMs?: number | null;
  /**
   * GAP-007: who posted the job, so their block list can be honoured.
   *
   * `postedByUid` is the app's authorship column (`AppDatabase.kt` C2-2 fix #4). Optional because jobs
   * created before that column existed have no trustworthy owner, and discovery test doubles may omit it. Production contact authorization refuses a job
   * without an authoritative poster; no historical contacted list overrides that refusal.
   */
  posterUid?: string | null;
  assignedProviderId?: string | null;
}

/**
 * The only statuses at which a job may be dispatched, in BOTH vocabularies that reach Firestore.
 *
 * An ALLOWLIST, not a list of terminal statuses. A deny-list is the wrong shape here: a status added
 * later would silently become dispatchable, and dispatch is the thing that contacts strangers about a
 * job.
 *
 * ## Why every entry appears twice
 *
 * There are two job-status vocabularies and BOTH are written to `jobs/{id}.status`:
 *
 *   - the local `JobStatus` enum (`Entities.kt`), which is what the state machine and the kanban use;
 *   - the Firestore vocabulary (`firestore.rules`: `REQUESTED` / `QUOTED` / `ACCEPTED_FUNDED`), which
 *     `JobStatusVocabulary.firestoreValue` translates to before `syncJobToFirestore` writes.
 *
 * REM-109: this set held only the LOCAL spelling, `POSTED`/`QUOTING`. The app writes `REQUESTED` for a
 * posted job and `QUOTED` while quotes arrive, so neither ever matched and **dispatch never fired for a
 * real job** -- while the job sat there looking correctly posted, and the dispatcher reported an empty
 * service area. Every unit test passed because the fixtures used the local spelling, which is not what
 * the app sends.
 *
 * So the set names both spellings, and `scripts/check_job_status_vocabulary_agreement.mjs` reads the
 * Kotlin translation table and fails the build if a pre-hire local status ever maps to a value that is
 * absent from here. Adding the literal alone would fix today and drift again the first time somebody
 * edits the mapping.
 *
 * The four values are the two states, twice: `REQUESTED`/`POSTED` (awaiting workers) and
 * `QUOTED`/`QUOTING` (the same job while quotes arrive). Once any worker is selected the job is
 * `ACCEPTED_FUNDED`/`WORKER_SELECTED` and is no longer open to a dispatcher.
 */
export const DISPATCHABLE_STATUSES: ReadonlySet<string> = OPEN_TO_WORKERS;

/**
 * The same allowlist as a LIST, for the Firestore query that selects candidate jobs.
 *
 * REM-103: the runner accepted `QUOTING` and the query that finds jobs to dispatch only asked for
 * `POSTED`. The two were written independently, the set was private to this module so nothing could
 * share it, and the result was that a job which received a quote stopped being matched to workers --
 * exactly the moment more quotes are wanted. A job that quietly stops being dispatched looks like a
 * quiet marketplace, not like a bug.
 *
 * Exported so the query DERIVES its filter from this list instead of repeating it. Duplicating a
 * vocabulary in two places is how the two halves of this feature came to disagree.
 */
export const DISPATCHABLE_STATUS_LIST: readonly string[] = [...DISPATCHABLE_STATUSES];

export interface DispatchTickResult {
  jobId: string;
  action: "DISPATCHED" | "WAITED" | "STOPPED" | "SKIPPED" | "ERROR";
  outcome?: DispatchOutcome;
  reason: string;
  attemptNumber?: number;
  candidateUids?: string[];
}

/**
 * One dispatch step for one job.
 *
 * Never throws for an ordinary business condition (no candidates, job cancelled, overlap detected):
 * those are results. It throws only for a programming error, because a scheduled sweep that throws
 * stops processing the remaining jobs.
 */
export async function runDispatchTick(
  jobId: string,
  ports: DispatchPorts,
  options: { now?: number; config?: Partial<DispatchConfig> } = {}
): Promise<DispatchTickResult> {
  const now = options.now ?? Date.now();
  const config: DispatchConfig = { ...DEFAULT_DISPATCH_CONFIG, ...options.config };

  const job = await ports.loadJob(jobId);
  if (!job) {
    return { jobId, action: "SKIPPED", reason: "job not found" };
  }

  // Dispatch is opt-in per job (D-2026-11-24-3). The flag is read here rather than at the trigger so
  // a misconfigured job cannot start a dispatch through any other path either.
  if (job.dispatchEnabled !== true) {
    return { jobId, action: "SKIPPED", reason: "dispatch not enabled for this job" };
  }
  if (job.moneyMovementFrozen === true || job.timersSuspended === true) {
    return { jobId, action: "SKIPPED", reason: "job is paused for review" };
  }
  const status = String(job.status || "").toUpperCase();
  if (!DISPATCHABLE_STATUSES.has(status)) {
    return { jobId, action: "SKIPPED", reason: `job status ${job.status || "(none)"} is not dispatchable` };
  }
  if (job.assignedProviderId) {
    // The owner may have hired through the existing path while dispatch was running. That is the
    // authoritative assignment and it already happened; dispatch must not compete with it.
    return { jobId, action: "SKIPPED", reason: "job already has an assigned provider" };
  }

  const documents = await ports.loadAttempts(jobId);

  // A corrupt state is reported, never resolved by picking one. Resolving would make the winner
  // depend on Firestore's return order, which is exactly what the sequential invariant exists to
  // prevent.
  if (hasOverlappingAttempts(documents)) {
    const active = activeAttemptDocuments(documents).length;
    await ports.recordOutcome(jobId, "ERROR", `${active} attempts are ACTIVE at once; dispatch halted`);
    return {
      jobId,
      action: "ERROR",
      outcome: "ERROR",
      reason: `${active} overlapping ACTIVE attempts`,
    };
  }

  let state = deserializeDispatchState(jobId, documents, {
    fallbackStartedAt: job.createdAtMs ?? now,
  });

  // Expire a lapsed attempt before deciding, so its outcome is recorded rather than silently
  // abandoned. `nextDispatchStep` returns WAIT for this case on purpose: the caller must close the
  // attempt first, which is what keeps the sequencing explicit.
  const beforeExpiry = activeAttempt(state);
  if (beforeExpiry) {
    state = expireStaleAttempts(state, now);
    const after = activeAttempt(state);
    if (beforeExpiry && !after) {
      const expired = state.attempts.find((a) => a.attemptNumber === beforeExpiry.attemptNumber);
      if (expired) {
        await ports.saveAttempt(
          serializeAttempt(state, expired, {
            createdAt: beforeExpiry.deadline - config.acceptanceWindowMs,
            failureReason: "ALL_TIMED_OUT",
          })
        );
        // MSG-022: the group lapsed with no answer. Until this existed the contacted workers were
        // told nothing and were left believing the opportunity was still live. Sent after the save,
        // because the attempt close is the durable fact and a failed push must not lose it.
        if (ports.notifyAttemptExpired) {
          await ports.notifyAttemptExpired({
            jobId,
            attemptNumber: beforeExpiry.attemptNumber,
            candidateUids: beforeExpiry.candidateUids,
            serviceLabel: String(job.skill ?? job.category ?? "job"),
          });
        }
      }
    }
  }

  const centre = resolveCentre(job);
  if (!centre) {
    // No pinned coordinates: refuse to guess (D-2026-11-24-2). Guessing from a district centroid
    // would dispatch to workers near a point the customer never chose.
    await ports.recordOutcome(jobId, "NO_LOCATION", "job has no pinned coordinates");
    return { jobId, action: "STOPPED", outcome: "NO_LOCATION", reason: "job has no pinned coordinates" };
  }

  const contacted = [...state.contactedUids];
  const requirement: JobRequirement = {
    category: job.category,
    skill: job.skill,
    centre,
  };

  const candidatesByRadius = new Map<number, string[]>();
  // MATCH-014: don't discover what the decision cannot use. While a group is live, or the job has
  // stopped, `nextDispatchStep` answers from state alone; reading three rungs of the ladder to learn
  // that is pure cost. When discovery is needed the loop still fills in every rung, because
  // `nextRadiusKm` walks the ladder and a partially-filled map would look like "nobody at 10 km".
  if (discoveryNeeded({ state, config, now })) {
    for (const radiusKm of config.radiusLadderKm) {
      const discovery = await discoverInRadius(centre, radiusKm, ports.fetchByCells);
      // GAP-007: read once per radius rather than per candidate. A failure here must not contact
      // anyone: if the block list cannot be read we do not know who is blocked, and contacting a person
      // who asked not to be contacted is the one outcome this feature exists to prevent. So a throw
      // propagates and the tick fails closed.
      const blockedUids = ports.loadBlockedUids && job.posterUid
        ? await ports.loadBlockedUids(job.jobId, job.posterUid)
        : [];
      const { eligible } = filterEligible(discovery.candidates, requirement, {
        now,
        radiusKm,
        contactedUids: contacted,
        blockedUids,
      });

      const stats = await ports.loadStats(eligible.map((candidate) => candidate.uid));
      const ranked = rankCandidates(eligible, requirement, stats, radiusKm);
      candidatesByRadius.set(
        radiusKm,
        ranked.map((candidate) => candidate.uid)
      );
    }
  }

  // MSG-024: pass the policy, not just the ceiling. `nextDispatchStep` falls back to
  // `DEFAULT_BATCH_POLICY` when this is absent, which is exactly how three documented knobs came to
  // do nothing: the reader existed and the caller never supplied its input.
  const step = nextDispatchStep({
    state,
    config,
    now,
    candidatesByRadius,
    ...(config.batchPolicy ? { batchPolicy: config.batchPolicy } : {}),
  });

  if (step.action === "WAIT") {
    return { jobId, action: "WAITED", reason: step.reason };
  }

  if (step.action === "STOP") {
    const outcome = step.outcome ?? "ERROR";
    await ports.recordOutcome(jobId, outcome, step.reason);
    return { jobId, action: "STOPPED", outcome, reason: step.reason };
  }

  const radiusKm = step.radiusKm as number;
  state = startAttempt(state, {
    radiusKm,
    candidateUids: step.candidateUids,
    now,
    config,
  });

  const attempt = state.attempts[state.attempts.length - 1];
  if (!attempt) {
    return { jobId, action: "ERROR", outcome: "ERROR", reason: "startAttempt produced no attempt" };
  }

  await ports.saveAttempt(serializeAttempt(state, attempt, { createdAt: now }));

  if (ports.notifyCandidates) {
    // Notification failure must not roll back the attempt: the attempt is the record of what the
    // system decided, and a delivery retry is MATCH-009's problem. Silently skipping the save would
    // mean the next tick re-decides and possibly picks a different group.
    try {
      await ports.notifyCandidates({
        jobId,
        attemptNumber: attempt.attemptNumber,
        candidateUids: attempt.candidateUids,
        deadline: attempt.deadline,
        radiusKm: attempt.radiusKm,
        // The skill being dispatched for, which is what the worker recognises. The job's address,
        // coordinates and customer never leave the server at this stage.
        serviceLabel: job.skill || job.category,
      });
    } catch {
      // Deliberately swallowed here and reported by the caller's log; see comment above.
    }
  }

  return {
    jobId,
    action: "DISPATCHED",
    reason: step.reason,
    attemptNumber: attempt.attemptNumber,
    candidateUids: [...attempt.candidateUids],
  };
}

/**
 * The point a job is dispatched around.
 *
 * Only the pinned coordinates are accepted. Falling back to a district centroid would dispatch
 * workers to a point the customer did not choose, and the distance from it would be presented as if
 * it were distance to the job.
 */
export function resolveCentre(job: DispatchJob): LatLng | null {
  const { latitude, longitude } = job;
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return null;
  }
  return { lat: latitude, lng: longitude };
}

/**
 * Close an attempt because a worker accepted.
 *
 * Kept separate from the tick: acceptance is decided by MATCH-008's transaction, and this only
 * records the outcome. Calling it twice is harmless — `closeAttempt` throws when there is nothing to
 * close, and the caller treats that as "already closed", which is the idempotent outcome.
 */
export function markAttemptFilled(
  state: DispatchState,
  winnerUid: string
): { state: DispatchState; alreadyClosed: boolean } {
  const live = activeAttempt(state);
  if (!live) return { state, alreadyClosed: true };
  // The winner must be one of the workers this attempt actually contacted. Anything else means the
  // assignment came from somewhere other than this dispatch.
  if (!live.candidateUids.includes(winnerUid)) {
    throw new Error(
      `dispatch: ${winnerUid} was not contacted by attempt ${live.attemptNumber}; refusing to record it as the winner`
    );
  }
  return { state: closeAttempt(state, "FILLED", winnerUid), alreadyClosed: false };
}

/** Deserialise the state a caller needs to close an attempt, without re-running discovery. */
export function stateFromAttempts(
  jobId: string,
  documents: readonly Record<string, unknown>[],
  fallbackStartedAt: number
): DispatchState {
  return deserializeDispatchState(jobId, documents, { fallbackStartedAt });
}

export type { AttemptRecord };
