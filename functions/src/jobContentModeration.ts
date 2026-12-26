/**
 * GAP-009: enforce the prohibited-services policy on every job the server first sees.
 *
 * ## Why this exists alongside the rules
 *
 * `firestore.rules` refuses a prohibited posting at create time, which is the right place: better to
 * refuse than to store and later hide. But a rule can only express what RE2 can evaluate, and RE2
 * cannot fold diacritics. `containsWholeTerm` folds NFD, so `pístol` is refused by the policy and
 * ACCEPTED by the rules. This trigger is the layer that runs the real policy after the write lands.
 *
 * It is a backstop, not the primary control. Most prohibited postings never reach it because the
 * rules refused them.
 *
 * ## Why it flags rather than deletes
 *
 * A create trigger cannot refuse a write; the document exists by the time it runs. Deleting it would
 * destroy the evidence of a write that beat the rules, and a false positive would destroy a real
 * person's job. The job is marked `moderationStatus: "REFUSED"` and made invisible, and an operator
 * reviews it. Deleting is an operator decision made with the posting in front of them.
 *
 * ## Why the decision is a pure function
 *
 * Firestore triggers are retried on failure and are painful to exercise. Keeping the decision pure
 * means the policy path is covered by the same suite as the policy itself, and the trigger stays a
 * thin, obviously-correct caller.
 */

import { screenForProhibitedServices } from "./prohibitedServices";
import type { ProhibitedDecision } from "./prohibitedServices";

/** Fields a job document may carry prose in. One place, so the trigger cannot forget one. */
export const MODERATED_FIELDS = ["title", "description"] as const;

export interface ModerationVerdict {
  refused: boolean;
  category: string | null;
  matchedTerm: string | null;
  /** What to write onto the job document. `null` means "nothing to change". */
  patch: Record<string, unknown> | null;
}

/**
 * Decide what a newly created job document should be marked as.
 *
 * A job already REFUSED (a trigger retry, or an operator's decision that raced this trigger) is left
 * alone: re-marking it would overwrite the operator's reason with ours, and a trigger that fires
 * twice must not produce a different answer the second time.
 */
export function moderationVerdict(
  job: Record<string, unknown> | undefined | null,
  now = Date.now()
): ModerationVerdict {
  if (!job) return { refused: false, category: null, matchedTerm: null, patch: null };

  // Idempotent: already decided, by a previous run or by a person.
  if (job["moderationStatus"] === "REFUSED") {
    return {
      refused: true,
      category: (job["moderationCategory"] as string) ?? null,
      matchedTerm: null,
      patch: null,
    };
  }

  const input: { title?: unknown; description?: unknown } = {};
  for (const field of MODERATED_FIELDS) {
    if (typeof job[field] === "string") input[field] = job[field] as string;
  }

  const decision: ProhibitedDecision = screenForProhibitedServices(input);
  if (decision.kind === "ALLOW") return { refused: false, category: null, matchedTerm: null, patch: null };

  return {
    refused: true,
    category: decision.category,
    matchedTerm: decision.matchedTerm,
    patch: {
      moderationStatus: "REFUSED",
      moderationCategory: decision.category,
      // Recorded for the operator, never shown to the poster: telling somebody which word tripped
      // the filter teaches them how to word it next time.
      moderationMatchedTerm: decision.matchedTerm,
      moderationReason: decision.message,
      moderationDecidedBy: "policy",
      moderationDecidedAt: now,
      // Kept off the open board.
      isVisible: false,
    },
  };
}
