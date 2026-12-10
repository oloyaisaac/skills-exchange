/**
 * R09-P2-04: retention, defined per category and enforced by a sweep.
 *
 * The review found no retention job, no TTL and no purge function: KYC documents, chats, SOS
 * incidents and notifications were kept for ever because nobody had decided otherwise. These tests
 * pin the windows, the actions and the safety rules (never purge what you cannot date, never blow
 * past the batch cap).
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  RETENTION_POLICY,
  LEGAL_HOLDS,
  categoryById,
  decideRetention,
  toMillis,
  planRetentionSweep,
  anonymisePatch,
  summariseRetention,
  retentionReportLine,
  groupCandidatesById,
} from "../lib/retention.js";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

test("retention: every category states a window, an action and a reason", () => {
  assert.ok(RETENTION_POLICY.length >= 6);
  for (const category of RETENTION_POLICY) {
    assert.ok(category.retentionDays >= 1, `${category.id} has no window`);
    assert.ok(["PURGE", "ANONYMISE"].includes(category.action));
    assert.ok(category.basis.length > 20, `${category.id} has no honest reason`);
    if (category.action === "ANONYMISE") {
      assert.ok((category.blankFields ?? []).length > 0, `${category.id} anonymises nothing`);
    }
  }
  const ids = RETENTION_POLICY.map((category) => category.id);
  assert.deepEqual([...new Set(ids)], ids, "category ids are unique");
});

test("retention: legal holds are named, never swept", () => {
  const held = LEGAL_HOLDS.map((hold) => hold.id);
  assert.ok(held.includes("payments"), "financial records are held for AML/tax");
  assert.ok(held.includes("kyc"));
  assert.ok(held.includes("consent_proof"));
  for (const hold of LEGAL_HOLDS) {
    assert.ok(hold.reason.length > 20);
    assert.ok(hold.retentionDays >= 365);
  }
  const sweepIds = new Set(RETENTION_POLICY.map((category) => category.collection));
  for (const hold of LEGAL_HOLDS) {
    assert.ok(!sweepIds.has(hold.collection), `${hold.id} must not also be swept`);
  }
});

test("retention: an item inside its window is retained, outside it is due", () => {
  const category = categoryById("notifications");
  const fresh = decideRetention("notifications", NOW - 10 * DAY, NOW);
  assert.equal(fresh.action, "RETAIN");
  assert.equal(fresh.ageDays, 10);
  assert.equal(fresh.dueAt, NOW - 10 * DAY + category.retentionDays * DAY);

  const stale = decideRetention("notifications", NOW - 120 * DAY, NOW);
  assert.equal(stale.action, "PURGE");
  assert.equal(stale.ageDays, 120);

  const chat = decideRetention("chat_messages", NOW - 400 * DAY, NOW);
  assert.equal(chat.action, "ANONYMISE", "chat is minimised, not deleted, while disputes may need it");

  const sos = decideRetention("sos_incidents", NOW - 366 * DAY, NOW);
  assert.equal(sos.action, "ANONYMISE");
});

test("retention: an item that cannot be dated is retained and reported", () => {
  for (const value of [undefined, null, "", "not-a-date", 0, -5, {}, { seconds: "x" }]) {
    const decision = decideRetention("notifications", value, NOW);
    assert.equal(decision.action, "RETAIN", `${JSON.stringify(value)} must not be purged`);
    assert.equal(decision.dueAt, null);
  }
  assert.equal(decideRetention("unknown_category", NOW - 999 * DAY, NOW).action, "RETAIN");
});

test("retention: Firestore timestamps, millis and ISO strings all date an item", () => {
  const target = NOW - 100 * DAY;
  assert.equal(toMillis(target), target);
  assert.equal(toMillis({ toMillis: () => target }), target);
  assert.equal(toMillis({ seconds: Math.floor(target / 1000) }), Math.floor(target / 1000) * 1000);
  assert.equal(toMillis(new Date(target).toISOString()), target);
  assert.equal(toMillis({ toMillis: () => { throw new Error("boom"); } }), null);
});

test("retention: a sweep is bounded and plans purge and anonymise separately", () => {
  const docs = Array.from({ length: 30 }, (_, index) => ({
    id: `doc-${index}`,
    data: { createdAt: NOW - (100 + index) * DAY },
  }));
  const plan = planRetentionSweep({ categoryId: "notifications", now: NOW, docs, maxActions: 10 });
  assert.equal(plan.purgeIds.length, 10, "the cap is honoured");
  assert.equal(plan.retained, 20, "the rest is planned again next run");
  assert.equal(plan.anonymiseIds.length, 0);

  const chatDocs = [
    { id: "old", data: { timestamp: NOW - 400 * DAY } },
    { id: "new", data: { timestamp: NOW - 4 * DAY } },
    { id: "undated", data: {} },
  ];
  const chatPlan = planRetentionSweep({ categoryId: "chat_messages", now: NOW, docs: chatDocs });
  assert.deepEqual(chatPlan.anonymiseIds, ["old"]);
  assert.equal(chatPlan.retained, 1);
  assert.deepEqual(chatPlan.undatedIds, ["undated"]);
});

test("retention: anonymise blanks the personal fields and keeps a marker", () => {
  const patch = anonymisePatch("chat_messages");
  for (const field of categoryById("chat_messages").blankFields) {
    assert.equal(patch[field], "", `${field} must be blanked`);
  }
  assert.equal(patch.redactedBy, "retention_policy");
  assert.ok(typeof patch.redactedAt === "number");

  const sosPatch = anonymisePatch("sos_incidents");
  assert.equal(sosPatch.latitude, "");
  assert.equal(sosPatch.longitude, "");

  assert.deepEqual(anonymisePatch("notifications"), {}, "a PURGE category has nothing to anonymise");
  assert.deepEqual(anonymisePatch("nope"), {});
});

test("retention: the report counts actions and the log line leaks nothing", () => {
  const report = summariseRetention(NOW, [
    { id: "notifications", action: "PURGE", retentionDays: 90, purged: 12, anonymised: 0, retained: 3, undated: 1 },
    { id: "chat_messages", action: "ANONYMISE", retentionDays: 365, purged: 0, anonymised: 4, retained: 9, undated: 0 },
  ]);
  assert.equal(report.totalPurged, 12);
  assert.equal(report.totalAnonymised, 4);
  const line = retentionReportLine(report);
  assert.match(line, /purged=12/);
  assert.match(line, /anonymised=4/);
  assert.doesNotMatch(line, /doc-|senderId|nationalId/i);
});

// AUDIT-R28: a plan carries bare document ids, unique only within a collection. The chat category is
// swept as a collection group across every job, so two jobs can hold the same auto-id. Resolving an
// id to a single ref there is a guess that can anonymise or purge a document the plan never selected.
test("collection-group candidates sharing an id all resolve, none is guessed away", () => {
  const candidates = [
    { id: "abc", ref: "jobs/job_1/messages/abc" },
    { id: "abc", ref: "jobs/job_2/messages/abc" },
    { id: "xyz", ref: "jobs/job_3/messages/xyz" },
  ];
  const byId = groupCandidatesById(candidates);
  assert.deepEqual(byId.get("abc"), [
    "jobs/job_1/messages/abc",
    "jobs/job_2/messages/abc",
  ]);
  assert.deepEqual(byId.get("xyz"), ["jobs/job_3/messages/xyz"]);
  assert.equal(byId.size, 2, "ids are grouped, not collapsed");
});

test("every grouped ref is distinct so no document can be lost", () => {
  const refs = ["jobs/a/messages/1", "jobs/b/messages/1"];
  const byId = groupCandidatesById(refs.map((ref) => ({ id: "1", ref })));
  assert.equal(byId.get("1").length, 2);
  assert.equal(new Set(byId.get("1")).size, 2, "the two jobs' messages stay separate");
});

// §8 / §13 / §23: a live dispute is a legal hold on its own evidence, and the hold is checked BEFORE
// the clock.
//
// The sweep decided by age alone, so a chat thread from 400 days ago on a job being arbitrated RIGHT
// NOW was anonymised by the nightly job -- `chat_messages` expires at 365 days while
// `dispute_evidence` is kept 1,095 days for exactly the reason that an investigation is still running.
// `dataRights.retentionDecision` stated the ordering and was called by nothing.

import { heldDocumentPaths, jobIdOf } from "../lib/retention.js";

test("retention: a document under an open dispute is held, however old it is", () => {
  const candidates = [
    { id: "m1", path: "jobs/job_open/messages/m1", data: {} },
    { id: "m2", path: "jobs/job_closed/messages/m2", data: {} },
  ];
  const held = heldDocumentPaths(candidates, new Set(["job_open"]));
  assert.deepEqual([...held], ["jobs/job_open/messages/m1"]);
});

test("retention: no live dispute holds nothing, so the sweep still sweeps", () => {
  // The control. A hold rule that held everything would silently make retention a no-op and turn
  // "we delete after a year" into a promise the code does not keep.
  const candidates = [{ id: "m1", path: "jobs/job_1/messages/m1", data: {} }];
  assert.equal(heldDocumentPaths(candidates, new Set()).size, 0);
  assert.equal(heldDocumentPaths(candidates, new Set(["some_other_job"])).size, 0);
});

test("retention: the job is found from the path when the document carries no jobId", () => {
  // `messages` is swept as a COLLECTION GROUP, so those documents have a path `jobs/<id>/messages/<id>`
  // and no `jobId` field at all. Reading only `data.jobId` would find nothing and hold nothing -- the
  // exact shape the sweep actually processes.
  assert.equal(jobIdOf({ id: "m1", path: "jobs/job_9/messages/m1", data: {} }), "job_9");
  assert.equal(jobIdOf({ id: "t1", path: "momo_transactions/t1", data: { jobId: "job_9" } }), "job_9");
  assert.equal(jobIdOf({ id: "x", path: "some_collection/x", data: {} }), null, "an unrelated document names no job");
});

test("retention: an explicit jobId wins over the path", () => {
  // A document that names its job is authoritative; guessing from the path would be a second answer.
  assert.equal(jobIdOf({ id: "d1", path: "jobs/other/messages/d1", data: { jobId: "job_real" } }), "job_real");
});

// ---------------------------------------------------------------------------------------------
// REM-085: the sweep must be able to answer "which record", not only "how many".
// ---------------------------------------------------------------------------------------------

test("a sweep that destroys data records each document, not just a count", async () => {
  // Before this, `retention_reports` said "purged: 37" and the documents were gone -- so which 37 was
  // answerable by nobody, then or later. `sensitiveAccess.AUDIT_ACTIONS` had declared RETENTION_DELETE
  // since it was written and nothing called it: the same declared-and-unwired shape as
  // `canAccessEvidence`.
  const { FakeFirestore, loadBackendWithFakeFirestore } = await import("./support/fakeFirestore.mjs");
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
  const { FakeFirestore, loadBackendWithFakeFirestore } = await import("./support/fakeFirestore.mjs");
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
  const { FakeFirestore, loadBackendWithFakeFirestore } = await import("./support/fakeFirestore.mjs");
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
  const { FakeFirestore, loadBackendWithFakeFirestore } = await import("./support/fakeFirestore.mjs");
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
