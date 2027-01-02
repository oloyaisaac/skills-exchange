// SCN-008 — "Someone impersonates customer support" (priority HIGH).
//
// The story's claim is that `supportImpersonation.ts` "answers 'is this number you?'". That answer is the
// highest-stakes output in the module: telling a person "that is our support line" about an attacker's
// number is the single worst thing it can do. A targeted branch-coverage run measured 87.04% branch and
// 87.50% function coverage, with the unreached paths being the region-warning matrix, the second
// money-adjacent purpose, and most of `sameNumber`'s country-code rules — the code whose own comments
// record a real defect ("the function below compared only the DIGITS").
//
// `supportImpersonation.test.mjs` covers the warning sentence, payout notices, a missing contact, a
// one-digit difference, SMS senders, an empty input, purpose mismatch, PAYOUT_CONFIRMATION from a call,
// the report severities and basic normalisation. This file covers the remainder.
//
// NO PRODUCTION CODE WAS CHANGED FOR THIS FILE. Every assertion describes behaviour that already exists.

import test from "node:test";
import assert from "node:assert/strict";

import {
  PURPOSES_THAT_NEVER_PROCEED_FROM_A_CALL,
  SUPPORT_NEVER_ASKS,
  classifyImpersonationReport,
  classifyInboundNumber,
  codeMayBeUsedFor,
  normalisePhone,
  sameNumber,
  supportContactDisplay,
} from "../lib/supportImpersonation.js";

const CONTACT = {
  phone: "+256700000001",
  whatsapp: "+256700000001",
  email: "help@skillsexchange.ug",
  region: "UG",
  version: 1,
};

// --- the contact block: the warning is unconditional, the region warning is not --------------------

test("SCN-008: a number outside the expected region is flagged, and the warning is still attached", () => {
  const foreign = supportContactDisplay({ ...CONTACT, region: "GB" }, "UG");
  assert.match(foreign.regionWarning, /outside it claiming to be us is not us/i);
  // The "we never ask" sentence is not replaced by the region warning; both are shown.
  assert.equal(foreign.neverAsks, SUPPORT_NEVER_ASKS);
  assert.equal(foreign.phone, CONTACT.phone);
});

test("SCN-008: a same-region number produces no region warning but keeps the sentence", () => {
  const local = supportContactDisplay(CONTACT, "UG");
  assert.equal(local.regionWarning, "");
  assert.equal(local.neverAsks, SUPPORT_NEVER_ASKS);
});

test("SCN-008: a foreign region with NO phone is not flagged, because there is no number to doubt", () => {
  // The region warning is about a NUMBER that looks foreign. With no number configured there is nothing
  // to warn about, and a warning implying a number exists would be the invention this module refuses.
  const noPhone = supportContactDisplay({ ...CONTACT, region: "GB", phone: "", whatsapp: "", email: "help@example.com" }, "UG");
  assert.equal(noPhone.regionWarning, "");
  assert.equal(noPhone.phone, "");
  assert.equal(noPhone.neverAsks, SUPPORT_NEVER_ASKS);
});

test("SCN-008: with no contact at all the block still carries the sentence and offers no number", () => {
  const none = supportContactDisplay(undefined, "UG");
  assert.equal(none.phone, "");
  assert.equal(none.whatsapp, "");
  assert.equal(none.email, "");
  // The absence of configuration is a fault the user is told about, in the same breath as the warning.
  assert.match(none.regionWarning, /unavailable in this build/i);
  assert.match(none.regionWarning, /Help and Support/i);
  assert.equal(none.neverAsks, SUPPORT_NEVER_ASKS);
});

// --- the country-code rules, which are where the module's worst historical defect lived --------------

test("SCN-008: two different country claims are never the same line, however the digits line up", () => {
  // The recorded defect: `+44256700000001` (a UK number) matched `+256700000001` (ours) because the
  // comparison stripped leading digits from BOTH sides. Answering "that is our support line" to that
  // number is the precise scenario this module exists to prevent.
  assert.equal(sameNumber("+44256700000001", "+256700000001"), false);
  assert.equal(sameNumber("+256700000001", "+44256700000001"), false);
  // Same country, one digit apart: still not ours.
  assert.equal(sameNumber("+256700000001", "+256700000002"), false);
});

test("SCN-008: one leading country code is tolerated, and only from the side that has one", () => {
  // A national form and an international form of the same subscriber number are the same line.
  assert.equal(sameNumber("+256700000001", "700000001"), true);
  assert.equal(sameNumber("700000001", "+256700000001"), true);
  // A country code longer than three digits is not a country code we tolerate.
  assert.equal(sameNumber("+9999700000001", "700000001"), false);
  // A national number shorter than nine digits cannot be a subscriber number, so it never matches.
  assert.equal(sameNumber("+256700000001", "70000001"), false);
  // Empty on either side is not a match, and not a crash.
  assert.equal(sameNumber("", "+256700000001"), false);
  assert.equal(sameNumber("+256700000001", ""), false);
  assert.equal(sameNumber("+", "+"), false);
});

test("SCN-008: a bare number is never completed to an international one", () => {
  // `256700000001` with no `+` is not a country claim, so it is compared literally. Guessing the country
  // is how a wrong answer becomes a confident one.
  assert.equal(sameNumber("256700000001", "700000001"), false);
  assert.equal(sameNumber("256700000001", "256700000001"), true);
});

test("SCN-008: the two ways of writing an international number normalise together", () => {
  assert.equal(normalisePhone("00256700000001"), "+256700000001");
  assert.equal(normalisePhone("+256700000001"), "+256700000001");
  // A local number keeps its leading zero and gains nothing: no country is assumed.
  assert.equal(normalisePhone("0700000001"), "0700000001");
  // Punctuation and spaces are stripped; nothing else is invented.
  assert.equal(normalisePhone("+256 (700) 000-001"), "+256700000001");
  // No digits at all is empty, not a zero.
  assert.equal(normalisePhone("not a number"), "");
  assert.equal(normalisePhone("   "), "");
  assert.equal(normalisePhone(""), "");
});

// --- "is this number you?" end to end, including the lookalike attack -------------------------------

test("SCN-008: a lookalike foreign number is answered NOT_OURS, not CANNOT_TELL", () => {
  // The dangerous direction. The user is asking because they were called; a hedged answer lets the
  // attacker's script continue, so a number that is definitely not ours must be called exactly that.
  const verdict = classifyInboundNumber({ claimedNumber: "+44256700000001", configured: CONTACT });
  assert.equal(verdict.verdict, "NOT_OURS");
  assert.match(verdict.message, /someone is pretending to be us/i);
  assert.match(verdict.message, /do not share a pin or a code/i);
});

test("SCN-008 REGRESSION: a known SMS sender is recognised without a leading '+', and still attributed to the sender", () => {
  // Found while measuring coverage on 2027-01-02. The sender list was compared with `includes()` while the
  // support line two lines below used `sameNumber()`. A configured sender that is NOT the support line was
  // therefore answered "Someone is pretending to be us" whenever the user typed it without the `+` — the
  // dangerous direction this module's own `sameNumber` comment names: "`not us` on our own number is what
  // an attacker wants the tool to say."
  const SENDER = "+256750000999";
  const config = { ...CONTACT, phone: "+256700000001" };

  for (const claimedNumber of ["+256750000999", "256750000999"]) {
    const verdict = classifyInboundNumber({ claimedNumber, configured: config, knownSmsSenders: [SENDER] });
    assert.equal(verdict.verdict, "OURS", claimedNumber);
    // Attributed to the sender specifically, not merely rescued by the support-line comparison.
    assert.match(verdict.message, /one of our text message senders/i, claimedNumber);
    assert.equal(/pretending to be us/i.test(verdict.message), false, claimedNumber);
  }

  // The tolerance must not have been widened into a lookalike match. Two differing international claims
  // are never the same line, and a number one digit away is not ours.
  for (const claimedNumber of ["+44256750000999", "+256750000998"]) {
    const verdict = classifyInboundNumber({ claimedNumber, configured: config, knownSmsSenders: [SENDER] });
    assert.equal(verdict.verdict, "NOT_OURS", claimedNumber);
  }
});

test("SCN-008: the local leading-zero form is not guessed into a match, by design", () => {
  // Recorded as current, deliberate behaviour rather than a defect: `normalisePhone` refuses to assume a
  // country, so `0750000999` is not completed to `+256750000999`. Completing it would make every bare
  // nine-digit string a potential match, which is how a "not us" answer turns into a confident wrong one.
  // Asserted so a future change to that policy is a visible decision rather than a silent drift.
  const verdict = classifyInboundNumber({
    claimedNumber: "0750000999",
    configured: CONTACT,
    knownSmsSenders: ["+256750000999"],
  });
  assert.equal(verdict.verdict, "NOT_OURS");
  assert.equal(normalisePhone("0750000999"), "0750000999");
});

test("SCN-008: a blank SMS-sender entry does not become a match on everything", () => {
  // An empty entry in the sender list normalises to "" and must be filtered out; otherwise the empty
  // string would match an empty claim and reassure the wrong person.
  const verdict = classifyInboundNumber({ claimedNumber: "+256700000002", configured: CONTACT, knownSmsSenders: ["", "  "] });
  assert.equal(verdict.verdict, "NOT_OURS");
});

// --- code binding: the asymmetry that makes a phished code useless ----------------------------------

test("SCN-008: every money-adjacent purpose is refused from an inbound call, not just the payout", () => {
  // The existing suite exercises PAYOUT_CONFIRMATION. PHONE_CHANGE is the other capability an attacker
  // wants — divert the number, then take the payout — and it must be refused for the same reason.
  assert.deepEqual([...PURPOSES_THAT_NEVER_PROCEED_FROM_A_CALL].sort(), ["PAYOUT_CONFIRMATION", "PHONE_CHANGE"]);
  for (const purpose of PURPOSES_THAT_NEVER_PROCEED_FROM_A_CALL) {
    const refused = codeMayBeUsedFor({ issuedFor: purpose, askedFor: purpose, userInitiated: false });
    assert.equal(refused.ok, false, purpose);
    assert.match(refused.reason, /only be done from inside the app/i);
    assert.match(refused.reason, /caller asking you to approve this is not us/i);

    // The same action started BY the user in the app is exactly how it is meant to work.
    assert.deepEqual(codeMayBeUsedFor({ issuedFor: purpose, askedFor: purpose, userInitiated: true }), { ok: true }, purpose);
  }
});

test("SCN-008: a non-money purpose may proceed from a call, because the design blocks only money", () => {
  // The rule is deliberately narrow. Blocking a recovery or identity check off a call would break the
  // ordinary case, and a control that refuses everything is one operators route around.
  for (const purpose of ["ACCOUNT_RECOVERY", "IDENTITY_CHECK"]) {
    assert.deepEqual(codeMayBeUsedFor({ issuedFor: purpose, askedFor: purpose, userInitiated: false }), { ok: true }, purpose);
  }
});

test("SCN-008: a purpose mismatch names both purposes so the user knows they are being phished", () => {
  const decision = codeMayBeUsedFor({ issuedFor: "IDENTITY_CHECK", askedFor: "PAYOUT_CONFIRMATION", userInitiated: true });
  assert.equal(decision.ok, false);
  assert.match(decision.reason, /identity check/i);
  assert.match(decision.reason, /payout confirmation/i);
  assert.match(decision.reason, /ask for a new code/i);
});

// --- routing a report of impersonation -------------------------------------------------------------

test("SCN-008: a shared code with no loss is urgent but is not recorded as a loss", () => {
  // `sharedCode` alone must reach the same severity as `sharedPin`: either one means the account can be
  // taken over next.
  const decision = classifyImpersonationReport({ lostMoney: false, sharedPin: false, sharedCode: true });
  assert.equal(decision.severity, "ACCOUNT_AT_RISK");
  assert.ok(decision.actions.some((action) => /reset/i.test(action)));
  assert.ok(decision.actions.some((action) => /hold it/i.test(action)));
  // Nothing here claims money was lost, because none was.
  assert.equal(decision.severity === "FRAUD_LOSS", false);
});

test("SCN-008: a loss case never offers blocking a number as the resolution", () => {
  // Numbers are disposable; telling a victim the case is closed because a number was blocked is false
  // comfort. Asserted on the actions, because the actions are what an operator follows.
  const decision = classifyImpersonationReport({ lostMoney: true, sharedPin: true, sharedCode: true, attackerContact: "+256700000999" });
  assert.equal(decision.severity, "FRAUD_LOSS");
  assert.ok(decision.actions.some((action) => /fraud queue/i.test(action)));
  assert.ok(decision.actions.some((action) => /numbers are disposable/i.test(action)));
  assert.equal(decision.actions.some((action) => /^block the (attacker'?s )?number/i.test(action)), false);
});
