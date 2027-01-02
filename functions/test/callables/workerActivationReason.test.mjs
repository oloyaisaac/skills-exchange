/**
 * AUDIT-R24 (completed): a worker's activation decision must say WHY.
 *
 * `setWorkerActivationStatus` is the gate on a worker's job alerts, which are their income. It recorded
 * `reason: data?.reason` while `CallableContracts.kt` declared no `reason` field, so `payload()` dropped
 * whatever the operator typed and every audit row recorded no reason at all. The review found it by
 * comparing the callable against the contract; nothing in the test suite could, because every test here
 * built its payload as a plain object and supplied the field the client was forbidden to send.
 *
 * So these tests do two things the older ones could not:
 *
 *   1. They assert the reason is REQUIRED and refuse to reach the write without one.
 *   2. They assert what actually lands in `admin_audit` -- actor, target, action and the sanitised
 *      reason -- rather than only that `success: true` came back.
 *
 * The rule is enforced twice on purpose: the callable refuses before it writes, and
 * `buildAdminAuditRecord` refuses at the funnel every administrative decision passes through. A rule
 * with only a front door is not a rule; a later caller of `recordAdminDecision` would walk straight
 * past it.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { buildAdminAuditRecord, sanitizeReason, REASON_MIN_LENGTH, REASON_MAX_LENGTH } from "../../lib/admin.js";
import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";
import { buildEnforcementState } from "../../lib/enforcement.js";

const ADMIN = { auth: { uid: "admin_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "admin_1" } } };
const VERIFIER = { auth: { uid: "verifier_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "verifier_1", adminRoles: ["verification_officer"] } } };
const SAFETY = { auth: { uid: "safety_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "safety_1", adminRoles: ["safety_officer"] } } };
const SUPPORT = { auth: { uid: "support_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "support_1", adminRoles: ["support_officer"] } } };
const NOBODY = { auth: { uid: "random_1", token: { uid: "random_1" } } };

const WORKER = "worker_1";
const GOOD_REASON = "chargeback reported by two residents";

/** A worker whose KYC and training are complete, so activation is allowed on the merits. */
function seeded(isActivated = false) {
  return {
    worker_kyc: { [WORKER]: { status: "APPROVED" } },
    worker_training: { [WORKER]: { status: "COMPLETED" } },
    providers: { [WORKER]: { isActivated, userId: WORKER } },
    users: { [WORKER]: { role: "worker" } },
    [`users/${WORKER}/enforcement`]: { current: buildEnforcementState([], WORKER, 1) },
  };
}

/** The same fixture with one collection replaced, for the precondition tests. */
function seededWith(overrides) {
  return { ...seeded(false), ...overrides };
}

function withBackend(seed = seeded()) {
  const fake = new FakeFirestore(seed);
  return { fake, load: () => loadBackendWithFakeFirestore(fake) };
}

function auditRows(fake) {
  return [...fake.rows("admin_audit").values()];
}

async function refusal(promise) {
  try {
    await promise;
  } catch (error) {
    return errorCodeAndDetails(error);
  }
  assert.fail("the callable resolved; it must have refused");
}

// ---------------------------------------------------------------------------------------------------
// Sanitising the reason
// ---------------------------------------------------------------------------------------------------

test("sanitizeReason collapses whitespace so padding cannot inflate a reason", () => {
  assert.equal(sanitizeReason("  safety   hold  "), "safety hold");
  assert.equal(sanitizeReason("line one\nline two"), "line one line two");
  assert.equal(sanitizeReason("tabs\tand\r\nnewlines"), "tabs and newlines");
});

test("sanitizeReason strips control and format characters that would corrupt an audit line", () => {
  // A terminal escape sequence in an audit row is a way to make it render as something it is not.
  assert.equal(sanitizeReason("suspend\u001b[31mnow"), "suspend [31mnow");
  // A NUL or a zero-width joiner survives JSON round-tripping badly and carries no meaning.
  assert.equal(sanitizeReason("safety\u0000hold"), "safety hold");
  assert.equal(sanitizeReason("safety\u200dhold"), "safetyhold");
});

test("sanitizeReason bounds the stored value without splitting a character", () => {
  const long = "x".repeat(REASON_MAX_LENGTH + 500);
  assert.equal(sanitizeReason(long).length, REASON_MAX_LENGTH);
  // Cut at the bound, then step back one place if that split a surrogate pair -- a lone half of an
  // emoji is not valid on its own and does not round-trip cleanly through JSON.
  const emoji = "a".repeat(REASON_MAX_LENGTH - 1) + "😀";
  const cut = sanitizeReason(emoji);
  assert.ok(cut.length <= REASON_MAX_LENGTH);
  assert.equal(cut, cut.replace(/[\uD800-\uDBFF]$/, ""), "must not end on a high surrogate");
});

test("sanitizeReason treats anything that is not a non-empty string as no reason", () => {
  for (const value of [undefined, null, "", "   ", 42, {}, [], "\u0000\u0001"]) {
    assert.equal(sanitizeReason(value), "", JSON.stringify(value));
  }
});

// ---------------------------------------------------------------------------------------------------
// The rule at the funnel: buildAdminAuditRecord
// ---------------------------------------------------------------------------------------------------

test("the audit builder refuses an activation or suspension with no stated reason", () => {
  for (const action of ["WORKER_ACTIVATE", "WORKER_SUSPEND"]) {
    assert.throws(
      () => buildAdminAuditRecord({ action, targetUid: "uid_123456", actor: "op_1" }, 42),
      /requires a stated reason/,
      `${action} must not be recordable without a reason`
    );
    // Whitespace is not a reason, and neither is a reason shorter than the minimum.
    assert.throws(
      () => buildAdminAuditRecord({ action, targetUid: "uid_123456", actor: "op_1", reason: "   " }, 42),
      /requires a stated reason/,
      `${action} must not accept whitespace as a reason`
    );
    assert.throws(
      () => buildAdminAuditRecord({ action, targetUid: "uid_123456", actor: "op_1", reason: "x" }, 42),
      /requires a stated reason/,
      `${action} must not accept a one-character reason`
    );
  }
});

test("the audit builder still accepts every other action without a reason", () => {
  // The rule is deliberately narrow. Requiring a reason everywhere would push call sites to pad in a
  // placeholder, and an audit trail full of placeholder text is worse than an honest absence.
  for (const action of ["KYC_APPROVE", "DISPUTE_RESOLVE", "REFUND", "REVIEW_MODERATION"]) {
    const record = buildAdminAuditRecord({ action, targetUid: "uid_123456", actor: "op_1" }, 42);
    assert.equal(record.action, action);
    assert.equal(record.reason, undefined);
  }
});

test("a stored reason is the sanitised value, not the raw client string", () => {
  const record = buildAdminAuditRecord(
    { action: "WORKER_SUSPEND", targetUid: "uid_123456", actor: "op_1", reason: "  safety\nhold  " },
    42
  );
  assert.equal(record.reason, "safety hold");
});

// ---------------------------------------------------------------------------------------------------
// End to end through the callable
// ---------------------------------------------------------------------------------------------------

test("a suspension with a valid reason is recorded with actor, target, action and reason", async () => {
  const { fake, load } = withBackend(seeded(true));
  const { lib } = await load();

  const result = await lib.setWorkerActivationStatus.run(
    { userId: WORKER, activate: false, reason: GOOD_REASON },
    SAFETY
  );
  assert.equal(result.success, true);

  const rows = auditRows(fake);
  assert.equal(rows.length, 1, "exactly one audit row");
  assert.deepEqual(
    { action: rows[0].action, targetUid: rows[0].targetUid, actor: rows[0].actor, reason: rows[0].reason },
    { action: "WORKER_SUSPEND", targetUid: WORKER, actor: "safety_1", reason: GOOD_REASON },
    "the row must name who decided, about whom, what they did, and why"
  );
  // The state change and the record agree.
  assert.equal(fake.rows("providers").get(WORKER).isActivated, false);
  assert.deepEqual(rows[0].before, { isActivated: true });
  assert.deepEqual(rows[0].after, { isActivated: false });
});

test("an activation with a valid reason is recorded the same way", async () => {
  const { fake, load } = withBackend(seeded(false));
  const { lib } = await load();

  await lib.setWorkerActivationStatus.run(
    { userId: WORKER, activate: true, reason: "KYC approved and training completed" },
    VERIFIER
  );

  const [row] = auditRows(fake);
  assert.equal(row.action, "WORKER_ACTIVATE");
  assert.equal(row.actor, "verifier_1");
  assert.equal(row.targetUid, WORKER);
  assert.equal(row.reason, "KYC approved and training completed");
  assert.equal(fake.rows("providers").get(WORKER).isActivated, true);
});

test("a missing reason is refused, and NOTHING is written", async () => {
  // The refusal happens before the write, so there is no decision to compensate and no state to
  // restore. This is checked on the data, not just on the error code.
  for (const activate of [true, false]) {
    const { fake, load } = withBackend(seeded(!activate));
    const { lib } = await load();

    const refused = await refusal(lib.setWorkerActivationStatus.run({ userId: WORKER, activate }, ADMIN));
    assert.equal(refused.code, "invalid-argument");
    assert.match(refused.message, /reason is required/i);

    assert.equal(fake.writes.filter((w) => w.collection === "admin_audit").length, 0, "no audit row");
    assert.equal(
      fake.rows("providers").get(WORKER).isActivated,
      !activate,
      "the activation flag must be untouched"
    );
    assert.equal(fake.writes.filter((w) => w.collection === "notifications").length, 0, "no notification");
  }
});

test("an invalid reason is refused: too short, whitespace only, or not a string", async () => {
  const bad = ["", "   ", "x", "abcd", 42, null, {}, ["safety hold"]];
  for (const reason of bad) {
    const { fake, load } = withBackend(seeded(false));
    const { lib } = await load();

    const refused = await refusal(
      lib.setWorkerActivationStatus.run({ userId: WORKER, activate: true, reason }, ADMIN)
    );
    assert.equal(refused.code, "invalid-argument", `reason ${JSON.stringify(reason)} must be refused`);
    assert.equal(fake.rows("providers").get(WORKER).isActivated, false);
    assert.equal(fake.writes.filter((w) => w.collection === "admin_audit").length, 0);
  }
});

test(`a reason of exactly ${REASON_MIN_LENGTH} characters is the boundary and is accepted`, async () => {
  const { load } = withBackend(seeded(false));
  const { lib } = await load();
  const boundary = "a".repeat(REASON_MIN_LENGTH);
  const result = await lib.setWorkerActivationStatus.run(
    { userId: WORKER, activate: true, reason: boundary },
    ADMIN
  );
  assert.equal(result.success, true, "the minimum must be inclusive, or the client rule and server rule disagree");

  const oneShort = await refusal(
    lib.setWorkerActivationStatus.run(
      { userId: WORKER === "worker_1" ? "worker_2" : WORKER, activate: true, reason: "a".repeat(REASON_MIN_LENGTH - 1) },
      ADMIN
    )
  );
  assert.equal(oneShort.code, "invalid-argument");
});

test("the stored reason is the sanitised value, not what the client sent", async () => {
  const { fake, load } = withBackend(seeded(true));
  const { lib } = await load();

  await lib.setWorkerActivationStatus.run(
    { userId: WORKER, activate: false, reason: "  safety\u001b[31m\nhold  " },
    SAFETY
  );

  const [row] = auditRows(fake);
  assert.equal(row.reason, "safety [31m hold", "control characters and padding must not reach storage");
});

test("a reason longer than the bound is truncated, not rejected", async () => {
  const { fake, load } = withBackend(seeded(true));
  const { lib } = await load();

  await lib.setWorkerActivationStatus.run(
    { userId: WORKER, activate: false, reason: "z".repeat(REASON_MAX_LENGTH * 3) },
    SAFETY
  );

  const [row] = auditRows(fake);
  assert.equal(row.reason.length, REASON_MAX_LENGTH, "a runaway client cannot write an unbounded field");
});

// ---------------------------------------------------------------------------------------------------
// Authorization is unchanged by the new rule
// ---------------------------------------------------------------------------------------------------

test("an operator without the capability cannot change activation status, WITH or WITHOUT a reason", async () => {
  // Supplying a valid reason must not become a way around the capability gate. Checked in both
  // directions of the asymmetry, because the two powers are separate on purpose.
  for (const [context, activate] of [
    [SAFETY, true],
    [VERIFIER, false],
    [SUPPORT, true],
    [SUPPORT, false],
  ]) {
    const { fake, load } = withBackend(seeded(activate));
    const { lib } = await load();

    const refused = await refusal(
      lib.setWorkerActivationStatus.run(
        { userId: WORKER, activate, reason: "a perfectly good and generous reason" },
        context
      )
    );
    assert.equal(refused.code, "permission-denied", `${context.auth.uid} must be refused for activate=${activate}`);
    assert.equal(fake.rows("providers").get(WORKER).isActivated, activate, "the flag must be untouched");
    assert.equal(fake.writes.filter((w) => w.collection === "admin_audit").length, 0, "no audit row");
  }
});

test("an unauthenticated caller cannot change activation status", async () => {
  const { fake, load } = withBackend(seeded(false));
  const { lib } = await load();
  const refused = await refusal(
    lib.setWorkerActivationStatus.run({ userId: WORKER, activate: true, reason: GOOD_REASON }, NOBODY)
  );
  assert.equal(refused.code, "permission-denied");
  assert.equal(fake.rows("providers").get(WORKER).isActivated, false);
});

// ---------------------------------------------------------------------------------------------------
// Existing behaviour is preserved
// ---------------------------------------------------------------------------------------------------

test("the KYC and training gates still refuse an activation that has not earned it", async () => {
  // The reason rule must not have displaced the substantive preconditions.
  for (const seed of [
    seededWith({ worker_kyc: { [WORKER]: { status: "PENDING" } } }),
    seededWith({ worker_training: { [WORKER]: { status: "NOT_STARTED" } } }),
  ]) {
    const { fake, load } = withBackend(seed);
    const { lib } = await load();
    const refused = await refusal(
      lib.setWorkerActivationStatus.run({ userId: WORKER, activate: true, reason: GOOD_REASON }, VERIFIER)
    );
    assert.equal(refused.code, "failed-precondition");
    assert.equal(fake.writes.filter((w) => w.collection === "admin_audit").length, 0, "a refused activation records nothing");
  }
});

test("a malformed request is still an argument error even with no reason", async () => {
  // The reason check did not displace the shape check, and a caller debugging a client bug is still
  // told about the shape first.
  const { load } = withBackend();
  const { lib } = await load();
  const refused = await refusal(lib.setWorkerActivationStatus.run({ userId: WORKER, activate: "yes" }, ADMIN));
  assert.equal(refused.code, "invalid-argument");
  assert.match(refused.message, /Missing required parameters/);
});

test("a recorded decision notifies the worker and advances the shared activation fence", async () => {
  const { fake, load } = withBackend(seeded(true));
  const { lib } = await load();
  await lib.setWorkerActivationStatus.run({ userId: WORKER, activate: false, reason: GOOD_REASON }, SAFETY);
  const notes = [...fake.rows("notifications").values()];
  assert.ok(notes.some((n) => n.type === "SUSPENDED"), "the notification path is unchanged by the reason rule");
  assert.equal(fake.rows("enforcement_fences").get(WORKER).revision, 1,
    "the explicit suspension and its activation fence commit atomically");
});

test("a suspension raised by dispute resolution is recorded and advances the activation fence", async () => {
  // `resolveDispute` is the OTHER writer of WORKER_SUSPEND. The dispute and a stated rationale are the
  // evidence here; this test exercises the live writer rather than conditionally accepting policy refusal.
  const fake = new FakeFirestore({
    ...seeded(false),
    disputes: {
      dispute_1: {
        reportedBy: "resident_1",
        reportedUserId: WORKER,
        status: "OPEN",
        evidence: [
          { evidenceRef: "e1", uploadedBy: "resident_1", uploadedAt: 1, kind: "image", bytes: 2048, contentHash: "a".repeat(64) },
        ],
      },
    },
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const result = await lib.resolveDispute.run(
    {
      disputeId: "dispute_1",
      resolution: "RESOLVED",
      resolutionType: "WORKER_SUSPENDED",
      adminNotes: "The submitted evidence supports a worker suspension decision.",
    },
    ADMIN,
  );
  assert.equal(result.success, true);
  assert.equal(fake.rows("providers").get(WORKER).isActivated, false);
  assert.equal(fake.rows("enforcement_fences").get(WORKER).revision, 1,
    "the dispute suspension and its activation fence commit atomically");
  const row = auditRows(fake).find((entry) => entry.action === "WORKER_SUSPEND");
  assert.ok(row, "a suspension through arbitration must still be recorded");
  assert.equal(row.targetUid, WORKER);
  assert.equal(row.reason, "The submitted evidence supports a worker suspension decision.",
    "the audit preserves the operator's stated rationale");
});

test("a dispute suspension fences a concurrent KYC/training activation", async () => {
  const fake = new FakeFirestore({
    ...seeded(false),
    disputes: {
      dispute_1: {
        reportedBy: "resident_1",
        reportedUserId: WORKER,
        status: "OPEN",
        evidence: [
          { evidenceRef: "e1", uploadedBy: "resident_1", uploadedAt: 1, kind: "image", bytes: 2048, contentHash: "a".repeat(64) },
        ],
      },
    },
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const resolve = () => lib.resolveDispute.run({
    disputeId: "dispute_1",
    resolution: "RESOLVED",
    resolutionType: "WORKER_SUSPENDED",
    adminNotes: "The submitted evidence supports a worker suspension decision.",
  }, ADMIN);
  let injected = false;
  const runTransaction = fake.runTransaction.bind(fake);
  fake.runTransaction = callback => runTransaction(async transaction => {
    const result = await callback(transaction);
    if (!injected) {
      injected = true;
      await resolve();
    }
    return result;
  });

  await assert.rejects(
    lib.setWorkerActivationStatus.run(
      { userId: WORKER, activate: true, reason: "KYC and mandatory training were verified for this worker." },
      VERIFIER,
    ),
    error => error.code === "aborted" && /changed by someone else/i.test(error.message),
  );
  assert.equal(injected, true);
  assert.equal(fake.rows("disputes").get("dispute_1").status, "RESOLVED");
  assert.equal(fake.rows("providers").get(WORKER).isActivated, false);
  assert.equal(fake.rows("enforcement_fences").get(WORKER).revision, 1);
  assert.equal(auditRows(fake).filter(row => row.action === "WORKER_ACTIVATE").length, 0,
    "the stale activation cannot commit after dispute-driven suspension");
});
