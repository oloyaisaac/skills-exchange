/**
 * REM-090: the audit-chain verifier.
 *
 * `verifyChain` shipped with the chain and nothing in production ever called it, so the trail was
 * tamper-evident only in principle. These tests cover the part that is easy to get wrong when wiring
 * it to a database: the difference between a chain that is BROKEN and one that could not be READ,
 * and the fact that a truncated sweep must not report itself as a clean one.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { appendAudit, verifyChain } from "../lib/sensitiveAccess.js";
import {
  alertFor,
  classifyLedger,
  summariseVerification,
} from "../lib/auditChainVerification.js";

const NOW = Date.parse("2026-06-01T10:00:00Z");

const event = (over = {}) => ({
  actorUid: "admin-1",
  action: "READ_SENSITIVE_RECORD",
  recordType: "dispute_evidence",
  subjectUid: "user-9",
  purposeRef: "DISPUTE-441",
  outcome: "GRANTED",
  resultCount: 1,
  at: NOW,
  ...over,
});

/** A real chain, built by the same function production uses. */
function chain(length = 3) {
  let ledger = [];
  for (let i = 0; i < length; i += 1) ledger = appendAudit(ledger, event({ at: NOW + i }));
  return ledger;
}

test("an intact chain verifies, and reports its real length", () => {
  const entries = chain(4);
  const verdict = classifyLedger({ ledgerId: "admin-1_2026-06-01", entries }, verifyChain);
  assert.equal(verdict.status, "intact");
  assert.equal(verdict.length, 4);
  assert.equal(verdict.headHash, entries[entries.length - 1].hash);
});

test("an edited entry is found at its own position, not just 'somewhere'", () => {
  // The whole point of wiring the verifier: this mutation is invisible to any reader who does not
  // recompute the hashes, and it is now found and located.
  const entries = structuredClone(chain(5));
  entries[2].purposeRef = "something else entirely";
  const verdict = classifyLedger({ ledgerId: "admin-1_2026-06-01", entries }, verifyChain);
  assert.equal(verdict.status, "broken");
  assert.equal(verdict.brokenAtSeq, 3, "seq is 1-based, so the third entry");
  assert.equal(verdict.reason, "HASH_MISMATCH");
});

test("a deleted entry breaks the link, and the break is located", () => {
  const entries = structuredClone(chain(5));
  entries.splice(1, 1); // remove seq 2
  const verdict = classifyLedger({ ledgerId: "admin-1_2026-06-01", entries }, verifyChain);
  assert.equal(verdict.status, "broken");
  // 3, not 2, and the distinction is worth being precise about: `verifyChain` reports the first
  // entry whose OWN seq does not match its position. After removing seq 2, position 2 holds seq 3,
  // so the break is reported at seq 3 with reason BAD_SEQ. A reader who expects "2" here would be
  // expecting the position that is now empty -- which no longer exists in the document to point at.
  // What matters for an operator is that the chain is broken and approximately where; 3 satisfies
  // that, and the reason string says it was a gap rather than an edit.
  assert.equal(verdict.brokenAtSeq, 3);
  assert.equal(verdict.reason, "BAD_SEQ");
});

test("a headHash that disagrees with the last entry is a break even when every entry verifies", () => {
  // A chain truncated to a shorter PREFIX still verifies from genesis -- every remaining entry is
  // internally consistent. What catches it is the stored head: the document still claims a head hash
  // the remaining entries do not end at. This is the case a naive "verifyChain ok" check misses.
  const entries = chain(5);
  const truncated = entries.slice(0, 3);
  assert.equal(verifyChain(truncated).ok, true, "the prefix itself is valid, which is the trap");
  const verdict = classifyLedger(
    { ledgerId: "admin-1_2026-06-01", entries: truncated, headHashMismatch: true },
    verifyChain
  );
  assert.equal(verdict.status, "broken");
  assert.equal(verdict.reason, "HEAD_HASH_MISMATCH");
  assert.equal(verdict.brokenAtSeq, 3);
});

test("an unreadable ledger is a gap, not tampering", () => {
  // Conflating these either hides an alteration or pages an operator about an index error. Both are
  // failures of the monitor rather than of the chain.
  const verdict = classifyLedger(
    { ledgerId: "admin-1_2026-06-01", readError: "FAILED_PRECONDITION: missing index" },
    verifyChain
  );
  assert.equal(verdict.status, "unreadable");
});

test("an empty ledger is neither intact nor broken", () => {
  const verdict = classifyLedger({ ledgerId: "admin-1_2026-06-01", entries: [] }, verifyChain);
  assert.equal(verdict.status, "empty");
});

test("only a broken chain pages; an unreadable one is counted and stays quiet", () => {
  const sweep = summariseVerification(NOW, [
    classifyLedger({ ledgerId: "a", entries: chain(2) }, verifyChain),
    classifyLedger({ ledgerId: "b", readError: "permission denied" }, verifyChain),
    classifyLedger({ ledgerId: "c", entries: [] }, verifyChain),
  ]);
  assert.equal(sweep.ledgers, 3);
  assert.equal(sweep.intact, 1);
  assert.equal(sweep.unreadable, 1, "a blind spot is visible as a number");
  assert.equal(sweep.empty, 1);
  assert.equal(sweep.broken, 0);
  assert.equal(sweep.alerts, false, "an unreadable ledger must not page every night");
  assert.equal(alertFor(sweep), null);
});

test("a broken chain produces one actionable alert naming the ledger and the position", () => {
  const broken = structuredClone(chain(4));
  broken[1].outcome = "DENIED";
  const sweep = summariseVerification(NOW, [
    classifyLedger({ ledgerId: "admin-1_2026-06-01", entries: broken }, verifyChain),
  ]);
  assert.equal(sweep.alerts, true);
  const alert = alertFor(sweep);
  assert.equal(alert.kind, "audit_chain_broken");
  assert.match(alert.body, /admin-1_2026-06-01/);
  assert.match(alert.body, /entry 2/);
  assert.match(alert.body, /HASH_MISMATCH/);
});

test("several breaks are summarised, and the alert still names the first one", () => {
  const first = structuredClone(chain(3));
  first[0].resultCount = 99;
  const second = structuredClone(chain(3));
  second[2].at = NOW + 999;
  const sweep = summariseVerification(NOW, [
    classifyLedger({ ledgerId: "z_first", entries: first }, verifyChain),
    classifyLedger({ ledgerId: "a_second", entries: second }, verifyChain),
  ]);
  assert.equal(sweep.broken, 2);
  assert.equal(sweep.findings.length, 2);
  const alert = alertFor(sweep);
  assert.match(alert.body, /z_first/, "insertion order is the read order, so the alert is deterministic");
  assert.match(alert.body, /\(\+1 more\)/);
});
