import test from "node:test";
import assert from "node:assert/strict";

import {
  OPTIONAL_PURPOSES,
  consentHistory,
  currentDocuments,
  optionalConsentState,
  outstandingDocuments,
  recordAcceptance,
  requiredSatisfied,
  withdrawConsent,
} from "../lib/consentLedger.js";

const H1 = "a".repeat(64);
const H2 = "b".repeat(64);
const T0 = Date.parse("2026-03-01T09:00:00Z");
const DAY = 86_400_000;

const termsV1 = {
  documentType: "terms",
  version: "1.0",
  effectiveFrom: "2026-01-01",
  contentHash: H1,
};
const privacyV1 = {
  documentType: "privacy_notice",
  version: "1.0",
  effectiveFrom: "2026-01-01",
  contentHash: H1,
};
const catalogueV1 = [termsV1, privacyV1];

const accept = (doc, extra = {}) =>
  recordAcceptance({
    uid: "user-1",
    document: doc,
    purpose: "service_delivery",
    method: "explicit_checkbox",
    recordedAt: T0,
    ...extra,
  });

test("a required acceptance records all six fields §7 demands", () => {
  const r = accept(termsV1);
  assert.equal(r.uid, "user-1");
  assert.equal(r.documentType, "terms");
  assert.equal(r.documentVersion, "1.0");
  assert.equal(r.accepted, true);
  assert.equal(r.recordedAt, T0);
  assert.equal(r.purpose, "service_delivery");
  assert.equal(r.method, "explicit_checkbox");
  assert.equal(r.contentHash, H1);
});

test("an acceptance before the document takes effect is refused", () => {
  assert.throws(
    () => recordAcceptance({ uid: "u", document: termsV1, purpose: "service_delivery", method: "explicit_checkbox", recordedAt: Date.parse("2025-12-31T00:00:00Z") }),
    /before its effective date/,
  );
});

test("an acceptance without a content hash is refused", () => {
  assert.throws(() => accept({ ...termsV1, contentHash: "not-a-hash" }), /SHA-256/);
});

test("an acceptance without a version is refused", () => {
  assert.throws(() => accept({ ...termsV1, version: "  " }), /version is required/);
});

test("an unknown purpose is refused", () => {
  assert.throws(() => accept(termsV1, { purpose: "whatever" }), /unknown consent purpose/);
});

test("an unknown acceptance method is refused", () => {
  assert.throws(() => accept(termsV1, { method: "auto" }), /unknown acceptance method/);
});

test("required consent is unsatisfied until both documents are accepted", () => {
  const onlyTerms = [accept(termsV1)];
  assert.equal(requiredSatisfied(catalogueV1, onlyTerms, "user-1"), false);
  const both = [accept(termsV1), accept(privacyV1)];
  assert.equal(requiredSatisfied(catalogueV1, both, "user-1"), true);
});

test("marketing consent is never required to use the service", () => {
  // Accept the two required documents and decline every optional purpose.
  const records = [
    accept(termsV1),
    accept(privacyV1),
    withdrawConsent(
      recordAcceptance({ uid: "user-1", document: privacyV1, purpose: "marketing", method: "explicit_checkbox", recordedAt: T0 }),
      { withdrawnAt: T0 + DAY, reason: "no thanks" },
    ),
  ];
  assert.equal(requiredSatisfied(catalogueV1, records, "user-1"), true);
});

test("optional consent is separate: granting it does not satisfy a required document", () => {
  const marketingOnly = [
    recordAcceptance({ uid: "user-1", document: termsV1, purpose: "marketing", method: "explicit_checkbox", recordedAt: T0 }),
  ];
  assert.equal(requiredSatisfied(catalogueV1, marketingOnly, "user-1"), false);
});

test("publishing a new version makes the old acceptance stale", () => {
  const bothV1 = [accept(termsV1), accept(privacyV1)];
  assert.equal(requiredSatisfied(catalogueV1, bothV1, "user-1"), true);

  const termsV2 = { ...termsV1, version: "2.0", effectiveFrom: "2026-06-01", contentHash: H2 };
  const catalogueV2 = [termsV2, privacyV1];
  assert.equal(requiredSatisfied(catalogueV2, bothV1, "user-1"), false);

  const outstanding = outstandingDocuments(catalogueV2, bothV1, "user-1");
  assert.equal(outstanding.length, 1);
  assert.equal(outstanding[0].version, "2.0");
});

test("a superseded document is not outstanding", () => {
  const superseded = { ...termsV1, supersededOn: "2026-06-01" };
  const catalogue = [superseded, privacyV1];
  assert.deepEqual(currentDocuments(catalogue).map((d) => d.documentType), ["privacy_notice"]);
  const records = [accept(privacyV1)];
  assert.equal(requiredSatisfied(catalogue, records, "user-1"), true);
});

test("a job agreement is never a precondition of using the marketplace", () => {
  const agreement = {
    documentType: "job_agreement",
    version: "1.0",
    effectiveFrom: "2026-01-01",
    contentHash: H1,
  };
  assert.equal(requiredSatisfied([...catalogueV1, agreement], [accept(termsV1), accept(privacyV1)], "user-1"), true);
});

test("withdrawal is recorded and inverts the state", () => {
  const r = accept(termsV1);
  const w = withdrawConsent(r, { withdrawnAt: T0 + DAY, reason: "changed my mind" });
  assert.equal(w.accepted, false);
  assert.equal(w.withdrawnAt, T0 + DAY);
  assert.equal(w.withdrawalReason, "changed my mind");
  // The original acceptance is still legible in history: withdrawal is an event, not an erase.
  assert.equal(w.recordedAt, T0);
});

test("a withdrawn required consent stops satisfying the gate", () => {
  const records = [
    withdrawConsent(accept(termsV1), { withdrawnAt: T0 + DAY, reason: "x" }),
    accept(privacyV1),
  ];
  assert.equal(requiredSatisfied(catalogueV1, records, "user-1"), false);
});

test("withdrawing twice is refused", () => {
  const w = withdrawConsent(accept(termsV1), { withdrawnAt: T0 + DAY, reason: "x" });
  assert.throws(() => withdrawConsent(w, { withdrawnAt: T0 + 2 * DAY, reason: "y" }), /already withdrawn/);
});

test("a withdrawal needs a reason and cannot precede the acceptance", () => {
  const r = accept(termsV1);
  assert.throws(() => withdrawConsent(r, { withdrawnAt: T0 + DAY, reason: "  " }), /reason is required/);
  assert.throws(() => withdrawConsent(r, { withdrawnAt: T0 - DAY, reason: "x" }), /before it was given/);
});

test("consent state separates granted, withdrawn and never-asked", () => {
  const records = [
    recordAcceptance({ uid: "user-1", document: privacyV1, purpose: "marketing", method: "explicit_checkbox", recordedAt: T0 }),
    withdrawConsent(
      recordAcceptance({ uid: "user-1", document: privacyV1, purpose: "promotional", method: "explicit_checkbox", recordedAt: T0 }),
      { withdrawnAt: T0 + DAY, reason: "x" },
    ),
  ];
  const state = optionalConsentState(records, "user-1");
  assert.deepEqual(state.granted, ["marketing"]);
  assert.deepEqual(state.withdrawn, ["promotional"]);
  assert.deepEqual(state.neverAsked, ["research"]);
  assert.equal(state.granted.length + state.withdrawn.length + state.neverAsked.length, OPTIONAL_PURPOSES.length);
});

test("the history is newest-first and scoped to the user", () => {
  const records = [
    recordAcceptance({ uid: "user-1", document: privacyV1, purpose: "marketing", method: "explicit_checkbox", recordedAt: T0 }),
    recordAcceptance({ uid: "user-1", document: termsV1, purpose: "service_delivery", method: "explicit_checkbox", recordedAt: T0 + DAY }),
    recordAcceptance({ uid: "user-2", document: termsV1, purpose: "service_delivery", method: "explicit_checkbox", recordedAt: T0 }),
  ];
  const h = consentHistory(records, "user-1");
  assert.equal(h.length, 2);
  assert.equal(h[0].recordedAt, T0 + DAY);
});

test("another user's acceptance does not satisfy your gate", () => {
  const records = [accept(termsV1, { uid: "user-2" }), accept(privacyV1, { uid: "user-2" })];
  assert.equal(requiredSatisfied(catalogueV1, records, "user-1"), false);
});
