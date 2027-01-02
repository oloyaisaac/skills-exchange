import test from "node:test";
import assert from "node:assert/strict";
import { hasVerifiedCollectionSuccess, hasRecordedEscrowApplication, resolveFeeCollectionTransactionId } from "../lib/collectionEvidence.js";
import { decideRefund } from "../lib/refund.js";
import { FakeFirestore } from "./support/fakeFirestore.mjs";
import { readFileSync } from "node:fs";

const indexSource = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
const feeLedgerSource = readFileSync(new URL("../src/feeLedger.ts", import.meta.url), "utf8");
const verified = { provider: "MTN_MOMO", jobId: "job_1", providerExternalId: "job_1",
  jobReferenceEvidenceVersion: 1, status: "SUCCESSFUL", successEvidenceVersion: 1, amount: 50000,
  currency: "UGX", providerReferenceId: "ref", escrowLockedAt: 1234 };

test("FULL-001: verified provider success and applied escrow remain independent facts", () => {
  assert.equal(hasVerifiedCollectionSuccess(verified), true);
  assert.equal(hasRecordedEscrowApplication(verified), true);
  assert.equal(hasVerifiedCollectionSuccess({ ...verified, escrowLockedAt: null }), true);
  assert.equal(hasRecordedEscrowApplication({ ...verified, escrowLockedAt: null }), false);
});

test("FULL-001: historical SUCCESS and unversioned SUCCESSFUL are never silently certified", () => {
  for (const status of ["SUCCESS", " successful ", "PENDING", "FAILED", "UNKNOWN", "NEEDS_RECONCILIATION", null]) {
    const row = { ...verified, status };
    assert.equal(hasVerifiedCollectionSuccess(row), false);
    assert.equal(hasRecordedEscrowApplication(row), false);
    assert.equal(decideRefund(row, 10000).kind, "REJECT");
  }
  for (const successEvidenceVersion of [undefined, null, "1", 0, 2]) {
    assert.equal(decideRefund({ ...verified, successEvidenceVersion }, 10000).kind, "REJECT");
  }
});

test("FULL-010: a truthy escrow marker is not an application timestamp", () => {
  for (const escrowLockedAt of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, Infinity, NaN, true, "1234", {}, { toMillis: () => "1234" }, { toMillis: () => { throw Error("bad timestamp"); } }]) {
    const row = { ...verified, escrowLockedAt };
    assert.equal(hasRecordedEscrowApplication(row), false);
    assert.equal(decideRefund(row, 10000).kind, "REJECT");
  }
  assert.equal(hasRecordedEscrowApplication({ ...verified, escrowLockedAt: { toMillis: () => 1234 } }), true);
  assert.equal(hasRecordedEscrowApplication({ ...verified, escrowLockedAt: { toMillis: () => 1234.5 } }), true,
    "a Firestore Timestamp's valid sub-millisecond precision is not rounded away");
});

test("FULL-010: refund inputs cannot coerce currency or fractional/string monetary values", () => {
  assert.equal(decideRefund(verified, 10000).kind, "REFUND");
  for (const requested of ["10000", null, true, 0.1, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(decideRefund(verified, requested).kind, "REJECT");
  }
  for (const currency of [undefined, null, "USD", "ugx", ""]) {
    assert.equal(decideRefund({ ...verified, currency }, 10000).kind, "REJECT");
  }
  assert.equal(decideRefund({ ...verified, amount: "50000" }, 10000).kind, "REJECT");
});

test("FULL-001: fee link follows the exact job-bound collection, not an unordered legacy SUCCESS match", async () => {
  const db = new FakeFirestore({
    momo_transactions: {
      legacy_first: { jobId: "job_1", clientUid: "owner", status: "SUCCESS", transactionRef: "old-ref" },
      payment_current: {
        transactionId: "payment_current", jobId: "job_1", clientUid: "owner", provider: "MTN_MOMO",
        providerExternalId: "job_1", jobReferenceEvidenceVersion: 1, status: "SUCCESSFUL",
        successEvidenceVersion: 1, escrowLockedAt: 1234, providerReferenceId: "provider-ref",
      },
      legacy_second: { jobId: "job_1", clientUid: "owner", status: "SUCCESS", transactionRef: "other-old-ref" },
    },
  });

  const linked = await resolveFeeCollectionTransactionId(db, "job_1", {
    postedByUid: "owner", activeCollectionId: "payment_current", escrowLockedByTransactionId: "payment_current",
  });

  assert.equal(linked, "payment_current", "the fee ledger stores the exact collection document id");
  assert.deepEqual(db.reads, [{ doc: "momo_transactions/payment_current" }],
    "the resolver must not scan by job/status or choose a first match");
});

test("FULL-001: missing or malformed job binding never falls back to a legacy status scan", async () => {
  const db = new FakeFirestore({
    momo_transactions: { legacy: { jobId: "job_1", clientUid: "owner", status: "SUCCESS", amount: 50000 } },
  });

  for (const transactionId of [undefined, null, "", " payment", "payment/child", 42]) {
    assert.equal(await resolveFeeCollectionTransactionId(db, "job_1", {
      postedByUid: "owner", activeCollectionId: "legacy", escrowLockedByTransactionId: transactionId,
    }), null);
  }
  for (const postedByUid of [undefined, null, "", " owner", 42]) {
    assert.equal(await resolveFeeCollectionTransactionId(db, "job_1", {
      postedByUid, escrowLockedByTransactionId: "payment",
    }), null);
  }
  assert.equal(await resolveFeeCollectionTransactionId(db, "job_1", {
    postedByUid: "owner", activeCollectionId: "legacy",
  }), null);
  for (const invalidJobId of ["", " job_1", "job_1/child", null]) {
    assert.equal(await resolveFeeCollectionTransactionId(db, invalidJobId, {
      postedByUid: "owner", escrowLockedByTransactionId: "payment",
    }), null);
  }
  for (const invalidJobData of [null, [], "not-an-object"]) {
    assert.equal(await resolveFeeCollectionTransactionId(db, "job_1", invalidJobData), null);
  }
  assert.deepEqual(db.reads, [], "no pointer or malformed job input means no read and no legacy fallback");
});

test("FULL-001: fee link rejects missing, mismatched, legacy, and unverified collection evidence", async () => {
  const canonical = {
    transactionId: "payment", jobId: "job_1", clientUid: "owner", provider: "MTN_MOMO",
    providerReferenceId: "provider-ref", providerExternalId: "job_1", jobReferenceEvidenceVersion: 1,
    status: "SUCCESSFUL", successEvidenceVersion: 1, escrowLockedAt: 1234,
  };
  const cases = [
    { name: "missing document", row: null },
    { name: "wrong job", row: { ...canonical, jobId: "other_job" } },
    { name: "wrong payer", row: { ...canonical, clientUid: "other_owner" } },
    { name: "legacy status alias", row: { ...canonical, status: "SUCCESS" } },
    { name: "missing evidence version", row: { ...canonical, successEvidenceVersion: undefined } },
    { name: "unsupported evidence version", row: { ...canonical, successEvidenceVersion: 2 } },
    { name: "missing escrow application", row: { ...canonical, escrowLockedAt: null } },
    { name: "invalid escrow timestamp", row: { ...canonical, escrowLockedAt: true } },
    { name: "fractional numeric escrow timestamp", row: { ...canonical, escrowLockedAt: 1.5 } },
    { name: "unsafe numeric escrow timestamp", row: { ...canonical, escrowLockedAt: Number.MAX_SAFE_INTEGER + 1 } },
    { name: "invalid Timestamp value", row: { ...canonical, escrowLockedAt: { toMillis: () => 0 } } },
  ];

  for (const { name, row } of cases) {
    const db = new FakeFirestore({ momo_transactions: row ? { payment: row } : {} });
    const linked = await resolveFeeCollectionTransactionId(db, "job_1", {
      postedByUid: "owner", activeCollectionId: "payment", escrowLockedByTransactionId: "payment",
    });
    assert.equal(linked, null, name);
    assert.deepEqual(db.reads, [{ doc: "momo_transactions/payment" }], `${name}: exact document only`);
  }
});

test("FULL-001: a fee-link read failure preserves the optional null link", async () => {
  const db = new FakeFirestore();
  const collection = db.collection.bind(db);
  const requestedIds = [];
  const unavailable = new Error("read unavailable");
  db.collection = name => {
    const ref = collection(name);
    if (name === "momo_transactions") {
      const doc = ref.doc.bind(ref);
      ref.doc = id => {
        requestedIds.push(id);
        const document = doc(id);
        document.get = async () => { throw unavailable; };
        return document;
      };
    }
    return ref;
  };

  const linked = await resolveFeeCollectionTransactionId(db, "job_1", {
    postedByUid: "owner", activeCollectionId: "payment", escrowLockedByTransactionId: "payment",
  });

  assert.equal(linked, null);
  assert.deepEqual(requestedIds, ["payment"]);
  assert.equal(db.writes.length, 0);
});

test("FULL-001: recordPlatformFee is wired to the canonical resolver and contains no collection query", () => {
  const start = indexSource.indexOf("async function recordPlatformFee(");
  const end = indexSource.indexOf("/** Map a payout failure", start);
  assert.ok(start >= 0 && end > start, "recordPlatformFee source range must be found");
  const body = indexSource.slice(start, end);
  assert.match(body, /resolveFeeCollectionTransactionId\(db, jobId, jobData\)/);
  assert.doesNotMatch(body, /\.where\(/, "the fee writer must not select an arbitrary transaction query result");
});

test("FULL-020: incomplete or malformed snapshot evidence reaches ledger refusal, not a quote fallback", () => {
  const start = indexSource.indexOf("async function recordPlatformFee(");
  const end = indexSource.indexOf("/** Map a payout failure", start);
  assert.ok(start >= 0 && end > start, "recordPlatformFee source range must be found");
  const body = indexSource.slice(start, end);
  assert.match(body, /const snapshotCandidate = workerDeductedFeeSnapshotFromJob\(jobData\);/,
    "the post-payout ledger must use the strict snapshot reader");
  assert.match(body, /snapshot: snapshotCandidate/);
  assert.match(body, /kind: "PLATFORM_FEE_REJECTED"/,
    "an invalid committed price must leave a reconciliation marker rather than a recomputed fee row");
  assert.match(feeLedgerSource, /export function workerDeductedFeeSnapshotFromJob\(/);
  assert.match(feeLedgerSource, /hasExistingSnapshotEvidence\(jobData\)/,
    "a partial snapshot must not be mistaken for an unstamped legacy row");
  assert.match(feeLedgerSource, /additionalNeedsReview = additional === null \|\| additional > 0/,
    "nonzero or malformed extras without a full snapshot must require review");
  assert.match(feeLedgerSource, /pricingCommissionBps: invalidSnapshotContractStamp \? Number\.NaN/,
    "an invalid policy/schema/source stamp must not be relabeled with the current quote policy");
});
