/**
 * R15c regression: guarantor reuse detection must not depend on how many guarantors exist.
 *
 * The original defect (seen at `f9b67a7^:functions/src/index.ts:3194`) was
 * `db.collection("guarantors").limit(500).get()` -- an UNORDERED capped read standing in for "everybody
 * already on file". Two things were wrong with it, and both are regressions this file pins:
 *
 *   1. the cap is a correctness bound, not a performance guard: once the collection held more than 500
 *      records, a reused guarantor sitting past the first 500 was invisible and the submission was
 *      ACCEPTED. A collusion rule that silently stops working as the platform grows is worse than no
 *      rule, because nothing in the response says the answer was partial;
 *   2. the read was unordered, so which 500 rows were inspected was arbitrary.
 *
 * These tests drive the REAL compiled callable (`lib/index.js` -> `submitGuarantorVerification`) with a
 * Firestore substitute installed at exactly one boundary (`admin.firestore()`). Everything above that
 * boundary is production code, including `loadPriorGuarantors` and the queries it builds -- which is
 * what makes the tests capable of failing if the capped read is put back.
 *
 * Why not the emulator: it needs the firebase CLI plus a JVM and downloads a jar on first run; neither
 * is available in this environment. The substitute models the behaviours the production queries rely on
 * (see `test/support/fakeFirestore.mjs`), and the same callables are exercised against the real
 * Firestore emulator in CI by `test/handlers.emulator.mjs`.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

import {
  FakeFirestore,
  loadBackendWithFakeFirestore,
  rejectionCodes,
} from "../support/fakeFirestore.mjs";

const require = createRequire(import.meta.url);
const { ninFingerprint } = require("../../lib/pii.js");
const { CONSENT_VERSION } = require("../../lib/compliance.js");
const { phoneKey } = require("../../lib/guarantorIntake.js");

const SALT = "regression-salt-0123456789abcdef";
const REUSED_NINS = ["NIN-REUSED-0001", "NIN-REUSED-0002"];
/** One more than the old cap, so the reused records cannot be inside it. */
const UNRELATED_COUNT = 501;

process.env.PII_SALT = SALT;

function guarantorRow(workerKycId, nin, phone) {
  return {
    workerKycId,
    ninFingerprintHash: ninFingerprint(nin, SALT),
    phoneKey: phoneKey(phone),
    nationalIdNumber: nin,
  };
}

/** A submission whose two guarantors are both already on file against OTHER workers. */
function reusedSubmission() {
  return {
    consentVersion: CONSENT_VERSION,
    guarantors: REUSED_NINS.map((nin, index) => ({
      nationalIdNumber: nin,
      phoneNumber: `07590000${index}0`,
      fullName: `Reused Guarantor ${index}`,
      consentProvided: true,
      id: `g_reused_${index}`,
      guarantorPhotoStoragePath: `users/w_new/g${index}a.jpg`,
      workerWithGuarantorPhotoStoragePath: `users/w_new/g${index}b.jpg`,
    })),
  };
}

/**
 * Seed a store where the two reused guarantors are written LAST, after `UNRELATED_COUNT` unrelated
 * records. An unordered capped read returns the first N documents in store order, so with the old
 * implementation the reused rows are outside the window and the callable accepts the submission.
 */
function seed(overrides = {}) {
  const fake = new FakeFirestore();
  const rows = {};

  for (let index = 0; index < UNRELATED_COUNT; index += 1) {
    rows[`g_unrelated_${String(index).padStart(4, "0")}`] = guarantorRow(
      `other_worker_${index}`,
      `NIN-UNRELATED-${index}`,
      `07${String(10000000 + index)}`
    );
  }
  REUSED_NINS.forEach((nin, index) => {
    rows[`g_reused_${index}`] = guarantorRow(`victim_worker_${index}`, nin, `07590000${index}0`);
  });

  fake.seedCollection("guarantors", { ...rows, ...(overrides.guarantors ?? {}) });
  fake.seedCollection(`users/w_new/guarantor_consents`, {
    [CONSENT_VERSION]: { recordedAt: Date.now() },
  });
  fake.seedCollection("users", {
    w_new: { nationalIdNumber: "NIN-NEW-WORKER", phoneNumber: "0700111222" },
    ...(overrides.users ?? {}),
  });
  return fake;
}

async function submit(fake, payload = reusedSubmission(), uid = "w_new") {
  const { lib } = await loadBackendWithFakeFirestore(fake);
  try {
    const result = await lib.submitGuarantorVerification.run(payload, {
      auth: { uid, token: {} },
    });
    return { accepted: true, result };
  } catch (error) {
    return { accepted: false, error };
  }
}

test("reuse is refused even when the reused records sit past the old 500-record cap", async () => {
  const fake = seed();
  assert.equal(fake.rows("guarantors").size, UNRELATED_COUNT + REUSED_NINS.length);

  const outcome = await submit(fake);

  assert.equal(
    outcome.accepted,
    false,
    "a reused guarantor must be refused however many guarantors exist; accepting here IS the bug"
  );
  assert.equal(outcome.error.code, "failed-precondition");
  assert.deepEqual(rejectionCodes(outcome.error), [
    "GUARANTOR_ALREADY_USED",
    "GUARANTOR_ALREADY_USED",
  ]);
});

test("the query path reads every reused record, not a truncated prefix", async () => {
  // The refusal above is the user-visible property; this pins the mechanism so a future change cannot
  // satisfy the property by accident while re-introducing a cap.
  const fake = seed();
  const outcome = await submit(fake);
  assert.equal(outcome.accepted, false);

  for (const id of ["g_reused_0", "g_reused_1"]) {
    assert.ok(
      fake.queriedDocIds.has(id),
      `${id} was never returned to the production code -- the reuse check answered from a partial set`
    );
  }
});

test("the guarantor reads carry no arbitrary collection-wide cap", async () => {
  // The old defect was `.limit(500)` with no filter. Assert the absence of that shape rather than the
  // presence of the new one, so a different (but still complete) strategy cannot fail this test.
  const fake = seed();
  await submit(fake);

  const reads = fake.reads.filter((read) => read.collection === "guarantors");
  assert.ok(reads.length > 0, "the reuse check must read the guarantors collection at all");

  const unfiltered = reads.filter((read) => (read.filters ?? []).length === 0);
  assert.deepEqual(
    unfiltered,
    [],
    `the reuse check read the whole collection without a filter: ${JSON.stringify(unfiltered)}`
  );
});

test("a submission with no reuse is still accepted when the store holds far more than 500 rows", async () => {
  // Positive control: proves the tests above fail for the reuse reason and not because the harness
  // refuses everything at this size.
  const fake = seed();
  const payload = {
    consentVersion: CONSENT_VERSION,
    guarantors: ["NIN-FRESH-0001", "NIN-FRESH-0002"].map((nin, index) => ({
      nationalIdNumber: nin,
      phoneNumber: `07880000${index}0`,
      fullName: `Fresh Guarantor ${index}`,
      consentProvided: true,
      id: `g_fresh_${index}`,
      guarantorPhotoStoragePath: `users/w_new/f${index}a.jpg`,
      workerWithGuarantorPhotoStoragePath: `users/w_new/f${index}b.jpg`,
    })),
  };

  const outcome = await submit(fake, payload);
  assert.equal(
    outcome.accepted,
    true,
    `unexpected refusal: ${outcome.error?.message ?? ""} ${JSON.stringify(rejectionCodes(outcome.error ?? {}))}`
  );
  assert.equal(fake.rows("guarantors").has("g_fresh_0"), true);
  assert.equal(fake.rows("guarantors").has("g_fresh_1"), true);
});

test("a legacy record with no fingerprint hash is still matched by its plaintext NIN", async () => {
  // The second half of `loadPriorGuarantors`: rows written before the fingerprint column existed must
  // be hashed and compared, not grandfathered in. Those rows sit behind a `== ""` filter, so they are
  // found regardless of collection size -- this test proves the legacy path is wired, and stays green
  // when the cap above is restored (which is why it is separate from the reuse assertions).
  const fake = seed({
    guarantors: {
      g_legacy_0: {
        workerKycId: "legacy_victim_0",
        // Deliberately empty: predates the fingerprint column.
        ninFingerprintHash: "",
        phoneKey: "",
        nationalIdNumber: REUSED_NINS[0],
      },
    },
  });
  // Remove the fingerprinted twin so only the legacy row can establish reuse.
  fake.rows("guarantors").delete("g_reused_0");

  const outcome = await submit(fake);

  assert.equal(outcome.accepted, false, "a legacy duplicate must not be grandfathered in");
  assert.ok(rejectionCodes(outcome.error).includes("GUARANTOR_ALREADY_USED"));
  assert.ok(fake.queriedDocIds.has("g_legacy_0"), "the legacy row was never inspected");
});

test("the refusal names no identity number in its message", async () => {
  const fake = seed();
  const outcome = await submit(fake);
  assert.equal(outcome.accepted, false);
  const message = outcome.error.message;
  for (const nin of REUSED_NINS) {
    assert.equal(message.includes(nin), false, `the refusal echoed ${nin}`);
  }
});
