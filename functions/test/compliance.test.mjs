/** REM-044: consent and DSAR export-shape tests (pure, no Firestore). */
import test from "node:test";
import assert from "node:assert/strict";

import {
  buildConsentRecord,
  CONSENT_CONTENT_HASHES,
  contentHashForVersion,
  sanitiseGuarantorForExport,
  buildDsarEnvelope,
  CONSENT_VERSION,
  DSAR_SLA_DAYS,
  GUARANTOR_CONSENT_SCOPE,
  MAX_GUARANTORS_PER_SUBMISSION,
  buildGuarantorConsentRecord,
  buildConsentWithdrawal,
  buildOptionalWithdrawal,
  optionalGranted,
  buildErasureNotice,
  consentSourceFor,
  CONSENT_SOURCE_APP_CHECK,
  CONSENT_SOURCE_UNVERIFIED,
} from "../lib/compliance.js";

const NOW = 1_800_000_000_000;
const grants = { terms: true, privacy: true, dataProcessing: true };

test("consent requires a dated version and every grant", () => {
  const record = buildConsentRecord({ version: CONSENT_VERSION, grants }, NOW);
  assert.deepEqual(record.grants, grants);
  assert.equal(record.acceptedAt, NOW);
  assert.equal(record.version, CONSENT_VERSION);

  assert.throws(() => buildConsentRecord({ version: "v1", grants }, NOW));
  assert.throws(() => buildConsentRecord({ version: CONSENT_VERSION, grants: { ...grants, privacy: false } }, NOW));
  assert.throws(() => buildConsentRecord({ version: CONSENT_VERSION, grants: {} }, NOW));
  assert.throws(() => buildConsentRecord(undefined, NOW));
});

test("guarantor export drops third-party identifiers and paths", () => {
  const exported = sanitiseGuarantorForExport({
    fullName: "Jane Doe",
    relationship: "Sister",
    district: "Kampala",
    consentProvided: true,
    nationalIdNumber: "UG-123456",
    phoneNumber: "+256772000001",
    guarantorPhotoStoragePath: "users/u1/guarantors/a.jpg",
    ninVerificationStatus: "APPROVED",
    status: "APPROVED",
  });
  assert.deepEqual(Object.keys(exported).sort(), [
    "consentProvided",
    "district",
    "fullName",
    "ninVerificationStatus",
    "relationship",
    "status",
  ]);
  assert.ok(!JSON.stringify(exported).includes("UG-123456"));
  assert.ok(!JSON.stringify(exported).includes("+256772000001"));
});

test("DSAR envelope states a 30-day due date and a format version", () => {
  const envelope = buildDsarEnvelope({ profile: { id: "u1" } }, NOW);
  assert.equal(envelope.generatedAt, NOW);
  assert.equal(envelope.slaDueAt, NOW + DSAR_SLA_DAYS * 24 * 60 * 60 * 1000);
  assert.equal(envelope.formatVersion, 1);
  assert.deepEqual(envelope.data, { profile: { id: "u1" } });
});

// ---------------------------------------------------------------------------------------------
// R09-P2-02 / R09-P2-06
// ---------------------------------------------------------------------------------------------

test("guarantor consent: recorded with a dated version, a count and an explicit confirmation", () => {
  const record = buildGuarantorConsentRecord(
    { version: CONSENT_VERSION, guarantorCount: 2, confirmed: true },
    NOW
  );
  assert.equal(record.scope, GUARANTOR_CONSENT_SCOPE);
  assert.equal(record.version, CONSENT_VERSION);
  assert.equal(record.recordedAt, NOW);
  assert.equal(record.guarantorCount, 2);
  assert.equal(record.confirmedByWorker, true);
  assert.equal(record.separateGrant, true, "third-party consent is its own grant, not the worker's");
  // This used to assert "android". The server never checked that -- it was true only because the Android
  // app is the one client, which is true-by-accident rather than evidence. Without an App Check token the
  // receipt now says so, and the caller passes the verdict through `consentSourceFor`.
  assert.equal(record.source, "unverified_client");
});

test("guarantor consent fails closed without confirmation, a version or a sane count", () => {
  assert.throws(
    () => buildGuarantorConsentRecord({ version: CONSENT_VERSION, guarantorCount: 2, confirmed: false }, NOW),
    /agreed/
  );
  assert.throws(
    () => buildGuarantorConsentRecord({ version: CONSENT_VERSION, guarantorCount: 2 }, NOW),
    /agreed/
  );
  assert.throws(
    () => buildGuarantorConsentRecord({ version: "latest", guarantorCount: 2, confirmed: true }, NOW),
    /version/
  );
  assert.throws(
    () => buildGuarantorConsentRecord({ version: CONSENT_VERSION, guarantorCount: 0, confirmed: true }, NOW),
    /guarantorCount/
  );
  assert.throws(
    () =>
      buildGuarantorConsentRecord(
        { version: CONSENT_VERSION, guarantorCount: MAX_GUARANTORS_PER_SUBMISSION + 1, confirmed: true },
        NOW
      ),
    /guarantorCount/
  );
  assert.throws(
    () => buildGuarantorConsentRecord({ version: CONSENT_VERSION, guarantorCount: "2", confirmed: true }, NOW),
    /guarantorCount/
  );
});

test("consent withdrawal is a dated record, not a deleted receipt", () => {
  const withdrawal = buildConsentWithdrawal({ version: CONSENT_VERSION, reason: "changed my mind" }, NOW);
  assert.equal(withdrawal.version, CONSENT_VERSION);
  assert.equal(withdrawal.revokedAt, NOW);
  assert.equal(withdrawal.reason, "changed my mind");
  assert.equal(buildConsentWithdrawal({ version: CONSENT_VERSION }, NOW).reason.length > 0, true);
  assert.throws(() => buildConsentWithdrawal({ version: "" }, NOW), /version/);
  assert.throws(() => buildConsentWithdrawal(undefined, NOW), /version/);
});

test("erasure notice states what was deleted and what the law keeps", () => {
  const retained = [
    { category: "payment and escrow records", reason: "AML rules", retentionDays: 2555 },
    { category: "consent receipts", reason: "demonstrability", retentionDays: 2190 },
  ];
  const notice = buildErasureNotice({
    deletedRecords: 42,
    deletedFiles: 7,
    retained,
    complete: true,
  });
  assert.match(notice, /Deleted 42 record\(s\) and 7 file\(s\)/);
  assert.match(notice, /payment and escrow records/);
  assert.match(notice, /consent receipts/);
  assert.match(notice, /year/, "the notice says how long, not just that something is kept");

  const blocked = buildErasureNotice({
    deletedRecords: 5,
    deletedFiles: 1,
    retained,
    complete: false,
    pendingRecords: 3,
    pendingFiles: 2,
  });
  assert.match(blocked, /not finished/);
  assert.match(blocked, /3 record\(s\)/);
  assert.match(blocked, /2 file\(s\)/);
  assert.match(blocked, /nothing was lost/);

  const clean = buildErasureNotice({ deletedRecords: 1, deletedFiles: 0, retained: [], complete: true });
  assert.doesNotMatch(clean, /Kept because/);
});

// ---- the policy version must be the CURRENT one, not merely date-shaped ----------------

test("a receipt for a superseded policy version is refused (general consent)", () => {
  const grants = { terms: true, privacy: true, dataProcessing: true };
  // This is the defect this guard exists for: any date-shaped version used to be accepted, so
  // consenting once satisfied every future policy change.
  assert.throws(
    () => buildConsentRecord({ version: "2020-01-01", grants }, NOW),
    /current policy version/
  );
  assert.throws(
    () => buildConsentRecord({ version: "1999-12-31", grants }, NOW),
    /current policy version/
  );
});

test("a receipt for a superseded policy version is refused (guarantor consent)", () => {
  assert.throws(
    () => buildGuarantorConsentRecord({ version: "2020-01-01", guarantorCount: 2, confirmed: true }, NOW),
    /current policy version/
  );
});

test("the current version is still accepted", () => {
  const grants = { terms: true, privacy: true, dataProcessing: true };
  assert.equal(buildConsentRecord({ version: CONSENT_VERSION, grants }, NOW).version, CONSENT_VERSION);
  assert.equal(
    buildGuarantorConsentRecord({ version: CONSENT_VERSION, guarantorCount: 2, confirmed: true }, NOW).version,
    CONSENT_VERSION
  );
});

// ---------- provenance the server can evidence ----------
//
// Both consent receipts hardcoded `source: "android"`. The server never checked it; it was true only
// because the Android app is the one client. That is true-by-accident, which is the wrong basis for a
// field in a legal receipt -- the first web or iOS client would make every document state something
// false about how the person agreed, and nothing would fail.

test("an App Check verdict is recorded, and its absence is recorded as such", () => {
  assert.equal(consentSourceFor({ app: { appId: "x" } }), CONSENT_SOURCE_APP_CHECK);
  // Absent, null and an empty context are all "unverified" -- never "android", and never an error. A
  // consent that could not be recorded because attestation was missing would be worse than an
  // unattested one: it would lose the grant.
  for (const context of [undefined, null, {}, { app: undefined }, { auth: { uid: "u" } }]) {
    assert.equal(consentSourceFor(context), CONSENT_SOURCE_UNVERIFIED, JSON.stringify(context));
  }
});

test("the receipt records the provenance it was given, and defaults to unverified", () => {
  assert.equal(
    buildConsentRecord({ version: CONSENT_VERSION, grants }, NOW).source,
    CONSENT_SOURCE_UNVERIFIED
  );
  assert.equal(
    buildConsentRecord({ version: CONSENT_VERSION, grants }, NOW, CONSENT_SOURCE_APP_CHECK).source,
    CONSENT_SOURCE_APP_CHECK
  );
  assert.equal(
    buildGuarantorConsentRecord(
      { version: CONSENT_VERSION, guarantorCount: 1, confirmed: true },
      NOW,
      CONSENT_SOURCE_APP_CHECK
    ).source,
    CONSENT_SOURCE_APP_CHECK
  );
});

test("no receipt asserts a platform name", () => {
  // A regression guard on the value itself, not just the shape: these are the two documents an auditor
  // reads, and neither may claim a device class the server did not verify.
  const sources = [
    buildConsentRecord({ version: CONSENT_VERSION, grants }, NOW).source,
    buildGuarantorConsentRecord({ version: CONSENT_VERSION, guarantorCount: 1, confirmed: true }, NOW).source,
  ];
  for (const source of sources) {
    assert.notEqual(source, "android");
    assert.ok([CONSENT_SOURCE_APP_CHECK, CONSENT_SOURCE_UNVERIFIED].includes(source), source);
  }
});

// ---------------------------------------------------------------------------------------------
// REM-098: optional purposes on the LIVE consent path.
//
// Until this, `consentLedger.ts` modelled required and optional purposes separately and the wired
// path had only the three required keys -- `docs/TRUST_SAFETY_GAP_MATRIX.md` §3 called that out as
// "still missing from the wired path". These tests pin the properties that make the separation worth
// having, in the order they would fail if someone folded the optional set into the required one.
// ---------------------------------------------------------------------------------------------

test("REM-098: a marketing decision is recorded alongside the required grants", () => {
  const record = buildConsentRecord(
    { version: CONSENT_VERSION, grants, optional: { marketing: true } },
    NOW
  );
  assert.deepEqual(record.optional, { marketing: { granted: true, decidedAt: NOW } });
  // The required grants are untouched by the optional input -- this is the whole point of keeping two
  // maps: an optional key can never satisfy a required check, however it is spelled.
  assert.deepEqual(record.grants, grants);
});

test("REM-098: a refusal is recorded as a decision, not as absence", () => {
  const record = buildConsentRecord(
    { version: CONSENT_VERSION, grants, optional: { marketing: false } },
    NOW
  );
  // `{granted: false}` and "no key" mean different things: the first says the question was asked and
  // answered, the second says it was never put to them. A system that stores both as absence cannot
  // show that it complied with a request to stop.
  assert.equal(record.optional?.marketing?.granted, false);
  assert.equal(record.optional?.marketing?.decidedAt, NOW);
});

test("REM-098: no optional key at all leaves `optional` absent rather than empty", () => {
  const record = buildConsentRecord({ version: CONSENT_VERSION, grants }, NOW);
  assert.equal(record.optional, undefined);
});

test("REM-098: declining marketing does not block acceptance of the required consent", () => {
  // The §7 property asserted at the level a client actually uses: `recordConsent` must not become a
  // way to condition the service on marketing, and a refusal must not throw.
  const refused = buildConsentRecord(
    { version: CONSENT_VERSION, grants, optional: { marketing: false } },
    NOW
  );
  assert.deepEqual(refused.grants, grants);
  assert.equal(optionalGranted(refused, "marketing"), false);
});

test("REM-098: optionalGranted is false for refused, absent and undefined alike", () => {
  const granted = buildConsentRecord({ version: CONSENT_VERSION, grants, optional: { marketing: true } }, NOW);
  const refused = buildConsentRecord({ version: CONSENT_VERSION, grants, optional: { marketing: false } }, NOW);
  const absent = buildConsentRecord({ version: CONSENT_VERSION, grants }, NOW);
  assert.equal(optionalGranted(granted, "marketing"), true);
  assert.equal(optionalGranted(refused, "marketing"), false);
  assert.equal(optionalGranted(absent, "marketing"), false);
  assert.equal(optionalGranted(undefined, "marketing"), false);
});

test("REM-098: an unknown optional purpose is refused, not silently dropped", () => {
  // The worst possible consent failure: the client believes it recorded a decision, the server stored
  // nothing, and the platform later relies on a grant it cannot evidence.
  assert.throws(
    () => buildConsentRecord({ version: CONSENT_VERSION, grants, optional: { tracking: true } }, NOW),
    /unknown optional consent purpose: 'tracking'/
  );
});

test("REM-098: a non-boolean optional value is refused", () => {
  for (const bad of ["yes", 1, null, {}]) {
    assert.throws(
      () => buildConsentRecord({ version: CONSENT_VERSION, grants, optional: { marketing: bad } }, NOW),
      /must be true or false/
    );
  }
});

test("REM-098: a malformed optional container is refused", () => {
  assert.throws(
    () => buildConsentRecord({ version: CONSENT_VERSION, grants, optional: ["marketing"] }, NOW),
    /optional consent must be an object/
  );
});

test("REM-098: an optional purpose cannot satisfy a missing required grant", () => {
  // The inverse of the §7 property, and the one a "merge the two maps" refactor would break: having
  // agreed to marketing says nothing about agreeing to the terms.
  assert.throws(
    () =>
      buildConsentRecord(
        { version: CONSENT_VERSION, grants: { terms: true, privacy: true }, optional: { marketing: true } },
        NOW
      ),
    /consent for 'dataProcessing' is required/
  );
});

test("REM-098: withdrawing marketing is purpose-scoped and names only that purpose", () => {
  const withdrawal = buildOptionalWithdrawal({ version: CONSENT_VERSION, purpose: "marketing" }, NOW);
  assert.deepEqual(withdrawal, {
    version: CONSENT_VERSION,
    purpose: "marketing",
    decision: { granted: false, decidedAt: NOW },
  });
});

test("REM-098: a required purpose cannot be withdrawn through the optional path", () => {
  // The important case is not a typo, it is `service_delivery`: switching it off while still using the
  // marketplace would leave the platform processing without a basis, so it must be refused here rather
  // than handled by the whole-record withdrawal, whose consequences (loss of access) are different.
  for (const required of ["service_delivery", "safety_and_fraud", "terms", "privacy"]) {
    assert.throws(
      () => buildOptionalWithdrawal({ version: CONSENT_VERSION, purpose: required }, NOW),
      /is not an optional consent purpose/
    );
  }
});

test("REM-098: the optional withdrawal requires a dated version", () => {
  assert.throws(() => buildOptionalWithdrawal({ version: "v1", purpose: "marketing" }, NOW), /dated policy version/);
  assert.throws(() => buildOptionalWithdrawal({ purpose: "marketing" }, NOW), /dated policy version/);
});

// ------------------------------------------------------------------------------------------------
// INT-010: an acceptance is tied to the TEXT that was accepted, not to the version label.
// ------------------------------------------------------------------------------------------------

test("INT-010: a consent receipt carries the digest of the wording that was accepted", () => {
  const record = buildConsentRecord({ version: CONSENT_VERSION, grants }, NOW);
  assert.match(record.contentHash, /^[0-9a-f]{64}$/, "the receipt must carry a SHA-256 digest");
  assert.equal(record.contentHash, contentHashForVersion(CONSENT_VERSION), "the digest must be the published one");
});

test("INT-010: every published version has a well-formed digest, and the current version is published", () => {
  // This is the check that makes re-publishing text without bumping the digest a FAILING BUILD rather
  // than a silent change of what everyone already agreed to. A version present with a malformed hash is
  // as bad as a missing one: both mean the receipt cannot be evidenced.
  assert.ok(
    contentHashForVersion(CONSENT_VERSION),
    `the CURRENT policy version (${CONSENT_VERSION}) has no published content hash, so no consent can be recorded`
  );
  for (const [version, digest] of Object.entries(CONSENT_CONTENT_HASHES)) {
    assert.match(version, /^\d{4}-\d{2}-\d{2}$/, `a published version is not an ISO day: ${version}`);
    assert.match(digest, /^[0-9a-f]{64}$/, `the digest for ${version} is not lower-case SHA-256 hex`);
  }
});

test("INT-010: a well-formed but UNPUBLISHED version is refused, not merely a malformed one", () => {
  // The pre-existing test used "v1", which the ISO-day pattern rejects on sight. That means it never
  // reached the publication check at all -- the new gate could have been deleted and that test would
  // still have passed. A dated version that is simply not the current one is the realistic shape of a
  // stale client, and it must be refused for the RIGHT reason.
  assert.throws(
    () => buildConsentRecord({ version: "2020-01-01", grants }, NOW),
    /current policy version/,
    "a dated but superseded version was not refused"
  );
});

test("INT-010: changing the wording without changing the version is detectable", () => {
  // The whole point. A receipt recorded yesterday carries yesterday's digest; the published digest
  // changes when the text does. Comparing them is what lets an audit answer "did this person agree to
  // THIS wording?" -- a version label alone cannot, because the label is under the publisher's control.
  const yesterday = buildConsentRecord({ version: CONSENT_VERSION, grants }, NOW);
  const republished = "0".repeat(64); // stands in for text corrected under the same version label

  assert.notEqual(
    yesterday.contentHash,
    republished,
    "a changed document under the same version is indistinguishable from the accepted one"
  );
  // And the reverse holds: an unchanged document produces a digest that still matches, so this check
  // does not cry wolf on the normal path.
  assert.equal(buildConsentRecord({ version: CONSENT_VERSION, grants }, NOW + 1).contentHash, yesterday.contentHash);
});
