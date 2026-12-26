import { createHash } from "crypto";
import type { MessagingStore } from "./messaging/service";
import { evaluateSosRate } from "./sosAbuse";

export const sosOriginPath = (id: string): string => `sos_incident_origins/${createHash("sha256").update(id).digest("hex")}`;
export class SosIntakeError extends Error {
  constructor(readonly code: "invalid-argument" | "permission-denied" | "not-found" | "failed-precondition" | "resource-exhausted", message: string) { super(message); }
}
const validId = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 180 && value.trim() === value && !value.includes("/") && value !== "." && value !== "..";

/** actorUid is supplied by the authenticated server adapter, never taken from a request field. */
export async function recordAuthenticatedSos(store: MessagingStore, actorUid: string, input: {
  incidentId?: unknown; jobId?: unknown; latitude?: unknown; longitude?: unknown; originMode?: unknown; expectedStatus?: unknown;
}, now: number): Promise<{ recorded: true; existing: boolean }> {
  if (!store.atomic) throw new Error("SOS intake requires a transactional store");
  if (!validId(actorUid) || !validId(input.incidentId) || !validId(input.jobId) ||
    typeof input.latitude !== "number" || !Number.isFinite(input.latitude) || Math.abs(input.latitude) > 90 ||
    !["ACTIVE", "ACKNOWLEDGED", "CLEARED"].includes(String(input.expectedStatus)) ||
    !["authenticated_raise", "legacy_mirror"].includes(String(input.originMode)) ||
    typeof input.longitude !== "number" || !Number.isFinite(input.longitude) || Math.abs(input.longitude) > 180 || !Number.isFinite(now)) {
    throw new SosIntakeError("invalid-argument", "A valid incident, job and location are required.");
  }
  const { incidentId, jobId, latitude, longitude } = input;
  return store.atomic(async tx => {
    const job = await tx.get(`jobs/${jobId}`);
    if (!job) throw new SosIntakeError("not-found", "Job not found.");
    const owner = job.postedByUid || job.clientId;
    if (!validId(owner)) throw new SosIntakeError("failed-precondition", "Job ownership is unavailable.");
    if (actorUid !== owner && actorUid !== job.assignedProviderUid) throw new SosIntakeError("permission-denied", "Only a job participant may raise this alarm.");
    const path = `sosIncidents/${incidentId}`;
    const existing = await tx.get(path);
    if (existing) {
      if (existing.jobId !== jobId) throw new SosIntakeError("permission-denied", "Incident identity does not match this job.");
      if (input.expectedStatus === "ACTIVE" ? !["ACTIVE", "ACKNOWLEDGED"].includes(String(existing.status)) : existing.status !== input.expectedStatus) throw new SosIntakeError("failed-precondition", "This incident is no longer open.");
      // Never overwrite dispatch or attach a new actor to a legacy/already-filed incident.
      return { recorded: true, existing: true };
    }
    if (input.expectedStatus !== "ACTIVE") throw new SosIntakeError("failed-precondition", "A missing incident cannot be recreated with lifecycle state.");
    const originPath = sosOriginPath(incidentId);
    if (await tx.get(originPath)) throw new SosIntakeError("failed-precondition", "This incident identity was already used.");
    const ratePath = `users/${actorUid}/sosRateLimits/intake`;
    const counter = await tx.get(ratePath);
    if (counter && (!Number.isSafeInteger(counter.count) || Number(counter.count) < 0 ||
      typeof counter.windowStart !== "number" || !Number.isFinite(counter.windowStart))) throw new Error("Invalid SOS intake counter");
    const rate = evaluateSosRate(counter ?? undefined, now);
    if (!rate.allowed) throw new SosIntakeError("resource-exhausted", "Too many new emergency incidents. Contact emergency services directly.");
    await tx.set(ratePath, rate.next);
    await tx.set(originPath, { actorUid: input.originMode === "authenticated_raise" ? actorUid : "", submittedByUid: actorUid,
      jobId, recordedAt: now, source: input.originMode === "authenticated_raise" ? "authenticated_callable" : "legacy_mirror" });
    await tx.set(path, { id: incidentId, jobId, postedByUid: owner, jobOwnerUid: owner,
      assignedProviderUid: typeof job.assignedProviderUid === "string" ? job.assignedProviderUid : "",
      status: "ACTIVE", latitude, longitude, district: typeof job.district === "string" ? job.district : "",
      raisedAt: now });
    return { recorded: true, existing: false };
  });
}
