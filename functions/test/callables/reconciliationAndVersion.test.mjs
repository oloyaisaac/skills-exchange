/**
 * GAP-005 third correction round: the version token, and the reconciliation workflow.
 *
 * These drive the REAL compiled callables (`lib/index.js`) through the fake Firestore. Two limitations are
 * stated rather than papered over:
 *
 *  - The fake implements `Precondition.lastUpdateTime` as a version compare-and-swap and returns a
 *    `writeTime` from each write, mirroring `@google-cloud/firestore` (verified against the installed SDK:
 *    `Precondition.toProto` marshals `updateTime`, and `write-batch.js:443` builds `WriteResult.writeTime`
 *    from the commit response). That makes these tests meaningful -- they fail if the code stops using the
 *    precondition -- but it does NOT prove Firestore's own behaviour under real concurrency. That needs the
 *    emulator, which is not installed here.
 *  - They assert on observable state and messages, not on internal calls, so a reimplementation of the
 *    logic in the test would not satisfy them.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore } from "../support/fakeFirestore.mjs";
import { buildEnforcementState } from "../../lib/enforcement.js";

const ADMIN = { auth: { uid: "admin_1", token: { admin: true, firebase: { sign_in_second_factor: "phone" } } } };
const OTHER_ADMIN = { auth: { uid: "admin_2", token: { admin: true, firebase: { sign_in_second_factor: "phone" } } } };
const WORKER = "worker_1";
const AUDIT = "admin_audit";
const RECON = "admin_audit_reconciliation";

function seeded(extra = {}) {
  return {
    // The worker exists as a user. `reviewWorkerApplication` refuses a KYC decision about a worker who
    // does not exist (D2), so a fixture without this row is not modelling a real review at all.
    users: { [WORKER]: { role: "worker" } },
    [`users/${WORKER}/enforcement`]: { current: buildEnforcementState([], WORKER, 1) },
    worker_kyc: { [WORKER]: { status: "PENDING_REVIEW", workerId: WORKER, dateOfBirth: "1990-04-12", adultConfirmed: true } },
    worker_training: { [WORKER]: { status: "COMPLETED" } },
    providers: { [WORKER]: { isActivated: false, userId: WORKER } },
    disputes: {
      dispute_1: { reportedBy: "client_1", reportedUserId: WORKER, jobId: "job_1", status: "OPEN" },
    },
    ...extra,
  };
}

/** A store whose `admin_audit` writes fail, so every decision takes its compensation path. */
class AuditWriteFails extends FakeFirestore {
  collection(path) {
    if (path !== AUDIT) return super.collection(path);
    const refuse = () => {
      const error = new Error("9 FAILED_PRECONDITION: admin_audit is unavailable (simulated)");
      error.code = 9;
      throw error;
    };
    return {
      add: async () => refuse(),
      doc: (id) => ({ id: id ?? "auto_audit", set: refuse, update: refuse, create: refuse }),
    };
  }
}

/**
 * A store where only the FIRST audit write fails.
 *
 * That is the shape of a real reconciliation: the original decision's audit failed (leaving the marker),
 * and by the time an administrator completes it the collection is writable again. Using the always-failing
 * store for completion tests would be asserting the wrong scenario.
 */
class AuditFailsOnce extends FakeFirestore {
  constructor(seed) {
    super(seed);
    this.auditFailuresLeft = 1;
  }

  collection(path) {
    if (path !== AUDIT) return super.collection(path);
    const inner = super.collection(path);
    const store = this;
    const maybeRefuse = () => {
      if (store.auditFailuresLeft > 0) {
        store.auditFailuresLeft -= 1;
        const error = new Error("9 FAILED_PRECONDITION: admin_audit is unavailable (simulated)");
        error.code = 9;
        throw error;
      }
      return null;
    };
    return {
      add: async () => {
        maybeRefuse();
        return inner.add(...arguments);
      },
      doc: (id) => {
        const ref = inner.doc(id);
        return {
          id: ref.id,
          set: async (value) => {
            maybeRefuse();
            return ref.set(value);
          },
          update: async (value) => {
            maybeRefuse();
            return ref.update(value);
          },
          create: async (value) => {
            maybeRefuse();
            return ref.create(value);
          },
        };
      },
    };
  }
}


/**
 * A store where audit writes fail only when `failAudit` is true.
 *
 * The completion tests need two different behaviours from the same process: the ORIGINAL decision must fail
 * its audit (so a PENDING record exists), and the later COMPLETION must be able to write one. An
 * always-failing store cannot express that, and asserting against it would test a scenario that does not
 * occur.
 */
class AuditToggle extends FakeFirestore {
  constructor(seed) {
    super(seed);
    this.failAudit = true;
  }

  collection(path) {
    if (path !== AUDIT) return super.collection(path);
    const inner = super.collection(path);
    const store = this;
    const refuse = () => {
      const error = new Error("9 FAILED_PRECONDITION: admin_audit is unavailable (simulated)");
      error.code = 9;
      throw error;
    };
    const guard = (fn) => (...args) => {
      if (store.failAudit) refuse();
      return fn(...args);
    };
    return {
      add: guard(inner.add.bind(inner)),
      doc: (id) => {
        const ref = inner.doc(id);
        return { id: ref.id, set: guard(ref.set.bind(ref)), update: guard(ref.update.bind(ref)), create: guard(ref.create.bind(ref)) };
      },
    };
  }
}

const reconRows = (fake) => [...fake.rows(RECON).values()];
const restoreCollection = (fake) => {
  if (fake.__originalCollection) fake.collection = fake.__originalCollection;
};

/**
 * Runs `body` with the document at `collection/id` overtaken by a competing write at a chosen moment.
 *
 * `when` is "afterWrite": the competitor lands immediately after the callable's own write commits. That is
 * precisely the window in which a version captured by a *later read* would belong to the competitor.
 */
function withCompetingWrite(fake, { collection, id, when }, competing) {
  const original = fake.collection.bind(fake);
  // Restored by `restoreCollection` once the callable returns, so one test's competitor cannot alter the
  // store seen by the next: these tests share a module and are not isolated from each other.
  fake.__originalCollection = original;
  let fired = false;
  fake.collection = (path) => {
    const inner = original(path);
    if (path !== collection) return inner;
    return new Proxy(inner, {
      get(target, prop) {
        if (prop !== "doc") {
          const value = Reflect.get(target, prop, target);
          return typeof value === "function" ? value.bind(target) : value;
        }
        return (docId) => {
          const ref = target.doc(docId);
          if (docId !== id) return ref;
          return new Proxy(ref, {
            get(refTarget, refProp) {
              const value = Reflect.get(refTarget, refProp, refTarget);
              if (typeof value !== "function") return value;
                if (refProp === "update" && when === "afterWrite") {
                  return async (...args) => {
                    const result = await value.apply(refTarget, args);
                    if (!fired) {
                      fired = true;
                      await competing(fake);
                    }
                    return result;
                  };
                }
                // GAP5 fix for S3b: inject the competing write BEFORE the compensation delete runs.
                // `when: "beforeDelete"` is deterministic -- it fires at the exact operation whose
                // precondition the test is about, so the scenario cannot silently fail to happen.
                if (refProp === "delete" && when === "beforeDelete") {
                  return async (...args) => {
                    if (!fired) {
                      fired = true;
                      await competing(fake);
                    }
                    return value.apply(refTarget, args);
                  };
                }
                return value.bind(refTarget);
            },
          });
        };
      },
    });
  };
}

// ---------------------------------------------------------------------------
// 1-4: the version token and compensation safety
// ---------------------------------------------------------------------------

test("V1: the forward write reports the version it produced, from the write itself", async () => {
  // If the implementation regressed to a post-write read, `write.version` would still look plausible --
  // so this asserts the observable consequence instead: compensation restores correctly, which is only
  // possible if the token matches the document state the write produced.
  const fake = new AuditWriteFails(seeded());
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
    .then(() => null)
    .catch(() => null);

  // Compensation matched the version, so it restored the prior record rather than reporting "superseded".
  const kyc = fake.rows("worker_kyc").get(WORKER);
  assert.equal(kyc.status, "PENDING_REVIEW", "the decision was undone, so its token was its own");
  const [marker] = reconRows(fake);
  assert.equal(marker.compensationStatus, "succeeded", "compensation is recorded as having actually succeeded");
});

test("V2: a competing write after the mutation prevents compensation and is never overwritten", async () => {
  const fake = new AuditWriteFails(seeded());
  withCompetingWrite(fake, { collection: "worker_kyc", id: WORKER, when: "afterWrite" }, async (store) => {
    await store.rows("worker_kyc").set(WORKER, {
      status: "REJECTED",
      reviewFeedback: "Documents are fraudulent",
      reviewedBy: "admin_2",
      reviewedAt: 123,
      workerId: WORKER,
    });
    store.bumpVersion("worker_kyc", WORKER);
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
    .then(() => null)
    .catch((e) => e);
  restoreCollection(fake);

  const kyc = fake.rows("worker_kyc").get(WORKER);
  assert.equal(kyc.status, "REJECTED", "admin_2's rejection survives");
  assert.equal(kyc.reviewedBy, "admin_2");
  assert.equal(kyc.reviewFeedback, "Documents are fraudulent");
  assert.ok(error, "the call still fails, because its audit record is missing");
  assert.doesNotMatch(error.message, /Nothing was changed/i, "something was changed, and the message may not deny it");
});

test("V3: a competing write with IDENTICAL values still prevents compensation", async () => {
  // The case that value-comparison cannot see: admin_2 writes exactly what admin_1 was about to write.
  const fake = new AuditWriteFails(seeded());
  withCompetingWrite(fake, { collection: "worker_kyc", id: WORKER, when: "afterWrite" }, async (store) => {
    await store.rows("worker_kyc").set(WORKER, {
      status: "APPROVED",
      reviewFeedback: "ok",
      reviewedBy: "admin_1",
      reviewedAt: 1,
      workerId: WORKER,
    });
    store.bumpVersion("worker_kyc", WORKER);
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);

  await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
    .then(() => null)
    .catch(() => null);
  restoreCollection(fake);

  // Every field is identical to what this operation wrote, so only the version token can distinguish them.
  // Compensation must therefore report `superseded` and must NOT rewrite the document.
  const [marker] = reconRows(fake);
  assert.equal(
    marker.compensationStatus,
    "superseded",
    "identical values are still a different version, so compensation must stand down"
  );
});

test("V4: compensation never overwrites another administrator's decision", async () => {
  const fake = new AuditWriteFails(seeded({ worker_kyc: { [WORKER]: { status: "APPROVED" } } }));
  // FULL-055: exercise unchanged suspension compensation; activation now commits its audit atomically.
  // The competing write deliberately differs from the value compensation would restore (compensation
  // restores `isActivated: false`, because that is what the decision read). It used to write
  // `isActivated: false` too, so a blind unconditional restore produced exactly the asserted state and
  // the test passed under a mutant that ignored the version token entirely. With `true` here, only a
  // compensation that genuinely stands down leaves the record intact.
  withCompetingWrite(fake, { collection: "providers", id: WORKER, when: "afterWrite" }, async (store) => {
    await store.rows("providers").set(WORKER, { isActivated: true, changedBy: "admin_2" });
    store.bumpVersion("providers", WORKER);
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);

  await lib.setWorkerActivationStatus
    .run({ userId: WORKER, activate: false, reason: "audit fails on purpose" }, ADMIN)
    .then(() => null)
    .catch(() => null);
  restoreCollection(fake);

  const provider = fake.rows("providers").get(WORKER);
  assert.equal(provider.changedBy, "admin_2", "admin_2's write is still the state of the record");
  assert.equal(provider.isActivated, true, "admin_2 activated it; a blind restore would flip it back to false");
});

// ---------------------------------------------------------------------------
// 8: superseded is never reported as success
// ---------------------------------------------------------------------------

test("V5: a superseded compensation is not recorded or reported as success", async () => {
  const fake = new AuditWriteFails(seeded());
  withCompetingWrite(fake, { collection: "worker_kyc", id: WORKER, when: "afterWrite" }, async (store) => {
    await store.rows("worker_kyc").set(WORKER, { status: "APPROVED", workerId: WORKER });
    store.bumpVersion("worker_kyc", WORKER);
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
    .then(() => null)
    .catch((e) => e);
  restoreCollection(fake);

  const [marker] = reconRows(fake);
  assert.equal(marker.compensationStatus, "superseded");
  assert.notEqual(marker.compensationStatus, "succeeded", "a decision left standing is not a rollback");
  assert.match(error.message, /Another change was made|left as it is/i);
});

// ---------------------------------------------------------------------------
// 9-10: reconciliation record content and duplicate handling
// ---------------------------------------------------------------------------

test("R1: a reconciliation record persists the intended before and after state", async () => {
  // FULL-055 atomic activation response failure cannot prove a missing audit; pin uncertainty.
  const fake = new AuditWriteFails(seeded({ worker_kyc: { [WORKER]: { status: "APPROVED" } } }));
  const { lib } = await loadBackendWithFakeFirestore(fake);

  await lib.setWorkerActivationStatus
    .run({ userId: WORKER, activate: true, reason: "KYC approved and training completed" }, ADMIN)
    .then(() => null)
    .catch(() => null);

  const [marker] = reconRows(fake);
  // D1 extended the evidence to name the timestamp the decision also overwrites, so the marker
  // records the whole intended transition rather than only the boolean flag.
  assert.deepEqual(
    marker.intendedBefore,
    { isActivated: false, updatedAt: "absent" },
    "what the record held before, including the timestamp the decision overwrites"
  );
  assert.deepEqual(
    marker.intendedAfter,
    { isActivated: true, updatedAt: "serverTimestamp" },
    "what the decision intended"
  );
  assert.equal(marker.operation, "WORKER_ACTIVATE");
  assert.equal(marker.entityType, "providers");
  assert.equal(marker.entityId, WORKER);
  assert.equal(marker.actor, "admin_1");
  assert.equal(marker.auditStatus, "UNCONFIRMED");
  assert.equal(marker.requiresManualReconciliation, true);
  assert.equal(marker.reconciliationStatus, "PENDING");
  assert.ok(typeof marker.failedAt === "number" && marker.failedAt > 0);
});

test("R2: re-reporting the same failure does not duplicate the reconciliation record", async () => {
  // The id is derived from the failure itself, so the same failure twice is one record. Two different
  // failures (different time) are two records -- asserted here so idempotency is not over-applied.
  const fake = new AuditWriteFails(seeded({ worker_kyc: { [WORKER]: { status: "APPROVED" } } }));
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const run = () =>
    lib.setWorkerActivationStatus.run({ userId: WORKER, activate: true, reason: "KYC approved and training completed" }, ADMIN)
      .then(() => null)
      .catch(() => null);

  await run();
  const afterFirst = reconRows(fake).length;
  await run();
  assert.equal(reconRows(fake).length, afterFirst, "a second failure must not duplicate the first record");
  assert.equal(afterFirst, 1);
});

// ---------------------------------------------------------------------------
// 11-14: reconciliation completion
// ---------------------------------------------------------------------------

/** Produces one failed decision, leaving exactly one PENDING reconciliation record. */
async function seedPendingReconciliation(fake) {
  fake.seedCollection("worker_kyc", { [WORKER]: { status: "APPROVED" } });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.setWorkerActivationStatus
    .run({ userId: WORKER, activate: true, reason: "KYC approved and training completed" }, ADMIN)
    .then(() => null)
    .catch(() => null);
  const [marker] = reconRows(fake);
  return { lib, id: [...fake.rows(RECON).keys()][0], marker };
}

test("R3: a non-administrator cannot complete a reconciliation", async () => {
  const fake = new AuditWriteFails(seeded());
  const { lib, id } = await seedPendingReconciliation(fake);

  const cases = [
    [undefined, "unauthenticated"],
    [{ auth: { uid: "worker_1", token: {} } }, "permission-denied"],
  ];
  for (const [caller, expected] of cases) {
    const error = await lib.completeAuditReconciliation
      .run({ reconciliationId: id, resolutionNote: "Reviewed the suspension with the operator" }, caller)
      .then(() => null)
      .catch((e) => e);
    assert.ok(error, "a non-admin must be refused");
    assert.equal(error.code, expected);
  }
  assert.equal(fake.rows(RECON).get(id).reconciliationStatus, "PENDING", "the record is unchanged");
});

test("R4: an administrator can complete a valid reconciliation, attributed and timestamped", async () => {
  // FULL-055 atomic activation response failure cannot prove a missing audit; pin uncertainty.
  const fake = new AuditFailsOnce(seeded());
  const { lib, id } = await seedPendingReconciliation(fake);

  const result = await lib.completeAuditReconciliation.run(
    { reconciliationId: id, resolutionNote: "Suspension confirmed correct and recorded out of band" },
    OTHER_ADMIN
  );

  assert.equal(result.success, true);
  assert.equal(result.alreadyComplete, false);
  const record = fake.rows(RECON).get(id);
  assert.equal(record.reconciliationStatus, "COMPLETE");
  assert.equal(record.completedBy, "admin_2", "who completed it is recorded");
  assert.ok(record.completedAt, "when it was completed is recorded");
  assert.equal(record.resolutionNote, "Suspension confirmed correct and recorded out of band");
  // The original failure details are preserved, not rewritten.
  assert.equal(record.operation, "WORKER_ACTIVATE");
  assert.equal(record.auditStatus, "UNCONFIRMED");
  assert.equal(record.entityId, WORKER);
});

test("R5: completion produces its own immutable audit record", async () => {
  // The `admin_audit` collection is client-unwritable and only ever appended to by the Admin SDK, so a row
  // here is the immutable record of the decision.
  const fake = new AuditWriteFails(seeded());
  const { lib, id } = await seedPendingReconciliation(fake);

  // Let the audit collection accept writes again for the completion itself.
  fake.collection = FakeFirestore.prototype.collection.bind(fake);
  await lib.completeAuditReconciliation.run(
    { reconciliationId: id, resolutionNote: "Verified against the dispute thread and closed" },
    OTHER_ADMIN
  );

  const rows = [...fake.rows(AUDIT).values()];
  const completion = rows.find((row) => row.action === "RECONCILIATION_COMPLETE");
  assert.ok(completion, "the completion is itself an audited administrative decision");
  assert.equal(completion.actor, "admin_2");
  assert.equal(completion.targetUid, WORKER);
  assert.equal(completion.reason, "Verified against the dispute thread and closed");
});

test("R6: a failed reconciliation audit does not report successful completion", async () => {
  const fake = new AuditWriteFails(seeded());
  const { lib, id } = await seedPendingReconciliation(fake);

  const error = await lib.completeAuditReconciliation
    .run({ reconciliationId: id, resolutionNote: "Verified against the dispute thread and closed" }, OTHER_ADMIN)
    .then(() => null)
    .catch((e) => e);

  assert.ok(error, "a completion whose audit cannot be written must not report success");
  const record = fake.rows(RECON).get(id);
    // GAP-005 finding 2: the status change and its audit event are now ONE transaction, so there is no
    // "undo" step left to go wrong. The record must be untouched because the transaction never committed
    // -- not because a later write put it back.
    assert.equal(record.reconciliationStatus, "PENDING", "the completion never committed");
    assert.equal(fake.rows(AUDIT).size, 0, "no orphan audit row may exist for a completion that never committed");
  assert.equal(record.completedBy, undefined, "no attribution is left behind for a completion that did not stand");
});

test("R7: completion is idempotent, and a different resolution is refused", async () => {
  const fake = new AuditWriteFails(seeded());
  const { lib, id } = await seedPendingReconciliation(fake);
  fake.collection = FakeFirestore.prototype.collection.bind(fake);

  const note = "Verified against the dispute thread and closed";
  const first = await lib.completeAuditReconciliation.run({ reconciliationId: id, resolutionNote: note }, OTHER_ADMIN);
  const second = await lib.completeAuditReconciliation.run({ reconciliationId: id, resolutionNote: note }, OTHER_ADMIN);
  assert.equal(first.alreadyComplete, false);
  assert.equal(second.alreadyComplete, true, "a retried completion reports the existing outcome");

  const audits = [...fake.rows(AUDIT).values()].filter((r) => r.action === "RECONCILIATION_COMPLETE");
  assert.equal(audits.length, 1, "the retry did not duplicate the audit trail");

  const error = await lib.completeAuditReconciliation
    .run({ reconciliationId: id, resolutionNote: "A different story about the same record" }, OTHER_ADMIN)
    .then(() => null)
    .catch((e) => e);
  assert.ok(error, "history cannot be rewritten with a different resolution");
  assert.equal(error.code, "failed-precondition");
});

test("R8: invalid ids and empty resolutions are refused before any write", async () => {
  const fake = new AuditWriteFails(seeded());
  const { lib, id } = await seedPendingReconciliation(fake);

  const badId = await lib.completeAuditReconciliation
    .run({ reconciliationId: "../admin_audit/x", resolutionNote: "Verified against the dispute thread" }, OTHER_ADMIN)
    .then(() => null)
    .catch((e) => e);
  assert.equal(badId.code, "invalid-argument", "a caller-supplied id must not be usable as a path");

  const empty = await lib.completeAuditReconciliation
    .run({ reconciliationId: id, resolutionNote: "done" }, OTHER_ADMIN)
    .then(() => null)
    .catch((e) => e);
  assert.equal(empty.code, "invalid-argument", "a completion must document what was resolved");

  const missing = await lib.completeAuditReconciliation
    .run({ reconciliationId: "a".repeat(32), resolutionNote: "Verified against the dispute thread" }, OTHER_ADMIN)
    .then(() => null)
    .catch((e) => e);
  assert.equal(missing.code, "not-found");
});

// ---------------------------------------------------------------------------------------------------
// FOURTH CORRECTION ROUND: the three findings from the independent review.
//
// These are deliberately written so that each one FAILS if its protection is removed. That is checked by
// mutation (see the report), not assumed.
// ---------------------------------------------------------------------------------------------------

/** Run the activation callable twice with a controllable gap, and report how many records exist. */
async function retryTwice(fake, { gapMs = 0 } = {}) {
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const run = () =>
    lib.setWorkerActivationStatus
      .run({ userId: WORKER, activate: true, reason: "KYC approved and training completed" }, ADMIN)
      .then(() => null)
      .catch(() => null);
  await run();
  if (gapMs > 0) await new Promise((resolve) => setTimeout(resolve, gapMs));
  await run();
  return [...fake.rows(RECON).values()];
}

test("S1: the same logical failure retried after a real delay creates ONE record", async () => {
  // The previous identity included Date.now(), so this passed only when both runs landed in the same
  // millisecond: ~15% duplicate rate measured immediately, ~100% across any realistic operator retry.
  // A 40ms gap is enough to cross a millisecond boundary deterministically, and the test does not freeze
  // or stub the clock -- it relies on real elapsed time.
  const records = await retryTwice(new AuditWriteFails(seeded({ worker_kyc: { [WORKER]: { status: "APPROVED" } } })), {
    gapMs: 40,
  });
  assert.equal(records.length, 1, "one logical operation, retried after a delay, is one record");
});

test("S1b: concurrent retries of the same failure create ONE record", async () => {
  const fake = new AuditWriteFails(seeded({ worker_kyc: { [WORKER]: { status: "APPROVED" } } }));
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const run = () =>
    lib.setWorkerActivationStatus
      .run({ userId: WORKER, activate: true, reason: "KYC approved and training completed" }, ADMIN)
      .then(() => null)
      .catch(() => null);
  // Fired without awaiting in between: both settle against the same identity.
  await Promise.all([run(), run(), run()]);
  assert.equal([...fake.rows(RECON).values()].length, 1, "three concurrent retries are still one record");
});

test("S1c: a genuinely different operation gets its OWN record", async () => {
  const fake = new AuditWriteFails(seeded({ worker_kyc: { [WORKER]: { status: "APPROVED" } } }));
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const activate = () =>
    lib.setWorkerActivationStatus.run({ userId: WORKER, activate: true, reason: "KYC approved and training completed" }, ADMIN).then(() => null).catch(() => null);
  const suspend = () =>
    lib.setWorkerActivationStatus.run({ userId: WORKER, activate: false, reason: "safety hold" }, ADMIN).then(() => null).catch(() => null);
  await activate();
  await suspend();
  const records = [...fake.rows(RECON).values()];
  assert.equal(records.length, 2, "an activation and a suspension are different operations and must not collapse");
  const ops = records.map((r) => `${r.operation}:${JSON.stringify(r.intendedAfter)}`).sort();
  assert.notEqual(ops[0], ops[1], "the two records describe different intended transitions");
});

test("S1d: a retry cannot overwrite the original failure evidence", async () => {
  const fake = new AuditWriteFails(seeded({ worker_kyc: { [WORKER]: { status: "APPROVED" } } }));
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.setWorkerActivationStatus.run({ userId: WORKER, activate: true, reason: "KYC approved and training completed" }, ADMIN).catch(() => null);
  const [first] = [...fake.rows(RECON).values()];
  // Somebody edits the evidence to look benign, then the same failure is reported again.
  fake.rows(RECON).set(first.__id ?? Object.keys(Object.fromEntries(fake.rows(RECON)))[0], {
    ...first,
    auditErrorMessage: "TAMPERED - this line was changed after the fact",
  });
  await lib.setWorkerActivationStatus.run({ userId: WORKER, activate: true, reason: "KYC approved and training completed" }, ADMIN).catch(() => null);
  const records = [...fake.rows(RECON).values()];
  assert.equal(records.length, 1, "still one record");
  // A retry must not rewrite an existing record; whatever is stored stays stored.
  assert.equal(
    records[0].auditErrorMessage,
    "TAMPERED - this line was changed after the fact",
    "a retry may not rewrite the stored evidence"
  );
});

// --- Finding 2: completion rollback -----------------------------------------------------------------

test("S2: a failed completion cannot erase another administrator's successful completion", async () => {
  // The old code reverted a failed completion with an unconditional update(). If a second administrator
  // completed the record during the failing audit write, that revert erased their completion while their
  // audit row survived.
  //
  // Now the status change and its audit row are ONE transaction, so there is no revert at all. This asserts
  // the property that made the revert unnecessary: a failed completion leaves the record untouched, and a
  // later completion by someone else succeeds normally.
  const fake = new AuditToggle(seeded());
  const { lib, id } = await seedPendingReconciliation(fake);

  const failed = await lib.completeAuditReconciliation
    .run({ reconciliationId: id, resolutionNote: "first administrator tries to close this" }, ADMIN)
    .then(() => null)
    .catch((e) => e);
  assert.ok(failed, "the completion fails while its audit cannot be written");

  const record = fake.rows(RECON).get(id);
  assert.equal(record.reconciliationStatus, "PENDING", "nothing was committed, so nothing needed reverting");
  assert.equal(record.resolutionNote, undefined, "no resolution is left behind");
  assert.equal(fake.rows(AUDIT).size, 0, "and no orphan audit row exists");

  // The failure does not poison the record: once auditing works again, another administrator completes it.
  fake.failAudit = false;
  const second = await lib.completeAuditReconciliation
    .run({ reconciliationId: id, resolutionNote: "second administrator closes it properly" }, OTHER_ADMIN)
    .then((r) => r)
    .catch((e) => e);
  assert.equal(second.success, true, "a later completion is not blocked by the earlier failure");
  const after = fake.rows(RECON).get(id);
  assert.equal(after.reconciliationStatus, "COMPLETE");
  assert.equal(after.completedBy, "admin_2", "attributed to the administrator who actually completed it");
});

test("S2b: a completion that cannot be audited leaves no partial state at all", async () => {
  // The fake's transaction used to apply staged writes one at a time, so a failing audit write left the
  // COMPLETE update committed. That is exactly the partial-write window this finding is about, and it made
  // "committed together" untestable. Assert both halves are absent after a failure.
  const fake = new AuditToggle(seeded());
  const { lib, id } = await seedPendingReconciliation(fake);
  await lib.completeAuditReconciliation
    .run({ reconciliationId: id, resolutionNote: "this attempt will not be auditable" }, ADMIN)
    .catch(() => null);
  assert.equal(fake.rows(RECON).get(id).reconciliationStatus, "PENDING", "the status change did not commit");
  assert.equal(fake.rows(AUDIT).size, 0, "and neither did its audit row");
});

test("S2c: two administrators completing concurrently cannot overwrite one another", async () => {
  const fake = new AuditToggle(seeded());
  const { lib, id } = await seedPendingReconciliation(fake);
  fake.failAudit = false; // auditing works again; both administrators race normally
  const results = await Promise.all([
    lib.completeAuditReconciliation
      .run({ reconciliationId: id, resolutionNote: "administrator one closes this record" }, ADMIN)
      .then((r) => ({ ok: r }))
      .catch((e) => ({ code: e.code })),
    lib.completeAuditReconciliation
      .run({ reconciliationId: id, resolutionNote: "administrator two closes this record" }, OTHER_ADMIN)
      .then((r) => ({ ok: r }))
      .catch((e) => ({ code: e.code })),
  ]);
  const winners = results.filter((r) => r.ok);
  assert.equal(winners.length, 1, "exactly one completion wins");
  const record = fake.rows(RECON).get(id);
  assert.equal(record.reconciliationStatus, "COMPLETE");
  assert.ok(["admin_1", "admin_2"].includes(record.completedBy), "the winner is attributed");
  assert.equal(fake.rows(AUDIT).size, 1, "and exactly one audit row exists");
});

test("S2d: a failed completion preserves the original failure evidence untouched", async () => {
  const fake = new AuditToggle(seeded());
  const { lib, id } = await seedPendingReconciliation(fake);
  const before = { ...fake.rows(RECON).get(id) };
  await lib.completeAuditReconciliation
    .run({ reconciliationId: id, resolutionNote: "attempting a completion that will fail" }, ADMIN)
    .catch(() => null);
  const after = fake.rows(RECON).get(id);
  for (const field of ["operation", "entityType", "entityId", "failedAt", "compensationStatus", "auditStatus"]) {
    assert.deepEqual(after[field], before[field], `${field} is part of the original evidence and must not move`);
  }
});

// --- Finding 3: compensation for a document that did not exist ---------------------------------------

test("S3: a document created by a failed operation is REMOVED, not left as a phantom", async () => {
  // The provider row genuinely does not exist. `writeIfUnchanged` takes its `create()` branch, so the
  // compensation must DELETE rather than update back to the field values it read (which were "active: false"
  // for a document that had no fields at all).
  const fake = new AuditWriteFails(
    seeded({
      worker_kyc: { [WORKER]: { status: "APPROVED" } },
      providers: {}, // deliberately absent
    })
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.setWorkerActivationStatus.run({ userId: WORKER, activate: true, reason: "KYC approved and training completed" }, ADMIN).catch(() => null);

  assert.equal(fake.rows("providers").has(WORKER), false, "the document did not exist before, so it must not after");
});

test("S3b: a document changed by another actor after our create is PRESERVED", async () => {
  // FULL-055: exercise unchanged suspension compensation; activation now commits its audit atomically.
  // The competing write is injected at the compensation DELETE itself (see `withCompetingWrite`,
  // `when: "beforeDelete"`). The previous version of this test raced a `setTimeout(0)` and then guarded
  // both the injection and the assertion with `if (rows.has(WORKER))`. The whole callable -- read, create,
  // failed audit, delete -- completes inside that first timer turn, so the injection never fired and the
  // test asserted nothing while reporting green. Measured: injected=false. The assertion is now
  // unconditional: the document must still exist afterwards.
  const fake = new AuditWriteFails(
    seeded({ worker_kyc: { [WORKER]: { status: "APPROVED" } }, providers: {} })
  );
  withCompetingWrite(fake, { collection: "providers", id: WORKER, when: "beforeDelete" }, async (store) => {
    await store.rows("providers").set(WORKER, { isActivated: true, touchedBy: "someone_else" });
    store.bumpVersion("providers", WORKER);
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);

  await lib.setWorkerActivationStatus.run({ userId: WORKER, activate: false, reason: "KYC approved and training completed" }, ADMIN).catch(() => null);
  restoreCollection(fake);

  const rows = fake.rows("providers");
  assert.equal(rows.has(WORKER), true, "another actor's document must not be deleted out from under them");
  assert.equal(rows.get(WORKER).touchedBy, "someone_else", "their write is still the state of the record");
  assert.equal(rows.get(WORKER).isActivated, true);
});

// ---------------------------------------------------------------------------
// D3: the failure matrix -- the caller must never receive a misleading success
// ---------------------------------------------------------------------------

test("D3a: decision and audit both succeed -- success, one audit row, no marker", async () => {
  const fake = new FakeFirestore({
    users: { [WORKER]: { role: "worker" } },
    worker_kyc: { [WORKER]: { status: "PENDING_REVIEW", dateOfBirth: "1990-04-12", adultConfirmed: true } },
    admin_audit: {},
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const result = await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
    .catch((e) => e);

  assert.equal(result.success, true);
  assert.equal(fake.rows("admin_audit").size, 1);
  assert.equal(fake.rows("admin_audit_reconciliation").size, 0, "no marker is needed when the audit succeeded");
});

test("D3b: audit fails and compensation succeeds -- error, decision undone, marker written", async () => {
  const fake = new AuditWriteFails(
    seeded({ worker_kyc: { [WORKER]: { status: "PENDING_REVIEW", dateOfBirth: "1990-04-12", adultConfirmed: true } } })
  );
  fake.seedCollection("users", { [WORKER]: { role: "worker" } });
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
    .then(() => null)
    .catch((e) => e);

  assert.ok(error, "the caller must not be told this succeeded");
  assert.equal(error.code, "internal");
  assert.match(error.message, /undone/i, "the message must say the decision was undone");
  assert.equal(fake.rows("worker_kyc").get(WORKER).status, "PENDING_REVIEW", "the decision was reverted");

  const [marker] = reconRows(fake);
  assert.equal(marker.compensationStatus, "succeeded");
  assert.equal(marker.auditStatus, "MISSING");
  assert.match(error.message, /tracked for reconciliation/i, "the caller is told it is tracked");
});

test("D3c: the marker itself cannot be written -- the caller is told the log is the only record", async () => {
  // Reconciliation is only reached when the AUDIT write failed, so this case needs both to be
  // unavailable: the audit fails (decision undone) and the marker store cannot record that fact.
  // A previous report described this as a defect. It is not one: the caller receives an error (never
  // success) and is told explicitly that no reconciliation record exists.
  class AuditAndMarkerFail extends FakeFirestore {
    collection(path) {
      if (path !== "admin_audit" && path !== "admin_audit_reconciliation") {
        return super.collection(path);
      }
      const refuse = () => {
        const error = new Error("9 FAILED_PRECONDITION: store unavailable (simulated)");
        error.code = 9;
        throw error;
      };
      return {
        add: async () => refuse(),
        doc: (id) => ({
          id: id ?? "marker",
          set: refuse,
          update: refuse,
          create: refuse,
          get: async () => ({ exists: false, data: () => undefined }),
        }),
      };
    }
  }
  const fake = new AuditAndMarkerFail(seeded({ worker_kyc: { [WORKER]: { status: "PENDING_REVIEW", dateOfBirth: "1990-04-12", adultConfirmed: true } } }));
  fake.seedCollection("users", { [WORKER]: { role: "worker" } });
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
    .then(() => null)
    .catch((e) => e);

  assert.ok(error, "a failure to record reconciliation must never be reported as success");
  assert.equal(error.code, "internal");
  assert.match(
    error.message,
    /could NOT be saved; the server log is the only record/i,
    "an untracked failure must be named as untracked, not glossed over"
  );
  assert.equal(fake.rows("worker_kyc").get(WORKER).status, "PENDING_REVIEW", "the decision was still undone");
  assert.equal(fake.rows("admin_audit_reconciliation").size, 0);
});

// ---------------------------------------------------------------------------
// D2: a KYC decision needs an existing worker
// ---------------------------------------------------------------------------

test("S4: a KYC decision for a nonexistent worker is refused and writes nothing (D2)", async () => {
  // Before the fix `writeIfUnchanged` saw an absent `worker_kyc` document, took its `create()` branch,
  // and produced an APPROVED KYC row plus a KYC_APPROVE audit row for a user that does not exist.
  const fake = new FakeFirestore({ users: {}, worker_kyc: {}, admin_audit: {} });
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.reviewWorkerApplication
    .run({ userId: "ghost_user", decision: "APPROVE", feedback: "ok" }, ADMIN)
    .then(() => null)
    .catch((e) => e);

  assert.ok(error, "a decision about a nonexistent worker must not report success");
  assert.equal(error.code, "not-found");
  assert.equal(fake.rows("worker_kyc").has("ghost_user"), false, "no phantom KYC record may be created");
  assert.equal(fake.rows("admin_audit").size, 0, "no misleading approval audit record may be written");
  assert.equal(fake.rows("admin_audit_reconciliation").size, 0, "nothing to reconcile");
});

test("S4b: an existing worker with no KYC document is REFUSED for approval, because age cannot be shown", async () => {
  // The D2 guard checks the USER, not the KYC document, and that part is unchanged: a decision about
  // a worker who does not exist is still `not-found` (S4).
  //
  // GAP-008 changes the answer for an existing worker with NO KYC document. Approval used to succeed
  // here, because the only question was whether the user existed. It cannot now: `worker_kyc` is the
  // record that carries the date of birth, and approving a worker whose age has never been recorded
  // is precisely the hole the age gate exists to close. The refusal is `failed-precondition`, not
  // `not-found` -- the worker IS there, the evidence is not.
  //
  // This is a deliberate, tested change of contract, not a regression: it fails CLOSED, and the
  // reviewing administrator is told why rather than being silently blocked.
  const fake = new FakeFirestore({
    users: { [WORKER]: { role: "worker" } },
    worker_kyc: {},
    admin_audit: {},
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
    .then(() => null)
    .catch((e) => e);

  assert.ok(error, "approving a worker with no recorded age must not report success");
  assert.equal(error.code, "failed-precondition");
  assert.equal(
    fake.rows("worker_kyc").has(WORKER),
    false,
    "no KYC record may be conjured by the refusal"
  );
  assert.equal(fake.rows("admin_audit").size, 0, "no approval audit record may be written");
});

test("S4b2: an existing worker with no KYC document CAN still be REJECTED, so nobody is trapped", async () => {
  // The gate must not make an application un-disposable. A reviewer must always be able to decline.
  const fake = new FakeFirestore({
    users: { [WORKER]: { role: "worker" } },
    worker_kyc: {},
    admin_audit: {},
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const result = await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "REJECT", feedback: "no date of birth on file" }, ADMIN)
    .catch((e) => e);

  assert.equal(result.success, true, "a rejection must never be blocked by the age gate");
});

test("S4c: existing workers with pending, approved and rejected KYC are all still reviewable", async () => {
  for (const prior of ["PENDING_REVIEW", "APPROVED", "REJECTED"]) {
    const fake = new FakeFirestore({
      users: { [WORKER]: { role: "worker" } },
      worker_kyc: { [WORKER]: { status: prior } },
      admin_audit: {},
    });
    const { lib } = await loadBackendWithFakeFirestore(fake);
    const result = await lib.reviewWorkerApplication
      .run({ userId: WORKER, decision: "REJECT", feedback: "documents unreadable" }, ADMIN)
      .catch((e) => e);
    assert.equal(result.success, true, `a review based on ${prior} must succeed`);
    assert.equal(fake.rows("worker_kyc").get(WORKER).status, "REJECTED", `transition from ${prior}`);
  }
});

test("S3e: a failed decision restores the provider's previous updatedAt (D1)", async () => {
  // The decision stamps `updatedAt`. Compensation that restores only `isActivated` leaves the record
  // looking as though it was modified at a time when, in fact, nothing changed.
  const fake = new AuditWriteFails(
    seeded({
      worker_kyc: { [WORKER]: { status: "APPROVED" } },
      providers: {
        [WORKER]: { isActivated: false, userId: WORKER, updatedAt: "ORIGINAL_SENTINEL" },
      },
    })
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.setWorkerActivationStatus.run({ userId: WORKER, activate: true, reason: "KYC approved and training completed" }, ADMIN).catch(() => null);

  const provider = fake.rows("providers").get(WORKER);
  assert.equal(provider.isActivated, false);
  assert.equal(
    provider.updatedAt,
    "ORIGINAL_SENTINEL",
    "the timestamp the decision overwrote must be put back, not left as the decision's stamp"
  );
});

test("S3f: an absent provider updatedAt is restored as ABSENT, not null or empty", async () => {
  const fake = new AuditWriteFails(
    seeded({
      worker_kyc: { [WORKER]: { status: "APPROVED" } },
      providers: { [WORKER]: { isActivated: false, userId: WORKER } }, // no updatedAt at all
    })
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.setWorkerActivationStatus.run({ userId: WORKER, activate: true, reason: "KYC approved and training completed" }, ADMIN).catch(() => null);

  const provider = fake.rows("providers").get(WORKER);
  assert.equal(provider.isActivated, false);
  assert.equal(
    Object.prototype.hasOwnProperty.call(provider, "updatedAt"),
    false,
    "a field that did not exist before must not be created as null or an empty string"
  );
});

test("S3g: a concurrent updatedAt change is not overwritten by the restore", async () => {
  // FULL-055: exercise unchanged suspension compensation; activation now commits its audit atomically.
  // Someone else rewrites the provider after our decision's write but before compensation. The restore
  // is a conditional compare-and-swap on the version our write produced, so it must stand down rather
  // than put our stale timestamp back over theirs.
  const fake = new AuditWriteFails(
    seeded({
      worker_kyc: { [WORKER]: { status: "APPROVED" } },
      providers: {
        [WORKER]: { isActivated: false, userId: WORKER, updatedAt: "ORIGINAL_SENTINEL" },
      },
    })
  );
  withCompetingWrite(fake, { collection: "providers", id: WORKER, when: "afterWrite" }, async (store) => {
    await store.rows("providers").set(WORKER, {
      isActivated: true,
      userId: WORKER,
      updatedAt: "SOMEONE_ELSE_STAMP",
    });
    store.bumpVersion("providers", WORKER);
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.setWorkerActivationStatus.run({ userId: WORKER, activate: false, reason: "KYC approved and training completed" }, ADMIN).catch(() => null);
  restoreCollection(fake);

  const provider = fake.rows("providers").get(WORKER);
  assert.equal(
    provider.updatedAt,
    "SOMEONE_ELSE_STAMP",
    "the other actor's timestamp is preserved; the restore stood down"
  );
  assert.equal(provider.isActivated, true, "their activation is preserved too");
});

test("S3h: a failed WORKER_SUSPENDED restores the timestamp the suspension overwrote (D1)", async () => {
  // The suspension branch of `resolveDispute` carries its OWN D1 restoration, separate from the
  // activation path in `setWorkerActivationStatus`. Removing only the suspension one was previously
  // detected by nothing: the activation tests still passed, and E4 asserts the operator message rather
  // than the provider document. This test asserts the document, so the two call sites are covered
  // independently and a regression in either one is caught.
  //
  // The worker starts ACTIVATED with a distinctive timestamp, so both restorations are observable as a
  // change back: `isActivated` must return to `true` and `updatedAt` to the sentinel string. If
  // compensation did nothing at all, the row would still read `false`; if it restored only the flag,
  // `updatedAt` would still hold the suspension's `serverTimestamp` sentinel.
  const ORIGINAL = "ORIGINAL_SENTINEL_SUSPEND";
  const fake = new AuditWriteFails(
    seeded({
      providers: {
        [WORKER]: { isActivated: true, userId: WORKER, updatedAt: ORIGINAL },
      },
      // REM-120: suspending a worker is an ADVERSE decision, so the resolution policy requires evidence and a
      // stated reason for one. This test is about the D1 restoration of the provider document, not about what
      // justifies a suspension, so the fixture supplies both rather than testing the policy by accident.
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
        adminNotes: "Three independent reports of no-show, each with timestamped evidence.",
      },
      ADMIN
    )
    .then(() => null)
    .catch((e) => e);

  // The suspension was written, then the audit failed, so the suspension must have been undone.
  const provider = fake.rows("providers").get(WORKER);
  assert.equal(
    provider.updatedAt,
    ORIGINAL,
    "the timestamp the suspension stamped must be put back, not left as the suspension's stamp"
  );
  assert.equal(provider.isActivated, true, "the worker's activation is restored to what it was");

  // The decision itself was not recorded, so the operator is told the operation failed.
  assert.ok(error, "a suspension whose audit failed must never be reported as success");
  assert.equal(error.code, "internal");
  assert.match(error.message, /already marked resolved/i);

  // The durable evidence must describe the suspension that was undone -- one record, this worker.
  assert.equal(fake.rows(RECON).size, 1, "exactly one reconciliation record for one failed suspension");
  const [marker] = reconRows(fake);
  assert.equal(marker.operation, "WORKER_SUSPEND");
  assert.equal(marker.entityType, "providers");
  assert.equal(marker.entityId, WORKER);
  assert.equal(marker.actor, "admin_1");
  assert.deepEqual(
    marker.intendedBefore,
    { isActivated: true, updatedAt: "present" },
    "the record names the state the suspension overwrote"
  );
  assert.deepEqual(
    marker.intendedAfter,
    { isActivated: false, updatedAt: "serverTimestamp" },
    "and what it intended instead"
  );
  assert.equal(marker.compensationStatus, "succeeded", "the restore actually happened, and says so");
  assert.equal(marker.auditStatus, "MISSING");
  assert.equal(marker.reconciliationStatus, "PENDING");
  assert.equal(marker.requiresManualReconciliation, true);
  assert.equal(marker.externalEffectPossible, false, "a suspense flag has no external effect to undo");
});

test("S3c: existing-document compensation still restores the previous values", async () => {
  // The pre-existing provider row starts SUSPENDED (`isActivated: false`), and the failed operation tries
  // to activate it (`true`). Restoration must therefore be observable as a change back to `false`: if
  // compensation did nothing at all, the row would still read `true` and this test would fail.
  //
  // It also carries a metadata field that the decision never touches, to prove compensation is a
  // field-level restore and does not clobber the rest of the document.
  const fake = new AuditWriteFails(
    seeded({
      worker_kyc: { [WORKER]: { status: "APPROVED" } },
      providers: { [WORKER]: { isActivated: false, userId: WORKER, metadata: { tier: "gold" } } },
    })
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.setWorkerActivationStatus.run({ userId: WORKER, activate: true, reason: "KYC approved and training completed" }, ADMIN).catch(() => null);

  const provider = fake.rows("providers").get(WORKER);
  assert.ok(provider, "an existing document is not deleted");
  assert.equal(provider.isActivated, false, "restored to the value the decision read, not left activated");
  assert.equal(provider.userId, WORKER, "untouched metadata is preserved");
  assert.deepEqual(provider.metadata, { tier: "gold" }, "compensation does not clobber other fields");
});

test("S3d: the create branch is genuinely exercised (missing docs have no updateTime)", async () => {
  // Guards the fake's own fidelity, which is what made the create branch unreachable before: a fake that
  // reports an updateTime for a missing document can never trigger `create()`.
  const fake = new FakeFirestore(seeded({ providers: {} }));
  const snap = await fake.collection("providers").doc(WORKER).get();
  assert.equal(snap.exists, false);
  assert.equal(snap.updateTime, undefined, "a missing document has no updateTime, as the real SDK reports");
  const present = await fake.collection("providers").doc(WORKER).set({ a: 1 }).then(() =>
    fake.collection("providers").doc(WORKER).get()
  );
  assert.equal(present.exists, true);
  assert.ok(present.updateTime, "an existing document does have one");
});

// ---------------------------------------------------------------------------------------------
// GAP-008: the age gate at the callable boundary.
//
// These are end-to-end through `reviewWorkerApplication`, not unit tests of the policy: the policy
// has its own suite. What matters here is that the CALLABLE, which is the only path to an APPROVED
// `worker_kyc` row, actually consults it -- and that the refusal cannot be reached by a client that
// simply omits the fields.
// ---------------------------------------------------------------------------------------------

test("GAP-008: a worker recorded as under 18 cannot be approved, and nothing is written", async () => {
  // Someone who turns 18 next year. The date is on the KYC record, so the server decides on evidence
  // it holds rather than on anything the client says at approval time.
  const nextYear = new Date(Date.now());
  const underageDob = `${nextYear.getUTCFullYear() - 17}-01-01`;
  const fake = new FakeFirestore(
    seeded({ worker_kyc: { [WORKER]: { status: "PENDING_REVIEW", workerId: WORKER, dateOfBirth: underageDob, adultConfirmed: true } } })
  );
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const error = await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
    .then(() => null)
    .catch((e) => e);

  assert.ok(error, "an underage worker must not be approved");
  assert.equal(error.code, "failed-precondition");
  assert.equal(fake.rows("worker_kyc").get(WORKER).status, "PENDING_REVIEW", "the record is untouched");
  assert.equal(fake.rows("admin_audit").size, 0, "an approval that did not happen must not be audited as one");
});

test("GAP-008: an approval with no recorded age evidence is refused, not silently allowed", async () => {
  // The fail-closed direction: a client that never sends a date of birth must not get an approval.
  for (const kyc of [
    { status: "PENDING_REVIEW", workerId: WORKER },
    { status: "PENDING_REVIEW", workerId: WORKER, dateOfBirth: "" },
    { status: "PENDING_REVIEW", workerId: WORKER, dateOfBirth: "not-a-date", adultConfirmed: true },
  ]) {
    const fake = new FakeFirestore(seeded({ worker_kyc: { [WORKER]: kyc } }));
    const { lib } = await loadBackendWithFakeFirestore(fake);
    const error = await lib.reviewWorkerApplication
      .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN)
      .then(() => null)
      .catch((e) => e);
    assert.ok(error, `${JSON.stringify(kyc)} must be refused`);
    assert.equal(error.code, "failed-precondition");
  }
});

test("GAP-008: a genuinely adult worker IS approved -- the gate is not a wall", async () => {
  // The test that stops the gate being implemented as "always refuse", which would pass every test
  // above and break the product.
  const fake = new FakeFirestore(seeded({ worker_kyc: { [WORKER]: { status: "PENDING_REVIEW", workerId: WORKER, dateOfBirth: "1990-04-12", adultConfirmed: true } } }));
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const result = await lib.reviewWorkerApplication
    .run({ userId: WORKER, decision: "APPROVE", feedback: "ok" }, ADMIN);
  assert.equal(result.success, true);
  assert.equal(fake.rows("worker_kyc").get(WORKER).status, "APPROVED");
});
