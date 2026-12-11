import test from "node:test";
import assert from "node:assert/strict";

import {
  ACCESS_REQUEST_REASONS,
  ACCESS_SLA_DAYS,
  ACCESS_STATUS_LABELS,
  ACCESS_VERIFICATION_METHODS,
  canVerifyAccessRequest,
  cancelAccessRequest,
  createAccessRequest,
  isAccessOverdue,
  mayProduceExport,
  refuseAccessRequest,
} from "../lib/dataAccessRequest.js";

const NOW = 1_700_000_000_000;

function fresh(overrides = {}) {
  const built = createAccessRequest({ uid: "uid_alice", reason: "COPY_OF_MY_DATA", now: NOW });
  assert.equal(built.ok, true, built.ok ? "" : built.problems.join(" | "));
  return { ...built.request, ...overrides };
}

function verified(overrides = {}) {
  return fresh({ status: "VERIFIED", verifiedBy: "officer_1", verifiedAt: NOW + 1000, ...overrides });
}

// -------------------------------------------------------------------------------------------
// The control that replaced the button.
// -------------------------------------------------------------------------------------------

test("REQ-50: a request carries a real deadline rather than an implied one", () => {
  const request = fresh();
  const days = Math.round((request.dueAt - request.requestedAt) / 86_400_000);
  assert.equal(days, ACCESS_SLA_DAYS, "the deadline must derive from the constant, not a copy");
  assert.equal(request.status, "RECEIVED");
  assert.equal(request.verifiedBy, "", "an unverified request names no verifier");
});

test("REQ-50: an unrecognised reason is refused with a sentence a person can act on", () => {
  const built = createAccessRequest({ uid: "uid_alice", reason: "BECAUSE_I_WANT_IT", now: NOW });
  assert.equal(built.ok, false);
  assert.match(built.problems.join(" "), /why you are asking/i);
});

test("REQ-50: every declared reason is accepted, so the union cannot drift from the allowlist", () => {
  for (const reason of ACCESS_REQUEST_REASONS) {
    const built = createAccessRequest({ uid: "uid_alice", reason, now: NOW });
    assert.equal(built.ok, true, `reason ${reason} should be accepted`);
  }
});

test("REQ-50: the request id does not contain the account id in readable form", () => {
  // An operator, a support tool or a screenshot of the record must not disclose whose it is by shape.
  const request = fresh();
  assert.equal(request.requestId.includes("uid_alice"), false);
  assert.match(request.requestId, /^acc_\d{8}_[a-z0-9]+$/);
});

test("REQ-50: a copy CANNOT be produced from an unverified request", () => {
  // This is the whole reason the button was removed. Signed-in was the old gate; it is not a gate when
  // the credential is a phone number somebody may be holding.
  const gate = mayProduceExport(fresh());
  assert.equal(gate.ok, false);
  assert.match(gate.reason, /confirm the person's identity/i);
});

test("REQ-50: a verified request may produce a copy, and only while VERIFIED", () => {
  assert.equal(mayProduceExport(verified()).ok, true);
  const delivered = verified({ status: "DELIVERED" });
  assert.equal(mayProduceExport(delivered).ok, false, "a second silent copy must be impossible");
});

test("REQ-50: a request cannot be verified by the person who made it", () => {
  const request = fresh();
  const self = canVerifyAccessRequest(request, {
    verifiedBy: request.uid,
    method: "IN_APP_CHALLENGE",
    now: NOW,
  });
  assert.equal(self.ok, false);
  assert.match(self.reason, /by the person who made it/i);
});

test("REQ-50: verification demands a named officer and a stated method", () => {
  const request = fresh();
  assert.equal(canVerifyAccessRequest(request, { verifiedBy: "", method: "DOCUMENT_CHECK", now: NOW }).ok, false);
  assert.equal(
    canVerifyAccessRequest(request, { verifiedBy: "officer_1", method: "I_LOOKED", now: NOW }).ok,
    false,
    "'I looked at the account' is not a verification method"
  );
  for (const method of ACCESS_VERIFICATION_METHODS) {
    assert.equal(
      canVerifyAccessRequest(request, { verifiedBy: "officer_1", method, now: NOW }).ok,
      true,
      `${method} should be an accepted method`
    );
  }
});

test("REQ-50: a delivered request cannot be verified again", () => {
  const gate = canVerifyAccessRequest(verified({ status: "DELIVERED" }), {
    verifiedBy: "officer_2",
    method: "CALLBACK_TO_NUMBER_ON_FILE",
    now: NOW,
  });
  assert.equal(gate.ok, false);
});

test("REQ-50: a refusal must state a real reason", () => {
  const short = refuseAccessRequest(fresh(), "no", NOW);
  assert.equal(short.ok, false);
  assert.match(short.reason, /real reason/i);

  const proper = refuseAccessRequest(fresh(), "The account is under a legal hold pending a dispute.", NOW);
  assert.equal(proper.ok, true);
  assert.equal(proper.request.status, "REFUSED");
  assert.match(proper.request.refusalReason, /legal hold/);
});

test("REQ-50: a refused request cannot then produce a copy", () => {
  const refused = refuseAccessRequest(fresh(), "The account is under a legal hold pending a dispute.", NOW);
  assert.equal(refused.ok, true);
  assert.equal(mayProduceExport(refused.request).ok, false);
});

test("REQ-50: the requester can cancel, and a cancelled request produces nothing", () => {
  const cancelled = cancelAccessRequest(fresh(), NOW);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.request.status, "CANCELLED");
  assert.equal(cancelled.request.cancelledAt, NOW);
  assert.equal(mayProduceExport(cancelled.request).ok, false);
});

test("REQ-50: a delivered request cannot be cancelled", () => {
  const gate = cancelAccessRequest(verified({ status: "DELIVERED" }), NOW);
  assert.equal(gate.ok, false);
});

test("REQ-50: an overdue request is REPORTED, never auto-closed", () => {
  // Silence is not a decision. A request that closes itself because the platform ran out of time is a
  // request that was never answered -- the same rule as the correction workflow.
  const request = fresh();
  assert.equal(isAccessOverdue(request, NOW + 1000), false);
  assert.equal(isAccessOverdue(request, request.dueAt + 1), true);
  assert.equal(
    isAccessOverdue({ ...request, status: "DELIVERED" }, request.dueAt + 1),
    false,
    "a delivered request cannot be overdue"
  );
});

test("REQ-50: the requester-facing words are plain, and a refusal says what happened", () => {
  assert.equal(ACCESS_STATUS_LABELS.RECEIVED, "We have your request");
  assert.match(ACCESS_STATUS_LABELS.VERIFIED, /checked it was you/i);
  assert.match(ACCESS_STATUS_LABELS.DELIVERED, /sent your information/i);
  assert.match(ACCESS_STATUS_LABELS.REFUSED, /could not carry this out/i);
  // No jargon anywhere the person reads it.
  const words = Object.values(ACCESS_STATUS_LABELS).join(" ").toLowerCase();
  for (const jargon of ["dsar", "subject access", "api", "endpoint", "export pipeline"]) {
    assert.equal(words.includes(jargon), false, `"${jargon}" must not reach the person`);
  }
});
