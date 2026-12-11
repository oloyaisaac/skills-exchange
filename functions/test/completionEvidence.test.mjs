import test from "node:test";
import assert from "node:assert/strict";

import {
  MAX_EVIDENCE_SPAN_MS,
  assessEvidence,
  belongsToJobSlot,
  describeEvidence,
  isStorageBacked,
  mayReleaseOnEvidence,
  missingSlots,
} from "../lib/completionEvidence.js";

const NOW = 1_700_000_000_000;
const DAY = 86_400_000;
const WORKER = "worker-1";
const JOB = "job-1";
const RESIDENT = "resident-1";

function before(over = {}) {
  return {
    slot: "BEFORE",
    storagePath: `jobs/job-1/before/a.jpg`,
    filedAt: NOW,
    filedBy: WORKER,
    ...over,
  };
}

function after(over = {}) {
  return {
    slot: "AFTER",
    storagePath: `jobs/job-1/after/b.jpg`,
    filedAt: NOW + DAY,
    filedBy: WORKER,
    ...over,
  };
}

// --- storage-backed, not invented --------------------------------------------------------------

test("a real Storage path is accepted", () => {
  assert.equal(isStorageBacked("jobs/job-1/after/b.jpg"), true);
});

test("the literal that used to be reported as an upload is refused", () => {
  // This is the actual historical defect: `EscrowAndProofSheet` assigned "img_after_repair".
  assert.equal(isStorageBacked("img_after_repair"), false);
});

test("a full URL, a bare word and a short string are refused", () => {
  for (const value of [
    "https://firebasestorage.googleapis.com/v0/b/x/o/proof%2Fjob-1%2Fafter.jpg",
    "after.jpg",
    "proof/",
    "",
    null,
    undefined,
    42,
  ]) {
    assert.equal(isStorageBacked(value), false, `must refuse ${String(value)}`);
  }
});

test("whitespace inside a path is refused, because a path with a space is a sentence", () => {
  assert.equal(isStorageBacked("jobs/job 1/after.jpg"), false);
});

// --- the three states --------------------------------------------------------------------------

test("both photos in order is COMPLETE", () => {
  const result = assessEvidence([before(), after()], WORKER, JOB);
  assert.equal(result.state, "COMPLETE");
  assert.equal(result.complete, true);
  assert.deepEqual(result.problems, []);
});

test("no photos is UNEVIDENCED, and the explanation does not accuse anyone", () => {
  const result = assessEvidence([], WORKER, JOB);
  assert.equal(result.state, "UNEVIDENCED");
  assert.equal(result.complete, false);
  // "Not proof the work was not done, and not proof it was" -- a camera can fail.
  assert.match(result.explanation, /not proof the work was not done/);
});

test("one photo is PARTIAL, and the sentence says which one is missing", () => {
  const onlyBefore = assessEvidence([before()], WORKER, JOB);
  assert.equal(onlyBefore.state, "PARTIAL");
  assert.deepEqual(onlyBefore.problems, ["NO_AFTER"]);

  const onlyAfter = assessEvidence([after()], WORKER, JOB);
  assert.deepEqual(onlyAfter.problems, ["NO_BEFORE"]);
});

// --- the three fakes ---------------------------------------------------------------------------

test("one picture wearing two names cannot even be filed as a pair", () => {
  // The old fake was the same Storage path filed as both BEFORE and AFTER. That is now structurally
  // impossible rather than checked: a path under `before/` never counts as an AFTER, so the second filing
  // is simply absent and the pair reports NO_AFTER. This test asserts the property at the level where it
  // is actually enforced -- two separate folders -- rather than against a check that could never fire.
  const result = assessEvidence(
    [before(), after({ storagePath: "jobs/job-1/before/a.jpg" })],
    WORKER,
    JOB
  );
  assert.equal(result.complete, false);
  assert.ok(result.problems.includes("NO_AFTER"));
});

test("an 'after' filed before the 'before' is refused, because the order is the claim", () => {
  const result = assessEvidence(
    [before({ filedAt: NOW + DAY }), after({ filedAt: NOW })],
    WORKER,
    JOB
  );
  assert.ok(result.problems.includes("AFTER_NOT_LATER"));
  assert.match(result.explanation, /before the before photo/);
});

test("two photos in the same instant are refused: two taps are not two visits", () => {
  const result = assessEvidence([before({ filedAt: NOW }), after({ filedAt: NOW })], WORKER, JOB);
  assert.ok(result.problems.includes("AFTER_NOT_LATER"));
});

test(`a pair more than ${MAX_EVIDENCE_SPAN_MS / DAY} days apart is refused`, () => {
  const result = assessEvidence([before(), after({ filedAt: NOW + 20 * DAY })], WORKER, JOB);
  assert.ok(result.problems.includes("SPAN_TOO_LONG"));
  assert.match(result.explanation, /two weeks apart/);
});

test("exactly the maximum span is still accepted", () => {
  const result = assessEvidence([before(), after({ filedAt: NOW + MAX_EVIDENCE_SPAN_MS })], WORKER, JOB);
  assert.equal(result.complete, true);
});

// --- whose evidence it is ----------------------------------------------------------------------

test("the RESIDENT's own photo is not the worker's completion evidence", () => {
  // Self-certification is the exact thing the PIN was never able to prevent.
  const result = assessEvidence(
    [before({ filedBy: RESIDENT }), after({ filedBy: RESIDENT })],
    WORKER,
    JOB
  );
  assert.equal(result.state, "UNEVIDENCED");
});

test("an invented URL filed by the worker does not count", () => {
  const result = assessEvidence(
    [
      before({ storagePath: "img_before_repair" }),
      after({ storagePath: "img_after_repair" }),
    ],
    WORKER,
    JOB
  );
  assert.equal(result.state, "UNEVIDENCED");
});

test("the earliest valid filing of each slot is the pair, not the latest", () => {
  // A worker who re-files an "after" photo a month later must not be able to turn a stale pair into a
  // fresh one by re-uploading.
  const result = assessEvidence(
    [before(), after(), after({ storagePath: "jobs/job-1/after/c.jpg", filedAt: NOW + 60 * DAY })],
    WORKER,
    JOB
  );
  assert.equal(result.complete, true);
});

// --- bound to the job, not merely well-formed ---------------------------------------------------

test("a photo from ANOTHER job does not count, even filed by this worker", () => {
  // Without the prefix check, last month's "before" photo is this month's "after" photo, and the pair
  // passes every count and ordering rule.
  const result = assessEvidence(
    [
      before(),
      after({ storagePath: "jobs/job-OTHER/after/b.jpg" }),
    ],
    WORKER,
    JOB
  );
  assert.equal(result.complete, false);
  assert.ok(result.problems.includes("NO_AFTER"));
});

test("a photo in the WRONG slot folder does not count", () => {
  // An "after" filed under the before folder is not an after photo; the path is what says which it is.
  const result = assessEvidence(
    [before(), after({ storagePath: "jobs/job-1/before/b.jpg" })],
    WORKER,
    JOB
  );
  assert.equal(result.complete, false);
  assert.ok(result.problems.includes("NO_AFTER"));
});

test("belongsToJobSlot accepts the real uploader prefix and refuses everything else", () => {
  assert.equal(belongsToJobSlot("jobs/job-1/after/abc.jpg", "job-1", "AFTER"), true);
  assert.equal(belongsToJobSlot("jobs/job-1/before/abc.jpg", "job-1", "AFTER"), false);
  assert.equal(belongsToJobSlot("jobs/job-1/after/abc.jpg", "job-2", "AFTER"), false);
  assert.equal(belongsToJobSlot("img_after_repair", "job-1", "AFTER"), false);
  // A download URL is not a path: the server cannot tell which folder the file is in.
  assert.equal(
    belongsToJobSlot(
      "https://firebasestorage.googleapis.com/v0/b/x/o/jobs%2Fjob-1%2Fafter%2Fabc.jpg",
      "job-1",
      "AFTER"
    ),
    false
  );
});

// --- the release gate --------------------------------------------------------------------------

test("release is refused without completion evidence, however the arrival PIN went", () => {
  // The PIN is not an argument to this function at all, which is the requirement stated in code.
  const assessment = assessEvidence([], WORKER, JOB);
  const gate = mayReleaseOnEvidence(assessment);
  assert.equal(gate.ok, false);
  assert.match(gate.reason, /before and an after photo/);
});

test("release is allowed on a complete pair", () => {
  const gate = mayReleaseOnEvidence(assessEvidence([before(), after()], WORKER, JOB));
  assert.equal(gate.ok, true);
  assert.equal(gate.override, false);
});

test("an operator override is allowed when it names who and why", () => {
  // Sometimes the camera broke. Refusing absolutely would push the work off the platform entirely, so a
  // decision is permitted -- but it must be a decision somebody made, with a reason.
  const gate = mayReleaseOnEvidence(assessEvidence([], WORKER, JOB), {
    operatorOverride: {
      by: "operator-1",
      reason: "Worker's camera failed; resident confirmed by phone the repair is done.",
    },
  });
  assert.equal(gate.ok, true);
  assert.equal(gate.override, true);
});

test("an override with a placeholder reason is refused", () => {
  const gate = mayReleaseOnEvidence(assessEvidence([], WORKER, JOB), {
    operatorOverride: { by: "operator-1", reason: "ok" },
  });
  assert.equal(gate.ok, false);
});

test("an override that names nobody is refused, because it is not attributable", () => {
  const gate = mayReleaseOnEvidence(assessEvidence([], WORKER, JOB), {
    operatorOverride: { by: "", reason: "The resident confirmed by telephone that the work is finished." },
  });
  assert.equal(gate.ok, false);
});

// --- presentation ------------------------------------------------------------------------------

test("describeEvidence reads as plain language in all three states", () => {
  assert.match(describeEvidence(assessEvidence([before(), after()], WORKER, JOB)), /Before and after photos/);
  assert.match(describeEvidence(assessEvidence([], WORKER, JOB)), /No photos were filed/);
  assert.match(describeEvidence(assessEvidence([before()], WORKER, JOB)), /none after/);
});

test("missingSlots reports BEFORE before AFTER, so the screen ticks in the order of the visit", () => {
  assert.deepEqual(missingSlots([], WORKER, JOB), ["BEFORE", "AFTER"]);
  assert.deepEqual(missingSlots([after()], WORKER, JOB), ["BEFORE"]);
  assert.deepEqual(missingSlots([before()], WORKER, JOB), ["AFTER"]);
  assert.deepEqual(missingSlots([before(), after()], WORKER, JOB), []);
});
