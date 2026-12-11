import test from "node:test";
import assert from "node:assert/strict";

import {
  HIRED_STATUSES,
  canSaveWorker,
  isPreviousHire,
  isRepeatWorker,
  savedWorkerId,
  savedWorkerLabel,
  sortSavedWorkers,
} from "../lib/savedWorkers.js";

const verifiedProvider = {
  ownerUid: "uid_resident",
  providerId: "prov_plumber",
  providerVerified: true,
  providerSuspended: false,
};

test("REQ-37: saving twice replaces rather than duplicating", () => {
  // One row per (owner, provider). A duplicate would show the same worker twice in the list, which reads
  // as a bug to the person looking at it.
  assert.equal(
    savedWorkerId("uid_resident", "prov_plumber"),
    savedWorkerId("uid_resident", "prov_plumber")
  );
  assert.notEqual(
    savedWorkerId("uid_resident", "prov_plumber"),
    savedWorkerId("uid_resident", "prov_electrician")
  );
  assert.notEqual(
    savedWorkerId("uid_resident", "prov_plumber"),
    savedWorkerId("uid_other", "prov_plumber")
  );
});

test("REQ-37: a person cannot save their own profile", () => {
  // A worker account may also hire, so this is reachable. A self-save puts someone in their own list.
  const outcome = canSaveWorker({
    ...verifiedProvider,
    ownerUid: "prov_plumber",
    providerId: "prov_plumber",
  });
  assert.equal(outcome.ok, false);
  assert.match(outcome.reason, /your own profile/i);
});

test("REQ-37: a suspended or unverified worker cannot be saved", () => {
  assert.equal(canSaveWorker({ ...verifiedProvider, providerSuspended: true }).ok, false);
  assert.match(
    canSaveWorker({ ...verifiedProvider, providerSuspended: true }).reason,
    /not currently taking work/i
  );
  assert.equal(canSaveWorker({ ...verifiedProvider, providerVerified: false }).ok, false);
  assert.match(
    canSaveWorker({ ...verifiedProvider, providerVerified: false }).reason,
    /not finished verification/i
  );
});

test("REQ-37: an empty provider id is refused rather than keyed as a collision", () => {
  const outcome = canSaveWorker({ ...verifiedProvider, providerId: "" });
  assert.equal(outcome.ok, false);
});

test("REQ-37: a hire is a job where work happened, not merely an assignment", () => {
  // A cancellation before work began is not a hire; counting it would put someone on a resident's
  // "hired before" list for a job that never happened.
  assert.equal(isPreviousHire("COMPLETED", "prov_plumber", "prov_plumber"), true);
  assert.equal(isPreviousHire("WORK_COMPLETED", "prov_plumber", "prov_plumber"), true);
  assert.equal(isPreviousHire("CANCELLED", "prov_plumber", "prov_plumber"), false);
  assert.equal(isPreviousHire("EXPIRED", "prov_plumber", "prov_plumber"), false);
  // And the job must actually have been theirs.
  assert.equal(isPreviousHire("COMPLETED", "prov_other", "prov_plumber"), false);
  assert.equal(isPreviousHire("COMPLETED", null, "prov_plumber"), false);
  for (const status of HIRED_STATUSES) {
    assert.equal(isPreviousHire(status, "prov_plumber", "prov_plumber"), true, status);
  }
});

test("REQ-37: repeat means more than once, and one hire is not repeat", () => {
  assert.equal(isRepeatWorker(0), false);
  assert.equal(isRepeatWorker(1), false);
  assert.equal(isRepeatWorker(2), true);
  assert.equal(isRepeatWorker(9), true);
});

test("REQ-37: availability outranks history, because it is the thing the resident needs now", () => {
  // A saved worker who is not taking work today is the one fact that changes what the resident can do.
  assert.equal(
    savedWorkerLabel({ hireCount: 5, availableNow: false, verified: true }),
    "Not available today"
  );
  assert.equal(
    savedWorkerLabel({ hireCount: 5, availableNow: true, verified: true }),
    "You have hired them more than once"
  );
  assert.equal(
    savedWorkerLabel({ hireCount: 1, availableNow: true, verified: true }),
    "You have hired them before"
  );
  assert.equal(savedWorkerLabel({ hireCount: 0, availableNow: true, verified: true }), "Saved");
  // Verification is a precondition, so it outranks everything.
  assert.equal(
    savedWorkerLabel({ hireCount: 5, availableNow: true, verified: false }),
    "Not verified"
  );
});

test("REQ-37: the saved list puts bookable repeat workers at the top", () => {
  const rows = [
    { name: "unavailable-repeat", hireCount: 3, availableNow: false, savedAt: 100 },
    { name: "available-once", hireCount: 1, availableNow: true, savedAt: 200 },
    { name: "available-repeat", hireCount: 2, availableNow: true, savedAt: 50 },
    { name: "available-new", hireCount: 0, availableNow: true, savedAt: 300 },
  ];
  const sorted = sortSavedWorkers(rows).map((r) => r.name);
  assert.equal(sorted[0], "available-repeat", "bookable and repeat comes first");
  assert.equal(sorted[3], "unavailable-repeat", "someone who cannot work today comes last");
  // Ties on rank are broken by most recently saved.
  assert.deepEqual(sorted.slice(1, 3), ["available-new", "available-once"]);
});

test("REQ-37: the labels never claim a rating or a ranking", () => {
  // The brief forbids unfair rankings. "Repeat client" is a fact about the resident's own history; a
  // league table of how many people keep you would be a ranking.
  for (const hireCount of [0, 1, 2, 9]) {
    for (const availableNow of [true, false]) {
      const label = savedWorkerLabel({ hireCount, availableNow, verified: true });
      assert.doesNotMatch(label, /\b(top|best|rank|score|elite|preferred)\b/i, label);
    }
  }
});
