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
  // SEC-010: this assertion used to require `allow read: if isAdmin()`, which pinned the DEFECT rather
  // than the intent. The intent of the test -- as its own name and comment say -- is that the rule was not
  // forgotten and that the ledger is unwritable from a client. Flat `isAdmin()` also meant a
  // read_only_auditor could read the ledger outside the callable, which is the opposite of an audit trail.
  // The capability helper is the correct gate, and the role list behind it is checked against the server's
  // GRANTS in firestoreRulesRoleParity.test.mjs rather than restated here.
  assert.match(block[1], /allow read: if canReadAudit\(\)/);
  assert.match(block[1], /allow write: if false/);
});

test("the SOS queue records its reads, and names them as SOS reads", () => {
  // REM-081: `getSosQueue` returned live emergencies with precise GPS and wrote nothing. This is the
  // same assertion the dispute queue has, for the same reason -- the behavioural version needs the
  // emulator, and the failure mode is a handler that simply does not call the recorder.
  const source = fs.readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("export const getSosQueue");
  assert.ok(start > 0, "getSosQueue must exist");
  const end = source.indexOf("\n});", start);
  const handler = source.slice(start, end);

  assert.match(handler, /purposeRef/, "the handler must read a purpose reference");
  const calls = handler.match(/recordSensitiveRead\(/g) || [];
  assert.equal(calls.length, 2, `a grant AND a denial must be recorded; found ${calls.length} call(s)`);

  // The record must name what was actually disclosed. `recordSensitiveRead` hardcoded
  // "dispute_evidence" until REM-081, so an SOS read would have been filed as a dispute read -- a false
  // entry in a hash-chained trail, which is worse than the missing entry it replaced.
  const recordTypes = [...handler.matchAll(/recordType:\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(
    [...new Set(recordTypes)],
    ["sos_incident"],
    `every recorded read must be typed sos_incident; found ${JSON.stringify(recordTypes)}`
  );

  // ...and the count of what was disclosed, not merely that a read happened.
  assert.match(handler, /resultCount:\s*incidents\.length/);

  // The currently shipped mobile client sends this fixed value. The server validates it rather than
  // accepting caller text into the ledger, and withholds the incidents if the required append fails.
  assert.match(source, /const SOS_QUEUE_PURPOSE_REF = "operator_sos_queue_refresh"/);
  assert.match(handler, /suppliedPurposeRef !== SOS_QUEUE_PURPOSE_REF/);
  const grantedAudit = handler.slice(handler.indexOf('outcome: "GRANTED"'));
  assert.match(grantedAudit, /resultCount:\s*incidents\.length,\s*failClosed:\s*true/);
  assert.match(grantedAudit, /failClosedMessage:\s*"The emergency queue could not be audited\. No incident data was returned\."/);
});

test("the sensitive-read recorder is told the record type by every caller", () => {
  // The parameter is required, and this pins why: a default would silently reintroduce one record type
  // for every caller, which is exactly the defect. TypeScript enforces the argument; this asserts the
  // signature did not grow a default that would let a future caller omit it.
  const source = fs.readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("async function recordSensitiveRead");
  assert.ok(start > 0);
  const signature = source.slice(start, source.indexOf("Promise<void>", start));
  assert.match(signature, /recordType:\s*import\("\.\/adminRoles\.js"\)\.SensitiveRecord/);
  assert.doesNotMatch(signature, /recordType\?|=/, "recordType must not be optional or defaulted");
});

test("sos_incident is a sensitive record mapped to incident.read", () => {
  const roles = fs.readFileSync(new URL("../src/adminRoles.ts", import.meta.url), "utf8");
  assert.match(roles, /\|\s*"sos_incident"/, "sos_incident must be a SensitiveRecord member");
  assert.match(roles, /sos_incident:\s*"incident\.read"/, "reading an emergency requires incident.read");
});

test("the safety appeal queue uses appeal.decide and records a distinct fail-closed read", () => {
  const source = fs.readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("export const getSafetyAppealQueue =");
  const end = source.indexOf("\n});", start);
  const handler = source.slice(start, end);
  assert.match(handler, /requireCapability\(context, "appeal\.decide"\)/);
  assert.match(handler, /recordType:\s*"safety_appeal"/);
  assert.match(handler, /outcome:\s*"DENIED"/);
  assert.match(handler, /outcome:\s*"GRANTED"/);
  assert.match(handler, /failClosed:\s*true/);
  assert.equal((handler.match(/recordSensitiveRead\(/g) || []).length, 2);

  const roles = fs.readFileSync(new URL("../src/adminRoles.ts", import.meta.url), "utf8");
  assert.match(roles, /\|\s*"safety_appeal"/);
  assert.match(roles, /safety_appeal:\s*"appeal\.decide"/);
});

test("getPendingVerificationQueue has a fixed-purpose, fail-closed disclosure audit and mobile allowlist", () => {
  const source = fs.readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const checker = fs.readFileSync(new URL("../../scripts/check_admin_audit_written.mjs", import.meta.url), "utf8");
  const auditReads = checker.match(/const MUST_AUDIT_READ = \[([\s\S]*?)\];/)?.[1] ?? "";
  const readOnly = checker.match(/const READ_ONLY = \[([\s\S]*?)\];/)?.[1] ?? "";
  const start = source.indexOf("export const getPendingVerificationQueue =");
  const end = source.indexOf("\n});", start);
  const handler = source.slice(start, end);

  assert.ok(auditReads.includes("\"getPendingVerificationQueue\""));
  assert.ok(!readOnly.includes("\"getPendingVerificationQueue\""));
  assert.match(handler, /const actorUid = await requireCapability\(context, "verification\.review"\)/);
  assert.match(handler, /const purposeRef = "verification:pending_queue"/);
  assert.match(handler, /recordType:\s*"admin_verification_queue"/);
  assert.match(handler, /resultCount:\s*projectedApplications\.length/);
  assert.match(handler, /failClosed:\s*true/);
  assert.match(handler, /projectedApplications = applications\.map\(projectAdminVerificationQueueRow\)/);
  assert.match(handler, /riskFlags:\s*riskByWorker/);
  assert.equal((handler.match(/recordSensitiveRead\(/g) || []).length, 1,
    "the fixed-purpose grant is audited once; capability refusals use the shared refusal recorder");
  assert.doesNotMatch(handler, /purposeRef:\s*data|typeof data\?\.purposeRef/,
    "the caller cannot choose the recorded purpose");

  const roles = fs.readFileSync(new URL("../src/adminRoles.ts", import.meta.url), "utf8");
  assert.match(roles, /\|\s*"admin_verification_queue"/);
  assert.match(roles, /admin_verification_queue:\s*"verification\.review"/);
});

test("getGuarantorSubmission is classified as an audited KYC detail read", () => {
  const source = fs.readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const checker = fs.readFileSync(new URL("../../scripts/check_admin_audit_written.mjs", import.meta.url), "utf8");
  const auditReads = checker.match(/const MUST_AUDIT_READ = \[([\s\S]*?)\];/)?.[1] ?? "";
  const readOnly = checker.match(/const READ_ONLY = \[([\s\S]*?)\];/)?.[1] ?? "";
  const start = source.indexOf("export const getGuarantorSubmission =");
  const end = source.indexOf("\nexport const reviewGuarantorSubmission", start);
  const handler = source.slice(start, end);

  assert.ok(auditReads.includes("\"getGuarantorSubmission\""));
  assert.ok(!readOnly.includes("\"getGuarantorSubmission\""));
  assert.match(handler, /requireCapability\(context, "verification\.review"\)/);
  assert.match(handler, /requireCapability\(context, "kyc\.document\.read"\)/);
  assert.match(handler, /recordType:\s*"kyc_document"/);
  assert.match(handler, /purposeRef:\s*"verification:guarantor_review"/);
  assert.match(handler, /subjectUid:\s*workerId/);
  assert.match(handler, /outcome:\s*"DENIED"/);
  assert.match(handler, /outcome:\s*"GRANTED"/);
  assert.match(handler, /failClosed:\s*true/);
  assert.match(handler, /failClosedMessage:\s*"The guarantor detail read could not be audited\. No sensitive data was returned\."/);
  assert.ok((handler.match(/recordSensitiveRead\(/g) || []).length >= 3,
    "purpose denial, not-found, and successful disclosure paths must be recorded");

  const recorderStart = source.indexOf("async function recordSensitiveRead");
  const recorder = source.slice(recorderStart, source.indexOf("async function recordCapabilityRefusal", recorderStart));
  assert.match(recorder, /subjectUid\?:\s*string/);
  assert.match(recorder, /subjectUid:\s*input\.subjectUid\?\.trim\(\)\s*\?\?\s*""/);

  const roles = fs.readFileSync(new URL("../src/adminRoles.ts", import.meta.url), "utf8");
  assert.match(roles, /\|\s*"kyc_document"/);
  assert.match(roles, /kyc_document:\s*"kyc\.document\.read"/);
});
