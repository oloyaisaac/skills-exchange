import test from "node:test";
import assert from "node:assert/strict";
import { hasDeletionRefundBlocker, DELETION_REFUND_JOB_PAGE_SIZE, DELETION_REFUND_MAX_JOBS } from "../../lib/accountDeletionRefunds.js";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const context = () => ({ auth: { uid: "customer", token: { auth_time: Math.floor(Date.now() / 1000) } } });
const jobId = n => `job-${String(n).padStart(4, "0")}`;
const jobs = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [jobId(i), { postedByUid: "customer", status: "CANCELLED" }]));
const seed = (n = 1) => ({ users: { customer: { fullName: "Keep account" } }, jobs: jobs(n),
  [`jobs/${jobId(0)}/messages`]: { m: { senderId: "customer", text: "Keep evidence" } } });
const statuses = [undefined, null, "", "RESERVED", "PENDING", "PROCESSING", "UNKNOWN", "NEEDS_RECONCILIATION", "FAILED", "SUCCESS", "SUCCESSFUL"];
async function blocked(db, data = {}) {
  const { lib } = await loadBackendWithFakeFirestore(db);
  const before = structuredClone([...db.collections]);
  await assert.rejects(lib.deleteMyAccount.run({ jobIds: [], ...data }, context()), e => {
    assert.equal(e.code, "failed-precondition");assert.equal(e.details?.code, "DELETION_BLOCKED");
    assert.ok(e.details?.blockers.includes("OUTSTANDING_REFUND"));
    assert.match(e.message, /review/i);assert.equal(e.message.includes("private-refund-id"), false);return true;
  });
  assert.deepEqual(db.writes, [], "no purge or audit writes before eligibility is resolved");
  for (const [path, rows] of before) assert.deepEqual(db.rows(path), rows);
}

test("FULL-044: operator-requested and actor-only refunds block customer deletion for every status", async () => {
  for (const status of statuses) for (const attribution of [{ actor: "operator" }, { actor: "operator", requestedBy: "operator" }]) {
    await blocked(new FakeFirestore({ ...seed(), refunds: { "private-refund-id": { jobId: jobId(0), ...attribution,
      ...(status === undefined ? {} : { status }) } } }), { uid: "other", jobIds: ["foreign-job"], blockers: [] });
  }
});

test("FULL-044: refund reservation lock alone blocks even if the refund document was lost", async () => {
  for (const lock of [{}, { version: 1 }, { version: "corrupt" }]) {
    await blocked(new FakeFirestore({ ...seed(), refund_reservation_locks: { [jobId(0)]: lock } }));
  }
});

test("FULL-044: directly attributed legacy refunds retain a fail-closed guard without a surviving job", async () => {
  for (const status of statuses) {
    await blocked(new FakeFirestore({ ...seed(0), refunds: { "private-refund-id": {
      requestedBy: "customer", ...(status === undefined ? {} : { status }), jobId: "missing-parent" } } }));
  }
});

test("FULL-044: refund after the first job page cannot be hidden by an empty caller job list", async () => {
  const n = DELETION_REFUND_JOB_PAGE_SIZE * 2 + 1;
  const db = new FakeFirestore({ ...seed(n), refunds: { "private-refund-id": { jobId: jobId(n - 1), actor: "operator", status: "RESERVED" } } });
  await blocked(db);
  const ordered = db.reads.filter(r => r.order?.length && r.filters?.some(f => f.field === "postedByUid"));
  assert.ok(ordered.length >= 3, JSON.stringify(ordered));
  assert.ok(ordered.every(r => r.limit === DELETION_REFUND_JOB_PAGE_SIZE));
});

test("FULL-044: empty and exact-limit inventories clear only after exhausting pages; overflow blocks", async () => {
  for (const n of [0, DELETION_REFUND_JOB_PAGE_SIZE, DELETION_REFUND_MAX_JOBS]) {
    const db = new FakeFirestore(seed(n));
    assert.equal(await hasDeletionRefundBlocker(db, "customer"), false, `exact supported inventory ${n}`);
    assert.deepEqual(db.writes, []);
    const pages = db.reads.filter(r => r.filters?.some(f => f.field === "postedByUid"));
    assert.equal(pages.length, Math.floor(n / DELETION_REFUND_JOB_PAGE_SIZE) + 1, "a full last page is not EOF");
  }
  await blocked(new FakeFirestore(seed(DELETION_REFUND_MAX_JOBS + 1)));
});

test("FULL-044: unrelated jobs/refunds/locks cannot block or be included through caller input", async () => {
  const db = new FakeFirestore({ ...seed(), jobs: { ...jobs(1), foreign: { postedByUid: "someone-else", assignedProviderUid: "customer", status: "COMPLETED" } },
    refunds: { other: { jobId: "foreign", requestedBy: "operator", status: "UNKNOWN" } }, refund_reservation_locks: { foreign: {} } });
  assert.equal(await hasDeletionRefundBlocker(db, "customer"), false);
  assert.deepEqual(db.writes, []);
  assert.equal(db.queriedDocIds.has("other"), false);
});

test("FULL-044: discovery, later-page, refund and reservation-lock read failures stop deletion before purge", async () => {
  for (const failure of ["jobs", "later-page", "refunds", "refund_reservation_locks"]) {
    const db = new FakeFirestore(seed(DELETION_REFUND_JOB_PAGE_SIZE + 1));
    const collection = db.collection.bind(db);let pages = 0;
    db.collection = name => {
      const ref = collection(name);
      if (name === "jobs" && (failure === "jobs" || failure === "later-page")) {
        const where = ref.where.bind(ref);
        ref.where = (...args) => {
          const query = where(...args);
          if (args[0] === "postedByUid") {
            const orderBy = query.orderBy.bind(query);
            query.orderBy = (...order) => {
              if (failure === "jobs" || ++pages > 1) throw Error("injected job discovery outage");
              return orderBy(...order);
            };
          }
          return query;
        };
      }
      if (failure === "refunds" && name === "refunds") {
        const where = ref.where.bind(ref);
        ref.where = (...args) => {
          const query = where(...args);
          if (args[0] === "jobId") query.limit = () => ({ get: async () => { throw Error("injected refund outage"); } });
          return query;
        };
      }
      if (failure === "refund_reservation_locks" && name === failure) {
        const doc = ref.doc.bind(ref);
        ref.doc = id => { const result = doc(id);result.get = async () => { throw Error("injected lock outage"); };return result; };
      }
      return ref;
    };
    await blocked(db);
  }
});

test("FULL-044: concurrent refund-blocked deletions are read-only and stale/missing sessions cannot bypass", async () => {
  const db = new FakeFirestore({ ...seed(), refunds: { r: { jobId: jobId(0), requestedBy: "operator", status: "UNKNOWN" } } });
  const { lib } = await loadBackendWithFakeFirestore(db);
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => lib.deleteMyAccount.run({}, context())));
  assert.ok(results.every(result => result.status === "rejected" && result.reason.details?.blockers.includes("OUTSTANDING_REFUND")));
  assert.deepEqual(db.writes, []);
  const reads = db.reads.length;
  await assert.rejects(lib.deleteMyAccount.run({}, {}), e => e.code === "unauthenticated");
  await assert.rejects(lib.deleteMyAccount.run({}, { auth: { uid: "customer", token: { auth_time: 1 } } }), e => e.details?.code === "REAUTH_REQUIRED");
  assert.equal(db.reads.length, reads);assert.deepEqual(db.writes, []);
});

test("FULL-044: deletion of a discovery cursor cannot hide a later customer refund or lock", async () => {
  for (const kind of ["refunds", "refund_reservation_locks"]) {
    const n = DELETION_REFUND_JOB_PAGE_SIZE * 2 + 1;
    const db = new FakeFirestore({ ...seed(n), [kind]: kind === "refunds"
      ? { r: { jobId: jobId(n - 1), actor: "operator" } } : { [jobId(n - 1)]: { version: 1 } } });
    const collection = db.collection.bind(db);let deleted = false;
    db.collection = name => {
      const ref = collection(name);
      if (name === "jobs") {
        const where = ref.where.bind(ref);
        ref.where = (...args) => {
          if (args[0] === "postedByUid" && !deleted && db.reads.some(r => r.filters?.some(f => f.field === "jobId"))) {
            // Concurrent deletion removes the old cursor DOCUMENT, not its already returned bounds.
            db.rows("jobs").delete(jobId(DELETION_REFUND_JOB_PAGE_SIZE - 1));deleted = true;
          }
          return where(...args);
        };
      }
      return ref;
    };
    assert.equal(await hasDeletionRefundBlocker(db, "customer"), true);
    assert.equal(deleted, true);assert.equal(db.rows(kind).size, 1);assert.deepEqual(db.writes, []);
  }
});
