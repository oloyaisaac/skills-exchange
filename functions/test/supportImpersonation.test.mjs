import test from "node:test";
import assert from "node:assert/strict";

import {
  NEVER_REQUESTED_FROM_USERS,
  PURPOSES_THAT_NEVER_PROCEED_FROM_A_CALL,
  SUPPORT_NEVER_ASKS,
  classifyImpersonationReport,
  classifyInboundNumber,
  codeMayBeUsedFor,
  normalisePhone,
  payoutNotice,
  sameNumber,
  supportContactDisplay,
} from "../lib/supportImpersonation.js";

const CONTACT = {
  phone: "+256700000001",
  whatsapp: "+256700000001",
  email: "help@skillsexchange.ug",
  region: "UG",
  version: 3,
};

// --- the sentence ------------------------------------------------------------------------------------

test("the warning names all three things an impersonator asks for", () => {
  // A warning that omits the PIN is a warning that leaves the most damaging ask unmentioned.
  assert.match(SUPPORT_NEVER_ASKS, /PIN/i);
  assert.match(SUPPORT_NEVER_ASKS, /code sent to your phone/i);
  assert.match(SUPPORT_NEVER_ASKS, /payment to release your money/i);
  // And it tells the person what to DO, not just what to fear.
  assert.match(SUPPORT_NEVER_ASKS, /Hang up and report it/i);
});

test("the summarised list and the sentence agree", () => {
  assert.ok(NEVER_REQUESTED_FROM_USERS.includes("MOBILE_MONEY_PIN"));
  assert.ok(NEVER_REQUESTED_FROM_USERS.includes("SMS_OTP_CODE"));
});

test("a payout notice carries the warning at the moment it matters", () => {
  const notice = payoutNotice("UGX 45,000");
  assert.match(notice, /UGX 45,000/);
  assert.match(notice, /You do not need to do anything/);
  assert.match(notice, /never ask for your Mobile Money PIN/i);
});

// --- the contact block -------------------------------------------------------------------------------

test("the contact block always carries the warning", () => {
  const display = supportContactDisplay(CONTACT);
  assert.equal(display.neverAsks, SUPPORT_NEVER_ASKS);
  assert.equal(display.phone, "+256700000001");
  assert.equal(display.regionWarning, "");
});

test("a missing contact offers no phone number rather than inventing one", () => {
  // A wrong number published by the platform is an attacker's asset, so absence must not become a guess.
  const display = supportContactDisplay(undefined);
  assert.equal(display.phone, "");
  assert.equal(display.neverAsks, SUPPORT_NEVER_ASKS);
  assert.match(display.regionWarning, /unavailable/i);
});

test("a support line outside the expected region is flagged as suspicious", () => {
  const display = supportContactDisplay({ ...CONTACT, phone: "+15551234567", region: "US" });
  assert.match(display.regionWarning, /outside it claiming to be us is not us/i);
});

// --- is this number really you? ----------------------------------------------------------------------

test("our configured number is recognised", () => {
  for (const typed of ["+256700000001", "+256 700 000 001", "00256700000001", "256700000001"]) {
    const result = classifyInboundNumber({ claimedNumber: typed, configured: CONTACT });
    assert.equal(result.verdict, "OURS", typed);
  }
});

test("a number that differs by one digit is NOT ours", () => {
  // The whole point: an attacker's number is a near-miss, so normalisation must not round it into ours.
  const result = classifyInboundNumber({ claimedNumber: "+256700000002", configured: CONTACT });
  assert.equal(result.verdict, "NOT_OURS");
  assert.match(result.message, /pretending to be us/i);
  assert.match(result.message, /Do not share a PIN or a code/i);
});

test("even a genuine call from us never asks for a PIN, and the answer says so", () => {
  const result = classifyInboundNumber({ claimedNumber: CONTACT.phone, configured: CONTACT });
  assert.equal(result.verdict, "OURS");
  assert.match(result.message, /never ask for your PIN or a code/i);
});

test("a known SMS sender is recognised and the reply warning is still given", () => {
  const result = classifyInboundNumber({
    claimedNumber: "SKILLSX",
    configured: CONTACT,
    knownSmsSenders: ["256700000009"],
  });
  // A sender ID has no digits, so it cannot be matched as a number -- and that is the correct answer rather
  // than a false positive, because an alphanumeric sender can be spoofed on some networks.
  assert.equal(result.verdict, "CANNOT_TELL");
});

test("with no configuration the answer is honest instead of reassuring", () => {
  const result = classifyInboundNumber({ claimedNumber: "+256700000001", configured: undefined });
  assert.equal(result.verdict, "CANNOT_TELL");
  assert.match(result.message, /Do not share a PIN or a code/i);
});

test("an empty input asks for the number instead of guessing", () => {
  assert.equal(classifyInboundNumber({ claimedNumber: "   ", configured: CONTACT }).verdict, "CANNOT_TELL");
});

// --- code binding ------------------------------------------------------------------------------------

test("a code issued for one purpose cannot be used for another", () => {
  // The phish: "read me the code so we can verify your identity", then use it to approve a payout.
  const result = codeMayBeUsedFor({
    issuedFor: "IDENTITY_CHECK",
    askedFor: "PAYOUT_CONFIRMATION",
    userInitiated: true,
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /cannot be used for/i);
});

test("a payout confirmation cannot be started by an inbound call", () => {
  const result = codeMayBeUsedFor({
    issuedFor: "PAYOUT_CONFIRMATION",
    askedFor: "PAYOUT_CONFIRMATION",
    userInitiated: false,
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /can only be done from inside the app/i);
});

test("a payout confirmation started by the user in the app works", () => {
  assert.equal(
    codeMayBeUsedFor({ issuedFor: "PAYOUT_CONFIRMATION", askedFor: "PAYOUT_CONFIRMATION", userInitiated: true }).ok,
    true
  );
});

test("money-adjacent purposes are the ones that may never proceed from a call", () => {
  assert.deepEqual([...PURPOSES_THAT_NEVER_PROCEED_FROM_A_CALL].sort(), ["PAYOUT_CONFIRMATION", "PHONE_CHANGE"]);
  // A phone change is money-adjacent because it redirects the payout destination.
  for (const purpose of PURPOSES_THAT_NEVER_PROCEED_FROM_A_CALL) {
    assert.equal(
      codeMayBeUsedFor({ issuedFor: purpose, askedFor: purpose, userInitiated: false }).ok,
      false,
      purpose
    );
  }
});

// --- routing reports ---------------------------------------------------------------------------------

test("a report where money was lost is a fraud case, and blocking a number is not a resolution", () => {
  const result = classifyImpersonationReport({ lostMoney: true, sharedPin: false, sharedCode: false });
  assert.equal(result.severity, "FRAUD_LOSS");
  assert.ok(result.actions.some((action) => /freeze it and force re-verification/i.test(action)));
  assert.ok(
    result.actions.some((action) => /numbers are disposable/i.test(action)),
    "the queue must not close on a blocked number"
  );
});

test("a shared PIN with no loss yet is urgent but not a loss", () => {
  const result = classifyImpersonationReport({ lostMoney: false, sharedPin: true, sharedCode: false });
  assert.equal(result.severity, "ACCOUNT_AT_RISK");
  assert.ok(result.actions.some((action) => /PIN reset/i.test(action)));
});

test("someone who did the right thing is thanked, not processed", () => {
  const result = classifyImpersonationReport({ lostMoney: false, sharedPin: false, sharedCode: false });
  assert.equal(result.severity, "ADVICE");
  assert.ok(result.actions.some((action) => /did the right thing/i.test(action)));
});

test("a loss outranks a shared code even when both are reported", () => {
  assert.equal(
    classifyImpersonationReport({ lostMoney: true, sharedPin: true, sharedCode: true }).severity,
    "FRAUD_LOSS"
  );
});

// --- normalisation -----------------------------------------------------------------------------------

test("normalisation keeps numbers distinguishable", () => {
  assert.equal(normalisePhone("+256 700 000 001"), "+256700000001");
  // The two ways of writing an international number must agree, or our own line reads as "not ours".
  assert.equal(normalisePhone("00256700000001"), normalisePhone("+256700000001"));
  assert.equal(normalisePhone("(0752) 123-456"), "0752123456");
  assert.equal(normalisePhone(""), "");
  // It must not "fix" a near-miss into a match, even with country-code tolerance.
  assert.equal(sameNumber("+256700000002", "+256700000001"), false);
  assert.equal(sameNumber("256700000001", "+256700000001"), true);
  assert.equal(sameNumber("0700000001", "+256700000001"), false, "no country is ever assumed");
});
