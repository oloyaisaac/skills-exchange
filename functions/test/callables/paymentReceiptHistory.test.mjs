/** GAP-011: payer-owned server history/detail, cursor pagination and immutable receipts. */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, errorCodeAndDetails, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const MFA = { firebase: { sign_in_second_factor: "phone" } };
const PAYMENT_ADMIN = { auth: { uid: "payment_admin_01", token: {
  admin: true, uid: "payment_admin_01", adminRoles: ["payment_administrator"], ...MFA,
} } };
const PAYMENT_ADMIN_NO_MFA = { auth: { uid: "payment_admin_no_mfa", token: {
  admin: true, uid: "payment_admin_no_mfa", adminRoles: ["payment_administrator"],
} } };

function receipt(payerUid, historyAtMillis, extra = {}) {
  return {
    schemaVersion: 1,
    receiptType: "COLLECTION",
    payerUid,
    jobId: `job_${historyAtMillis}`,
    collectionTransactionId: `tx_${historyAtMillis}`,
    reference: `provider_${historyAtMillis}`,
    amountUgx: historyAtMillis * 100,
    currency: "UGX",
    status: "SUCCESSFUL",
    historyAtMillis,
    confirmedAtMillis: historyAtMillis,
    ...extra,
  };
}

async function setup(store) {
  const { lib } = await loadBackendWithFakeFirestore(store);
  return lib;
}

function assertCode(expected) {
  return error => {
    assert.equal(errorCodeAndDetails(error).code, expected);
    return true;
  };
}

test("GAP-011 history requires sign-in and clamps access to the authenticated payer", async () => {
  const store = new FakeFirestore({ payment_receipts: {
    r1: receipt("payer_01", 100),
    r2: receipt("payer_02", 200),
  } });
  const lib = await setup(store);
  await assert.rejects(() => lib.getMyPaymentReceiptHistory.run({}, {}), assertCode("unauthenticated"));
  const result = await lib.getMyPaymentReceiptHistory.run({}, { auth: { uid: "payer_01", token: {} } });
  assert.deepEqual(result.receipts.map(row => row.receiptId), ["r1"]);
  assert.equal(result.receipts[0].payerUid, "payer_01");
  assert.equal(result.hasMore, false);
  assert.equal(result.nextCursor, null);
});

test("GAP-011 history paginates newest-first with a verified payer-owned cursor", async () => {
  const store = new FakeFirestore({ payment_receipts: {
    r_003: receipt("payer_01", 300),
    r_002: receipt("payer_01", 200),
    r_001: receipt("payer_01", 100),
    private_004: receipt("payer_02", 400),
  } });
  const lib = await setup(store);
  const caller = { auth: { uid: "payer_01", token: {} } };
  const first = await lib.getMyPaymentReceiptHistory.run({ limit: 2 }, caller);
  assert.deepEqual(first.receipts.map(row => row.receiptId), ["r_003", "r_002"]);
  assert.equal(first.hasMore, true);
  assert.deepEqual(first.nextCursor, { historyAtMillis: 200, receiptId: "r_002" });
  const second = await lib.getMyPaymentReceiptHistory.run({ limit: 2, cursor: first.nextCursor }, caller);
  assert.deepEqual(second.receipts.map(row => row.receiptId), ["r_001"]);
  assert.equal(second.hasMore, false);
  assert.equal(second.nextCursor, null);
});

test("GAP-011 pagination rejects malformed and cross-payer cursors", async () => {
  const store = new FakeFirestore({ payment_receipts: {
    own: receipt("payer_01", 300),
    other: receipt("payer_02", 200),
  } });
  const lib = await setup(store);
  const caller = { auth: { uid: "payer_01", token: {} } };
  await assert.rejects(() => lib.getMyPaymentReceiptHistory.run({ limit: 0 }, caller), assertCode("invalid-argument"));
  await assert.rejects(() => lib.getMyPaymentReceiptHistory.run({ cursor: { historyAtMillis: 200, receiptId: "other" } }, caller), assertCode("invalid-argument"));
  await assert.rejects(() => lib.getMyPaymentReceiptHistory.run({ cursor: { historyAtMillis: 1.5, receiptId: "own" } }, caller), assertCode("invalid-argument"));
});

test("GAP-011 receipt detail hides guessed receipts owned by another payer", async () => {
  const store = new FakeFirestore({ payment_receipts: {
    own: receipt("payer_01", 300),
    other: receipt("payer_02", 200),
  } });
  const lib = await setup(store);
  const owner = { auth: { uid: "payer_01", token: {} } };
  const stranger = { auth: { uid: "payer_03", token: {} } };
  assert.equal((await lib.getMyPaymentReceipt.run({ receiptId: "own" }, owner)).receiptId, "own");
  await assert.rejects(() => lib.getMyPaymentReceipt.run({ receiptId: "other" }, stranger), assertCode("not-found"));
  await assert.rejects(() => lib.getMyPaymentReceipt.run({ receiptId: "missing" }, owner), assertCode("not-found"));
  assert.equal((await lib.getMyPaymentReceipt.run({ receiptId: "other" }, PAYMENT_ADMIN)).receiptId, "other");
  await assert.rejects(() => lib.getMyPaymentReceipt.run({ receiptId: "other" }, PAYMENT_ADMIN_NO_MFA), assertCode("not-found"));

  const auditEntries = [...(store.collections.get("sensitive_access_ledger")?.values() ?? [])]
    .flatMap(row => row.entries ?? []);
  assert.equal(auditEntries.length, 3, "owner reads stay private; cross-payer and non-MFA admin attempts are recorded");
  assert.ok(auditEntries.some(entry =>
    entry.actorUid === "payer_03" && entry.recordType === "payment_record" &&
    entry.outcome === "DENIED" && entry.purposeRef === "payment_receipt:other" && entry.resultCount === 0));
  assert.ok(auditEntries.some(entry =>
    entry.actorUid === "payment_admin_01" && entry.recordType === "payment_record" &&
    entry.outcome === "GRANTED" && entry.purposeRef === "payment_receipt:other" && entry.resultCount === 1));
  assert.ok(auditEntries.some(entry =>
    entry.actorUid === "payment_admin_no_mfa" && entry.recordType === "payment_record" &&
    entry.outcome === "DENIED" && entry.purposeRef === "payment_receipt:other" && entry.resultCount === 0));
});
