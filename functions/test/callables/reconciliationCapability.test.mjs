/**
 * REM-097: the reconciliation callables write audit evidence, and there was no capability for that.
 *
 * `openReconciliationCase`, `recordReconciliationEvidenceFingerprint` and `completeAuditReconciliation`
 * all authorised on the flat `admin: true` claim. The obvious capability was `audit.read` — and it is
 * wrong, in a way worth writing down:
 *
 *   `read_only_auditor` holds `audit.read`, and its definition in `adminRoles.ts` is "can read audit
 *   evidence and do nothing else". Gating these three on `audit.read` would have given the read-only
 *   auditor the power to sign off a broken audit chain. The capability existed, matched on the word
 *   "audit", and would have inverted the role's whole purpose.
 *
 * The other candidate was `role.assign` — reserved to `super_admin`, so the *access* would have been
 * right, but the name says a reconciliation is a role change, and the next reader would believe it.
 *
 * So `audit.reconcile` was added: the write side of audit evidence, held by `super_admin` alone. These
 * tests pin both halves — that the roles which may read audit evidence cannot reconcile it, and that
 * the one role which may, can.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const TOKEN = (uid, roles) => ({
  auth: {
    uid,
    token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid, adminRoles: roles, auth_time: Math.floor(Date.now() / 1000) },
  },
});

const SUPER = TOKEN("super_1", ["super_admin"]);
const AUDITOR = TOKEN("auditor_1", ["read_only_auditor"]);
const VERIFIER = TOKEN("verifier_1", ["verification_officer"]);
const SUPPORT = TOKEN("support_1", ["support_officer"]);
/** Pre-migration administrator: fresh auth, no role list. */
const LEGACY = {
  auth: { uid: "legacy_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" }, uid: "legacy_1", auth_time: Math.floor(Date.now() / 1000) } },
};

// `validateNewReconciliationCase` is strict: a UUID-v4 request id, a fixed subject-type vocabulary and
// a fixed reason vocabulary, with no extra keys. The first version of this fixture used a 32-char hex
// id and prose as the reason, and the callable refused it as `invalid-argument` -- the code was right.
const CASE_ID = "7a1f3c2e-9b4d-4a86-8f11-2c3d5e6f7a8b";
const MARKER_ID = "b".repeat(32);
// `validateEvidenceFingerprint` is equally strict: both ids are UUID v4, the source type is one of
// three fixed values, and the digest must be 64 lowercase hex characters.
const EVIDENCE_ID = "1d2e3f4a-5b6c-4d7e-8f90-a1b2c3d4e5f6";

const CASE_REQUEST = {
  requestId: CASE_ID,
  subjectType: "WALLET",
  subjectId: "user_1",
  reason: "UNKNOWN_OUTCOME",
};

function seeded() {
  return {
    admin_audit_reconciliation: {
      [MARKER_ID]: {
        operation: "KYAPPR",
        entityType: "worker_kyc",
        entityId: "worker_1",
        actor: "admin_9",
        failedAt: Date.now() - 86_400_000,
        reconciliationStatus: "PENDING",
        error: "audit write failed",
        // `completeAuditReconciliation` attributes its decision to this uid, so a marker without one
        // cannot be completed -- the callable refuses rather than writing an unattributed completion.
        targetUid: "admin_9",
      },
    },
  };
}

function withBackend() {
  const fake = new FakeFirestore(seeded());
  return { fake, load: () => loadBackendWithFakeFirestore(fake) };
}

async function refusal(promise) {
  try {
    await promise;
  } catch (error) {
    return errorCodeAndDetails(error);
  }
  assert.fail("the callable resolved; it must have refused");
}

test("a read-only auditor cannot open a reconciliation case", async () => {
  // The whole point. `read_only_auditor` holds `audit.read`; if the gate had been `audit.read` this
  // callable would have let the one role defined as read-only write to the audit record.
  const { fake, load } = withBackend();
  const { lib } = await load();
  const refused = await refusal(lib.openReconciliationCase.run(CASE_REQUEST, AUDITOR));
  assert.equal(refused.code, "permission-denied");
  assert.match(refused.message, /audit\.reconcile/);
  assert.deepEqual(fake.writes.filter((w) => w.collection === "reconciliation_cases"), []);
});

test("a read-only auditor cannot record evidence or complete a reconciliation", async () => {
  const { fake, load } = withBackend();
  const { lib } = await load();

  const evidence = await refusal(
    lib.recordReconciliationEvidenceFingerprint.run(
      { caseId: CASE_ID, requestId: EVIDENCE_ID, sourceType: "PROVIDER_RECORD", sha256: "f".repeat(64) },
      AUDITOR
    )
  );
  assert.equal(evidence.code, "permission-denied");
  assert.match(evidence.message, /audit\.reconcile/);

  const completion = await refusal(
    lib.completeAuditReconciliation.run(
      { reconciliationId: MARKER_ID, resolutionNote: "verified against the provider statement" },
      AUDITOR
    )
  );
  assert.equal(completion.code, "permission-denied");
  assert.match(completion.message, /audit\.reconcile/);

  // Fail-before on the data: the marker is still PENDING, so nobody has signed off a broken chain.
  assert.equal(fake.rows("admin_audit_reconciliation").get(MARKER_ID).reconciliationStatus, "PENDING");
});

test("a verification officer and a support officer cannot reconcile either", async () => {
  // Both hold `audit.read`. Neither may write audit evidence.
  const { load } = withBackend();
  const { lib } = await load();
  for (const [label, ctx] of [["verification officer", VERIFIER], ["support officer", SUPPORT]]) {
    const refused = await refusal(lib.openReconciliationCase.run(CASE_REQUEST, ctx));
    assert.equal(refused.code, "permission-denied", `${label} must not open a case`);
  }
});

test("a super_admin can open a case, fingerprint evidence, and complete a marker", async () => {
  // The authorised path end to end, so the gate is not just a wall.
  const { fake, load } = withBackend();
  const { lib } = await load();

  const opened = await lib.openReconciliationCase.run(CASE_REQUEST, SUPER);
  assert.equal(opened.created, true);
  assert.equal(fake.rows("reconciliation_cases").get(CASE_ID).openedBy, "super_1");

  const evidence = await lib.recordReconciliationEvidenceFingerprint.run(
    { caseId: CASE_ID, requestId: EVIDENCE_ID, sourceType: "PROVIDER_RECORD", sha256: "f".repeat(64) },
    SUPER
  );
  assert.equal(evidence.created, true);

  const completed = await lib.completeAuditReconciliation.run(
    { reconciliationId: MARKER_ID, resolutionNote: "matched against the MTN settlement report" },
    SUPER
  );
  assert.equal(completed.success, true);
  assert.equal(fake.rows("admin_audit_reconciliation").get(MARKER_ID).reconciliationStatus, "COMPLETE");
  assert.equal(fake.rows("admin_audit_reconciliation").get(MARKER_ID).completedBy, "super_1");
});

test("the pre-migration admin claim keeps its access to all three", async () => {
  // Deployed administrators carry `admin: true` with no `adminRoles`, which resolves to
  // LEGACY_ADMIN_ROLES -- every capability, including the one added today.
  const { load } = withBackend();
  const { lib } = await load();
  const opened = await lib.openReconciliationCase.run(CASE_REQUEST, LEGACY);
  assert.equal(opened.created, true);
  const completed = await lib.completeAuditReconciliation.run(
    { reconciliationId: MARKER_ID, resolutionNote: "legacy administrator reconciled this marker" },
    LEGACY
  );
  assert.equal(completed.success, true);
});
