/**
 * T5/§13: server-side job transition authority.
 *
 * The 13-state machine exists in exactly one place today: `JobStatus.validTransitions` in the Kotlin
 * client (`app/.../db/Entities.kt`). The server enforced transitions at four specific call sites --
 * accept, decline, cancel, release -- and nowhere else. Everything between those points was governed by
 * whichever screen the person happened to be on.
 *
 * That is the wrong side of the trust boundary. A client can be modified, rolled back, or simply be an
 * old APK on a phone that has not updated; the transition table it carries is advice. This module is the
 * server's own copy, and `scripts/check_job_transition_parity.mjs` reads the Kotlin table and fails the
 * build if the two ever disagree -- so "the server has its own copy" cannot quietly become "the server has
 * an older copy".
 *
 * ## Two vocabularies, one graph
 *
 * A job's stored status can be the local spelling (`POSTED`, `QUOTING`, `PAYMENT_RELEASED`) or the
 * Firestore one (`REQUESTED`, `QUOTED`, `RELEASED`), because both reach the document (REM-109). A
 * transition table written against one spelling would refuse legitimate moves on rows written in the
 * other -- the exact defect REM-109 fixed in three modules. So the graph is defined over the LOCAL names
 * (which are the richer set, and the ones the client table uses) and every status is normalised INTO that
 * space before the lookup. `toLocal` is that normalisation and it is the only translation in the file.
 *
 * ## Actor rules are part of the transition, not a wrapper around it
 *
 * "May this move happen" and "may this PERSON move it" are one question. Answering them separately is how
 * a resident ends up able to mark work complete, or a worker able to release their own escrow: each check
 * passes, and the pair of them is wrong. So `TRANSITION_ACTORS` names, per edge, who may perform it.
 *
 * Deliberately absent from that table: `SYSTEM`. A timer or a sweep is a real actor (expiry, auto-release),
 * and modelling it as a person would let a caller claim to be one. It is its own value.
 */

/** The 13 states, in the client's spelling. This is the canonical space for the graph. */
export const JOB_STATES = [
  "DRAFT",
  "POSTED",
  "QUOTING",
  "WORKER_SELECTED",
  "ACCEPTED",
  "WORKER_EN_ROUTE",
  "ARRIVED",
  "IN_PROGRESS",
  "COMPLETED",
  "PAYMENT_RELEASED",
  "CANCELLED",
  "DISPUTED",
  "EXPIRED",
] as const;
export type JobState = (typeof JOB_STATES)[number];

/**
 * The transition graph. Identical to `JobStatus.validTransitions` in the Kotlin client, and the parity
 * guard fails the build if it drifts.
 *
 * Read the entries as decisions, not as a list:
 *   - `CANCELLED` and `EXPIRED` have NO outgoing edges. A finished job is finished; a re-open is a new job.
 *   - `PAYMENT_RELEASED` may only go to `DISPUTED`. Money can be argued with after it has moved; it cannot
 *     be silently un-moved.
 *   - `DISPUTED` may return to `COMPLETED` (the dispute was resolved in the worker's favour and the flow
 *     resumes) or `CANCELLED` (it was resolved against). It may not jump straight to `PAYMENT_RELEASED`:
 *     settling money is a decision with its own record, not a side effect of leaving a dispute.
 *   - `COMPLETED` cannot go back to `IN_PROGRESS`. Work that resumes after being marked complete is a new
 *     agreement, and letting the state rewind would erase the completion timestamp a dispute depends on.
 */
export const TRANSITIONS: Readonly<Record<JobState, readonly JobState[]>> = {
  DRAFT: ["POSTED", "CANCELLED"],
  POSTED: ["QUOTING", "CANCELLED", "EXPIRED"],
  QUOTING: ["WORKER_SELECTED", "CANCELLED", "EXPIRED"],
  WORKER_SELECTED: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["WORKER_EN_ROUTE", "IN_PROGRESS", "CANCELLED", "DISPUTED"],
  WORKER_EN_ROUTE: ["ARRIVED", "CANCELLED", "DISPUTED"],
  ARRIVED: ["IN_PROGRESS", "CANCELLED", "DISPUTED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED", "DISPUTED"],
  COMPLETED: ["PAYMENT_RELEASED", "DISPUTED"],
  PAYMENT_RELEASED: ["DISPUTED"],
  DISPUTED: ["COMPLETED", "CANCELLED"],
  CANCELLED: [],
  EXPIRED: [],
};

/**
 * Firestore spelling → local spelling. The ONLY translation in this file.
 *
 * Mirrors `JobStatusVocabulary.firestoreValue` in reverse. `RELEASED` is the one asymmetry worth naming:
 * the app writes it for `PAYMENT_RELEASED`, and the reverse map has to put it back there rather than to a
 * state that does not exist in the graph.
 */
const FROM_FIRESTORE: Readonly<Record<string, JobState>> = {
  DRAFT: "DRAFT",
  REQUESTED: "POSTED",
  QUOTED: "QUOTING",
  // A quote decision is selection, NOT funding or permission to start work.
  QUOTE_ACCEPTED: "WORKER_SELECTED",
  ACCEPTED_FUNDED: "ACCEPTED",
  IN_PROGRESS: "IN_PROGRESS",
  COMPLETED: "COMPLETED",
  RELEASED: "PAYMENT_RELEASED",
  CANCELLED: "CANCELLED",
  CANCELED: "CANCELLED",
  EXPIRED: "EXPIRED",
  DISPUTED: "DISPUTED",
  // Local spellings map to themselves, so a mixed document is handled either way.
  POSTED: "POSTED",
  QUOTING: "QUOTING",
  WORKER_SELECTED: "WORKER_SELECTED",
  ACCEPTED: "ACCEPTED",
  WORKER_EN_ROUTE: "WORKER_EN_ROUTE",
  ARRIVED: "ARRIVED",
  WORK_COMPLETED: "COMPLETED",
  PAYMENT_RELEASED: "PAYMENT_RELEASED",
};

/** Who is performing the move. `SYSTEM` is a timer or a sweep, never a caller. */
export type TransitionActor = "CLIENT" | "WORKER" | "SYSTEM" | "ADMIN";

/** The parties to a job, as the document records them. */
export interface JobParties {
  ownerUid: string;
  workerUid: string;
}

/** Normalise any stored status into the graph's space, or `null` if it is not a status we know. */
export function toLocal(raw: unknown): JobState | null {
  const key = String(raw ?? "").trim().toUpperCase();
  return FROM_FIRESTORE[key] ?? null;
}

/** Whether `to` follows `from`. Unknown statuses are never allowed to move. */
export function canTransition(from: unknown, to: unknown): boolean {
  const fromState = toLocal(from);
  const toState = toLocal(to);
  if (fromState === null || toState === null) return false;
  return TRANSITIONS[fromState].includes(toState);
}

/**
 * Which actors may perform each edge.
 *
 * The interesting entries, and why they are the interesting ones:
 *
 *   - **Only the OWNER posts or cancels.** A worker cancelling a job they had accepted is a resignation,
 *     not a cancellation, and it has a different consequence for their reliability record. Modelling it as
 *     CANCELLED would let a worker erase a commitment from the job's history.
 *   - **Only the WORKER moves the job towards arrival and completion.** The owner marking `COMPLETED` is a
 *     resident claiming a worker finished, which would let them trigger release without the worker's word.
 *   - **Only the OWNER releases payment.** The worker cannot pay themselves.
 *   - **Expiry is SYSTEM only.** A client that could expire its own job could dodge a reliability record.
 *   - **Disputes may be raised by EITHER party.** Either can be wronged.
 *   - **Admins may not transition.** An admin resolves a dispute through the dispute workflow, which
 *     records a decision; a raw state change by an admin would be a money movement with no adjudication.
 */
const EDGE_ACTORS: Readonly<Record<string, readonly TransitionActor[]>> = {
  "DRAFT>POSTED": ["CLIENT"],
  "DRAFT>CANCELLED": ["CLIENT"],
  "POSTED>QUOTING": ["CLIENT"],
  "POSTED>CANCELLED": ["CLIENT"],
  "POSTED>EXPIRED": ["SYSTEM"],
  "QUOTING>WORKER_SELECTED": ["CLIENT"],
  "QUOTING>CANCELLED": ["CLIENT"],
  "QUOTING>EXPIRED": ["SYSTEM"],
  "WORKER_SELECTED>ACCEPTED": ["WORKER", "SYSTEM"],
  "WORKER_SELECTED>CANCELLED": ["CLIENT"],
  "ACCEPTED>WORKER_EN_ROUTE": ["WORKER"],
  "ACCEPTED>IN_PROGRESS": ["WORKER"],
  "ACCEPTED>CANCELLED": ["CLIENT"],
  "ACCEPTED>DISPUTED": ["CLIENT", "WORKER"],
  "WORKER_EN_ROUTE>ARRIVED": ["WORKER"],
  "WORKER_EN_ROUTE>CANCELLED": ["CLIENT"],
  "WORKER_EN_ROUTE>DISPUTED": ["CLIENT", "WORKER"],
  "ARRIVED>IN_PROGRESS": ["WORKER"],
  "ARRIVED>CANCELLED": ["CLIENT"],
  "ARRIVED>DISPUTED": ["CLIENT", "WORKER"],
  "IN_PROGRESS>COMPLETED": ["WORKER"],
  "IN_PROGRESS>CANCELLED": ["CLIENT"],
  "IN_PROGRESS>DISPUTED": ["CLIENT", "WORKER"],
  "COMPLETED>PAYMENT_RELEASED": ["CLIENT"],
  "COMPLETED>DISPUTED": ["CLIENT", "WORKER"],
  "PAYMENT_RELEASED>DISPUTED": ["CLIENT", "WORKER"],
  "DISPUTED>COMPLETED": ["SYSTEM", "ADMIN"],
  "DISPUTED>CANCELLED": ["SYSTEM", "ADMIN"],
};

export type TransitionDecision =
  | { ok: true; from: JobState; to: JobState }
  | { ok: false; code: "UNKNOWN_STATUS" | "ILLEGAL_TRANSITION" | "WRONG_ACTOR"; message: string };

/**
 * The whole decision: may this move happen, by this actor, on this job.
 *
 * The actor is derived from the uid and the job's own party fields rather than passed in, so a caller
 * cannot claim to be the worker. `actorRole` is only consulted for `SYSTEM` and `ADMIN`, which are
 * established by the calling context (a trigger, or an admin capability) and never by a client payload.
 */
export function decideTransition(input: {
  from: unknown;
  to: unknown;
  /** The authenticated uid of the caller, or "" for a system actor. */
  callerUid: string;
  /** Explicit role for non-client actors, set by the calling context. */
  actorRole?: "SYSTEM" | "ADMIN" | null;
  parties: JobParties;
}): TransitionDecision {
  const from = toLocal(input.from);
  const to = toLocal(input.to);
  if (from === null) {
    return {
      ok: false,
      code: "UNKNOWN_STATUS",
      message: `The job is in an unrecognised state (${String(input.from)}), so nothing may be assumed about what may follow it.`,
    };
  }
  if (to === null) {
    return {
      ok: false,
      code: "UNKNOWN_STATUS",
      message: `${String(input.to)} is not a job state.`,
    };
  }
  if (!TRANSITIONS[from].includes(to)) {
    return {
      ok: false,
      code: "ILLEGAL_TRANSITION",
      message: `A job cannot move from ${from} to ${to}.`,
    };
  }

  const permitted = EDGE_ACTORS[`${from}>${to}`] ?? [];
  const actors = resolveActors(input.callerUid, input.actorRole ?? null, input.parties);
  if (!actors.some((actor) => permitted.includes(actor))) {
    return {
      ok: false,
      code: "WRONG_ACTOR",
      // Names the move and the actor, never the other party's uid -- a refusal must not leak who the
      // worker is to someone who should not know.
      message: `This move (${from} to ${to}) cannot be made by you.`,
    };
  }

  return { ok: true, from, to };
}

/**
 * Graph legality ALONE: does this edge exist, ignoring who might be allowed to traverse it?
 *
 * `decideTransition` answers "may THIS ACTOR make this move", which needs a caller. A Firestore trigger
 * has no caller -- it observes a document that is already written -- so asking it for an actor decision
 * can only ever produce WRONG_ACTOR for every worker edge, which is the opposite of useful. This answers
 * the other question: "does the state machine contain this move at all".
 *
 * That distinction is the whole point of a post-hoc check. `COMPLETED -> IN_PROGRESS` is not in the graph
 * for anyone; it is a rewind, and rewind is the defect a status field is supposed to make impossible.
 * `ACCEPTED -> IN_PROGRESS` is a real edge that some actor may take, so a trigger seeing it must stay quiet
 * even though it cannot name who took it.
 */
export function graphVerdict(
  from: unknown,
  to: unknown
): { ok: true; from: JobState; to: JobState } | { ok: false; code: "UNKNOWN_STATUS" | "ILLEGAL_TRANSITION"; message: string } {
  const localFrom = toLocal(from);
  const localTo = toLocal(to);
  if (localFrom === null) {
    return {
      ok: false,
      code: "UNKNOWN_STATUS",
      message: `The job was in an unrecognised state (${String(from)}), so nothing may be assumed about what follows it.`,
    };
  }
  if (localTo === null) {
    return { ok: false, code: "UNKNOWN_STATUS", message: `${String(to)} is not a job state.` };
  }
  if (!TRANSITIONS[localFrom].includes(localTo)) {
    return { ok: false, code: "ILLEGAL_TRANSITION", message: `A job cannot move from ${localFrom} to ${localTo}.` };
  }
  return { ok: true, from: localFrom, to: localTo };
}

/**
 * Which actors a caller may be.
 *
 * A uid that is BOTH owner and worker (impossible on a real job, possible in bad data) resolves to both,
 * which is the permissive direction -- and deliberately so: the alternative is a job nobody can move,
 * and the data problem is better found by a consistency check than by deadlocking a live job.
 */
export function resolveActors(
  callerUid: string,
  actorRole: "SYSTEM" | "ADMIN" | null,
  parties: JobParties
): TransitionActor[] {
  if (actorRole === "SYSTEM") return ["SYSTEM"];
  if (actorRole === "ADMIN") return ["ADMIN"];
  const actors: TransitionActor[] = [];
  if (callerUid && callerUid === parties.ownerUid) actors.push("CLIENT");
  if (callerUid && callerUid === parties.workerUid) actors.push("WORKER");
  return actors;
}

/**
 * Whether a status is terminal, for the paths that need to know when to stop chasing a job
 * (closing a dispatch attempt, refusing a new attempt, ending a reminder sweep).
 */
export function isTerminal(raw: unknown): boolean {
  const state = toLocal(raw);
  return state !== null && TRANSITIONS[state].length === 0;
}

/**
 * The transitions available FROM a status, for a UI to render without carrying its own copy of the graph.
 *
 * Filtered by actor, so the client cannot offer a button the server will refuse -- which is the whole
 * point of the client and the server agreeing on one table rather than two.
 */
export function availableTo(from: unknown, callerUid: string, parties: JobParties): JobState[] {
  const state = toLocal(from);
  if (state === null) return [];
  const actors = resolveActors(callerUid, null, parties);
  return TRANSITIONS[state].filter((to) => {
    const permitted = EDGE_ACTORS[`${state}>${to}`] ?? [];
    return actors.some((actor) => permitted.includes(actor));
  });
}
