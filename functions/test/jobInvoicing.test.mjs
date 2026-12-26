import test from "node:test";
import assert from "node:assert/strict";

import {
  approveRevision,
  billableLines,
  buildMonthlyStatement,
  canIssueInvoice,
  invoiceTotal,
  payoutNote,
  periodOf,
  validateRevision,
} from "../lib/jobInvoicing.js";

const revision = (over = {}) => ({
  id: "rev_1",
  reason: "The pump was seized and needed replacing",
  amountDelta: 40_000,
  status: "PROPOSED",
  proposedBy: "worker_1",
  proposedAt: 0,
  approvedBy: "",
  approvedAt: 0,
  ...over,
});
const quote = { description: "Replace the kitchen tap", amount: 60_000 };

// ------------------------------------------------------------------------------------------------
// T49: the number that may be paid is the sum of APPROVED amounts, and nothing else.
// ------------------------------------------------------------------------------------------------

test("T49: a proposed revision does not change what is owed", () => {
  // The rule the whole module exists to enforce. A worker who adds a line item has not thereby raised the
  // price -- otherwise a quote is an open tab.
  const proposed = revision({ status: "PROPOSED" });
  assert.equal(invoiceTotal(quote, [proposed]), 60_000);
  assert.equal(billableLines(quote, [proposed]).length, 1);
});

test("T49: an approved revision adds to the total, and the line names its approval", () => {
  const approved = revision({ status: "APPROVED", approvedBy: "owner_1", approvedAt: 10 });
  const lines = billableLines(quote, [approved]);
  assert.equal(invoiceTotal(quote, [approved]), 100_000);
  const added = lines.find((line) => line.source === "REVISION");
  assert.equal(added.revisionId, "rev_1", "a charge must trace to the approval that justified it");
});

test("T49: a rejected or withdrawn revision is ignored, and a reduction is honoured when approved", () => {
  assert.equal(invoiceTotal(quote, [revision({ status: "REJECTED" })]), 60_000);
  assert.equal(invoiceTotal(quote, [revision({ status: "WITHDRAWN" })]), 60_000);
  // A reduction is a real case: the part turned out to be cheaper.
  const cheaper = revision({ status: "APPROVED", amountDelta: -15_000 });
  assert.equal(invoiceTotal(quote, [cheaper]), 45_000);
});

test("T49: only the resident may approve, and never the person who proposed it", () => {
  // Self-dealing is the one thing this mechanism exists to prevent.
  assert.equal(approveRevision(revision(), "worker_1", "owner_1", 1).ok, false);
  const selfApproved = approveRevision(revision(), "worker_1", "worker_1", 1);
  assert.equal(selfApproved.ok, false);
  assert.match(selfApproved.problem, /proposed a change cannot approve/);
  assert.equal(approveRevision(revision(), "owner_1", "owner_1", 1).ok, true);
});

test("T49: a revision cannot be approved twice or after being withdrawn", () => {
  // Double approval on a positive delta would double the charge if the total were ever summed from
  // approvals. It is summed from APPROVED lines, so the status check is the guard.
  const already = revision({ status: "APPROVED" });
  assert.equal(approveRevision(already, "owner_1", "owner_1", 1).ok, false);
  assert.equal(approveRevision(revision({ status: "WITHDRAWN" }), "owner_1", "owner_1", 1).ok, false);
});

test("T49: a bare 'misc' revision is refused, because it is how a dispute starts", () => {
  const result = validateRevision({
    reason: "misc",
    amountDelta: 40_000,
    currentApprovedTotal: 60_000,
    existing: [],
  });
  assert.equal(result.ok, false);
  assert.match(result.problem, /what changed/);
});

test("T49: two live proposals at once are refused, so a resident cannot approve both of an alternative pair", () => {
  const result = validateRevision({
    reason: "Second option for the same repair",
    amountDelta: 30_000,
    currentApprovedTotal: 60_000,
    existing: [revision({ status: "PROPOSED" })],
  });
  assert.equal(result.ok, false);
  assert.match(result.problem, /already a change waiting/);
});

test("T49: a reduction cannot take the total below zero, and a zero revision is not a revision", () => {
  assert.equal(validateRevision({ reason: "Cheaper part arrived", amountDelta: -90_000, currentApprovedTotal: 60_000, existing: [] }).ok, false);
  assert.equal(validateRevision({ reason: "Nothing really changed", amountDelta: 0, currentApprovedTotal: 60_000, existing: [] }).ok, false);
});

// ------------------------------------------------------------------------------------------------
// T49: an invoice cannot be issued while its own total is still moving.
// ------------------------------------------------------------------------------------------------

test("T49: an invoice cannot be issued while a change is pending", () => {
  // Issuing mid-change bills an amount that is about to move: the "invoice arrives, then a surprise extra"
  // pattern. It is unfair to the WORKER too, because the resident then disputes the whole invoice.
  const lines = billableLines(quote, []);
  const result = canIssueInvoice({ status: "DRAFT", total: 60_000, lines, openRevisions: 1, jobStatus: "COMPLETED" });
  assert.equal(result.ok, false);
  assert.match(result.problem, /pending change/);
});

test("T49: an invoice cannot be issued before the work has started", () => {
  const lines = billableLines(quote, []);
  assert.equal(canIssueInvoice({ status: "DRAFT", total: 60_000, lines, openRevisions: 0, jobStatus: "REQUESTED" }).ok, false);
  assert.equal(canIssueInvoice({ status: "DRAFT", total: 60_000, lines, openRevisions: 0, jobStatus: "IN_PROGRESS" }).ok, true);
});

test("T49: an invoice cannot mark itself paid — paying is the escrow path's job", () => {
  // A module that could mark an invoice PAID would be a second way to move money.
  const lines = billableLines(quote, []);
  assert.equal(canIssueInvoice({ status: "PAID", total: 60_000, lines, openRevisions: 0, jobStatus: "COMPLETED" }).ok, false);
  assert.equal(canIssueInvoice({ status: "ISSUED", total: 60_000, lines, openRevisions: 0, jobStatus: "COMPLETED" }).ok, false);
});

// ------------------------------------------------------------------------------------------------
// T49: the monthly statement has to be reconcilable, which means it names what it left out.
// ------------------------------------------------------------------------------------------------

test("T49: a statement counts jobs settled in the period, not jobs posted in it", () => {
  // A worker's question is "what did I earn this month". A job released on the 1st of next month is next
  // month's money however long the work took.
  const jobs = [
    { jobId: "a", settledAt: Date.UTC(2026, 10, 5), grossAmount: 100_000, commission: 10_000, status: "SETTLED" },
    { jobId: "b", settledAt: Date.UTC(2026, 10, 28), grossAmount: 50_000, commission: 5_000, status: "SETTLED" },
    { jobId: "c", settledAt: Date.UTC(2026, 11, 1), grossAmount: 70_000, commission: 7_000, status: "SETTLED" },
  ];
  const statement = buildMonthlyStatement("2026-11", jobs);
  assert.equal(statement.jobsCompleted, 2);
  assert.equal(statement.grossTotal, 150_000);
  assert.equal(statement.netTotal, 135_000, "net is gross minus commission");
  assert.ok(!statement.lines.some((line) => line.jobId === "c"), "December money must not appear in November");
});

test("T49: a statement NAMES what it excluded, and why", () => {
  // A statement that silently omits a disputed job reads as an error to the worker and as an omission to
  // an auditor.
  const jobs = [
    { jobId: "a", settledAt: Date.UTC(2026, 10, 5), grossAmount: 100_000, commission: 10_000, status: "SETTLED" },
    { jobId: "disputed", settledAt: Date.UTC(2026, 10, 6), grossAmount: 80_000, commission: 8_000, status: "DISPUTED" },
    { jobId: "refunded", settledAt: Date.UTC(2026, 10, 7), grossAmount: 40_000, commission: 4_000, status: "REFUNDED" },
  ];
  const statement = buildMonthlyStatement("2026-11", jobs);
  assert.equal(statement.jobsCompleted, 1);
  assert.deepEqual(
    statement.excluded.map((entry) => entry.jobId),
    ["disputed", "refunded"]
  );
  assert.equal(statement.excluded[0].reason, "DISPUTED");
});

test("T49: a commission keyed as positive is still subtracted, not added", () => {
  // The one sign mistake that would inflate a worker's total. Normalised on the way in rather than trusted.
  const job = { jobId: "a", settledAt: Date.UTC(2026, 10, 5), grossAmount: 100_000, commission: 10_000, status: "SETTLED" };
  const statement = buildMonthlyStatement("2026-11", [job]);
  assert.equal(statement.commissionTotal, -10_000);
  assert.equal(statement.netTotal, 90_000);
});

test("T49: the statement makes no promise the platform cannot keep", () => {
  // Not "you will be paid on Friday": the platform does not control a mobile-money provider's settlement.
  const note = payoutNote(135_000);
  assert.doesNotMatch(note, /will be paid|Friday|guaranteed|within \d+ (hours|days)/i);
  assert.match(note, /provider/i, "the note should say who actually moves the money");
});

test("T49: a period is UTC, so a statement cannot shift by an hour at a month edge", () => {
  // The platform is not in one timezone, and a statement that moves a job between months at midnight
  // cannot be reconciled against the ledger.
  assert.equal(periodOf(Date.UTC(2026, 10, 30, 23, 59)), "2026-11");
  assert.equal(periodOf(Date.UTC(2026, 11, 1, 0, 1)), "2026-12");
});
