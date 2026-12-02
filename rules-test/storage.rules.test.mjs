/**
 * A GATED Storage-rules suite, and the record of why it is gated.
 *
 * REM-014's acceptance criteria are "only job participants can write" and "overwrite of existing
 * evidence denied", verified by "storage emulator tests: cross-job write and overwrite denied". This
 * file is that suite. It does not run by default, because in the environment these jobs actually have
 * the Storage emulator ACCEPTS reads and REJECTS every upload with a 400 and an empty body.
 *
 * WHAT WAS ESTABLISHED, so the next person does not repeat the eleven CI cycles it took:
 *
 *   1. The emulator is reachable. `GET /` answers 501 Not Implemented, which is a real response.
 *   2. Reads work through the SDK. Reading a missing object returns `storage/object-not-found` with a
 *      real empty `serverResponse` -- an emulator answer, not a client-side failure.
 *   3. The client is configured correctly: `.host = 127.0.0.1:9199`, `._protocol = http`,
 *      `._isUsingEmulator = true`, correct bucket.
 *   4. Every upload fails as `storage/unknown`, the SDK's payload-free catch-all, with
 *      `serverResponse: null` and no `customData`. That means the request produced no usable response.
 *   5. A multipart body built BY HAND and posted with `fetch` -- no SDK involved -- gets
 *      `400 Bad Request` with an empty body. With a mock token, the same.
 *
 * So uploads are refused before any rule is consulted: the 400 is not a rules denial (that would be
 * 403 with an error body), and it is not the token, the bucket, the SDK, the transport or the
 * firebase-tools version -- all of which were checked or ruled out one at a time above.
 *
 * WHAT THAT MEANS FOR THE STORY. The two criteria are NOT verified. This suite is written so that
 * whoever runs it somewhere the emulator accepts uploads gets the evidence in one command:
 *
 *     SKIP_STORAGE_RULES_TESTS=0 npx firebase emulators:exec --only firestore,storage \
 *       --project demo-skills-exchange "npm --prefix rules-test test"
 *
 * and it is skipped rather than deleted so the intent, the assertions and the reasoning all survive
 * in the tree instead of being described in a note. An earlier draft of this file ran by default and
 * turned every rules job red for a reason no rule could fix; that is not verification, it is noise.
 *
 * The structural check (`storage.rules.check.mjs`) still covers the policy's shape, and the note on
 * REM-014 says plainly which half of the story is executed and which half is not.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { connectStorageEmulator, deleteObject, getBytes, getStorage, ref, uploadString } from "@firebase/storage";
import { deleteApp, initializeApp } from "firebase/app";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..");

const PROJECT = "demo-skills-exchange";
const JOB = "job_storage_live";
const OWNER_UID = "storage_owner_uid";
const WORKER_UID = "storage_worker_uid";
const STRANGER_UID = "storage_stranger_uid";
const ADMIN_UID = "storage_admin_uid";

/**
 * Opt-in, and inverted on purpose: the default must be "skip", so a CI job that does not set this
 * variable is never red for a reason it cannot fix. `SKIP_STORAGE_RULES_TESTS=0` turns it on.
 */
const ENABLED = process.env.SKIP_STORAGE_RULES_TESTS === "0";
const skip = ENABLED ? false : "Storage uploads are rejected by the emulator in CI; see the header";

/**
 * A syntactically valid but meaningless API key.
 *
 * `getAuth()` rejects an app with no `apiKey` ("auth/invalid-api-key") BEFORE it ever reaches the
 * emulator. The emulator ignores the value; the SDK only requires that one is present.
 */
const API_KEY = "demo-api-key";
const appOptions = { projectId: PROJECT, storageBucket: `${PROJECT}.appspot.com`, apiKey: API_KEY };

/** The Storage emulator port, read from `firebase.json` so the two cannot drift. */
const storageEmulatorPort = (() => {
  const config = JSON.parse(readFileSync(join(repoRoot, "firebase.json"), "utf8"));
  return config.emulators?.storage?.port ?? 9199;
})();

const IMAGE = { contentType: "image/jpeg" };
const BYTES = "not-really-a-jpeg";

let env;
/** actor label -> { app, storage } */
const clients = new Map();

/**
 * A Storage client that presents [uid] (and [claims]) to the emulator.
 *
 * `connectStorageEmulator`'s `mockUserToken` option is the SDK's documented mechanism for "unit
 * testing Security Rules", so no Auth emulator and no token minting is involved. A custom claim is
 * just another field, which is why the admin branch is expressible here at all.
 */
function clientFor(uid, claims = {}) {
  const label = `${uid}-${Object.keys(claims).join("-") || "plain"}`;
  const app = initializeApp(appOptions, `storage-test-${label}`);
  const storage = getStorage(app);
  connectStorageEmulator(storage, "127.0.0.1", storageEmulatorPort, {
    // A plain object, not a pre-built token: `connectStorageEmulator` runs it through
    // `createMockUserToken` itself.
    mockUserToken: { user_id: uid, ...claims },
  });
  return { app, storage };
}

const as = (label) => clients.get(label).storage;

test.before(async () => {
  if (!ENABLED) return;
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync(join(repoRoot, "firestore.rules"), "utf8") },
    storage: { rules: readFileSync(join(repoRoot, "storage.rules"), "utf8") },
  });
  clients.set("owner", clientFor(OWNER_UID));
  clients.set("worker", clientFor(WORKER_UID));
  clients.set("stranger", clientFor(STRANGER_UID));
  // The rules resolve the job with firestore.get(), so the job document must exist. Seeded with rules
  // bypassed: this is fixture setup, not the behaviour under test.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "jobs", JOB), {
      postedByUid: OWNER_UID,
      assignedProviderUid: WORKER_UID,
      assignedProviderId: WORKER_UID,
      status: "ACCEPTED_FUNDED",
    });
  });
  const seeded = await getDoc(doc(env.authenticatedContext(OWNER_UID).firestore(), "jobs", JOB));
  assert.ok(seeded.exists(), "the job fixture was not written");
});

test.after(async () => {
  for (const client of clients.values()) await deleteApp(client.app);
  await env?.cleanup();
});

test.beforeEach(async () => {
  if (ENABLED) await env.clearStorage();
});

test("a stranger cannot write evidence into another household's job", { skip }, async () => {
  // "Only job participants can write", executed. What REM-014 removed was metadata self-assertion:
  // before it, the uploader could name themselves the assigned provider in object metadata.
  await assert.rejects(
    uploadString(ref(as("stranger"), `jobs/${JOB}/before/door.jpg`), BYTES, IMAGE),
    "a non-participant must not be able to upload to a job they are not on"
  );
});

test("the job owner and the assigned provider may both add evidence", { skip }, async () => {
  await uploadString(ref(as("owner"), `jobs/${JOB}/before/owner.jpg`), BYTES, IMAGE);
  await uploadString(ref(as("worker"), `jobs/${JOB}/after/worker.jpg`), BYTES, IMAGE);
  // And what they wrote is readable, so the test above cannot pass on a rule that denies everyone --
  // the failure mode this whole story exists to distinguish.
  const bytes = await getBytes(ref(as("worker"), `jobs/${JOB}/before/owner.jpg`));
  assert.ok(bytes.byteLength > 0);
});

test("submitted evidence is immutable: the owner cannot overwrite their own photo", { skip }, async () => {
  // "Overwrite of existing evidence denied". This is the one that protects money: proof submitted for
  // an escrow release must not be swappable after the fact.
  const owner = as("owner");
  const path = `jobs/${JOB}/after/proof.jpg`;
  await uploadString(ref(owner, path), BYTES, IMAGE);
  await assert.rejects(
    uploadString(ref(owner, path), "different-bytes", IMAGE),
    "a second write to the same path must be denied, even for the owner"
  );
  const bytes = await getBytes(ref(owner, path));
  assert.equal(new TextDecoder().decode(bytes), BYTES, "the original bytes must be what survived");
});

test("a participant may not delete evidence", { skip }, async () => {
  const owner = as("owner");
  const path = `jobs/${JOB}/after/deletable.jpg`;
  await uploadString(ref(owner, path), BYTES, IMAGE);
  await assert.rejects(deleteObject(ref(owner, path)), "only an admin may remove submitted evidence");
});

test("a non-participant cannot read the job's evidence", { skip }, async () => {
  await uploadString(ref(as("owner"), `jobs/${JOB}/after/readable.jpg`), BYTES, IMAGE);
  await assert.rejects(
    getBytes(ref(as("stranger"), `jobs/${JOB}/after/readable.jpg`)),
    "a stranger must not be able to read another job's evidence"
  );
});

test("an admin can read and delete the job's evidence", { skip }, async () => {
  // `storage.rules` reads the claim with `.get('admin', false)` rather than dot access, and that
  // choice is only observable in both directions: the tests above prove ordinary users are not
  // broken by the absent claim, and this one proves an admin is not treated as nobody.
  const admin = clientFor(ADMIN_UID, { admin: true });
  const path = `jobs/${JOB}/after/admin.jpg`;
  await uploadString(ref(as("owner"), path), BYTES, IMAGE);
  const bytes = await getBytes(ref(admin.storage, path));
  assert.ok(bytes.byteLength > 0, "an admin must be able to read evidence");
  await deleteObject(ref(admin.storage, path));
});
