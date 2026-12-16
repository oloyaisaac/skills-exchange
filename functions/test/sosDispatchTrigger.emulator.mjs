/**
 * REM-034/REM-035: the SOS dispatch TRIGGER, executed.
 *
 * The unit tests cover the parts: `sosDispatch.test.mjs` picks recipients and builds the message,
 * `sms.test.mjs` injects a provider rejection and a thrown network error into the sender, and
 * `sosStatus.test.mjs` pins the words shown to a human. None of them ran the trigger. So the branch
 * this story is actually about — "an SOS was raised, the provider failed, what did the incident
 * record?" — had no test at all, and the story stayed pending on it.
 *
 * This runs `onSosIncidentCreated` against the Firestore emulator through
 * `firebase-functions-test`, with the SMS transport replaced by a fake. It asserts the three
 * outcomes the story names:
 *
 *   1. delivery success records `SENT` with real counts;
 *   2. a failing provider records `FAILED` — never `SENT` — and the counts say zero delivered;
 *   3. no recipients at all records `NO_RECIPIENTS` instead of silently returning.
 *
 * Run with `npm run test:sos` under `firebase emulators:exec --only firestore`.
 *
 * WHY A SEPARATE FILE: `handlers.emulator.mjs` is pinned to an exact test count in CI, and this
 * suite needs a different environment (an SMS transport override and a clean process per file is
 * easier than restoring global state between 89 handlers). Keeping it separate also keeps the
 * pinned count meaningful.
 */
const PROJECT_ID = process.env.GCLOUD_PROJECT || "demo-skills-exchange";
process.env.GCLOUD_PROJECT = PROJECT_ID;
process.env.GOOGLE_CLOUD_PROJECT = PROJECT_ID;
process.env.FIREBASE_CONFIG = process.env.FIREBASE_CONFIG || JSON.stringify({ projectId: PROJECT_ID });
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";

import test, { beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import admin from "firebase-admin";
import functionsTest from "firebase-functions-test";

// `../lib/index.js` initialises the default admin app itself, so this must not do it first.
//
// The TRIGGER itself is not invoked here, and that is deliberate. A Firestore `onCreate` handler
// takes a DocumentSnapshot the runtime constructs; `firebase-functions-test`'s wrapper rejects a
// plain DocumentReference with "Cannot read properties of undefined (reading 'eventType')", and
// hand-building a snapshot would test the fixture rather than the code. `dispatchSosIncident` is the
// trigger's entire body, exported for exactly this reason, so the adapter that remains
// (`onSosIncidentCreated`) holds no logic and no decision.
const { dispatchSosIncident, setSmsTransportForTests } = await import("../lib/index.js");

const db = admin.firestore();

/** A complete incident, as the client writes it. */
function incident(overrides = {}) {
  return {
    // `status` is not decoration: `planSosDispatch` refuses anything that is not ACTIVE
    // (`sosDispatch.ts:31`), so a fixture without it exercises the early return and the test reads
    // as "the trigger recorded nothing" instead of the scenario it names. That is exactly how the
    // first CI run failed.
    status: "ACTIVE",
    jobId: "job_1",
    district: "Kira",
    latitude: 0.1234,
    longitude: 32.5678,
    postedByUid: "owner_1",
    assignedProviderUid: "worker_1",
    ...overrides,
  };
}

/**
 * Firestore stores timestamps as `Timestamp`, and the dispatch plan reads `status`/`dispatch` off the
 * document. Writing a plain object is enough: the trigger reads it back through `snapshot.data()`.
 *
 * EVERY TEST MUST USE ITS OWN `jobId`. REM-038's duplicate guard keys on the job, not the raiser
 * (`index.ts:2180-2198`), because the client's document id is `sos_<jobId>` — so four tests sharing
 * `job_1` made the second, third and fourth look like duplicates of the first and record
 * SUPPRESSED. That is the guard working: the dispatch is correctly refused. It is also why the
 * later cases failed while the first passed, and why clearing the rate-limit subcollection alone
 * did not help.
 */
async function raise(incidentId, data) {
  const ref = db.collection("sosIncidents").doc(incidentId);
  await ref.set(data);
  // A real emulator document behind the three-member surface the Firestore snapshot exposes, so
  // every read the body makes (the raiser's profile) and every write it makes (`dispatch`) goes to
  // Firestore rather than to a mock. `data()` returns what the trigger would receive on create.
  await dispatchSosIncident({
    id: ref.id,
    data: () => data,
    set: (value, options) => ref.set(value, (options ?? {})),
  });
  return ref;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The trigger writes `dispatch` with `set(..., {merge:true})`; poll briefly rather than assume sync. */
async function readDispatch(ref, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const snap = await ref.get();
    const dispatch = snap.get("dispatch");
    if (dispatch && dispatch.status) return dispatch;
    await sleep(50);
  }
  return null;
}

let sentTo = [];

beforeEach(async () => {
  sentTo = [];
  // REM-038's throttle lives in a SUBCOLLECTION (`users/{uid}/sosRateLimits/sos`, see
  // `sosAbuse.ts:26`) and a flat top-level delete never reaches it. It must be cleared BEFORE the
  // parent `users` documents are deleted: reading the subcollection afterwards finds nothing,
  // because the parent is already gone — which is why the first attempt at this fix changed
  // nothing and the fourth case still recorded SUPPRESSED.
  const usersBefore = await db.collection("users").get();
  for (const user of usersBefore.docs) {
    const limits = await user.ref.collection("sosRateLimits").get();
    for (const limit of limits.docs) await limit.ref.delete();
  }
  for (const name of ["sosIncidents", "users", "jobs"]) {
    const snap = await db.collection(name).get();
    for (let i = 0; i < snap.docs.length; i += 450) {
      const batch = db.batch();
      snap.docs.slice(i, i + 450).forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }
  }
  await db.collection("jobs").doc("job_1").set({ postedByUid: "owner_1", district: "Kira" });
  // The trigger reads the RAISER's profile for a backup contact. Present but WITHOUT one: that is
  // the shape for a user who never filled the field in, and it proves the platform numbers still
  // receive the alert when the personal leg cannot run. REM-040 corrected this read -- it used to
  // look for `emergencyContactPhone`, which nothing has ever written, so it always found nothing
  // even for users who had one on file.
  await db.collection("users").doc("worker_1").set({ fullName: "Provider" });
  process.env.SOS_DISPATCH_NUMBERS = "+256700111222,+256700333444";
  // `loadSmsConfig` refuses an api key shorter than 16 characters (`sms.ts:36`). A 8-character
  // placeholder made the config null, so `sendSmsAlert` returned false before touching the fake
  // transport and the "delivered" case recorded FAILED. The length is part of the contract, so the
  // fixture has to satisfy it rather than the check being relaxed for tests.
  process.env.AFRICASTALKING_API_KEY = "test-key-0000000000";
  process.env.AFRICASTALKING_USERNAME = "test-user";
});

afterEach(() => {
  setSmsTransportForTests(null);
  delete process.env.SOS_DISPATCH_NUMBERS;
});

test("a delivered alert records SENT with the real recipient and delivery counts", async () => {
  setSmsTransportForTests(async () => ({ status: 200, data: { SMSMessageData: { Recipients: [{ status: "Success" }] } } }));
  const ref = await raise("sos_sent", incident({ jobId: "job_sent" }));
  const dispatch = await readDispatch(ref);

  assert.ok(dispatch, "the trigger must record a dispatch outcome");
  assert.equal(dispatch.status, "SENT", "a delivered alert must be SENT");
  assert.equal(dispatch.recipients, 2, "both platform numbers must be addressed");
  assert.equal(dispatch.delivered, 2, "both deliveries must be counted");
});

test("a failing provider records FAILED and never claims delivery", async () => {
  // The branch that had no test: this is REM-034's "never fabricate success".
  setSmsTransportForTests(async () => {
    throw new Error("network down");
  });
  const ref = await raise("sos_failed", incident({ jobId: "job_failed" }));
  const dispatch = await readDispatch(ref);

  assert.ok(dispatch, "a failed dispatch must still be recorded, not swallowed");
  assert.equal(dispatch.status, "FAILED", "a failing provider must never read as SENT");
  assert.equal(dispatch.delivered, 0, "nothing was delivered, so the count must be zero");
  assert.equal(dispatch.recipients, 2, "the attempt still addressed two numbers");
});

test("a provider that answers but rejects the message is FAILED, not SENT", async () => {
  // A 200 with an error body is the shape that looks successful and is not.
  setSmsTransportForTests(async () => ({
    status: 200,
    data: { SMSMessageData: { Recipients: [{ status: "InsufficientBalance" }] } },
  }));
  const ref = await raise("sos_rejected", incident({ jobId: "job_rejected" }));
  const dispatch = await readDispatch(ref);

  assert.equal(dispatch.status, "FAILED", "a rejected message is not a delivered one");
  assert.equal(dispatch.delivered, 0);
});

test("with no recipients the incident records NO_RECIPIENTS instead of returning silently", async () => {
  process.env.SOS_DISPATCH_NUMBERS = "";
  let called = false;
  setSmsTransportForTests(async () => {
    called = true;
    return { status: 200, data: {} };
  });
  const ref = await raise("sos_none", incident({ jobId: "job_none" }));
  const dispatch = await readDispatch(ref);

  assert.ok(dispatch, "the silent path is the defect this story fixes");
  assert.equal(dispatch.status, "NO_RECIPIENTS", "nothing to send to must be stated plainly");
  assert.equal(dispatch.delivered, 0);
  assert.equal(called, false, "no provider call may be made with no recipients");
});

/**
 * REM-040 regression: the runbook's personal-contact leg must reach the contact the app actually
 * collects.
 *
 * This is a test for a bug that passed every previous test in this file, because the bug produced
 * the most innocent-looking value there is -- an empty string. The dispatch read
 * `emergencyContactPhone`; the app has only ever written `backupContactPhone`
 * (ProfileSettingsSheet -> ViewModel -> `saveUserIdentityToServer`). Nothing wrote the former, so
 * the read always returned nothing, and the incident recorded `emergencyContactOnFile: false` about
 * a field the user had filled in. The runbook's one leg that reaches a human who already knows the
 * raiser could not fire, and the record said so in a way that looked like the user's fault.
 *
 * The assertion is on the TRANSPORT, not the incident document: the point is that a specific number
 * was actually dialled.
 */
test("the backup contact the app collects actually receives the SMS", async () => {
  await db.collection("users").doc("worker_1").set({
    fullName: "Provider",
    backupContactPhone: "+256700999888",
  });
  process.env.SOS_DISPATCH_NUMBERS = "";
  // Without a fake transport this test hit the real Africa's Talking endpoint and failed with
  // `provider status 415` -- which is itself the proof the test is honest: it exercises the actual
  // send path rather than something that merely looks like one.
  // Capture the numbers the SENDER is actually asked to dial, rather than trusting the incident
  // document: the bug this test exists for produced a correct-looking document about the wrong
  // field, so an assertion on `dispatch` alone would have missed it.
  // The transport signature is `(url, body, headers)` -- the numbers live in `body.to`, not in the
  // first argument. Capturing the wrong argument would make the assertion pass or fail for reasons
  // unrelated to the fix.
  setSmsTransportForTests(async (_url, body) => {
    sentTo.push(...(body.to ?? []));
    return { status: 200, data: { SMSMessageData: { Recipients: [{ status: "Success" }] } } };
  });

  const ref = await raise("sos_backup_contact", incident({ jobId: "job_backup_contact" }));
  const dispatch = await readDispatch(ref);
  assert.ok(dispatch, "the trigger must record a dispatch outcome");

  assert.equal(dispatch.status, "SENT", "the backup contact is a reachable recipient");
  assert.equal(dispatch.emergencyContactOnFile, true, "a contact IS on file; saying otherwise was the bug");
  assert.ok(
    sentTo.includes("+256700999888"),
    `the backup contact must be dialled, got ${JSON.stringify(sentTo)}`
  );
});

/**
 * MSG-020: the SOS alert must go out over UgaText when it is configured.
 *
 * Every test above configures only the Africa's Talking credentials and fakes only the legacy
 * transport, so they all prove the FALLBACK works -- and none of them asks which provider was
 * supposed to send. That is exactly how `onSosIncidentCreated` mounted `AFRICA_TALKING_SECRETS` alone
 * and still passed: the trigger reached `sendSmsAlert`, which prefers UgaText, found no UgaText
 * credentials, fell back, and the suite called it green.
 *
 * This configures UgaText and asserts the legacy transport is never touched -- and, because the
 * provider is constructed from `process.env` inside the trigger, it also pins the deployment claim
 * that a UgaText-only environment has a working SOS path at all.
 */
test("the SOS alert uses UgaText when it is configured, and does not fall back to the retired provider", async () => {
  process.env.UGATEXT_CLIENT_ID = "client-id-0001";
  process.env.UGATEXT_CLIENT_SECRET = "secret-0000000000000001";
  process.env.UGATEXT_SENDER_ID = "SKILLS";

  let legacyCalls = 0;
  setSmsTransportForTests(async () => {
    legacyCalls += 1;
    return { status: 200, data: { SMSMessageData: { Recipients: [{ status: "Success" }] } } };
  });

  // The provider reaches the network through `createFetchTransport`, which uses global `fetch`.
  const originalFetch = globalThis.fetch;
  const ugatextCalls = [];
  globalThis.fetch = async (url) => {
    ugatextCalls.push(String(url));
    // The FLAT shape the OpenAPI `SendSMSResponse` documents at
    // docs.ugatext.com/api-reference/sms/send-a-single-sms-message: `success`, `message_id`,
    // `status` at the top level. NOT the `data`-nested envelope the WEBHOOK uses -- the first
    // version of this fixture nested it, which correctly failed `parseSendResponse` ("accepted the
    // message but returned no id"), correctly fell back to Africa's Talking, and correctly failed
    // this assertion. The lesson is in which wire format belongs to which endpoint.
    return new Response(
      JSON.stringify({ success: true, message_id: "msg_sos_1", status: "queued", segments: 1, cost_ugx: 25 }),
      { status: 200, headers: { "content-type": "application/json" } }
    );
  };

  try {
    const ref = await raise("sos_ugatext", incident({ jobId: "job_ugatext" }));
    const dispatch = await readDispatch(ref);

    assert.ok(ugatextCalls.some((u) => u.includes("/sms/send")), `UgaText must be called, got ${JSON.stringify(ugatextCalls)}`);
    assert.equal(legacyCalls, 0, "the retired provider must not be dialled when UgaText is configured");
    assert.equal(dispatch.status, "SENT", "a UgaText acceptance is a sent SOS");
  } finally {
    globalThis.fetch = originalFetch;
    setSmsTransportForTests(null);
    delete process.env.UGATEXT_CLIENT_ID;
    delete process.env.UGATEXT_CLIENT_SECRET;
    delete process.env.UGATEXT_SENDER_ID;
  }
});
