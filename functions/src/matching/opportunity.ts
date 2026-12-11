/**
 * Opportunity notifications for MATCH-009. Pure: no FCM, no Firestore, no clock.
 *
 * Four acceptance criteria, and three of them are decisions rather than deliveries:
 *
 *   1. **Notifications carry job and attempt ids.** Not decoration: the client deep-links to an
 *      opportunity and must call `acceptDispatch` with the exact attempt it was shown. A
 *      notification without an attempt id forces the client to guess, and a guessed attempt is
 *      refused by the transaction -- which reads to the worker as "the job vanished".
 *
 *   2. **Losing candidates are told the opportunity closed.** Otherwise a worker who tapped accept a
 *      second late sees an opportunity that simply stops existing. The message must not say who won:
 *      that is another worker's identity.
 *
 *   3. **Invalid tokens are cleaned up.** Handled by `sendUserPush`, which already deletes
 *      `messaging/registration-token-not-registered` and `messaging/invalid-registration-token`
 *      tokens. Reused rather than reimplemented -- see D-2026-11-24-12.
 *
 *   4. **One notification path per job.** This is why `onJobCreated`'s district-topic broadcast is
 *      removed rather than kept beside this: two paths means two alerts for one job, and the worker
 *      has no way to tell which one is the real opportunity.
 *
 * The content is built here rather than inline in the trigger so the wording, the data payload and
 * the privacy of both are testable without an emulator.
 */

/** Everything the notification needs about one opportunity. */
export interface OpportunityNotice {
  jobId: string;
  attemptNumber: number;
  /** Skill or category, shown to the worker. Never the customer's address. */
  serviceLabel: string;
  /** Distance in km, rounded for display. */
  distanceKm: number;
  /** How long the worker has to answer. Derived from the deadline, not hardcoded. */
  windowSeconds: number;
  /** The offer amount, already formatted by the caller's money rules. Optional. */
  amountLabel?: string | null;
}

export interface PushContent {
  title: string;
  body: string;
  /**
   * FCM data payload. All values are strings: FCM rejects non-string data, and a number here would
   * fail the send rather than the test.
   */
  data: Record<string, string>;
}

/**
 * The privacy rule, in one place.
 *
 * A job's precise address is revealable only at the authorised stage (after assignment). An
 * opportunity goes to several workers, none of whom has been assigned, so it must carry a service
 * label and a distance -- never a street, a landmark, a phone number or a coordinate pair. Putting
 * that rule in a function rather than a comment means a future edit that adds the address has to
 * delete a test.
 */
export function buildOpportunityNotice(notice: OpportunityNotice): PushContent {
  const seconds = Math.max(0, Math.round(notice.windowSeconds));
  const distance = formatDistance(notice.distanceKm);

  const parts = [`${notice.serviceLabel}`, distance];
  if (notice.amountLabel) parts.push(notice.amountLabel);

  return {
    title: "New job near you",
    // The window is in the body because it is the one fact that changes what the worker should do
    // next; "act fast" without a number is not actionable.
    body: `${parts.filter(Boolean).join(" · ")} — you have ${seconds}s to accept.`,
    data: {
      // The two ids the criteria require. `type` lets the client route without parsing the body.
      type: "DISPATCH_OPPORTUNITY",
      jobId: notice.jobId,
      attemptNumber: String(notice.attemptNumber),
      windowSeconds: String(seconds),
      // A deep link the client already knows how to open. Kept relative so it cannot leak a host.
      deepLink: `skillsexchange://job/${encodeURIComponent(notice.jobId)}/opportunity/${notice.attemptNumber}`,
    },
  };
}

/**
 * Tell a worker the opportunity closed under them.
 *
 * Deliberately silent on *who* won. A worker learning that "Brenda got it" from a push notification
 * is a privacy leak between two people who have never met.
 */
export function buildClosedNotice(input: {
  jobId: string;
  attemptNumber: number;
  serviceLabel: string;
  reason: "ASSIGNED" | "EXPIRED" | "CANCELLED";
}): PushContent {
  const body =
    input.reason === "ASSIGNED"
      ? `The ${input.serviceLabel} job was taken by another worker.`
      : input.reason === "CANCELLED"
        ? `The ${input.serviceLabel} job was cancelled.`
        : `The ${input.serviceLabel} job is no longer available.`;

  return {
    title: "Opportunity closed",
    body,
    data: {
      type: "DISPATCH_CLOSED",
      jobId: input.jobId,
      attemptNumber: String(input.attemptNumber),
      reason: input.reason,
      // No deep link: there is nothing left to open, and a link to a closed opportunity produces a
      // refused acceptance that looks like a bug.
      deepLink: "",
    },
  };
}

/** Who gets which message when an attempt ends. */
export interface ClosingPlan {
  /** The winner, if the attempt was filled. */
  winner: string | null;
  /** Everyone else contacted in the attempt, with the message they get. */
  losers: { uid: string; content: PushContent }[];
}

/**
 * Build the closing plan for an attempt.
 *
 * One function so the winner and the losers can never disagree about what happened: both are derived
 * from the same attempt record. A separate code path for each is how a worker ends up being told
 * "someone else took it" for a job they themselves won.
 */
export function planAttemptClosing(input: {
  attempt: { attemptNumber: number; candidateUids: readonly string[] };
  jobId: string;
  serviceLabel: string;
  winnerUid: string | null;
  reason: "ASSIGNED" | "EXPIRED" | "CANCELLED";
}): ClosingPlan {
  const { attempt, jobId, serviceLabel, winnerUid, reason } = input;

  // The winner is never told the opportunity closed: they are the reason it closed.
  const losers = attempt.candidateUids
    .filter((uid) => uid !== winnerUid)
    .map((uid) => ({
      uid,
      content: buildClosedNotice({ jobId, attemptNumber: attempt.attemptNumber, serviceLabel, reason }),
    }));

  return { winner: winnerUid, losers };
}

/** Round a distance for display, refusing to invent one. */
function formatDistance(distanceKm: number): string {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return "";
  if (distanceKm < 1) return "under 1 km away";
  return `${Math.round(distanceKm)} km away`;
}

/**
 * Should this worker be notified at all?
 *
 * A worker with no opt-in must never receive a dispatch push, whatever else is true. This is the
 * same consent rule the dispatcher already enforces, re-stated at the delivery boundary because
 * delivery is where "we already filtered them" is not good enough.
 */
export function shouldNotifyWorker(candidate: { isAvailable?: boolean; isActivated?: boolean }): boolean {
  return candidate.isAvailable === true && candidate.isActivated === true;
}
