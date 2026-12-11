/**
 * REM-098: optional consent on the live path — through the callables, not the pure core.
 *
 * `docs/TRUST_SAFETY_GAP_MATRIX.md` §3 said the required/optional separation was "still missing from
 * the wired path", and it was right: `buildConsentRecord` took exactly three required keys and no
 * callable accepted a marketing purpose at all. Nothing unlawful shipped (no code sends marketing),
 * but the first marketing message would have found no consent to consult.
 *
 * The pure-core tests in `compliance.test.mjs` pin the record shape. These pin the three things only a
 * callable test can show:
 *
 *   1. `recordConsent` actually passes `optional` through, rather than dropping it — the failure mode
 *      that looks like success to the client.
 *   2. Each optional purpose is written on its OWN path, so recording one decision does not erase
 *      another. `{ merge: true }` merges at the top level, so writing `optional` as an object would.
 *   3. `withdrawOptionalConsent` stops marketing without touching the required grants — the §7 property
 *      that a person never has to give up their account standing to stop a category of message.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { FakeFirestore, loadBackendWithFakeFirestore, errorCodeAndDetails } from "../support/fakeFirestore.mjs";

const USER = (uid = "user_1") => ({ auth: { uid, token: { uid, auth_time: Math.floor(Date.now() / 1000) } } });
const VERSION = "2026-11-19";
const GRANTS = { terms: true, privacy: true, dataProcessing: true };

/**
 * The consent document for a uid, as the fake stored it.
 *
 * `FakeFirestore` IS the store (it is the `db` the backend loads), so the read goes through the same
 * `collection/doc/get` surface the production code uses -- including the dotted-field resolution.
 */
async function consentDoc(fake, uid = "user_1", version = VERSION) {
  return fake.collection("users").doc(uid).collection("consents").doc(version).get();
}

async function refusal(promise) {
  try {
    await promise;
  } catch (error) {
    return errorCodeAndDetails(error);
  }
  assert.fail("the callable resolved; it must have refused");
}

test("REM-098: recordConsent records a marketing grant and echoes it back", async () => {
  const fake = new FakeFirestore({});
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const result = await lib.recordConsent.run(
    { version: VERSION, grants: GRANTS, optional: { marketing: true } },
    USER()
  );

  // The echo matters: a client that sends a purpose and gets no acknowledgement cannot tell whether it
  // was stored, and the next thing it does is ask the person again.
  assert.deepEqual(result.optional, { marketing: true });

  const doc = await consentDoc(fake);
  assert.ok(doc.exists);
  assert.equal(doc.get("optional.marketing.granted"), true);
  assert.equal(doc.get("optional.marketing.decidedAt"), result.acceptedAt);
  // The required grants are still exactly the required grants.
  assert.deepEqual(doc.get("grants"), GRANTS);
});

test("REM-098: recordConsent records a refusal as a decision", async () => {
  const fake = new FakeFirestore({});
  const { lib } = await loadBackendWithFakeFirestore(fake);

  await lib.recordConsent.run(
    { version: VERSION, grants: GRANTS, optional: { marketing: false } },
    USER()
  );

  // `false` must reach the database as `false`. If the write path coerced or skipped falsy values, the
  // record would say "never asked" about someone who had said no — and a later marketing send would
  // look permitted.
  const doc = await consentDoc(fake);
  assert.equal(doc.get("optional.marketing.granted"), false);
});

test("REM-098: a consent write does not erase an optional decision it did not name", async () => {
  // This is the property the granular write exists for, and the first version of this test did not
  // prove it: with a single purpose in the live vocabulary, writing `optional` as one object happens
  // to destroy nothing, so the test passed against BOTH implementations. A vacuous test is worse than
  // none -- it claims coverage of the exact bug it cannot see.
  //
  // So the document is seeded with a SECOND decision already recorded, which is what any document will
  // contain the day a second purpose is offered (`consentLedger.ts` models marketing, promotional and
  // research; only marketing is live today). `{ merge: true }` merges at the TOP level, so writing
  // `optional` as one object replaces that map wholesale and silently drops the other decision -- and
  // nothing fails, the document is just quietly wrong.
  const decidedAt = Date.now() - 60_000;
  const fake = new FakeFirestore({
    "users/user_1/consents": {
      [VERSION]: {
        version: VERSION,
        acceptedAt: decidedAt,
        grants: GRANTS,
        source: "unverified_client",
        optional: {
          marketing: { granted: true, decidedAt },
          promotional: { granted: true, decidedAt },
        },
      },
    },
  });
  const { lib } = await loadBackendWithFakeFirestore(fake);

  await lib.recordConsent.run({ version: VERSION, grants: GRANTS, optional: { marketing: false } }, USER());

  const stored = (await consentDoc(fake)).get("optional");
  // The named purpose changed...
  assert.equal(stored.marketing.granted, false);
  // ...and the unnamed one is still exactly as it was. A field the request did not mention must never
  // be destroyed by it; that is the same rule that made the old `merge: false` write a correctness bug.
  assert.deepEqual(stored.promotional, { granted: true, decidedAt });
});

test("REM-098: recordConsent refuses an unknown optional purpose instead of dropping it", async () => {
  const fake = new FakeFirestore({});
  const { lib } = await loadBackendWithFakeFirestore(fake);

  const refused = await refusal(
    lib.recordConsent.run({ version: VERSION, grants: GRANTS, optional: { tracking: true } }, USER())
  );
  assert.equal(refused.code, "invalid-argument");
  assert.match(refused.message, /unknown optional consent purpose/);
  // Nothing was written: a partial consent record is worse than none.
  assert.equal((await consentDoc(fake)).exists, false);
});

test("REM-098: an unauthenticated caller cannot record optional consent", async () => {
  const fake = new FakeFirestore({});
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const refused = await refusal(
    lib.recordConsent.run({ version: VERSION, grants: GRANTS, optional: { marketing: true } }, {})
  );
  assert.equal(refused.code, "unauthenticated");
});

test("REM-098: withdrawOptionalConsent stops marketing and keeps the required consent", async () => {
  const fake = new FakeFirestore({});
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.recordConsent.run({ version: VERSION, grants: GRANTS, optional: { marketing: true } }, USER());

  const result = await lib.withdrawOptionalConsent.run({ version: VERSION, purpose: "marketing" }, USER());

  assert.equal(result.granted, false);
  assert.equal(result.alreadyWithdrawn, false);
  const doc = await consentDoc(fake);
  assert.equal(doc.get("optional.marketing.granted"), false);
  // The point of the whole callable: the required consent survives. `withdrawConsent` would have set
  // `revokedAt` here and ended the lawful basis for the service.
  assert.equal(doc.get("revokedAt"), undefined);
  assert.deepEqual(doc.get("grants"), GRANTS);
});

test("REM-098: a second marketing withdrawal is idempotent", async () => {
  const fake = new FakeFirestore({});
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.recordConsent.run({ version: VERSION, grants: GRANTS, optional: { marketing: true } }, USER());
  await lib.withdrawOptionalConsent.run({ version: VERSION, purpose: "marketing" }, USER());

  const again = await lib.withdrawOptionalConsent.run({ version: VERSION, purpose: "marketing" }, USER());
  assert.equal(again.alreadyWithdrawn, true);
  assert.equal((await consentDoc(fake)).get("optional.marketing.granted"), false);
});

test("REM-098: a required purpose cannot be withdrawn through the optional callable", async () => {
  const fake = new FakeFirestore({});
  const { lib } = await loadBackendWithFakeFirestore(fake);
  await lib.recordConsent.run({ version: VERSION, grants: GRANTS }, USER());

  const refused = await refusal(
    lib.withdrawOptionalConsent.run({ version: VERSION, purpose: "service_delivery" }, USER())
  );
  assert.equal(refused.code, "invalid-argument");
  assert.match(refused.message, /not an optional consent purpose/);
  // And the required consent was not touched by the attempt.
  assert.equal((await consentDoc(fake)).get("revokedAt"), undefined);
});

test("REM-098: an optional withdrawal against a version never accepted is refused", async () => {
  const fake = new FakeFirestore({});
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const refused = await refusal(
    lib.withdrawOptionalConsent.run({ version: "2020-01-01", purpose: "marketing" }, USER())
  );
  // Refused rather than created: a withdrawal is a fact about a relationship that has to have existed.
  assert.equal(refused.code, "not-found");
});

test("REM-098: an unauthenticated caller cannot withdraw optional consent", async () => {
  const fake = new FakeFirestore({});
  const { lib } = await loadBackendWithFakeFirestore(fake);
  const refused = await refusal(
    lib.withdrawOptionalConsent.run({ version: VERSION, purpose: "marketing" }, {})
  );
  assert.equal(refused.code, "unauthenticated");
});
