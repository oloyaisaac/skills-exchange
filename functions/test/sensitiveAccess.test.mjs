import test from "node:test";
import assert from "node:assert/strict";

import {
  GENESIS_HASH,
  accessHistory,
  appendAudit,
  denialCount,
  hashEntry,
  readSensitive,
  verifyChain,
} from "../lib/sensitiveAccess.js";

const NOW = Date.parse("2026-06-01T10:00:00Z");
const HOUR = 3_600_000;

const admin = { uid: "admin-1", roles: ["dispute_investigator"] };
const auditor = { uid: "auditor-1", roles: ["read_only_auditor"] };
const revoked = { uid: "admin-2", roles: ["dispute_investigator"], revoked: true };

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

test("the ledger starts at genesis", () => {
  const ledger = appendAudit([], event());
  assert.equal(ledger[0].seq, 1);
  assert.equal(ledger[0].prevHash, GENESIS_HASH);
  assert.equal(ledger[0].hash.length, 64);
});

test("entries chain to their predecessor", () => {
  let ledger = appendAudit([], event());
  ledger = appendAudit(ledger, event({ at: NOW + 1 }));
  assert.equal(ledger[1].prevHash, ledger[0].hash);
  assert.equal(ledger[1].seq, 2);
  assert.notEqual(ledger[1].hash, ledger[0].hash);
});

test("an intact chain verifies to a head hash", () => {
  let ledger = [];
  for (let i = 0; i < 5; i += 1) ledger = appendAudit(ledger, event({ at: NOW + i }));
  const v = verifyChain(ledger);
  assert.equal(v.ok, true);
  assert.equal(v.length, 5);
  assert.equal(v.headHash, ledger[4].hash);
});

test("an empty chain verifies as genesis", () => {
  assert.deepEqual(verifyChain([]), { ok: true, length: 0, headHash: GENESIS_HASH });
});

test("editing an entry in the middle is detected at that entry", () => {
  let ledger = [];
  for (let i = 0; i < 4; i += 1) ledger = appendAudit(ledger, event({ at: NOW + i }));
  // Tamper: change who looked at the record.
  ledger[1] = { ...ledger[1], actorUid: "admin-99" };
  const v = verifyChain(ledger);
  assert.equal(v.ok, false);
  assert.equal(v.brokenAtSeq, 2);
  assert.equal(v.reason, "HASH_MISMATCH");
});

test("deleting an entry is detected", () => {
  let ledger = [];
  for (let i = 0; i < 4; i += 1) ledger = appendAudit(ledger, event({ at: NOW + i }));
  ledger.splice(1, 1);
  const v = verifyChain(ledger);
  assert.equal(v.ok, false);
  assert.equal(v.reason, "BAD_SEQ");
});

test("re-forging a hash still breaks the following link", () => {
  let ledger = [];
  for (let i = 0; i < 3; i += 1) ledger = appendAudit(ledger, event({ at: NOW + i }));
  // A sophisticated edit: change the entry AND recompute its hash correctly.
  const forged = { ...ledger[1], actorUid: "someone-else" };
  const resigned = { ...forged, hash: hashEntry(forged) };
  ledger[1] = resigned;
  const v = verifyChain(ledger);
  assert.equal(v.ok, false);
  assert.equal(v.brokenAtSeq, 3);
  assert.equal(v.reason, "LINK_BROKEN");
});

test("an entry must name its actor, action, outcome and purpose", () => {
  assert.throws(() => appendAudit([], event({ actorUid: " " })), /name the actor/);
  assert.throws(() => appendAudit([], event({ action: "DELETE_EVERYTHING" })), /unknown audit action/);
  assert.throws(() => appendAudit([], event({ outcome: "MAYBE" })), /unknown audit outcome/);
  assert.throws(() => appendAudit([], event({ purposeRef: "" })), /must reference the purpose/);
});

test("a denial must say why, and a grant must not", () => {
  assert.throws(() => appendAudit([], event({ outcome: "DENIED" })), /must record why/);
  assert.throws(
    () => appendAudit([], event({ outcome: "GRANTED", denialReason: "NO_PURPOSE" })),
    /cannot carry a denial reason/,
  );
});

// Integration with the capability model
test("a permitted read is granted and logged", () => {
  const r = readSensitive({
    actor: admin, record: "dispute_evidence", subjectUid: "user-9", purposeRef: "DISPUTE-441",
    ledger: [], now: NOW,
  });
  assert.equal(r.ok, true);
  assert.equal(r.entry.outcome, "GRANTED");
  assert.equal(r.entry.purposeRef, "DISPUTE-441");
  assert.equal(r.ledger.length, 1);
});

test("a read without a purpose is refused AND logged", () => {
  const r = readSensitive({
    actor: admin, record: "dispute_evidence", subjectUid: "user-9", purposeRef: "   ",
    ledger: [], now: NOW,
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "NO_PURPOSE");
  assert.equal(r.ledger.length, 1);
  assert.equal(r.entry.outcome, "DENIED");
  assert.equal(r.entry.denialReason, "NO_PURPOSE");
});

test("an administrator without the capability leaves a denial trail", () => {
  const r = readSensitive({
    actor: auditor, record: "kyc_document", subjectUid: "user-9", purposeRef: "CURIOUS-1",
    ledger: [], now: NOW,
  });
  assert.equal(r.ok, false);
  assert.equal(r.entry.denialReason, "NOT_GRANTED");
  assert.equal(r.ledger.length, 1);
});

test("a revoked administrator cannot read, and the attempt is recorded", () => {
  const r = readSensitive({
    actor: revoked, record: "private_message", subjectUid: "user-9", purposeRef: "DISPUTE-1",
    ledger: [], now: NOW,
  });
  assert.equal(r.ok, false);
  assert.equal(r.entry.denialReason, "REVOKED");
});

test("an administrator cannot read their own record through the audit path either", () => {
  // Use a role that actually holds `payment.read` - otherwise the refusal would be NOT_GRANTED and
  // the test would pass for the wrong reason without proving the self-access rule.
  const moneyAdmin = { uid: "admin-1", roles: ["payment_administrator"] };
  const r = readSensitive({
    actor: moneyAdmin, record: "payment_record", subjectUid: "admin-1", purposeRef: "DISPUTE-1",
    ledger: [], now: NOW,
  });
  assert.equal(r.ok, false);
  assert.equal(r.entry.denialReason, "SELF_ACCESS");
});

test("the audit entry never contains the record's contents", () => {
  const r = readSensitive({
    actor: admin, record: "private_message", subjectUid: "user-9", purposeRef: "DISPUTE-441",
    ledger: [], now: NOW,
  });
  const serialised = JSON.stringify(r.entry);
  assert.equal(/message body|hello|secret/i.test(serialised), false);
  assert.equal(serialised.includes("user-9"), true); // the subject is recorded; the content is not
});

test("a sequence of reads produces a verifiable chain", () => {
  let ledger = [];
  ledger = readSensitive({ actor: admin, record: "dispute_evidence", subjectUid: "u1", purposeRef: "D-1", ledger, now: NOW }).ledger;
  ledger = readSensitive({ actor: admin, record: "kyc_document", subjectUid: "u2", purposeRef: "", ledger, now: NOW + 1 }).ledger;
  ledger = readSensitive({ actor: auditor, record: "payment_record", subjectUid: "u3", purposeRef: "AUDIT-9", ledger, now: NOW + 2 }).ledger;
  const v = verifyChain(ledger);
  assert.equal(v.ok, true);
  assert.equal(v.length, 3);
});

test("access history can be filtered by subject or actor", () => {
  let ledger = [];
  ledger = readSensitive({ actor: admin, record: "dispute_evidence", subjectUid: "u1", purposeRef: "D-1", ledger, now: NOW }).ledger;
  ledger = readSensitive({ actor: admin, record: "kyc_document", subjectUid: "u2", purposeRef: "", ledger, now: NOW + 1 }).ledger;
  assert.equal(accessHistory(ledger, { subjectUid: "u1" }).length, 1);
  assert.equal(accessHistory(ledger, { actorUid: "admin-1" }).length, 2);
  assert.equal(accessHistory(ledger, { grantedOnly: true }).length, 1);
  assert.equal(accessHistory(ledger, {}).length, 2);
});

test("repeated denials in a window are countable", () => {
  let ledger = [];
  for (let i = 0; i < 3; i += 1) {
    ledger = readSensitive({ actor: admin, record: "kyc_document", subjectUid: `u${i}`, purposeRef: "", ledger, now: NOW + i * 1_000 }).ledger;
  }
  ledger = readSensitive({ actor: admin, record: "kyc_document", subjectUid: "u9", purposeRef: "", ledger, now: NOW + 5 * HOUR }).ledger;
  assert.equal(denialCount(ledger, "admin-1", NOW - HOUR, NOW + HOUR), 3);
  assert.equal(denialCount(ledger, "admin-1", NOW - HOUR, NOW + 10 * HOUR), 4);
  assert.equal(denialCount(ledger, "admin-2", NOW - HOUR, NOW + 10 * HOUR), 0);
});

test("the same event hashes identically regardless of construction", () => {
  const a = hashEntry({ ...event({ denialReason: undefined }), seq: 1, prevHash: GENESIS_HASH });
  const b = hashEntry({ ...event(), seq: 1, prevHash: GENESIS_HASH });
  assert.equal(a, b);
});

test("the number of records disclosed is stored AND covered by the chain hash", () => {
  // REM-081 found this: `AuditEvent` had no `resultCount` field while both queue callables passed it, so
  // TypeScript's excess-property rules dropped it. The grant path looked right at every call site and
  // the trail recorded nothing about scale -- "read 50 disputes" and "read 1" were the same entry.
  const ledger = appendAudit([], event({ resultCount: 50 }));
  assert.equal(ledger[0].resultCount, 50, "the count must be stored, not dropped by the type");

  // Storing it is only half the property. A field inside a hash-chained entry that the hash does not
  // cover can be rewritten without breaking the chain -- which defeats the point of the chain. `canonical`
  // omitted this field, so two entries differing only in count hashed identically.
  const one = hashEntry({ ...event({ resultCount: 1 }), seq: 1, prevHash: GENESIS_HASH });
  const fifty = hashEntry({ ...event({ resultCount: 50 }), seq: 1, prevHash: GENESIS_HASH });
  assert.notEqual(one, fifty, "the count must change the hash, or tampering with it is undetectable");

  // And an altered count must be located by verifyChain at the entry that was changed.
  const all = appendAudit(appendAudit([], event({ resultCount: 1 })), event({ resultCount: 50 }));
  const tampered = all.map((entry, index) => (index === 0 ? { ...entry, resultCount: 99 } : entry));
  const verdict = verifyChain(tampered);
  assert.equal(verdict.ok, false);
  assert.equal(verdict.ok === false && verdict.brokenAtSeq, 1);
});

test("readSensitive counts one record by default and reports what the caller states", () => {
  const single = readSensitive({
    actor: admin,
    record: "dispute_evidence",
    subjectUid: "user-9",
    purposeRef: "DISPUTE-441",
    ledger: [],
    now: NOW,
  });
  assert.equal(single.ok, true);
  assert.equal(single.entry.resultCount, 1, "one subject means one record unless the caller says otherwise");

  // A safety officer, not a dispute investigator: `sos_incident` maps to `incident.read`, which the
  // dispute role does not hold. Using `admin` here was denied -- correctly -- and that is worth keeping
  // in the test, because it shows the capability matrix is doing its job rather than merely recording.
  const safetyOfficer = { uid: "safety-1", roles: ["safety_officer"] };
  assert.equal(
    readSensitive({
      actor: admin,
      record: "sos_incident",
      subjectUid: "",
      purposeRef: "dispatch live SOS",
      ledger: [],
      now: NOW,
    }).ok,
    false,
    "a dispute investigator has no incident.read"
  );

  const set = readSensitive({
    actor: safetyOfficer,
    record: "sos_incident",
    subjectUid: "",
    purposeRef: "dispatch live SOS",
    ledger: [],
    now: NOW,
    resultCount: 12,
  });
  assert.equal(set.ok, true);
  assert.equal(set.entry.resultCount, 12, "a queue states the real count rather than inheriting a 1");
});
