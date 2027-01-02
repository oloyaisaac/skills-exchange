import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  MAX_DIRECTORY_PROFILE_AGE_MS,
  PUBLIC_DIRECTORY_PAGE_SIZE,
  PUBLIC_SERVICE_CATEGORIES,
  coarsePublicMapLocation,
  isPublicProviderEligible,
  normalizePublicDirectoryPage,
  profileFreshness,
  projectPublicProviderDirectoryEntry,
  projectPublicReviews,
  validatePublishedProviderProfile,
} from "../lib/publicProviderDirectory.js";
import {
  normalizeProviderContactMessage,
  publicContactParticipantsMatch,
  publicServiceRequestStatus,
  validPublicProviderUid,
} from "../lib/publicProviderContact.js";
import { RATE_POLICIES } from "../lib/rateLimit.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const NOW = Date.parse("2026-11-24T12:00:00Z");

function validInput(overrides = {}) {
  return {
    displayName: "Amina Kato",
    category: "Construction",
    tagline: "Careful home repairs",
    bio: "I take on small home repairs and explain the work before starting.",
    serviceArea: ["Kira", "Ntinda"],
    services: [{ serviceId: "srv_008", priceMinor: 4_000_000, priceUnit: "JOB" }],
    showApproximateDistance: true,
    showApproximateMapLocation: false,
    photoStoragePath: null,
    publishPhoto: false,
    published: true,
    ...overrides,
  };
}

function publishedProfile(overrides = {}) {
  const validated = validatePublishedProviderProfile(validInput());
  assert.equal(validated.ok, true);
  return { ...validated.profile, publishedAt: NOW - 60_000, ...overrides };
}

function publicSource(overrides = {}) {
  return {
    uid: "worker-internal-uid",
    profile: publishedProfile(),
    now: NOW,
    identityVerified: true,
    identityReviewedAt: NOW - 100_000,
    availableNow: true,
    ratingAverage: 4.8,
    reviewCount: 12,
    ratingUpdatedAt: NOW - 20_000,
    completedJobs: 0,
    approximateDistanceKm: 2.26,
    approximateMapLocation: null,
    verifiedServiceIds: new Set(["srv_008"]),
    approvedTradeFamilies: new Set(["Plumbing"]),
    serviceVerificationUpdatedAt: new Map([["srv_008", NOW - 5_000]]),
    tradeVerificationUpdatedAt: new Map([["Plumbing", NOW - 4_000]]),
    profileFreshness: "CURRENT",
    ...overrides,
  };
}

test("profile validation accepts explicit taxonomy offers and refuses invented or malformed claims", () => {
  const accepted = validatePublishedProviderProfile(validInput());
  assert.equal(accepted.ok, true);
  assert.equal(accepted.profile.services[0].serviceId, "srv_008");
  assert.equal(accepted.profile.category, "Construction");

  for (const [label, overrides] of [
    ["unknown service id", { services: [{ serviceId: "plumber", priceMinor: null, priceUnit: null }] }],
    ["unsupported category", { category: "Whatever the client says" }],
    ["service from another category", { services: [{ serviceId: "srv_036", priceMinor: null, priceUnit: null }] }],
    ["non-positive price", { services: [{ serviceId: "srv_008", priceMinor: 0, priceUnit: "JOB" }] }],
    ["unsupported unit", { services: [{ serviceId: "srv_008", priceMinor: 100, priceUnit: "TYPICAL" }] }],
    ["empty area", { serviceArea: [] }],
    ["too many services", { services: Array.from({ length: 11 }, (_, i) => ({ serviceId: `srv_${String(i + 1).padStart(3, "0")}`, priceMinor: null, priceUnit: null })) }],
  ]) {
    const result = validatePublishedProviderProfile(validInput(overrides));
    assert.equal(result.ok, false, `${label} must not be accepted`);
  }
  assert.ok(PUBLIC_SERVICE_CATEGORIES.includes("Construction"));
});

test("profile freshness and all current source gates fail closed", () => {
  const profile = publishedProfile();
  const eligible = (overrides = {}) => isPublicProviderEligible({
    profile,
    now: NOW,
    kycApproved: true,
    providerActivated: true,
    providerSuspended: false,
    ...overrides,
  });

  assert.equal(profileFreshness(profile.publishedAt, NOW), "CURRENT");
  assert.equal(profileFreshness(NOW - MAX_DIRECTORY_PROFILE_AGE_MS - 1, NOW), "STALE");
  assert.equal(profileFreshness(NOW + 1, NOW), "UNKNOWN");
  assert.equal(eligible(), true);
  assert.equal(eligible({ profile: null }), false);
  assert.equal(eligible({ kycApproved: false }), false);
  assert.equal(eligible({ providerActivated: false }), false);
  assert.equal(eligible({ providerSuspended: true }), false);
  assert.equal(eligible({ profile: { ...profile, published: false } }), false);
  assert.equal(eligible({ profile: { ...profile, publishedAt: NOW - MAX_DIRECTORY_PROFILE_AGE_MS - 1 } }), false);
});

test("directory projection carries provenance but never returns private provider inputs", () => {
  const result = projectPublicProviderDirectoryEntry(publicSource({ approximateDistanceKm: 2.26 }));
  assert.equal(result.uid, "worker-internal-uid");
  assert.equal(result.displayName.value, "Amina Kato");
  assert.equal(result.skills.value[0].name, "Pipe Leak & Burst Repair");
  assert.equal(result.skills.value[0].verification.value, true);
  assert.equal(result.skills.value[0].licensedTrade.value, true);
  assert.equal(result.distanceKm.value, 2.5);
  assert.equal(result.completedJobs.value, 0, "zero is a real aggregate, not an absent record");
  assert.equal(result.photoStoragePath.value, null, "a private account avatar is never substituted");
  assert.equal(result.photoStoragePath.visibility, "NOT_PUBLISHED");
  assert.equal(result.mapLocation.value, null, "no public pin exists without explicit map consent and a current eligible fix");
  assert.equal(result.mapLocation.visibility, "NOT_PUBLISHED");
  assert.equal(result.publishedStartingPrice.value.unit, "JOB");

  for (const field of ["displayName", "category", "skills", "identityVerified", "distanceKm", "ratingAverage", "completedJobs", "availableNow", "publishedStartingPrice"]) {
    const projection = result[field];
    assert.ok(projection.freshness, `${field} needs freshness metadata`);
    assert.ok(projection.visibility, `${field} needs a visibility class`);
    assert.ok(projection.privacy, `${field} needs a privacy explanation`);
  }
  const wire = JSON.stringify(result);
  for (const forbidden of ["latitude", "longitude", "phoneNumber", "nationalId", "reviewerUid", "jobId", "private-avatar-url"]) {
    assert.equal(wire.includes(forbidden), false, `${forbidden} must not cross the public projection`);
  }
});

test("public photo requires a separate opt-in and map pins are coarse, consented, current locations", () => {
  const photoStoragePath = `public_provider_photos/worker-internal-uid/${"a".repeat(32)}.jpg`;
  const consentedProfile = publishedProfile({
    showApproximateMapLocation: true,
    photoStoragePath,
    publishPhoto: true,
  });
  const exact = { latitude: 0.3294, longitude: 32.5689 };
  const projected = projectPublicProviderDirectoryEntry(publicSource({
    profile: consentedProfile,
    approximateMapLocation: exact,
  }));
  assert.equal(projected.photoStoragePath.value, photoStoragePath);
  assert.equal(projected.photoStoragePath.visibility, "PUBLIC_PROFILE");
  assert.equal(projected.mapLocation.visibility, "PUBLIC_APPROXIMATE_LOCATION");
  assert.deepEqual(projected.mapLocation.value, coarsePublicMapLocation(exact));
  assert.notDeepEqual(projected.mapLocation.value, exact, "the exact fix is never returned");
  assert.equal(projected.mapLocation.sourceUpdatedAt, null, "no provider fix timestamp is exposed");
  assert.match(projected.mapLocation.privacy, /5\.5 km grid cell/);

  const noConsent = projectPublicProviderDirectoryEntry(publicSource({ approximateMapLocation: exact }));
  assert.equal(noConsent.mapLocation.value, null);
  const noCurrentFix = projectPublicProviderDirectoryEntry(publicSource({
    profile: consentedProfile,
    approximateMapLocation: null,
  }));
  assert.equal(noCurrentFix.mapLocation.value, null);

  assert.equal(validatePublishedProviderProfile(validInput({ publishPhoto: true })).ok, false, "photo publication needs an uploaded path");
  assert.equal(validatePublishedProviderProfile(validInput({
    photoStoragePath: "avatars/someone/profile.jpg",
  })).ok, false, "private avatar paths are not public-profile photos");
  assert.equal(coarsePublicMapLocation({ latitude: 91, longitude: 32 }) , null);
});

test("stale profile data and non-consented distance are withheld, not inferred", () => {
  const stale = publishedProfile({ publishedAt: NOW - MAX_DIRECTORY_PROFILE_AGE_MS - 1 });
  const result = projectPublicProviderDirectoryEntry(publicSource({
    profile: stale,
    profileFreshness: "STALE",
    approximateDistanceKm: null,
  }));
  assert.equal(result.displayName.value, null);
  assert.equal(result.skills.value, null);
  assert.equal(result.distanceKm.value, null);
  assert.equal(result.distanceKm.visibility, "NOT_PUBLISHED");
  assert.equal(result.publishedStartingPrice.value, null);
});

test("directory pagination clamps work and refuses malformed cursors", () => {
  assert.deepEqual(normalizePublicDirectoryPage({ limit: 10_000, afterUid: "worker-2" }), {
    pageSize: PUBLIC_DIRECTORY_PAGE_SIZE,
    afterUid: "worker-2",
    cursorValid: true,
  });
  assert.equal(normalizePublicDirectoryPage({ limit: 0, afterUid: "" }).pageSize, 1);
  assert.equal(normalizePublicDirectoryPage({ limit: 10, afterUid: "bad/path" }).cursorValid, false);
  assert.equal(normalizePublicDirectoryPage({ limit: 10, afterUid: "x".repeat(129) }).cursorValid, false);
  assert.equal(normalizePublicDirectoryPage({ limit: "unbounded", afterUid: 7 }).cursorValid, false);
});

test("public review projection requires explicit consent, visible moderation and an opaque id", () => {
  const rows = [
    { publicReviewId: "opaqueReviewId_1234567890", sharePublicly: true, visibility: "VISIBLE", stars: 5, text: "  Good work.  ", createdAt: NOW },
    { publicReviewId: "opaqueReviewId_1234567891", sharePublicly: false, visibility: "VISIBLE", stars: 4, text: "Not consented", createdAt: NOW - 1 },
    { publicReviewId: "opaqueReviewId_1234567892", sharePublicly: true, visibility: "HIDDEN", stars: 1, text: "Hidden by moderation", createdAt: NOW - 2 },
    { publicReviewId: "opaqueReviewId_1234567895", sharePublicly: true, visibility: "PENDING", stars: 1, text: "Pending moderation must stay private", createdAt: NOW - 3 },
    { publicReviewId: "opaqueReviewId_1234567896", sharePublicly: true, visibility: "UNRECOGNIZED", stars: 1, text: "Unknown moderation state must stay private", createdAt: NOW - 4 },
    { publicReviewId: "opaqueReviewId_1234567897", sharePublicly: true, stars: 4, text: "Legacy visible review", createdAt: NOW - 5 },
    { publicReviewId: "jobId_customerUid", sharePublicly: true, visibility: "VISIBLE", stars: 5, text: "Guessable id", createdAt: NOW - 6 },
    { publicReviewId: "opaqueReviewId_1234567893", sharePublicly: true, visibility: "VISIBLE", stars: 0, text: "Invalid stars", createdAt: NOW - 4 },
    { publicReviewId: "opaqueReviewId_1234567894", sharePublicly: true, visibility: "VISIBLE", stars: 5, text: "   ", createdAt: NOW - 5 },
  ];
  const reviews = projectPublicReviews(rows);
  assert.equal(reviews.length, 2);
  assert.equal(reviews[0].text, "Good work.");
  assert.equal(reviews[0].stars, 5);
  assert.equal(reviews[0].provenance.visibility, "PUBLIC_REVIEW");
  assert.equal(reviews[0].provenance.freshness, "CURRENT");
  assert.equal(reviews[1].text, "Legacy visible review", "missing legacy visibility remains public only with explicit consent");
  assert.equal(Object.hasOwn(reviews[0], "authorUid"), false);
  assert.equal(Object.hasOwn(reviews[0], "jobId"), false);

  const long = "x".repeat(1_100);
  assert.equal(projectPublicReviews([{ ...rows[0], text: long }])[0].text.length, 1_000);
  assert.equal(projectPublicReviews(Array.from({ length: 25 }, (_, index) => ({
    ...rows[0],
    publicReviewId: `review_public_id_${String(index).padStart(8, "0")}`,
  }))).length, 20);
});

test("GAP-013: a valid provider response rides the public review; malformed ones are omitted", () => {
  const base = {
    publicReviewId: "opaqueReviewId_1234567890", sharePublicly: true, visibility: "VISIBLE",
    stars: 2, text: "Late once.", createdAt: NOW,
  };
  const withResponse = projectPublicReviews([{
    ...base, providerResponse: "  Apologies -- the matatu broke down that morning.  ", providerResponseAt: NOW + 60_000,
  }]);
  assert.equal(withResponse[0].providerResponse, "Apologies -- the matatu broke down that morning.");
  assert.equal(withResponse[0].providerResponseAt, NOW + 60_000);

  // Absent on the ordinary path: no keys at all, so older clients/deep-equal readers are unaffected.
  const plain = projectPublicReviews([base]);
  assert.equal(Object.hasOwn(plain[0], "providerResponse"), false);

  // A response predating its review, an over-long one, and one on a non-consented review never surface.
  const stale = projectPublicReviews([{ ...base, providerResponse: "Too early.", providerResponseAt: NOW - 1 }]);
  assert.equal(Object.hasOwn(stale[0], "providerResponse"), false);
  const long = projectPublicReviews([{ ...base, providerResponse: "x".repeat(1_001), providerResponseAt: NOW + 1 }]);
  assert.equal(Object.hasOwn(long[0], "providerResponse"), false);
  const unconsented = projectPublicReviews([{ ...base, sharePublicly: false, providerResponse: "Hidden.", providerResponseAt: NOW + 1 }]);
  assert.equal(unconsented.length, 0);
});

test("targeted service-request and standalone contact validators reject malformed or unauthorized data", () => {
  assert.equal(normalizeProviderContactMessage("  Hello\r\nthere  "), "Hello\nthere");
  assert.equal(normalizeProviderContactMessage("  \n  "), null);
  assert.equal(normalizeProviderContactMessage("x".repeat(1_501)), null);
  assert.equal(normalizeProviderContactMessage("hello\u0000world"), null);
  assert.equal(validPublicProviderUid("worker_uid-2"), true);
  assert.equal(validPublicProviderUid("../users/other"), false);
  assert.equal(publicContactParticipantsMatch({
    requesterUid: "resident-1",
    providerUid: "worker-1",
    participantUids: ["resident-1", "worker-1"],
  }, "worker-1"), true);
  assert.equal(publicContactParticipantsMatch({
    requesterUid: "resident-1",
    providerUid: "worker-1",
    participantUids: ["resident-1", "worker-2"],
  }, "worker-1"), false);
  assert.equal(publicServiceRequestStatus("ACKNOWLEDGED"), "ACKNOWLEDGED");
  assert.equal(publicServiceRequestStatus("OPEN"), null);
});

test("callable wiring protects owner drafts, bounded public reads, review reporting and required indexes", () => {
  const index = fs.readFileSync(path.join(ROOT, "functions/src/index.ts"), "utf8");
  const rules = fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
  const indexes = JSON.parse(fs.readFileSync(path.join(ROOT, "firestore.indexes.json"), "utf8"));

  assert.match(index, /export const getMyPublicProviderProfile = functions\.runWith\(callable\(\)\)\.https\.onCall\(rateLimited\("getMyPublicProviderProfile"/);
  assert.match(index, /export const publishMyPublicProviderProfile = functions\.runWith\(callable\(\)\)\.https\.onCall\(rateLimited\(/);
  assert.match(index, /getMyPublicProviderProfile[\s\S]*?initialRole[\s\S]*?"WORKER"/);
  assert.match(index, /parsePublishedProviderProfile\(data, true\)/, "owner-only parser must accept an unpublished saved draft");
  assert.match(index, /export const getPublicProviderDirectory = functions\.runWith\(callable\(\)\)\.https\.onCall\(rateLimited\(/);
  assert.match(index, /export const getPublicProviderProfile = functions\.runWith\(callable\(\)\)\.https\.onCall\(rateLimited\(/);
  assert.match(index, /orderBy\(admin\.firestore\.FieldPath\.documentId\(\)\)[\s\S]*?\.limit\(pageSize\)/);
  assert.match(index, /startAfter\(cursor\)\.limit\(pageSize\)/);
  assert.match(index, /isPublicProviderEligible\(/);
  assert.match(index, /getPublicProviderProfile[\s\S]*?\.limit\(500\)/);
  assert.match(index, /projectPublicReviews\(/);
  assert.match(index, /const shareReviewPublicly = data\?\.sharePublicly === true/);
  assert.match(index, /const sharePublicly = shareReviewPublicly && decision\.review\.length > 0/);
  assert.match(index, /account_deletion_locks/);
  assert.match(index, /async function unavailablePublicProviderAccounts\(uids: readonly string\[\]\)/);
  assert.match(index, /getMyPublicProviderContactThreads[\s\S]*?unavailable\.has\(row\.requesterUid\)[\s\S]*?unavailable\.has\(row\.providerUid\)/,
    "the callable inbox must hide a counterpart's thread during that account's purge");
  assert.match(index, /getMyPublicProviderServiceRequests[\s\S]*?unavailable\.has\(row\.requesterUid\)[\s\S]*?unavailable\.has\(row\.providerUid\)/,
    "the callable request inbox must hide records involving an account being erased");
  assert.match(index, /assertPublicProviderAccountsAvailableInTransaction\(transaction, \[uid\]\)/,
    "profile publication and erasure fence must contend transactionally");
  assert.match(index, /assertPublicProviderAccountsAvailableInTransaction\(transaction, \[requesterUid, providerUid\]\)/,
    "new requests must verify both participants' account fences in their write transaction");
  assert.match(index, /await assertPublicProviderAccountsAvailableInTransaction\(transaction, \[requesterUid, providerUid\]\)/,
    "messages must be fenced atomically with account erasure");
  assert.match(index, /visible: doc\.get\("visibility"\) === undefined \|\| doc\.get\("visibility"\) === null \|\| doc\.get\("visibility"\) === "VISIBLE"/);
  assert.match(index, /export const reportReview = functions\.runWith\(callable\(\)\)\.https\.onCall\(rateLimited\("reportReview"/);
  assert.match(index, /export const respondToReview = functions\.runWith\(callable\(\)\)\.https\.onCall\(rateLimited\("respondToReview"/, "GAP-013: one provider response per review, rate-limited like reporting");
  assert.match(index, /respondToReview[\s\S]*?decideProviderReviewResponse\(/, "GAP-013: the response decision is the pure core, not inline ad-hoc checks");
  assert.match(index, /where\("publicReviewId", "==", requestedReviewId\)/);
  assert.match(index, /export const createPublicProviderServiceRequest = functions\.runWith\(callable\(\)\)\.https\.onCall\(rateLimited\(/);
  assert.match(index, /export const getMyPublicProviderServiceRequests = functions\.runWith\(callable\(\)\)\.https\.onCall\(rateLimited\(/);
  assert.match(index, /export const respondPublicProviderServiceRequest = functions\.runWith\(callable\(\)\)\.https\.onCall\(rateLimited\(/);
  assert.match(index, /await requireAgeEligible\(context, "public provider service request"\)/);
  assert.match(index, /public_provider_service_requests/);
  assert.match(index, /export const startPublicProviderContact = functions\.runWith\(callable\(\)\)\.https\.onCall\(rateLimited\(/);
  assert.match(index, /export const sendPublicProviderContactMessage = functions\.runWith\(callable\(\)\)\.https\.onCall\(rateLimited\(/);
  assert.match(index, /export const getMyPublicProviderContactThreads = functions\.runWith\(callable\(\)\)\.https\.onCall\(rateLimited\(/);
  assert.match(index, /transaction\.create\(messageRef, \{ authorUid: actorUid, body, createdAt: now \}\)/);
  assert.match(index, /loadPublicProvider\(providerUid, profileSnapshot\.data\(\), Date\.now\(\), null\)/);
  assert.match(index, /coarsePublicMapLocation\(currentPublicLocation\)/);
  assert.match(index, /setPublicProviderPhotoDownloadToken\(validated\.profile\.photoStoragePath, true\)/);
  assert.match(index, /pathsToRevoke\.add\(validated\.profile\.photoStoragePath\)/, "draft uploads are included in token revocation until consent");
  assert.match(index, /for \(const path of pathsToRevoke\)[\s\S]*?setPublicProviderPhotoDownloadToken\(path, false\)/);
  assert.match(index, /setPublicProviderPhotoDownloadToken\(validPreviousPhotoPath, false\)/, "replacement revokes the prior bearer URL");
  assert.match(index, /if \(!revoked\) throw new functions\.https\.HttpsError\("failed-precondition", "The profile photo could not be withdrawn/);
  const storageRules = fs.readFileSync(path.join(ROOT, "storage.rules"), "utf8");
  assert.match(storageRules, /match \/public_provider_photos\/\{userId\}\/\{photoName\}/);
  assert.match(storageRules, /allow create: if isOwner\(userId\)/);
  assert.ok(storageRules.includes("photoName.matches('^[A-Za-z0-9_-]{20,80}\\\\.(jpg|png|webp)$')"));
  assert.match(storageRules, /allow update: if false/);
  assert.match(storageRules, /publishPhoto == true/);
  assert.match(storageRules, /photoStoragePath == objectPath/);
  assert.match(rules, /match \/provider_directory\/\{providerUid\}[\s\S]{0,180}allow read, write: if false/);
  assert.match(rules, /match \/verified_provider_skills\/\{verificationId\}[\s\S]{0,180}allow read, write: if false/);
  assert.match(rules, /function isJobParticipant\(jobId\)[\s\S]{0,500}data\.assignedProviderUid == request\.auth\.uid/);
  assert.match(rules, /match \/messages\/\{messageId\}[\s\S]{0,1500}allow create: if[\s\S]{0,400}isJobParticipant\(jobId\)/);
  const mainScreen = fs.readFileSync(path.join(ROOT, "app/src/main/java/com/example/ui/screens/MainScreen.kt"), "utf8");
  const mapUi = fs.readFileSync(path.join(ROOT, "app/src/main/java/com/example/ui/components/InteractiveMapView.kt"), "utf8");
  const directoryUi = fs.readFileSync(path.join(ROOT, "app/src/main/java/com/example/ui/components/PublicProviderDirectoryUi.kt"), "utf8");
  const searchUi = fs.readFileSync(path.join(ROOT, "app/src/main/java/com/example/ui/components/SearchModal.kt"), "utf8");
  const requestDrawer = fs.readFileSync(path.join(ROOT, "app/src/main/java/com/example/ui/components/QuickRequestDrawer.kt"), "utf8");
  const reportUi = fs.readFileSync(path.join(ROOT, "app/src/main/java/com/example/ui/components/ReviewReportDialog.kt"), "utf8");
  const legacyProfile = fs.readFileSync(path.join(ROOT, "app/src/main/java/com/example/ui/components/ProviderDetailSheet.kt"), "utf8");
  assert.match(mainScreen, /submitPublicProviderServiceRequest\(provider\.uid, serviceId, message\)/);
  assert.match(mainScreen, /startPublicProviderContact/);
  assert.match(mainScreen, /publicProviders = publicDirectoryEntriesForMap/);
  assert.match(mainScreen, /selectedCategory = filterState\.category/);
  assert.match(directoryUi, /matchesCategory/);
  assert.match(searchUi, /matchesCategory/);
  assert.match(mapUi, /provider\.mapLocation/);
  assert.match(mapUi, /marker\.tag = provider\.uid/, "overlapping coarse-cell markers need stable uid identity");
  assert.match(mapUi, /selectedPublicProvider\.uid/);
  assert.doesNotMatch(mapUi, /it\.first\.id/, "directory entries are keyed by uid, not legacy Room ids");
  assert.doesNotMatch(mapUi, /providers\.mapNotNull \{ provider ->[\s\S]{0,180}publicProviderLocations\[/, "map pins must not be derived from local provider coordinates");
  assert.match(directoryUi, /onOpenInbox/);
  assert.match(requestDrawer, /public_provider_request_context_disclosure/);
  assert.doesNotMatch(requestDrawer, /providerUid\s*=/, "the generic marketplace request drawer must not claim provider targeting");
  assert.match(rules, /match \/public_provider_service_requests\/\{requestId\}[\s\S]{0,100}allow read, write: if false/);
  assert.match(rules, /match \/provider_contact_threads\/\{threadId\}[\s\S]{0,900}allow read: if isThreadParticipant\(\)/);
  assert.match(rules, /match \/messages\/\{messageId\}[\s\S]{0,1200}allow read: if canReadParentThread\(\)/);
  assert.match(rules, /get\('deletionStatus', ''\) != 'PURGING'/, "contacts under active erasure must be hidden while children are purged");
  assert.match(rules, /function accountCanUseProviderContact\(userId\)[\s\S]{0,300}accountDeletionLocked\(userId\)/);
  assert.match(rules, /match \/account_deletion_locks\/\{uid\}[\s\S]{0,100}allow read, write: if false/);
  assert.match(rules, /accountCanUseProviderContact\(resource\.data\.requesterUid\)/);
  assert.match(rules, /accountCanUseProviderContact\(get\(\/databases\/\$\(database\)\/documents\/provider_contact_threads\/\$\(threadId\)\)\.data\.providerUid\)/);
  const deletion = fs.readFileSync(path.join(ROOT, "functions/src/accountDeletion.ts"), "utf8");
  assert.match(deletion, /public_provider_service_requests/);
  assert.match(deletion, /verified_provider_skills/);
  assert.match(deletion, /public_provider_photos\/\$\{uid\}/);
  for (const reason of ["HARASSMENT_OR_THREAT", "HATE_SPEECH", "PERSONAL_INFORMATION", "SPAM_OR_ADVERTISING", "OFF_TOPIC"]) {
    assert.ok(reportUi.includes(`"${reason}"`), `review report UI reason ${reason} must be accepted by the server`);
  }
  assert.match(legacyProfile, /public_provider_cached_reviews_withheld/);
  assert.doesNotMatch(legacyProfile, /review\.review/, "legacy Room review text has no consent metadata and must not be public");

  const fields = (collection, wanted) => indexes.indexes.some((index) =>
    index.collectionGroup === collection && wanted.every((field) =>
      index.fields.some((candidate) => candidate.fieldPath === field)
    )
  );
  // The directory filter and job-summary queries no longer need their former redundant composites;
  // the live index guard checks actual query coverage and rejects unused declarations.
  assert.equal(fields("ratings", ["toUid", "createdAt"]), true);
  assert.equal(RATE_POLICIES.reportReview.limit <= 10, true);
  assert.equal(RATE_POLICIES.respondToReview.limit <= 10, true);
  assert.equal(RATE_POLICIES.getPublicProviderDirectory.limit, 12);
  assert.equal(RATE_POLICIES.getPublicProviderProfile.limit, 24);
  assert.equal(RATE_POLICIES.publishMyPublicProviderProfile.limit, 10);
  assert.equal(RATE_POLICIES.getMyPublicProviderProfile.limit, 30);
  assert.equal(RATE_POLICIES.createPublicProviderServiceRequest.limit, 10);
  assert.equal(RATE_POLICIES.getMyPublicProviderServiceRequests.limit, 30);
  assert.equal(RATE_POLICIES.respondPublicProviderServiceRequest.limit, 20);
  assert.equal(RATE_POLICIES.startPublicProviderContact.limit, 20);
  assert.equal(RATE_POLICIES.sendPublicProviderContactMessage.limit, 60);
  assert.equal(RATE_POLICIES.getMyPublicProviderContactThreads.limit, 30);
});
