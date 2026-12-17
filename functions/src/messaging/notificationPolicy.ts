/**
 * Who gets told about a job, on which channel, and when to stop.
 *
 * This is the decision layer for Part D. It is pure: no Firestore, no FCM, no provider, no clock. That
 * is not stylistic. The brief asks for nine specific channel behaviours and a long list of stopping
 * rules, and the only way to prove all of them — rather than assert them in prose — is to make the
 * decision a function of its inputs.
 *
 * ## Why this does not re-decide eligibility
 *
 * `matching/eligibility.ts` already gates who may be contacted (verified skill, availability, not
 * suspended, fresh location, distance) and `matching/dispatch.ts` already sequences groups. Duplicating
 * that here would create two answers to "may this worker be contacted", which is exactly the class of
 * bug that made the original `onJobCreated` dispatch silently empty. So this module *consumes* the
 * dispatcher's candidate list and decides only the adjacent questions the dispatcher does not ask:
 *
 *   - has this worker already been told about this job, at this stage? (duplicate suppression)
 *   - is this worker reachable by push at all, and how fresh is that knowledge? (honest online model)
 *   - if push is unreliable, does an SMS go out, and what does it say? (fallback + wording)
 *   - should this message be suppressed entirely? (opt-out, quiet hours, preference, job dead)
 *
 * ## The honest online model
 *
 * An FCM token is not a liveness signal. It survives reinstall, persists when the phone is off, and
 * is never revoked when a worker ignores push for a month. Treating "we have a token" as "they are
 * online" is how a platform convinces itself it reached somebody it never reached. So reachability is
 * `unknown` unless there is positive evidence inside a configurable window, and `unknown` is what
 * triggers the SMS fallback rather than being optimistically read as present.
 */

import { isOpenToWorkers } from "../matching/jobStatusVocabulary";

/** How recently a device must have shown activity to count as reachable by push. */
export interface FreshnessThresholds {
  /** Last app open: inside this, push is treated as reliable. */
  readonly pushFreshMs: number;
  /** Last app open: beyond this, push is treated as unlikely and SMS is sent if allowed. */
  readonly pushStaleMs: number;
  /** Location older than this makes a worker ineligible for distance-based matching. */
  readonly locationMaxAgeMs: number;
}

export const DEFAULT_FRESHNESS: FreshnessThresholds = {
  // 2 h: a worker who used the app this morning is plausibly still carrying the same phone.
  pushFreshMs: 2 * 60 * 60 * 1000,
  // 72 h: beyond three days a token is a guess, not a channel.
  pushStaleMs: 72 * 60 * 60 * 1000,
  // 24 h: the brief's "explicit stale-location fallback". District matching still works; distance
  // matching does not, and the UI must say so rather than showing a made-up kilometre figure.
  locationMaxAgeMs: 24 * 60 * 60 * 1000,
};

/**
 * What we actually know about reachability.
 *
 * `unknown` is a real answer and the caller must render it honestly. It is not a synonym for offline.
 */
export type Reachability = "push_reliable" | "push_uncertain" | "push_stale" | "unknown";

export function assessReachability(input: {
  readonly hasPushToken: boolean;
  readonly lastAppOpenAt?: number;
  /** Server timestamp of token registration; reachability evidence, not proof of viewing a push. */
  readonly lastTokenRegistrationAt?: number;
  readonly now: number;
  readonly thresholds?: FreshnessThresholds;
}): Reachability {
  const thresholds = input.thresholds ?? DEFAULT_FRESHNESS;
  if (!input.hasPushToken) return "unknown";
  const lastSeen = input.lastTokenRegistrationAt ?? input.lastAppOpenAt;
  if (lastSeen === undefined || !Number.isFinite(lastSeen)) return "unknown";
  const age = input.now - lastSeen;
  if (age < 0) return "unknown";
  if (age <= thresholds.pushFreshMs) return "push_reliable";
  if (age <= thresholds.pushStaleMs) return "push_uncertain";
  return "push_stale";
}

/** Location freshness, so the UI can show a district instead of a false distance. */
export function assessLocation(input: {
  readonly lastLocationAt?: number;
  readonly hasCoordinates: boolean;
  readonly now: number;
  readonly thresholds?: FreshnessThresholds;
}): "fresh" | "stale" | "missing" {
  const thresholds = input.thresholds ?? DEFAULT_FRESHNESS;
  if (!input.hasCoordinates) return "missing";
  if (input.lastLocationAt === undefined || !Number.isFinite(input.lastLocationAt)) return "stale";
  return input.now - input.lastLocationAt <= thresholds.locationMaxAgeMs ? "fresh" : "stale";
}

/** Worker notification preferences, stored on `users/{uid}/notification_prefs`. */
export interface NotificationPrefs {
  /** Master switch for job alerts. Off means no push and no SMS, whatever the other flags say. */
  readonly jobAlerts: boolean;
  /** Whether the worker accepts SMS at all. Separate from `jobAlerts`, which is about volume. */
  readonly smsEnabled: boolean;
  /** Push is almost always wanted, but a worker may silence it and keep SMS. */
  readonly pushEnabled: boolean;
  /** Categories the worker wants. Empty means "all" — not "none". */
  readonly categories: readonly string[];
  /** Maximum distance the worker will travel, in km. */
  readonly maxDistanceKm?: number;
  /** Quiet hours in Africa/Kampala local time, inclusive start, exclusive end, 0-23. */
  readonly quietHours?: { readonly startHour: number; readonly endHour: number };
}

export const DEFAULT_PREFS: NotificationPrefs = {
  jobAlerts: true,
  smsEnabled: true,
  pushEnabled: true,
  categories: [],
};

/**
 * Why a notification was suppressed, or `undefined` when it may send.
 *
 * Every member is a distinct operational fact. Collapsing them would make "we never sent it" and
 * "the worker said stop" indistinguishable in an audit, and the brief explicitly requires opt-out to
 * be provable.
 */
export type SuppressionReason =
  | "job_not_open"
  | "job_cancelled"
  | "job_expired"
  | "job_assigned"
  | "job_closed"
  | "worker_opted_out"
  | "alerts_disabled"
  | "category_not_wanted"
  | "outside_max_distance"
  | "already_notified"
  | "quiet_hours"
  | "rate_limited"
  | "job_sms_cap_reached";

/** The job facts that decide whether it is still worth messaging anyone about. */
export interface JobLifecycle {
  readonly status: string;
  readonly assigned: boolean;
  readonly expiresAt?: number;
  readonly closedAt?: number;
}

/**
 * The stopping rules, in one place, applied to *every* message including one already queued.
 *
 * The brief is explicit: "stopping rules are applied to already-queued SMS". That is why this is
 * called twice — once when building a batch and again immediately before dispatch — rather than being
 * folded into the batch builder. A job cancelled thirty seconds ago must not send the SMS that was
 * queued a minute before the cancellation.
 */
export function jobStopReason(job: JobLifecycle, now: number): SuppressionReason | undefined {
  if (job.assigned) return "job_assigned";
  const status = job.status.toUpperCase();
  if (status === "CANCELLED" || status === "CANCELED") return "job_cancelled";
  if (status === "EXPIRED") return "job_expired";
  if (status === "CLOSED" || status === "COMPLETED" || status === "FILLED") return "job_closed";
  if (job.closedAt !== undefined) return "job_closed";
  if (job.expiresAt !== undefined && job.expiresAt <= now) return "job_expired";
  // FULL-052: app-written REQUESTED/QUOTED are open too. Retain legacy OPEN for
  // existing pure-policy consumers; dispatch contact still requires the shared authoritative set.
  if (!isOpenToWorkers(status) && status !== "OPEN") return "job_not_open";
  return undefined;
}

/** Local hour in Africa/Kampala (UTC+3, no daylight saving). */
export function kampalaHour(at: number): number {
  return new Date(at + 3 * 60 * 60 * 1000).getUTCHours();
}

/** True when `at` falls inside the worker's quiet hours, handling a window that wraps midnight. */
export function inQuietHours(prefs: NotificationPrefs, at: number): boolean {
  const window = prefs.quietHours;
  if (!window) return false;
  const hour = kampalaHour(at);
  const { startHour, endHour } = window;
  if (startHour === endHour) return false;
  if (startHour < endHour) return hour >= startHour && hour < endHour;
  // e.g. 22 -> 06
  return hour >= startHour || hour < endHour;
}

/** Everything the decision needs about one worker for one job. */
export interface WorkerContext {
  readonly uid: string;
  /** Verified-skills match, decided by `matching/eligibility.ts`, not re-derived here. */
  readonly eligible: boolean;
  readonly prefs: NotificationPrefs;
  readonly reachability: Reachability;
  readonly hasPhone: boolean;
  /** Platform-level opt-out (STOP) or an admin suppression. Overrides every preference. */
  readonly optedOut: boolean;
  readonly distanceKm?: number;
  readonly locationState: "fresh" | "stale" | "missing";
  readonly district?: string;
  /** Attempt number of the dispatch group this worker is in, for duplicate suppression. */
  readonly attemptNumber: number;
}

/** A message that has already been sent for this job, for duplicate suppression. */
export interface PriorSend {
  readonly uid: string;
  readonly attemptNumber: number;
  readonly channel: "push" | "sms";
}

/**
 * The suppression key.
 *
 * The brief requires suppression "keyed on job + worker + stage". `stage` is the dispatch attempt
 * number: a worker legitimately gets told exactly once per group they belong to, and a second attempt
 * at a wider radius is a genuinely new opportunity rather than a duplicate.
 */
export function notificationKey(jobId: string, uid: string, attemptNumber: number): string {
  return `${jobId}:${uid}:${attemptNumber}`;
}

/**
 * The `sms_messages` document id for one job/worker/stage (MSG-016).
 *
 * This exists because there were **two** identifiers for one concept. `notificationKey` builds
 * `job:uid:attempt`, while the send path hand-built `jobalert_job_uid_attempt` and used *that* for both
 * the duplicate check and the provider idempotency key. Nothing broke, because the duplicate check and
 * the write agreed with each other -- but they agreed by coincidence, and the helper that documents the
 * "job + worker + stage" rule was not the thing producing it.
 *
 * Underscores rather than colons because this string is also the provider's `Idempotency-Key` and a
 * document id, and a colon is legal in neither without escaping. The shape is fixed here, once, so a
 * change is a change to one function rather than to every caller that spells it out.
 */
export function jobAlertMessageId(jobId: string, uid: string, attemptNumber: number): string {
  // Derived from `notificationKey`, not spelled out beside it. The two formats differ only in the
  // separator, so writing the shape twice is exactly how they drift -- and this string is both the
  // duplicate-check document id and the provider's `Idempotency-Key`, so a drift means either a
  // duplicate bill or a message recorded under an id nothing looks up.
  return `jobalert_${notificationKey(jobId, uid, attemptNumber).replace(/:/g, "_")}`;
}

export type ChannelDecision =
  | {
      readonly action: "push_only";
      readonly reason: "push_reliable";
    }
  | {
      readonly action: "push_then_sms";
      readonly reason: "push_uncertain" | "unknown" | "push_stale";
    }
  | {
      readonly action: "sms_immediate";
      readonly reason: "push_disabled" | "no_push_token";
    }
  | { readonly action: "suppress"; readonly reason: SuppressionReason };

/**
 * Decide the channel for one worker.
 *
 * The brief's ordering is push first, SMS as a fallback, and the fallback suppressed on
 * acknowledgement. Acknowledgement is not knowable at this point (it happens seconds later), so the
 * caller schedules the SMS with a delay and re-checks `jobStopReason` plus an acknowledgement flag
 * before dispatch. `push_then_sms` therefore means "send push now, queue SMS for the fallback delay",
 * not "send both now".
 */
export function decideChannel(input: {
  readonly worker: WorkerContext;
  readonly job: JobLifecycle;
  /** The job's category, compared against `worker.prefs.categories`. */
  readonly jobCategory: string;
  readonly priorSends: readonly PriorSend[];
  readonly now: number;
  readonly jobSmsCount: number;
  readonly maxSmsPerJob: number;
}): ChannelDecision {
  const stop = jobStopReason(input.job, input.now);
  if (stop) return { action: "suppress", reason: stop };

  const w = input.worker;
  if (w.optedOut) return { action: "suppress", reason: "worker_opted_out" };
  if (!w.prefs.jobAlerts) return { action: "suppress", reason: "alerts_disabled" };

  // Category preference. `jobCategory` is the job's own category, so this compares like with like.
  // An empty `categories` means "wanted everything", not "wanted nothing" — see `NotificationPrefs`.
  if (
    input.jobCategory.length > 0 &&
    w.prefs.categories.length > 0 &&
    !w.prefs.categories.includes(input.jobCategory)
  ) {
    return { action: "suppress", reason: "category_not_wanted" };
  }

  if (
    w.prefs.maxDistanceKm !== undefined &&
    w.distanceKm !== undefined &&
    w.distanceKm > w.prefs.maxDistanceKm
  ) {
    return { action: "suppress", reason: "outside_max_distance" };
  }

  if (input.priorSends.some((send) => send.uid === w.uid && send.attemptNumber === w.attemptNumber)) {
    return { action: "suppress", reason: "already_notified" };
  }

  if (inQuietHours(w.prefs, input.now)) return { action: "suppress", reason: "quiet_hours" };

  const wantSms = w.prefs.smsEnabled && w.hasPhone;

  if (!wantSms) {
    return w.prefs.pushEnabled
      ? { action: "push_only", reason: "push_reliable" }
      : { action: "suppress", reason: "alerts_disabled" };
  }

  if (input.maxSmsPerJob > 0 && input.jobSmsCount >= input.maxSmsPerJob) {
    // Push already happened upstream for the reliable case; refusing SMS here is about cost, not
    // about silence, so this is a refusal of the fallback rather than of the notification.
    return { action: "push_only", reason: "push_reliable" };
  }

  if (!w.prefs.pushEnabled || w.reachability === "unknown") {
    return { action: "sms_immediate", reason: w.prefs.pushEnabled ? "no_push_token" : "push_disabled" };
  }

  if (w.reachability === "push_reliable") {
    return { action: "push_only", reason: "push_reliable" };
  }

  // push_uncertain or push_stale.
  return {
    action: "push_then_sms",
    reason: w.reachability === "push_stale" ? "push_stale" : "push_uncertain",
  };
}

/**
 * How long to wait before treating an unanswered push as undelivered.
 *
 * Short enough that a worker still gets the alert while the job is fresh, long enough that a phone in
 * a pocket with the screen off has a fair chance to wake. Configurable, because the right value
 * depends on the audience's handsets and is a policy decision, not a constant.
 */
export const DEFAULT_FALLBACK_DELAY_MS = 90_000;

/** True when a queued SMS fallback should still go out. */
export function shouldSendFallback(input: {
  readonly acknowledged: boolean;
  readonly job: JobLifecycle;
  readonly decidedAt: number;
  readonly delayMs: number;
  readonly now: number;
}): boolean {
  if (input.acknowledged) return false;
  if (input.now - input.decidedAt < input.delayMs) return false;
  return jobStopReason(input.job, input.now) === undefined;
}

// ---------------------------------------------------------------------------------------------
// Message wording
// ---------------------------------------------------------------------------------------------

/**
 * The longest SMS that stays one segment in GSM-7.
 *
 * 160 characters, not 70: a single non-GSM character (a curly quote, an emoji, a "–") forces UCS-2 and
 * halves the budget *and* doubles the cost. `segmentsFor` is used by tests to keep the templates
 * inside the limit rather than trusting the authors to count.
 */
export const SINGLE_SEGMENT_GSM7 = 160;

/** Approximate GSM-7 test: everything in the basic + extension set is one segment per 160. */
export function isGsm7(text: string): boolean {
  // The GSM 03.38 default alphabet plus the extension table characters used in practice. Any code
  // point outside this set forces UCS-2 (70 chars per segment).
  return /^[A-Za-z0-9 @£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà^{}\\[~\]|€]*$/.test(
    text
  );
}

export function segmentsFor(text: string): number {
  if (isGsm7(text)) return text.length <= 160 ? 1 : Math.ceil(text.length / 153);
  return text.length <= 70 ? 1 : Math.ceil(text.length / 67);
}

/**
 * The SMS body for a job opportunity.
 *
 * Deliberately says *area*, not address. The brief forbids a client's address or phone number in an
 * SMS: the message may be forwarded, read over a shoulder, or delivered to a recycled SIM, and a
 * client's home address is the single most sensitive field on the job. It also does not promise
 * selection — "you may be considered" is the honest phrasing for a message that is one of several.
 *
 * The link is a token-only deep link. No uid, no job id in clear, no phone number: the brief requires
 * "no tokens or PII in SMS URLs" and a job id alone is enough to leak the client's posting to anyone
 * who guesses a sequential id.
 */
export function buildOpportunitySms(input: {
  readonly serviceLabel: string;
  readonly areaLabel: string;
  readonly link: string;
}): string {
  const service = truncate(input.serviceLabel, 28);
  const area = truncate(input.areaLabel, 24);
  return `Skills Exchange: new ${service} job near ${area}. You may be considered. Open: ${input.link}`;
}

/**
 * An SMS for a job that is closing, so a worker who saw the first message is not left guessing.
 *
 * Kept, and deliberately **not** wired to a sender yet. The stopping rules guarantee a cancelled job
 * produces no further alert; they say nothing about telling a worker who already received one that the
 * opportunity is gone. Sending that is a product decision with a real cost (one SMS per contacted
 * worker per dead job) and no delivery path exists for it, so it is a template with tests and no caller
 * rather than a feature the documentation would then have to overstate.
 */
export function buildClosedSms(input: { readonly serviceLabel: string; readonly link: string }): string {
  return `Skills Exchange: the ${truncate(input.serviceLabel, 28)} job is no longer available. See others: ${input.link}`;
}

/**
 * Truncate with an ASCII ellipsis, deliberately.
 *
 * The obvious choice — `…` (U+2026) — is NOT in the GSM 03.38 default alphabet. One of them anywhere in
 * the body flips the whole message to UCS-2, which drops a segment's budget from 160 characters to 70
 * and therefore **doubles the price of the message** (UGX 25 becomes UGX 50). A single ellipsis in a
 * template would quietly do that to every job alert the platform ever sent, and it would look correct
 * in every test that did not count segments. `...` costs three ASCII characters and keeps GSM-7.
 */
function truncate(value: string, max: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= max) return trimmed;
  // Trim trailing punctuation and space so the result does not read "... .".
  const cut = trimmed.slice(0, max - 3).replace(/[\s,.;:!?/-]+$/, "");
  return `${cut}...`;
}

/**
 * Guard for the wording rules.
 *
 * Returns the violations found, so a test can assert an empty array and a future template edit cannot
 * quietly reintroduce a client's address or a selection promise. This is the automated half of
 * "SMS text contains no client PII"; the other half is that the builder never receives those fields.
 */
export function smsWordingViolations(text: string): string[] {
  const violations: string[] = [];
  if (/\b(?:you (?:have been|were|are) (?:selected|chosen|hired))\b/i.test(text)) {
    violations.push("promises_selection");
  }
  if (/\b\+?2567\d{8}\b|\b07\d{8}\b/.test(text)) violations.push("contains_phone_number");
  if (/\b(?:plot|house|apartment|flat)\s*(?:no|number)?\.?\s*\d+/i.test(text)) {
    violations.push("contains_street_address");
  }
  if (/\bNIN\b|\bCM\d{9}[A-Z0-9]{4}\b/i.test(text)) violations.push("contains_national_id");
  if (segmentsFor(text) > 1) violations.push("multi_segment");
  return violations;
}
