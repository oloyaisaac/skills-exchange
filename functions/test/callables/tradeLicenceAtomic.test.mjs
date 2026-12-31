/**
 * KP2-004: the trade-licence state transition and its mandatory admin audit commit together.
 *
 * These tests exercise the real compiled callable through FakeFirestore. The fake models staged atomic
 * commits and optimistic transaction retries; the concurrency assertions are not a substitute for a real
 * Firestore Emulator run, which remains the separate runtime verification boundary.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const WORKER = "worker_licence_1";
const TRADE = "Electrical";
const LICENCE_ID = `${WORKER}_${TRADE}`;
const LICENCE_PATH = `trade_licences/${LICENCE_ID}`;
const LICENCE_REFERENCE_CANARY = "UG-REG-PRIVATE-REFERENCE-92741";
const PRIVATE_NIN_CANARY = "CM12345678901";
const VERIFIER = {
  auth: {
    uid: "verifier_1",
    token: {
      admin: true,
      adminRoles: ["verification_officer"],
      auth_time: Math.floor(Date.now() / 1000),
      firebase: { sign_in_second_factor: "phone" },
    },
  },
};
const SECOND_VERIFIER = {
  auth: {
    uid: "verifier_2",
    token: {
      admin: true,
      adminRoles: ["verification_officer"],
      auth_time: Math.floor(Date.now() / 1000),
      firebase: { sign_in_second_factor: "phone" },
    },
  },
};
const SUPPORT = {
  auth: {
    uid: "support_1",
    token: {
      admin: true,
      adminRoles: ["support_officer"],
      auth_time: Math.floor(Date.now() / 1000),
      firebase: { sign_in_second_factor: "phone" },
    },
  },
};

function seeded() {
  return {
    users: {
      [WORKER]: { fullName: "Private Worker Name", nationalIdNumber: PRIVATE_NIN_CANARY },
    },
    trade_licences: {
      [LICENCE_ID]: {
        uid: WORKER,
        trade: TRADE,
        reference: LICENCE_REFERENCE_CANARY,
        status: "PENDING",
        submittedAt: 1_800_000_000_000,
        expiresAt: 0,
        reviewedBy: "",
        reviewedAt: 0,
        reviewNote: "",
      },
    },
  };
}

const approve = (extra = {}) => ({
  workerUid: WORKER,
  trade: TRADE,
  status: "APPROVED",
  expiresAt: 0,
  ...extra,
});
const reject = (extra = {}) => ({
  workerUid: WORKER,
  trade: TRADE,
  status: "REJECTED",
  expiresAt: 0,
  note: "The authority details did not match.",
  ...extra,
});
const auditRows = (store) => [...store.rows("admin_audit").values()];
const hasCanary = (value) => {
  const serialized = typeof value === "string" ? value : JSON.stringify(value);
  const text = `${serialized ?? ""} ${value?.message ?? ""} ${JSON.stringify(value?.details ?? "")}`;
  return text.includes(LICENCE_REFERENCE_CANARY) || text.includes(PRIVATE_NIN_CANARY) || text.includes("Private Worker Name");
};

/** Refuse the staged admin_audit write at transaction commit; can be switched off for a safe retry. */
class AuditWriteToggle extends FakeFirestore {
  constructor(seed) {
    super(seed);
    this.failAuditWrites = true;
    this.auditWriteAttempts = 0;
  }

  collection(path) {
    if (path !== "admin_audit") return super.collection(path);
    const inner = super.collection(path);
    const store = this;
    return new Proxy(inner, {
      get(target, property) {
        if (property === "doc") {
          return (id) => {
            const ref = target.doc(id);
            return new Proxy(ref, {
              get(reference, referenceProperty) {
                if (referenceProperty === "set") {
                  return async (...args) => {
                    store.auditWriteAttempts += 1;
                    if (store.failAuditWrites) {
                      const error = new Error(`9 FAILED_PRECONDITION: ${LICENCE_REFERENCE_CANARY}`);
                      error.code = 9;
                      throw error;
                    }
                    return ref.set(...args);
                  };
                }
                const value = Reflect.get(reference, referenceProperty, reference);
                return typeof value === "function" ? value.bind(reference) : value;
              },
            });
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  }
}

async function load(store) {
  const { lib } = await loadBackendWithFakeFirestore(store);
  return lib.reviewTradeLicence;
}

async function refusal(promise) {
  try {
    await promise;
  } catch (error) {
    return errorCodeAndDetails(error);
  }
  assert.fail("reviewTradeLicence resolved; this path must refuse");
}

test("a successful licence decision and its audit row describe the same state transition", async () => {
  const store = new FakeFirestore(seeded());
  const review = await load(store);

  const result = await review.run(approve(), VERIFIER);

  assert.deepEqual(result, {
    success: true,
    status: "APPROVED",
    message: "Licence approved. This worker can now quote for that trade.",
  });
  assert.equal(hasCanary(result), false, "the callable response must not include licence or unrelated identity data");

  const licence = store.rows("trade_licences").get(LICENCE_ID);
  assert.equal(licence.status, "APPROVED");
  assert.equal(licence.expiresAt, 0);
  assert.equal(licence.reviewedBy, "verifier_1");
  assert.equal(licence.reviewNote, "");
  assert.equal(typeof licence.reviewedAt, "number");
  assert.equal(licence.reference, LICENCE_REFERENCE_CANARY, "the submitted reference stays only on the licence record");

  const rows = auditRows(store);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].action, "TRADE_LICENCE_DECIDE");
  assert.equal(rows[0].targetUid, WORKER);
  assert.equal(rows[0].actor, "verifier_1");
  assert.deepEqual(rows[0].before, { trade: TRADE, status: "PENDING" });
  assert.deepEqual(rows[0].after, { trade: TRADE, status: "APPROVED", expiresAt: 0 });
  assert.equal(rows[0].reason, "licence verified against the submitted reference");
  assert.equal(hasCanary(rows[0]), false, "the audit row must not copy the licence reference or unrelated NIN/name");
});

test("a reviewer without verification.licence is refused before the target licence is read", async () => {
  const store = new FakeFirestore(seeded());
  const review = await load(store);

  const error = await refusal(review.run(approve(), SUPPORT));

  assert.equal(error.code, "permission-denied");
  assert.match(error.message, /verification\.licence/);
  assert.equal(hasCanary(error), false);
  assert.equal(store.reads.some((read) => read.doc === LICENCE_PATH), false);
  assert.equal(store.rows("trade_licences").get(LICENCE_ID).status, "PENDING");
  assert.equal(auditRows(store).length, 0);
});

test("an audit commit failure leaves the licence and audit unchanged, then an explicit retry succeeds", async () => {
  const store = new AuditWriteToggle(seeded());
  const review = await load(store);
  const before = structuredClone(store.rows("trade_licences").get(LICENCE_ID));

  const error = await refusal(review.run(approve(), VERIFIER));

  assert.equal(error.code, "unavailable");
  assert.match(error.message, /decision could not be confirmed/i);
  assert.equal(error.details, undefined);
  assert.equal(hasCanary(error), false, "the transaction failure must not echo the reference or identity data");
  assert.equal(store.auditWriteAttempts, 1, "the audit write was refused at commit, not bypassed by the test");
  assert.deepEqual(store.rows("trade_licences").get(LICENCE_ID), before, "the decision must roll back with its failed audit");
  assert.equal(auditRows(store).length, 0, "no audit row may claim a decision that did not commit");

  store.failAuditWrites = false;
  const retried = await review.run(approve(), VERIFIER);
  assert.equal(retried.success, true);
  assert.equal(store.rows("trade_licences").get(LICENCE_ID).status, "APPROVED");
  assert.equal(auditRows(store).length, 1, "the retry commits one matching audit row");
  assert.equal(hasCanary(retried), false);
});

test("concurrent reviewer decisions serialize and each audit records the state it actually replaced", async () => {
  const store = new FakeFirestore(seeded());
  const runTransaction = store.runTransaction.bind(store);
  let firstAttemptReads = 0;
  let releaseFirstReads;
  const firstReadsComplete = new Promise((resolve) => { releaseFirstReads = resolve; });

  // Force both transaction attempts to read the same initial version before either may commit. The
  // loser must retry from the winner's committed state; its stale first attempt must leave no audit row.
  store.runTransaction = (callback, ...args) => runTransaction((transaction) => callback({
    ...transaction,
    get: async (ref) => {
      const snapshot = await transaction.get(ref);
      if (ref.collectionPath === "trade_licences" && ref.id === LICENCE_ID && firstAttemptReads < 2) {
        firstAttemptReads += 1;
        if (firstAttemptReads === 2) releaseFirstReads();
        await firstReadsComplete;
      }
      return snapshot;
    },
  }), ...args);

  const review = await load(store);
  const results = await Promise.all([
    review.run(approve(), VERIFIER),
    review.run(reject(), SECOND_VERIFIER),
  ]);

  assert.equal(firstAttemptReads, 2, "both reviewers observed the same initial transaction version");
  assert.deepEqual(results.map((result) => result.status).sort(), ["APPROVED", "REJECTED"]);

  const rows = auditRows(store);
  assert.equal(rows.length, 2, "one audit row for each committed review; no stale-attempt orphan");
  let expectedBefore = "PENDING";
  for (const row of rows) {
    assert.equal(row.action, "TRADE_LICENCE_DECIDE");
    assert.equal(row.before.status, expectedBefore, "the next audit starts from the prior committed decision");
    assert.equal(row.before.trade, TRADE);
    assert.equal(row.after.trade, TRADE);
    assert.equal(row.actor === "verifier_1" || row.actor === "verifier_2", true);
    expectedBefore = row.after.status;
    assert.equal(hasCanary(row), false);
  }

  const finalLicence = store.rows("trade_licences").get(LICENCE_ID);
  assert.equal(finalLicence.status, expectedBefore, "the final licence state matches the final committed audit entry");
  assert.equal(finalLicence.reviewedBy, rows.at(-1).actor);
});
