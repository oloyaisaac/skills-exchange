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
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

test("retention: the hold catalog lists financial collections and surfaces sweep conflicts", () => {
  const byId = new Map(LEGAL_HOLDS.map((hold) => [hold.id, hold]));
  assert.ok(byId.has("payments"));
  assert.ok(byId.has("kyc"));
  assert.ok(byId.has("consent_proof"));

  const paymentHold = byId.get("payments");
  assert.deepEqual([...paymentHold.collections].sort(), [
    "momo_payouts", "momo_transaction_reference_registry", "momo_transactions", "payouts", "platform_fees",
    "reconciliation_reports", "refunds", "wallet_entries", "wallet_withdrawals", "wallets",
  ]);

  const sweepTargets = new Set(RETENTION_POLICY.map((category) => category.collection));
  const reconciliationSweep = RETENTION_POLICY.find((category) => category.collection === "reconciliation_reports");
  assert.ok(reconciliationSweep, "the known conflict must still name an active sweep target");
  assert.equal(reconciliationSweep.retentionDays, 400);
  assert.equal(reconciliationSweep.action, "PURGE");

  for (const hold of LEGAL_HOLDS) {
    assert.ok(hold.reason.length > 20);
    assert.ok(hold.retentionDays >= 365);
    assert.ok(hold.collections.length > 0, `${hold.id} must name its held collections`);
    assert.equal(new Set(hold.collections).size, hold.collections.length, `${hold.id} has duplicate collection names`);

    const actualConflicts = hold.collections.filter((collection) => sweepTargets.has(collection)).sort();
    assert.deepEqual(actualConflicts, [...(hold.sweepConflicts ?? [])].sort(),
      `${hold.id} must explicitly declare every collection-name overlap with the sweep`);
  }
  assert.deepEqual(paymentHold.sweepConflicts, ["reconciliation_reports"]);

  const deletionLocks = categoryById("account_deletion_locks");
  assert.equal(deletionLocks.timestampField, "completedAt");
  assert.equal(deletionLocks.retentionDays, 1095);
  assert.equal(deletionLocks.action, "PURGE");
  assert.equal(decideRetention("account_deletion_locks", undefined, NOW).action, "RETAIN",
    "an incomplete erasure has no completion timestamp and its interaction fence must persist");
  assert.equal(decideRetention("account_deletion_locks", NOW - 1096 * DAY, NOW).action, "PURGE");

  // This is a catalog consistency check only. The scheduled sweep reads RETENTION_POLICY, not
  // LEGAL_HOLDS; reconciliation_reports remains subject to its 400-day purge. No financial
  // pseudonymisation or seven-year expiry lifecycle is implemented by this assertion.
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

// INT-011: the sweep planner itself honours the hold, before the clock. Until this slice the hold
// was applied only by execution-loop glue in `index.ts` -- correct, but not unit-testable, and a
// refactor there could silently drop it. The planner is the pure core every category flows through.
test("INT-011: a held record survives an expired period in an ANONYMISE category", () => {
  const docs = [
    { id: "held", path: "jobs/job_open/messages/held", data: { timestamp: NOW - 900 * DAY } },
    { id: "free", path: "jobs/job_closed/messages/free", data: { timestamp: NOW - 900 * DAY } },
  ];
  const plan = planRetentionSweep({
    categoryId: "chat_messages",
    now: NOW,
    docs,
    heldPaths: new Set(["jobs/job_open/messages/held"]),
  });
  assert.deepEqual(plan.anonymiseIds, ["free"], "only the unheld expired record is planned");
  assert.equal(plan.retained, 1, "the held record counts as retained, not skipped silently");

  // Control: without the hold both expired records are planned -- the hold, not the clock, saved one.
  const control = planRetentionSweep({ categoryId: "chat_messages", now: NOW, docs });
  assert.deepEqual(control.anonymiseIds, ["held", "free"]);
  assert.equal(control.retained, 0);
});

test("INT-011: a held record survives an expired period in a PURGE category", () => {
  const docs = [{ id: "n1", data: { createdAt: NOW - 400 * DAY } }];
  const held = planRetentionSweep({ categoryId: "notifications", now: NOW, docs, heldIds: new Set(["n1"]) });
  assert.deepEqual(held.purgeIds, [], "a held notification is never planned for purge, however old");
  assert.equal(held.retained, 1);
  const control = planRetentionSweep({ categoryId: "notifications", now: NOW, docs });
  assert.deepEqual(control.purgeIds, ["n1"], "unheld, the same record is purged on schedule");
});

test("INT-011: a hold is scoped by path, so a same-id sibling in another job still sweeps", () => {
  // Collection-group sweep: both jobs hold a message with id "abc". Holding job_open's must not
  // retain job_closed's, and the plan may carry the bare id once for the free sibling -- the
  // execution loop's per-path check is what then skips the held ref (index.ts pin below).
  const docs = [
    { id: "abc", path: "jobs/job_open/messages/abc", data: { timestamp: NOW - 900 * DAY } },
    { id: "abc", path: "jobs/job_closed/messages/abc", data: { timestamp: NOW - 900 * DAY } },
  ];
  const plan = planRetentionSweep({
    categoryId: "chat_messages",
    now: NOW,
    docs,
    heldPaths: new Set(["jobs/job_open/messages/abc"]),
  });
  assert.deepEqual(plan.anonymiseIds, ["abc"], "the free sibling is planned exactly once");
  assert.equal(plan.retained, 1, "the held sibling is retained by the planner");
});

test("INT-011: the scheduled sweep passes dispute holds into the planner", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const index = fs.readFileSync(path.join(root, "functions/src/index.ts"), "utf8");
  assert.match(index, /heldPaths: heldIds/, "applyRetentionPolicy must feed idsUnderActiveDispute into planRetentionSweep");
  assert.match(index, /path: candidate\.ref\.path/, "candidates must carry their path so holds scope per document");
});
