import test from "node:test";
import assert from "node:assert/strict";
import { hasDeletionInvestigationBlocker, DELETION_REPORT_PAGE_SIZE, DELETION_REPORT_MAX_PER_ROLE } from "../../lib/accountDeletionInvestigations.js";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
const roles = ["subjectUid", "reportedBy"];
const context = () => ({ auth: { uid: "subject", token: { auth_time: Math.floor(Date.now() / 1000) } } });
const id = n => `report-${String(n).padStart(4, "0")}`;
const reports = (n, field) => Object.fromEntries(Array.from({ length: n }, (_, i) => [id(i), { [field]: "subject", status: "DISMISSED" }]));
const seed = extra => ({ users: { subject: { fullName: "Keep identity" } }, jobs: { done: { postedByUid: "subject", status: "COMPLETED" } },
  "jobs/done/messages": { evidence: { senderId: "subject", text: "Keep evidence" } }, ...extra });
async function blocked(db) {
  const { lib } = await loadBackendWithFakeFirestore(db);const before = structuredClone([...db.collections]);
  await assert.rejects(lib.deleteMyAccount.run({ uid: "other", jobIds: [], blockers: [] }, context()), e => {
    assert.equal(e.code, "failed-precondition");assert.equal(e.details?.code, "DELETION_BLOCKED");
    assert.deepEqual(e.details?.blockers, ["ACTIVE_INVESTIGATION"]);assert.match(e.message, /review/i);
    assert.equal(e.message.includes("private-case"), false);return true;
  });
  assert.deepEqual(db.writes, []);for (const [path, rows] of before) assert.deepEqual(db.rows(path), rows);
}
test("FULL-044: subject and reporter investigations block for live, missing and future report states", async () => {
  for (const field of roles) for (const status of [undefined, null, "", "OPEN", "TRIAGING", "FUTURE_STATE", "dismissed", "DISMISSED ", 1, ["DISMISSED"]]) {
    await blocked(new FakeFirestore(seed({ reports: { r: { [field]: "subject", ...(status === undefined ? {} : { status }) } } })));
  }
});
test("FULL-044: wallet reconciliation has no status-only clearance or accidental subject-type alias", async () => {
  for (const status of [undefined, "AWAITING_EVIDENCE", "UNKNOWN", "RESOLVED", "CLOSED"]) {
    await blocked(new FakeFirestore(seed({ reconciliation_cases: { "private-case": { subjectId: "subject", subjectType: "WALLET", ...(status === undefined ? {} : { status }) } } })));
  }
  const db = new FakeFirestore(seed({ reconciliation_cases: { other: { subjectId: "subject", subjectType: "PAYOUT" }, foreign: { subjectId: "other", subjectType: "WALLET" } } }));
  assert.equal(await hasDeletionInvestigationBlocker(db, "subject"), false);assert.deepEqual(db.writes, []);
});
test("FULL-044: terminal reports and foreign investigations clear only the investigation predicate", async () => {
  for (const field of roles) for (const status of ["ACTIONED", "DISMISSED"]) {
    const db = new FakeFirestore(seed({ reports: { r: { [field]: "subject", status }, foreign: { subjectUid: "other", reportedBy: "someone-else", status: "OPEN" } } }));
    assert.equal(await hasDeletionInvestigationBlocker(db, "subject"), false);assert.deepEqual(db.writes, []);
  }
});
test("FULL-044: investigation tail and exact-page EOF cannot be hidden by terminal report history", async () => {
  for (const field of roles) {
    const n = DELETION_REPORT_PAGE_SIZE * 2 + 1;const rows = reports(n, field);rows[id(n - 1)].status = "TRIAGING";
    await blocked(new FakeFirestore(seed({ reports: rows })));
    for (const count of [0, DELETION_REPORT_PAGE_SIZE, DELETION_REPORT_MAX_PER_ROLE]) {
      const db = new FakeFirestore(seed({ reports: reports(count, field) }));
      assert.equal(await hasDeletionInvestigationBlocker(db, "subject"), false);
      assert.equal(db.reads.filter(r => r.filters?.some(f => f.field === field)).length, Math.floor(count / DELETION_REPORT_PAGE_SIZE) + 1);
    }
    await blocked(new FakeFirestore(seed({ reports: reports(DELETION_REPORT_MAX_PER_ROLE + 1, field) })));
  }
});
test("FULL-044: wallet and first/later role-specific report discovery outages fail closed", async () => {
  for (const [collectionName, field, failAt] of [["reconciliation_cases", "subjectId", 1], ...roles.flatMap(field => [["reports", field, 1], ["reports", field, 2]])]) {
    const db = new FakeFirestore(seed({ reports: reports(DELETION_REPORT_PAGE_SIZE + 1, field) }));
    const collection = db.collection.bind(db);let calls = 0;
    db.collection = name => {
      const ref = collection(name);if (name !== collectionName) return ref;const where = ref.where.bind(ref);
      ref.where = (...args) => {
        if (args[0] === field && ++calls === failAt) throw Error("injected investigation outage");return where(...args);
      };return ref;
    };
    await blocked(db);
  }
});
test("FULL-044: asynchronous investigation page failures cannot masquerade as exhausted histories", async () => {
  for (const field of roles) {
    const db = new FakeFirestore(seed({ reports: reports(DELETION_REPORT_PAGE_SIZE + 1, field) }));
    const collection = db.collection.bind(db);let pages = 0;
    db.collection = name => {
      const ref = collection(name);if (name !== "reports") return ref;const where = ref.where.bind(ref);
      ref.where = (...args) => {
        const query = where(...args);if (args[0] !== field) return query;const orderBy = query.orderBy.bind(query);
        query.orderBy = (...order) => {
          const ordered = orderBy(...order);const limit = ordered.limit.bind(ordered);
          ordered.limit = size => {
            const page = limit(size);
            if (++pages === 2) page.startAfter = () => ({ get: async () => { throw Error("injected async later-page outage"); } });
            return page;
          };return ordered;
        };return query;
      };return ref;
    };
    await blocked(db);assert.equal(pages, 2);
  }
});

test("FULL-044: deleted report cursor retains bounds to a later investigation", async () => {
  for (const field of roles) {
    const n = DELETION_REPORT_PAGE_SIZE + 1;const rows = reports(n, field);rows[id(n - 1)].status = "OPEN";
    const db = new FakeFirestore(seed({ reports: rows }));const collection = db.collection.bind(db);let calls = 0;
    db.collection = name => {
      const ref = collection(name);if (name !== "reports") return ref;const where = ref.where.bind(ref);
      ref.where = (...args) => { if (args[0] === field && ++calls === 2) db.rows("reports").delete(id(DELETION_REPORT_PAGE_SIZE - 1));return where(...args); };return ref;
    };
    assert.equal(await hasDeletionInvestigationBlocker(db, "subject"), true);assert.equal(calls, 2);assert.deepEqual(db.writes, []);
  }
});
test("FULL-044: concurrent refused erasures preserve investigation evidence and auth precedes lookup", async () => {
  const db = new FakeFirestore(seed({ reports: { r: { subjectUid: "subject", status: "OPEN" } } }));
  const { lib } = await loadBackendWithFakeFirestore(db);
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => lib.deleteMyAccount.run({}, context())));
  assert.ok(results.every(r => r.status === "rejected" && r.reason.details?.blockers.includes("ACTIVE_INVESTIGATION")));assert.deepEqual(db.writes, []);
  const reads = db.reads.length;
  await assert.rejects(lib.deleteMyAccount.run({}, {}), e => e.code === "unauthenticated");
  await assert.rejects(lib.deleteMyAccount.run({}, { auth: { uid: "subject", token: { auth_time: 1 } } }), e => e.details?.code === "REAUTH_REQUIRED");
  assert.equal(db.reads.length, reads);
});
