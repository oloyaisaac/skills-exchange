import test from "node:test";
import assert from "node:assert/strict";

import {
  ENFORCED_CAPABILITIES,
  MAINTENANCE_CAPABILITY_FOR_FLAG,
  MAINTAINABLE_CAPABILITIES,
  MAX_MAINTENANCE_DAYS,
  MIN_REASON_LENGTH,
  NOT_IN_MAINTENANCE,
  closeWindow,
  formatExpectedEnd,
  isOverdue,
  isWindowOpen,
  maintenanceModeBlocks,
  maintenanceRefusalForFlag,
  maintenanceStatus,
  maySuspend,
  refusalMessage,
  validateMaintenanceRequest,
} from "../lib/maintenanceMode.js";

const NOW = 1_700_000_000_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

function request(over = {}) {
  return {
    capability: "PAYMENTS",
    reason: "MTN mobile money is refusing collections, so no money can be taken or released.",
    expectedEndAt: NOW + 3 * HOUR,
    startedBy: "operator-1",
    ...over,
  };
}

function window(over = {}) {
  return {
    windowId: "mw-1",
    capability: "PAYMENTS",
    reason: "MTN mobile money is refusing collections, so no money can be taken or released.",
    startedAt: NOW - HOUR,
    expectedEndAt: NOW + 2 * HOUR,
    startedBy: "operator-1",
    endedAt: 0,
    endedBy: "",
    ...over,
  };
}

// --- validation --------------------------------------------------------------------------------

test("a well-formed request is accepted and trimmed", () => {
  const result = validateMaintenanceRequest(request({ reason: `  ${request().reason}  ` }), NOW);
  assert.equal(result.ok, true, result.ok ? "" : result.problems.join(" | "));
  assert.equal(result.window.reason, request().reason);
});

test("'down' is not a reason: the refused person reads it", () => {
  const result = validateMaintenanceRequest(request({ reason: "down" }), NOW);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /refused reads this/);
});

test("an unknown capability is refused, not coerced", () => {
  const result = validateMaintenanceRequest(request({ capability: "EVERYTHING" }), NOW);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /Capability must be one of/);
});

test("a window with no expected end is refused, because it would never be closed", () => {
  const result = validateMaintenanceRequest(request({ expectedEndAt: undefined }), NOW);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /never gets closed/);
});

test("an expected end that has already passed is refused: it would start overdue", () => {
  const result = validateMaintenanceRequest(request({ expectedEndAt: NOW - HOUR }), NOW);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /already in the past/);
});

test(`an expected end beyond ${MAX_MAINTENANCE_DAYS} days is a plan to stop, not an outage`, () => {
  const result = validateMaintenanceRequest(
    request({ expectedEndAt: NOW + (MAX_MAINTENANCE_DAYS + 1) * DAY }),
    NOW
  );
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /plan to stop/);
});

test("a window must name the operator who pulled it", () => {
  const result = validateMaintenanceRequest(request({ startedBy: "" }), NOW);
  assert.equal(result.ok, false);
  assert.match(result.problems.join(" "), /name the operator/);
});

test("an ISO string is accepted for the expected end, since a console sends strings", () => {
  const result = validateMaintenanceRequest(
    request({ expectedEndAt: "2026-01-01T15:00:00Z" }),
    Date.parse("2026-01-01T12:00:00Z")
  );
  assert.equal(result.ok, true, result.ok ? "" : result.problems.join(" | "));
});

// --- open, overdue, closed ---------------------------------------------------------------------

test("a window is open from its start and not before", () => {
  const w = window({ startedAt: NOW + HOUR });
  assert.equal(isWindowOpen(w, NOW), false);
  assert.equal(isWindowOpen(w, NOW + HOUR), true);
});

test("a closed window is never open again, whatever the clock says", () => {
  const w = window({ endedAt: NOW - 1 });
  assert.equal(isWindowOpen(w, NOW), false);
});

test("past the promised end is OVERDUE and still open: it does not turn itself off", () => {
  // A switch that reopens because an operator misjudged the timing would reopen a broken path that
  // nobody fixed.
  const w = window({ expectedEndAt: NOW - HOUR });
  assert.equal(isOverdue(w, NOW), true);
  assert.equal(isWindowOpen(w, NOW), true);
  assert.equal(maintenanceModeBlocks("PAYMENTS", [w], NOW).blocked, true);
});

test("a window closed by an operator is neither open nor overdue", () => {
  const w = window({ expectedEndAt: NOW - HOUR, endedAt: NOW - 10 });
  assert.equal(isWindowOpen(w, NOW), false);
  assert.equal(isOverdue(w, NOW), false);
});

// --- blocking one capability, not the platform -------------------------------------------------

test("PAYMENTS blocked does NOT block NEW_WORK: people can still browse and quote", () => {
  // This is the whole point of per-capability switches. A payout outage must not stop a worker from
  // answering the customer who is waiting.
  const payments = window();
  assert.equal(maintenanceModeBlocks("PAYMENTS", [payments], NOW).blocked, true);
  assert.equal(maintenanceModeBlocks("NEW_WORK", [payments], NOW).blocked, false);
  assert.equal(maintenanceModeBlocks("MESSAGING", [payments], NOW).blocked, false);
});

test("MESSAGING is independently switchable and normally left on", () => {
  const messaging = window({ capability: "MESSAGING", reason: "Abuse reports are overwhelming the queue." });
  assert.equal(maintenanceModeBlocks("MESSAGING", [messaging], NOW).blocked, true);
});

test("no windows at all means nothing is blocked, and the shared constant is returned", () => {
  assert.equal(maintenanceModeBlocks("PAYMENTS", [], NOW), NOT_IN_MAINTENANCE);
});

test("the block carries the operator's own words, not a generic apology", () => {
  const check = maintenanceModeBlocks("PAYMENTS", [window()], NOW);
  assert.match(check.reason, /MTN mobile money is refusing collections/);
});

test("with two open windows the LATEST expected end governs, because that is when it reopens", () => {
  const short = window({ windowId: "short", expectedEndAt: NOW + HOUR });
  const long = window({ windowId: "long", expectedEndAt: NOW + 5 * HOUR });
  const check = maintenanceModeBlocks("PAYMENTS", [short, long], NOW);
  assert.equal(check.blocked, true);
  assert.match(check.expectedEnds, /5 hours/);
});

// --- presentation ------------------------------------------------------------------------------

test("expected ends are rounded, never presented to the minute", () => {
  assert.equal(formatExpectedEnd(30_000), "under 2 minutes");
  // 90 minutes must NOT become "about 2 hours": rounding up overstates the wait, and the caller can
  // see when it passes.
  assert.equal(formatExpectedEnd(90 * 60_000), "about an hour");
  assert.match(formatExpectedEnd(89 * 60_000), /minutes/);
  assert.match(formatExpectedEnd(125 * 60_000), /about 2 hours/);
  assert.match(formatExpectedEnd(3 * HOUR), /about 3 hours/);
  assert.match(formatExpectedEnd(2 * DAY), /about 2 days/);
  assert.equal(formatExpectedEnd(-1000), "any moment now");
});

test("the refusal sentence tells the caller what happened and when it should be over", () => {
  const check = maintenanceModeBlocks("PAYMENTS", [window()], NOW);
  const message = refusalMessage(check);
  assert.match(message, /MTN mobile money/);
  assert.match(message, /about 2 hours/);
});

test("refusalMessage is empty when nothing is blocked", () => {
  assert.equal(refusalMessage(NOT_IN_MAINTENANCE), "");
});

// --- closing and status ------------------------------------------------------------------------

test("closing a window records who reopened the path", () => {
  const closed = closeWindow(window(), "operator-2", NOW);
  assert.equal(closed.ok, true);
  assert.equal(closed.window.endedBy, "operator-2");
  assert.equal(closed.window.endedAt, NOW);
});

test("closing an already-closed window is refused, so a second press is not a silent success", () => {
  const result = closeWindow(window({ endedAt: NOW - 1 }), "operator-2", NOW);
  assert.equal(result.ok, false);
});

test("closing must name an actor", () => {
  assert.equal(closeWindow(window(), "", NOW).ok, false);
});

test("status puts OVERDUE first and separately: the forgotten window is the problem one", () => {
  const status = maintenanceStatus(
    [
      window({ windowId: "active", expectedEndAt: NOW + HOUR }),
      window({ windowId: "overdue", expectedEndAt: NOW - HOUR }),
      window({ windowId: "closed", endedAt: NOW - DAY }),
    ],
    NOW
  );
  assert.deepEqual(status.overdue.map((w) => w.windowId), ["overdue"]);
  assert.deepEqual(status.active.map((w) => w.windowId), ["active"]);
  assert.equal(status.closed, 1);
});

// --- what must never be switched off -----------------------------------------------------------

test("EMERGENCY cannot be suspended: a person in danger does not read a maintenance banner", () => {
  const result = maySuspend("EMERGENCY");
  assert.equal(result.ok, false);
  assert.match(result.reason, /emergency reporting cannot be switched off/i);
});

test("every capability an operator is offered is enforced", () => {
  for (const capability of ["PAYMENTS", "NEW_WORK", "MESSAGING", "ONBOARDING"]) {
    assert.equal(maySuspend(capability).ok, true, capability);
  }
});

test("the enforced list is what the call sites actually gate", () => {
  // Pinned so a UI radio button cannot drift ahead of an enforcement point. Each entry below has a real
  // gate: PAYMENTS -> requireOperationalCapability on the collection and payout cores; NEW_WORK,
  // MESSAGING and ONBOARDING -> `capabilityPaused()` in firestore.rules, because all three are writes the
  // client makes straight to Firestore. Adding a fifth entry here without a gate must fail this test.
  assert.deepEqual([...ENFORCED_CAPABILITIES].sort(), ["MESSAGING", "NEW_WORK", "ONBOARDING", "PAYMENTS"]);
});

test("every enforced capability is also maintainable", () => {
  for (const capability of ENFORCED_CAPABILITIES) {
    assert.ok(MAINTAINABLE_CAPABILITIES.includes(capability), capability);
  }
});

// The seam between the two halves of one feature: the flags module owns the decision, this module supplies
// the outage window. Both are tested together here because the failure that matters is them DISAGREEING.

test("a paused PAYMENTS window refuses a momo collection with the operator's reason", () => {
  const now = 1_700_000_000_000;
  const windows = [window({ capability: "PAYMENTS", startedAt: now, expectedEndAt: now + 2 * HOUR, reason: "MTN is refusing collections, so no money can be taken." })];
  const refusal = maintenanceRefusalForFlag("payments.momo_collection", windows, now);
  assert.match(refusal ?? "", /MTN is refusing collections/);
  assert.match(refusal ?? "", /about 2 hours/);
});

test("an unmapped flag is unaffected, so the mapping is a decision and not a prefix rule", () => {
  const now = 1_700_000_000_000;
  const windows = [window({ capability: "PAYMENTS", startedAt: now - HOUR, expectedEndAt: now + HOUR, reason: "Money is paused while the provider is down." })];
  assert.equal(maintenanceRefusalForFlag("reviews.submit", windows, now), null);
  // A capability that LOOKS like it belongs to PAYMENTS but was never mapped stays open: if it should
  // close, that is an edit to the mapping, reviewed, rather than an inference from its name.
  assert.equal(maintenanceRefusalForFlag("payments.unmapped_future_thing", windows, now), null);
});

test("pausing PAYMENTS leaves everything that is not money working", () => {
  const now = 1_700_000_000_000;
  const windows = [window({ capability: "PAYMENTS", startedAt: now - HOUR, expectedEndAt: now + HOUR, reason: "Money is paused while the provider is down." })];
  // No onboarding or messaging flag is mapped, so an operator pausing money cannot accidentally pause a
  // conversation -- the switch's blast radius is what the mapping says it is.
  assert.equal(maintenanceRefusalForFlag("messages.send", windows, now), null);
  assert.equal(maintenanceRefusalForFlag("sos.trigger", windows, now), null);
  assert.equal(maintenanceRefusalForFlag("reviews.submit", windows, now), null);
});

test("only flags a callable actually consults are mapped", () => {
  // bookings.create is the one that matters: jobs are written straight to Firestore by the client, so a
  // mapping here would look like NEW_WORK is enforced server-side when nothing would ever ask. It is
  // enforced in firestore.rules instead.
  assert.equal(MAINTENANCE_CAPABILITY_FOR_FLAG["bookings.create"], undefined);
  assert.deepEqual(Object.keys(MAINTENANCE_CAPABILITY_FOR_FLAG).sort(), [
    "payments.momo_collection",
    "payments.payout",
  ]);
});

test("a closed window refuses nothing, even inside its original end", () => {
  const now = 1_700_000_000_000;
  const closed = window({
    capability: "PAYMENTS",
    startedAt: now - HOUR,
    expectedEndAt: now + HOUR,
    reason: "Money is paused while the provider is down.",
    endedAt: now - 1,
    endedBy: "operator-1",
  });
  assert.equal(maintenanceRefusalForFlag("payments.momo_collection", [closed], now), null);
});

test("an overdue window still refuses, and says so without pretending it is on time", () => {
  const now = 1_700_000_000_000;
  const windows = [window({ capability: "PAYMENTS", startedAt: now - 5 * HOUR, expectedEndAt: now - HOUR, reason: "Money is paused while the provider is down." })];
  const refusal = maintenanceRefusalForFlag("payments.momo_collection", windows, now);
  assert.notEqual(refusal, null, "an overdue window is still open -- it is never auto-closed");
});

test("every mapped flag names a real maintainable capability", () => {
  for (const [flag, capability] of Object.entries(MAINTENANCE_CAPABILITY_FOR_FLAG)) {
    assert.ok(
      MAINTAINABLE_CAPABILITIES.includes(capability),
      `${flag} maps to ${capability}, which is not maintainable`
    );
  }
});
