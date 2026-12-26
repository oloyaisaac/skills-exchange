// FULL-059: execute the assembled callable; deterministic changes between lookup and confirmation.
import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
const payment = extra => ({ jobId: "job", clientUid: "owner", providerReferenceId: "provider-ref",
  amount: 50000, currency: "UGX", status: "NEEDS_RECONCILIATION", ...extra });

async function fixture(rows, afterFirstLookup) {
  const store = new FakeFirestore({ momo_transactions: rows });
  const { lib } = await loadBackendWithFakeFirestore(store);
  const collection = store.collection.bind(store);
  let changed = false;
  store.collection = name => {
    const ref = collection(name);
    if (name === "momo_transactions") {
      const where = ref.where.bind(ref);
      ref.where = (...args) => {
        const query = where(...args);
        const limit = query.limit.bind(query);
        query.limit = n => {
          const bounded = limit(n);
          const get = bounded.get.bind(bounded);
          bounded.get = async () => {
            const snapshot = await get();
            if (!changed) { changed = true; await afterFirstLookup(store); }
            return snapshot;
          };
          return bounded;
        };
        return query;
      };
    }
    return ref;
  };
  return { store, poll: ref => lib.getMoMoCollectionStatus.run({ transactionRef: ref }, { auth: { uid: "owner", token: {} } }) };
}

test("FULL-059: ownership replacement after authorization cannot expose the replacement terminal outcome", async () => {
  const { store, poll } = await fixture({ payment: payment() }, async db => {
    await db.doc("momo_transactions/payment").set(payment({ clientUid: "other", status: "SUCCESSFUL", successEvidenceVersion: 1, escrowLockedAt: 1 }));
  });
  const out = await poll("payment");
  assert.equal(out.status, "NEEDS_RECONCILIATION");
  assert.equal(out.escrowLocked, false);
  assert.equal(store.reads.filter(r => r.doc === "momo_transactions/payment").length, 1);
  assert.equal(store.rows("momo_transactions").get("payment").clientUid, "other");
});

test("FULL-059: a retargeted provider alias cannot switch confirmation to another payer's document", async () => {
  const { store, poll } = await fixture({ original: payment() }, async db => {
    await db.doc("momo_transactions/original").delete();
    await db.doc("momo_transactions/replacement").set(payment({ clientUid: "other" }));
  });
  const out = await poll("provider-ref");
  assert.equal(out.transactionRef, "original");
  assert.equal(out.status, "NEEDS_RECONCILIATION");
  assert.equal(store.reads.filter(r => r.collection === "momo_transactions").length, 1);
});

test("FULL-059: a stale authorized pending snapshot cannot hold a replacement record", async () => {
  const replacement = payment({ clientUid: "other", status: "PENDING", providerReferenceId: "replacement-reference" });
  const { store, poll } = await fixture({ payment: payment({ status: "PENDING", providerReferenceId: "" }) }, async db => {
    await db.doc("momo_transactions/payment").set(replacement);
  });
  await assert.rejects(poll("payment"), e => e.code === "internal" && /changed.*Do not retry payment/s.test(e.message));
  assert.deepEqual(store.rows("momo_transactions").get("payment"), replacement);
  assert.equal(store.writes.filter(w => w.update === true).length, 0);
  assert.equal(store.writes.length, 1, "only the simulated external replacement may write");
});

test("FULL-059: interrupted deletion after authorization cannot recreate or adopt a payment", async () => {
  const { store, poll } = await fixture({ payment: payment({ status: "PENDING", providerReferenceId: "" }) }, async db => {
    await db.doc("momo_transactions/payment").delete();
  });
  await assert.rejects(poll("payment"), e => e.code === "internal" && /Do not retry payment/.test(e.message));
  assert.equal(store.rows("momo_transactions").size, 0);
  assert.equal(store.rows("jobs").size, 0);
});
