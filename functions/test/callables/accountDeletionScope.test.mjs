import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  discoverPostedJobIds,
  discoverAssignedJobIds,
  DELETION_JOB_PAGE_SIZE,
  DELETION_JOB_MAX_PER_ROLE,
} from "../../lib/accountDeletionJobs.js";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const context = () => ({ auth: { uid: "resident", token: { auth_time: Math.floor(Date.now() / 1000) } } });
const id = n => `job-${String(n).padStart(4, "0")}`;

// The deletion callable purges Cloud Storage before it reports. Storage credentials do not exist in
// this sandbox, and reaching for the real bucket would be a network call rather than a scope test, so
// the bucket factory is made to fail deterministically (it is caught and counted as pending, which is
// exactly the incomplete-purge path the callable reports).
function disableStorage(admin) {
  Object.defineProperty(admin, "storage", {
    configurable: true,
    value: () => {
      throw new Error("storage disabled in test");
    },
  });
}

test("FULL-045: discovery returns only jobs this account posted, ordered, and writes nothing", async () => {
  const db = new FakeFirestore({
    jobs: {
      [id(0)]: { postedByUid: "resident", status: "COMPLETED" },
      [id(1)]: { postedByUid: "resident", status: "CANCELLED" },
      [id(2)]: { assignedProviderUid: "resident", status: "COMPLETED" },
      [id(3)]: { postedByUid: "someone-else", status: "COMPLETED" },
    },
  });
  assert.deepEqual(await discoverPostedJobIds(db, "resident"), { ok: true, jobIds: [id(0), id(1)] });
  assert.deepEqual(db.writes, []);
});

test("FULL-045: discovery fails closed when the posted inventory exceeds the budget", async () => {
  const rows = {};
  for (let i = 0; i < DELETION_JOB_MAX_PER_ROLE + 1; i++) rows[id(i)] = { postedByUid: "resident", status: "COMPLETED" };
  const db = new FakeFirestore({ jobs: rows });
  assert.deepEqual(await discoverPostedJobIds(db, "resident"), { ok: false, reason: "too_many_jobs" });
  assert.deepEqual(db.writes, []);
});

test("FULL-045: discovery fails closed on an unreadable inventory", async () => {
  const db = new FakeFirestore({ jobs: { [id(0)]: { postedByUid: "resident", status: "COMPLETED" } } });
  const collection = db.collection.bind(db);
  db.collection = name => {
    const ref = collection(name);
    if (name !== "jobs") return ref;
    const where = ref.where.bind(ref);
    ref.where = (...args) => {
      const query = where(...args);
      if (args[0] !== "postedByUid") return query;
      const orderBy = query.orderBy.bind(query);
      query.orderBy = () => {
        throw new Error("injected discovery failure");
      };
      return query;
    };
    return ref;
  };
  assert.deepEqual(await discoverPostedJobIds(db, "resident"), { ok: false, reason: "read_failed" });
  assert.deepEqual(db.writes, []);
});

test("FULL-045: the deletion callable purges a terminal posted job the caller never listed", async () => {
  const db = new FakeFirestore({
    users: { resident: { fullName: "Resident" } },
    jobs: {
      [id(0)]: { postedByUid: "resident", status: "COMPLETED" },
      foreign: { postedByUid: "someone-else", status: "COMPLETED" },
    },
    [`jobs/${id(0)}/messages`]: { m1: { senderId: "resident", text: "posted conversation" } },
    [`jobs/foreign/messages`]: { m2: { senderId: "someone-else", text: "not mine" } },
  });
  const { lib, admin } = await loadBackendWithFakeFirestore(db);
  disableStorage(admin);

  // The caller supplies only a foreign job and omits the posted one entirely. A caller-supplied list
  // must not define scope: the server-discovered posted job is still purged.
  await assert.rejects(lib.deleteMyAccount.run({ jobIds: ["foreign"] }, context()), e => {
    assert.equal(e.code, "internal", "storage is unavailable, so the purge is reported incomplete");
    return true;
  });

  assert.equal(db.rows("jobs").has(id(0)), false, "the server-discovered posted job document is removed");
  assert.equal(db.rows(`jobs/${id(0)}/messages`).size, 0, "the posted job's messages are removed");
  assert.equal(db.rows("jobs").has("foreign"), true, "a caller-supplied foreign job is never deleted");
  assert.equal(db.rows(`jobs/foreign/messages`).size, 1, "a foreign job's messages are untouched");
});

test("FULL-045: discovery stays bounded to the documented page size and budget", () => {
  assert.equal(DELETION_JOB_PAGE_SIZE, 50);
  assert.equal(DELETION_JOB_MAX_PER_ROLE, 200);
});

test("FULL-045: the deletion callable uses server discovery and fails closed on an incomplete scope", () => {
  const sourceTs = readFileSync(join(here, "..", "..", "src", "index.ts"), "utf8");
  const body = sourceTs.slice(sourceTs.indexOf("deleteMyAccount"));
  assert.match(body, /discoverPostedJobIds\(db, uid\)/, "the callable must discover posted jobs server-side");
  assert.match(body, /DELETION_SCOPE_UNAVAILABLE/, "an incomplete discovered scope must refuse before purge");
  // The client-supplied loop may only merge verified ids; it must not be the first source of scope.
  assert.ok(
    body.indexOf("discoverPostedJobIds") < body.indexOf("const requestedJobIds"),
    "server discovery must precede (and be authoritative over) any caller-supplied job ids"
  );
  const sourceLib = readFileSync(join(here, "..", "..", "lib", "index.js"), "utf8");
  assert.ok(sourceLib.includes("discoverPostedJobIds"), "the compiled callable must use discovery");
});
test("FULL-045: assigned-job discovery returns only jobs this account worked on, ordered, read-only", async () => {
  const db = new FakeFirestore({
    jobs: {
      [id(0)]: { postedByUid: "resident", assignedProviderUid: "worker", status: "COMPLETED" },
      [id(1)]: { postedByUid: "someone-else", assignedProviderUid: "worker", status: "COMPLETED" },
      [id(2)]: { postedByUid: "worker", assignedProviderUid: "someone-else", status: "COMPLETED" },
      [id(3)]: { postedByUid: "someone-else", assignedProviderUid: "another", status: "COMPLETED" },
    },
  });
  assert.deepEqual(await discoverAssignedJobIds(db, "worker"), { ok: true, jobIds: [id(0), id(1)] });
  assert.deepEqual(db.writes, []);
});

test("FULL-045: assigned-job discovery fails closed on overflow and unreadable inventory", async () => {
  const rows = {};
  for (let i = 0; i < DELETION_JOB_MAX_PER_ROLE + 1; i++) rows[id(i)] = { assignedProviderUid: "worker", status: "COMPLETED" };
  const db = new FakeFirestore({ jobs: rows });
  assert.deepEqual(await discoverAssignedJobIds(db, "worker"), { ok: false, reason: "too_many_jobs" });
  assert.deepEqual(db.writes, []);

  const unreadable = new FakeFirestore({ jobs: { [id(0)]: { assignedProviderUid: "worker", status: "COMPLETED" } } });
  const collection = unreadable.collection.bind(unreadable);
  unreadable.collection = name => {
    const ref = collection(name);
    if (name !== "jobs") return ref;
    const where = ref.where.bind(ref);
    ref.where = (...args) => {
      const query = where(...args);
      if (args[0] !== "assignedProviderUid") return query;
      const orderBy = query.orderBy.bind(query);
      query.orderBy = () => {
        throw new Error("injected assigned discovery failure");
      };
      return query;
    };
    return ref;
  };
  assert.deepEqual(await discoverAssignedJobIds(unreadable, "worker"), { ok: false, reason: "read_failed" });
});

test("FULL-045: assigned-job erasure removes only this account's own messages and keeps the other party's job", async () => {
  const workerContext = () => ({ auth: { uid: "worker", token: { auth_time: Math.floor(Date.now() / 1000) } } });
  const db = new FakeFirestore({
    users: { worker: { fullName: "Worker" }, resident: { fullName: "Resident" } },
    jobs: {
      assigned_job: { postedByUid: "resident", assignedProviderUid: "worker", status: "COMPLETED" },
      posted_job: { postedByUid: "worker", status: "COMPLETED" },
    },
    "jobs/assigned_job/messages": {
      mine: { senderId: "worker", text: "my message in their job" },
      theirs: { senderId: "resident", text: "their message" },
    },
    "jobs/posted_job/messages": { a: { senderId: "worker", text: "posted conversation" } },
  });
  const { lib, admin } = await loadBackendWithFakeFirestore(db);
  disableStorage(admin);

  await assert.rejects(lib.deleteMyAccount.run({}, workerContext()), e => {
    assert.equal(e.code, "internal");
    return true;
  });

  // Assigned job: own message purged, the other party's message and the job document survive.
  assert.deepEqual([...db.rows("jobs/assigned_job/messages").keys()], ["theirs"]);
  assert.equal(db.rows("jobs").has("assigned_job"), true, "the other party's job is never deleted");
  // Posted job: document and all messages are purged wholesale.
  assert.equal(db.rows("jobs").has("posted_job"), false);
  assert.equal(db.rows("jobs/posted_job/messages").size, 0);
});

test("FULL-045: both server discoveries resolve before the deletion lock", () => {
  const sourceTs = readFileSync(join(here, "..", "..", "src", "index.ts"), "utf8");
  const body = sourceTs.slice(sourceTs.indexOf("deleteMyAccount"));
  const posted = body.indexOf("discoverPostedJobIds(db, uid)");
  const assigned = body.indexOf("discoverAssignedJobIds(db, uid)");
  const lock = body.indexOf('const deletionLockRef = db.collection("account_deletion_locks")');
  assert.ok(posted >= 0 && assigned >= 0, "both inventories must be discovered");
  assert.ok(posted < lock && assigned < lock, "discovery must complete before the destructive lock is written");
  assert.match(body, /assignedJobIds/, "the discovered assigned inventory must drive the own-message purge");
});
