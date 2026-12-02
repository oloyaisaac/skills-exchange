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
 * `storage.rules` against that token's claims. There is no Storage hooks API in rules-unit-testing
 * v4, so the identity comes from `connectStorageEmulator`'s `mockUserToken` option — the SDK's
 * documented mechanism for "unit testing Security Rules". Claims are therefore assertable directly,
 * INCLUDING `admin`, which cannot be self-asserted through a real sign-in.
 *
 * A note on how this file got here, because it took four CI cycles: an anonymous sign-in against the
 * Auth emulator came first and was wrong for a smaller reason (it made the suite depend on the Auth
 * emulator, anonymous auth being enabled, and a real token round trip) and two larger ones that
 * presented as rule denials — `auth/invalid-api-key` before any rule ran, and `storage/unknown`,
 * the SDK's payload-free catch-all for a request it could not form.
 *
 * Run with the Firestore AND Storage emulators: the rule dereferences the job document with
 * `firestore.get()`, so Firestore must be up for any of this to mean anything.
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
 * A syntactically valid but meaningless API key.
 *
 * `getAuth()` rejects an app with no `apiKey` ("auth/invalid-api-key") BEFORE it ever reaches the
 * emulator -- which is what the first CI run reported, at `initializeApp`, not at any rule. The
 * emulator ignores the value; the SDK only requires that one is present.
 */
const API_KEY = "demo-api-key";

/** App options shared by every client, so the key above cannot be forgotten in one place only. */
const appOptions = { projectId: PROJECT, storageBucket: `${PROJECT}.appspot.com`, apiKey: API_KEY };

/** The Storage emulator port, read from `firebase.json` so the two cannot drift. */
const storageEmulatorPort = (() => {
  const config = JSON.parse(readFileSync(join(repoRoot, "firebase.json"), "utf8"));
  return config.emulators?.storage?.port ?? 9199;
})();

const IMAGE = { contentType: "image/jpeg" };
const BYTES = "not-really-a-jpeg";

let env;
/** actor label -> Storage instance already signed in AS that actor. */
const clients = new Map();

/**
 * A Storage client that presents [uid] (and [claims]) to the emulator.
 *
 * THE DESIGNED API, after three wrong guesses in CI. `connectStorageEmulator` takes an options object
 * whose `mockUserToken` is documented as "the mock auth token to use for unit testing Security Rules"
 * — so Storage rule tests are meant to skip Auth entirely. Reaching for anonymous sign-in first was
 * the mistake: it worked, but it made the suite depend on the Auth emulator being up, on
 * anonymous auth being enabled, and on a real ID token round trip, none of which the rules care about.
 *
 * Two failures it replaced, both of which read like rule denials and were not:
 *   - `auth/invalid-api-key`: `getAuth()` refuses an app with no `apiKey`, before any rule runs.
 *   - `storage/unknown`: the SDK's catch-all, raised because the request could not be formed. It
 *     carries no payload by construction, which is how it was told apart from a 403.
 *
 * `createMockUserToken` builds an unsigned JWT with the claims the emulator reads. No signing key, no
 * forging: this is the helper the SDK ships for this exact purpose, not a hand-rolled token.
 */
function clientFor(uid, claims = {}) {
  const label = `${uid}-${Object.keys(claims).join("-") || "plain"}`;
  const app = initializeApp(appOptions, `storage-test-${label}`);
  const storage = getStorage(app);
  connectStorageEmulator(storage, "127.0.0.1", storageEmulatorPort, {
    // A plain object, not a pre-built token: `connectStorageEmulator` runs it through
    // `createMockUserToken` itself, and building it here as well would be the same value computed
    // twice with the project id in two places.
    mockUserToken: { user_id: uid, ...claims },
  });
  return { app, storage, uid };
}

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync(join(repoRoot, "firestore.rules"), "utf8") },
    storage: { rules: readFileSync(join(repoRoot, "storage.rules"), "utf8") },
  });
  // Fixed uids, because the token is built here rather than minted by an emulator.
  clients.set("owner", clientFor(OWNER_UID));
  clients.set("worker", clientFor(WORKER_UID));
  clients.set("stranger", clientFor(STRANGER_UID));
  // The rules resolve the job with firestore.get(), so the job document must exist. Seeded with rules
  // bypassed: this is fixture setup, not the behaviour under test. `assignedProviderUid` is the
  // WORKER's real uid -- the field the rule authorizes against.
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "jobs", JOB), {
      postedByUid: OWNER_UID,
      assignedProviderUid: WORKER_UID,
      assignedProviderId: WORKER_UID,
      status: "ACCEPTED_FUNDED",
    });
  });
  // Prove the fixture is what the rule will see. If this read were denied, every assertion below
  // would fail for a reason unrelated to the rule.
  const seeded = await getDoc(doc(env.authenticatedContext(OWNER_UID).firestore(), "jobs", JOB));
  assert.ok(seeded.exists(), "the job fixture was not written");
});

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

test("CONTROL: log what the Storage SDK actually sends and receives", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (...args) => {
    const response = await realFetch(...args);
    const url = typeof args[0] === "string" ? args[0] : args[0].url;
    if (url.includes("9199") || url.includes("/v0/b/")) {
      let body = "";
      try {
        body = (await response.clone().text()).slice(0, 300);
      } catch {}
      console.log("RESP", response.status, url.slice(0, 160), "|", body.replace(/\s+/g, " "));
    }
    return response;
  };
  try {
    await uploadString(ref(as("owner"), `users/${OWNER_UID}/kyc/wire.jpg`), BYTES, IMAGE);
  } catch (error) {
    console.log("RESP upload error:", error?.code, "|", error?.message);
    // `unknown()` attaches the server's text here; it is the only place the reason survives.
    console.log("RESP serverResponse:", JSON.stringify(error?.serverResponse ?? null).slice(0, 600));
    console.log("RESP customData:", JSON.stringify(error?.customData ?? null).slice(0, 600));
    console.log("RESP stack:", String(error?.stack ?? "").split("\n").slice(0, 6).join(" <- "));
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("CONTROL: an owner-scoped path with no Firestore lookup works at all", async () => {
  // Decisive diagnostic, kept as a real test because it is one.
  //
  // `match /users/{userId}/kyc/**` allows `isOwner(userId)`, which needs no Firestore read. The jobs
  // rule calls `firestore.get()` through a helper. If THIS passes and the job tests fail, the problem
  // is the cross-service lookup, not the emulator plumbing or the token. If it fails too, nothing
  // about Storage works here and the job tests are not measuring the rule at all.
  const owner = as("owner");
  await uploadString(ref(owner, `users/${OWNER_UID}/kyc/id.jpg`), BYTES, IMAGE);
  const bytes = await getBytes(ref(owner, `users/${OWNER_UID}/kyc/id.jpg`));
  assert.ok(bytes.byteLength > 0);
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

test("an admin can read and delete the job's evidence", async () => {
  const admin = clientFor(ADMIN_UID, { admin: true });
  const path = `jobs/${JOB}/after/admin.jpg`;
  await uploadString(ref(as("owner"), path), BYTES, IMAGE);
  const bytes = await getBytes(ref(admin.storage, path));
  assert.ok(bytes.byteLength > 0, "an admin must be able to read evidence");
  await deleteObject(ref(admin.storage, path));
});

test("a non-participant cannot read the job's evidence", async () => {
  await uploadString(ref(as("owner"), `jobs/${JOB}/after/readable.jpg`), BYTES, IMAGE);
  await assert.rejects(
    getBytes(ref(as("stranger"), `jobs/${JOB}/after/readable.jpg`)),
    "a stranger must not be able to read another job's evidence"
  );
});

/**
 * The admin branch, now testable after all.
 *
 * I had written this off: an admin claim cannot be self-asserted through a sign-in, so proving it
 * needed a minted token. But `mockUserToken` *is* the assertion mechanism for Storage rules, and a
 * claim is just a field in it -- so `{admin: true}` is enough, with no Admin SDK and no Auth emulator.
 *
 * It is worth having because `storage.rules` reads the claim with `.get('admin', false)` rather than
 * dot access, and that choice is only observable in both directions: the tests above prove ordinary
 * users are not broken by the absent claim, and this one proves an admin is not treated as nobody.
 */