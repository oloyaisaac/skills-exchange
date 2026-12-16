/**
 * REM-085/REM-086/REM-087: the retention SWEEP driven through the real compiled callable.
 *
 * Why these live here and not in `test/retention.test.mjs`: they call `lib.applyRetentionPolicy`,
 * which means importing `lib/index.js` -- the whole backend entry point and its entire import graph.
 * The pure-core suite (`test/*.test.mjs`) is measured by `npm run test:coverage` with a 90% line
 * floor, and `ci.yml` states the rule at R15c-5: a single test that loads the entry point drags every
 * unrelated module into the denominator at whatever coverage the other tests happen to give it. That
 * is exactly how PR #175 turned the gate red (97.47% -> 60.43%) without a single test failing, and
 * REM-086 reproduced it (1468/1468 passing, line coverage 66.67% against a 90% floor).
 *
 * So: pure modules are unit-tested in the pure suite; anything that needs the assembled callable is
 * tested here, where the callables suite is its own gate with its own pinned count.
 */
import test from "node:test";
import assert from "node:assert/strict";

// ---------------------------------------------------------------------------------------------
// REM-085: the sweep must be able to answer "which record", not only "how many".
// ---------------------------------------------------------------------------------------------

test("a sweep that destroys data records each document, not just a count", async () => {
  // Before this, `retention_reports` said "purged: 37" and the documents were gone -- so which 37 was
  // answerable by nobody, then or later. `sensitiveAccess.AUDIT_ACTIONS` had declared RETENTION_DELETE
  // since it was written and nothing called it: the same declared-and-unwired shape as
  // `canAccessEvidence`.
  const { FakeFirestore, loadBackendWithFakeFirestore } = await import("../support/fakeFirestore.mjs");
  const DAY = 86_400_000;
  const fake = new FakeFirestore({
    retention_reports: { r1: { generatedAt: Date.now() - 500 * DAY, summary: "old" } },
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.applyRetentionPolicy.run({});

  const logged = [...fake.rows("retention_deletions").values()];
  assert.equal(logged.length, 1, "one line per destroyed document");
  const line = logged[0];
  assert.equal(line.action, "RETENTION_DELETE");
  assert.equal(line.outcome, "GRANTED");
  assert.equal(line.actorUid, "system:retention", "a schedule is a named actor, not an absence of one");
  assert.equal(line.subjectPath, "retention_reports/r1", "the line names WHICH record was destroyed");
  assert.equal(line.resultCount, 1);
  // The policy row that justified the destruction, so the line can be defended later.
  assert.deepEqual(line.policy, { category: "retention_reports", retentionDays: 400 });

  // The document itself is gone -- the log is a record of a deletion, not a copy of the record.
  assert.equal(fake.rows("retention_reports").has("r1"), false);
  assert.equal(
    Object.prototype.hasOwnProperty.call(line, "summary"),
    false,
    "the trail must never carry the destroyed document's contents"
  );
});

test("a destruction that cannot be recorded does not happen", async () => {
  // The ordering that matters, and the reason this writer is NOT best-effort like `recordSensitiveRead`:
  // a missed read record cannot be reconstructed, but refusing the read protects nothing. Refusing the
  // DELETE does prevent an irreversible loss -- so an unrecorded erasure must be impossible.
  const { FakeFirestore, loadBackendWithFakeFirestore } = await import("../support/fakeFirestore.mjs");
  const DAY = 86_400_000;

  class DeletionLogUnwritable extends FakeFirestore {
    collection(path) {
      if (path === "retention_deletions") {
        const refuse = () => {
          const error = new Error("9 FAILED_PRECONDITION: retention_deletions is unavailable");
          error.code = 9;
          throw error;
        };
        return { doc: () => ({ create: refuse, set: refuse }) };
      }
      return super.collection(path);
    }
  }

  const fake = new DeletionLogUnwritable({
    retention_reports: { r1: { generatedAt: Date.now() - 500 * DAY, summary: "old" } },
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.applyRetentionPolicy.run({});

  // The report says why this category stopped, and the document SURVIVED.
  const report = [...fake.rows("retention_reports").values()].find((row) => row.categories);
  const entry = report.categories.find((category) => category.id === "retention_reports");
  assert.equal(entry.purged, 0, "nothing was destroyed");
  assert.match(String(entry.error), /retention_deletions is unavailable/);
  assert.equal(
    fake.rows("retention_reports").has("r1"),
    true,
    "an erasure that could not be recorded must not have happened"
  );
});

test("the deletion record has a deterministic id, so a record cannot be replaced", async () => {
  // `create()` on an id derived from the swept document's PATH, not a counter or a timestamp. A second
  // write with the same id FAILS instead of overwriting, which is the difference between a trail and a
  // mutable field -- the same reason `writeSosAudit` uses `create()`.
  const { FakeFirestore, loadBackendWithFakeFirestore } = await import("../support/fakeFirestore.mjs");
  const DAY = 86_400_000;
  const fake = new FakeFirestore({
    retention_reports: { r1: { generatedAt: Date.now() - 500 * DAY } },
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.applyRetentionPolicy.run({});

  const expected = `retention_${Buffer.from("retention_reports/r1", "utf8").toString("base64url")}`;
  assert.deepEqual([...fake.rows("retention_deletions").keys()], [expected]);

  // A second sweep finds the document already gone, so nothing is logged twice and nothing conflicts.
  await lib.applyRetentionPolicy.run({});
  assert.equal([...fake.rows("retention_deletions").values()].length, 1);
});

test("every swept category filters on a field the product actually writes", async () => {
  // REM-086: `sos_incidents` filtered on `createdAt`, which nothing writes -- the client mirror writes
  // `raisedAt` and the create rule requires it. The query matched nothing, so every emergency kept its
  // precise latitude and longitude for ever while the policy table said 365 days.
  //
  // This test is deliberately a SWEEP DETECTOR rather than a guard for that one field: it drives a
  // document shaped the way the product writes it through the real sweep and asserts the category
  // acted. A category whose timestamp field does not exist can never act, and that is indistinguishable
  // from a category whose documents are all new -- until a year has passed.
  const { FakeFirestore, loadBackendWithFakeFirestore } = await import("../support/fakeFirestore.mjs");
  const DAY = 86_400_000;
  const old = Date.now() - 500 * DAY;

  // The real shapes, taken from the writers:
  //   sosIncidents   -- FirebaseService.syncSosIncidentToFirestore (raisedAt, no createdAt)
  //   retention_reports -- the sweep itself (generatedAt)
  const fake = new FakeFirestore({
    sosIncidents: {
      sos_job1: {
        jobId: "job1",
        status: "CLEARED",
        latitude: 0.3476,
        longitude: 32.5825,
        district: "Kampala",
        notes: "gate code 1234",
        raisedAt: old,
      },
    },
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.applyRetentionPolicy.run({});

  const row = fake.rows("sosIncidents").get("sos_job1");
  assert.equal(row.latitude, "", "a year-old emergency must not keep its precise latitude");
  assert.equal(row.longitude, "", "nor its longitude");
  assert.equal(row.notes, "", "nor free text that may name a household");
  // Still countable, which is the stated basis: incidents stay in the record, the identifying parts go.
  assert.equal(row.status, "CLEARED");
  assert.equal(row.redactedBy, "retention_policy", "the document says why it was minimised");
  assert.ok(typeof row.redactedAt === "number", "and when -- the provenance travels with the document");

  // RETENTION.md states the split explicitly: PURGE writes a `retention_deletions` line per path, and
  // ANONYMISE does not -- it records provenance on the document instead. That sentence is what tells a
  // regulator how to enumerate redactions, so it is asserted rather than trusted. If anonymisation ever
  // starts writing a ledger line, or the document ever stops carrying `redactedBy`, this fails and the
  // paragraph has to be corrected with it.
  assert.equal(
    fake.rows("retention_deletions").size,
    0,
    "anonymisation is recorded on the document, not in the deletion ledger"
  );
});

// ---------------------------------------------------------------------------------------------
// REM-089: the collection-group sweep, and the duplicate id it has to survive.
// ---------------------------------------------------------------------------------------------

test("chat messages under every job are anonymised, and each one exactly once", async () => {
  // `chat_messages` is the only `collectionGroup: true` category, and it was unreachable from any
  // test until the fake grew a `collectionGroup`, because the sweep reported
  // "db.collectionGroup is not a function" INSIDE ITS OWN REPORT and the category simply did
  // nothing. The category whose blankFields are the message bodies had no test behind it at all.
  //
  // The ids here are deliberately equal across two jobs: a document id is unique only within a
  // collection, so `msg_1` in j1 and `msg_1` in j2 are different documents. The plan therefore
  // contains `msg_1` twice, and an implementation that iterates the plan as given visits both refs
  // on each occurrence -- four writes for two documents, reported as "anonymised: 4".
  const { FakeFirestore, loadBackendWithFakeFirestore } = await import("../support/fakeFirestore.mjs");
  const DAY = 86_400_000;
  const old = Date.now() - 500 * DAY;

  const fake = new FakeFirestore({
    "jobs/j1/messages": { msg_1: { body: "gate code 1234", senderName: "Alice", timestamp: old } },
    "jobs/j2/messages": { msg_1: { body: "a different household", senderName: "Bob", timestamp: old } },
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.applyRetentionPolicy.run({});

  const j1 = fake.collections.get("jobs/j1/messages").get("msg_1");
  const j2 = fake.collections.get("jobs/j2/messages").get("msg_1");
  assert.equal(j1.body, "", "an old message's words must be gone");
  assert.equal(j2.body, "", "and the other job's, which shares its id");
  assert.equal(j1.senderName, "");
  assert.equal(j2.senderName, "");
  assert.equal(j1.redactedBy, "retention_policy");

  const entry = [...fake.rows("retention_reports").values()]
    .find((row) => row.categories)
    .categories.find((category) => category.id === "chat_messages");
  assert.equal(entry.error, undefined, "the category must run, not report that it cannot");
  assert.equal(entry.anonymised, 2, "two documents, counted twice -- not one id visited twice" );
});

test("a collection-group sweep does not reach a deeper collection of a different name", async () => {
  // A real collection group matches collections whose LAST path segment is the group id.
  // `jobs/j1/messages/msg_1/reactions` is a `reactions` collection, not a `messages` one, and must
  // not be swept by the chat category even though its path contains the word `messages`.
  const { FakeFirestore, loadBackendWithFakeFirestore } = await import("../support/fakeFirestore.mjs");
  const DAY = 86_400_000;
  const old = Date.now() - 500 * DAY;

  const fake = new FakeFirestore({
    "jobs/j1/messages": { msg_1: { body: "hi", timestamp: old } },
    "jobs/j1/messages/msg_1/reactions": { r1: { emoji: "wave", note: "keep me", timestamp: old } },
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.applyRetentionPolicy.run({});

  const reaction = fake.collections.get("jobs/j1/messages/msg_1/reactions").get("r1");
  assert.equal(reaction.emoji, "wave", "a `reactions` collection is not a `messages` collection");
  assert.equal(reaction.note, "keep me");
});
