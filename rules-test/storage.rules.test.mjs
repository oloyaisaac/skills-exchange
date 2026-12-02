/**
 * REM-014: job evidence in Cloud Storage is authorized from the Firestore job document, and a
 * submitted object cannot be replaced.
 *
 * The story's acceptance criteria are "only job participants can write" and "overwrite of existing
 * evidence denied", verified by "storage emulator tests: cross-job write and overwrite denied". The
 * rule was written and then described as source-only: `storage.rules.check.mjs` is deliberately a
 * STRUCTURAL check, because `@firebase/rules-unit-testing` has no Storage support. That left both
 * criteria unexecuted, which is what this file fixes.
 *
 * The distinction is not academic. A structural check can confirm a `match /jobs` block exists and
 * that `allow update` is not `true`; it cannot tell you whether the authorization helper actually
 * resolves. `storage.rules` even carries a comment about `request.auth.token.admin` ERRORING — which
 * denies everyone, the owner included, while reading as "secure" in the source. Only execution
 * distinguishes a rule that denies strangers from a rule that denies everybody.
 *
 * HOW THIS AUTHENTICATES, and why it is not obvious:
 * `@firebase/storage` sends `Authorization: Firebase <idToken>` and the Storage emulator evaluates
 * `storage.rules` against that token's claims. There is no hooks API for Storage in
 * rules-unit-testing v4, so the tokens come from the AUTH emulator: each actor signs in anonymously
 * and the emulator mints a real token whose `uid` is that actor's.
 *
 * The ADMIN branch is deliberately not tested here. It needs a custom claim, which cannot be
 * self-asserted — the Auth emulator will not mint one from an anonymous sign-in, and test-environment
 * rules cannot add one. See the note above `test.before` for what covers it instead.
 *
 * Run with the Firestore AND Auth AND Storage emulators: the rule dereferences the job document with
 * `firestore.get()`, so Firestore must be up for any of this to mean anything.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { deleteObject, getBytes, getStorage, ref, uploadString } from "@firebase/storage";
import { connectAuthEmulator, getAuth, signInAnonymously } from "@firebase/auth";
import { deleteApp, initializeApp } from "firebase/app";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..");

const PROJECT = "demo-skills-exchange";
const JOB = "job_storage_live";

/**
 * A syntactically valid but meaningless API key.
 *
 * `getAuth()` rejects an app with no `apiKey` ("auth/invalid-api-key") BEFORE it ever reaches the
 * emulator -- which is what the first CI run reported, at `initializeApp`, not at any rule. The
 * emulator ignores the value; the SDK only requires that one is present.
 */
const API_KEY = "demo-api-key";

/** App options shared by every client, so the key above cannot be forgotten in one place only. */
const appOptions = { projectId: PROJECT, storageBucket: `${PROJECT}.appspot.com`, apiKey: API_KEY };

/**
 * The Auth emulator port, read from `firebase.json` so the two cannot drift.
 *
 * Storage is deliberately absent: `getStorage()` discovers it from FIREBASE_STORAGE_EMULATOR_HOST,
 * which `initializeTestEnvironment` sets from this same config. Reading the port here as well would
 * be a second source of truth for a value nothing would then use.
 */
const authEmulatorPort = (() => {
  const config = JSON.parse(readFileSync(join(repoRoot, "firebase.json"), "utf8"));
  return config.emulators?.auth?.port ?? 9099;
})();

const IMAGE = { contentType: "image/jpeg" };
const BYTES = "not-really-a-jpeg";

let env;
/** actor label -> Storage instance already signed in AS that actor. */
const clients = new Map();

/**
 * Sign an actor in to a private Auth instance bound to a dedicated app, then return that app's Storage
 * and the uid the emulator assigned.
 *
 * One app per actor, deliberately: `getAuth()` is a singleton per app, so reusing one app would mean
 * the last sign-in wins and every test would run as the same user — exactly the failure mode that
 * lets an authorization suite pass while proving nothing.
 *
 * The uid is DERIVED, not chosen. Anonymous sign-in has the emulator mint the uid, so the job fixture
 * is seeded with whatever uid comes back; asserting a uid this code picked would fail on the first
 * run for a reason that has nothing to do with the rule.
 */
async function clientFor(label) {
  const app = initializeApp(appOptions, `storage-test-${label}`);
  const auth = getAuth(app);
  connectAuthEmulator(auth, `http://127.0.0.1:${authEmulatorPort}`, { disableWarnings: true });
  const credential = await signInAnonymously(auth);
  const uid = credential.user.uid;
  assert.ok(uid, `${label} did not receive a uid from the auth emulator`);
  // NO connectStorageEmulator CALL HERE, and that is the fix for `storage/unknown`.
  //
  // `getStorage()` itself reads FIREBASE_STORAGE_EMULATOR_HOST -- which `initializeTestEnvironment`
  // sets to the configured storage host -- and connects the emulator during construction. Calling
  // connectStorageEmulator afterwards reaches a component that is already connected, and the failure
  // surfaces not as "already connected" but as `storage/unknown` on every upload, which reads like a
  // rules denial and is not one. Two CI cycles went to that.
  const storage = getStorage(app);
  return { app, storage, uid };
}

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync(join(repoRoot, "firestore.rules"), "utf8") },
    storage: { rules: readFileSync(join(repoRoot, "storage.rules"), "utf8") },
  });
  // Sign in first: the fixture needs the uids the emulator actually assigned.
  for (const label of ["owner", "worker", "stranger"]) {
    clients.set(label, await clientFor(label));
  }
  // The rules resolve the job with firestore.get(), so the job document must exist. Seeded with rules
  // bypassed: this is fixture setup, not the behaviour under test. `assignedProviderUid` is the
  // WORKER's real uid -- the field the rule authorizes against.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "jobs", JOB), {
      postedByUid: clients.get("owner").uid,
      assignedProviderUid: clients.get("worker").uid,
      assignedProviderId: clients.get("worker").uid,
      status: "ACCEPTED_FUNDED",
    });
  });
  // Prove the fixture is what the rule will see. If this read were denied, every assertion below
  // would fail for a reason unrelated to the rule.
  const seeded = await getDoc(doc(asOwner(env), "jobs", JOB));
  assert.ok(seeded.exists(), "the job fixture was not written");
});

/** Firestore access as the owner, for the fixture sanity check only. */
function asOwner(testEnv) {
  return testEnv.authenticatedContext(clients.get("owner").uid).firestore();
}

const as = (label) => clients.get(label).storage;

test.after(async () => {
  // Every client app holds a live Auth listener and an emulator connection. Leaving them open keeps
  // the process alive after the last assertion, which `node --test` reports as the whole run hanging
  // rather than as this file's leak.
  for (const client of clients.values()) await deleteApp(client.app);
  await env?.cleanup();
});

test.beforeEach(async () => {
  await env.clearStorage();
});

test("DIAGNOSTIC: what does the storage emulator actually answer", async () => {
  // Temporary. `storage/unknown` is the SDK's catch-all and carries no payload, so the only way to
  // tell 400 (bad request) from 403 (denied) from 404 (wrong bucket) is to make the request myself.
  const owner = clients.get("owner");
  const token = await owner.app && (await import("@firebase/auth")).getAuth(owner.app).currentUser.getIdToken();
  const url = `http://127.0.0.1:${process.env.FIREBASE_STORAGE_EMULATOR_HOST?.split(":")[1] ?? "9199"}/v0/b/${PROJECT}.appspot.com/o`;
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Firebase ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: "jobs/probe.txt" }),
  });
  const text = await response.text();
  console.log("PROBE", url, "->", response.status, text.slice(0, 400));
  console.log("PROBE env host:", process.env.FIREBASE_STORAGE_EMULATOR_HOST);
  // Try the plausible bucket names, so the answer names the right one instead of needing another run.
  for (const bucket of [PROJECT, `${PROJECT}.appspot.com`, "demo-skills-exchange.firebasestorage.app"]) {
    const probeUrl = `http://127.0.0.1:9199/v0/b/${bucket}/o`;
    const r = await fetch(probeUrl, {
      method: "POST",
      headers: { Authorization: `Firebase ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: `jobs/probe-${bucket}.txt` }),
    });
    console.log("PROBE bucket", bucket, "->", r.status, (await r.text()).slice(0, 200));
  }
});

test("a stranger cannot write evidence into another household's job", async () => {
  // "Only job participants can write", executed. What REM-014 removed was metadata self-assertion:
  // before it, the uploader could name themselves the assigned provider in object metadata and the
  // rule believed them.
  await assert.rejects(
    uploadString(ref(as("stranger"), `jobs/${JOB}/before/door.jpg`), BYTES, IMAGE),
    "a non-participant must not be able to upload to a job they are not on"
  );
});

test("the job owner and the assigned provider may both add evidence", async () => {
  await uploadString(ref(as("owner"), `jobs/${JOB}/before/owner.jpg`), BYTES, IMAGE);
  await uploadString(ref(as("worker"), `jobs/${JOB}/after/worker.jpg`), BYTES, IMAGE);
  // And what they wrote is actually readable, so the previous test cannot pass on a rule that denies
  // everyone -- the failure mode this suite exists to distinguish.
  const bytes = await getBytes(ref(as("worker"), `jobs/${JOB}/before/owner.jpg`));
  assert.ok(bytes.byteLength > 0);
});

test("submitted evidence is immutable: the owner cannot overwrite their own photo", async () => {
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

test("a participant may not delete evidence", async () => {
  const owner = as("owner");
  const path = `jobs/${JOB}/after/deletable.jpg`;
  await uploadString(ref(owner, path), BYTES, IMAGE);
  await assert.rejects(deleteObject(ref(owner, path)), "only an admin may remove submitted evidence");
});

test("a non-participant cannot read the job's evidence", async () => {
  await uploadString(ref(as("owner"), `jobs/${JOB}/after/readable.jpg`), BYTES, IMAGE);
  await assert.rejects(
    getBytes(ref(as("stranger"), `jobs/${JOB}/after/readable.jpg`)),
    "a stranger must not be able to read another job's evidence"
  );
});

/**
 * NOT TESTED HERE: the admin path.
 *
 * `storage.rules` grants admins read and delete, and reads the claim with `.get('admin', false)`
 * because dot access on an absent claim ERRORS (which would deny every ordinary user their own
 * uploads). Proving the positive needs a token carrying a minted custom claim: the Auth emulator will
 * not issue one from a self-asserted sign-in, and test-environment security rules cannot add one. That
 * means either the Admin SDK as a dependency of this package, or a bespoke REST handshake against the
 * Auth emulator -- and neither can be verified in this environment, because there is no JVM here for
 * the Storage emulator to run on. Shipping an unrun test of the admin branch would be the same
 * over-claim this programme keeps catching, in reverse.
 *
 * What IS covered: `storage.rules.check.mjs` asserts the admin branch exists and that the claim is
 * read with `.get(...)` rather than dot access; the tests above prove ordinary participants keep their
 * own access, which is precisely what the dot-access form would have broken.
 */
