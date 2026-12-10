/**
 * Verify the sensitive-access audit chains, and decide what a result means.
 *
 * `sensitiveAccess.verifyChain` has existed since the chain was written and is covered by tests, but
 * nothing in production ever called it. A tamper-EVIDENT trail that is never examined is evidence
 * only in principle: an entry edited out of `sensitive_access_ledger` would sit there being
 * verifiable by nobody, and the difference between "intact" and "silently broken three months ago"
 * would never surface. `docs/TRUST_SAFETY_GAP_MATRIX.md` listed this as must-happen item 4.
 *
 * Pure core. The caller supplies the ledgers it read and the clock; this decides what each result
 * means and what should be raised. Kept separate from the scheduled function so the interesting
 * cases -- an empty ledger, a truncated read, a break in the middle -- are testable without a
 * database.
 *
 * The distinction this module exists to make:
 *
 *   * **A broken chain is an alarm.** Somebody or something altered or removed an entry, and the
 *     position of the first break is the finding.
 *   * **A blind spot is not the same alarm.** A ledger that could not be READ tells you nothing
 *     about whether it is intact. Reporting it as "ok" would be a lie, and reporting it as
 *     "tampering" would be a worse one -- an operator chasing a phishing incident does not need a
 *     Firestore index error dressed up as a breach. It is reported as a gap, with a count, so the
 *     coverage of the check is visible rather than implied.
 */

export const LEDGER_COLLECTION = "sensitive_access_ledger";

import type { AuditEntry } from "./sensitiveAccess";

/** One ledger as it was read, or the reason it could not be. */
export interface LedgerRead {
  /** `{actorUid}_{YYYY-MM-DD}`, the document id. */
  ledgerId: string;
  /** Entries in `seq` order, or undefined when the read failed. */
  entries?: readonly AuditEntry[];
  /** Why the read failed, when it did. */
  readError?: string;
  /** True when the document carried a `headHash` that disagrees with its own last entry. */
  headHashMismatch?: boolean;
}

export type LedgerVerdict =
  | { ledgerId: string; status: "intact"; length: number; headHash: string }
  | { ledgerId: string; status: "broken"; brokenAtSeq: number; reason: string }
  | { ledgerId: string; status: "unreadable"; reason: string }
  | { ledgerId: string; status: "empty" };

export interface VerificationSweep {
  checkedAt: number;
  ledgers: number;
  intact: number;
  broken: number;
  unreadable: number;
  empty: number;
  /** Every ledger that failed verification, with the first broken position. */
  findings: Array<{ ledgerId: string; brokenAtSeq: number; reason: string }>;
  /** Whether this sweep should page someone. */
  alerts: boolean;
}

/**
 * Classify one ledger.
 *
 * `verifyChain` is injected rather than imported so this module stays pure and so the caller uses the
 * exact function the writer used -- a verifier and a writer that disagree about the hash format is a
 * verifier that reports every chain as broken.
 */
export function classifyLedger(
  read: LedgerRead,
  verifyChain: (entries: readonly AuditEntry[]) => {
    ok: boolean;
    length?: number;
    headHash?: string;
    brokenAtSeq?: number;
    reason?: string;
  }
): LedgerVerdict {
  if (read.readError !== undefined) {
    return { ledgerId: read.ledgerId, status: "unreadable", reason: read.readError };
  }
  const entries = read.entries ?? [];
  if (entries.length === 0) {
    // A ledger document that exists with no entries is already a contradiction -- the writer creates
    // it only while appending entry 1 -- but it is not a break, and calling it one would train an
    // operator to ignore this alarm.
    return { ledgerId: read.ledgerId, status: "empty" };
  }
  const result = verifyChain(entries);
  if (!result.ok) {
    return {
      ledgerId: read.ledgerId,
      status: "broken",
      // "somewhere in this ledger something changed" is not actionable; the first position is.
      brokenAtSeq: result.brokenAtSeq ?? 0,
      reason: result.reason ?? "UNKNOWN",
    };
  }
  // The stored `headHash` is what a cheap reader would trust without walking the chain. If it does
  // not match the last entry's hash then the document disagrees with itself, which is a break even
  // when every entry verifies -- it means the head was rewritten, or the entries were replaced with a
  // shorter chain that still verifies from genesis.
  if (read.headHashMismatch === true) {
    return {
      ledgerId: read.ledgerId,
      status: "broken",
      brokenAtSeq: entries.length,
      reason: "HEAD_HASH_MISMATCH",
    };
  }
  return {
    ledgerId: read.ledgerId,
    status: "intact",
    length: result.length ?? entries.length,
    headHash: result.headHash ?? "",
  };
}

/**
 * Summarise a sweep.
 *
 * `alerts` is true only for a BROKEN chain. An unreadable ledger is reported and counted, but it does
 * not page: a permissions or index problem would page every night until somebody fixed the
 * deployment, and an alarm that fires for a known-benign cause is how a real one gets ignored. It is
 * still visible -- as a number in the report -- so "we verified 0 of 400 ledgers" cannot read as
 * health.
 */
export function summariseVerification(checkedAt: number, verdicts: readonly LedgerVerdict[]): VerificationSweep {
  const findings: VerificationSweep["findings"] = [];
  let intact = 0;
  let unreadable = 0;
  let empty = 0;
  for (const verdict of verdicts) {
    switch (verdict.status) {
      case "intact":
        intact += 1;
        break;
      case "broken":
        findings.push({ ledgerId: verdict.ledgerId, brokenAtSeq: verdict.brokenAtSeq, reason: verdict.reason });
        break;
      case "unreadable":
        unreadable += 1;
        break;
      case "empty":
        empty += 1;
        break;
    }
  }
  return {
    checkedAt,
    ledgers: verdicts.length,
    intact,
    broken: findings.length,
    unreadable,
    empty,
    findings,
    alerts: findings.length > 0,
  };
}

/** The largest number of ledgers one run will verify before refusing. */
export const VERIFY_PAGE_SIZE = 200;

/**
 * How far back each run looks.
 *
 * A ledger is per-actor-day, so a nightly run over the last 30 days covers every ledger that exists
 * plus plenty of re-checks: a break introduced today is caught tonight, and again for the following
 * weeks. Bounding by DATE rather than by page count is what makes the read a real query -- a capped
 * read with no server-side filter answers from an arbitrary prefix, so "verified 200 ledgers" would
 * say nothing about the rest.
 *
 * The limit is stated rather than implied: a ledger older than the window is not re-verified. That is
 * deliberate -- a nightly that walks all history costs more every month and reports the same breaches
 * every night -- but a reader should be able to see it, which is why the summary records `windowDays`.
 */
export const VERIFY_WINDOW_DAYS = 30;

/**
 * The alert body, kept out of the scheduled function so its wording is asserted in tests.
 *
 * Deliberately names the ledger id and the first broken position: an operator needs to know WHICH
 * document to open, and `brokenAtSeq` is the difference between "a chain is broken" and "entry 44 of
 * alice_2026-03-02 was altered".
 */
export function alertFor(sweep: VerificationSweep): { kind: string; title: string; body: string } | null {
  if (!sweep.alerts) return null;
  const first = sweep.findings[0];
  const more = sweep.findings.length > 1 ? ` (+${sweep.findings.length - 1} more)` : "";
  return {
    kind: "audit_chain_broken",
    title: "The sensitive-access audit chain failed verification",
    body:
      `Ledger ${first.ledgerId} failed at entry ${first.brokenAtSeq} (${first.reason})${more}. ` +
      "The audit trail may have been altered or truncated. Open the ledger before anything else writes to it.",
  };
}
