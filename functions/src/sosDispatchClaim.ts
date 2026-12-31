import { createHash } from "crypto";
import type { MessagingStore } from "./messaging/service";
import { SOS_RATE_COLLECTION, SOS_DUPLICATE_MS, evaluateSosRate } from "./sosAbuse";
import { sosOriginPath } from "./sosIntake";
import { planSosDispatch } from "./sosDispatch";

const key = (value: string) => createHash("sha256").update(value).digest("hex");
const uid = (value: unknown): string => typeof value === "string" ? value : "";
export type SosClaim = { allowed: false } | { allowed: true; data: Record<string, unknown> };

/** Claim before any external effect. Client incident fields never choose a profile or rate bucket. */
export async function claimSosDispatch(store: MessagingStore, incidentId: string, now: number): Promise<SosClaim> {
  if (!store.atomic) throw new Error("SOS dispatch requires a transactional store");
  if (!Number.isFinite(now)) throw new Error("Invalid SOS dispatch timestamp");
  return store.atomic(async tx => {
    const incidentPath = `sosIncidents/${incidentId}`;
    const claimPath = `sos_dispatch_claims/${key(incidentId)}`;
    const [incident, claim] = await Promise.all([tx.get(incidentPath), tx.get(claimPath)]);
    if (claim || !incident || incident.status !== "ACTIVE") return { allowed: false };
    const jobId = uid(incident.jobId);
    const job = jobId && !jobId.includes("/") ? await tx.get(`jobs/${jobId}`) : null;
    const owner = uid(job?.postedByUid) || uid(job?.clientId);
    const provider = uid(job?.assignedProviderUid);
    const suppress = async (reason: string): Promise<SosClaim> => {
      await tx.set(incidentPath, { dispatch: { status: "SUPPRESSED", suppressed: reason, attemptedAt: now } }, true);
      return { allowed: false };
    };
    if (!job || !owner || owner.includes("/") || provider.includes("/")) return suppress("INVALID_JOB");
    if (!planSosDispatch({ ...incident, postedByUid: owner }).shouldDispatch) return { allowed: false };
    const jobPath = `sos_dispatch_jobs/${key(jobId)}`;
    const previous = await tx.get(jobPath);
    if (previous && previous.incidentId !== incidentId) {
      const claimedAt = previous.claimedAt;
      if (typeof claimedAt !== "number" || !Number.isFinite(claimedAt)) throw new Error("Invalid SOS claim clock");
      const previousId = uid(previous.incidentId);
      const earlier = previousId && !previousId.includes("/") ? await tx.get(`sosIncidents/${previousId}`) : null;
      // Server claim time, not a forgeable device raisedAt. Acknowledgement is still an open alarm.
      if (now - claimedAt < SOS_DUPLICATE_MS && earlier && ["ACTIVE", "ACKNOWLEDGED"].includes(String(earlier.status))) {
        return suppress("DUPLICATE");
      }
    }
    // Legacy clients do not identify the raiser. Charge BOTH canonical participants' windows so
    // neither a forged assignedProviderUid nor switching incident IDs can bypass the throttle.
    const origin = await tx.get(sosOriginPath(incidentId));
    const verifiedRaiserUid = origin?.source === "authenticated_callable" && origin.jobId === jobId &&
      [owner, provider].includes(uid(origin.actorUid)) ? uid(origin.actorUid) : "";
    const actors = [...new Set([owner, provider].filter(Boolean))];
    const ratePaths = actors.map(actor => `users/${actor}/${SOS_RATE_COLLECTION}/sos`);
    const rateRecords = await Promise.all(ratePaths.map(path => tx.get(path)));
    const rates = rateRecords.map(record => {
      if (record && (!Number.isSafeInteger(record.count) || Number(record.count) < 0 ||
        typeof record.windowStart !== "number" || !Number.isFinite(record.windowStart))) {
        throw new Error("Invalid SOS rate counter; investigation required");
      }
      return evaluateSosRate(record ?? undefined, now);
    });
    if (rates.some(rate => !rate.allowed)) return suppress("THROTTLED");
    for (let i = 0; i < rates.length; i++) await tx.set(ratePaths[i], rates[i].next, true);
    await tx.set(claimPath, { incidentId, jobId, claimedAt: now });
    await tx.set(jobPath, { incidentId, claimedAt: now });
    await tx.set(incidentPath, { postedByUid: owner, jobOwnerUid: owner, assignedProviderUid: provider,
      dispatch: { status: "ATTEMPTING", attemptedAt: now } }, true);
    return { allowed: true, data: { ...incident, jobId, postedByUid: owner, assignedProviderUid: provider, verifiedRaiserUid } };
  });
}
