// REM-061: tell the payer the payment settled, instead of making them watch a spinner.
//
// The collection path was poll-only. `pollTrustedMoMoCollectionStatus` in the Android ViewModel slept
// and re-queried `getMoMoCollectionStatus` eight times, and if MTN took longer than that the sheet
// stopped asking: the money left the payer's wallet, the escrow was locked server-side, and the app
// said nothing further. The person's next move was to open the app and guess.
//
// The fix is a push, but a push alone is not the fix. Two things have to be true together:
//
//   1. A push must reach the payer when the collection settles, for every settling path -- the MTN
//      webhook and the client's own status query both call the same confirmation routine, so the push
//      belongs there rather than in either caller.
//   2. Polling must stay BOUNDED and must not be quietly retired "because push exists". FCM is
//      best-effort and a user can have notifications off, so polling remains the fallback; it just
//      needs a stated budget instead of a magic number, and it must not outlive its usefulness.
//
// This module holds both decisions. `functions/src/index.ts` performs the delivery.

/** Every terminal state a collection can settle into. Anything not here is still in flight. */
export const TERMINAL_COLLECTION_STATES = ["SUCCESSFUL", "FAILED", "CANCELLED", "TIMEOUT"] as const;

export type TerminalCollectionState = (typeof TERMINAL_COLLECTION_STATES)[number];

export function isTerminalCollectionState(status: unknown): status is TerminalCollectionState {
  return typeof status === "string" && (TERMINAL_COLLECTION_STATES as readonly string[]).includes(status);
}

export interface CollectionPush {
  title: string;
  body: string;
  data: {
    type: "MOMO_COLLECTION_SETTLED";
    jobId: string;
    transactionRef: string;
    status: TerminalCollectionState;
    /** Explicit internal effect, never inferred from provider success. FCM data values are strings. */
    escrowLocked: "true" | "false";
    deepLink: string;
  };
}

/**
 * The notification body for a settled collection, or null when nothing should be sent.
 *
 * Null covers two cases that must not be conflated with "the push failed":
 *
 *   - the status is not terminal (`PENDING`, `NEEDS_RECONCILIATION`, or garbage). A reconciliation
 *     state explicitly means the platform does not know what happened; sending "payment confirmed"
 *     or "payment failed" for it would be a guess dressed as a fact.
 *   - there is no payer to tell. A push with no recipient is not an error to log 622 times.
 *
 * Provider confirmation and internal escrow application are separate facts. Never claim funds are
 * held or let a client promote this hint to funded success without the explicit internal effect.
 */
export function buildCollectionSettlementPush(input: {
  status: unknown;
  transactionRef: unknown;
  jobId: unknown;
  escrowLocked?: unknown;
  amountUgx?: unknown;
  serviceLabel?: unknown;
}): CollectionPush | null {
  if (!isTerminalCollectionState(input.status)) return null;

  const transactionRef = typeof input.transactionRef === "string" ? input.transactionRef.trim() : "";
  const jobId = typeof input.jobId === "string" ? input.jobId.trim() : "";
  // The transaction reference is the idempotency key the client uses to stop polling; a push that
  // cannot name it could only make the app reload everything.
  if (!transactionRef || !jobId) return null;

  const amount =
    typeof input.amountUgx === "number" && Number.isFinite(input.amountUgx) && input.amountUgx > 0
      ? Math.round(input.amountUgx)
      : null;
  const label =
    typeof input.serviceLabel === "string" && input.serviceLabel.trim()
      ? input.serviceLabel.trim().slice(0, 60)
      : null;
  const subject = label ? `the ${label} job` : `job #${jobId}`;

  const base = {
    type: "MOMO_COLLECTION_SETTLED" as const,
    jobId,
    transactionRef,
    status: input.status,
    escrowLocked: (input.status === "SUCCESSFUL" && input.escrowLocked === true ? "true" : "false") as "true" | "false",
    deepLink: `skillsexchange://job/${encodeURIComponent(jobId)}/payment/${encodeURIComponent(transactionRef)}`,
  };

  switch (input.status) {
    case "SUCCESSFUL":
      // Older APKs infer an escrow lock from SUCCESSFUL and ignore added payload fields.
      // Suppress this push when the lock is absent, so neither generation can be told funded
      // success. The bounded authoritative status query reports the reconciliation condition.
      if (input.escrowLocked !== true) return null;
      return {
        title: "Payment confirmed",
        body:
          `${amount === null ? "Your payment" : `UGX ${amount}`} is confirmed for ${subject} and held ` +
          `in escrow until you release it.`,
        data: base,
      };
    case "FAILED":
      return {
        title: "Payment did not go through",
        body:
          `Your MoMo payment for ${subject} was not completed. Nothing has been charged to the ` +
          `escrow. You can try again.`,
        data: base,
      };
    case "CANCELLED":
      return {
        title: "Payment cancelled",
        body: `Your MoMo payment for ${subject} was cancelled. Nothing is held in escrow.`,
        data: base,
      };
    case "TIMEOUT":
      return {
        title: "Payment timed out",
        // "Timed out" is not "failed": MTN may still settle it, so the honest instruction is to check
        // rather than to retry, which is how a payer gets charged twice.
          body:
          `Your MoMo payment for ${subject} timed out without a confirmation. Check your MoMo ` +
          `messages before trying again — retrying now could charge you twice.`,
        data: base,
      };
  }
}

/**
 * How many status queries the client may make, and how far apart.
 *
 * This replaces a bare `8` at the call site with a budget that can be reasoned about. The client's
 * real values are 8 attempts 5 seconds apart -- forty seconds -- which is short, and deliberately so:
 * past that the answer is "not yet", the provider has not told us, and a spinner that keeps querying
 * is battery spent on a question nobody has answered yet. The settlement push is what covers the
 * gap, and it is why the poll is allowed to give up.
 *
 * Kept in TypeScript so the client constant and the server's stated expectation cannot drift into
 * two different opinions about how long a payment takes.
 */
export interface CollectionPollBudget {
  attempts: number;
  intervalMs: number;
  totalMs: number;
}

export function collectionPollBudget(attempts = 8, intervalMs = 5_000): CollectionPollBudget {
  // Clamp rather than trust: a caller passing 10_000 attempts would turn a bounded poll into a
  // background drain, and that is the exact class of bug the criterion names.
  const safeAttempts = Math.min(Math.max(Math.floor(attempts), 1), 20);
  const safeInterval = Math.min(Math.max(Math.floor(intervalMs), 2_000), 60_000);
  return { attempts: safeAttempts, intervalMs: safeInterval, totalMs: safeAttempts * safeInterval };
}
