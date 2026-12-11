// Requirement 49: platform announcements -- targeting, priority, dates, read state, history.
//
// WHY THIS IS A RECORD AND NOT A PUSH MESSAGE.
//
// The tempting version of this feature is "admin types a sentence, everyone gets a notification". That
// version has four defects that only become obvious after it is in use:
//
//   1. It has no OFF. A sentence sent at CRITICAL priority to every account cannot be un-sent, and the
//      only remedy is a second sentence apologising for the first.
//   2. It has no HISTORY. The person who was asleep, offline, or on a 2G handset never sees it, and
//      nobody can afterwards say what was announced or when.
//   3. It cannot TARGET. "Everyone" means a customer is told about a worker payout delay and a worker is
//      told about a booking fee change, and both conclude the message was not for them.
//   4. It has no READ STATE, so there is no way to distinguish "nobody cared" from "nobody saw it".
//
// So an announcement is a RECORD with a start, an end, an audience and a priority. The push is a
// notification THAT a record exists. The record is what the client renders, and read state is recorded
// against the record.
//
// WHAT THIS MODULE DELIBERATELY DOES NOT DECIDE. Who is in an audience. `EVERYONE` is not a query this
// file can run -- membership depends on provider records and booking history that live in Firestore.
// The resolver lives with the callables, and the client never supplies its own membership: if the phone
// could say "I am a worker", every customer could opt into worker-only announcements, and the audience
// field would be decoration.

/**
 * How loudly an announcement is shown.
 *
 * Three, not five. A priority scale with a middle nobody uses ends up with everything at the top, and
 * the point of the ranking is that CRITICAL must still mean something the tenth time it appears.
 */
export const ANNOUNCEMENT_PRIORITIES = ["CRITICAL", "IMPORTANT", "ROUTINE"] as const;
export type AnnouncementPriority = (typeof ANNOUNCEMENT_PRIORITIES)[number];

/** Sort weight. Lower shows first. */
export const PRIORITY_RANK: Record<AnnouncementPriority, number> = {
  CRITICAL: 0,
  IMPORTANT: 1,
  ROUTINE: 2,
};

/**
 * Who an announcement is for.
 *
 * An allowlist, resolved on the server. There is no free-text audience field, because a free-text
 * audience is an unbounded selector that nobody can test and that can accidentally address one person.
 */
export const ANNOUNCEMENT_AUDIENCES = ["EVERYONE", "WORKERS", "CUSTOMERS", "DISTRICT"] as const;
export type AnnouncementAudience = (typeof ANNOUNCEMENT_AUDIENCES)[number];

/**
 * The longest an announcement may run.
 *
 * WHY A CAP. An announcement that never ends is part of the furniture: after a fortnight it is read as
 * wallpaper, and the next one -- the one that matters -- inherits that blindness. Ninety days forces the
 * publisher to say when it stops being true, which is the question a public notice should answer anyway.
 */
export const MAX_ANNOUNCEMENT_DAYS = 90;

/** How many live announcements one client is shown. Beyond this the list stops being read at all. */
export const MAX_LIVE_ANNOUNCEMENTS = 5;

/** The minimum a body must contain. "Update" is not an announcement. */
export const MIN_BODY_LENGTH = 20;
export const MIN_TITLE_LENGTH = 4;

export interface Announcement {
  announcementId: string;
  title: string;
  body: string;
  priority: AnnouncementPriority;
  audience: AnnouncementAudience;
  /** Required when `audience` is DISTRICT; ignored otherwise. Stored so the audience is provable. */
  district: string;
  /** When it becomes visible. A future start is how an announcement is scheduled, not a separate queue. */
  startsAt: number;
  /** When it stops being visible. Mandatory. */
  endsAt: number;
  /** Who published it. Attribution, not authorship credit: an announcement is an institutional act. */
  publishedBy: string;
  publishedAt: number;
  /**
   * Set when it was withdrawn early. A withdrawn announcement is not DELETED: the people who saw it must
   * still be able to find out that it existed and that it was wrong.
   */
  withdrawnAt: number;
  withdrawnBy: string;
  withdrawalReason: string;
}

export interface AnnouncementDraft {
  title?: unknown;
  body?: unknown;
  priority?: unknown;
  audience?: unknown;
  district?: unknown;
  startsAt?: unknown;
  endsAt?: unknown;
}

export type AnnouncementValidation =
  | { ok: true; announcement: Omit<Announcement, "announcementId" | "publishedBy" | "publishedAt" | "withdrawnAt" | "withdrawnBy" | "withdrawalReason"> }
  | { ok: false; problems: string[] };

/**
 * Validate a draft before it is stored.
 *
 * Every rule below exists because the alternative was observable in the first version of this idea:
 * a sentence with no end date, a typo that reached every account, and a body that said "update".
 */
export function validateAnnouncementDraft(draft: AnnouncementDraft, now: number): AnnouncementValidation {
  const problems: string[] = [];

  const title = typeof draft.title === "string" ? draft.title.trim() : "";
  const body = typeof draft.body === "string" ? draft.body.trim() : "";
  const priority = typeof draft.priority === "string" ? draft.priority.toUpperCase() : "";
  const audience = typeof draft.audience === "string" ? draft.audience.toUpperCase() : "";
  const district = typeof draft.district === "string" ? draft.district.trim() : "";

  if (title.length < MIN_TITLE_LENGTH) {
    problems.push(`A title of at least ${MIN_TITLE_LENGTH} characters is required.`);
  }
  if (title.length > 120) {
    problems.push("A title longer than 120 characters will be truncated on a small screen.");
  }
  if (body.length < MIN_BODY_LENGTH) {
    problems.push(
      `Write at least ${MIN_BODY_LENGTH} characters. "Update" tells the reader nothing and costs them attention.`
    );
  }
  if (body.length > 1200) {
    problems.push("A body longer than 1200 characters is not an announcement; link to the policy instead.");
  }

  if (!(ANNOUNCEMENT_PRIORITIES as readonly string[]).includes(priority)) {
    problems.push(`Priority must be one of ${ANNOUNCEMENT_PRIORITIES.join(", ")}.`);
  }
  if (!(ANNOUNCEMENT_AUDIENCES as readonly string[]).includes(audience)) {
    problems.push(`Audience must be one of ${ANNOUNCEMENT_AUDIENCES.join(", ")}.`);
  }
  if (audience === "DISTRICT" && !district) {
    problems.push("A district announcement must name its district.");
  }
  if (audience !== "DISTRICT" && district) {
    // Silently keeping a district on an EVERYONE announcement is how a later edit widens the audience
    // without anybody noticing. Refusing it makes the mistake visible at the point it is made.
    problems.push("Only a DISTRICT announcement may name a district.");
  }

  const startsAt = toTimestamp(draft.startsAt);
  const endsAt = toTimestamp(draft.endsAt);
  if (startsAt === null) problems.push("A start time is required.");
  if (endsAt === null) {
    problems.push("An end time is required. An announcement with no end becomes permanent furniture.");
  }
  if (startsAt !== null && endsAt !== null) {
    if (endsAt <= startsAt) {
      problems.push("The end time must be after the start time.");
    } else if (endsAt - startsAt > MAX_ANNOUNCEMENT_DAYS * 86_400_000) {
      problems.push(`An announcement may run for at most ${MAX_ANNOUNCEMENT_DAYS} days.`);
    }
    // Scheduling into the past is allowed (a notice can be recorded as having begun), but an end that has
    // already passed is a draft pretending to be published.
    if (endsAt <= now) {
      problems.push("That end time has already passed, so nobody would see this.");
    }
  }

  if (problems.length > 0) return { ok: false, problems };

  return {
    ok: true,
    announcement: {
      title,
      body,
      priority: priority as AnnouncementPriority,
      audience: audience as AnnouncementAudience,
      district,
      startsAt: startsAt as number,
      endsAt: endsAt as number,
    },
  };
}

function toTimestamp(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return null;
}

/**
 * The idempotency key for one publishing attempt.
 *
 * A callable can be retried by the transport (a timeout the platform did not see, a client that gave up and
 * tried again). Without a key, the retry publishes a SECOND announcement and pushes every device on the
 * platform twice -- and there is no way to tell a genuine second notice from a duplicate, because both are
 * real records by then.
 *
 * The key is derived from the publisher and the content, NOT taken from the client. A client-supplied id
 * would let a publisher REPLAY one over a notice already on screen; deriving it means the same notice from
 * the same operator in the same window is the same publication, and a deliberate re-send has to change
 * something -- which is the behaviour an operator would expect anyway.
 */
export function announcementIdempotencyKey(
  publishedBy: string,
  announcement: { title: string; body: string; audience: string; district: string; startsAt: number; endsAt: number }
): string {
  // Escaped because the parts are joined with a separator: a body ending in a newline and a district
  // starting with one would otherwise hash the same as a different draft.
  const escape = (value: string) =>
    value.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\n/g, "\\n");
  return [
    escape(publishedBy),
    escape(announcement.title),
    escape(announcement.body),
    escape(announcement.audience),
    escape(announcement.district),
    String(announcement.startsAt),
    String(announcement.endsAt),
  ].join("|");
}

/**
 * Whether an announcement is on screen right now.
 *
 * A withdrawn announcement is never live, whatever its window says. Checked before the window on
 * purpose: withdrawal must win, because withdrawal is the emergency action.
 */
export function isLive(announcement: Announcement, now: number): boolean {
  if (announcement.withdrawnAt > 0) return false;
  return announcement.startsAt <= now && now < announcement.endsAt;
}

/** Scheduled but not yet started. Distinguished from expired, which is a different fact. */
export function isScheduled(announcement: Announcement, now: number): boolean {
  return announcement.withdrawnAt === 0 && announcement.startsAt > now;
}

/** Over because its window closed. Not an error, not a failure -- an announcement that ended. */
export function isExpired(announcement: Announcement, now: number): boolean {
  return announcement.withdrawnAt === 0 && announcement.endsAt <= now;
}

/**
 * Whether a specific person is in the audience.
 *
 * `isWorker` and `isCustomer` are FACTS SUPPLIED BY THE SERVER from its own records (a provider document
 * that exists, a booking that exists). They are parameters rather than a query so this predicate stays
 * pure and testable; passing them in is what makes "the phone cannot enrol itself" enforceable at the call
 * site rather than a comment.
 */
export function affectsPerson(
  announcement: Announcement,
  person: { uid: string; isWorker: boolean; isCustomer: boolean; district: string }
): boolean {
  switch (announcement.audience) {
    case "EVERYONE":
      return true;
    case "WORKERS":
      return person.isWorker;
    case "CUSTOMERS":
      return person.isCustomer;
    case "DISTRICT":
      return Boolean(announcement.district) && person.district === announcement.district;
    default:
      // An audience this build does not understand must not be treated as EVERYONE. Failing closed here
      // means a future audience added by a newer server is not silently broadcast to everyone by an older
      // client that does not know who it means.
      return false;
  }
}

/** What the client renders for one announcement. */
export interface AnnouncementView {
  announcementId: string;
  title: string;
  body: string;
  priority: AnnouncementPriority;
  /** Whether the person has acknowledged it. Drives the badge, not the visibility. */
  acknowledged: boolean;
  /**
   * True when this one may not be dismissed without acknowledging it.
   *
   * Only CRITICAL. If every announcement demanded acknowledgement the dialog would be trained away, and
   * the one that matters would be dismissed with the same muscle memory as the rest.
   */
  mustAcknowledge: boolean;
  endsAt: number;
  publishedAt: number;
}

/**
 * Build the list one person sees.
 *
 * Ordering: priority first, then the newest. Priority first because a ROUTINE notice filed this morning
 * must not push a CRITICAL safety notice down the list; newest second because among equals the fresher one
 * is the one whose context the reader still has.
 */
export function announcementsFor(
  announcements: Announcement[],
  person: { uid: string; isWorker: boolean; isCustomer: boolean; district: string },
  acknowledgedIds: Iterable<string>,
  now: number
): AnnouncementView[] {
  const acknowledged = new Set(acknowledgedIds);
  return announcements
    .filter((a) => isLive(a, now) && affectsPerson(a, person))
    .sort((a, b) => {
      const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (byPriority !== 0) return byPriority;
      return b.publishedAt - a.publishedAt;
    })
    .slice(0, MAX_LIVE_ANNOUNCEMENTS)
    .map((a) => ({
      announcementId: a.announcementId,
      title: a.title,
      body: a.body,
      priority: a.priority,
      acknowledged: acknowledged.has(a.announcementId),
      mustAcknowledge: a.priority === "CRITICAL",
      endsAt: a.endsAt,
      publishedAt: a.publishedAt,
    }));
}

/**
 * Whether an acknowledgement may be recorded.
 *
 * A read receipt for something you were never shown is not a read receipt, it is a claim. Refusing it
 * keeps "how many people saw this" an honest number -- and that number is the only evidence the platform
 * has that an announcement reached anyone.
 */
export function canAcknowledge(
  announcement: Announcement,
  person: { uid: string; isWorker: boolean; isCustomer: boolean; district: string },
  now: number
): { ok: true } | { ok: false; reason: string } {
  if (announcement.withdrawnAt > 0) {
    return { ok: false, reason: "That announcement was withdrawn." };
  }
  if (!isLive(announcement, now)) {
    return { ok: false, reason: "That announcement is not showing." };
  }
  if (!affectsPerson(announcement, person)) {
    return { ok: false, reason: "That announcement was not addressed to you." };
  }
  return { ok: true };
}

/**
 * Why an announcement was withdrawn, in words a future reader can use.
 *
 * Required, and long enough to mean something. "Withdrawn" with no reason is indistinguishable from a
 * cover-up when somebody reads the history after an incident.
 */
export function canWithdraw(reason: string): { ok: true; reason: string } | { ok: false; problem: string } {
  const trimmed = (reason ?? "").trim();
  if (trimmed.length < 20) {
    return { ok: false, problem: "Say why it is being withdrawn, in at least twenty characters." };
  }
  return { ok: true, reason: trimmed };
}

/** Read-back for the history list: what happened to this announcement, in one sentence. */
export function lifecycleLabel(announcement: Announcement, now: number): string {
  if (announcement.withdrawnAt > 0) return "Withdrawn";
  if (isScheduled(announcement, now)) return "Scheduled";
  if (isLive(announcement, now)) return "Showing now";
  return "Finished";
}
