/** The subject can discover their own restriction reference and read their appeal status. */
import test from "node:test";
import assert from "node:assert/strict";

import { RATE_POLICIES } from "../../lib/rateLimit.js";
import { buildEnforcementState } from "../../lib/enforcement.js";
import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";

const SUBJECT = { auth: { uid: "subject_1", token: {} } };
const OTHER = { auth: { uid: "other_1", token: {} } };

function activeRecord(targetUid, issuedAt, expiresAt) {
  return {
    targetUid,
    action: "SUSPENSION",
    policyRef: "SAFETY_INCIDENT",
    actorUid: "system:safety-intake",
    issuedAt,
    expiresAt,
    appealable: true,
    revoked: ["post_job", "accept_job", "send_message", "receive_payout", "submit_review"],
  };
}

async function fixture(seed = {}) {
  const records = Object.entries(seed.enforcement_records ?? {}).map(([enforcementRef, data]) => ({ ...data, enforcementRef }));
  const uids = new Set(["subject_1", ...records.map(record => record.targetUid).filter(uid => typeof uid === "string")]);
  const canonicalStates = Object.fromEntries([...uids].map(uid => [
    `users/${uid}/enforcement`,
    { current: buildEnforcementState(records.filter(record => record.targetUid === uid), uid, 1) },
  ]));
  const store = new FakeFirestore({ ...seed, ...canonicalStates });
  const { lib } = await loadBackendWithFakeFirestore(store);
  return { store, getMine: (context = SUBJECT) => lib.getMySafetyRestrictions.run({}, context) };
}

test("a signed-in subject gets only their restrictions and the matching appeal state", async () => {
  assert.deepEqual(RATE_POLICIES.getMySafetyRestrictions, { limit: 30, windowMs: 60_000 });
  const now = Date.now();
  const { store, getMine } = await fixture({
    enforcement_records: {
      "SAFETY-OPEN": activeRecord("subject_1", now - 1_000, now + 60_000),
      "SAFETY-PENDING": activeRecord("subject_1", now - 2_000, now + 60_000),
      "SAFETY-LEGACY-PENDING": activeRecord("subject_1", now - 3_000, now + 60_000),
      "SAFETY-EXPIRED": activeRecord("subject_1", now - 120_000, now - 60_000),
      "SAFETY-OTHER": activeRecord("other_1", now - 1_000, now + 60_000),
    },
    enforcement_appeals: {
      "APL-SAFETY-PENDING": {
        appealRef: "APL-SAFETY-PENDING",
        enforcementRef: "SAFETY-PENDING",
        submittedBy: "subject_1",
        submittedAt: now - 500,
        deadline: now + 28 * 24 * 60 * 60 * 1000,
        outcome: null,
        statement: "Private appellant statement must not be included in this list.",
      },
      "APL-SAFETY-LEGACY-PENDING": {
        appealRef: "APL-SAFETY-LEGACY-PENDING",
        enforcementRef: "SAFETY-LEGACY-PENDING",
        submittedBy: "subject_1",
        submittedAt: now - 600,
        deadline: now + 28 * 24 * 60 * 60 * 1000,
      },
      "APL-SAFETY-EXPIRED": {
        appealRef: "APL-SAFETY-EXPIRED",
        enforcementRef: "SAFETY-EXPIRED",
        submittedBy: "subject_1",
        submittedAt: now - 90_000,
        deadline: now - 30_000,
        outcome: "OVERTURNED",
        rationale: "The report did not identify this account, and the restriction is overturned.",
      },
      "APL-OTHER": {
        appealRef: "APL-OTHER",
        enforcementRef: "SAFETY-OTHER",
        submittedBy: "other_1",
        submittedAt: now - 500,
        deadline: now + 28 * 24 * 60 * 60 * 1000,
        outcome: null,
      },
    },
  });

  const result = await getMine();
  assert.equal(result.count, 4);
  assert.deepEqual(result.rows.map((row) => row.enforcementRef), ["SAFETY-OPEN", "SAFETY-PENDING", "SAFETY-LEGACY-PENDING", "SAFETY-EXPIRED"]);

  const open = result.rows.find((row) => row.enforcementRef === "SAFETY-OPEN");
  assert.equal(open.active, true);
  assert.equal(open.canAppeal, true);
  assert.equal(open.appealStatus, "NOT_SUBMITTED");
  assert.equal(open.appealable, true);

  const pending = result.rows.find((row) => row.enforcementRef === "SAFETY-PENDING");
  assert.equal(pending.active, true);
  assert.equal(pending.canAppeal, false, "a pending case cannot be submitted twice from the UI");
  assert.equal(pending.appealStatus, "PENDING", "legacy and explicit-null outcomes both remain pending");
  assert.equal(pending.appealRef, "APL-SAFETY-PENDING");
  assert.equal(pending.appealRationale, null);
  assert.equal(Object.hasOwn(pending, "statement"), false);

  const legacyPending = result.rows.find((row) => row.enforcementRef === "SAFETY-LEGACY-PENDING");
  assert.equal(legacyPending.appealStatus, "PENDING", "a missing legacy outcome remains pending");

  const expired = result.rows.find((row) => row.enforcementRef === "SAFETY-EXPIRED");
  assert.equal(expired.active, false);
  assert.equal(expired.canAppeal, false);
  assert.equal(expired.appealStatus, "DECIDED");
  assert.equal(expired.appealOutcome, "OVERTURNED");
  assert.match(expired.appealRationale, /overturned/i);
  assert.ok(result.asOf >= now - 5_000);
  assert.deepEqual(store.writes.filter((write) => !["callable_rate_limits"].includes(write.collection)), []);
});

test("an unauthenticated caller cannot discover restrictions or trigger a read", async () => {
  const { store, getMine } = await fixture({
    enforcement_records: { "SAFETY-1": activeRecord("subject_1", Date.now(), Date.now() + 60_000) },
  });

  await assert.rejects(getMine({}), (error) => error.code === "unauthenticated");
  assert.equal(store.reads.length, 0);
  assert.equal(store.writes.length, 0);
});
