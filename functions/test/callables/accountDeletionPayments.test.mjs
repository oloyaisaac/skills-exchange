import test from "node:test";
import assert from "node:assert/strict";
import {
  hasDeletionPaymentBlocker,
  DELETION_COLLECTION_JOB_PAGE_SIZE,
  DELETION_COLLECTION_MAX_JOBS_PER_ROLE,
} from "../../lib/accountDeletionPayments.js";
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

test("FULL-044: job-linked collections without clientUid block canonical participants and legacy owner fallback for every status", async () => {
  const participants = [
    { label: "postedByUid", job: { postedByUid: "subject", assignedProviderUid: "another-worker" } },
    { label: "assignedProviderUid", job: { postedByUid: "another-user", assignedProviderUid: "subject" } },
    { label: "clientId-missing-canonical", job: { clientId: "subject", assignedProviderUid: "another-worker" } },
    { label: "clientId-empty-canonical", job: { postedByUid: "", clientId: "subject", assignedProviderUid: "another-worker" } },
  ];
  for (const { label, job } of participants) for (const status of statuses) {
    const jobId = `legacy-collection-${label}`;
    const transaction = { jobId, ...(status === undefined ? {} : { status }) };
    await blocked(new FakeFirestore({ ...seed(), jobs: { [jobId]: { ...job, status: "COMPLETED" } }, momo_transactions: { legacy: transaction } }));
  }
  const canonicalOwnerWins = new FakeFirestore({
    jobs: { linked: { postedByUid: "another-user", clientId: "subject", status: "COMPLETED" } },
    momo_transactions: { legacy: { jobId: "linked", status: "UNKNOWN" } },
  });
  assert.equal(await hasDeletionPaymentBlocker(canonicalOwnerWins, "subject"), false,
    "a stale clientId alias cannot override a different canonical postedByUid");
  const malformedCanonicalOwner = new FakeFirestore({
    jobs: { linked: { postedByUid: 42, clientId: "subject", status: "COMPLETED" } },
    momo_transactions: { legacy: { jobId: "linked", status: "FAILED" } },
  });
  assert.equal(await hasDeletionPaymentBlocker(malformedCanonicalOwner, "subject"), true,
    "a malformed canonical owner cannot make a matching legacy alias appear clear");
});

test("FULL-044: job-linked collection scan pages canonical and legacy owner/worker inventories to later evidence", async () => {
  for (const field of ["postedByUid", "clientId", "assignedProviderUid"]) {
    const count = DELETION_COLLECTION_JOB_PAGE_SIZE * 2 + 1;
    const rows = Object.fromEntries(Array.from({ length: count }, (_, index) => {
      const id = `legacy-job-${String(index).padStart(4, "0")}`;
      return [id, { [field]: "subject", status: "COMPLETED" }];
    }));
    const lastJobId = `legacy-job-${String(count - 1).padStart(4, "0")}`;
    const db = new FakeFirestore({ jobs: rows, momo_transactions: { legacy: { jobId: lastJobId } } });
    assert.equal(await hasDeletionPaymentBlocker(db, "subject"), true);
    const pages = db.reads.filter(read => read.collection === "jobs" && read.filters?.some(filter => filter.field === field));
    assert.equal(pages.length, 3, `${field} page count`);
    assert.ok(pages.every(page => page.limit === DELETION_COLLECTION_JOB_PAGE_SIZE));
  }
});

test("FULL-044: job-linked collection scan exhausts exact limits and blocks inventory overflow", async () => {
  const fields = ["postedByUid", "clientId", "assignedProviderUid"];
  const rowsFor = (count, field) => Object.fromEntries(Array.from({ length: count }, (_, index) => [
    `job-${String(index).padStart(4, "0")}`, { [field]: "subject", status: "COMPLETED" },
  ]));
  for (const field of fields) {
    for (const count of [0, DELETION_COLLECTION_JOB_PAGE_SIZE, DELETION_COLLECTION_MAX_JOBS_PER_ROLE]) {
      const db = new FakeFirestore({ jobs: rowsFor(count, field) });
      assert.equal(await hasDeletionPaymentBlocker(db, "subject"), false, `${field} inventory ${count}`);
      const pages = db.reads.filter(read => read.collection === "jobs" && read.filters?.some(filter => filter.field === field));
      assert.equal(pages.length, Math.floor(count / DELETION_COLLECTION_JOB_PAGE_SIZE) + 1, `${field} exact EOF`);
      assert.ok(pages.every(page => page.limit === DELETION_COLLECTION_JOB_PAGE_SIZE));
    }
    const overflow = new FakeFirestore({ jobs: rowsFor(DELETION_COLLECTION_MAX_JOBS_PER_ROLE + 1, field) });
    assert.equal(await hasDeletionPaymentBlocker(overflow, "subject"), true, `${field} overflow blocks`);
  }
  const overlapping = new FakeFirestore({ jobs: Object.fromEntries(Array.from({ length: DELETION_COLLECTION_MAX_JOBS_PER_ROLE }, (_, index) => [
    `overlap-${String(index).padStart(4, "0")}`, { postedByUid: "subject", clientId: "subject" },
  ])) });
  assert.equal(await hasDeletionPaymentBlocker(overlapping, "subject"), false,
    "overlapping canonical and legacy aliases count once toward the distinct owner budget");
  assert.equal(overlapping.reads.filter(read => read.collection === "momo_transactions" &&
    read.filters?.some(filter => filter.field === "jobId")).length, DELETION_COLLECTION_MAX_JOBS_PER_ROLE,
  "the same job is probed only once across participant aliases");
  const ownerRoleOverflow = new FakeFirestore({ jobs: {
    ...Object.fromEntries(Array.from({ length: 120 }, (_, index) => [
      `canonical-owner-${String(index).padStart(4, "0")}`, { postedByUid: "subject" },
    ])),
    ...Object.fromEntries(Array.from({ length: 81 }, (_, index) => [
      `legacy-owner-${String(index).padStart(4, "0")}`, { clientId: "subject" },
    ])),
  } });
  assert.equal(await hasDeletionPaymentBlocker(ownerRoleOverflow, "subject"), true,
    "combined distinct owner aliases above 200 must block even when each query is within its own cap");
});

test("FULL-044: job-linked collection discovery and evidence read failures block", async () => {
  for (const failure of ["job-discovery", "legacy-owner-discovery", "collection-query"]) {
    const jobId = "legacy-collection-job";
    const job = failure === "legacy-owner-discovery"
      ? { clientId: "subject", status: "COMPLETED" }
      : { postedByUid: "subject", status: "COMPLETED" };
    const db = new FakeFirestore({ jobs: { [jobId]: job } });
    const collection = db.collection.bind(db);
    db.collection = name => {
      const ref = collection(name);
      if (failure === "job-discovery" && name === "jobs") throw Error("injected job discovery failure");
      if (failure === "legacy-owner-discovery" && name === "jobs") {
        const where = ref.where.bind(ref);
        ref.where = (...args) => {
          if (args[0] === "clientId") throw Error("injected legacy owner discovery failure");
          return where(...args);
        };
      }
      if (failure === "collection-query" && name === "momo_transactions") {
        const where = ref.where.bind(ref);
        ref.where = (...args) => {
          const query = where(...args);
          if (args[0] === "jobId") query.limit = () => ({ get: async () => { throw Error("injected collection query failure"); } });
          return query;
        };
      }
      return ref;
    };
    assert.equal(await hasDeletionPaymentBlocker(db, "subject"), true, failure);
    assert.deepEqual(db.writes, []);
  }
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
    const reads = db.reads.filter(read => bindings.some(([collection, field]) =>
      read.collection === collection && read.filters?.length === 1 && read.filters[0].field === field));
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
