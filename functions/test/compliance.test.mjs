/** REM-044: consent and DSAR export-shape tests (pure, no Firestore). */
import test from "node:test";
import assert from "node:assert/strict";

import {
  buildConsentRecord,
  sanitiseGuarantorForExport,
  buildDsarEnvelope,
  CONSENT_VERSION,
  DSAR_SLA_DAYS,
  GUARANTOR_CONSENT_SCOPE,
  MAX_GUARANTORS_PER_SUBMISSION,
  buildGuarantorConsentRecord,
  buildConsentWithdrawal,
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
