import test from "node:test";
import assert from "node:assert/strict";

import {
  KNOWN_JOB_STATUSES,
  buildHistoryEntry,
  changedFields,
  describeEntry,
  isKnownStatus,
  minutesBetween,
  orderHistory,
} from "../lib/jobHistory.js";

// ------------------------------------------------------------------------------------------------
// T9/§13: history is the only record that a transition ever happened.
// ------------------------------------------------------------------------------------------------

test("T9: a status change is recorded with both sides of the change", () => {
  // The whole point. The job document says one status; the history says how it got there. A dispute
  // asking "did the worker arrive before the resident cancelled?" is answerable only from this.
  const entry = buildHistoryEntry(
    { status: "IN_PROGRESS" },
    { status: "COMPLETED" },
    1_700_000_000_000,
    "",
    7
  );
  assert.ok(entry);
  assert.equal(entry.fromStatus, "IN_PROGRESS");
  assert.equal(entry.toStatus, "COMPLETED");
  assert.equal(entry.kind, "STATUS_CHANGE");
  assert.equal(entry.seq, 7);
});

test("T9: a write that changed nothing worth recording appends nothing", () => {
  // `syncJobToFirestore` writes the WHOLE document on every client-side edit, including edits that touch
  // only a description or a photo URL. Appending an entry for each would make the history unreadable and
  // the collection expensive -- which is how audit trails get switched off.
  const entry = buildHistoryEntry(
    { status: "REQUESTED", escrowStatus: "QUOTE_PENDING" },
    { status: "REQUESTED", escrowStatus: "QUOTE_PENDING" },
    1_700_000_000_000,
    "",
    1
  );
  assert.equal(entry, null);
});

test("T9: a change that is not a status change is still recorded, with its own kind", () => {
  const escrow = buildHistoryEntry(
    { status: "ACCEPTED_FUNDED", escrowStatus: "QUOTE_PENDING" },
    { status: "ACCEPTED_FUNDED", escrowStatus: "FUNDS_LOCKED_IN_ESCROW" },
    1_700_000_000_000,
    "",
    2
  );
  assert.ok(escrow);
  assert.equal(escrow.kind, "ESCROW_CHANGE");
  assert.deepEqual(escrow.changedFields, ["escrowStatus"]);
  assert.equal(escrow.fromStatus, "ACCEPTED_FUNDED", "a non-status change still records the status it happened at");
});

test("T9: a job's first entry is its creation, so the timeline does not start mid-sentence", () => {
  const created = buildHistoryEntry(undefined, { status: "REQUESTED" }, 1_700_000_000_000, "", 1);
  assert.ok(created);
  assert.equal(created.fromStatus, "", "a create has no previous status and must say so, not invent one");
  assert.equal(created.toStatus, "REQUESTED");
});

test("T9: the idempotency key is deterministic, so a retried trigger cannot double-append", () => {
  // Firestore guarantees at-least-once delivery. Without this, one transition can appear twice and the
  // timeline reads as a job that went backwards and forwards.
  const args = [{ status: "REQUESTED" }, { status: "QUOTED" }, 1_700_000_000_000, "", 3];
  const a = buildHistoryEntry(...args);
  const b = buildHistoryEntry(...args);
  assert.equal(a.idempotencyKey, b.idempotencyKey);
  assert.equal(a.idempotencyKey, "REQUESTED>QUOTED:3");

  // But two genuine cycles must stay distinct -- the sequence is what distinguishes them.
  const cycle1 = { status: "REQUESTED" };
  const cycle2 = { status: "QUOTED" };
  const first = buildHistoryEntry(cycle1, cycle2, 1, "", 3);
  const second = buildHistoryEntry(cycle1, cycle2, 1, "", 9);
  assert.notEqual(first.idempotencyKey, second.idempotencyKey);
});

test("T9: both job-status vocabularies are recognised, because both reach the document", () => {
  // REM-109 found three server modules gated on only one spelling. A history validator that knew only
  // the Firestore vocabulary would mark every legacy row as unknown and report a data-quality alarm
  // that is really a vocabulary gap.
  for (const status of ["REQUESTED", "QUOTED", "POSTED", "QUOTING", "ACCEPTED_FUNDED", "IN_PROGRESS"]) {
    assert.equal(isKnownStatus(status), true, `${status} should be recognised`);
  }
  assert.equal(isKnownStatus("REQUESTED".toLowerCase()), true, "status matching should not depend on case");
  assert.equal(isKnownStatus("NOT_A_STATUS"), false);
  assert.equal(isKnownStatus(undefined), false);
  assert.equal(isKnownStatus(42), false);
});

test("T9: entries are ordered by sequence, not by clock", () => {
  // Two writers' clocks differ and the emulator uses the host clock, so `at` alone can render a timeline
  // that reads as a job going backwards. `seq` is the authority; `at` breaks a tie.
  const entries = [
    { seq: 3, at: 100, toStatus: "C" },
    { seq: 1, at: 300, toStatus: "A" },
    { seq: 2, at: 200, toStatus: "B" },
  ];
  assert.deepEqual(orderHistory(entries).map((entry) => entry.seq), [1, 2, 3]);
});

test("T9: time between two statuses is answerable — which is the question a dispute asks", () => {
  const entries = [
    { seq: 1, toStatus: "ACCEPTED_FUNDED", at: 0, fromStatus: "", changedFields: [], actorUid: "", idempotencyKey: "1", kind: "STATUS_CHANGE" },
    { seq: 2, toStatus: "IN_PROGRESS", at: 10 * 60_000, fromStatus: "ACCEPTED_FUNDED", changedFields: [], actorUid: "", idempotencyKey: "2", kind: "STATUS_CHANGE" },
    { seq: 3, toStatus: "COMPLETED", at: 70 * 60_000, fromStatus: "IN_PROGRESS", changedFields: [], actorUid: "", idempotencyKey: "3", kind: "STATUS_CHANGE" },
  ];
  assert.equal(minutesBetween(entries, "IN_PROGRESS", "COMPLETED"), 60);
  assert.equal(minutesBetween(entries, "ACCEPTED_FUNDED", "COMPLETED"), 70);

  // A pair that never occurred is zero, not NaN and not a fabricated number.
  assert.equal(minutesBetween(entries, "CANCELLED", "COMPLETED"), 0);
});

test("T9: an entry reads as a sentence a support agent can use", () => {
  // The audience that made this necessary is a person answering a dispute, not a developer reading JSON.
  const entry = buildHistoryEntry({ status: "IN_PROGRESS" }, { status: "COMPLETED" }, 1, "", 1);
  assert.match(describeEntry(entry), /IN_PROGRESS to COMPLETED/);
  assert.match(describeEntry(buildHistoryEntry(undefined, { status: "REQUESTED" }, 1, "", 1)), /created to REQUESTED/);
});

test("T9: only meaningful fields are diffed, so a description edit is not history", () => {
  const changed = changedFields(
    { status: "REQUESTED", grandTotal: 50_000, escrowStatus: "QUOTE_PENDING" },
    { status: "REQUESTED", grandTotal: 75_000, escrowStatus: "QUOTE_PENDING" }
  );
  assert.deepEqual(changed, ["grandTotal"], "an amount change must be recorded; a text edit must not");
});
