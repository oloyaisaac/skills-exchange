import test from "node:test";
import assert from "node:assert/strict";

import {
  CRITICAL_COLLECTIONS,
  STALE_EXPORT_MS,
  assessRestore,
  restoreTargetIsSafe,
} from "../lib/restoreValidation.js";

const NOW = 1_700_000_000_000;

/** A restore that is complete and consistent, so each test can break exactly one thing. */
function expectation(over = {}) {
  return {
    exportedCounts: { users: 1000, jobs: 400, wallets: 300, worker_kyc: 120, admin_audit: 5000 },
    sampledIds: { users: ["u1", "u2", "u3"], jobs: ["j1", "j2"] },
    exportedAt: NOW - 2 * 3_600_000,
    ...over,
  };
}

function evidence(over = {}) {
  return {
    restoredCounts: { users: 1000, jobs: 400, wallets: 300, worker_kyc: 120, admin_audit: 5000 },
    restoredIds: { users: ["u1", "u2", "u3"], jobs: ["j1", "j2"] },
    integrity: { paymentsWithoutJob: 0, jobsWithoutOwner: 0, kycWithoutUser: 0, auditWithoutActor: 0 },
    indexes: { required: 21, built: 21 },
    rules: { deployed: true, matchesRepository: true },
    now: NOW,
    ...over,
  };
}

const codes = (verdict) => verdict.findings.map((finding) => finding.code);

// --- the happy path ------------------------------------------------------------------------------

test("a complete, consistent restore validates", () => {
  const verdict = assessRestore(expectation(), evidence());
  assert.equal(verdict.ok, true);
  assert.equal(verdict.verdict, "COMPLETE_AND_CONSISTENT");
  assert.deepEqual(verdict.findings, []);
});

test("validation NEVER claims the restore is authorised to replace production", () => {
  // The single most dangerous sentence this module could produce. A caller who reads only the summary must
  // not conclude that promotion is safe, because promotion is a separate written decision.
  const verdict = assessRestore(expectation(), evidence());
  assert.match(verdict.summary, /does not authorise promoting it over/i);
  assert.match(verdict.summary, /SCRATCH/i);
});

// --- missing and short collections ----------------------------------------------------------------

test("a missing critical collection blocks", () => {
  const counts = { ...evidence().restoredCounts };
  delete counts.wallets;
  const verdict = assessRestore(expectation(), evidence({ restoredCounts: counts }));
  assert.equal(verdict.ok, false);
  assert.ok(codes(verdict).includes("COLLECTION_MISSING"));
  assert.equal(verdict.findings.find((f) => f.code === "COLLECTION_MISSING").severity, "BLOCKING");
});

test("a missing non-critical collection warns but does not block", () => {
  const exp = expectation({ exportedCounts: { ...expectation().exportedCounts, reviews: 50 } });
  const counts = { ...evidence().restoredCounts };
  delete counts.reviews;
  const verdict = assessRestore(exp, evidence({ restoredCounts: counts }));
  assert.equal(verdict.ok, true);
  assert.equal(verdict.findings.find((f) => f.code === "COLLECTION_MISSING").severity, "WARNING");
});

test("a shortfall inside tolerance on a non-critical collection warns", () => {
  const exp = expectation({ exportedCounts: { ...expectation().exportedCounts, reviews: 1000 } });
  // 1% short
  const verdict = assessRestore(exp, evidence({ restoredCounts: { ...evidence().restoredCounts, reviews: 990 } }));
  assert.equal(verdict.ok, true);
  assert.ok(codes(verdict).includes("COUNT_SHORTFALL"));
  assert.equal(verdict.findings.find((f) => f.code === "COUNT_SHORTFALL").severity, "WARNING");
});

test("a shortfall on a CRITICAL collection blocks even when it is tiny", () => {
  // One missing wallet is one person's balance. Percentage tolerance is the wrong measure here.
  const verdict = assessRestore(expectation(), evidence({ restoredCounts: { ...evidence().restoredCounts, wallets: 299 } }));
  assert.equal(verdict.ok, false);
  const finding = verdict.findings.find((f) => f.code === "COUNT_SHORTFALL");
  assert.equal(finding.severity, "BLOCKING");
  assert.match(finding.detail, /wallets/);
});

test("a large shortfall blocks anywhere", () => {
  const exp = expectation({ exportedCounts: { ...expectation().exportedCounts, reviews: 1000 } });
  const verdict = assessRestore(exp, evidence({ restoredCounts: { ...evidence().restoredCounts, reviews: 900 } }));
  assert.equal(verdict.ok, false);
});

test("MORE than exported is reported as INFO, not as success or failure", () => {
  const verdict = assessRestore(expectation(), evidence({ restoredCounts: { ...evidence().restoredCounts, users: 1010 } }));
  assert.equal(verdict.ok, true);
  assert.equal(verdict.findings.find((f) => f.code === "COUNT_EXCEEDS_EXPORT").severity, "INFO");
});

test("a collection the export had empty but the target does not have blocks interpretation", () => {
  const exp = expectation({ exportedCounts: { ...expectation().exportedCounts, reviews: 0 } });
  const verdict = assessRestore(exp, evidence({ restoredCounts: { ...evidence().restoredCounts, reviews: 7 } }));
  assert.equal(verdict.ok, true);
  assert.ok(codes(verdict).includes("MORE_THAN_EXPORTED"));
});

// --- wrong export / wrong project ------------------------------------------------------------------

test("a restore missing every critical collection is treated as the wrong export", () => {
  const verdict = assessRestore(
    { exportedCounts: { misc: 5 }, exportedAt: NOW - 1000 },
    { restoredCounts: { misc: 5 }, now: NOW }
  );
  assert.equal(verdict.ok, false);
  assert.ok(codes(verdict).includes("CRITICAL_COLLECTION_ABSENT"));
  assert.match(verdict.summary, /wrong export|fresh scratch/i);
});

test("every critical collection is one whose loss is genuinely unrecoverable", () => {
  // The list is a decision, so it is pinned. Removing `admin_audit` would make a restore that loses the
  // record of who did what look complete.
  assert.deepEqual([...CRITICAL_COLLECTIONS].sort(), ["admin_audit", "jobs", "users", "wallets", "worker_kyc"]);
});

// --- sampled ids -----------------------------------------------------------------------------------

test("a sampled document that did not restore blocks, and names the first one", () => {
  const verdict = assessRestore(expectation(), evidence({ restoredIds: { users: ["u1", "u3"], jobs: ["j1", "j2"] } }));
  assert.equal(verdict.ok, false);
  const finding = verdict.findings.find((f) => f.code === "SAMPLED_DOCUMENT_MISSING");
  assert.match(finding.detail, /u2/);
});

// --- referential integrity --------------------------------------------------------------------------

test("counts can be perfect while payments point at jobs that do not exist", () => {
  // The failure counts alone cannot see: the import dropped the jobs collection's tail, the wallets arrived
  // whole, and every total agrees.
  const verdict = assessRestore(
    expectation(),
    evidence({ integrity: { paymentsWithoutJob: 12, jobsWithoutOwner: 0, kycWithoutUser: 0, auditWithoutActor: 0 } })
  );
  assert.equal(verdict.ok, false);
  assert.ok(codes(verdict).includes("ORPHANED_PAYMENTS"));
});

test("a job with no owner blocks: nobody can act on it", () => {
  const verdict = assessRestore(
    expectation(),
    evidence({ integrity: { paymentsWithoutJob: 0, jobsWithoutOwner: 3, kycWithoutUser: 0, auditWithoutActor: 0 } })
  );
  assert.equal(verdict.ok, false);
  assert.ok(codes(verdict).includes("ORPHANED_JOBS"));
});

test("KYC without a user WARNS rather than blocks, because erasure legitimately leaves it", () => {
  // The identity record deliberately outlives the profile so a deleted account cannot re-register. Treating
  // this as a failure would make every restore of a platform with any deletion look broken.
  const verdict = assessRestore(
    expectation(),
    evidence({ integrity: { paymentsWithoutJob: 0, jobsWithoutOwner: 0, kycWithoutUser: 4, auditWithoutActor: 0 } })
  );
  assert.equal(verdict.ok, true);
  assert.ok(codes(verdict).includes("ORPHANED_KYC"));
});

test("audit rows naming a deleted actor are INFO, never a failure", () => {
  const verdict = assessRestore(
    expectation(),
    evidence({ integrity: { paymentsWithoutJob: 0, jobsWithoutOwner: 0, kycWithoutUser: 0, auditWithoutActor: 9 } })
  );
  assert.equal(verdict.ok, true);
  assert.equal(verdict.findings.find((f) => f.code === "AUDIT_ACTOR_ABSENT").severity, "INFO");
});

// --- the queries, not just the documents ------------------------------------------------------------

test("unbuilt indexes block: the data is there and the app still reads as empty", () => {
  const verdict = assessRestore(expectation(), evidence({ indexes: { required: 21, built: 3 } }));
  assert.equal(verdict.ok, false);
  assert.ok(codes(verdict).includes("INDEXES_NOT_BUILT"));
});

test("absent rules block; diverged rules only warn", () => {
  const absent = assessRestore(expectation(), evidence({ rules: { deployed: false, matchesRepository: false } }));
  assert.equal(absent.ok, false);
  assert.ok(codes(absent).includes("RULES_NOT_DEPLOYED"));

  const diverged = assessRestore(expectation(), evidence({ rules: { deployed: true, matchesRepository: false } }));
  assert.equal(diverged.ok, true);
  assert.equal(diverged.findings.find((f) => f.code === "RULES_DIVERGED").severity, "WARNING");
});

// --- staleness --------------------------------------------------------------------------------------

test("a perfect restore of a stale export still warns about the writes it discards", () => {
  const exp = expectation({ exportedAt: NOW - STALE_EXPORT_MS - 3_600_000 });
  const verdict = assessRestore(exp, evidence());
  assert.equal(verdict.ok, true, "staleness is a warning: the RESTORE is fine, the DATA is behind");
  const finding = verdict.findings.find((f) => f.code === "EXPORT_STALE");
  assert.match(finding.detail, /wallet|escrow/i);
});

test("a fresh export does not warn", () => {
  assert.deepEqual(assessRestore(expectation(), evidence()).findings, []);
});

// --- unexpected collections -------------------------------------------------------------------------

test("unexpected collections warn that something wrote to the scratch project", () => {
  const verdict = assessRestore(expectation(), evidence({ unexpectedCollections: ["stray_writes"] }));
  assert.equal(verdict.ok, true);
  assert.ok(codes(verdict).includes("UNEXPECTED_COLLECTIONS"));
});

// --- the target guard, which prevents the one irreversible mistake -------------------------------------

test("a production-looking project is refused", () => {
  for (const id of ["skills-exchange-f9189", "skills-exchange", "skills-exchange-prod", "prod", "my-production-app"]) {
    const result = restoreTargetIsSafe(id);
    assert.equal(result.ok, false, id);
    assert.match(result.reason, /production/i, id);
  }
});

test("an isolated scratch project is allowed", () => {
  for (const id of ["skills-exchange-restore-drill", "scratch-1", "staging", "sandbox-test"]) {
    assert.equal(restoreTargetIsSafe(id).ok, true, id);
  }
});

test("an ambiguous target name is refused rather than guessed", () => {
  // Not a hard "production" match, so the reason differs: the operator has to name it.
  const result = restoreTargetIsSafe("skills-exchange-6b2d");
  assert.equal(result.ok, false);
  assert.match(result.reason, /does not contain/i);
});

test("an empty target is refused instead of defaulting to anything", () => {
  const result = restoreTargetIsSafe("   ");
  assert.equal(result.ok, false);
  assert.match(result.reason, /defaulting/i);
});
