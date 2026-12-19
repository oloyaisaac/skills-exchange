/**
 * GAP-007: a block that no contact path consults is a block that did not work.
 *
 * ## The hole this closes
 *
 * `blocking.ts` documents the design: dispatch consults the POSTER's block list, "and the rule is
 * mutual, so the poster's own list is enough once the candidate side is enforced on quote."
 *
 * The second half of that sentence did not exist. Quotes are written by the CLIENT straight to
 * `job_quotes` (the create rule checks KYC, job existence, job status and ownership -- and no block
 * at all), and `blocked_users` was read in exactly one place: the dispatch port, filtered to
 * `blockerUid == posterUid`. So:
 *
 *   - a resident who blocked a worker stopped being dispatched to that worker, but the worker could
 *     still see the job and quote on it;
 *   - a WORKER who blocked a resident had no effect at all, because nothing ever read the worker's
 *     side.
 *
 * The worker-direction case is the one that matters most: a block placed by somebody avoiding
 * harassment only works if the person who blocked cannot be reached, and "you cannot contact me"
 * has to mean contact from both directions.
 *
 * ## Why a trigger and not a rule
 *
 * A Firestore rule cannot answer this question. The block document id is a hash of the pair
 * (`blockIdFor`), which a rule cannot compute, and a rule cannot query a collection by field -- it
 * can only `get()` a path it already knows. `rules-test` proves the same thing about the equivalent
 * shape elsewhere. So the check runs on create, where it can read both directions.
 *
 * ## Why it deletes rather than flags
 *
 * This one is the opposite of the moderation trigger's choice, deliberately. A prohibited posting is
 * held for a human because deciding what a person may not say needs judgement. A quote from a
 * blocked pair needs none: the counterparty has already stated, in an explicit action, that they do
 * not want it. Leaving a flagged quote in place would keep it readable in the resident's quote list
 * -- which is the contact the block exists to prevent.
 */

import { isBlockedBetween } from "./blocking";

export interface BlockCheckInput {
  workerUid: string;
  posterUid: string;
  /** Block rows that name EITHER party. The caller gathers them; this function only decides. */
  blocks: readonly { blockerUid: string; blockedUid: string }[];
}

export type BlockCheck = { blocked: false } | { blocked: true; reason: "WORKER_BLOCKED_POSTER" | "POSTER_BLOCKED_WORKER" };

/**
 * Whether this pair must not exchange a quote.
 *
 * The direction is reported so the operator log can say which party placed the block, but the
 * decision is the same either way: mutual, as `blocking.ts` specifies.
 */
export function quoteContactIsBlocked(input: BlockCheckInput): BlockCheck {
  const { workerUid, posterUid, blocks } = input;
  if (!workerUid || !posterUid) return { blocked: false };
  if (!isBlockedBetween(workerUid, posterUid, blocks)) return { blocked: false };

  // Which party placed it -- reported, never shown to the other side.
  const workerBlockedPoster = blocks.some(
    (block) => block.blockerUid === workerUid && block.blockedUid === posterUid
  );
  return {
    blocked: true,
    reason: workerBlockedPoster ? "WORKER_BLOCKED_POSTER" : "POSTER_BLOCKED_WORKER",
  };
}
