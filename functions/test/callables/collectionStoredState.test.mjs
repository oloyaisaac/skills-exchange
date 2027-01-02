// FULL-060: real assembled status callable + mapper, injected Firestore and no provider/network.
import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
const row = extra => ({ provider: "MTN_MOMO", providerReferenceId: "provider-ref", jobId: "job", clientUid: "owner", amount: 50000,
  currency: "UGX", status: "PENDING", ...extra });
async function fixture(t, payment) {
  const store = new FakeFirestore({ momo_transactions: { payment } });
  const { lib, admin } = await loadBackendWithFakeFirestore(store);
  const messaging = admin.messaging();
  t.mock.method(messaging, "send", async () => "test-message");
  t.mock.method(messaging, "sendEachForMulticast", () => assert.fail("unexpected multicast transport"));
  return { store, poll: (uid = "owner") => lib.getMoMoCollectionStatus.run({ transactionRef: "payment" }, { auth: { uid, token: {} } }) };
}

test("FULL-060: stored status arrays cannot manufacture versioned terminal success through the live mapper", async t => {
  const original = row({ status: ["SUCCESSFUL"], successEvidenceVersion: 1, escrowLockedAt: 1234 });
  const { store, poll } = await fixture(t, original);
  const out = await poll();
  assert.equal(out.status, "NEEDS_RECONCILIATION"); assert.equal(out.escrowLocked, false);
  assert.match(out.message, /Do not retry payment/);
  assert.deepEqual(store.rows("momo_transactions").get("payment"), original);
  assert.deepEqual(store.writes, []);
});

test("FULL-060: malformed or unknown stored states stay read-only and owner-only across duplicate polls", async t => {
  for (const status of [null, 42, false, {}, [], ["PENDING"], "", "SUCCESS", "SETTLED", "REFUNDED", "CANCELLED"]) {
    const original = row({ status });const { store, poll } = await fixture(t, original);
    for (let i = 0; i < 2; i++) {
      const out = await poll();assert.equal(out.status, "NEEDS_RECONCILIATION");assert.equal(out.escrowLocked, false);
    }
    await assert.rejects(poll("other"), e => e.code === "permission-denied");
    assert.deepEqual(store.rows("momo_transactions").get("payment"), original);
    assert.deepEqual(store.writes, []);assert.equal(store.rows("jobs").size, 0);
  }
});

test("FULL-060: canonical terminal strings still retain their existing evidence semantics", async t => {
  for (const [status, expected, locked] of [["SUCCESSFUL", "SUCCESSFUL", true], ["FAILED", "NEEDS_RECONCILIATION", false], ["NEEDS_RECONCILIATION", "NEEDS_RECONCILIATION", false]]) {
    const currentJobReferenceEvidence = status === "SUCCESSFUL"
      ? { jobReferenceEvidenceVersion: 1, providerExternalId: "job" } : {};
    const original = row({ status, successEvidenceVersion: 1, escrowLockedAt: 1234, ...currentJobReferenceEvidence });
    const { store, poll } = await fixture(t, original);const out = await poll();
    assert.equal(out.status, expected);assert.equal(out.escrowLocked, locked);
    assert.deepEqual(store.rows("momo_transactions").get("payment"), original);
    // FULL-028: the only thing a settled push may write is its own bounded retry record. No payment,
    // job or notification document is created by polling, and the retry record says truthfully that
    // no device accepted the push instead of pretending it was delivered.
    const pushes = store.writes.filter(write => write.collection === "push_outbox");
    if (expected === "SUCCESSFUL") {
      assert.equal(pushes.length, 1);
      assert.equal(pushes[0].value.lastOutcome, "no_token");
      assert.equal(pushes[0].value.attempts, 1);
    } else {
      // Nothing settled, so nothing was announced and nothing is queued.
      assert.equal(pushes.length, 0);
    }
    assert.deepEqual(store.writes.filter(write => write.collection !== "push_outbox"), []);
  }
});
