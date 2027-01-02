import test from "node:test";
import assert from "node:assert/strict";
import { hasDeletionJobBlocker, DELETION_JOB_PAGE_SIZE, DELETION_JOB_MAX_PER_ROLE } from "../../lib/accountDeletionJobs.js";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
const roles = ["postedByUid", "assignedProviderUid"];
const context = () => ({ auth: { uid: "subject", token: { auth_time: Math.floor(Date.now() / 1000) } } });
const id = n => `job-${String(n).padStart(4, "0")}`;
const jobs = (n, field) => Object.fromEntries(Array.from({ length: n }, (_, i) => [id(i), { [field]: "subject", status: "COMPLETED" }]));
const seed = rows => ({ users: { subject: { fullName: "Keep identity" } }, jobs: rows,
  [`jobs/${id(0)}/messages`]: { evidence: { senderId: "subject", text: "Keep conversation" } } });
async function blocked(db) {
  const { lib } = await loadBackendWithFakeFirestore(db);const before = structuredClone([...db.collections]);
  await assert.rejects(lib.deleteMyAccount.run({ jobIds: [], uid: "other", blockers: [] }, context()), e => {
    assert.equal(e.code, "failed-precondition");assert.equal(e.details?.code, "DELETION_BLOCKED");
    assert.ok(e.details?.blockers.includes("OPEN_JOB"));assert.match(e.message, /review/i);return true;
  });
  assert.deepEqual(db.writes, []);for (const [path, rows] of before) assert.deepEqual(db.rows(path), rows);
}
test("FULL-044: both canonical participants are blocked for current cloud and local active states", async () => {
  for (const field of roles) for (const status of ["DRAFT", "POSTED", "REQUESTED", "QUOTING", "QUOTED", "QUOTE_ACCEPTED", "FUNDING_PENDING",
    "WORKER_SELECTED", "ACCEPTED", "ACCEPTED_FUNDED", "WORKER_EN_ROUTE", "ARRIVED", "IN_PROGRESS", "DISPUTED", "PAUSED", "PROOF_SUBMITTED"]) {
    await blocked(new FakeFirestore(seed({ [id(0)]: { [field]: "subject", status } })));
  }
});
test("FULL-044: missing malformed and future statuses remain visible to the connected job gate", async () => {
  for (const field of roles) for (const status of [undefined, null, "", "FUTURE_STATE", 1, ["COMPLETED"], { value: "COMPLETED" }, "completed", "COMPLETED "]) {
    await blocked(new FakeFirestore(seed({ [id(0)]: { [field]: "subject", ...(status === undefined ? {} : { status }) } })));
  }
});
test("FULL-044: recognized terminal participants and unrelated active jobs do not create a lifecycle blocker", async () => {
  for (const field of roles) for (const status of ["COMPLETED", "PAYMENT_RELEASED", "RELEASED", "CANCELLED", "CANCELED", "EXPIRED"]) {
    const db = new FakeFirestore(seed({ [id(0)]: { [field]: "subject", status }, unrelated: { postedByUid: "other", assignedProviderUid: "another", status: "REQUESTED" } }));
    assert.equal(await hasDeletionJobBlocker(db, "subject"), false);assert.deepEqual(db.writes, []);
  }
});
test("FULL-044: active jobs after two terminal pages block in both roles", async () => {
  for (const field of roles) {
    const n = DELETION_JOB_PAGE_SIZE * 2 + 1;const rows = jobs(n, field);rows[id(n - 1)].status = "QUOTE_ACCEPTED";
    await blocked(new FakeFirestore(seed(rows)));
  }
});
test("FULL-044: exact per-role budget is exhausted but overflow cannot clear a terminal prefix", async () => {
  for (const field of roles) {
    for (const n of [0, DELETION_JOB_PAGE_SIZE, DELETION_JOB_MAX_PER_ROLE]) {
      const db = new FakeFirestore(seed(jobs(n, field)));assert.equal(await hasDeletionJobBlocker(db, "subject"), false);
      const reads = db.reads.filter(r => r.filters?.some(f => f.field === field));
      assert.equal(reads.length, Math.floor(n / DELETION_JOB_PAGE_SIZE) + 1);assert.ok(reads.every(r => r.limit === DELETION_JOB_PAGE_SIZE));
    }
    await blocked(new FakeFirestore(seed(jobs(DELETION_JOB_MAX_PER_ROLE + 1, field))));
  }
});
test("FULL-044: first and later discovery page outages block without erasure for either participant", async () => {
  for (const field of roles) for (const failAt of [1, 2]) {
    const db = new FakeFirestore(seed(jobs(DELETION_JOB_PAGE_SIZE + 1, field)));const collection = db.collection.bind(db);let calls = 0;
    db.collection = name => {
      const ref = collection(name);if (name !== "jobs") return ref;const where = ref.where.bind(ref);
      ref.where = (...args) => {
        const query = where(...args);if (args[0] !== field) return query;const orderBy = query.orderBy.bind(query);
        query.orderBy = (...order) => { if (++calls === failAt) throw Error("injected discovery failure");return orderBy(...order); };return query;
      };return ref;
    };
    await blocked(db);
  }
});
test("FULL-044: deleted discovery cursor still reaches a later active job", async () => {
  for (const field of roles) {
    const n = DELETION_JOB_PAGE_SIZE + 1;const rows = jobs(n, field);rows[id(n - 1)].status = "REQUESTED";
    const db = new FakeFirestore(seed(rows));const collection = db.collection.bind(db);let reads = 0;
    db.collection = name => {
      const ref = collection(name);if (name !== "jobs") return ref;const where = ref.where.bind(ref);
      ref.where = (...args) => { if (args[0] === field && ++reads === 2) db.rows("jobs").delete(id(DELETION_JOB_PAGE_SIZE - 1));return where(...args); };return ref;
    };
    assert.equal(await hasDeletionJobBlocker(db, "subject"), true);assert.equal(reads, 2);assert.deepEqual(db.writes, []);
  }
});
test("FULL-044: duplicate concurrent active-job deletion stays read-only and auth precedes discovery", async () => {
  const db = new FakeFirestore(seed({ [id(0)]: { postedByUid: "subject", status: "REQUESTED" } }));
  const { lib } = await loadBackendWithFakeFirestore(db);
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => lib.deleteMyAccount.run({}, context())));
  assert.ok(results.every(r => r.status === "rejected" && r.reason.details?.blockers.includes("OPEN_JOB")));assert.deepEqual(db.writes, []);
  const reads = db.reads.length;
  await assert.rejects(lib.deleteMyAccount.run({}, {}), e => e.code === "unauthenticated");
  await assert.rejects(lib.deleteMyAccount.run({}, { auth: { uid: "subject", token: { auth_time: 1 } } }), e => e.details?.code === "REAUTH_REQUIRED");
  assert.equal(db.reads.length, reads);
});
