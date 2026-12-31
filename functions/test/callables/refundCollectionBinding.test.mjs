import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore } from "../support/fakeFirestore.mjs";
import { reserveRefundAgainstCollection } from "../../lib/refundReservation.js";
const validPayment = { jobId: "job", clientUid: "owner", provider: "MTN_MOMO", providerExternalId: "job",
  jobReferenceEvidenceVersion: 1, amount: 50000, currency: "UGX", providerReferenceId: "provider-ref",
  status: "SUCCESSFUL", successEvidenceVersion: 1, escrowLockedAt: 1234 };
async function reserve({ payment = {}, job = {} } = {}) {
  const store = new FakeFirestore({
    jobs: { job: { postedByUid: "owner", activeCollectionId: "payment", escrowLockedByTransactionId: "payment",
      escrowLockedAt: 1234, ...job } },
    momo_transactions: { payment: { ...validPayment, ...payment } },
  });
  const result = await reserveRefundAgainstCollection(store, "job", "payment",
    { amount: 10000, reason: "reviewed", actor: "admin" }, () => 1234);
  return { result, rows: await store.collection("refunds").get(), lock: await store.collection("refund_reservation_locks").doc("job").get() };
}

test("FULL-010: actual refund reservation accepts the verified collection writer vocabulary", async () => {
  const { result, rows, lock } = await reserve();
  assert.equal(result.ok, true);
  assert.equal(rows.size, 1);
  assert.equal(rows.docs[0].get("status"), "RESERVED", "no provider transfer or refund success is fabricated");
  assert.equal(rows.docs[0].get("payerUid"), "owner");
  assert.equal(rows.docs[0].get("collectionTransactionId"), "payment");
  assert.equal(result.payerUid, "owner");
  assert.equal(result.collectionTransactionId, "payment");
  assert.equal(lock.exists, true);
});

test("FULL-010: historical and unapplied success cannot reserve money", async () => {
  for (const payment of [{ status: "SUCCESS" }, { successEvidenceVersion: null }, { escrowLockedAt: null }, { currency: "USD" }]) {
    const { result, rows, lock } = await reserve({ payment });
    assert.equal(result.ok, false);
    assert.equal(rows.size, 0);
    assert.equal(lock.exists, false);
  }
});

test("FULL-010: job, payer and exact collection binding are rechecked without mutation", async () => {
  for (const options of [
    { job: { activeCollectionId: "other" } },
    { job: { escrowLockedByTransactionId: "other" } },
    { job: { postedByUid: "other" } },
    { payment: { jobId: "other" } },
    { payment: { clientUid: "other" } },
    { payment: { clientUid: null } },
  ]) {
    const { result, rows, lock } = await reserve(options);
    assert.equal(result.ok, false);
    assert.equal(rows.size, 0);
    assert.equal(lock.exists, false);
  }
});
