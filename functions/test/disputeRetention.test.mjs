/**
 * REM-037: a dispute survives the deletion of either party, redacted.
 *
 * The two failures this guards against are opposites, and both are real:
 *
 *   1. Deleting the complaint. `deleteMyAccount` used to purge `disputes` by `reportedBy` AND by
 *      `reportedUserId`, so a worker with complaints against them could close their account and the
 *      complaints would go too. The arbitration record of a job vanished with whoever deleted first.
 *   2. Keeping the complainant's personal data. Keeping the document untouched would leave the departed
 *      person's name, phone and free-text accusation readable indefinitely.
 *
 * The tests below are shaped around that pair: the record must survive, and the identity must not.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  REDACTED,
  redactDisputeForDeletion,
  shouldRedact,
  retainedDisputeNotice,
} from "../lib/disputeRetention.js";
import { QUERY_DELETIONS, ERASURE_STEPS, retainedRecords, mayDeleteAuthUser, deletionRefusalReason } from "../lib/accountDeletion.js";

/** A dispute as the app writes it (FirebaseService.syncDisputeToFirestore). */
function dispute(overrides = {}) {
  return {
    id: "dispute_1",
    jobId: "job_1",
    reportedBy: "resident_1",
    reportedUserId: "worker_1",
    disputeReason: "WORK_NOT_DONE",
    description: "He took the money and never came back on Tuesday.",
    evidenceUrlsCsv: "https://example.test/photo1.jpg",
    status: "OPEN",
    adminNotes: "",
    resolutionType: "NONE",
    resolutionAmount: 0,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    resolvedAt: null,
    resolvedBy: null,
    ...overrides,
  };
}

test("deleting the REPORTER keeps the complaint and removes their identity", () => {
  // The reported worker's uid must survive: the desk still needs to know whom the complaint was about.
  const { redacted, changed } = redactDisputeForDeletion(dispute(), "resident_1");
  assert.equal(changed, true);
  assert.equal(redacted.reportedBy, REDACTED, "the complainant's uid is gone");
  assert.equal(redacted.description, REDACTED, "their free-text account is gone");
  assert.equal(redacted.evidenceUrlsCsv, REDACTED, "their evidence links are gone");
  assert.equal(redacted.reportedUserId, "worker_1", "the subject of the complaint is kept");
  assert.equal(redacted.disputeReason, "WORK_NOT_DONE", "what they were accused of is kept");
  assert.equal(redacted.jobId, "job_1", "which job it was about is kept");
  assert.equal(redacted.status, "OPEN", "the outcome is kept");
});

test("deleting the REPORTED worker keeps the complaint against them", () => {
  // This is the case that used to erase the complaint entirely, and the reason the story exists.
  const { redacted } = redactDisputeForDeletion(dispute(), "worker_1");
  assert.equal(redacted.reportedUserId, REDACTED, "the departed worker's uid is gone");
  assert.equal(redacted.reportedBy, REDACTED === redacted.reportedBy ? REDACTED : "resident_1");
  assert.equal(
    redacted.reportedBy,
    "resident_1",
    "the other party is a different person and their uid stays"
  );
  assert.equal(redacted.disputeReason, "WORK_NOT_DONE");
  assert.equal(redacted.resolutionAmount, 0, "money attached to the dispute is kept");
});

test("a dispute mentioning neither party is left completely alone", () => {
  // Covered by a query only if the caller asks for the wrong field; redacting a stranger's complaint
  // would be data loss with no erasure justification at all.
  const other = dispute({ reportedBy: "resident_9", reportedUserId: "worker_9" });
  const { redacted, changed } = redactDisputeForDeletion(other, "uninvolved_1");
  assert.equal(changed, false, "nothing changes for an unrelated dispute");
  assert.deepEqual(redacted, other, "not one field is touched");
});

test("the doc is marked so a later reader knows the identity was removed on purpose", () => {
  // Without the marker, a desk sees "[deleted account]" and cannot tell erasure from a data-entry bug.
  const { redacted } = redactDisputeForDeletion(dispute(), "resident_1");
  assert.equal(redacted.redactedForDeletion, true);
});

test("the input document is not mutated", () => {
  // The caller iterates snapshot docs; mutating the data object in place would write back into the
  // snapshot other passes read.
  const original = dispute();
  const snapshot = { ...original };
  redactDisputeForDeletion(original, "resident_1");
  assert.deepEqual(original, snapshot, "the caller's document must be untouched");
});

test("a field that is absent stays absent rather than gaining a redaction marker", () => {
  // Only fields the record actually had are rewritten, so a minimal dispute does not grow
  // "[deleted account]" placeholders for data it never carried.
  const minimal = { reportedBy: "resident_1", reportedUserId: "worker_1", status: "OPEN" };
  const { redacted } = redactDisputeForDeletion(minimal, "resident_1");
  assert.equal(redacted.description, undefined, "a field that was never there is not invented");
  assert.equal(redacted.reportedBy, REDACTED);
});

test("an already-blank identifying field is left blank rather than rewritten", () => {
  const blank = dispute({ adminNotes: "" });
  const { redacted } = redactDisputeForDeletion(blank, "resident_1");
  assert.equal(redacted.adminNotes, "", "admin notes are not identifying and are not in the list anyway");
});

test("shouldRedact is true for either side and false otherwise", () => {
  assert.equal(shouldRedact(dispute(), "resident_1"), true);
  assert.equal(shouldRedact(dispute(), "worker_1"), true);
  assert.equal(shouldRedact(dispute(), "somebody_else"), false);
});

test("disputes are not in the purge list, and the checklist says they are redacted", () => {
  assert.deepEqual(
    QUERY_DELETIONS.filter((rule) => rule.collection === "disputes"),
    [],
    "deleting by either field erases the complaint that exists to protect the other party"
  );
  assert.match(ERASURE_STEPS.join(" "), /Redact -- not delete -- disputes/);
});

test("the deletion notice tells the user their complaint records were kept", () => {
  // A notice claiming "everything was deleted" while redacted disputes survive is a misrepresentation
  // to the one person it is addressed to.
  const notice = retainedDisputeNotice();
  const categories = retainedRecords().map((hold) => hold.category);
  assert.ok(categories.includes(notice.category), "the notice must be part of the retained list");
  assert.match(notice.reason, /redacted/);
  assert.ok(notice.retentionDays > 0);
});

test("an unfinished redaction blocks auth deletion, like any other pending erasure", () => {
  // The departed person's name is still legible in a complaint: that is unfinished erasure, not a
  // deferrable detail.
  assert.equal(
    mayDeleteAuthUser({ storagePending: 0, firestorePending: 0, disputesRedactionPending: 1 }),
    false
  );
  assert.equal(
    mayDeleteAuthUser({ storagePending: 0, firestorePending: 0, disputesRedactionPending: 0 }),
    true
  );
  const reason = deletionRefusalReason({
    storagePending: 0,
    firestorePending: 0,
    disputesRedactionPending: 2,
  });
  assert.match(reason, /complaint record/);
});

test("a redaction failure is reported as pending, not swallowed", () => {
  // The count has to reach `progress`, or a run where every dispute failed reads as a clean deletion.
  const reason = deletionRefusalReason({
    storagePending: 0,
    firestorePending: 0,
    disputesRedactionPending: 1,
  });
  assert.notEqual(reason, "");
  assert.match(reason, /account was kept/);
});
