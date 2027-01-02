/**
 * FULL-028: durable, bounded push delivery state.
 *
 * A push was fire-and-forget: `sendUserPush` called `sendEachForMulticast` and, when no registered
 * device accepted it, only logged. A user whose device was offline for the two minutes a dispatch
 * offer was live never received it, and nothing on the server could tell a delivered notification from
 * a dropped one. SMS already has this (`messaging/queue.ts`, `messaging/deliveryTracking.ts`); push had
 * neither durable state nor a truthful outcome.
 *
 * This module owns the decision and the persistence shape only. It never sends anything: the caller
 * supplies `deliver`, so the FCM transport, the account-bound envelope and the recipient check stay in
 * one place (`index.ts` / `pushDelivery.ts`) and can be tested without a provider.
 *
 * Bounded by design:
 *  - a record lives no longer than the notification itself (`deadlineAt`, capped by the same 60 minute
 *    envelope TTL), and the sweep deletes it when that deadline passes;
 *  - at most `PUSH_MAX_ATTEMPTS` attempts, separated by `PUSH_RETRY_BACKOFF_MS`;
 *  - at most `PUSH_SWEEP_LIMIT` records per sweep.
 *
 * The collection is server-only and holds no credential, token or recipient phone: the record is the
 * notification the server was already going to send to that one account, and it is deleted when the
 * notification expires or is delivered.
 */
import { createHash } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";

export const PUSH_OUTBOX_COLLECTION = "push_outbox";
export const PUSH_MAX_ATTEMPTS = 3;
export const PUSH_TTL_MS = 60 * 60_000;
export const PUSH_RETRY_BACKOFF_MS = 2 * 60_000;
export const PUSH_SWEEP_LIMIT = 100;

/** What the transport reported. "accepted" means FCM accepted the message, never that a handset showed it. */
export type PushOutcome = "accepted" | "no_token" | "rejected" | "failed";

/** The stored attempt. `deadlineAt` is the last moment the notification is still meaningful. */
export type PushOutboxRecord = {
  uid: string;
  notificationId: string;
  title: string;
  body: string;
  data: Record<string, string>;
  createdAt: number;
  deadlineAt: number;
  attempts: number;
  nextAttemptAt: number;
  lastOutcome?: string;
  lastAttemptAt?: number;
};

/** The last moment a notification is still meaningful: its own expiry, or the 60 minute envelope cap. */
export function pushDeadlineAt(now: number, data: Record<string, string>): number {
  const expiresAt = Number(data.expiresAt);
  const cap = now + PUSH_TTL_MS;
  if (!Number.isFinite(expiresAt) || expiresAt <= 0) return cap;
  return Math.min(cap, Math.max(now, Math.floor(expiresAt)));
}

/**
 * One record per notification: the id is derived from the content the server was going to send, so a
 * retried send updates the same row instead of piling up duplicates, and a different notification never
 * overwrites this one.
 */
export function pushOutboxId(input: { uid: string; title: string; body: string; data: Record<string, string> }): string {
  const payload = JSON.stringify({
    uid: input.uid,
    title: input.title,
    body: input.body,
    data: Object.keys(input.data).sort().map(key => [key, input.data[key]]),
  });
  return createHash("sha256").update(payload).digest("hex").slice(0, 32);
}

/** May this stored attempt be retried now? Expired, exhausted and not-yet-due records may not. */
export function shouldRetryPush(
  record: Pick<PushOutboxRecord, "attempts" | "deadlineAt" | "nextAttemptAt">,
  now: number
): boolean {
  const attempts = Number(record.attempts);
  const deadline = Number(record.deadlineAt);
  const next = Number(record.nextAttemptAt);
  if (!Number.isFinite(attempts) || !Number.isFinite(deadline) || !Number.isFinite(next)) return false;
  if (deadline <= now) return false;
  if (attempts >= PUSH_MAX_ATTEMPTS) return false;
  return now >= next;
}

/** The patch after one attempt. An exhausted record is parked until its deadline, then swept. */
export function pushAttemptPatch(
  record: Pick<PushOutboxRecord, "attempts" | "deadlineAt">,
  outcome: PushOutcome,
  now: number
): Record<string, unknown> {
  const attempts = Number(record.attempts) + 1;
  const deadline = Number(record.deadlineAt);
  const backoff = now + PUSH_RETRY_BACKOFF_MS;
  return {
    attempts,
    lastOutcome: outcome,
    lastAttemptAt: now,
    nextAttemptAt: attempts >= PUSH_MAX_ATTEMPTS ? deadline : Math.min(deadline, backoff),
  };
}

/**
 * Persist the outcome of one send attempt. An accepted push leaves nothing behind; anything else is
 * recorded so the sweep can retry it and so the server never has to guess what happened.
 */
export async function recordPushAttempt(
  db: Firestore,
  input: {
    uid: string;
    title: string;
    body: string;
    data: Record<string, string>;
    outcome: PushOutcome;
    now: number;
  }
): Promise<{ recorded: boolean; id: string }> {
  const id = pushOutboxId({ uid: input.uid, title: input.title, body: input.body, data: input.data });
  const ref = db.collection(PUSH_OUTBOX_COLLECTION).doc(id);
  if (input.outcome === "accepted") {
    await ref.delete().catch(() => undefined);
    return { recorded: false, id };
  }
  const deadlineAt = pushDeadlineAt(input.now, input.data);
  const record = {
    uid: input.uid,
    notificationId: id,
    title: input.title,
    body: input.body,
    data: input.data,
    createdAt: input.now,
    deadlineAt,
    attempts: 1,
    nextAttemptAt: Math.min(deadlineAt, input.now + PUSH_RETRY_BACKOFF_MS),
    lastOutcome: input.outcome,
    lastAttemptAt: input.now,
  };
  // `create` would fail on a retry of the same notification; a merge keeps one row per notification.
  await ref.set(record, { merge: true });
  return { recorded: true, id };
}

export type PushSweepSummary = {
  /** Records the query returned: due for a retry, bounded by the sweep limit. */
  scanned: number;
  /** Attempts actually made. */
  retried: number;
  /** Attempts the transport accepted. The record is deleted; nothing further is known about it. */
  delivered: number;
  /** Due records removed without a send because the notification is over. */
  expired: number;
  /** Due records that could not be attempted (not due after all, or out of attempts). */
  skipped: number;
  /** Attempts the transport itself failed, recorded rather than thrown. */
  transportFailures: number;
};

/**
 * Retry the records that are due. The query filters on the due time in Firestore, so a run never
 * pays for the whole queue just to look at the first few; the in-memory checks below are the second
 * line of defence, because a record can be due and still be unusable (over its deadline, out of
 * attempts, missing its recipient).
 *
 * `deliver` returns null when the notification can no longer be sent (for example its expiry passed
 * while it waited); that row is deleted rather than retried.
 */
export async function sweepPushOutbox(
  db: Firestore,
  deliver: (record: PushOutboxRecord) => Promise<PushOutcome | null>,
  now: number
): Promise<PushSweepSummary> {
  const summary: PushSweepSummary = {
    scanned: 0, retried: 0, delivered: 0, expired: 0, skipped: 0, transportFailures: 0,
  };
  let snapshot;
  try {
    snapshot = await db.collection(PUSH_OUTBOX_COLLECTION)
      .where("nextAttemptAt", "<=", now)
      .orderBy("nextAttemptAt")
      .limit(PUSH_SWEEP_LIMIT)
      .get();
  } catch {
    // A sweep that cannot read its queue retries on the next tick; it must not throw into the scheduler.
    return summary;
  }
  for (const doc of snapshot.docs) {
    summary.scanned += 1;
    const data = (doc.data() ?? {}) as Partial<PushOutboxRecord>;
    const record: PushOutboxRecord = {
      uid: String(data.uid ?? ""),
      notificationId: doc.id,
      title: String(data.title ?? ""),
      body: String(data.body ?? ""),
      data: (data.data ?? {}) as Record<string, string>,
      createdAt: Number(data.createdAt) || now,
      deadlineAt: Number(data.deadlineAt) || 0,
      attempts: Number(data.attempts) || 0,
      nextAttemptAt: Number(data.nextAttemptAt) || 0,
      lastOutcome: data.lastOutcome,
      lastAttemptAt: data.lastAttemptAt,
    };
    if (!record.uid || !record.deadlineAt || record.deadlineAt <= now) {
      // Nothing left to retry, and a record without a recipient is not deliverable evidence either.
      await doc.ref.delete().catch(() => undefined);
      summary.expired += 1;
      continue;
    }
    if (!shouldRetryPush(record, now)) {
      summary.skipped += 1;
      continue;
    }
    summary.retried += 1;
    let outcome: PushOutcome | null;
    try {
      outcome = await deliver(record);
    } catch {
      outcome = "failed";
      summary.transportFailures += 1;
    }
    if (outcome === null || outcome === "accepted") {
      await doc.ref.delete().catch(() => undefined);
      if (outcome === "accepted") summary.delivered += 1;
      continue;
    }
    await doc.ref.update(pushAttemptPatch(record, outcome, now)).catch(() => undefined);
  }
  return summary;
}
