import { PUBLIC_SERVICE_BY_ID } from "./publicServiceTaxonomy";

export const PUBLIC_DIRECTORY_PAGE_SIZE = 30;
export const MAX_PUBLIC_SERVICES = 10;
export const MAX_PUBLIC_SERVICE_AREAS = 8;
export const MAX_DIRECTORY_PROFILE_AGE_MS = 90 * 24 * 60 * 60_000;
export const MAX_PUBLIC_BIO_LENGTH = 1_000;
export const MAX_PUBLIC_NAME_LENGTH = 100;
export const MAX_PUBLIC_TAGLINE_LENGTH = 160;
export const MAX_PUBLIC_AREA_LENGTH = 80;
export const MAX_PUBLIC_PRICE_MINOR = 9_007_199_254_740_991;
export const PUBLIC_PRICE_UNITS = ["HOUR", "JOB", "VISIT", "SESSION", "DAY", "ITEM"] as const;
export type PublicPriceUnit = (typeof PUBLIC_PRICE_UNITS)[number];
export const PUBLIC_SERVICE_CATEGORIES: readonly string[] = [...new Set(
  Array.from(PUBLIC_SERVICE_BY_ID.values(), (service) => service.category)
)];
export interface PublishedPrice {
  priceMinor: number;
  unit: PublicPriceUnit;
}
export type PublicFreshness = "CURRENT" | "STALE" | "UNKNOWN";
export type PublicVisibility = "PUBLIC_PROFILE" | "PUBLIC_AGGREGATE" | "PUBLIC_REVIEW" | "CALLER_SPECIFIC_APPROXIMATION" | "PUBLIC_APPROXIMATE_LOCATION" | "NOT_PUBLISHED";

/** Every value that crosses the callable boundary carries its authority, age and disclosure class. */
export interface PublicField<T> {
  value: T | null;
  source: string | null;
  sourceUpdatedAt: number | null;
  freshness: PublicFreshness;
  visibility: PublicVisibility;
  privacy: string;
}

export interface PublicServiceSelection {
  serviceId: string;
  priceMinor: number | null;
  priceUnit: PublicPriceUnit | null;
}

export interface PublishedProviderProfile {
  displayName: string;
  category: string;
  tagline: string;
  bio: string;
  serviceArea: string[];
  services: PublicServiceSelection[];
  showApproximateDistance: boolean;
  showApproximateMapLocation: boolean;
  photoStoragePath: string | null;
  publishPhoto: boolean;
  published: boolean;
  publishedAt: number;
}

export interface ProfileValidationInput {
  displayName: unknown;
  category: unknown;
  tagline: unknown;
  bio: unknown;
  serviceArea: unknown;
  services: unknown;
  showApproximateDistance: unknown;
  showApproximateMapLocation?: unknown;
  photoStoragePath?: unknown;
  publishPhoto?: unknown;
  published: unknown;
}

export type ProfileValidation =
  | { ok: true; profile: Omit<PublishedProviderProfile, "publishedAt"> }
  | { ok: false; errors: string[] };

const cleanText = (value: unknown, max: number): string | null => {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized || normalized.length > max) return null;
  return normalized;
};

function uniqueTextList(value: unknown, maxCount: number, maxLength: number): string[] | null {
  if (!Array.isArray(value) || value.length > maxCount) return null;
  const result: string[] = [];
  for (const item of value) {
    const normalized = cleanText(item, maxLength);
    if (!normalized) return null;
    if (!result.some((prior) => prior.toLocaleLowerCase("en-US") === normalized.toLocaleLowerCase("en-US"))) {
      result.push(normalized);
    }
  }
  return result;
}

/**
 * Validate an explicitly published worker profile without accepting arbitrary skill names, prices or
 * location fields. Skill ids resolve against the same generated 125-service catalogue the Android app
 * uses. The client may supply only a validated owner-uploaded public-photo path and explicit photo/map
 * consent flags; verified flags, coordinates, phone numbers and identity evidence are never accepted.
 */
export function validatePublishedProviderProfile(input: ProfileValidationInput): ProfileValidation {
  const errors: string[] = [];
  const displayName = cleanText(input.displayName, MAX_PUBLIC_NAME_LENGTH);
  const category = cleanText(input.category, 60);
  const tagline = typeof input.tagline === "string" ? input.tagline.trim().slice(0, MAX_PUBLIC_TAGLINE_LENGTH) : "";
  const bio = typeof input.bio === "string" ? input.bio.trim().slice(0, MAX_PUBLIC_BIO_LENGTH) : "";
  const serviceArea = uniqueTextList(input.serviceArea, MAX_PUBLIC_SERVICE_AREAS, MAX_PUBLIC_AREA_LENGTH);
  const showApproximateDistance = input.showApproximateDistance;
  const showApproximateMapLocation = input.showApproximateMapLocation ?? false;
  const photoStoragePath = typeof input.photoStoragePath === "string" && input.photoStoragePath.trim()
    ? input.photoStoragePath.trim()
    : null;
  const publishPhoto = input.publishPhoto ?? false;
  const published = input.published;

  if (!displayName) errors.push("Enter a public name of up to 100 characters.");
  if (!category || !PUBLIC_SERVICE_CATEGORIES.includes(category)) errors.push("Choose a category from the service taxonomy.");
  if (!serviceArea || serviceArea.length === 0) errors.push("Choose at least one and no more than eight service-area labels.");
  if (typeof showApproximateDistance !== "boolean") errors.push("Choose whether to share an approximate distance.");
  if (typeof showApproximateMapLocation !== "boolean") errors.push("Choose whether to show an approximate map area.");
  if (input.publishPhoto !== undefined && typeof publishPhoto !== "boolean") errors.push("Choose whether to publish the selected profile photo.");
  if (photoStoragePath !== null && !/^public_provider_photos\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9_-]{20,80}\.(jpg|png|webp)$/.test(photoStoragePath)) {
    errors.push("Choose a profile photo uploaded to your public-photo storage path.");
  }
  if (publishPhoto && !photoStoragePath) errors.push("Upload a photo before choosing to publish it.");
  if (typeof published !== "boolean") errors.push("Choose whether to publish this profile.");

  const services: PublicServiceSelection[] = [];
  if (!Array.isArray(input.services) || input.services.length < 1 || input.services.length > MAX_PUBLIC_SERVICES) {
    errors.push(`Choose between 1 and ${MAX_PUBLIC_SERVICES} services.`);
  } else {
    const seen = new Set<string>();
    for (const raw of input.services) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        errors.push("A service selection is malformed.");
        continue;
      }
      const row = raw as Record<string, unknown>;
      const serviceId = typeof row.serviceId === "string" ? row.serviceId.trim() : "";
      const taxonomyService = PUBLIC_SERVICE_BY_ID.get(serviceId);
      if (!taxonomyService || seen.has(serviceId)) {
        errors.push("A selected service is not unique or is outside the published taxonomy.");
        continue;
      }
      if (category !== taxonomyService.category) {
        errors.push("Each selected service must belong to the chosen profile category.");
        continue;
      }
      seen.add(serviceId);
      const rawPrice = row.priceMinor;
      const rawUnit = row.priceUnit;
      if (rawPrice === null || rawPrice === undefined || rawPrice === "") {
        if (rawUnit !== null && rawUnit !== undefined && rawUnit !== "") {
          errors.push("A price unit needs a positive published price.");
          continue;
        }
        services.push({ serviceId, priceMinor: null, priceUnit: null });
        continue;
      }
      const priceMinor = typeof rawPrice === "number" ? rawPrice : Number.NaN;
      const priceUnit = typeof rawUnit === "string" ? rawUnit : "";
      if (!Number.isSafeInteger(priceMinor) || priceMinor <= 0 || priceMinor > MAX_PUBLIC_PRICE_MINOR) {
        errors.push("A published price must be a positive safe integer in minor units.");
        continue;
      }
      if (!(PUBLIC_PRICE_UNITS as readonly string[]).includes(priceUnit)) {
        errors.push("Choose a supported unit for each published price.");
        continue;
      }
      services.push({ serviceId, priceMinor, priceUnit: priceUnit as PublicPriceUnit });
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    profile: {
      displayName: displayName!,
      category: category!,
      tagline,
      bio,
      serviceArea: serviceArea!,
      services,
      showApproximateDistance: showApproximateDistance as boolean,
      showApproximateMapLocation: showApproximateMapLocation as boolean,
      photoStoragePath,
      publishPhoto: publishPhoto as boolean,
      published: published as boolean,
    },
  };
}

export function profileFreshness(publishedAt: unknown, now: number): PublicFreshness {
  if (!Number.isSafeInteger(publishedAt) || Number(publishedAt) <= 0 || !Number.isSafeInteger(now) || now < Number(publishedAt)) {
    return "UNKNOWN";
  }
  return now - Number(publishedAt) <= MAX_DIRECTORY_PROFILE_AGE_MS ? "CURRENT" : "STALE";
}

/** The same pure source gate used before any public provider projection is returned. */
export function isPublicProviderEligible(input: {
  profile: PublishedProviderProfile | null;
  now: number;
  kycApproved: boolean;
  providerActivated: boolean;
  providerSuspended: boolean;
}): boolean {
  return input.profile !== null &&
    input.profile.published === true &&
    profileFreshness(input.profile.publishedAt, input.now) === "CURRENT" &&
    input.kycApproved &&
    input.providerActivated &&
    !input.providerSuspended;
}

export interface PublicDirectoryPageRequest {
  pageSize: number;
  afterUid: string;
  cursorValid: boolean;
}

/** Normalize the client page size and reject malformed/oversized cursors before a Firestore query. */
export function normalizePublicDirectoryPage(input: { limit: unknown; afterUid: unknown }): PublicDirectoryPageRequest {
  const requested = typeof input.limit === "number" && Number.isSafeInteger(input.limit)
    ? input.limit
    : PUBLIC_DIRECTORY_PAGE_SIZE;
  const pageSize = Math.max(1, Math.min(PUBLIC_DIRECTORY_PAGE_SIZE, requested));
  const suppliedCursor = input.afterUid;
  const afterUid = typeof suppliedCursor === "string" ? suppliedCursor.trim() : "";
  const cursorValid = (suppliedCursor === undefined || suppliedCursor === null || typeof suppliedCursor === "string") &&
    afterUid.length <= 128 && !afterUid.includes("/");
  return { pageSize, afterUid, cursorValid };
}

export function publicField<T>(input: {
  value: T | null | undefined;
  source: string | null;
  sourceUpdatedAt?: number | null;
  freshness: PublicFreshness;
  visibility: PublicVisibility;
  privacy: string;
}): PublicField<T> {
  return {
    value: input.value ?? null,
    source: input.source,
    sourceUpdatedAt: input.sourceUpdatedAt ?? null,
    freshness: input.freshness,
    visibility: input.visibility,
    privacy: input.privacy,
  };
}

export interface PublicProviderSkill {
  id: string;
  name: string;
  category: string;
  skillFamily: string;
  /** Only a service-specific, current server/admin record can make this true. */
  verification: PublicField<boolean>;
  /** An independently approved trade licence is not silently relabelled as a skill verification. */
  licensedTrade: PublicField<boolean>;
  publishedPriceMinor: PublicField<number>;
  publishedPriceUnit: PublicField<PublicPriceUnit>;
}

export interface PublicProviderMapLocation {
  latitude: number;
  longitude: number;
}

export interface PublicProviderDirectoryEntry {
  uid: string;
  publishedAt: number;
  displayName: PublicField<string>;
  category: PublicField<string>;
  tagline: PublicField<string>;
  bio: PublicField<string>;
  serviceArea: PublicField<string[]>;
  photoStoragePath: PublicField<string>;
  mapLocation: PublicField<PublicProviderMapLocation>;
  identityVerified: PublicField<boolean>;
  skills: PublicField<PublicProviderSkill[]>;
  distanceKm: PublicField<number>;
  ratingAverage: PublicField<number>;
  reviewCount: PublicField<number>;
  completedJobs: PublicField<number>;
  availableNow: PublicField<boolean>;
  publishedStartingPrice: PublicField<PublishedPrice>;
}

export interface PublicProfileSource {
  uid: string;
  profile: PublishedProviderProfile;
  now: number;
  identityVerified: boolean;
  identityReviewedAt: number | null;
  availableNow: boolean;
  ratingAverage: number | null;
  reviewCount: number;
  ratingUpdatedAt: number | null;
  completedJobs: number;
  approximateDistanceKm: number | null;
  approximateMapLocation: PublicProviderMapLocation | null;
  verifiedServiceIds: ReadonlySet<string>;
  approvedTradeFamilies: ReadonlySet<string>;
  serviceVerificationUpdatedAt: ReadonlyMap<string, number>;
  tradeVerificationUpdatedAt: ReadonlyMap<string, number>;
  profileFreshness: PublicFreshness;
}

/**
 * Project a directory entry from explicit provider-published data and server-only facts. The allowlist
 * is deliberately constructed field by field; spreading the source profile would expose future fields.
 */
export function projectPublicProviderDirectoryEntry(input: PublicProfileSource): PublicProviderDirectoryEntry {
  const profile = input.profile;
  const sourceAt = profile.publishedAt;
  const fresh = input.profileFreshness;
  const publicText = (value: string, path: string) => publicField({
    value: fresh === "CURRENT" ? value : null,
    source: `provider_directory.profile.${path}`,
    sourceUpdatedAt: sourceAt,
    freshness: fresh,
    visibility: "PUBLIC_PROFILE" as const,
    privacy: "Provider explicitly published this profile field; no account, contact, legal-document or home-address fields are exposed.",
  });
  const skills: PublicProviderSkill[] = profile.services.map((service) => {
    const taxonomy = PUBLIC_SERVICE_BY_ID.get(service.serviceId)!;
    const verified = input.verifiedServiceIds.has(service.serviceId);
    const licensed = input.approvedTradeFamilies.has(taxonomy.skillFamily);
    const price = service.priceMinor;
    const unit = service.priceUnit;
    return {
      id: taxonomy.id,
      name: taxonomy.name,
      category: taxonomy.category,
      skillFamily: taxonomy.skillFamily,
      verification: publicField({
        value: verified,
        source: verified ? `verified_provider_skills/${input.uid}/${taxonomy.id}` : null,
        sourceUpdatedAt: input.serviceVerificationUpdatedAt.get(taxonomy.id) ?? null,
        freshness: verified ? "CURRENT" : "UNKNOWN",
        visibility: verified ? "PUBLIC_AGGREGATE" : "NOT_PUBLISHED",
        privacy: "A service is marked verified only by an active server-owned service-specific verification record; absence is not approval.",
      }),
      licensedTrade: publicField({
        value: licensed,
        source: licensed ? `trade_licences/${input.uid}_${taxonomy.skillFamily}` : null,
        sourceUpdatedAt: input.tradeVerificationUpdatedAt.get(taxonomy.skillFamily) ?? null,
        freshness: licensed ? "CURRENT" : "UNKNOWN",
        visibility: licensed ? "PUBLIC_AGGREGATE" : "NOT_PUBLISHED",
        privacy: "Only the fact that a current trade licence was approved is public; its reference, reviewer, notes and evidence remain private. A licence is not represented as a service-skill endorsement.",
      }),
      publishedPriceMinor: publicField({
        value: fresh === "CURRENT" ? price : null,
        source: price === null ? null : `provider_directory.profile.services.${taxonomy.id}.priceMinor`,
        sourceUpdatedAt: price === null ? null : sourceAt,
        freshness: price === null ? "UNKNOWN" : fresh,
        visibility: price === null ? "NOT_PUBLISHED" : "PUBLIC_PROFILE",
        privacy: "Only a positive price explicitly entered for this service is shown; no catalogue or typical price is substituted.",
      }),
      publishedPriceUnit: publicField({
        value: fresh === "CURRENT" ? unit : null,
        source: unit === null ? null : `provider_directory.profile.services.${taxonomy.id}.priceUnit`,
        sourceUpdatedAt: unit === null ? null : sourceAt,
        freshness: unit === null ? "UNKNOWN" : fresh,
        visibility: unit === null ? "NOT_PUBLISHED" : "PUBLIC_PROFILE",
        privacy: "The provider-selected price unit is exposed only with that service's explicit published price.",
      }),
    };
  });

  const ratedAverage = Number.isFinite(input.ratingAverage) && input.ratingAverage !== null && input.ratingAverage >= 1 && input.ratingAverage <= 5
    ? Math.round(input.ratingAverage * 100) / 100
    : null;
  const reviewCount = Number.isSafeInteger(input.reviewCount) && input.reviewCount >= 0 ? input.reviewCount : 0;
  const completedJobs = Number.isSafeInteger(input.completedJobs) && input.completedJobs >= 0 ? input.completedJobs : null;
  const distance = Number.isFinite(input.approximateDistanceKm) && input.approximateDistanceKm !== null && input.approximateDistanceKm >= 0
    ? Math.max(0.5, Math.round(input.approximateDistanceKm * 2) / 2)
    : null;
  const mapLocation = profile.showApproximateMapLocation
    ? coarsePublicMapLocation(input.approximateMapLocation)
    : null;
  const pricedOffers = profile.services.filter((service) =>
    typeof service.priceMinor === "number" && Number.isSafeInteger(service.priceMinor) && service.priceMinor > 0 && service.priceUnit !== null
  );
  const startPriceUnit = pricedOffers[0]?.priceUnit ?? null;
  const comparableOffers = startPriceUnit !== null && pricedOffers.every((service) => service.priceUnit === startPriceUnit)
    ? pricedOffers
    : [];
  const startPrice = comparableOffers.length > 0
    ? {
        priceMinor: Math.min(...comparableOffers.map((service) => service.priceMinor!)),
        unit: startPriceUnit!,
      }
    : null;

  return {
    uid: input.uid,
    publishedAt: sourceAt,
    displayName: publicText(profile.displayName, "displayName"),
    category: publicText(profile.category, "category"),
    tagline: publicText(profile.tagline, "tagline"),
    bio: publicText(profile.bio, "bio"),
    serviceArea: publicField({
      value: fresh === "CURRENT" ? profile.serviceArea : null,
      source: "provider_directory.profile.serviceArea",
      sourceUpdatedAt: sourceAt,
      freshness: fresh,
      visibility: "PUBLIC_PROFILE",
      privacy: "Only provider-published service-area labels are shown; street address, residence and GPS coordinates are excluded.",
    }),
    photoStoragePath: publicField<string>({
      value: fresh === "CURRENT" && profile.publishPhoto ? profile.photoStoragePath : null,
      source: fresh === "CURRENT" && profile.publishPhoto ? "provider_directory.profile.photoStoragePath (owner-uploaded public photo)" : null,
      sourceUpdatedAt: null,
      freshness: fresh === "CURRENT" && profile.publishPhoto ? "CURRENT" : "UNKNOWN",
      visibility: fresh === "CURRENT" && profile.publishPhoto ? "PUBLIC_PROFILE" : "NOT_PUBLISHED",
      privacy: fresh === "CURRENT" && profile.publishPhoto
        ? "The owner explicitly opted in to this image stored under their public-provider-photo prefix. It is not the private account avatar or a KYC image."
        : "No public photo was selected; the client must use initials/person placeholder and never a private account avatar or stock image.",
    }),
    mapLocation: publicField({
      value: mapLocation,
      source: mapLocation ? "current eligible provider fix reduced to a 0.05-degree public grid cell" : null,
      sourceUpdatedAt: null,
      freshness: mapLocation ? "CURRENT" : "UNKNOWN",
      visibility: mapLocation ? "PUBLIC_APPROXIMATE_LOCATION" : "NOT_PUBLISHED",
      privacy: mapLocation
        ? "The provider explicitly opted in. Only the centre of a roughly 5.5 km grid cell is returned for map display; exact coordinates and timestamps are omitted."
        : "No current privacy-safe public map cell is available because consent, eligibility, or fresh location evidence is missing.",
    }),
    identityVerified: publicField({
      value: input.identityVerified,
      source: "worker_kyc.status",
      sourceUpdatedAt: input.identityReviewedAt,
      freshness: "CURRENT",
      visibility: "PUBLIC_AGGREGATE",
      privacy: "Only the boolean approval result is public. KYC status history, identity documents, legal identifiers and reviewer details are withheld.",
    }),
    skills: publicField({
      value: fresh === "CURRENT" ? skills : null,
      source: "provider_directory.profile.services + PUBLIC_SERVICE_TAXONOMY",
      sourceUpdatedAt: sourceAt,
      freshness: fresh,
      visibility: "PUBLIC_PROFILE",
      privacy: "Service labels are canonical taxonomy names explicitly selected by the provider. Verification state is sourced separately and fails closed.",
    }),
    distanceKm: publicField({
      value: distance,
      source: distance === null ? null : "server distance between caller-supplied origin and provider's current eligible location",
      sourceUpdatedAt: null,
      freshness: distance === null ? "UNKNOWN" : "CURRENT",
      visibility: distance === null ? "NOT_PUBLISHED" : "CALLER_SPECIFIC_APPROXIMATION",
      privacy: distance === null
        ? "No public distance is available: current origin, provider opt-in, or a fresh eligible location is absent. No cached district is converted into a distance."
        : "Provider opted in to an approximate distance. Rounded to at least 0.5 km; neither coordinate nor provider location timestamp is returned or stored for this request.",
    }),
    ratingAverage: publicField({
      value: ratedAverage,
      source: "worker_stats.average",
      sourceUpdatedAt: input.ratingUpdatedAt,
      freshness: "CURRENT",
      visibility: "PUBLIC_AGGREGATE",
      privacy: "Aggregate computed only from server-recorded, visible ratings; no rater identity or job reference is returned.",
    }),
    reviewCount: publicField({
      value: reviewCount,
      source: "worker_stats.count",
      sourceUpdatedAt: input.ratingUpdatedAt,
      freshness: "CURRENT",
      visibility: "PUBLIC_AGGREGATE",
      privacy: "Count of visible server-recorded ratings; no rater identity or job reference is returned.",
    }),
    completedJobs: publicField({
      value: completedJobs,
      source: "jobs where assignedProviderUid matches and status is COMPLETED (server count query)",
      sourceUpdatedAt: input.now,
      freshness: "CURRENT",
      visibility: "PUBLIC_AGGREGATE",
      privacy: "Only an aggregate count is returned; no job ids, customer identities or job locations are exposed.",
    }),
    availableNow: publicField({
      value: input.availableNow,
      source: "server eligibility evaluation of providers.isAvailable, current pause, activation, KYC and fresh dispatch location",
      sourceUpdatedAt: null,
      freshness: "CURRENT",
      visibility: "PUBLIC_AGGREGATE",
      privacy: "Only a current yes/no is returned. The location, age, accuracy and reason for any ineligible state are withheld.",
    }),
    publishedStartingPrice: publicField({
      value: fresh === "CURRENT" ? startPrice : null,
      source: startPrice === null ? null : "provider_directory.profile.services[].priceMinor + priceUnit (lowest comparable published offer)",
      sourceUpdatedAt: startPrice === null ? null : sourceAt,
      freshness: startPrice === null ? "UNKNOWN" : fresh,
      visibility: startPrice === null ? "NOT_PUBLISHED" : "PUBLIC_PROFILE",
      privacy: "A card price is shown only when the provider explicitly published a positive offer and its unit is comparable to every other priced service. No catalogue price is substituted.",
    }),
  };
}

/** Great-circle distance rounded only for display; the raw coordinate pair never leaves the server. */
export interface PublicReviewInput {
  publicReviewId: unknown;
  sharePublicly: unknown;
  visibility: unknown;
  stars: unknown;
  text: unknown;
  createdAt: unknown;
  /** GAP-013: the subject provider's single response, when one was recorded. */
  providerResponse?: unknown;
  providerResponseAt?: unknown;
}

export interface PublicReviewProjection {
  publicReviewId: string;
  stars: number;
  text: string;
  createdAt: number;
  /** Present only when a valid provider response exists; absent (not null) otherwise. */
  providerResponse?: string;
  providerResponseAt?: number;
  provenance: {
    source: "ratings.publiclySharedReview";
    sourceUpdatedAt: number;
    freshness: "CURRENT";
    visibility: "PUBLIC_REVIEW";
    privacy: string;
  };
}

/** Consent- and moderation-aware projection: no identity, job id, or raw rating document is returned. */
export function projectPublicReviews(rows: readonly PublicReviewInput[], limit = 20): PublicReviewProjection[] {
  const boundedLimit = Number.isSafeInteger(limit) ? Math.max(0, Math.min(20, limit)) : 20;
  const result: PublicReviewProjection[] = [];
  for (const row of rows) {
    if (result.length >= boundedLimit) break;
    // Missing visibility is the legacy pre-moderation state (historically visible); every explicit
    // state other than VISIBLE fails closed so a future PENDING/QUARANTINED value cannot leak text.
    if (row.sharePublicly !== true || (row.visibility !== undefined && row.visibility !== null && row.visibility !== "VISIBLE")) continue;
    if (typeof row.publicReviewId !== "string" || !/^[A-Za-z0-9_-]{20,80}$/.test(row.publicReviewId)) continue;
    if (typeof row.stars !== "number" || !Number.isInteger(row.stars) || row.stars < 1 || row.stars > 5) continue;
    if (typeof row.text !== "string" || !row.text.trim()) continue;
    if (!Number.isSafeInteger(row.createdAt) || Number(row.createdAt) <= 0) continue;
    const createdAt = Number(row.createdAt);
    // GAP-013: surface the provider's one response only when it is well-formed AND cannot predate
    // the review it answers. A malformed stored response is omitted, never repaired into view.
    const providerResponseText = typeof row.providerResponse === "string" ? row.providerResponse.trim() : "";
    const providerResponseAt = Number(row.providerResponseAt);
    const validProviderResponse = providerResponseText.length > 0
      && providerResponseText.length <= 1_000
      && Number.isSafeInteger(providerResponseAt)
      && providerResponseAt >= createdAt;
    result.push({
      publicReviewId: row.publicReviewId,
      stars: row.stars,
      text: row.text.trim().slice(0, 1_000),
      createdAt,
      ...(validProviderResponse ? { providerResponse: providerResponseText, providerResponseAt } : {}),
      provenance: {
        source: "ratings.publiclySharedReview",
        sourceUpdatedAt: createdAt,
        freshness: "CURRENT",
        visibility: "PUBLIC_REVIEW",
        privacy: "The author opted in to showing this text; author uid, job id, customer name, home and contact details are not returned.",
      },
    });
  }
  return result;
}

export function approximateDistanceKm(origin: { latitude: number; longitude: number }, destination: { latitude: number; longitude: number }): number | null {
  const valid = (point: { latitude: number; longitude: number }) =>
    Number.isFinite(point.latitude) && Number.isFinite(point.longitude) &&
    Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180;
  if (!valid(origin) || !valid(destination)) return null;
  const toRadians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = toRadians(destination.latitude - origin.latitude);
  const dLon = toRadians(destination.longitude - origin.longitude);
  const lat1 = toRadians(origin.latitude);
  const lat2 = toRadians(destination.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const rawKm = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
  return Number.isFinite(rawKm) ? rawKm : null;
}

export const PUBLIC_MAP_GRID_DEGREES = 0.05;

/** Snap a provider point to the centre of a broad public grid cell; never return the input coordinate. */
export function coarsePublicMapLocation(point: PublicProviderMapLocation | null): PublicProviderMapLocation | null {
  if (!point || !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude) ||
      Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180) return null;
  const centre = (value: number) => Math.round((Math.floor(value / PUBLIC_MAP_GRID_DEGREES) * PUBLIC_MAP_GRID_DEGREES + PUBLIC_MAP_GRID_DEGREES / 2) * 1_000) / 1_000;
  const location = { latitude: centre(point.latitude), longitude: centre(point.longitude) };
  if (Math.abs(location.latitude) > 90 || Math.abs(location.longitude) > 180) return null;
  return location;
}

export const PUBLIC_DIRECTORY_FIELDS: readonly string[] = [
  "displayName", "category", "tagline", "bio", "serviceArea", "photoStoragePath", "mapLocation", "identityVerified",
  "skills", "distanceKm", "ratingAverage", "reviewCount", "completedJobs", "availableNow",
  "publishedStartingPrice",
];
