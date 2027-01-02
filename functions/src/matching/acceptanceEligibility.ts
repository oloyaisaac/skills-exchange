import { hasLegacyEnforcementHold } from "../enforcement.js";
import { exclusionReason, type ExclusionReason } from "./eligibility";
import { workerKycStatus, type WorkerKycRecord } from "./kycStatus";
import { toEpochMs } from "./persistence";

/** Reuse discovery's hard gates against CURRENT transaction snapshots, not the contacted list. */
export function currentAcceptanceExclusion(input: {
  workerUid: string;
  provider: Record<string, unknown> | null;
  /** Current canonical `worker_kyc/{uid}` snapshot; never copied from `providers`. */
  kyc: WorkerKycRecord;
  job: Record<string, unknown>;
  radiusKm: number;
  now: number;
  mutuallyBlocked: boolean;
}): ExclusionReason | "INVALID_JOB_LOCATION" | "INVALID_RADIUS" | null {
  const { provider, job } = input;
  if (!provider) return "NOT_ACTIVATED";
  if (typeof job.latitude !== "number" || !Number.isFinite(job.latitude) || Math.abs(job.latitude) > 90 ||
      typeof job.longitude !== "number" || !Number.isFinite(job.longitude) || Math.abs(job.longitude) > 180) {
    return "INVALID_JOB_LOCATION";
  }
  if (!Number.isFinite(input.radiusKm) || input.radiusKm <= 0) return "INVALID_RADIUS";
  return exclusionReason({
    uid: input.workerUid,
    category: typeof provider.category === "string" ? provider.category : "",
    skillsCsv: typeof provider.skillsCsv === "string" ? provider.skillsCsv : "",
    isActivated: provider.isActivated === true,
    kycStatus: workerKycStatus(input.kyc),
    isAvailable: provider.isAvailable === true,
    unavailableUntil: provider.unavailableUntil,
    suspended: hasLegacyEnforcementHold(provider),
    busy: provider.busy === true,
    latitude: typeof provider.latitude === "number" && Math.abs(provider.latitude) <= 90 ? provider.latitude : null,
    longitude: typeof provider.longitude === "number" && Math.abs(provider.longitude) <= 180 ? provider.longitude : null,
    lastLocationAt: toEpochMs(provider.lastLocationAt),
  }, {
    category: String(job.category ?? job.serviceCategory ?? ""),
    skill: String(job.skill ?? job.service ?? job.category ?? job.serviceCategory ?? ""),
    centre: { lat: job.latitude, lng: job.longitude },
  }, {
    now: input.now,
    radiusKm: input.radiusKm,
    // Contacted workers are expected here, so ALREADY_CONTACTED is deliberately not a gate.
    blockedUids: input.mutuallyBlocked ? [input.workerUid] : [],
  });
}
