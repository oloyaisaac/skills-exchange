import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  discoverPostedJobIds,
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