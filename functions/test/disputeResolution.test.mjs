import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  APPEAL_WINDOW_MS,
  RESOLUTION_STATUSES,
  RESOLUTION_TYPES,
  appealAvailability,
  decideResolution,
  isUnderInvestigation,
  toMillis,
  workflowStatusOf,
} from "../lib/disputeResolution.js";

const T0 = Date.parse("2026-03-01T09:00:00Z");
const H = "a".repeat(64);
const ADMIN = "admin-1";

/** A live `disputes/{id}` document in the shape `resolveDispute` actually reads. */
const live = (over = {}) => ({
  jobId: "job-1",
  reportedBy: "client-1",
  reportedUserId: "worker-1",
  status: "OPEN",
  evidence: [{ evidenceRef: "e1", uploadedBy: "client-1", uploadedAt: T0, kind: "image", bytes: 1024, contentHash: H }],
  ...over,
});

const notes = "The photographs show the work was not completed as agreed.";
const ok = (over = {}) => ({ dispute: live(), callerUid: ADMIN, resolution: "RESOLVED", resolutionType: "RELEASE_TO_PROVIDER", resolutionAmount: 0, adminNotes: notes, ...over });

// ------------------------------------------------------------------------------------------------
// REM-120: a resolution is a decision taken once, by somebody entitled to take it, on evidence.
//
// Before this the live callable checked only two things -- the caller holds `dispute.decide`, and refunds are
// enabled -- so a closed dispute could be re-resolved and the record showed only the last word.
// ------------------------------------------------------------------------------------------------

test("an open dispute can be resolved, and the decision says what it decided", () => {
  const d = decideResolution(ok());
  assert.equal(d.permitted, true);
  assert.equal(d.status, "RESOLVED");
  assert.equal(d.resolutionType, "RELEASE_TO_PROVIDER");
  assert.equal(d.outcome, "RELEASE_TO_PROVIDER");
});

test("an already-closed dispute cannot be re-resolved", () => {
  // The defect: with no state check, "review this again" was a supported operation and the trace was gone.
  for (const closed of ["RESOLVED", "REJECTED"]) {
    const d = decideResolution(ok({ dispute: live({ status: closed }) }));
    assert.equal(d.permitted, false, `${closed} must not be resolvable again`);
    assert.equal(d.reason, "ALREADY_CLOSED");
  }
});

test("an escalated dispute is resolved through its appeal, not directly", () => {
  const d = decideResolution(ok({ dispute: live({ status: "ESCALATED" }) }));
  assert.equal(d.permitted, false);
  assert.equal(d.reason, "ESCALATED_NEEDS_APPEAL");
});

test("an unrecognised status fails closed rather than becoming resolvable", () => {
  for (const weird of ["", "WOBBLE", "open_ish"]) {
    const d = decideResolution(ok({ dispute: live({ status: weird }) }));
    assert.equal(d.permitted, false, `status ${JSON.stringify(weird)} must not be resolvable`);
  }
});

test("a refund outcome must state the amount it moves", () => {
  for (const type of ["REFUND_FULL", "REFUND_PARTIAL"]) {
    const d = decideResolution(ok({ resolutionType: type, resolutionAmount: 0 }));
    assert.equal(d.permitted, false);
    assert.equal(d.reason, "MONEY_WITHOUT_AMOUNT");
  }
  const good = decideResolution(ok({ resolutionType: "REFUND_FULL", resolutionAmount: 50_000 }));
  assert.equal(good.permitted, true);
  assert.equal(good.amountUgx, 50_000);
});

test("an outcome that moves no money must record a zero amount", () => {
  // The mirror of the test above. `decide` in the workflow core enforces the same pair; the two must agree or a
  // record can say money moved while nothing was asked for.
  const d = decideResolution(ok({ resolutionType: "NO_ACTION", resolutionAmount: 20_000 }));
  assert.equal(d.permitted, false);
  assert.equal(d.reason, "AMOUNT_WITHOUT_MONEY");
});

test("a decision with no evidence on file is refused", () => {
  const d = decideResolution(ok({ dispute: live({ evidence: [] }) }));
  assert.equal(d.permitted, false);
  assert.equal(d.reason, "NO_EVIDENCE");
});

test("a decision must give a reason somebody could appeal against", () => {
  for (const weak of ["", "bad", "   ", "nope"]) {
    const d = decideResolution(ok({ adminNotes: weak }));
    assert.equal(d.permitted, false, `notes ${JSON.stringify(weak)} must be refused`);
    assert.equal(d.reason, "NO_NOTES");
  }
});

test("an administrator whose decision was overturned cannot decide the live dispute again", () => {
  // This is the live-path twin of the pure-core recusal. Without it the appeal is a formality: the callable
  // would let the overruled administrator take the opposite decision and the record would show only that.
  const dispute = live({
    status: "OPEN",
    recusedAdministrators: [{ administratorUid: ADMIN, reason: "their decision was overturned on appeal", at: T0 }],
  });
  const d = decideResolution(ok({ dispute }));
  assert.equal(d.permitted, false);
  assert.equal(d.reason, "NOT_INVESTIGATOR");
});

test("every refusal names the condition and never the other party", () => {
  // A refusal is rendered to an administrator, who may not be a party to the dispute at all.
  for (const bad of [
    ok({ dispute: live({ status: "RESOLVED" }) }),
    ok({ dispute: live({ evidence: [] }) }),
    ok({ adminNotes: "" }),
    ok({ resolutionType: "REFUND_FULL", resolutionAmount: 0 }),
  ]) {
    const d = decideResolution(bad);
    assert.equal(d.permitted, false);
    assert.ok(!d.message.includes("client-1"), "a refusal must not name a party");
    assert.ok(!d.message.includes("worker-1"), "a refusal must not name a party");
  }
});

test("the write vocabulary is the one the callable accepts", () => {
  assert.deepEqual([...RESOLUTION_STATUSES], ["RESOLVED", "REJECTED", "ESCALATED"]);
  assert.deepEqual([...RESOLUTION_TYPES], [
    "REFUND_FULL",
    "REFUND_PARTIAL",
    "RELEASE_TO_PROVIDER",
    "NO_ACTION",
    "WORKER_SUSPENDED",
  ]);
});

test("the workflow status derived for a live document matches the settlement gate's reading", () => {
  // `fromLiveDisputeDoc` decides whether money may move. If this mapping and that one disagreed, a dispute
  // could read as resolved to the resolver and live to the settlement gate, or the other way round.
  assert.equal(workflowStatusOf(live({ status: "OPEN" })), "SUBMITTED");
  assert.equal(workflowStatusOf(live({ status: "UNDER_REVIEW" })), "UNDER_INVESTIGATION");
  assert.equal(workflowStatusOf(live({ status: "RESOLVED" })), "RESOLVED");
  assert.equal(workflowStatusOf(live({ status: "REJECTED" })), "RESOLVED");
  assert.equal(workflowStatusOf(live({ status: "ESCALATED" })), "APPEALED");
  // Anything unknown reads as live, which is the fail-closed direction for money.
  assert.equal(workflowStatusOf(live({ status: "WOBBLE" })), "SUBMITTED");
  assert.equal(isUnderInvestigation(live({ status: "UNDER_REVIEW" })), true);
  assert.equal(isUnderInvestigation(live({ status: "WOBBLE" })), false);
});

// ------------------------------------------------------------------------------------------------
// Appeals: who may ask, and by when.
// ------------------------------------------------------------------------------------------------

test("only a party may appeal, and a stranger learns nothing about the state", () => {
  const closed = live({ status: "RESOLVED", resolvedAt: T0 });
  assert.deepEqual(appealAvailability(closed, "stranger", T0 + 1000), { available: false, reason: "NOT_A_PARTY" });
});

test("an appeal is available to either party inside the window and not after it", () => {
  const closed = live({ status: "RESOLVED", resolvedAt: T0 });
  const inside = appealAvailability(closed, "client-1", T0 + 86_400_000);
  assert.equal(inside.available, true);
  assert.equal(inside.deadlineAt, T0 + APPEAL_WINDOW_MS);
  assert.equal(appealAvailability(closed, "worker-1", T0 + 86_400_000).available, true);
  const outside = appealAvailability(closed, "client-1", T0 + APPEAL_WINDOW_MS + 1);
  assert.equal(outside.available, false);
  assert.equal(outside.reason, "WINDOW_CLOSED");
});

test("an open dispute cannot be appealed, and an escalated one already has been", () => {
  assert.equal(appealAvailability(live({ status: "OPEN" }), "client-1", T0).reason, "NOT_CLOSED");
  assert.equal(appealAvailability(live({ status: "ESCALATED", resolvedAt: T0 }), "client-1", T0 + 1).reason, "ALREADY_APPEALED");
});

test("a closed dispute with an unreadable resolvedAt cannot be appealed", () => {
  // Fails closed: an appeal window that cannot be computed must not be treated as open for ever.
  const d = appealAvailability(live({ status: "RESOLVED", resolvedAt: undefined }), "client-1", T0);
  assert.equal(d.available, false);
  assert.equal(d.reason, "NOT_CLOSED");
});

test("resolvedAt is understood as a timestamp object, an ISO string or epoch millis", () => {
  const millis = T0 + 5 * 86_400_000;
  assert.equal(toMillis({ toMillis: () => millis }), millis);
  assert.equal(toMillis(millis), millis);
  assert.equal(toMillis(new Date(millis)), millis);
  assert.equal(toMillis("2026-03-01T09:00:00Z"), T0);
  assert.equal(toMillis(undefined), null);
  assert.equal(toMillis("not a date"), null);
});

// ---------------------------------------------------------------------------------------------
// TASK 12: the DECISION governs, not the request's spelling.
//
// `decideResolution` trims and upper-cases `resolutionType`, so a caller sending `worker_suspended`
// gets a permitted decision whose type is `WORKER_SUSPENDED`. The callable used the raw request in
// three places, and the suspension branch was the one that mattered: the dispute document recorded
// that a worker had been suspended while the provider account stayed activated.
//
// The behavioural half lives in `handlers.emulator.mjs` (it needs Firestore). These tests pin the
// contract it relies on, and the source half that the callable reads the DECISION -- because a
// source assertion is the only thing a non-emulator run can check about a field name in a callable.
// ---------------------------------------------------------------------------------------------

test("decideResolution normalises a lower-case resolution type and reports what it decided", () => {
  const dispute = {
    status: "OPEN",
    // The policy requires evidence ON THE DISPUTE for any outcome that decides against a party, so
    // the fixture carries the record an operator would have had rather than a count.
    evidence: [{ url: "https://example.invalid/evidence/damage-photo.jpg", uploadedBy: "owner_1" }],
    reportedBy: "owner_1",
    reportedUserId: "worker_1",
  };
  const decision = decideResolution({
    dispute,
    callerUid: "admin_1",
    resolution: "RESOLVED",
    resolutionType: "worker_suspended", // what the policy accepts and upper-cases
    resolutionAmount: 0,
    adminNotes: "Two damage reports agree.",
  });

  assert.equal(decision.permitted, true);
  assert.equal(decision.resolutionType, "WORKER_SUSPENDED");
  // And the same for a refund, so the normalisation is not special to suspensions.
  const refund = decideResolution({
    dispute,
    callerUid: "admin_1",
    resolution: "resolved",
    resolutionType: "refund_partial",
    resolutionAmount: 50_000,
    adminNotes: "Half the work was not done.",
  });
  assert.equal(refund.permitted, true);
  assert.equal(refund.resolutionType, "REFUND_PARTIAL");
  assert.equal(refund.amountUgx, 50_000);
});

test("resolveDispute acts on the decision's resolution type, not the raw request", () => {
  // Every branch that chooses an OUTCOME must read the normalised decision. Comparing the request
  // is what let a lower-case `worker_suspended` record a suspension without applying one.
  const source = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("export const resolveDispute");
  assert.ok(start > 0, "resolveDispute must exist");
  const callable = source.slice(start, source.indexOf("export const getDisputesQueue", start));

  // The `requireRefundsEnabled` guard reads the REQUEST on purpose and runs before the policy
  // exists (`index.ts`: "It reads the REQUESTED type rather than the policy's normalised one, so it
  // can run before the policy exists"). Everything AFTER the decision must read the decision.
  const afterDecision = callable.slice(callable.indexOf("const resolutionDecision = decideResolution("));
  assert.ok(afterDecision.length > 0);

  // No post-decision branch may compare the request's own `resolutionType`.
  assert.doesNotMatch(afterDecision, /if \(resolutionType === "WORKER_SUSPENDED"\)/);
  assert.doesNotMatch(
    afterDecision,
    /\(resolutionType === "REFUND_FULL" \|\| resolutionType === "REFUND_PARTIAL"\)/,
    "the refund branch and the external-effect flag must both read the decision"
  );
  // The suspension branch reads the decision.
  assert.match(afterDecision, /if \(resolutionDecision\.resolutionType === "WORKER_SUSPENDED"\)/);
  // The payload echoes the decision, not the request.
  assert.match(afterDecision, /resolutionType: resolutionDecision\.resolutionType,/);
  assert.match(afterDecision, /resolutionAmount: resolutionDecision\.amountUgx/);
});
