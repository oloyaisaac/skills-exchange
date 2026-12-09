/**
 * PHASE 2 / §8: the disputes queue records who read other people's evidence, and why.
 *
 * The defect: `sensitiveAccess.ts` implemented a hash-chained, tamper-evident audit trail for reading
 * private records, was tested 19 times, and was imported by NOTHING. Meanwhile `getDisputesQueue`
 * returned every dispute -- both parties' statements, evidence references, payment records -- to any
 * administrator, with no purpose recorded and no trail. Every admin MUTATION wrote `admin_audit`; the
 * most sensitive READ in the product wrote nothing, because `check_admin_audit_written.mjs` exempts
 * read-only callables.
 *
 * These tests cover the parts that can be executed without a Firestore emulator: that the trail this
 * now writes is a valid chain, that a refusal must say why, and that the callable actually calls the
 * writer (which is the property the orphaned module lacked).
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { appendAudit, verifyChain, GENESIS_HASH } from "../lib/sensitiveAccess.js";

test("the trail the queue writes is a verifiable hash chain", () => {
  // Same shape `recordSensitiveRead` builds: one entry per read, chained from the genesis hash.
  let ledger = [];
  const reads = [
    { actorUid: "admin1", outcome: "GRANTED", purposeRef: "dispute-42" },
    // The helper substitutes "(none supplied)" before it reaches the ledger, because the ledger refuses
    // a blank purpose and a refused read is by definition a read with no purpose.
    { actorUid: "admin1", outcome: "DENIED", purposeRef: "(none supplied)", denialReason: "NO_PURPOSE" },
    { actorUid: "admin2", outcome: "GRANTED", purposeRef: "dispute-43" },
  ];
  for (const read of reads) {
    ledger = appendAudit(ledger, {
      action: "READ_SENSITIVE_RECORD",
      recordType: "dispute_evidence",
      subjectUid: "",
      at: Date.parse("2026-11-24T10:00:00Z") + ledger.length,
      ...read,
    });
  }

  assert.equal(ledger.length, 3);
  assert.equal(ledger[0].prevHash, GENESIS_HASH);
  const verified = verifyChain(ledger);
  assert.equal(verified.ok, true, `the chain must verify; got ${JSON.stringify(verified)}`);
  assert.equal(verified.length, 3);
});

test("editing a recorded read breaks the chain from that point", () => {
  // The property that makes it a trail rather than a field. If someone with database access changes
  // a DENIED into a GRANTED, a reader can tell.
  let ledger = [];
  for (const purpose of ["p1", "p2", "p3"]) {
    ledger = appendAudit(ledger, {
      actorUid: "admin1",
      action: "READ_SENSITIVE_RECORD",
      recordType: "dispute_evidence",
      subjectUid: "",
      purposeRef: purpose,
      outcome: "GRANTED",
      at: 1_700_000_000_000 + ledger.length,
    });
  }
  const tampered = ledger.map((entry) => ({ ...entry }));
  tampered[1] = { ...tampered[1], purposeRef: "a-different-purpose" };
  const result = verifyChain(tampered);
  assert.equal(result.ok, false, "a modified entry must not verify");
});

test("a denial must state a reason, and a grant must not carry one", () => {
  const base = {
    actorUid: "admin1",
    action: "READ_SENSITIVE_RECORD",
    recordType: "dispute_evidence",
    subjectUid: "",
    at: 1_700_000_000_000,
  };
  // A blank purpose is refused by the ledger, even on a denial -- which is why the queue substitutes
  // "(none supplied)" and records NO_PURPOSE as the denial reason. Both facts are asserted, because
  // together they are what makes a refused read legible to a reviewer.
  assert.throws(
    () => appendAudit([], { ...base, outcome: "DENIED", purposeRef: "", denialReason: "NO_PURPOSE" }),
    /purpose/i,
    "a blank purpose is refused by the ledger",
  );
  const denial = appendAudit([], {
    ...base,
    outcome: "DENIED",
    purposeRef: "(none supplied)",
    denialReason: "NO_PURPOSE",
  });
  assert.equal(denial[0].outcome, "DENIED");
  assert.equal(denial[0].denialReason, "NO_PURPOSE");
  assert.throws(
    () => appendAudit([], { ...base, outcome: "GRANTED", purposeRef: "p1", denialReason: "because" }),
    /denial reason/i,
    "a granted read cannot carry a denial reason",
  );
  assert.throws(() => appendAudit([], { ...base, outcome: "GRANTED", purposeRef: "  " }), /purpose/i);
});

test("the queue calls the audit writer on both paths", () => {
  // A source check, and labelled as one: this cannot prove the write reaches Firestore (that needs the
  // emulator). What it can prove is the thing that was actually broken -- that the call exists. An
  // orphaned module is not caught by any behavioural test, because there is no behaviour to observe.
  const source = fs.readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("export const getDisputesQueue");
  assert.ok(start > 0, "getDisputesQueue must exist");
  const end = source.indexOf("\n});", start);
  const handler = source.slice(start, end);

  assert.match(handler, /purposeRef/, "the handler must read a purpose reference");
  assert.match(handler, /recordSensitiveRead\(/, "the handler must write the sensitive-read trail");
  const calls = handler.match(/recordSensitiveRead\(/g) || [];
  assert.equal(calls.length, 2, `a grant AND a denial must be recorded; found ${calls.length} call(s)`);
  assert.match(handler, /NO_PURPOSE/, "a missing purpose must be recorded as such, not as an empty string");
  assert.doesNotMatch(handler, /as never/, "no cast may paper over a shape mismatch");
});

test("the ledger collection is admin-readable and unwritable from a client", () => {
  // The rule itself is executed by the emulator suite in CI (rules-test/firestore.rules.test.mjs). This
  // asserts only that the rule was not forgotten, which is the failure mode REM-031 found for OTP.
  const rules = fs.readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8");
  const block = rules.match(/match \/sensitive_access_ledger\/\{[^}]+\} \{([^}]*)\}/);
  assert.ok(block, "sensitive_access_ledger must have an explicit rule, not default-deny alone");
  assert.match(block[1], /allow read: if isAdmin\(\)/);
  assert.match(block[1], /allow write: if false/);
});
