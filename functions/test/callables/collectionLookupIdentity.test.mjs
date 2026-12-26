// FULL-058: real assembled status callable with an injected Firestore, no provider/network calls.
import test from "node:test";
import assert from "node:assert/strict";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
const row = extra => ({ jobId: "job", clientUid: "owner", providerReferenceId: "provider-ref", amount: 50000,
  currency: "UGX", status: "NEEDS_RECONCILIATION", ...extra });
async function fixture(rows) {
  const store = new FakeFirestore({ momo_transactions: rows });
  const { lib } = await loadBackendWithFakeFirestore(store);
  const poll = (transactionRef, uid = "owner") => lib.getMoMoCollectionStatus.run({ transactionRef }, { auth: { uid, token: {} } });
  return { store, poll };
}

test("FULL-058: a malformed stored payer cannot be coerced into an authenticated owner", async () => {
  for (const clientUid of [42, true, ["owner"]]) {
    const { store, poll } = await fixture({ payment: row({ clientUid }) });
    await assert.rejects(poll("payment", String(clientUid)), e => e.code === "permission-denied");
    assert.equal(store.writes.length, 0);
  }
});

test("FULL-058: duplicate provider-reference matches cannot select an arbitrary payment", async () => {
  const { store, poll } = await fixture({ first: row(), second: row({ jobId: "other-job" }) });
  for (const uid of ["owner", "stranger"]) await assert.rejects(poll("provider-ref", uid), e => e.code === "not-found");
  assert.equal(store.writes.length, 0);
});

test("FULL-058: document-id and provider-reference alias collisions also fail closed", async () => {
  const { store, poll } = await fixture({ "provider-ref": row({ providerReferenceId: "other-reference" }), second: row() });
  await assert.rejects(poll("provider-ref"), e => e.code === "not-found");
  assert.equal(store.writes.length, 0);
});

test("FULL-058: unique canonical ids, provider aliases and same-document dual matches remain readable only to the owner", async () => {
  for (const [rows, ref, expected] of [
    [{ payment: row() }, "payment", "payment"], [{ payment: row() }, "provider-ref", "payment"],
    [{ "provider-ref": row() }, "provider-ref", "provider-ref"],
  ]) {
    const { store, poll } = await fixture(rows);
    const out = await poll(ref);
    assert.equal(out.transactionRef, expected);
    assert.equal(out.status, "NEEDS_RECONCILIATION");
    assert.equal(out.escrowLocked, false);
    await assert.rejects(poll(ref, "stranger"), e => e.code === "permission-denied");
    assert.equal(store.writes.length, 0);
  }
});

test("FULL-058: unknown references do not create a payment or disclose another record", async () => {
  const { store, poll } = await fixture({ payment: row() });
  await assert.rejects(poll("unknown"), e => e.code === "not-found");
  assert.equal(store.writes.length, 0);
});

test("FULL-058: lookup errors propagate rather than falling back to an unverified direct match", async () => {
  const { store, poll } = await fixture({ payment: row() });
  const collection = store.collection.bind(store);
  const unavailable = new Error("lookup unavailable");
  store.collection = name => {
    const ref = collection(name);
    if (name === "momo_transactions") ref.where = () => { throw unavailable; };
    return ref;
  };
  await assert.rejects(poll("payment"), e => e === unavailable);
  assert.equal(store.writes.length, 0);
});

test("FULL-058: actual mapper and confirmation hold malformed provider identities without config or provider contact", async () => {
  for (const providerReferenceId of [42, true, ["ref"], null, "", " ref"]) {
    const { store, poll } = await fixture({ payment: row({ status: "PENDING", providerReferenceId }) });
    const out = await poll("payment");
    assert.equal(out.status, "NEEDS_RECONCILIATION");
    assert.equal(out.escrowLocked, false);
    assert.match(out.message, /Do not retry payment/);
    const payment = store.rows("momo_transactions").get("payment");
    assert.equal(payment.lastStatusCheckReason, "invalid_stored_provider_reference");
    assert.equal(payment.successEvidenceVersion, undefined);
    assert.deepEqual(payment.providerReferenceId, providerReferenceId, "hold must not rewrite the original identity evidence");
    assert.equal(store.rows("jobs").size, 0);
  }
});
