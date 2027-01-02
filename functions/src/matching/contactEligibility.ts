import type { Firestore } from "firebase-admin/firestore";
import { blockIdFor } from "../blocking";
import { enforcementStateDocumentPath, hasLegacyEnforcementHold, isRestrictedAt } from "../enforcement.js";
import { currentAcceptanceExclusion } from "./acceptanceEligibility";
import { OPEN_TO_WORKERS } from "./jobStatusVocabulary";
import { attemptDocumentId, toEpochMs } from "./persistence";

/** Technical read ceiling, not a product limit: an incomplete block list must stop discovery. */
export const MUTUAL_BLOCK_READ_LIMIT = 500;

/** Both directions are ordinary equality queries on the SAME top-level collection. */
export async function loadMutualBlockedUids(db: Firestore, posterUid: string): Promise<string[]> {
  if (!posterUid) throw new Error("Dispatch needs an authoritative poster before reading blocks.");
  const [outgoing, incoming] = await Promise.all([
    db.collection("blocked_users").where("blockerUid", "==", posterUid).limit(MUTUAL_BLOCK_READ_LIMIT).get(),
    db.collection("blocked_users").where("blockedUid", "==", posterUid).limit(MUTUAL_BLOCK_READ_LIMIT).get(),
  ]);
  if (outgoing.size >= MUTUAL_BLOCK_READ_LIMIT || incoming.size >= MUTUAL_BLOCK_READ_LIMIT) {
    throw new Error("Dispatch block lookup reached its read ceiling; no contact is authorized.");
  }
  const uids = new Set<string>();
  for (const [snapshot, field] of [[outgoing, "blockedUid"], [incoming, "blockerUid"]] as const) {
    for (const doc of snapshot.docs) {
      const uid: unknown = doc.get(field);
      if (typeof uid !== "string" || !uid.trim()) throw new Error("Malformed block relationship; no contact is authorized.");
      uids.add(uid);
    }
  }
  return [...uids];
}

export interface DispatchContact {
  jobId: string;
  workerUid: string;
  attemptNumber: number;
  channel: "push" | "sms";
  /** Test clock only; production resolves time again on every transaction retry. */
  now?: number;
}

/** Point-in-time permission only: no external send can be atomic with a Firestore transaction. */
export async function dispatchContactAllowed(db: Firestore, input: DispatchContact): Promise<boolean> {
  if (!input.jobId || input.jobId.includes("/") || !input.workerUid || input.workerUid.includes("/") ||
      !Number.isSafeInteger(input.attemptNumber) || input.attemptNumber < 1) return false;
  return db.runTransaction(async tx => {
    const now = input.now ?? Date.now();
    const [jobSnap, workerSnap, kycSnap, attemptSnap, userSnap, enforcementStateSnap] = await Promise.all([
      tx.get(db.collection("jobs").doc(input.jobId)),
      tx.get(db.collection("providers").doc(input.workerUid)),
      tx.get(db.collection("worker_kyc").doc(input.workerUid)),
      tx.get(db.collection("dispatch_attempts").doc(attemptDocumentId(input.jobId, input.attemptNumber))),
      tx.get(db.collection("users").doc(input.workerUid)),
      tx.get(db.doc(enforcementStateDocumentPath(input.workerUid))),
    ]);
    if (!jobSnap.exists || !workerSnap.exists || !attemptSnap.exists) return false;
    const provider = workerSnap.data() ?? {};
    const user = userSnap.data() ?? {};
    if (hasLegacyEnforcementHold(provider) || hasLegacyEnforcementHold(user)) return false;
    // This is the final point-in-time gate before external contact. The projection is a transaction
    // dependency, so a concurrent canonical writer forces a retry and the restriction is rechecked.
    if (isRestrictedAt(
      enforcementStateSnap.exists ? enforcementStateSnap.data() : undefined,
      input.workerUid,
      "accept_job",
      now,
    )) return false;
    const job = jobSnap.data() ?? {};
    const attempt = attemptSnap.data() ?? {};
    const posterUid: unknown = job.postedByUid ?? job.customerId ?? job.customerUid;
    if (typeof posterUid !== "string" || !posterUid || posterUid === input.workerUid ||
        job.dispatchEnabled !== true || job.moneyMovementFrozen === true || job.timersSuspended === true ||
        job.assignedProviderId || job.assignedProviderUid || !OPEN_TO_WORKERS.has(String(job.status ?? "").toUpperCase())) return false;
    if (job.expiresAt != null) {
      const expiry = toEpochMs(job.expiresAt);
      if (expiry === null || expiry <= now) return false;
    }
    const deadline = toEpochMs(attempt.deadline);
    if (attempt.jobId !== input.jobId || attempt.attemptNumber !== input.attemptNumber || attempt.status !== "ACTIVE" ||
        deadline === null || deadline <= now || !Array.isArray(attempt.candidateUids) ||
        !attempt.candidateUids.includes(input.workerUid) ||
        (attempt.declinedUids != null && (!Array.isArray(attempt.declinedUids) || attempt.declinedUids.includes(input.workerUid)))) return false;
    const prefs = (userSnap.data()?.notificationPrefs ?? {}) as Record<string, unknown>;
    if (prefs.jobAlerts === false || prefs[input.channel === "sms" ? "smsEnabled" : "pushEnabled"] === false) return false;
    const [outgoing, incoming] = await Promise.all([
      tx.get(db.collection("blocked_users").doc(blockIdFor(posterUid, input.workerUid))),
      tx.get(db.collection("blocked_users").doc(blockIdFor(input.workerUid, posterUid))),
    ]);
    return currentAcceptanceExclusion({ workerUid: input.workerUid, job, provider: workerSnap.data() ?? {},
      kyc: kycSnap.exists ? kycSnap.data() ?? {} : null,
      radiusKm: typeof attempt.radiusKm === "number" ? attempt.radiusKm : NaN,
      now, mutuallyBlocked: outgoing.exists || incoming.exists }) === null;
  });
}

/** All three opportunity-delivery paths use this final check, OUTSIDE transaction retries. */
export async function withDispatchContactPermission<T>(
  db: Firestore, input: DispatchContact, deliver: () => Promise<T>
): Promise<{ allowed: false } | { allowed: true; result: T }> {
  if (!await dispatchContactAllowed(db, input)) return { allowed: false };
  return { allowed: true, result: await deliver() };
}
