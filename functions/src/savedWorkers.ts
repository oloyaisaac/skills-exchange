// Requirement 37: saved workers, previous hires and repeat bookings.
//
// WHAT WAS MISSING AND WHY IT MATTERS MORE THAN IT LOOKS.
//
// The most common real pattern in this trade is the SECOND hire: the same plumber comes back, because the
// first job went well. The platform had no memory of that at all -- no save, no previous-hire list, no
// rebook. A resident who found a good worker had to re-search for them and the worker had to win the job
// again against strangers. That is the cheapest growth the platform has, and it was the one thing absent.
//
// THE PRIVACY CONSTRAINT IS THE DESIGN.
//
// A "saved worker" is a relationship the resident chose and the worker did not. If the worker could see
// who saved them, saving would become a signal ("this person is interested") that changes how they price
// and respond -- and an unwanted save would be a way to monitor someone's availability. So:
//
//   - the saved list is readable ONLY by the resident who made it (`saved_workers` rule is owner-only),
//   - the worker is never told, and cannot enumerate who saved them,
//   - a save carries no notification and no badge.
//
// The one thing that IS shared is deliberately narrow: `isSaved` is shown to the resident, never to the
// worker, and it is derived from the resident's own document rather than from a count.

/** Why this module is pure: the rules that decide who may be saved and rebooked must be testable here. */

export interface SavedWorker {
  /** The resident's own uid -- part of the document key, so one list per person. */
  ownerUid: string;
  /** The provider document id the save refers to. */
  providerId: string;
  savedAt: number;
  /** The last time this worker was hired by this owner, or 0 if never. Drives "repeat" labelling. */
  lastHiredAt: number;
  /** How many completed jobs this owner has had with this worker. Derived, not user-entered. */
  hireCount: number;
}

/**
 * The document id for a save.
 *
 * Deterministic on (owner, provider) so saving twice REPLACES rather than duplicates -- the same reasoning
 * as `correctionRequestId`. A duplicate save would show the same worker twice in a list, which reads as a
 * bug and wastes the resident's attention.
 */
export function savedWorkerId(ownerUid: string, providerId: string): string {
  return `${ownerUid}__${providerId}`;
}

export interface SaveOutcome {
  ok: boolean;
  /** Why a save was refused, in words a person can act on. */
  reason?: string;
}

/**
 * Whether a save is permitted.
 *
 * Three refusals, and each exists for a reason a reviewer would otherwise have to guess:
 *
 *   - you cannot save YOURSELF. A worker account can also hire, so `ownerUid === providerId` is reachable,
 *     and a self-save would put a worker in their own favourites list.
 *   - you cannot save an unverified or suspended provider. A save implies a recommendation to yourself;
 *     saving somebody the platform has suspended produces a list that leads to dead ends.
 *   - the provider id must be present. An empty id would produce `ownerUid__`, which collides across every
 *     broken save.
 */
export function canSaveWorker(input: {
  ownerUid: string;
  providerId: string;
  providerVerified: boolean;
  providerSuspended: boolean;
}): SaveOutcome {
  if (!input.ownerUid) return { ok: false, reason: "Sign in to save a worker." };
  if (!input.providerId) return { ok: false, reason: "That worker could not be identified." };
  if (input.ownerUid === input.providerId) {
    return { ok: false, reason: "You cannot save your own profile." };
  }
  if (input.providerSuspended) {
    return { ok: false, reason: "This worker is not currently taking work." };
  }
  if (!input.providerVerified) {
    return { ok: false, reason: "This worker has not finished verification yet." };
  }
  return { ok: true };
}

/**
 * Who counts as a "previous hire".
 *
 * A hire is a job that reached a terminal, work-happened state with that worker assigned. Deliberately NOT
 * every job they were assigned: a cancellation before work began is not a hire, and counting it would put
 * someone on a resident's "hired before" list for a job that never happened.
 *
 * `COMPLETED` and `PAID`/`PAYMENT_RELEASED` both count. `CANCELLED` does not, whichever side cancelled it.
 */
export const HIRED_STATUSES = [
  "COMPLETED",
  "WORK_COMPLETED",
  "PAID",
  "PAYMENT_RELEASED",
] as const;

export function isPreviousHire(status: string, assignedProviderId: string | null, providerId: string): boolean {
  if (!assignedProviderId || assignedProviderId !== providerId) return false;
  return (HIRED_STATUSES as readonly string[]).includes(status);
}

/**
 * The repeat-hire threshold, in words.
 *
 * "Repeat" is shown to the RESIDENT so they can recognise a worker they trust -- it is a fact about their
 * own history, not a public rating. Deliberately not shown to the worker as a count of how many residents
 * keep them: that is closer to a league table than a useful signal, and the brief forbids unfair rankings.
 */
export function isRepeatWorker(hireCount: number): boolean {
  return hireCount >= 2;
}

/**
 * The label a resident sees beside a saved worker.
 *
 * Ordered by what is most useful to know FIRST. A saved worker is the default; a worker hired twice is
 * more informative than a worker hired once; and availability OUTRANKS both, because a saved worker who is
 * not taking work today is the one thing the resident needs to know before tapping.
 */
export function savedWorkerLabel(input: {
  hireCount: number;
  availableNow: boolean;
  verified: boolean;
}): string {
  if (!input.verified) return "Not verified";
  if (!input.availableNow) return "Not available today";
  if (isRepeatWorker(input.hireCount)) return "You have hired them more than once";
  if (input.hireCount === 1) return "You have hired them before";
  return "Saved";
}

/**
 * Sort a resident's saved list.
 *
 * Available-and-repeat first, then available, then everything else, with the most recently saved breaking
 * ties. The point is that the top of the list answers "who could I book right now" without the resident
 * reading every row.
 */
export function sortSavedWorkers<T extends { hireCount: number; availableNow: boolean; savedAt: number }>(
  rows: readonly T[]
): T[] {
  const rank = (r: T): number => (r.availableNow ? 0 : 2) + (isRepeatWorker(r.hireCount) ? 0 : 1);
  return [...rows].sort((a, b) => {
    const byRank = rank(a) - rank(b);
    if (byRank !== 0) return byRank;
    return b.savedAt - a.savedAt;
  });
}
