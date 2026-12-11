/**
 * T49: quotations → approved revisions → final invoice → monthly earnings statements.
 *
 * The money on a job does not move once. A worker quotes, the resident agrees, the work changes ("the
 * pump was seized, it is another 40,000"), and eventually someone is owed something. Every step of that is
 * a place where the two parties can remember the conversation differently, and where a number written by
 * the worker alone must not become the amount that gets paid.
 *
 * ## The rule this module exists to enforce
 *
 * **A revision is only ever an OFFER until the resident approves it.** The amount that may be invoiced is
 * the sum of the approved amounts. A worker who adds a line item does not thereby raise the price; a
 * resident who approves a 40,000 revision has agreed to 40,000 that they can point at later. Anything
 * else turns a quote into an open tab, which is precisely the failure the brief's "approved revisions"
 * language is guarding.
 *
 * ## Why no PDF and no download
 *
 * A statement is a VIEW over the ledger, rendered where it is read. There is no file to email, no CSV, and
 * deliberately no `downloadStatement()`: a money document that leaves the platform loses the context that
 * makes it honest (the job, the revision it came from, the dispute that paused it), and the brief forbids
 * the download feature outright.
 *
 * ## What is deliberately absent
 *
 * No tax calculation. Uganda's VAT treatment of a marketplace's commission depends on facts this code does
 * not have, and a wrong tax line on an invoice is worse than none. The shape leaves room for it
 * (`taxTotal`, computed by whoever owns that decision) rather than guessing.
 */

/** Money in UGX, integer. Uganda shillings have no minor unit in practice, and floats lose cents. */
export type Ugx = number;

export const INVOICE_STATUSES = [
  /** The work is agreed and the amount is being assembled. */
  "DRAFT",
  /** Sent to the resident. Not yet agreed, and NOT yet payable. */
  "ISSUED",
  /** The resident has accepted the amount. This is the only status that may be paid. */
  "APPROVED",
  "PAID",
  "VOID",
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const REVISION_STATUSES = ["PROPOSED", "APPROVED", "REJECTED", "WITHDRAWN"] as const;
export type RevisionStatus = (typeof REVISION_STATUSES)[number];

export interface Revision {
  /** Stable id, so an approval can be pointed at. */
  id: string;
  /** What changed, in the worker's words. Required: "misc" is how a dispute starts. */
  reason: string;
  /** Positive to add, negative to reduce. A reduction is a real case (the part was cheaper). */
  amountDelta: Ugx;
  status: RevisionStatus;
  proposedBy: string;
  proposedAt: number;
  /** Who approved it and when. Empty until approved. */
  approvedBy: string;
  approvedAt: number;
}

export interface InvoiceLine {
  description: string;
  amount: Ugx;
  /** Where the line came from: the original quote, or an approved revision. */
  source: "QUOTE" | "REVISION";
  /** Required for a REVISION line so every charge traces to an approval. */
  revisionId?: string;
}

const MAX_AMOUNT: Ugx = 100_000_000; // UGX 100m: beyond this a job is not a household repair.

function integer(value: unknown): Ugx | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null;
}

/**
 * Can the worker propose this revision?
 *
 * The refusals are specific because a worker who is told "invalid" will simply add the charge to the next
 * revision, which is the behaviour this is trying to prevent.
 */
export function validateRevision(input: {
  reason: string;
  amountDelta: Ugx;
  currentApprovedTotal: Ugx;
  existing: Revision[];
}): { ok: true } | { ok: false; problem: string } {
  const reason = (input.reason ?? "").trim();
  const delta = integer(input.amountDelta);

  if (delta === null) return { ok: false, problem: "Enter the amount for this change." };
  if (delta === 0) return { ok: false, problem: "A revision that changes nothing is not a revision." };
  if (Math.abs(delta) > MAX_AMOUNT) {
    return { ok: false, problem: "That amount is larger than any job on this platform allows." };
  }
  // A bare "misc" or "extra" is how a dispute starts: the resident cannot tell what they are paying for.
  if (reason.length < 10) {
    return { ok: false, problem: "Say what changed, in at least ten characters, so the resident can judge it." };
  }
  if (delta < 0 && input.currentApprovedTotal + delta < 0) {
    return { ok: false, problem: "A reduction cannot take the total below zero." };
  }

  // One open proposal at a time. Two live proposals is how a resident approves both of an alternative pair.
  const open = input.existing.filter((revision) => revision.status === "PROPOSED");
  if (open.length > 0) {
    return {
      ok: false,
      problem: "There is already a change waiting for the resident's approval. Withdraw it or wait for a decision.",
    };
  }

  return { ok: true };
}

/**
 * Approve a proposal. Only the resident may, and only one that is still open.
 *
 * Modelled separately from "set status = APPROVED" because the two things that go wrong here are silent:
 * approving a proposal that was withdrawn, and approving one twice (which, on a positive delta, would
 * double the charge if the total were ever summed from approvals rather than tracked).
 */
export function approveRevision(
  revision: Revision,
  approverUid: string,
  jobOwnerUid: string,
  now: number
): { ok: true; revision: Revision } | { ok: false; problem: string } {
  if (approverUid !== jobOwnerUid) {
    return { ok: false, problem: "Only the resident who posted the job can approve a change to it." };
  }
  if (revision.proposedBy === approverUid) {
    // A worker cannot be the resident on the same job. Belt and braces: if the data ever let them be, the
    // approval would be self-dealing, which is the one thing this whole mechanism exists to prevent.
    return { ok: false, problem: "The person who proposed a change cannot approve it." };
  }
  if (revision.status !== "PROPOSED") {
    return { ok: false, problem: `This change is ${revision.status.toLowerCase()} and cannot be approved.` };
  }
  return {
    ok: true,
    revision: { ...revision, status: "APPROVED", approvedBy: approverUid, approvedAt: now },
  };
}

/**
 * The invoice total. Approved revisions only.
 *
 * This is the single most important function in the module: the number it returns is the number that may
 * be paid. It reads `APPROVED` and ignores everything else, so a proposed or rejected revision cannot
 * reach it however the rest of the system is written.
 */
export function billableLines(quote: { description: string; amount: Ugx }, revisions: Revision[]): InvoiceLine[] {
  const lines: InvoiceLine[] = [];
  const base = integer(quote.amount);
  if (base !== null && base !== 0) {
    lines.push({ description: quote.description, amount: base, source: "QUOTE" });
  }
  for (const revision of revisions) {
    // APPROVED only. Not PROPOSED (the resident has not agreed), not REJECTED, not WITHDRAWN.
    if (revision.status !== "APPROVED") continue;
    const delta = integer(revision.amountDelta);
    if (delta === null || delta === 0) continue;
    lines.push({
      description: revision.reason,
      amount: delta,
      source: "REVISION",
      revisionId: revision.id,
    });
  }
  return lines;
}

export function invoiceTotal(quote: { description: string; amount: Ugx }, revisions: Revision[]): Ugx {
  return billableLines(quote, revisions).reduce((sum, line) => sum + line.amount, 0);
}

/**
 * An invoice may only be ISSUED once the work has reached a billable stage, and may only be APPROVED by
 * the resident it is addressed to.
 *
 * `PAID` is deliberately not reachable from here: paying is the escrow path's job, and an invoice module
 * that could mark itself paid would be a second way to move money.
 */
export function canIssueInvoice(input: {
  status: InvoiceStatus;
  total: Ugx;
  lines: InvoiceLine[];
  openRevisions: number;
  jobStatus: string;
}): { ok: true } | { ok: false; problem: string } {
  if (input.status !== "DRAFT") {
    return { ok: false, problem: `An invoice in ${input.status.toLowerCase()} cannot be issued again.` };
  }
  if (input.openRevisions > 0) {
    // Issuing while a change is pending bills an amount that is about to move, which is exactly the
    // "invoice arrives, then a surprise extra" pattern residents complain about -- and it is unfair to the
    // WORKER too, because the resident then disputes the whole invoice rather than the one line.
    return { ok: false, problem: "Settle the pending change before issuing the invoice." };
  }
  if (input.total <= 0) {
    return { ok: false, problem: "There is nothing to invoice yet." };
  }
  if (input.total > MAX_AMOUNT) {
    return { ok: false, problem: "That total is larger than any job on this platform allows." };
  }
  // Every revision-sourced line must name its approval, so a charge cannot appear without one.
  const untraceable = input.lines.filter((line) => line.source === "REVISION" && !line.revisionId);
  if (untraceable.length > 0) {
    return { ok: false, problem: "Every charge from a change must record which approval it came from." };
  }
  const billable = ["COMPLETED", "WORK_COMPLETED", "IN_PROGRESS", "PAYMENT_RELEASED", "RELEASED"];
  if (!billable.includes(input.jobStatus)) {
    return { ok: false, problem: "The work has not started, so there is nothing to invoice." };
  }
  return { ok: true };
}

// ------------------------------------------------------------------------------------------------
// Monthly earnings statements
// ------------------------------------------------------------------------------------------------

export interface EarningsLine {
  jobId: string;
  completedAt: number;
  /** What the resident paid for the work. */
  grossAmount: Ugx;
  /** The platform's commission, as a negative number. */
  commission: Ugx;
  /** What the worker is owed for this job: gross + commission. */
  netAmount: Ugx;
}

export interface MonthlyStatement {
  /** `YYYY-MM`, in UTC. */
  period: string;
  jobsCompleted: number;
  grossTotal: Ugx;
  commissionTotal: Ugx;
  netTotal: Ugx;
  lines: EarningsLine[];
  /**
   * Jobs in the period that are NOT counted, and why. A statement that silently omits them reads as an
   * error to the worker and as an omission to an auditor.
   */
  excluded: Array<{ jobId: string; reason: "DISPUTED" | "NOT_YET_SETTLED" | "REFUNDED" }>;
}

export function periodOf(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Build one month's statement.
 *
 * A job counts when it is SETTLED in the period, not when it was posted: a worker's question is "what did
 * I earn this month", and a job that was released on the 1st of the next month is next month's money
 * however long the work took. The boundary is UTC because the platform is not in one timezone and a
 * statement that shifts by an hour at a month edge cannot be reconciled against the ledger.
 */
export function buildMonthlyStatement(
  period: string,
  jobs: Array<{
    jobId: string;
    settledAt: number;
    grossAmount: Ugx;
    commission: Ugx;
    status: "SETTLED" | "DISPUTED" | "NOT_YET_SETTLED" | "REFUNDED";
  }>
): MonthlyStatement {
  const lines: EarningsLine[] = [];
  const excluded: MonthlyStatement["excluded"] = [];

  for (const job of jobs) {
    if (periodOf(job.settledAt) !== period) continue;
    if (job.status !== "SETTLED") {
      excluded.push({ jobId: job.jobId, reason: job.status });
      continue;
    }
    const gross = integer(job.grossAmount) ?? 0;
    const commission = integer(job.commission) ?? 0;
    lines.push({
      jobId: job.jobId,
      completedAt: job.settledAt,
      grossAmount: gross,
      // Stored negative so a statement can be summed without a sign convention to remember -- and so a
      // commission that was entered as positive by mistake cannot silently inflate a worker's total.
      commission: commission > 0 ? -commission : commission,
      netAmount: gross + (commission > 0 ? -commission : commission),
    });
  }

  // Newest first: a worker opening a statement is looking for the most recent job.
  lines.sort((a, b) => b.completedAt - a.completedAt);

  return {
    period,
    jobsCompleted: lines.length,
    grossTotal: lines.reduce((sum, line) => sum + line.grossAmount, 0),
    commissionTotal: lines.reduce((sum, line) => sum + line.commission, 0),
    netTotal: lines.reduce((sum, line) => sum + line.netAmount, 0),
    lines,
    excluded,
  };
}

/**
 * The sentence a statement is allowed to make about money that has not arrived.
 *
 * Deliberately not "you will be paid on Friday": the platform does not control a mobile-money provider's
 * settlement, and a promise it cannot keep is the kind of over-claim the brief forbids.
 */
export function payoutNote(netTotal: Ugx): string {
  if (netTotal <= 0) return "No earnings for this period.";
  return "Earnings for this period reflect jobs settled in it. Payouts are made by your mobile money provider and may appear separately.";
}
