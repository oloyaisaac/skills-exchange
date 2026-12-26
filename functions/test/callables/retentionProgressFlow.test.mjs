// FULL-046: execute the compiled scheduled function; FakeFirestore is not a real isolation/index test.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
// Initialize the SDK entry point before its internal validator (avoids its circular imports).
require("@google-cloud/firestore");
const { validateDocumentData } = require("@google-cloud/firestore/build/src/write-batch.js");
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

// Match the real add() serialization boundary: the fake used to accept undefined report fields.
// This is the installed SDK's validator, with default strict undefined handling, not a new sanitizer.
async function loadRetentionBackend(fake) {
  const collection = fake.collection.bind(fake);
  fake.collection = path => {
    const ref = collection(path);
    if (path === "retention_reports") {
      const add = ref.add.bind(ref);
      ref.add = data => {
        validateDocumentData("data", data, false, false);
        return add(data);
      };
    }
    return ref;
  };
  return loadBackendWithFakeFirestore(fake);
}

const old = Date.now() - 500 * 86_400_000;
const incident = (extra = {}) => ({ raisedAt: old, status: "CLEARED", notes: "private", ...extra });
const many = (count, shape) => Object.fromEntries(Array.from({ length: count }, (_, i) => [
  `r${String(i).padStart(4, "0")}`, shape(i),
]));
const reportFor = (fake, category) => [...fake.rows("retention_reports").values()]
  .filter(row => row.categories).at(-1).categories.find(row => row.id === category);
const cursorFor = fake => fake.rows("retention_sweep_cursors").get("sos_incidents");

test("a held first page does not starve later incidents, and released holds are revisited after wrap", async () => {
  const fake = new FakeFirestore({
    sosIncidents: many(401, i => incident(i < 200 ? { jobId: "held" } : {})),
    disputes: { live: { jobId: "held", status: "UNDER_INVESTIGATION" } },
  });
  const { lib } = await loadRetentionBackend(fake);
  await lib.applyRetentionPolicy.run({});
  assert.equal(reportFor(fake, "sos_incidents").retained, 200);
  assert.equal(reportFor(fake, "sos_incidents").scanned, 200);
  assert.equal(Object.hasOwn(reportFor(fake, "sos_incidents"), "error"), false);
  assert.equal(reportFor(fake, "sos_incidents").cycleComplete, false);
  assert.equal(cursorFor(fake).afterPath, "sosIncidents/r0199");
  await lib.applyRetentionPolicy.run({});
  assert.equal(reportFor(fake, "sos_incidents").anonymised, 200);
  assert.equal(fake.rows("sosIncidents").get("r0399").notes, "");
  assert.equal(fake.rows("sosIncidents").get("r0400").notes, "private");
  await lib.applyRetentionPolicy.run({});
  assert.equal(reportFor(fake, "sos_incidents").anonymised, 1);
  assert.equal(reportFor(fake, "sos_incidents").cycleComplete, true);
  assert.equal(cursorFor(fake).afterPath, null, "wrap drops the previous boundary path");
  assert.equal(fake.rows("sosIncidents").get("r0000").notes, "private");
  await fake.doc("disputes/live").update({ status: "RESOLVED" });
  await lib.applyRetentionPolicy.run({});
  assert.equal(reportFor(fake, "sos_incidents").anonymised, 200);
  assert.equal(fake.rows("sosIncidents").get("r0000").notes, "");
  assert.ok(fake.reads.filter(r => r.collection === "sosIncidents").every(r => r.limit === 200));
});

test("legacy live dispute spellings continue to hold matching evidence during retention", async () => {
  for (const status of ["OPEN", "UNDER_REVIEW", "EVIDENCE", "ESCALATED"]) {
    const fake = new FakeFirestore({
      sosIncidents: { incident: incident({ jobId: "job-held" }) },
      disputes: { live: { jobId: "job-held", status } },
    });
    const { lib } = await loadRetentionBackend(fake);
    await lib.applyRetentionPolicy.run({});
    assert.equal(fake.rows("sosIncidents").get("incident").notes, "private", `${status} must retain evidence`);
    assert.equal(reportFor(fake, "sos_incidents").retained, 1, `${status} must be reported as held`);
  }
});

test("already minimised records retain original provenance and do not starve the tail", async () => {
  const blank = { latitude: "", longitude: "", address: "", landmark: "", notes: "", redactedBy: "retention_policy", redactedAt: old + 1 };
  const fake = new FakeFirestore({ sosIncidents: many(201, i => incident(i < 200 ? blank : {})) });
  const { lib } = await loadRetentionBackend(fake);
  await lib.applyRetentionPolicy.run({});
  assert.equal(reportFor(fake, "sos_incidents").alreadyAnonymised, 200);
  assert.equal(reportFor(fake, "sos_incidents").anonymised, 0);
  assert.equal(fake.writes.filter(w => w.collection === "sosIncidents").length, 0);
  assert.equal(fake.rows("sosIncidents").get("r0000").redactedAt, old + 1);
  await lib.applyRetentionPolicy.run({});
  assert.equal(fake.rows("sosIncidents").get("r0200").notes, "");
});

test("a provenance marker alone cannot exempt unblanked fields", async () => {
  const fake = new FakeFirestore({ sosIncidents: { one: incident({ redactedBy: "retention_policy", redactedAt: old }) } });
  const { lib } = await loadRetentionBackend(fake);
  await lib.applyRetentionPolicy.run({});
  assert.equal(fake.rows("sosIncidents").get("one").notes, "");
  assert.equal(reportFor(fake, "sos_incidents").anonymised, 1);
  assert.equal(reportFor(fake, "sos_incidents").alreadyAnonymised, 0);
});

test("collection group cursors use the full path for equal timestamps and duplicate message ids", async () => {
  const seed = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [
    `jobs/j${String(i).padStart(4, "0")}/messages`, { same: { timestamp: old, body: "private" } },
  ]));
  const fake = new FakeFirestore(seed);
  const { lib } = await loadRetentionBackend(fake);
  await lib.applyRetentionPolicy.run({});
  assert.equal(reportFor(fake, "chat_messages").anonymised, 200);
  assert.equal(fake.rows("retention_sweep_cursors").get("chat_messages").afterPath, "jobs/j0199/messages/same");
  await lib.applyRetentionPolicy.run({});
  assert.equal(reportFor(fake, "chat_messages").anonymised, 1);
  assert.equal(fake.rows("jobs/j0200/messages").get("same").body, "");
});

test("purge resumes even when the boundary document was deleted in the previous run", async () => {
  const fake = new FakeFirestore({ notifications: many(201, () => ({ createdAt: old })) });
  const { lib } = await loadRetentionBackend(fake);
  await lib.applyRetentionPolicy.run({});
  assert.equal(fake.rows("notifications").size, 1);
  assert.equal(fake.rows("retention_sweep_cursors").get("notifications").afterPath, "notifications/r0199");
  await lib.applyRetentionPolicy.run({});
  assert.equal(fake.rows("notifications").size, 0);
  assert.equal(fake.rows("retention_deletions").size, 201);
  assert.equal(reportFor(fake, "notifications").cycleComplete, true);
});

test("an interrupted page does not checkpoint past unprocessed candidates", async () => {
  const fake = new FakeFirestore({ sosIncidents: many(201, () => incident()) });
  const rows = fake.rows("sosIncidents");
  const set = rows.set.bind(rows);
  let fail = true;
  rows.set = (id, value) => {
    if (fail && id === "r0001") throw new Error("injected redaction interruption");
    return set(id, value);
  };
  const { lib } = await loadRetentionBackend(fake);
  await lib.applyRetentionPolicy.run({});
  assert.match(reportFor(fake, "sos_incidents").error, /redaction interruption/);
  assert.equal(cursorFor(fake), undefined);
  assert.equal(rows.get("r0000").notes, "");
  assert.equal(rows.get("r0001").notes, "private");
  assert.equal(rows.get("r0200").notes, "private");
  fail = false;
  await lib.applyRetentionPolicy.run({});
  assert.equal(reportFor(fake, "sos_incidents").alreadyAnonymised, 1);
  assert.equal(reportFor(fake, "sos_incidents").anonymised, 199);
  await lib.applyRetentionPolicy.run({});
  assert.equal(rows.get("r0200").notes, "");
});

test("checkpoint persistence failure is reported, and a retry keeps prior redaction provenance", async () => {
  const fake = new FakeFirestore({ sosIncidents: many(201, () => incident()) });
  const checkpoints = fake.ensure("retention_sweep_cursors");
  const set = checkpoints.set.bind(checkpoints);
  checkpoints.set = (id, value) => {
    if (id === "sos_incidents") throw new Error("injected checkpoint outage");
    return set(id, value);
  };
  const { lib } = await loadRetentionBackend(fake);
  await lib.applyRetentionPolicy.run({});
  assert.match(reportFor(fake, "sos_incidents").error, /checkpoint outage/);
  assert.equal(reportFor(fake, "sos_incidents").anonymised, 200);
  const firstAt = fake.rows("sosIncidents").get("r0000").redactedAt;
  checkpoints.set = set;
  await lib.applyRetentionPolicy.run({});
  assert.equal(reportFor(fake, "sos_incidents").alreadyAnonymised, 200);
  assert.equal(fake.rows("sosIncidents").get("r0000").redactedAt, firstAt);
  await lib.applyRetentionPolicy.run({});
  assert.equal(fake.rows("sosIncidents").get("r0200").notes, "");
});

test("malformed or cross-category cursor state stops only its category before any deletion", async () => {
  for (const invalid of [
    { version: 99 },
    { version: 1, policy: "wrong", afterAt: old, afterPath: "notifications/r0200" },
  ]) {
    const fake = new FakeFirestore({
      retention_sweep_cursors: { notifications: invalid },
      notifications: { one: { createdAt: old } },
      sosIncidents: { one: incident() },
    });
    const { lib } = await loadRetentionBackend(fake);
    await lib.applyRetentionPolicy.run({});
    assert.match(reportFor(fake, "notifications").error, /cursor/i);
    assert.equal(fake.rows("notifications").has("one"), true);
    assert.equal(fake.rows("sosIncidents").get("one").notes, "");
  }
});

test("stale checkpoint writers do not overwrite a competing run's progress", async () => {
  const fake = new FakeFirestore({ sosIncidents: many(201, () => incident()) });
  const rows = fake.rows("sosIncidents");
  const set = rows.set.bind(rows);
  let injected = false;
  rows.set = (id, value) => {
    if (!injected) {
      injected = true;
      // Deterministic competing checkpoint commit, not a claim that a Promise race models Firestore.
      fake.ensure("retention_sweep_cursors").set("sos_incidents", { competing: true });
      fake.bumpVersion("retention_sweep_cursors", "sos_incidents");
    }
    return set(id, value);
  };
  const { lib } = await loadRetentionBackend(fake);
  await lib.applyRetentionPolicy.run({});
  assert.match(reportFor(fake, "sos_incidents").error, /checkpoint.*changed/i);
  assert.deepEqual(cursorFor(fake), { competing: true });
});

test("backdated inserts behind the cursor are reached on the next cycle", async () => {
  const fake = new FakeFirestore({ sosIncidents: many(200, () => incident()) });
  const { lib } = await loadRetentionBackend(fake);
  await lib.applyRetentionPolicy.run({});
  assert.equal(reportFor(fake, "sos_incidents").cycleComplete, false);
  await fake.doc("sosIncidents/backdated").set(incident({ raisedAt: old - 1 }));
  await lib.applyRetentionPolicy.run({});
  assert.equal(reportFor(fake, "sos_incidents").scanned, 0);
  assert.equal(reportFor(fake, "sos_incidents").cycleComplete, true);
  assert.equal(fake.rows("sosIncidents").get("backdated").notes, "private");
  await lib.applyRetentionPolicy.run({});
  assert.equal(fake.rows("sosIncidents").get("backdated").notes, "");
});

test("cursor path and numeric type are validated even when the policy fingerprint is correct", async () => {
  const fake = new FakeFirestore({ sosIncidents: many(200, () => incident()) });
  const { lib } = await loadRetentionBackend(fake);
  await lib.applyRetentionPolicy.run({});
  const valid = { ...cursorFor(fake) };
  await fake.doc("sosIncidents/tail").set(incident({ notes: "untouched" }));
  for (const invalid of [
    { afterPath: "notifications/tail" }, { afterPath: "sosIncidents/../elsewhere/one" },
    { afterPath: "sosIncidents/" }, { afterAt: "not a number" }, { afterAt: Number.NaN },
    { afterAt: null }, { afterPath: null },
  ]) {
    await fake.doc("retention_sweep_cursors/sos_incidents").set({ ...valid, ...invalid });
    await lib.applyRetentionPolicy.run({});
    assert.match(reportFor(fake, "sos_incidents").error, /cursor/i);
    assert.equal(reportFor(fake, "sos_incidents").scanned, 0);
    assert.equal(fake.rows("sosIncidents").get("tail").notes, "untouched");
  }
});

test("failed dispute lookup still holds evidence while bounded scan progress reaches unrelated records", async () => {
  class DisputeReadFails extends FakeFirestore {
    collection(path) {
      const collection = super.collection(path);
      if (path === "disputes") collection.where = () => { throw new Error("dispute lookup unavailable"); };
      return collection;
    }
  }
  const fake = new DisputeReadFails({ sosIncidents: many(201, i => incident(i < 200 ? { jobId: "held" } : {})) });
  const { lib } = await loadRetentionBackend(fake);
  await lib.applyRetentionPolicy.run({});
  assert.equal(reportFor(fake, "sos_incidents").retained, 200);
  assert.equal(fake.rows("sosIncidents").get("r0000").notes, "private");
  await lib.applyRetentionPolicy.run({});
  assert.equal(fake.rows("sosIncidents").get("r0200").notes, "");
});

test("a stale reader of an existing checkpoint cannot replace its newer version", async () => {
  const fake = new FakeFirestore({ sosIncidents: many(401, () => incident()) });
  const { lib } = await loadRetentionBackend(fake);
  await lib.applyRetentionPolicy.run({});
  const rows = fake.rows("sosIncidents");
  const set = rows.set.bind(rows);
  const competing = { ...cursorFor(fake), afterPath: "sosIncidents/r0400" };
  let injected = false;
  rows.set = (id, value) => {
    if (!injected) {
      injected = true;
      fake.rows("retention_sweep_cursors").set("sos_incidents", competing);
      fake.bumpVersion("retention_sweep_cursors", "sos_incidents");
    }
    return set(id, value);
  };
  await lib.applyRetentionPolicy.run({});
  assert.match(reportFor(fake, "sos_incidents").error, /checkpoint.*changed/i);
  assert.deepEqual(cursorFor(fake), competing);
});

test("live-dispute lookup respects Firestore's combined disjunction bound across multiple jobs", async () => {
  const fake = new FakeFirestore({
    sosIncidents: many(31, i => incident({ jobId: `job${i}` })),
    disputes: { live: { jobId: "job0", status: "UNDER_INVESTIGATION" } },
  });
  const { lib } = await loadRetentionBackend(fake);
  await lib.applyRetentionPolicy.run({});
  const lookups = fake.reads.filter(r => r.collection === "disputes");
  assert.ok(lookups.length > 1, "multi-job evidence is not one invalid compound in query");
  for (const query of lookups) {
    const disjunctions = query.filters.filter(f => f.op === "in").reduce((n, f) => n * f.value.length, 1);
    assert.ok(disjunctions <= 30, `${disjunctions} disjunctions would fail against real Firestore`);
  }
  assert.equal(reportFor(fake, "sos_incidents").retained, 1);
  assert.equal(reportFor(fake, "sos_incidents").anonymised, 30);
  assert.equal(fake.rows("sosIncidents").get("r0000").notes, "private");
});
