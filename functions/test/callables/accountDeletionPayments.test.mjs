import test from "node:test";
import assert from "node:assert/strict";
import { hasDeletionPaymentBlocker } from "../../lib/accountDeletionPayments.js";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const context = () => ({ auth: { uid: "subject", token: { auth_time: Math.floor(Date.now() / 1000) } } });
const bindings = [
  ["payouts", "workerId"], ["payouts", "clientUid"],
  ["momo_payouts", "workerId"], ["momo_payouts", "clientUid"], ["momo_payouts", "releasedBy"],
  ["wallet_withdrawals", "uid"], ["momo_transactions", "clientUid"], ["wallet_entries", "uid"],
];
const statuses = [undefined, null, "", "UNKNOWN", "NEEDS_RECONCILIATION", "RESERVED", "PROCESSING",
  "PENDING", "PAYOUT_RESERVED", "PAYOUT_UNKNOWN", "PAYOUT_PENDING", "PAYOUT_FAILED", "PAYOUT_SUCCESSFUL",
  "FAILED", "SUCCESSFUL", "COMPLETED", "CANCELLED"];

async function blocked(db) {
  const { lib } = await loadBackendWithFakeFirestore(db);
  const before = structuredClone([...db.collections]);
  await assert.rejects(lib.deleteMyAccount.run({ uid: "other", blockers: [], jobIds: [] }, context()), e => {
    assert.equal(e.code, "failed-precondition");
    assert.equal(e.details?.code, "DELETION_BLOCKED");
    assert.deepEqual(e.details?.blockers, ["PENDING_PAYMENT"]);
    assert.match(e.message, /support/i);
    assert.equal(e.message.includes("private-payment-id"), false);
    return true;
  });
  assert.deepEqual(db.writes, [], "no erasure, redaction or audit mutation before refusal");
  // The fake creates empty maps on reads; compare contents of every preexisting collection.
  for (const [path, rows] of before) assert.deepEqual(db.rows(path), rows);
}
const seed = () => ({ users: { subject: { fullName: "Keep me" } }, jobs: { done: { postedByUid: "subject", status: "COMPLETED" } },
  "jobs/done/messages": { message: { senderId: "subject", text: "keep evidence" } } });

test("FULL-044: compiled deletion blocks every direct financial binding and ambiguous status before any purge", async () => {
  for (const [collection, field] of bindings) for (const status of statuses) {
    const row = { [field]: "subject", ...(status === undefined ? {} : { status }) };
    await blocked(new FakeFirestore({ ...seed(), [collection]: { "private-payment-id": row } }));
  }
});

test("FULL-044: orphaned payer collections and wallet entries block without parent or aggregate records", async () => {
  const db = new FakeFirestore({
    "momo_transactions": { "private-collection-id": {
      clientUid: "subject", jobId: "deleted-parent-job", status: "FAILED",
    } },
    "wallet_entries": { "private-entry-id": {
      uid: "subject", jobId: "deleted-parent-job", kind: "EARNING", direction: "CREDIT", amountUgx: 5000,
    } },
  });
  assert.equal(await hasDeletionPaymentBlocker(db, "subject"), true);
  assert.equal(db.rows("wallets").has("subject"), false, "no wallet aggregate is present");
  assert.deepEqual(db.writes, []);
});

test("FULL-044: compiled deletion refuses malformed and nonzero wallets instead of coercing zero", async () => {
  for (const balanceUgx of [undefined, null, "0", "invalid", NaN, Infinity, -1, 0.5, 1, Number.MAX_SAFE_INTEGER + 1]) {
    await blocked(new FakeFirestore({ ...seed(), wallets: { subject: balanceUgx === undefined ? {} : { balanceUgx } } }));
  }
});

test("FULL-044: missing/zero wallet and unrelated terminal or malformed payments do not create a subject blocker", async () => {
  for (const wallets of [{}, { subject: { balanceUgx: 0 } }]) {
    const db = new FakeFirestore({ wallets,
      ...Object.fromEntries([...new Set(bindings.map(([c]) => c))].map(collection => [collection,
        { unrelated: { workerId: "other", clientUid: "other", releasedBy: "other", uid: "other", status: "PAYOUT_UNKNOWN" },
          noBinding: { status: "PENDING" } }])) });
    assert.equal(await hasDeletionPaymentBlocker(db, "subject"), false);
    assert.deepEqual(db.writes, []);
    const reads = db.reads.filter(read => read.filters?.length);
    assert.equal(reads.length, bindings.length);
    assert.ok(reads.every(read => read.limit === 1 && read.filters.length === 1 &&
      read.filters[0].op === "==" && read.filters[0].value === "subject"));
  }
});

test("FULL-044: every unavailable financial probe blocks the connected deletion read-only", async () => {
  for (const failed of ["wallets", ...new Set(bindings.map(([c]) => c))]) {
    const db = new FakeFirestore(seed());const collection = db.collection.bind(db);
    db.collection = name => { if (name === failed) throw Error("injected read outage");return collection(name); };
    await blocked(db);
  }
});

test("FULL-044: repeated concurrent blocked deletion requests preserve all evidence and original references", async () => {
  const db = new FakeFirestore({ ...seed(), payouts: { "private-payment-id": { workerId: "subject", status: "PAYOUT_UNKNOWN" } } });
  const { lib } = await loadBackendWithFakeFirestore(db);
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => lib.deleteMyAccount.run({}, context())));
  for (const result of results) {
    assert.equal(result.status, "rejected");assert.equal(result.reason.details?.code, "DELETION_BLOCKED");
    assert.deepEqual(result.reason.details?.blockers, ["PENDING_PAYMENT"]);
  }
  assert.deepEqual(db.writes, []);
  assert.equal(db.rows("payouts").get("private-payment-id").status, "PAYOUT_UNKNOWN");
  assert.equal(db.rows("jobs/done/messages").get("message").text, "keep evidence");
});

test("FULL-044: unauthenticated and stale sessions cannot probe financial eligibility", async () => {
  const db = new FakeFirestore(seed());const { lib } = await loadBackendWithFakeFirestore(db);
  await assert.rejects(lib.deleteMyAccount.run({}, {}), e => e.code === "unauthenticated");
  await assert.rejects(lib.deleteMyAccount.run({}, { auth: { uid: "subject", token: { auth_time: 1 } } }),
    e => e.details?.code === "REAUTH_REQUIRED");
  assert.deepEqual(db.reads, []);assert.deepEqual(db.writes, []);
});

test("FULL-044: asynchronous failure of each role-specific probe fails closed", async () => {
  for (const [failedCollection, failedField] of [["wallets", null], ...bindings]) {
    const db = new FakeFirestore(seed());const collection = db.collection.bind(db);
    db.collection = name => {
      const ref = collection(name);
      if (name !== failedCollection) return ref;
      if (failedField === null) {
        const doc = ref.doc.bind(ref);
        ref.doc = id => { const result = doc(id);result.get = async () => { throw Error("injected document read failure"); };return result; };
      } else {
        const where = ref.where.bind(ref);
        ref.where = (...args) => {
          const query = where(...args);
          if (args[0] === failedField) query.limit = () => ({ get: async () => { throw Error("injected query read failure"); } });
          return query;
        };
      }
      return ref;
    };
    await blocked(db);
  }
});
