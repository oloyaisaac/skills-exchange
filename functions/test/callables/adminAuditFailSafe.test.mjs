/**
 * GAP 5 regression: a mandatory audit write must never fail silently.
 *
 * The defect (in `recordAdminDecision` before this fix): it wrapped `admin_audit.add` in a `try/catch`
 * that only called `console.error`. The callable then returned `{ success: true }`. So an operator could
 * approve a worker's KYC, flip a suspension, or resolve a dispute, the audit row was never written, and
 * nothing in the response said so.
 *
 * Worse than a missing log: the protected write happens BEFORE the audit write in all three callables
 * (`reviewWorkerApplication` kycRef.update, `setWorkerActivationStatus` providerRef.update,
 * `resolveDispute` disputeRef.update), so a swallowed failure left a completed state change with no
 * record of who ordered it.
 *
 * These tests drive the REAL compiled callables (`lib/index.js`), not a reimplementation, so what is
 * under test is the production ordering: authorize -> write -> audit -> respond.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";
import { buildEnforcementState } from "../../lib/enforcement.js";

const ADMIN = { auth: { uid: "admin_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" } } } };
const WORKER = "worker_1";
const AUDIT = "admin_audit";

/** Seeded store covering the preconditions each admin callable checks. */
function seeded(extra = {}) {
  return {
    // The worker exists as a user: `reviewWorkerApplication` refuses a KYC decision about a worker who
    // does not exist (GAP-005 D2), so a fixture without this row is not modelling a real review.
    users: {
      [WORKER]: { role: "worker" },
    },
    [`users/${WORKER}/enforcement`]: { current: buildEnforcementState([], WORKER, 1) },
    worker_kyc: {
      // GAP-008: a KYC record carries the age evidence, because `reviewWorkerApplication` refuses to
      // APPROVE without it. A fixture with no date of birth is not modelling a real review -- it is
      // modelling a submission the app cannot produce, since `submitWorkerKycApplication` now writes
      // both fields. Supplying them here keeps these tests about the audit trail, which is what they
      // are for.
      [WORKER]: {
        status: "PENDING_REVIEW",
        workerId: WORKER,
        dateOfBirth: "1990-04-12",
        adultConfirmed: true,
      },
    },
    worker_training: {
      [WORKER]: { status: "COMPLETED" },
    },
    providers: {
      [WORKER]: { isActivated: false, userId: WORKER },
    },
    disputes: {
      dispute_1: {
        reportedBy: "client_1",
        reportedUserId: WORKER,
        jobId: "job_1",
        status: "OPEN",
      },
    },
    ...extra,
  };
}

/**
 * A store whose `admin_audit` writes fail at the Firestore boundary.
 *
 * This is not a stub of `recordAdminDecision` -- the helper still runs, still builds the record, still
 * calls `add`. Only the database refuses, which is exactly the production failure being defended
 * against (permissions, quota, unavailable backend).
 */
class AuditWriteFails extends FakeFirestore {
  constructor(seed) {
    super(seed);
    this.auditWriteAttempts = 0;
  }

  #fail(path) {
    if (path !== AUDIT) return false;
    this.auditWriteAttempts += 1;
    const error = new Error("9 FAILED_PRECONDITION: admin_audit is unavailable (simulated)");
    error.code = 9;
    throw error;
  }

  collection(path) {
    if (path !== AUDIT) return super.collection(path);
    const store = this;
    return {
      add: async () => store.#fail(path),
      // `recordAdminDecision` stages its write in a transaction, so the refusal has to happen on the
      // document write as well as on `add`, or the test would pass without the write being refused.
      doc: (id) => ({
        id: id ?? "auto_audit",
        set: () => store.#fail(path),
        update: () => store.#fail(path),
      }),
    };
  }
}

const auditRows = (fake) => [...fake.rows(AUDIT).values()];

/**
 * The full text of the function starting at `start`, found by balancing braces from its opening `{`.
 *
 * String slicing on `"\n  }"` is fragile -- the parameter list contains `]` and the body contains
 * dedented literals -- so this counts braces instead.
 */
function balancedFunctionBody(source, start) {
  // The first `{` after the signature opens the *parameter type literal*, not the body
  // (`input: { ... }`). Skip that literal, then take the next opening brace as the body.
  const paramOpen = source.indexOf("{", start);
  assert.ok(paramOpen > -1, "function must have a parameter block");
  let depth = 0;
  let paramClose = -1;
  for (let i = paramOpen; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        paramClose = i;
        break;
      }
    }
  }
  assert.ok(paramClose > -1, "parameter block must close");

  const bodyOpen = source.indexOf("{", paramClose);
  assert.ok(bodyOpen > -1, "function body must have an opening brace");
  depth = 0;
  for (let i = bodyOpen; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(bodyOpen, i + 1);
    }
  }
  throw new Error("unbalanced braces while reading the function body");
}

/** The balanced `{...}` block that begins at `openIndex`. */
function blockFrom(source, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(openIndex, i + 1);
    }
  }
  throw new Error("unbalanced block");
}

/**
 * Whether the line at `index` sits inside a `try` block, judged by brace depth.
 *
 * Walks backwards counting braces; when the depth goes negative we have stepped out of the enclosing
 * block, and the nearest preceding `try {` at that level is the one that would catch the error. This
 * is deliberately conservative: a false positive is reported as a failure so a reviewer looks, rather
 * than a real swallow being missed.
 */
function enclosingTry(lines, index) {
  let depth = 0;
  for (let i = index; i >= 0; i -= 1) {
    const text = lines[i];
    for (let c = text.length - 1; c >= 0; c -= 1) {
      const ch = text[c];
      if (ch === "}") depth += 1;
      else if (ch === "{") {
        depth -= 1;
        if (depth < 0) {
          // Stepped out of the enclosing block; the statement that opened it is above.
          const opener = lines[i].trim();
          if (/\btry$/.test(lines[i].trim()) || /\btry\s*\{/.test(opener)) return i + 1;
          return null;
        }
      }
    }
    if (depth === 0 && /\btry\s*\{/.test(text)) return i + 1;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Test A -- a successful audit write lets the operation proceed and succeed.
// ---------------------------------------------------------------------------

test("A1: KYC approval writes its audit row and returns success", async () => {
  const fake = new FakeFirestore(seeded());
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const result = await lib.reviewWorkerApplication.run(
    { userId: WORKER, decision: "APPROVE", feedback: "documents clear" },
    ADMIN
  );

  assert.equal(result.success, true);
  assert.equal(result.newStatus, "APPROVED");

  const rows = auditRows(fake);
  assert.equal(rows.length, 1, "exactly one audit row");
  assert.equal(rows[0].action, "KYC_APPROVE");
  assert.equal(rows[0].targetUid, WORKER);
  assert.equal(rows[0].actor, "admin_1", "the record names the operator");
  assert.deepEqual(rows[0].before, { status: "PENDING_REVIEW" });
  assert.deepEqual(rows[0].after, { status: "APPROVED" });

  // The protected side effect still happened.
  assert.equal(fake.rows("worker_kyc").get(WORKER).status, "APPROVED");
});

test("A2: worker suspension writes its audit row and returns success", async () => {
  const fake = new FakeFirestore(seeded({ providers: { [WORKER]: { isActivated: true } } }));
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const result = await lib.setWorkerActivationStatus.run(
    { userId: WORKER, activate: false, reason: "repeated no-shows" },
    ADMIN
  );

  assert.equal(result.success, true);
  assert.equal(fake.rows("providers").get(WORKER).isActivated, false);

  const rows = auditRows(fake);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].action, "WORKER_SUSPEND");
  assert.equal(rows[0].actor, "admin_1");
  assert.equal(rows[0].reason, "repeated no-shows");
});

test("A3: dispute resolution writes its audit row and returns success", async () => {
  const fake = new FakeFirestore(seeded());
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const result = await lib.resolveDispute.run(
    {
      disputeId: "dispute_1",
      resolution: "RESOLVED",
      resolutionType: "NO_ACTION",
      adminNotes: "no fault found",
    },
    ADMIN
  );

  assert.equal(result.success, true);
  assert.equal(fake.rows("disputes").get("dispute_1").status, "RESOLVED");

  const rows = auditRows(fake);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].action, "DISPUTE_RESOLVE");
  assert.equal(rows[0].actor, "admin_1");
});

// ---------------------------------------------------------------------------
// Test B -- a failed audit write must fail the operation, not succeed quietly.
// ---------------------------------------------------------------------------

test("B1: a failed audit write fails KYC approval and leaves the protected record untouched", async () => {
  const fake = new AuditWriteFails(seeded());
  const { lib } = await loadBackendWithFakeFirestore(fake);

  let returned;
  const error = await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
    .then((value) => {
      returned = value;
      return null;
    })
    .catch((e) => e);

  assert.ok(error, "the callable must reject when its mandatory audit write fails");
  assert.equal(returned, undefined, "no success value may be returned");
  assert.ok(fake.auditWriteAttempts > 0, "the audit write was actually attempted");

  // The KYC status was not changed, so no un-audited approval exists.
  assert.equal(fake.rows("worker_kyc").get(WORKER).status, "PENDING_REVIEW");
  assert.deepEqual(auditRows(fake), []);
});

test("B2: a failed audit write fails a suspension and leaves the worker activated", async () => {
  const fake = new AuditWriteFails(seeded({ providers: { [WORKER]: { isActivated: true } } }));
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.setWorkerActivationStatus
    .run({ userId: WORKER, activate: false, reason: "x" }, ADMIN)
    .then(() => null)
    .catch((e) => e);

  assert.ok(error, "a suspension must not report success without its audit row");
  assert.equal(fake.rows("providers").get(WORKER).isActivated, true, "the worker is still activated");
});

/**
 * B3 is deliberately weaker than B1 and B2, because the code is.
 *
 * `resolveDispute` writes the dispute, and may submit a refund to the payment provider, before it can
 * know whether the final audit row will be accepted. That side effect cannot be un-done here, and this
 * suite does not pretend otherwise. What must hold is the part that protects the operator: the call
 * FAILS, and it fails with a message saying the decision stands, so it can never read as "nothing
 * happened". Reverting the dispute status in this branch would be worse than the bug -- it would claim
 * a resolution was rolled back when a refund may already be in flight.
 */
test("B3: a failed dispute audit write fails the call and says the decision stands", async () => {
  const fake = new AuditWriteFails(seeded());
  const { lib } = await loadBackendWithFakeFirestore(fake);

  let returned;
  const error = await lib.resolveDispute
    .run({ disputeId: "dispute_1", resolution: "RESOLVED", resolutionType: "NO_ACTION" }, ADMIN)
    .then((value) => {
      returned = value;
      return null;
    })
    .catch((e) => e);

  assert.ok(error, "a dispute resolution must not report success without its audit row");
  assert.equal(returned, undefined, "no success value may be returned");
  assert.match(error.message, /audit/i);
  assert.match(error.message, /stands|not be undone|manually/i, "the operator is told the decision is not reversible");

  // Documented, not fixed: the dispute row is already written. Asserting it pins the limitation so a
  // future transactional rewrite is a deliberate change rather than an accident.
  assert.equal(fake.rows("disputes").get("dispute_1").status, "RESOLVED");
  assert.deepEqual(auditRows(fake), [], "and still no audit row exists");
});

/**
 * B4 is the one case where the decision is UNDONE rather than left standing, and the difference is
 * deliberate.
 *
 * `reviewGuarantorSubmission` was in `KNOWN_UNAUDITED` until GAP-004 was closed: it approved a worker's
 * guarantors, wrote NIN fingerprints and notified the worker with no `admin_audit` row at all. Unlike
 * `resolveDispute`, its forward write happens entirely inside this callable and nothing external has
 * been committed when the audit fails -- no refund is in flight. So the decision CAN be taken back, and
 * a guarantor approval that cannot be attributed is not allowed to stand: it is what unlocks a worker's
 * bidding.
 *
 * The test asserts both halves: the call fails, AND the submission is back at the status it held, so
 * there is no approved-but-unattributed review left behind. It also asserts the failed attempt itself is
 * recorded in `admin_audit_reconciliation` -- an audit that could not be written is the most interesting
 * event in the trail, not the least.
 */
test("B4: a failed audit write rolls the guarantor decision back and records the attempt", async () => {
  const fake = new AuditWriteFails(
    seeded({
      guarantor_submissions: {
        [WORKER]: { status: "PENDING", guarantorCount: 2, reviewFeedback: "" },
      },
    })
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);

  let returned;
  const error = await lib.reviewGuarantorSubmission
    .run({ workerId: WORKER, decision: "APPROVE", ninStatus: "VERIFIED" }, ADMIN)
    .then((value) => {
      returned = value;
      return null;
    })
    .catch((e) => e);

  assert.ok(error, "the callable must reject when its mandatory audit write fails");
  assert.equal(returned, undefined, "no success value may be returned");
  assert.ok(fake.auditWriteAttempts > 0, "the audit write was actually attempted");

  // The decision was taken back: no approved-but-unattributed guarantor review exists.
  const submission = fake.rows("guarantor_submissions").get(WORKER);
  assert.equal(submission.status, "PENDING", "the decision must not stand without its audit row");

  // And the failure is itself on the record.
  const reconciliation = [...fake.rows("admin_audit_reconciliation").values()];
  assert.equal(reconciliation.length, 1, "a mandatory audit that could not be written is recorded");
  assert.equal(reconciliation[0].operation, "GUARANTOR_REVIEW");
  assert.equal(reconciliation[0].entityType, "guarantor_submissions");
  assert.equal(reconciliation[0].entityId, WORKER);

  assert.deepEqual(auditRows(fake), [], "no admin_audit row claims a decision that was undone");
});

// ---------------------------------------------------------------------------
// Test C -- the failure reaches the caller as a safe, structured error.
// ---------------------------------------------------------------------------

test("C1: an audit failure surfaces as an HttpsError with a safe code, not a raw crash", async () => {
  const fake = new AuditWriteFails(seeded());
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
    .catch((e) => e);

  const { code, message, details } = errorCodeAndDetails(error);
  assert.equal(code, "internal", "a client-safe code, not an unhandled rejection");
  assert.match(message, /audit/i);
  // No stack trace, no Firestore internals, no simulated precondition text.
  assert.doesNotMatch(message, /FAILED_PRECONDITION|firestore|at \w+ \(/i);
  assert.equal(details, undefined, "no internal details are forwarded to the client");
});

// ---------------------------------------------------------------------------
// Test C2/C3 -- no call site swallows, and the helper itself no longer swallows.
// ---------------------------------------------------------------------------

test("C2: no production caller catches a mandatory audit failure", () => {
  const source = readFileSync(new URL("../../src/index.ts", import.meta.url), "utf8");
  const callLines = source
    .split("\n")
    .map((line, index) => ({ line: line.trim(), number: index + 1 }))
    .filter((entry) => entry.line.startsWith("await recordAdminDecision(") ||
      entry.line.startsWith("const auditId = await recordAdminDecision("));

  // Re-verified after MSG-017 (secret mounting fixes and the corrected credential comment), +4 uniform
  // -- again a comment block above every call site, adding no call site.
  // Re-verified after the credential-location comment was added above the `defineSecret` declarations
  // (+20, uniform; it sits above every audited call site and adds no call site).
  // Re-verified after MSG-016 added `jobAlertMessageId` to the `notificationPolicy` import block
  // (+1, uniform; the call site it replaced is far below every audited site).
  // Re-verified after MSG-014 added `isBatchFatal` to the `smsProvider` import block (+1, uniform;
  // the loop change is far below every call site). Same property as every round before it.
  // Re-verified after `balanceAlertDecision`/`balanceAlertId` were added to the `messaging/service`
  // import block (+2, again a uniform shift above every call site; the wallet monitor itself is
  // defined far below them and added nothing). Same property as every round before it.
  // Re-verified after the UgaText Verify branch was added to `sendOtp` and `verifyOtp` (+40, again a
  // uniform shift). Earlier: twice more. First after `sendSmsAlert` moved onto the provider seam (+95, all inside
  // that function, above the first call site), then after the routing decisions were extracted into
  // `messaging/alertRouting.ts` (+2 net: the import block grew and the two inline switches it replaced
  // went with it). In both rounds **every one of the five shifted by the same amount**, which is the
  // property worth recording -- an equal delta means no call site was added, removed or reordered, and
  // the pin is only how this test finds them. Each was then walked with `enclosingTry` and returned
  // null, which is what the test exists to prove.
  // Re-verified after MSG-029 removed three now-dead imports from `index.ts` (`loadSmsConfig`,
  // `createSmsSender`, `SmsProviderError`) and replaced the import line with a three-line comment
  // explaining why the call sites moved into `messaging/ugatextProvider.ts`. +2, uniform again, and
  // each of the five was walked with `enclosingTry`: every one still re-throws through
  // `adminAuditUnavailable` (or re-throws an existing HttpsError verbatim). No call site added,
  // removed or reordered.
  // Re-verified after MSG-018 added `failureDisposition` to the `messaging/queue` import block (+7,
  // again a uniform shift above every call site; the sweep change is far below all five). Equal delta
  // on all five, so no audited call site was added, removed or reordered.
  // Re-verified after MSG-019 widened the `matching/dispatch` import block to name
  // `maxWorkersPerJobFromEnv` (+5, uniform again; the env reader is above every call site).
  // Re-verified after MSG-020 added the comment blocks above `onJobCreated` and
  // `onSosIncidentCreated` (+17, uniform again; both triggers sit above every audited call site).
  // Re-verified after MSG-022 added `buildClosedNotice`/`planAttemptClosing` to the
  // `matching/opportunity` import block and the `notifyAttemptExpired` port (+1, uniform again; both
  // sit above every audited call site). Equal delta on all five, so no call site was added or moved.
  // Re-verified after MSG-024 added the `messaging/batching` import (+1, uniform again; the import
  // block is above every audited call site). Equal delta on all five, so nothing was reordered.
  // Re-verified after MSG-028/029 rewrote `sendSmsAlert` onto `sendOne` and added the configuration
  // assessment (+127 total across the two passes: +119 when the function was rewritten, then +8 when
  // the parameter block and alert-limit constant were added -- uniform every time, and `sendSmsAlert`
  // sits above every audited call site). Equal delta on all five, so no audited call site was added,
  // removed or reordered; and each was walked with `enclosingTry` and still returned null, which is the
  // property this test exists to prove.
  // Re-verified after REM-027 added the cancelJob callable (+179, uniform on all five -- the callable
  // and its doc comment sit above the first audited site, so no call site moved).
  // Re-verified before that after the disputes queue gained a sensitive-read audit (+72, uniform: the
  // `recordSensitiveRead` helper, which sits above the first audited call site, and no call site moved).
  // Re-verified before that after REM-032's sweep gained pagination (+36, uniform on all five). The first version
  // of that sweep used a single `.limit(500)`, which silently ignored every funded job past the limit
  // in an unspecified order; the fix walks a `__name__` cursor and reports truncation. All of it sits
  // above the first audited call site, which is why the deltas are equal and no call site moved.
  // Re-verified before that after REM-032 added the stuck-escrow monitor (+103: the `escrowAlerting` import line
  // and the `monitorStuckEscrow` function, both above every audited call site). Equal delta on all
  // five again -- 103 on every one -- so no audited call site was added, removed or reordered, and
  // each was walked with `enclosingTry` and still returned null. The monitor writes to
  // `sms_admin_alerts` and never records an admin decision, so it has no audited call site of its own.
  // This used to pin the five absolute LINE NUMBERS, which meant re-pinning after every change that
  // added a line above them -- it was re-pinned six times, once for a single comment. A number is not
  // the property under test: what matters is that there are exactly five audited call sites and that
  // NONE of them sits in a swallowing try/catch, which the loop below checks for every site it finds
  // wherever it now lives. Pinning the count still forces a re-read when a call site is ADDED (the thing
  // the line pin was for), without failing on unrelated insertions.
  // 7 since INCIDENT-01 added the WORKER_SUSPEND record for a safety freeze. It is written after the
  // activation write and rethrows ("the freeze stands"), so it propagates like the rest. REVIEW-MOD
  // added the sixth on the same terms.
  // 9 since GAP-004 audited `refundEscrow`. That site is the SECOND deliberate exception and the
  // stronger reason: by the time its audit can fail, MTN already holds the refund request, so there is
  // nothing to roll back. It records the failed attempt and rethrows, saying the refund stands.
  // 8 since GAP-004 closed `reviewGuarantorSubmission`. That site is the first deliberate exception to the
  // rule below, and it is a stronger guarantee rather than a weaker one: it cannot let the failure
  // escape, because it has to UNDO the decision first. A guarantor review that cannot be attributed must
  // not stand -- it is what unlocks a worker's bidding -- so the catch compensates and then throws
  // `AUDIT_WRITE_FAILED`. The compensation is asserted by name below, so this stays a checked exemption
  // rather than a hole.
  // 11 since INT-012 added `decideDataCorrection`, which has TWO audited sites -- an approval and a
  // rejection. Both are walked with `enclosingTry` above and both return null: each call sits directly
  // inside a `db.runTransaction` callback with no surrounding try, so a throw aborts the transaction and
  // propagates to the caller. That is the property this test exists to check, and for these two it is
  // also the correct behaviour -- a correction that cannot be attributed must not commit, because the
  // field being rewritten is what proves who someone is.
  // 12 since T43 added `triageBugReports`. Its audit call sits directly inside a `db.runTransaction`
  // callback beside the status write, so a throw aborts BOTH -- a report cannot be marked FIXED without
  // the record of who marked it, and a ledger row cannot exist for a change that did not happen.
  assert.equal(
    callLines.length,
    // REM-121 originally added three post-mutation `recordAdminDecision` sites for appeals. GAP-015 now
    // uses `commitDisputeAppealTransition`, which stages the dispute mutation and validated admin audit
    // record in one Firestore transaction; those three non-atomic call sites were removed. The dedicated
    // transaction-flow tests pin the new atomic audit path.
    //
    // 17 since Requirement 50 added `decideDataAccessRequest`, which has TWO: VERIFY and REFUSE. Both sit
    // directly in the callable body with no surrounding try, so a failure to attribute propagates, and the
    // status write in the SAME branch is a separate awaited call -- meaning a throw from the audit leaves
    // the request's status already moved. That ordering is deliberate and matches `dataCorrection`: the
    // status write is the thing being attributed, so the record of who did it must be attempted after it
    // and its failure must not be swallowed. Re-walked with `enclosingTry`; both returned null.
    // 18 since Requirement 48 added `decideSafetyAppeal`, which records the operator's decision on an appeal
    // against a safety restriction. It stages the appeal update, any enforcement expiry, and the operator
    // audit in one caller-owned Firestore transaction. The call sits directly in that transaction callback
    // with no surrounding try, so an audit failure aborts the decision and restriction update as well.
    // Re-walked with `enclosingTry`; returned null.
    //
    // 20 since Requirement 49 added `publishAnnouncement` and `withdrawAnnouncement`. Both audit AFTER
    // their mutation and neither sits in a try: the publish's only try wraps the FCM send (a push failure
    // must not lose the record), and the audit call is outside it, so a failure to attribute propagates
    // and the operator is told the publication could not be recorded. Same for the withdrawal. Both were
    // walked with `enclosingTry` and returned null.
    //
    // 22 since Item C added `enterMaintenanceMode` and `exitMaintenanceMode`. Both audit AFTER their write
    // and neither sits in a try: in both, the only try in the callable wraps `requireCapability` (which
    // records a DENIED read and rethrows), and the audit call is outside it -- so a failure to attribute
    // propagates and the operator is told the switch could not be recorded. Both walked with
    // `enclosingTry` and returned null.
    //
    // 23 since Scenario 3 added `reportWorkerIncapacity`. THE FIRST VERSION WAS A SWALLOWING CATCH, and this
    // test caught it: the audit was in a `try` that logged and continued, because the report and the freeze
    // had already been written and a failure to audit "must not turn a recorded emergency into an
    // exception". That reasoning was wrong in a way worth recording -- raising an incapacity report FREEZES
    // a resident's escrow, and a freeze nobody can attribute is exactly the defect this file exists for.
    //
    // The fix is stronger than letting the failure escape: the report, the job freeze and the audit row are
    // now staged in ONE transaction the caller owns, so all three commit together or none does. There is no
    // state in which the money is held and the reason is missing, and no state in which the audit claims a
    // freeze that did not happen. Walked with `enclosingTry`: the call sits inside a `runTransaction`
    // callback with no surrounding try, so it returned null -- a throw aborts the transaction.
    // 24 since Scenario 8 added `reportSupportImpersonation`. It sits directly in the callable body with no
    // surrounding try, so a failure to attribute propagates and the person is told the report could not be
    // filed -- which is the right outcome: a report about a claimed member of staff that nobody can be shown
    // to have filed is not a record, and the alternative (log-and-continue) is the defect this file exists
    // for. Walked with `enclosingTry`: returned null.
    // 25 since SAFETY-014 added `decideAccountRecovery`. It is a STANDS site, not a ROLLBACK one: the
    // grant is committed before the audit is attempted, and the refusal itself is also ledgered. The
    // first version used `.catch(() => undefined)` -- a swallow -- and THIS test caught it. Now the
    // catch records the attempt via `recordAuditReconciliation` and throws `AUDIT_WRITE_FAILED` saying
      // +1 for GAP-010: `reviewTradeLicence` writes TRADE_LICENCE_DECIDE. Re-verified that it
      // PROPAGATES -- there is no try/catch around it, so a failed audit write fails the decision
      // rather than approving a licence on the strength of an unrecorded act.
    // the grant stands. Walked with `enclosingTry`; the exemption is checked by compensation marker.
    // Current follow-up: recovery now commits status, RECOVERY_DECIDE, the audit receipt, and the
    // sensitive-read chain together. The historical STANDS/marker description above is superseded;
    // this call is assigned to auditId and a failed transaction leaves the request undecided.
      // FULL-042/043 adds preparation and explicit acknowledgement inside the request transaction.
      // Both propagate; subjectExportFlow injects each audit commit failure and proves rollback/retry.
      28, // GAP-015 replaced its three post-mutation sites with one transaction-bound helper; REM-132 adds its transaction-bound ticket audit.
    `expected 28 audited call sites, found ${callLines.length} at lines ${callLines.map((e) => e.number).join(", ")}: ` +
      "re-verify each new one propagates rather than assuming"
  );

  for (const { line, number } of callLines) {
    assert.match(line, /^(?:const auditId = )?await recordAdminDecision\(\{$/, `line ${number} must await the audit write`);
  }

  // The failure must be able to escape. Walk each call site outwards to the enclosing callable and
  // confirm the call is not inside a `try` whose `catch` continues without rethrowing.
  const lines = source.split("\n");
  for (const { number } of callLines) {
    const enclosing = enclosingTry(lines, number - 1);
    if (enclosing === null) continue;
    // The one exempt site: `reviewGuarantorSubmission` audits after a conditional write so it can put
    // that write back. Checked by looking for the compensation, not by exempting a line number.
    const block = lines.slice(number - 1, number + 40).join("\n");
    // Two admissible shapes, both of which rethrow, so neither can let the failure vanish:
    //   ROLLBACK   -- undo the decision, record the attempt, then throw.
    //   STANDS     -- the effect is already external and cannot be undone; record the attempt and throw
    //                 with a message that says the effect stands. Claiming a rollback here would be the
    //                 worse bug, so the test requires the message to say so.
    const recordsAttempt = block.includes("recordAuditReconciliation(");
    const throwsAuditFailure = block.includes('"AUDIT_WRITE_FAILED"');
    const rollsBack = block.includes("restoreIfUnchanged(");
    const saysEffectStands = /\bstands\b/i.test(block);
    // FULL-055: a checked atomic grant/audit commit needs no later compensation. It must persist
    // uncertainty, label the missing commit response honestly and rethrow a tagged error.
    const atomicActivation = block.includes('after: { isActivated: true }, transaction') &&
      block.includes('auditStatus: "UNCONFIRMED"') && block.includes('compensation: "not_required"') &&
      block.includes('reason: "ACTIVATION_COMMIT_UNCONFIRMED"');
    assert.ok(
      recordsAttempt && ((throwsAuditFailure && (rollsBack || saysEffectStands)) || atomicActivation),
      `the audit write at line ${number} sits inside a try/catch and neither undoes the decision nor ` +
        `says the decision stands. Either let the failure escape, or record the attempt and tell the ` +
        `operator what is true — a swallowed audit failure is the defect this test exists for.`
    );
  }
});

test("C3: the helper converts a write failure into a rejection, never a silent return", () => {
  const source = readFileSync(new URL("../../src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("async function recordAdminDecision(");
  assert.ok(start > -1, "recordAdminDecision must exist");
  const body = balancedFunctionBody(source, start);

  assert.match(body, /admin_audit/, "it must still write the audit record");

  // A catch is allowed ONLY if it rethrows. The original defect was a catch that logged and returned
  // normally, so every catch here must end in a `throw`.
  const catches = [...body.matchAll(/\bcatch\s*(?:\([^)]*\))?\s*\{/g)];
  assert.ok(catches.length > 0, "the write is expected to be guarded");
  for (const match of catches) {
    const block = blockFrom(body, match.index + match[0].length - 1);
    assert.match(block, /\bthrow\b/, `a catch block in recordAdminDecision does not rethrow: ${block.trim()}`);
  }

  // The failure must leave as an HttpsError built by `adminAuditUnavailable`, which both logs the
  // detail server-side and returns a client-safe message.
  assert.match(body, /throw adminAuditUnavailable\(/, "the failure must be rethrown as a client-safe error");
});

// ---------------------------------------------------------------------------
// Test D -- authorization and unrelated error handling are untouched.
//
// The fix touches the audit path only. These tests pin that a non-admin is still refused BEFORE any
// write, and that validation refusals still behave as they did, so the change cannot have widened
// access or swallowed a different kind of error while it was making one propagate.
// ---------------------------------------------------------------------------

const NOT_ADMIN = { auth: { uid: "user_1", token: { admin: false } } };
const ANONYMOUS = { auth: undefined };

test("D1: a non-admin is refused and writes nothing, including no audit row", async () => {
  for (const decision of [
    ["reviewWorkerApplication", { userId: WORKER, decision: "APPROVE" }],
    ["setWorkerActivationStatus", { userId: WORKER, activate: false, reason: "safety hold" }],
    ["resolveDispute", { disputeId: "dispute_1", resolution: "RESOLVED" }],
  ]) {
    const [name, payload] = decision;
    const fake = new FakeFirestore(seeded());
    const { lib } = await loadBackendWithFakeFirestore(fake);

    const error = await lib[name].run(payload, NOT_ADMIN).then(() => null).catch((e) => e);

    assert.ok(error, `${name} must refuse a caller without the admin claim`);
    assert.equal(errorCodeAndDetails(error).code, "permission-denied");
    assert.deepEqual(auditRows(fake), [], `${name} must not write an audit row for a refused caller`);
  }
});

test("D2: an unauthenticated caller is refused", async () => {
  const fake = new FakeFirestore(seeded());
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.setWorkerActivationStatus
    .run({ userId: WORKER, activate: false, reason: "safety hold" }, ANONYMOUS)
    .then(() => null)
    .catch((e) => e);

  assert.ok(error);
  assert.equal(errorCodeAndDetails(error).code, "permission-denied");
  assert.equal(fake.rows("providers").get(WORKER).isActivated, false, "no write occurred");
});

test("D3: a validation refusal still fails on its own terms, not as an audit failure", async () => {
  const fake = new FakeFirestore(seeded());
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "DELETE_EVERYTHING" }, ADMIN)
    .then(() => null)
    .catch((e) => e);

  assert.ok(error);
  assert.equal(errorCodeAndDetails(error).code, "invalid-argument");
  // The activation gate is a separate refusal path and must not be re-shaped by this change either.
  const gate = new FakeFirestore(seeded({ worker_training: { [WORKER]: { status: "NOT_STARTED" } } }));
  const second = await loadBackendWithFakeFirestore(gate);
  const gateError = await second.lib.setWorkerActivationStatus
    .run({ userId: WORKER, activate: true, reason: "KYC approved and training completed" }, ADMIN)
    .then(() => null)
    .catch((e) => e);
  assert.equal(errorCodeAndDetails(gateError).code, "failed-precondition");
  assert.deepEqual(auditRows(gate), [], "a refused activation records nothing");
});

test("D4: a successful activation still notifies the worker and returns the expected payload", async () => {
  const fake = new FakeFirestore(
    seeded({ worker_kyc: { [WORKER]: { status: "APPROVED" } }, providers: { [WORKER]: { isActivated: false } } })
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const result = await lib.setWorkerActivationStatus.run(
    { userId: WORKER, activate: true, reason: "KYC approved and training completed" },
    ADMIN
  );

  assert.deepEqual(result, { success: true, userId: WORKER, isActivated: true });
  const notes = [...fake.rows("notifications").values()];
  assert.ok(notes.some((n) => n.type === "ACTIVATED"), "the existing notification path still runs");
});

// ---------------------------------------------------------------------------
// Correction round -- the five defects found in review of the first fix.
//
// Each of these failed against the first implementation. They are kept separate from A-D above
// because they test the *compensation* and *reconciliation* behaviour, which the first fix did not
// have: restoring a previously-read value is not the same as restoring it safely.
// ---------------------------------------------------------------------------

/**
 * A store where a competing administrator writes the document in the window between this call's read
 * and its conditional write.
 *
 * This is the interleaving that matters. The callable reads the record, decides, and writes; another
 * administrator can legitimately write in that gap. The first fix read and then wrote unconditionally,
 * so the later write silently discarded the earlier decision. The conditional write must instead notice
 * that the document no longer holds what it read and refuse.
 */
class ConcurrentWriteAfterRead extends AuditWriteFails {
  /**
   * @param seed        the store
   * @param mutate      the competing administrator's write
   * @param watch       the collection+id whose read opens the race window. Scoping matters: the callable
   *                    reads several documents (the KYC gate before the provider record), and firing on
   *                    the wrong one would let the provider read happen *after* the competing write,
   *                    which is not a race at all.
   */
  constructor(seed, mutate, watch, options = {}) {
    super(seed);
    this.mutate = mutate;
    this.mutated = false;
    this.watch = watch;
    // `armOnRead` (default) fires the competing write between the decision's read and its write.
    // `armOnWrite` fires it immediately after this operation's own write commits, which is the window in
    // which a version token captured by a *later read* would be someone else's.
    this.armOnRead = options.armOnRead !== false;
    this.armOnWrite = options.armOnWrite === true;
  }

  collection(path) {
    const inner = super.collection(path);
    if (path === AUDIT || path === "admin_audit_reconciliation") return inner;
    const store = this;
    // `store` is captured deliberately: inside the traps below `this` is the Proxy, not the store.
    if (path !== store.watch.collection) return inner;
    return new Proxy(inner, {
      get(target, prop, receiver) {
        if (prop !== "doc") return Reflect.get(target, prop, receiver);
        return (id) => {
          if (id !== store.watch.id) return target.doc(id);
          const ref = target.doc(id);
          // Every method is bound to the REAL document: the fake stores its state in private fields, so an
          // unbound method invoked through the Proxy fails with "Receiver must be an instance of class
          // DocRef" instead of doing anything -- which would silently turn these tests into no-ops.
          return new Proxy(ref, {
            get(refTarget, refProp) {
              const value = Reflect.get(refTarget, refProp, refTarget);
              if (typeof value !== "function") return value;
              if (refProp === "get") {
                return async (...args) => {
                  // Answer the read first, then let the competing writer land, so the value this call
                  // based its decision on is already stale by the time it tries to write.
                  const snap = await value.apply(refTarget, args);
                  if (!store.mutated && store.armOnRead !== false) {
                    store.mutated = true;
                    await store.mutate(store);
                  }
                  return snap;
                };
              }
              if (refProp === "update") {
                return async (...args) => {
                  const result = await value.apply(refTarget, args);
                  // The competing write can also land immediately after this operation's own write
                  // commits -- the window the version token must survive.
                  if (!store.mutated && store.armOnWrite === true) {
                    store.mutated = true;
                    await store.mutate(store);
                  }
                  return result;
                };
              }
              return value.bind(refTarget);
            },
          });
        };
      },
    });
  }
}

/** A store where writing a reconciliation marker fails, but everything else works. */
class ReconciliationWriteFails extends AuditWriteFails {
  collection(path) {
    if (path !== "admin_audit_reconciliation") return super.collection(path);
    const error = new Error("9 FAILED_PRECONDITION: reconciliation is unavailable (simulated)");
    error.code = 9;
    return {
      doc: () => ({
        id: "auto_reconciliation",
        set: async () => {
          throw error;
        },
      }),
    };
  }
}

const reconciliationRows = (fake) => [...fake.rows("admin_audit_reconciliation").values()];

test("E1: a decision that loses the write race is not applied at all", async () => {
  // The forward write is conditional on the state the decision was based on. When a competing writer
  // lands first, this call must abort at the write -- not apply its change and then try to undo it.
  // Correcting this at the write is what makes the compensation path safe: by the time compensation
  // runs, the document is known to be untouched since our read.
  const fake = new ConcurrentWriteAfterRead(
    seeded({ worker_kyc: { [WORKER]: { status: "APPROVED" } } }),
    async (store) => {
      await store.rows("providers").set(WORKER, { isActivated: false, changedBy: "admin_B" });
      store.bumpVersion("providers", WORKER);
    },
    { collection: "providers", id: WORKER }
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.setWorkerActivationStatus
    .run({ userId: WORKER, activate: true, reason: "audit fails on purpose" }, ADMIN)
    .then(() => null)
    .catch((e) => e);

  assert.ok(error, "the losing decision must be refused");
  assert.match(error.message, /changed by someone else/i, "the operator is told the decision was not applied");
  assert.match(error.message, /Nothing was changed by this request/i);
  const provider = fake.rows("providers").get(WORKER);
  assert.equal(provider.changedBy, "admin_B", "the competing administrative change survives");
  assert.equal(provider.isActivated, false, "the competing decision is not overwritten");
  assert.deepEqual(auditRows(fake), [], "the refused decision wrote no audit row");
});

test("E1b: a competing write of the SAME value is still detected as a conflict", async () => {
  // This is the test that justifies comparing `updateTime` rather than field values, and it failed
  // against the value-comparison design.
  //
  // Admin A activates the worker (false -> true). Admin B independently activates the same worker and
  // lands first, writing the identical payload. Every field now equals what A was about to write, so a
  // value comparison sees "nothing changed" and lets A commit -- silently discarding B's decision, and
  // later allowing A's compensation to run against B's record. Only a version token distinguishes the
  // two, because `updateTime` moves on a same-value write.
  const fake = new ConcurrentWriteAfterRead(
    seeded({ worker_kyc: { [WORKER]: { status: "APPROVED" } } }),
    async (store) => {
      // B writes exactly what A is about to write.
      await store.rows("providers").set(WORKER, { isActivated: true, changedBy: "admin_B" });
      store.bumpVersion("providers", WORKER);
    },
    { collection: "providers", id: WORKER }
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.setWorkerActivationStatus
    .run({ userId: WORKER, activate: true, reason: "audit fails on purpose" }, ADMIN)
    .then(() => null)
    .catch((e) => e);

  assert.ok(error, "A's decision must be refused even though the values are identical");
  assert.match(error.message, /changed by someone else/i);
  const provider = fake.rows("providers").get(WORKER);
  assert.equal(provider.changedBy, "admin_B", "B's decision is the one that stands");
  assert.deepEqual(auditRows(fake), [], "A wrote no audit row, because A changed nothing");
});

test("E2: compensation restores the previous KYC review metadata, not blanks it", async () => {
  // The application already carried a previous reviewer's decision. A failed approval must put that
  // back exactly, not replace it with empty strings -- which is what the first fix did.
  const fake = new AuditWriteFails(
    seeded({
      worker_kyc: {
        [WORKER]: {
          status: "CHANGES_REQUIRED",
          workerId: WORKER,
          reviewFeedback: "ID photo is blurred",
          reviewedAt: 1_700_000_000_000,
          reviewedBy: "admin_9",
        },
      },
    })
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "looks fine" }, ADMIN)
    .then(() => null)
    .catch((e) => e);

  assert.ok(error, "the approval must fail without its audit row");
  const kyc = fake.rows("worker_kyc").get(WORKER);
  assert.equal(kyc.status, "CHANGES_REQUIRED", "the previous status is restored");
  assert.equal(kyc.reviewFeedback, "ID photo is blurred", "the previous reviewer's reason survives");
  assert.equal(kyc.reviewedBy, "admin_9", "the previous reviewer's identity survives");
  assert.equal(kyc.reviewedAt, 1_700_000_000_000, "the previous review timestamp survives");
});

test("E3: previously ABSENT KYC review fields are restored as absent, not blanked", async () => {
  // Priority 2: a field that did not exist before must not exist after compensation. Writing "" or null
  // would make the record indistinguishable from "reviewed with no feedback", which is a different and
  // false statement about the application.
  const fake = new AuditWriteFails(
    seeded({ worker_kyc: { [WORKER]: { status: "PENDING_REVIEW", workerId: WORKER } } })
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);

  await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
    .then(() => null)
    .catch(() => null);

  const kyc = fake.rows("worker_kyc").get(WORKER);
  assert.equal(kyc.status, "PENDING_REVIEW");
  for (const field of ["reviewFeedback", "reviewedBy", "reviewedAt"]) {
    assert.equal(
      Object.prototype.hasOwnProperty.call(kyc, field),
      false,
      `${field} existed before this review, so it must not exist after compensation`
    );
  }
});

test("E3b: previously NULL KYC review fields are restored as null", async () => {
  // The middle state. `null` is a value, not an absence: it must survive as null and not become "".
  const fake = new AuditWriteFails(
    seeded({
      worker_kyc: {
        [WORKER]: {
          status: "PENDING_REVIEW",
          workerId: WORKER,
          reviewFeedback: null,
          reviewedAt: null,
          reviewedBy: null,
        },
      },
    })
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);

  await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
    .then(() => null)
    .catch(() => null);

  const kyc = fake.rows("worker_kyc").get(WORKER);
  assert.equal(kyc.status, "PENDING_REVIEW");
  assert.equal(kyc.reviewFeedback, null, "a null feedback stays null");
  assert.equal(kyc.reviewedBy, null, "a null reviewer stays null");
  assert.equal(kyc.reviewedAt, null, "a null reviewedAt stays null");
});

test("E3c: previously POPULATED KYC review fields are restored exactly", async () => {
  // The third state, asserted field by field including the exact timestamp value.
  const prior = {
    status: "CHANGES_REQUIRED",
    workerId: WORKER,
    reviewFeedback: "ID photo is blurred; re-upload the back",
    reviewedAt: 1_700_000_000_000,
    reviewedBy: "admin_9",
  };
  const fake = new AuditWriteFails(seeded({ worker_kyc: { [WORKER]: prior } }));
  const { lib } = await loadBackendWithFakeFirestore(fake);

  await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "looks fine now" }, ADMIN)
    .then(() => null)
    .catch(() => null);

  const kyc = fake.rows("worker_kyc").get(WORKER);
  assert.equal(kyc.status, prior.status);
  assert.equal(kyc.reviewFeedback, prior.reviewFeedback);
  assert.equal(kyc.reviewedBy, prior.reviewedBy);
  assert.equal(kyc.reviewedAt, prior.reviewedAt, "the exact prior timestamp is restored");
});

test("E4: a WORKER_SUSPENDED resolution that fails its audit never says nothing changed", async () => {
  // Defect 3: the suspension branch's audit failure used the generic message, which told the operator
  // "Nothing has changed; please retry" while the dispute was already RESOLVED.
  // REM-120: the fixture now carries evidence, because suspending a worker is an ADVERSE decision and the
  // resolution policy requires evidence for one. That is not the property under test here -- E4 is about what
  // the operator is TOLD when the audit write fails -- but a fixture that suspends somebody on an empty record
  // is not modelling a real decision, and keeping it would mean the test could only pass on a policy that
  // lets an administrator remove a worker's income with nothing on file.
  const fake = new AuditWriteFails(
    seeded({
      disputes: {
        dispute_1: {
          reportedBy: "client_1",
          reportedUserId: WORKER,
          jobId: "job_1",
          status: "OPEN",
          evidence: [
            { evidenceRef: "e1", uploadedBy: "client_1", uploadedAt: 1, kind: "image", bytes: 2048, contentHash: "a".repeat(64) },
          ],
        },
      },
    })
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.resolveDispute
    .run(
      {
        disputeId: "dispute_1",
        resolution: "RESOLVED",
        resolutionType: "WORKER_SUSPENDED",
        // An adverse decision must state a reason a party could appeal against; see the fixture note above.
        adminNotes: "Three independent reports of no-show, each with timestamped evidence.",
      },
      ADMIN
    )
    .then(() => null)
    .catch((e) => e);

  assert.ok(error, "the call must fail");
  assert.equal(fake.rows("disputes").get("dispute_1").status, "RESOLVED", "the dispute IS resolved");
  assert.doesNotMatch(error.message, /Nothing has changed/i);
  assert.doesNotMatch(error.message, /please retry/i);
  assert.match(error.message, /already marked resolved/i, "the message states what actually happened");
});

test("E5: a failed refund resolution says a refund may already have gone out and forbids retry", async () => {
  // Defect 4: the operator was invited to retry a dispute resolution whose refund had been submitted.
  const fake = new AuditWriteFails(seeded());
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.resolveDispute
    .run(
      { disputeId: "dispute_1", resolution: "RESOLVED", resolutionType: "REFUND_FULL", resolutionAmount: 50000 },
      ADMIN
    )
    .then(() => null)
    .catch((e) => e);

  assert.ok(error, "the call must fail");
  assert.doesNotMatch(error.message, /please retry/i, "a possibly-completed refund is never retried");
  // The refund path is external, so the message must be explicit that it may have happened.
  assert.match(error.message, /refund/i);
});

test("E6: a failed audit leaves a durable reconciliation marker an admin can find", async () => {
  // FULL-055: unchanged suspension path retains compensation and durable-marker coverage.
  // Defect 5: the failure existed only as a log line, so nothing durable recorded that an unattributable
  // decision had happened.
  const fake = new AuditWriteFails(seeded({ worker_kyc: { [WORKER]: { status: "APPROVED" } } }));
  const { lib } = await loadBackendWithFakeFirestore(fake);

  await lib.setWorkerActivationStatus
    .run({ userId: WORKER, activate: false, reason: "audit fails on purpose" }, ADMIN)
    .then(() => null)
    .catch(() => null);

  const markers = reconciliationRows(fake).filter((row) => row.entityId === WORKER && row.operation === "WORKER_SUSPEND");
  assert.equal(markers.length, 1, "exactly one marker records the failed decision");
  const marker = markers[0];
  assert.equal(marker.entityType, "providers");
  assert.equal(marker.auditStatus, "MISSING");
  assert.equal(marker.requiresManualReconciliation, true);
  assert.equal(marker.reconciliationStatus, "PENDING");
  assert.equal(marker.compensationStatus, "succeeded", "the suspension was rolled back");
  assert.ok(typeof marker.failedAt === "number" && marker.failedAt > 0, "the failure is timestamped");
});

test("E7: a marker that cannot be written is reported as unreconciled, not as success", async () => {
  // The marker is the durable record. If writing it fails too, the response must not claim the failure
  // is tracked -- that would be the same lie as the original bug, one level up.
  const fake = new ReconciliationWriteFails(seeded({ worker_kyc: { [WORKER]: { status: "APPROVED" } } }));
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.setWorkerActivationStatus
    .run({ userId: WORKER, activate: true, reason: "audit fails on purpose" }, ADMIN)
    .then(() => null)
    .catch((e) => e);

  assert.ok(error, "the call still fails");
  assert.equal(reconciliationRows(fake).length, 0, "nothing durable was written");
  assert.match(error.message, /could NOT be saved|server log/i, "the operator is told the marker did not persist");
  assert.doesNotMatch(error.message, /This is tracked for reconciliation/, "no tracking is claimed");
});
