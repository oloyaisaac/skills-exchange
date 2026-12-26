import test from "node:test";
import assert from "node:assert/strict";

import {
  acceptAgreement,
  agreementTotal,
  amendAgreement,
  amendmentHistory,
  bindingVersion,
  createAgreement,
  hashTerms,
  isBinding,
  outstandingAcceptances,
  validateTerms,
} from "../lib/jobAgreement.js";

const T0 = Date.parse("2026-03-01T09:00:00Z");
const DAY = 86_400_000;

const terms = (over = {}) => ({
  jobRef: "JOB-1",
  description: "Rewire a two-bedroom house",
  scopeOfWork: "Replace consumer unit and 6 sockets",
  servicePrice: 400_000,
  materialsCost: 50_000,
  additionalCharges: 0,
  jobLocation: "Kira, Wakiso",
  expectedStartDate: "2026-03-05",
  expectedCompletionDate: "2026-03-07",
  paymentAgreement: "Escrow on acceptance",
  cancellationPolicyRef: "CANCEL-STD-1",
  clientResponsibilities: "Provide access and power",
  providerResponsibilities: "Work to the Uganda electrical code",
  completionRequirements: "Photos of each circuit plus client confirmation",
  safetyConditions: "Isolate supply before work",
  disputeProcessRef: "DISPUTE-STD-1",
  ...over,
});

const parties = [
  { uid: "client-1", role: "client" },
  { uid: "worker-1", role: "provider" },
];

const v1 = () => createAgreement({ agreementRef: "AGR-1", terms: terms(), createdBy: "client-1", createdAt: T0 });

test("the total is the sum of its three visible lines", () => {
  assert.equal(agreementTotal(terms()), 450_000);
});

test("version 1 records all seventeen required items and a content hash", () => {
  const a = v1();
  assert.equal(a.version, 1);
  assert.equal(a.contentHash, hashTerms(terms()));
  assert.equal(Object.keys(a.terms).length, 16);
  assert.equal(a.supersedes, undefined);
});

test("the hash is stable across key order", () => {
  const reordered = Object.fromEntries(Object.entries(terms()).reverse());
  assert.equal(hashTerms(terms()), hashTerms(reordered));
});

test("changing any term changes the hash", () => {
  assert.notEqual(hashTerms(terms()), hashTerms(terms({ servicePrice: 400_001 })));
});

test("a missing required string is refused", () => {
  assert.throws(() => validateTerms(terms({ scopeOfWork: "  " })), /scopeOfWork is required/);
});

test("money must be whole non-negative UGX", () => {
  assert.throws(() => validateTerms(terms({ servicePrice: 400_000.5 })), /whole number of UGX/);
  assert.throws(() => validateTerms(terms({ materialsCost: -1 })), /whole number of UGX/);
  assert.throws(() => validateTerms(terms({ servicePrice: Number.MAX_SAFE_INTEGER, materialsCost: 1, additionalCharges: 0 })), /safe whole UGX/);
  assert.throws(() => validateTerms(terms({ servicePrice: Number.MAX_SAFE_INTEGER - 1, materialsCost: 1, additionalCharges: 1 })), /safe whole UGX/);
  assert.doesNotThrow(() => validateTerms(terms({ servicePrice: Number.MAX_SAFE_INTEGER - 1, materialsCost: 1, additionalCharges: 0 })));
});

test("a zero service price is refused", () => {
  assert.throws(() => validateTerms(terms({ servicePrice: 0 })), /greater than zero/);
});

test("completion cannot precede start", () => {
  assert.throws(
    () => validateTerms(terms({ expectedStartDate: "2026-03-07", expectedCompletionDate: "2026-03-05" })),
    /cannot precede/,
  );
});

test("both parties accepting the same version makes it binding", () => {
  const a = v1();
  const acc = [
    acceptAgreement({ version: a, parties, actorUid: "client-1", acceptedAt: T0 + DAY }),
    acceptAgreement({ version: a, parties, actorUid: "worker-1", acceptedAt: T0 + DAY }),
  ];
  assert.equal(isBinding(a, acc, parties), true);
  assert.deepEqual(outstandingAcceptances(a, acc, parties), []);
});

test("one party's acceptance alone does not bind", () => {
  const a = v1();
  const acc = [acceptAgreement({ version: a, parties, actorUid: "client-1", acceptedAt: T0 + DAY })];
  assert.equal(isBinding(a, acc, parties), false);
  assert.deepEqual(outstandingAcceptances(a, acc, parties).map((p) => p.uid), ["worker-1"]);
});

test("a non-party cannot accept", () => {
  const a = v1();
  assert.throws(
    () => acceptAgreement({ version: a, parties, actorUid: "stranger", acceptedAt: T0 + DAY }),
    /only a party/,
  );
});

test("an agreement cannot be accepted before it exists", () => {
  const a = v1();
  assert.throws(
    () => acceptAgreement({ version: a, parties, actorUid: "client-1", acceptedAt: T0 - DAY }),
    /before it was created/,
  );
});

test("an amendment creates a new version and never mutates the original", () => {
  const a = v1();
  const v2 = amendAgreement({
    prior: a,
    latest: a,
    terms: terms({ servicePrice: 480_000 }),
    reason: "additional circuit found",
    createdBy: "worker-1",
    createdAt: T0 + 2 * DAY,
  });

  assert.equal(v2.version, 2);
  assert.equal(v1().terms.servicePrice, 400_000, "original terms must be untouched");
  assert.equal(a.terms.servicePrice, 400_000);
  assert.deepEqual(v2.supersedes, { version: 1, contentHash: a.contentHash });
  assert.equal(v2.reason, "additional circuit found");
  assert.notEqual(v2.contentHash, a.contentHash);
});

test("an amendment requires a reason", () => {
  const a = v1();
  assert.throws(
    () => amendAgreement({ prior: a, latest: a, terms: terms({ servicePrice: 1 }), reason: " ", createdBy: "x", createdAt: T0 }),
    /requires a reason/,
  );
});

test("an amendment with identical terms is refused", () => {
  const a = v1();
  assert.throws(
    () => amendAgreement({ prior: a, latest: a, terms: terms(), reason: "no-op", createdBy: "x", createdAt: T0 }),
    /identical to the current version/,
  );
});

test("a stale amendment is refused, closing the concurrent-edit race", () => {
  const a = v1();
  const v2 = amendAgreement({ prior: a, latest: a, terms: terms({ servicePrice: 420_000 }), reason: "r1", createdBy: "client-1", createdAt: T0 + DAY });
  // A second editor still believes v1 is current.
  assert.throws(
    () => amendAgreement({ prior: a, latest: v2, terms: terms({ servicePrice: 430_000 }), reason: "r2", createdBy: "worker-1", createdAt: T0 + DAY }),
    /stale amendment/,
  );
});

test("an amendment cannot cross agreements", () => {
  const a = v1();
  const other = createAgreement({ agreementRef: "AGR-2", terms: terms({ jobRef: "JOB-2" }), createdBy: "client-1", createdAt: T0 });
  assert.throws(
    () => amendAgreement({ prior: a, latest: other, terms: terms({ servicePrice: 1 }), reason: "r", createdBy: "x", createdAt: T0 }),
    /across agreements/,
  );
});

test("acceptances of v1 do not bind v2", () => {
  const a = v1();
  const acc = [
    acceptAgreement({ version: a, parties, actorUid: "client-1", acceptedAt: T0 + DAY }),
    acceptAgreement({ version: a, parties, actorUid: "worker-1", acceptedAt: T0 + DAY }),
  ];
  const v2 = amendAgreement({ prior: a, latest: a, terms: terms({ servicePrice: 500_000 }), reason: "more work", createdBy: "worker-1", createdAt: T0 + 2 * DAY });
  assert.equal(isBinding(v2, acc, parties), false);
  assert.deepEqual(outstandingAcceptances(v2, acc, parties).map((p) => p.uid).sort(), ["client-1", "worker-1"]);
});

test("the binding version is the highest version both accepted", () => {
  const a = v1();
  const v2 = amendAgreement({ prior: a, latest: a, terms: terms({ servicePrice: 500_000 }), reason: "more work", createdBy: "worker-1", createdAt: T0 + 2 * DAY });
  const acc = [
    acceptAgreement({ version: a, parties, actorUid: "client-1", acceptedAt: T0 + DAY }),
    acceptAgreement({ version: a, parties, actorUid: "worker-1", acceptedAt: T0 + DAY }),
    acceptAgreement({ version: v2, parties, actorUid: "client-1", acceptedAt: T0 + 3 * DAY }),
  ];
  assert.equal(bindingVersion([a, v2], acc, parties).version, 1);
});

test("a tampered hash on an acceptance does not count", () => {
  const a = v1();
  const good = acceptAgreement({ version: a, parties, actorUid: "client-1", acceptedAt: T0 + DAY });
  const forged = { ...good, uid: "worker-1", contentHash: "c".repeat(64) };
  assert.equal(isBinding(a, [good, forged], parties), false);
});

test("the amendment history is newest first and keeps every version", () => {
  const a = v1();
  const v2 = amendAgreement({ prior: a, latest: a, terms: terms({ servicePrice: 450_000 }), reason: "r", createdBy: "x", createdAt: T0 + DAY });
  const v3 = amendAgreement({ prior: v2, latest: v2, terms: terms({ servicePrice: 460_000 }), reason: "r2", createdBy: "x", createdAt: T0 + 2 * DAY });
  const history = amendmentHistory([a, v2, v3]);
  assert.deepEqual(history.map((v) => v.version), [3, 2, 1]);
  // Every earlier version is still downloadable.
  assert.equal(history[2].terms.servicePrice, 400_000);
});
