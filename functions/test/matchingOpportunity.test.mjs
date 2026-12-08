// Tests for opportunity notifications (MATCH-009).
//
// Three of the four acceptance criteria are decisions, not deliveries, so they are testable here:
// the ids are present, losers are told, and nobody without consent is notified. Delivery itself
// (FCM) cannot be exercised in this environment and is not claimed.

import test from "node:test";
import assert from "node:assert/strict";

import {
  buildOpportunityNotice,
  buildClosedNotice,
  planAttemptClosing,
  shouldNotifyWorker,
} from "../lib/matching/opportunity.js";

const notice = (overrides = {}) => ({
  jobId: "job_1",
  attemptNumber: 2,
  serviceLabel: "Plumbing",
  distanceKm: 3.4,
  windowSeconds: 25,
  ...overrides,
});

test("the notification carries the job and attempt ids", () => {
  // Without the attempt id the client must guess which attempt to accept, and the transaction
  // refuses a wrong one -- which reads to the worker as "the job vanished".
  const content = buildOpportunityNotice(notice());
  assert.equal(content.data.jobId, "job_1");
  assert.equal(content.data.attemptNumber, "2");
  assert.equal(content.data.type, "DISPATCH_OPPORTUNITY");
});

test("every data value is a string, because FCM rejects anything else", () => {
  const content = buildOpportunityNotice(notice());
  for (const [key, value] of Object.entries(content.data)) {
    assert.equal(typeof value, "string", `${key} must be a string`);
  }
});

test("the window comes from the deadline, not from a hardcoded number", () => {
  const short = buildOpportunityNotice(notice({ windowSeconds: 5 }));
  const long = buildOpportunityNotice(notice({ windowSeconds: 120 }));
  assert.match(short.body, /5s/);
  assert.match(long.body, /120s/);
  assert.equal(short.data.windowSeconds, "5");
});

test("a negative or nonsensical window is clamped, never shown as negative", () => {
  const content = buildOpportunityNotice(notice({ windowSeconds: -5 }));
  assert.match(content.body, /0s/);
  assert.equal(content.data.windowSeconds, "0");
});

test("the notice never carries the customer's address or coordinates", () => {
  // The privacy rule: an opportunity goes to several workers, none assigned. The builder has no
  // field for an address, and this test fails if one is ever added.
  const content = buildOpportunityNotice(notice());
  const serialised = JSON.stringify(content);
  for (const forbidden of ["street", "address", "latitude", "longitude", "phone", "landmark"]) {
    assert.equal(
      serialised.toLowerCase().includes(forbidden),
      false,
      `an opportunity must not carry ${forbidden}`
    );
  }
});

test("the deep link addresses the exact attempt", () => {
  const content = buildOpportunityNotice(notice({ jobId: "job/1", attemptNumber: 3 }));
  assert.match(content.data.deepLink, /opportunity\/3$/);
  // The id is encoded, so a slash in it cannot forge a second path segment.
  assert.ok(content.data.deepLink.includes("job%2F1"));
});

test("distance is rounded for display and refuses to invent one", () => {
  assert.match(buildOpportunityNotice(notice({ distanceKm: 3.4 })).body, /3 km away/);
  assert.match(buildOpportunityNotice(notice({ distanceKm: 0.4 })).body, /under 1 km away/);
  // An unknown distance contributes nothing rather than "NaN km away".
  const unknown = buildOpportunityNotice(notice({ distanceKm: Number.NaN }));
  assert.equal(unknown.body.includes("NaN"), false);
});

test("the amount is shown only when there is one", () => {
  assert.match(buildOpportunityNotice(notice({ amountLabel: "UGX 50,000" })).body, /UGX 50,000/);
  assert.equal(buildOpportunityNotice(notice({ amountLabel: null })).body.includes("UGX"), false);
});

test("a losing candidate is told the opportunity closed", () => {
  const content = buildClosedNotice({
    jobId: "job_1",
    attemptNumber: 2,
    serviceLabel: "Plumbing",
    reason: "ASSIGNED",
  });
  assert.equal(content.data.type, "DISPATCH_CLOSED");
  assert.equal(content.data.jobId, "job_1");
  assert.equal(content.data.attemptNumber, "2");
  assert.match(content.body, /another worker/i);
});

test("the closing message never names the winner", () => {
  // Two people who have never met must not learn about each other from a push notification.
  const content = buildClosedNotice({
    jobId: "job_1",
    attemptNumber: 1,
    serviceLabel: "Plumbing",
    reason: "ASSIGNED",
  });
  const serialised = JSON.stringify(content).toLowerCase();
  assert.equal(serialised.includes("winneruid"), false);
  assert.equal(serialised.includes("assignedprovider"), false);
  // No worker name is an input at all, which is the structural version of the same guarantee.
  assert.equal(serialised.includes("brenda"), false);
});

test("a closed notice links nowhere, because there is nothing to open", () => {
  const content = buildClosedNotice({
    jobId: "job_1",
    attemptNumber: 1,
    serviceLabel: "Plumbing",
    reason: "EXPIRED",
  });
  assert.equal(content.data.deepLink, "");
});

test("each closing reason says something different", () => {
  const reasons = ["ASSIGNED", "EXPIRED", "CANCELLED"];
  const bodies = reasons.map(
    (reason) =>
      buildClosedNotice({ jobId: "j", attemptNumber: 1, serviceLabel: "Plumbing", reason }).body
  );
  assert.equal(new Set(bodies).size, reasons.length, "a generic message makes the three indistinguishable");
});

test("the winner is not told the opportunity closed", () => {
  const plan = planAttemptClosing({
    attempt: { attemptNumber: 1, candidateUids: ["w1", "w2", "w3"] },
    jobId: "job_1",
    serviceLabel: "Plumbing",
    winnerUid: "w1",
    reason: "ASSIGNED",
  });
  assert.equal(plan.winner, "w1");
  assert.deepEqual(plan.losers.map((l) => l.uid).sort(), ["w2", "w3"]);
});

test("every contacted worker gets exactly one message", () => {
  // The count is the guarantee: three contacted workers, one winner, two closures -- never three.
  const plan = planAttemptClosing({
    attempt: { attemptNumber: 1, candidateUids: ["w1", "w2", "w3"] },
    jobId: "job_1",
    serviceLabel: "Plumbing",
    winnerUid: "w1",
    reason: "ASSIGNED",
  });
  assert.equal(plan.losers.length, 2);
  const allRecipients = [plan.winner, ...plan.losers.map((l) => l.uid)];
  assert.deepEqual(allRecipients.sort(), ["w1", "w2", "w3"]);
});

test("an expired attempt notifies every candidate, including any who never answered", () => {
  const plan = planAttemptClosing({
    attempt: { attemptNumber: 1, candidateUids: ["w1", "w2"] },
    jobId: "job_1",
    serviceLabel: "Plumbing",
    winnerUid: null,
    reason: "EXPIRED",
  });
  assert.equal(plan.winner, null);
  assert.deepEqual(plan.losers.map((l) => l.uid).sort(), ["w1", "w2"]);
});

test("the winner and the losers are derived from the same attempt", () => {
  // A separate code path for each is how a worker gets told "someone else took it" for a job they
  // themselves won.
  const attempt = { attemptNumber: 7, candidateUids: ["a", "b"] };
  const plan = planAttemptClosing({
    attempt,
    jobId: "job_1",
    serviceLabel: "Plumbing",
    winnerUid: "b",
    reason: "ASSIGNED",
  });
  assert.ok(!plan.losers.some((l) => l.uid === plan.winner));
  for (const loser of plan.losers) {
    assert.equal(loser.content.data.attemptNumber, String(attempt.attemptNumber));
  }
});

test("consent is re-checked at the delivery boundary", () => {
  // The dispatcher already filters on this. Delivery re-states it because "we filtered upstream" is
  // exactly the assumption that sends a push to somebody who opted out.
  assert.equal(shouldNotifyWorker({ isAvailable: true, isActivated: true }), true);
  assert.equal(shouldNotifyWorker({ isAvailable: false, isActivated: true }), false);
  assert.equal(shouldNotifyWorker({ isAvailable: true, isActivated: false }), false);
  assert.equal(shouldNotifyWorker({ isAvailable: undefined, isActivated: true }), false);
  assert.equal(shouldNotifyWorker({}), false);
  // Non-boolean truthiness is not consent.
  assert.equal(shouldNotifyWorker({ isAvailable: "true", isActivated: true }), false);
  assert.equal(shouldNotifyWorker({ isAvailable: 1, isActivated: true }), false);
});

/**
 * MSG-022: the closing notice had no production caller, so these properties were asserted about a
 * function nothing ran. `acceptDispatch` now builds its loser push from `buildClosedNotice`, and
 * `declineDispatch` uses `planAttemptClosing` when the last candidate declines.
 */
test("a closed-opportunity push carries no deep link", () => {
  // A link to a job that is gone produces a refused acceptance that looks like a bug to the worker.
  for (const reason of ["ASSIGNED", "EXPIRED", "CANCELLED"]) {
    const content = buildClosedNotice({ jobId: "job_1", attemptNumber: 1, serviceLabel: "Plumbing", reason });
    assert.equal(content.data.deepLink, "", `${reason} must not offer a link to a closed opportunity`);
  }
});

test("the closing push never names who won", () => {
  // A worker learning "Brenda got it" from a push is a privacy leak between two strangers.
  const content = buildClosedNotice({
    jobId: "job_1",
    attemptNumber: 1,
    serviceLabel: "Plumbing",
    reason: "ASSIGNED",
  });
  assert.ok(!/won|took|accepted by|assigned to/i.test(content.body.replace(/taken by another worker/, "")));
  assert.match(content.body, /another worker/, "the winner is described anonymously or not at all");
});

test("an expired closing plan addresses every candidate exactly once", () => {
  // The decline path passes `winnerUid: null`, so nobody is filtered out; a duplicate would double-push.
  const plan = planAttemptClosing({
    attempt: { attemptNumber: 3, candidateUids: ["a", "b", "c"] },
    jobId: "job_1",
    serviceLabel: "Plumbing",
    winnerUid: null,
    reason: "EXPIRED",
  });
  const uids = plan.losers.map((l) => l.uid);
  assert.deepEqual([...uids].sort(), ["a", "b", "c"]);
  assert.equal(new Set(uids).size, uids.length, "no candidate is pushed twice");
  for (const loser of plan.losers) {
    assert.equal(loser.content.data.reason, "EXPIRED");
    assert.equal(loser.content.data.attemptNumber, "3");
  }
});
