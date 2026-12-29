/**
 * A GATED Storage-rules suite, and the record of why it is gated.
 *
 * REM-014's acceptance criteria are "only job participants can write" and "overwrite of existing
 * evidence denied", verified by "storage emulator tests: cross-job write and overwrite denied". This
 * file is that suite. It does not run by default, because in the environment these jobs actually have
 * the Storage emulator ACCEPTS reads and REJECTS every upload with a 400 and an empty body.
 *
 * RE-MEASURED 2026-12-11 (CI run 48860487842, log published to `ci-logs-rules`). The note
 * below was inherited for several milestones; it was checked rather than assumed, by un-gating
 * this file and reading the result:
 *
 *     # tests 187   # pass 174   # fail 13   # skipped 0
 *
 * All 13 failures are these upload tests, every one with `storage/unknown`, and the 174
 * Firestore assertions passed in the same run. So the claim still holds in the current
 * environment with firebase-tools 15: reads and rule evaluation work, uploads are refused
 * before any rule is consulted. The gate is therefore still correct, and REM-014's two
 * acceptance criteria are still NOT verified.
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

/**
 * SEC-003: assert a request was refused BY THE RULES, not merely that it failed.
 *
 * Every negative assertion in this file used to be a bare `assert.rejects(promise, "message")`, and
 * that is a weaker test than it looks. `assert.rejects` is satisfied by ANY rejection -- including
 * `storage/unknown`, `storage/retry-limit-exceeded` and a bare network failure. The whole reason this
 * suite is gated is that the emulator refuses uploads before any rule runs and surfaces that as
 * `storage/unknown`; a bare `assert.rejects` would have reported a PASS on exactly the failure that
 * made the story unverifiable. A denial test that cannot tell a rule from a broken transport has not
 * tested the rule.
 *
 * So the rejection is inspected: the failure must be a Storage RULE denial, which the SDK reports as
 * `storage/unauthorized`. Anything else is re-thrown with the code that was actually seen, because the
 * distinction ("the rule said no" vs "nothing answered") is the entire content of the assertion.
 *
 * `storage/unauthorized` is the code for a 403. The story's criterion says "403 Forbidden"; this is
 * the SDK's name for that response, so what is asserted here is the rule denial the 403 represents.
 * The literal HTTP status is still not observable in this environment -- see the note at the top.
 */
const RULE_DENIAL = "storage/unauthorized";

function assertRefusedByRules(promise, message) {
  return assert.rejects(promise, (error) => {
    if (error?.code !== RULE_DENIAL) {
      throw new assert.AssertionError({
        message:
          `${message} — expected a RULE denial (${RULE_DENIAL}, i.e. 403) but got ` +
          `${error?.code ?? "no code"}: ${error?.message ?? error}. A failure that is not a rule ` +
          `denial proves nothing about the rule.`,
        actual: error?.code,
        expected: RULE_DENIAL,
      });
    }
    return true;
  });
}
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

/**
 * A Storage client that presents NO token.
 *
 * `mockUserToken` is omitted, so requests reach the emulator unauthenticated -- which is the only
 * way to execute a rule's `request.auth != null` half. SEC-003's criterion names unauthenticated
 * access explicitly, so that half has to be exercised rather than assumed.
 */
function unauthenticated() {
  let client = clients.get("unauthenticated");
  if (!client) {
    // No `mockUserToken`: the second argument to `initializeApp` is the app NAME, the option bag
    // above carries no name of its own, and `undefined` must not leak into it.
    const app = initializeApp(appOptions, "storage-test-anon");
    const storage = getStorage(app);
    connectStorageEmulator(storage, "127.0.0.1", storageEmulatorPort);
    client = { app, storage };
    clients.set("unauthenticated", client);
  }
  return client;
}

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
  await assertRefusedByRules(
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
  await assertRefusedByRules(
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
  await assertRefusedByRules(deleteObject(ref(owner, path)), "only an admin may remove submitted evidence");
});

test("a non-participant cannot read the job's evidence", { skip }, async () => {
  await uploadString(ref(as("owner"), `jobs/${JOB}/after/readable.jpg`), BYTES, IMAGE);
  await assertRefusedByRules(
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

test("a National ID is readable by its owner and an admin, and by nobody else", { skip }, async () => {
  // SEC-003, executed. Its criterion is that an unauthenticated or non-owner request for a National
  // ID image is refused -- and until now NOTHING asserted it: the six tests above are all about job
  // photos, and the KYC prefixes were covered only by a structural read of the rule source. A
  // structural check cannot tell you whether a rule RESOLVES, which is how `isAdmin()` in this file
  // came to use dot access on a claim most tokens do not carry.
  //
  // The NIN is the most sensitive object in the bucket: it is the document a worker uploads to be
  // allowed onto the platform, and it must never be world-readable.
  const path = `users/${OWNER_UID}/kyc/national_id.jpg`;
  await uploadString(ref(as("owner"), path), BYTES, IMAGE);

  // The owner can read back what they filed, so a rule that denies everyone cannot pass this test.
  const own = await getBytes(ref(as("owner"), path));
  assert.ok(own.byteLength > 0, "the owner must be able to read their own National ID");

  // Another signed-in account cannot.
  await assertRefusedByRules(
    getBytes(ref(as("stranger"), path)),
    "a stranger must not be able to read another user's National ID"
  );

  // Nor can an unauthenticated client.
  await assertRefusedByRules(
    getBytes(ref(unauthenticated().storage, path)),
    "an unauthenticated client must not read a National ID"
  );

  // An admin can, which is the review path -- and proves the refusal above is the rule discriminating
  // rather than the prefix being broken for everyone.
  const admin = clientFor(ADMIN_UID, { admin: true });
  const byAdmin = await getBytes(ref(admin.storage, path));
  assert.ok(byAdmin.byteLength > 0, "an admin reviewer must be able to read a National ID");
});

test("a read_only_auditor cannot read a National ID, and an identity role can", { skip }, async () => {
  // SEC-010, Storage half -- executed, not inspected.
  //
  // The Firestore side of SEC-010 narrowed the `worker_kyc` DOCUMENT to super_admin and
  // verification_officer. The OBJECT behind it was still gated on the flat `admin` claim, so an auditor
  // -- whose whole definition is "reads audit evidence and nothing else" -- could fetch the photograph
  // the narrower rule was protecting. The document rule was therefore decorative for any admin.
  //
  // Both directions are asserted here, because a rule that refuses EVERYONE would pass the negative half
  // and break the review console.
  const path = `users/${OWNER_UID}/kyc/national_id_roles.jpg`;
  await uploadString(ref(as("owner"), path), BYTES, IMAGE);

  // The roles that hold `kyc.document.read` can review the document.
  for (const role of ["super_admin", "verification_officer"]) {
    const reviewer = clientFor(`reviewer_${role}_uid`, { admin: true, adminRoles: [role] });
    const bytes = await getBytes(ref(reviewer.storage, path));
    assert.ok(bytes.byteLength > 0, `a ${role} must be able to read a National ID`);
  }

  // Every other admin role is refused. These are the accounts the old blanket rule let through.
  for (const role of [
    "read_only_auditor",
    "payment_administrator",
    "support_officer",
    "dispute_investigator",
    "safety_officer",
    "operations_manager",
  ]) {
    const outsider = clientFor(`outsider_${role}_uid`, { admin: true, adminRoles: [role] });
    await assertRefusedByRules(
      getBytes(ref(outsider.storage, path)),
      `${role} must NOT be able to read a National ID`
    );
  }
});

test("legacy administrators with absent or empty adminRoles still review documents", { skip }, async () => {
  // The pre-migration account. The server absorbs an empty list into the same legacy state as an absent
  // claim, so Storage must preserve both shapes while rejecting malformed non-empty lists.
  const path = `users/${OWNER_UID}/kyc/national_id_legacy.jpg`;
  await uploadString(ref(as("owner"), path), BYTES, IMAGE);
  for (const [uid, claims] of [
    [ADMIN_UID, { admin: true }],
    ["empty_roles_admin_uid", { admin: true, adminRoles: [] }],
  ]) {
    const legacy = clientFor(uid, claims);
    const bytes = await getBytes(ref(legacy.storage, path));
    assert.ok(bytes.byteLength > 0, `a legacy administrator (${uid}) must still be able to review`);
  }
});

test("a MALFORMED adminRoles claim cannot read a National ID", { skip }, async () => {
  // A claim that is present but not a usable role list must not be read as the legacy all-roles grant.
  // Mixed lists matter too: a known KYC role beside an unknown, duplicate or non-string member must
  // not pass merely because `hasAnyRole` finds one authorized value.
  const path = `users/${OWNER_UID}/kyc/national_id_malformed.jpg`;
  await uploadString(ref(as("owner"), path), BYTES, IMAGE);
  const malformedClaims = [
    "super_admin", [1, 2], ["wizard"], {},
    ["verification_officer", "wizard"],
    ["verification_officer", "verification_officer"],
    ["verification_officer", 7],
  ];
  for (const [index, claim] of malformedClaims.entries()) {
    const broken = clientFor(`broken_${index}_uid`, {
      admin: true,
      adminRoles: claim,
    });
    await assertRefusedByRules(
      getBytes(ref(broken.storage, path)),
      `a malformed adminRoles claim (${JSON.stringify(claim)}) must not read a National ID`
    );
  }
});

test("a signed-in stranger cannot write into another user's KYC folder", { skip }, async () => {
  // The write half of SEC-003. `allow write: if isOwner(userId) || isAdmin()` is the whole boundary:
  // `accountDeletion` purges this prefix as personal data, so a foreign write is both a disclosure
  // vector and a way to plant material that would later be attributed to the account holder.
  await assertRefusedByRules(
    uploadString(ref(as("stranger"), `users/${OWNER_UID}/kyc/planted.jpg`), BYTES, IMAGE),
    "a stranger must not be able to write into another user's KYC folder"
  );
});

test("a guarantor's NIN image is owner-or-admin only, and an oversized upload is refused", { skip }, async () => {
  // REG-002 / SEC-003. A guarantor is a THIRD PARTY who may never have used this app: the worker
  // uploads their national ID and photograph to vouch for them. The prefix had no behavioural test,
  // only a structural one, so nothing executed the claim that the guarantor's document stays private.
  const path = `users/${OWNER_UID}/guarantors/nin.jpg`;
  await uploadString(ref(as("owner"), path), BYTES, IMAGE);
  const own = await getBytes(ref(as("owner"), path));
  assert.ok(own.byteLength > 0, "the worker must be able to read the guarantor document they filed");
  await assertRefusedByRules(
    getBytes(ref(as("stranger"), path)),
    "a stranger must not be able to read a third party's NIN image"
  );
  await assertRefusedByRules(
    getBytes(ref(unauthenticated().storage, path)),
    "an unauthenticated client must not read a third party's NIN image"
  );
  // The size limit is part of this prefix's rule and had never been exercised: 9 MB is over the 8 MB
  // ceiling that exists precisely because these are photographs of identity documents.
  const oversized = "x".repeat(9 * 1024 * 1024);
  await assertRefusedByRules(
    uploadString(ref(as("owner"), `users/${OWNER_UID}/guarantors/big.jpg`), oversized, IMAGE),
    "an upload past the prefix's size limit must be refused"
  );
});

test("a qualification certificate may not be replaced once submitted", { skip }, async () => {
  // F-6.6: certificates are VERIFICATION EVIDENCE. A blanket `allow write` let an owner overwrite an
  // approved certificate with different bytes after review, which makes the approval describe a file
  // that no longer exists. The prefix had no behavioural test.
  const owner = as("owner");
  const path = `users/${OWNER_UID}/certificates/cert.jpg`;
  await uploadString(ref(owner, path), BYTES, IMAGE);
  await assertRefusedByRules(
    uploadString(ref(owner, path), "swapped-after-approval", IMAGE),
    "an existing certificate must not be overwritable, even by its owner"
  );
  const bytes = await getBytes(ref(owner, path));
  assert.equal(
    new TextDecoder().decode(bytes),
    BYTES,
    "the bytes on file must be the ones that were reviewed"
  );
  // And the same certificate is not readable by anyone else.
  await assertRefusedByRules(
    getBytes(ref(as("stranger"), path)),
    "a stranger must not be able to read another worker's certificate"
  );
});
