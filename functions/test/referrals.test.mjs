import test from "node:test";
import assert from "node:assert/strict";

import {
  REFERRAL_REFUSALS,
  REWARD_AMOUNTS,
  amountForReward,
  canAcceptReferral,
  isQualifyingAction,
  isWellFormedCode,
  makeReferralCode,
  rewardStatusFor,
  summariseReferrals,
} from "../lib/referrals.js";

const goodContext = {
  referrerUid: "uid_alice",
  inviteeUid: "uid_bob",
  inviteeAlreadyReferred: false,
  referrerActive: true,
  referrerInvitedBy: "",
  referrerAccountAgeDays: 30,
};

// ---------------------------------------------------------------------------------------------
// The reward gate. This is the requirement's sharpest constraint.
// ---------------------------------------------------------------------------------------------

test("REQ-38: no reward amount is configured, because no business decision approved one", () => {
  // The brief says twice not to invent reward amounts or activate financial rewards. An empty map is the
  // only honest representation of "the pipeline exists, the money does not".
  assert.equal(Object.keys(REWARD_AMOUNTS).length, 0);
  assert.equal(amountForReward("client"), 0);
  assert.equal(amountForReward("worker"), 0);
});

test("REQ-38: a qualifying action makes a referral ELIGIBLE but never PAID", () => {
  // A branch that could return PAID before the amount decision would be a payout path built ahead of the
  // authorisation for it.
  assert.equal(rewardStatusFor("client", true), "ELIGIBLE");
  assert.equal(rewardStatusFor("client", false), "NONE");
  assert.equal(rewardStatusFor("worker", true), "ELIGIBLE");
});

// ---------------------------------------------------------------------------------------------
// The codes.
// ---------------------------------------------------------------------------------------------

test("REQ-38: a code is deterministic, and distinct across accounts", () => {
  assert.equal(makeReferralCode("uid_alice"), makeReferralCode("uid_alice"));
  assert.notEqual(makeReferralCode("uid_alice"), makeReferralCode("uid_bob"));
});

test("REQ-38: a code can be dictated -- no 0/O and no 1/I/L", () => {
  // The same rule as the bug-report reference: a code somebody mishears is an invitation that silently
  // does nothing.
  for (const uid of ["uid_alice", "uid_bob", "uid_carol", "x", "a-very-long-uid-0001"]) {
    const code = makeReferralCode(uid);
    assert.match(code, /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{7}$/, code);
  }
});

test("REQ-38: a reissued code differs, so an abused code can be retired", () => {
  assert.notEqual(makeReferralCode("uid_alice", 0), makeReferralCode("uid_alice", 1));
});

test("REQ-38: a mistyped code is rejected before any lookup", () => {
  assert.equal(isWellFormedCode("ABCDEFG"), true);
  assert.equal(isWellFormedCode("abcdefg"), true, "case is normalised");
  assert.equal(isWellFormedCode("ABCDEF"), false, "too short");
  assert.equal(isWellFormedCode("ABCDEFGH"), false, "too long");
  assert.equal(isWellFormedCode("ABCDEF0"), false, "0 is not in the alphabet");
  assert.equal(isWellFormedCode("ABCDEFO"), false, "O is not in the alphabet");
  assert.equal(isWellFormedCode(""), false);
});

// ---------------------------------------------------------------------------------------------
// Fraud prevention. Each of these is a real, cheap attack.
// ---------------------------------------------------------------------------------------------

test("REQ-38: you cannot accept your own invitation", () => {
  const outcome = canAcceptReferral({ ...goodContext, inviteeUid: "uid_alice" });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.refusal, "SELF_REFERRAL");
});

test("REQ-38: an account can only be invited once", () => {
  const outcome = canAcceptReferral({ ...goodContext, inviteeAlreadyReferred: true });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.refusal, "ALREADY_REFERRED");
});

test("REQ-38: a suspended account cannot earn from invitations", () => {
  const outcome = canAcceptReferral({ ...goodContext, referrerActive: false });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.refusal, "REFERRER_NOT_ELIGIBLE");
});

test("REQ-38: an invitation loop is blocked in both directions", () => {
  // A invited B; now B invites A. Without this, two accounts can pass a reward back and forth for ever.
  const outcome = canAcceptReferral({
    ...goodContext,
    referrerInvitedBy: "uid_bob",
    inviteeUid: "uid_bob",
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.refusal, "CYCLE_DETECTED");
});

test("REQ-38: a brand-new account cannot invite, because that is the signature of a farm", () => {
  const outcome = canAcceptReferral({ ...goodContext, referrerAccountAgeDays: 0 });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.refusal, "ACCOUNT_TOO_NEW");
  // The threshold is inclusive: exactly the minimum is allowed.
  assert.equal(canAcceptReferral({ ...goodContext, referrerAccountAgeDays: 7 }).ok, true);
});

test("REQ-38: many accounts on one device are refused", () => {
  const outcome = canAcceptReferral({
    ...goodContext,
    inviteeDeviceFingerprint: "device_abc",
    referrerDeviceFingerprint: "device_abc",
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.refusal, "SAME_DEVICE");
});

test("REQ-38: many accounts behind one verified identity are refused", () => {
  // One person, one NIN, five accounts, five rewards.
  const outcome = canAcceptReferral({
    ...goodContext,
    inviteeIdentityHash: "nin_hash_1",
    referrerIdentityHash: "nin_hash_1",
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.refusal, "DUPLICATE_IDENTITY");
});

test("REQ-38: an ordinary invitation is accepted", () => {
  assert.equal(canAcceptReferral(goodContext).ok, true);
});

test("REQ-38: every refusal carries a sentence a person can act on", () => {
  // The baseline must be valid, or the seven cases below prove nothing.
  assert.equal(canAcceptReferral({ ...goodContext }).ok, true);
  // The mapping is total: a refusal type with no label would render as blank to the inviter.
  const seen = new Set();
  for (const ctx of [
    { ...goodContext, inviteeUid: "uid_alice" },
    { ...goodContext, inviteeAlreadyReferred: true },
    { ...goodContext, referrerActive: false },
    { ...goodContext, referrerInvitedBy: "uid_bob", inviteeUid: "uid_bob" },
    { ...goodContext, referrerAccountAgeDays: 0 },
    { ...goodContext, inviteeDeviceFingerprint: "d", referrerDeviceFingerprint: "d" },
    { ...goodContext, inviteeIdentityHash: "h", referrerIdentityHash: "h" },
  ]) {
    const outcome = canAcceptReferral(ctx);
    assert.equal(outcome.ok, false);
    assert.ok(outcome.label.length > 10, `refusal ${outcome.refusal} needs a real sentence`);
    seen.add(outcome.refusal);
  }
  assert.equal(seen.size, 7, "all seven refusals should be reachable");
});

// ---------------------------------------------------------------------------------------------
// The qualifying action.
// ---------------------------------------------------------------------------------------------

test("REQ-38: a sign-up alone never qualifies -- money must actually have moved", () => {
  assert.equal(
    isQualifyingAction({ status: "PROFILE_CREATED", refunded: false, disputed: false, inviteeWasParty: true }),
    false
  );
  assert.equal(
    isQualifyingAction({ status: "POSTED", refunded: false, disputed: false, inviteeWasParty: true }),
    false
  );
});

test("REQ-38: a settled job qualifies", () => {
  for (const status of ["PAID", "PAYMENT_RELEASED"]) {
    assert.equal(
      isQualifyingAction({ status, refunded: false, disputed: false, inviteeWasParty: true }),
      true,
      status
    );
  }
});

test("REQ-38: pay-then-refund earns nothing, which closes the obvious cycle", () => {
  assert.equal(
    isQualifyingAction({ status: "PAID", refunded: true, disputed: false, inviteeWasParty: true }),
    false
  );
});

test("REQ-38: a disputed job earns nothing", () => {
  assert.equal(
    isQualifyingAction({ status: "PAID", refunded: false, disputed: true, inviteeWasParty: true }),
    false
  );
});

test("REQ-38: a job the invitee was not party to earns nothing", () => {
  assert.equal(
    isQualifyingAction({ status: "PAID", refunded: false, disputed: false, inviteeWasParty: false }),
    false
  );
});

// ---------------------------------------------------------------------------------------------
// The dashboard.
// ---------------------------------------------------------------------------------------------

test("REQ-38: the inviter's summary is counts only, with no invitee identity", () => {
  const summary = summariseReferrals([
    { joined: true, qualifying: true },
    { joined: true, qualifying: false },
    { joined: false, qualifying: false },
  ]);
  assert.deepEqual(summary, {
    invited: 3,
    joined: 2,
    qualified: 1,
    rewardStatus: "ELIGIBLE",
  });
  // Nothing in the shape can carry a name, a phone number or a uid.
  const keys = Object.keys(summary).join(",");
  for (const leak of ["uid", "name", "phone", "district", "invitee"]) {
    assert.equal(keys.includes(leak), false, `the summary must not carry ${leak}`);
  }
});

test("REQ-38: no invitations means NONE, not a zero-valued reward", () => {
  assert.equal(summariseReferrals([]).rewardStatus, "NONE");
});
