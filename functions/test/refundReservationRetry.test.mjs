import test from "node:test";
import assert from "node:assert/strict";
import { reserveRefundAgainstCollection } from "../lib/refundReservation.js";

const invalidTransaction = () => Object.assign(new Error("3 INVALID_ARGUMENT: Transaction is invalid or closed."), { code: 3 });

function fakeDb({ queryFailures = 0, otherFailure, commitFailure, historyRows = [] } = {}) {
  const calls = { transactions: 0, writes: 0, queryReads: 0 };
  const query = { type: "query", where() { return this; }, limit() { return this; } };
  const collection = name => ({ doc: id => ({ path: `${name}/${id}` }), where: () => query });
  const db = { collection, async runTransaction(callback) {
    calls.transactions++;
    const result = await callback({
      async get(ref) {
        if (ref.type === "query") {
          calls.queryReads++;
          if (calls.queryReads <= queryFailures) throw invalidTransaction();
          return { size: historyRows.length, docs: historyRows.map(row => ({ get: field => row[field] })) };
        }
        if (otherFailure && ref.path === "jobs/job") throw otherFailure;
        if (ref.path === "jobs/job") {
          const job = { postedByUid: "owner", activeCollectionId: "payment", escrowLockedByTransactionId: "payment", escrowLockedAt: 1234 };
          return { exists: true, get: field => job[field], data: () => job };
        }
        if (ref.path === "momo_transactions/payment") return { data: () => ({ transactionId: "payment", jobId: "job", clientUid: "owner",
          provider: "MTN_MOMO", providerExternalId: "job", jobReferenceEvidenceVersion: 1,
          status: "SUCCESSFUL", successEvidenceVersion: 1, escrowLockedAt: 1234, amount: 50000, currency: "UGX", providerReferenceId: "ref" }) };
        return { exists: false, get: () => undefined };
      },
      set() { calls.writes++; },
      create() { calls.writes++; },
    });
    if (commitFailure) throw commitFailure;
    return result;
  } };
  return { db, calls };
}
const reserve = db => reserveRefundAgainstCollection(db, "job", "payment", { amount: 10000, reason: "reviewed", actor: "admin" }, () => 1234);

test("refund retries a closed history read only before any writes", async () => {
  const { db, calls } = fakeDb({ queryFailures: 2 });
  const result = await reserve(db);
  assert.equal(result.ok, true);
  assert.equal(calls.transactions, 3);
  assert.equal(calls.writes, 2, "only the final transaction reaches writes");
});

test("refund history read retry is bounded and propagates the original error", async () => {
  const { db, calls } = fakeDb({ queryFailures: 4 });
  await assert.rejects(reserve(db), error => error.code === 3 && /invalid or closed/.test(error.message));
  assert.equal(calls.transactions, 3);
  assert.equal(calls.writes, 0);
});

test("refund never retries an error from another read or a potentially ambiguous commit", async () => {
  for (const options of [{ otherFailure: invalidTransaction() }, { commitFailure: invalidTransaction() }]) {
    const { db, calls } = fakeDb(options);
    await assert.rejects(reserve(db), error => error.code === 3);
    assert.equal(calls.transactions, 1);
  }
});


test("refund reservation refuses unverified failed history without writing", async () => {
  for (const row of [
    { amount: 20000, status: "FAILED" },
    { amount: 20000, status: " failed ", statusReason: "token_request_failed_before_refund" },
  ]) {
    const { db, calls } = fakeDb({ historyRows: [row] });
    const result = await reserve(db);
    assert.equal(result.ok, false);
    assert.match(result.message, /failed refund record needs reconciliation/i);
    assert.equal(calls.transactions, 1);
    assert.equal(calls.writes, 0);
  }
  // A counted success still consumes balance; this guard does not reclassify or delete it.
  const { db, calls } = fakeDb({ historyRows: [{ amount: 10000, status: "SUCCESS" }] });
  assert.equal((await reserve(db)).ok, true);
  assert.equal(calls.writes, 2);
});
