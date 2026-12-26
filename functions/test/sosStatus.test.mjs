/**
 * R10-P2-03: the app must not claim help was contacted before the platform says so.
 *
 * The old copy ("Live GPS location & job telemetry broadcasted to local emergency contacts and
 * platform security") was written the instant the button was pressed. The server writes the real
 * outcome; this module turns it into a sentence, and the app displays it verbatim.
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  DISPATCH_STALE_MS,
  describeSosDispatch,
  shouldKeepChecking,
  dispatchChatMessage,
} from "../lib/sosStatus.js";

const NOW = 1_800_000_000_000;

test("sos: a provider acceptance never claims handset delivery or operator response", () => {
  const description = describeSosDispatch(
    { status: "SENT", recipients: 2, delivered: 2, attemptedAt: NOW - 1000 },
    NOW
  );
  assert.equal(description.state, "SENT");
  assert.match(description.message, /2 contacts/);
  assert.equal(description.adviseDirectCall, true);
  assert.equal(description.delivered, 0);
  assert.equal(description.accepted, 2);
  assert.doesNotMatch(description.message, /SMS delivered|Operators have been alerted/i);
  assert.equal(shouldKeepChecking(description), false);
});

test("sos: a partial dispatch says so and advises calling", () => {
  const description = describeSosDispatch(
    { status: "PARTIAL", recipients: 3, delivered: 1, attemptedAt: NOW - 1000 },
    NOW
  );
  assert.equal(description.state, "PARTIAL");
  assert.match(description.message, /1 of 3/);
  assert.equal(description.adviseDirectCall, true);
});

test("sos: no recipients is stated plainly, with the fix", () => {
  const description = describeSosDispatch({ status: "NO_RECIPIENTS", recipients: 0, delivered: 0, attemptedAt: NOW }, NOW);
  assert.equal(description.state, "NO_RECIPIENTS");
  assert.match(description.message, /No SMS was sent/i);
  assert.match(description.message, /call the police/i);
  assert.equal(description.adviseDirectCall, true);
  // REM-040: the message must not claim a control is missing when one exists under another name.
  // `ProfileSettingsSheet` collects a backup contact and `saveUserIdentityToServer` mirrors it, so
  // the wording names the real field. It still must not imply help is coming.
  assert.match(description.message, /backup contact/i);
  assert.doesNotMatch(description.message, /on the way|help is coming|delivered/i);
});

test("sos: an unconfirmed provider outcome is unknown, never failed or delivered", () => {
  const description = describeSosDispatch(
    { status: "UNCONFIRMED", recipients: 2, accepted: 1, uncertain: 1, delivered: 0, attemptedAt: NOW - 1000 },
    NOW
  );
  assert.equal(description.state, "UNKNOWN");
  assert.equal(description.accepted, 1);
  assert.equal(description.delivered, 0);
  assert.match(description.message, /outcome of 1 emergency SMS attempt\(s\) is unconfirmed/);
  assert.match(description.message, /Do not assume failure, delivery or operator response/);
  assert.equal(description.adviseDirectCall, true);
  assert.equal(shouldKeepChecking(description), false);
});

test("sos: a failed dispatch never reads as success", () => {
  const description = describeSosDispatch({ status: "FAILED", recipients: 2, delivered: 0, attemptedAt: NOW }, NOW);
  assert.equal(description.state, "FAILED");
  assert.match(description.message, /could not be sent/);
  assert.doesNotMatch(description.message, /delivered|on the way|help is/i);
  assert.equal(description.adviseDirectCall, true);
});

test("sos: absent dispatch is pending while fresh, unconfirmed when stale", () => {
  const pending = describeSosDispatch(undefined, NOW);
  assert.equal(pending.state, "NOT_DISPATCHED");
  assert.equal(pending.adviseDirectCall, true, "an unconfirmed alert always advises a direct call");
  assert.match(pending.message, /has not confirmed/i);

  const fresh = describeSosDispatch({ attemptedAt: NOW - 1000 }, NOW);
  assert.equal(fresh.state, "PENDING");
  assert.equal(shouldKeepChecking(fresh), true);
  assert.equal(fresh.adviseDirectCall, true);
  assert.match(fresh.message, /call the police or an ambulance/i);
  const attempting = describeSosDispatch({status:"ATTEMPTING",attemptedAt:NOW-DISPATCH_STALE_MS-1},NOW);
  assert.equal(attempting.state,"STALE");assert.equal(attempting.adviseDirectCall,true);
  const invalid = describeSosDispatch({status:"SUPPRESSED",suppressed:"INVALID_JOB",attemptedAt:NOW},NOW);
  assert.match(invalid.message,/could not validate/i);assert.doesNotMatch(invalid.message,/Too many|earlier alert stands/i);

  const stale = describeSosDispatch({ attemptedAt: NOW - DISPATCH_STALE_MS - 1 }, NOW);
  assert.equal(stale.state, "STALE");
  assert.match(stale.message, /has not confirmed that anyone was contacted/);
  assert.equal(shouldKeepChecking(stale), false);
});

test("sos: an unreadable record is unknown, not optimistic", () => {
  const unknown = describeSosDispatch({ status: "SOMETHING_NEW", attemptedAt: NOW - DISPATCH_STALE_MS - 1 }, NOW);
  assert.equal(unknown.state, "UNKNOWN", "a status we do not recognise is reported as unreadable");
  assert.equal(unknown.adviseDirectCall, true);

  const stalePending = describeSosDispatch({ status: "PENDING", attemptedAt: NOW - DISPATCH_STALE_MS - 1 }, NOW);
  assert.equal(stalePending.state, "STALE", "a pending dispatch that never reported is unconfirmed");

  const noStatusFresh = describeSosDispatch({ status: "SOMETHING_NEW", attemptedAt: NOW }, NOW);
  assert.equal(noStatusFresh.state, "PENDING");
});

test("sos: the chat line reports the outcome, never a promise", () => {
  const sent = describeSosDispatch({ status: "SENT", recipients: 1, delivered: 1, attemptedAt: NOW }, NOW);
  const line = dispatchChatMessage(sent, "14:05");
  assert.match(line, /accepted emergency SMS for 1 contact/);
  assert.doesNotMatch(line, /help is on the way/i);

  const failed = describeSosDispatch({ status: "FAILED", recipients: 1, delivered: 0, attemptedAt: NOW }, NOW);
  assert.match(dispatchChatMessage(failed, "14:05"), /could not be sent/);

  const pending = describeSosDispatch({ attemptedAt: NOW }, NOW);
  assert.match(dispatchChatMessage(pending, "14:05"), /not yet confirmed/);
});
