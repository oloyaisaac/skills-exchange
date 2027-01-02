import test from "node:test";
import assert from "node:assert/strict";

import {
  CORRECTABLE_FIELDS,
  UNCORRECTABLE_FIELDS,
  MAX_CORRECTED_VALUE_LENGTH,
  canDecideCorrection,
  correctionPatch,
  correctionRequestId,
  createCorrectionRequest,
  isOverdue,
} from "../lib/dataCorrection.js";

const NOW = 1_800_000_000_000;
const base = {
  uid: "user_1",
  field: "phoneNumber",
  currentValue: "+256700000001",
  requestedValue: "+256700000002",
  explanation: "the number was ported to a new line",
  now: NOW,
  slaDays: 30,
};

test("a correction request records what is there, what should be, and why", () => {
  const request = createCorrectionRequest(base);
  assert.equal(request.field, "phoneNumber");
  assert.equal(request.currentValue, "+256700000001");
  assert.equal(request.requestedValue, "+256700000002");
  assert.equal(request.status, "OPEN");
  assert.equal(request.dueAt, NOW + 30 * 24 * 60 * 60 * 1000);
});

test("every correctable field is accepted, and nothing else is", () => {
  for (const field of CORRECTABLE_FIELDS) {
    const request = createCorrectionRequest({ ...base, field, currentValue: "old", requestedValue: "new" });
    assert.equal(request.field, field);
  }
  assert.throws(() => createCorrectionRequest({ ...base, field: "grandTotal" }), /unknown field/);
});

test("a field that must not be self-served is refused WITH the reason", () => {
  // "invalid field" would tell the person nothing; each of these has a real reason and the refusal
  // carries it, because a statutory right that fails opaquely is the same as no right.
  assert.throws(() => createCorrectionRequest({ ...base, field: "kycStatus" }), /verification is re-run/);
  assert.throws(() => createCorrectionRequest({ ...base, field: "isSuspended" }), /lifted by an operator/);
  assert.throws(() => createCorrectionRequest({ ...base, field: "role" }), /assigned by an operator/);
  for (const field of Object.keys(UNCORRECTABLE_FIELDS)) {
    assert.throws(() => createCorrectionRequest({ ...base, field }), /cannot be corrected/, `${field} was accepted`);
  }
});

test("the uid and the field cannot be smuggled past validation", () => {
  // The id is derived from both and an operator acts on the id, so an empty or padded one is not just
  // untidy -- it decides which record a decision applies to.
  assert.throws(() => createCorrectionRequest({ ...base, uid: "" }), /needs a uid/);
  assert.throws(() => createCorrectionRequest({ ...base, field: "   " }), /needs a field/);
  assert.throws(() => correctionRequestId("", "phoneNumber"), /needs a uid/);
  assert.throws(() => correctionRequestId("user_1", ""), /needs a field/);
});

test("a correction to the value already stored is refused", () => {
  // Accepting it would fill the queue with requests whose only resolution is "no change", and the person
  // would wait 30 days to be told nothing happened.
  assert.throws(
    () => createCorrectionRequest({ ...base, requestedValue: "+256700000001" }),
    /already stored/
  );
});

test("an empty, absent or structural value is refused, and a NUMBER is rendered", () => {
  assert.throws(() => createCorrectionRequest({ ...base, requestedValue: "" }), /needs the value/);
  assert.throws(() => createCorrectionRequest({ ...base, requestedValue: null }), /needs the value/);
  assert.throws(() => createCorrectionRequest({ ...base, requestedValue: { a: 1 } }), /single value, not a structure/);
  // A district id is a legitimate stored value; refusing every non-string would refuse real corrections.
  const numeric = createCorrectionRequest({ ...base, field: "district", currentValue: 3, requestedValue: 7 });
  assert.equal(numeric.currentValue, "3");
  assert.equal(numeric.requestedValue, "7");
});

test("an over-long value and a missing explanation are refused", () => {
  assert.throws(
    () => createCorrectionRequest({ ...base, requestedValue: "x".repeat(MAX_CORRECTED_VALUE_LENGTH + 1) }),
    /may not exceed/
  );
  assert.throws(() => createCorrectionRequest({ ...base, explanation: "   " }), /explanation/);
});

test("a decision cannot be made by the person who asked", () => {
  // The whole point of review: these are the fields the account holder is not trusted to change alone,
  // so letting them approve is the self-service write this module exists to prevent.
  const request = createCorrectionRequest(base);
  const bySelf = canDecideCorrection(request, { decidedBy: "user_1", now: NOW });
  assert.equal(bySelf.ok, false);
  assert.match(bySelf.reason, /cannot decide it/);
  assert.equal(canDecideCorrection(request, { decidedBy: "admin_1", now: NOW }).ok, true);
});

test("a decided request cannot be decided again", () => {
  // Otherwise an operator can reverse an audit trail without leaving a trace of the reversal.
  const request = { ...createCorrectionRequest(base), status: "APPROVED" };
  const again = canDecideCorrection(request, { decidedBy: "admin_2", now: NOW });
  assert.equal(again.ok, false);
  assert.match(again.reason, /already approved/);
});

test("a decision must record who made it", () => {
  const request = createCorrectionRequest(base);
  assert.equal(canDecideCorrection(request, { decidedBy: "", now: NOW }).ok, false);
  assert.equal(canDecideCorrection(request, { decidedBy: "   ", now: NOW }).ok, false);
});

test("a missed DSAR window is reported and NEVER auto-closes the request", () => {
  // Silence is not a decision. A request that disappears because a deadline passed removes the record
  // that the platform was late, which is the thing the deadline exists to expose.
  const request = createCorrectionRequest(base);
  assert.equal(isOverdue(request, NOW + 1000), false);
  assert.equal(isOverdue(request, request.dueAt + 1), true);
  const decided = { ...request, status: "REJECTED" };
  assert.equal(isOverdue(decided, request.dueAt + 1), false, "a decided request is not overdue");
});

// ------------------------------------------------------------------------------------------------
// Applying an approved correction.
// ------------------------------------------------------------------------------------------------

test("an approved correction produces the patch, and preserves the original in the request", () => {
  const request = { ...createCorrectionRequest(base), status: "APPROVED", decidedAt: NOW + 5 };
  const patch = correctionPatch(request, { phoneNumber: "+256700000001", fullName: "A Person" });
  assert.equal(patch.phoneNumber, "+256700000002");
  assert.equal(patch.correctedAt, NOW + 5);
  // The original is still in the request, so a later "why is this number different" has an answer.
  assert.equal(request.currentValue, "+256700000001");
});

test("a correction cannot be applied unless it was approved", () => {
  const open = createCorrectionRequest(base);
  assert.throws(() => correctionPatch(open, { phoneNumber: "+256700000001" }), /cannot apply a correction that is open/);
  const rejected = { ...open, status: "REJECTED" };
  assert.throws(() => correctionPatch(rejected, { phoneNumber: "+256700000001" }), /rejected/);
});

test("a correction is refused if the stored value changed while it was open", () => {
  // Silently winning would overwrite a value nobody reviewed -- possibly one the person edited
  // themselves, possibly one another operator wrote. Re-review is the only honest answer.
  const request = { ...createCorrectionRequest(base), status: "APPROVED", decidedAt: NOW };
  assert.throws(
    () => correctionPatch(request, { phoneNumber: "+256799999999" }),
    /changed while this request was open/
  );
});

test("a missing stored value is not the same as an empty one", () => {
  const request = { ...createCorrectionRequest({ ...base, currentValue: "" }), status: "APPROVED", decidedAt: NOW };
  // A field that never existed reads as "", which matches currentValue "" -- so this applies, and the
  // patch creates it. That is the intended behaviour for a correction that fills in a blank.
  assert.equal(correctionPatch(request, { fullName: "A Person" }).phoneNumber, "+256700000002");
  // But if the field exists with a DIFFERENT value, the check catches it.
  assert.throws(() => correctionPatch(request, { phoneNumber: "+256700000000" }), /changed while this request was open/);
});
