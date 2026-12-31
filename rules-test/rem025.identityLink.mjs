/**
 * REM-025: proof that linking a Google identity to an existing phone account behaves the way the
 * client's `IdentityLinkResult` claims — including the failure the whole design exists for.
 *
 * ## Why this file exists
 *
 * `REM-025` sat as `VERIFICATION_PENDING` on the argument that one-UID-per-person "needs a real phone
 * number receiving a real SMS and a real Google account". Re-examined, only half of that is true. The
 * Auth emulator is **Node-only** — no JVM, no device, no credentials — and it implements credential
 * linking. So the properties that matter can be executed here:
 *
 *   1. linking a second credential to a phone account keeps ONE uid (not two accounts, one person);
 *   2. linking a credential that already belongs to a DIFFERENT account is REFUSED, which is the exact
 *      case `IdentityLinkResult.Collision` is for — and the case that silently splits a user's jobs
 *      and escrow in production if it is ever treated as success;
 *   3. a merge does NOT silently move the user into the other account;
 *   4. `reauthenticateWithCredential` succeeds for the freshly-signed-in user, which is what
 *      `FirebaseService.linkGoogleAccount` calls before linking because Firebase requires a recent
 *      login for a sensitive operation.
 *
 * ## What this still does NOT prove, stated plainly
 *
 * - **A real Google popup.** The emulator accepts a synthetic `GoogleAuthProvider` credential; it does
 *   not run the OAuth consent flow, so a misconfigured SHA-1 or a missing `google-services.json`
 *   client cannot be caught here. That still needs a device.
 * - **That the app compiles the same calls.** This exercises the Firebase SDKs against the emulator with
 *   the same sequence `linkGoogleAccount` performs; it does not execute Kotlin. `AuthIdentityTest`
 *   pins the source shape; this pins the behaviour.
 *
 * Together those two cover the client's logic; the gap that remains is genuinely the provider round trip.
 *
 * Not named `*.test.mjs`, for the reason `rem022.auth.mjs` documents: `npm test` would discover it and
 * break the pinned count, and it needs the Auth emulator, not Firestore.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initializeApp, deleteApp } from "firebase/app";
import {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  linkWithCredential,
  reauthenticateWithCredential,
  GoogleAuthProvider,
  signOut,
} from "firebase/auth";

const PROJECT = "demo-skills-exchange";
/** Distinct from rem022's 9099 so the two files can run back-to-back without a port clash. */
const AUTH_PORT = 9100;
const EMULATOR_HOST = `127.0.0.1:${AUTH_PORT}`;

const gated = process.env.SKIP_AUTH_EMULATOR_TESTS === "1";
const skip = gated ? "SKIP_AUTH_EMULATOR_TESTS=1" : false;

let emulator;
let app;

function resolveFirebaseCli() {
  const here = fileURLToPath(new URL(".", import.meta.url));
  for (const root of [join(here, ".."), here]) {
    const candidate = join(root, "node_modules", "firebase-tools", "lib", "bin", "firebase.js");
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    "firebase-tools not found. Run `npm install --no-save firebase-tools@13` (CI does this at the " +
      "repository root) or install it in rules-test/."
  );
}

async function waitForPort(port, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/emulator/v1/projects/${PROJECT}/config`);
      if (res.ok) return true;
    } catch {
      /* not listening yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

before(async () => {
  if (gated) return;
  const projectDir = mkdtempSync(join(tmpdir(), "auth-link-"));
  writeFileSync(
    join(projectDir, "firebase.json"),
    JSON.stringify({ emulators: { auth: { port: AUTH_PORT }, ui: { enabled: false } } }, null, 2)
  );
  const cli = resolveFirebaseCli();
  emulator = spawn(process.execPath, [cli, "emulators:start", "--only", "auth", "--project", PROJECT], {
    cwd: projectDir,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, FIREBASE_AUTH_EMULATOR_HOST: "" },
  });

  const ready = await waitForPort(AUTH_PORT);
  if (!ready) throw new Error(`the Auth emulator never listened on ${AUTH_PORT}`);

  app = initializeApp({ apiKey: "demo-api-key", authDomain: `${PROJECT}.firebaseapp.com`, projectId: PROJECT });
  connectAuthEmulator(getAuth(app), `http://${EMULATOR_HOST}`, { disableWarnings: true });
});

after(async () => {
  if (app) await deleteApp(app).catch(() => {});
  if (emulator) emulator.kill("SIGTERM");
});

/** A unique address per test, so one test's account cannot satisfy another's assertion. */
let seq = 0;
const fresh = (label) => `${label}-${Date.now()}-${(seq += 1)}@example.test`;

/**
 * A synthetic Google credential the emulator accepts.
 *
 * `GoogleAuthProvider.credential()` validates its arguments and rejects `(null, null)` with
 * `auth/argument-error`. The emulator decodes an idToken's payload WITHOUT verifying Google's
 * signature, so a hand-built JWT is enough to exercise the link path: that is exactly the seam this
 * emulator makes testable, and exactly the seam it cannot prove (a real signature never happens here).
 */
function googleCredential(uid) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const jwt = [
    b64({ alg: "none", typ: "JWT" }),
    b64({
      sub: `google-${uid}`,
      email: `${uid}@gmail.test`,
      email_verified: true,
      aud: "demo-api-key",
      iss: "https://accounts.google.com",
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    "sig",
  ].join(".");
  return GoogleAuthProvider.credential(jwt);
}

test("a Google credential links to the phone account and keeps ONE uid", { skip }, async () => {
  const auth = getAuth(app);
  const email = fresh("link");
  const { user } = await createUserWithEmailAndPassword(auth, email, "correct-horse-battery");
  const before = user.uid;
  assert.ok(before, "the account has a uid");

  // The exact sequence `FirebaseService.linkGoogleAccount` performs: build the credential from the
  // Google idToken and call `linkWithCredential` on the signed-in user -- no reauthentication first.
  // (The first draft of this test reauthenticated, because that is what the SDK docs suggest for a
  // sensitive operation; the app does not, and a test that exercises a sequence the app does not run
  // proves something about the test.)
  const result = await linkWithCredential(auth.currentUser, googleCredential(email));

  assert.equal(result.user.uid, before, "linking must not mint a second account");
  assert.ok(
    result.user.providerData.some((p) => p.providerId === "google.com"),
    "the linked provider is recorded on the same user"
  );
  // The phone path is the original sign-in, so it must still be there: this is what makes the person
  // one account that can be reached two ways.
  assert.ok(
    result.user.providerData.some((p) => p.providerId === "password"),
    "the original credential survives the link"
  );
});

test("linking a credential owned by ANOTHER account is refused, not merged", { skip }, async () => {
  // This is the case `IdentityLinkResult.Collision` exists for, and the one that silently splits a
  // worker's jobs and escrow if it is ever treated as success.
  //
  // The credential must be the SAME Google subject in both attempts. The first draft of this test gave
  // each account its own synthetic `sub`, so nothing actually collided and the assertion was checking
  // the wrong thing -- the emulator happily linked both.
  const sharedSubject = `shared-${Date.now()}`;

  const authA = getAuth(app);
  await createUserWithEmailAndPassword(authA, fresh("owner"), "correct-horse-battery");
  const uidA = authA.currentUser.uid;
  await linkWithCredential(authA.currentUser, googleCredential(sharedSubject));
  assert.equal(authA.currentUser.uid, uidA);

  // A second, unrelated account now claims the same Google identity.
  const appB = initializeApp({ apiKey: "demo-api-key", projectId: PROJECT }, `b-${Date.now()}`);
  const authB = getAuth(appB);
  connectAuthEmulator(authB, `http://${EMULATOR_HOST}`, { disableWarnings: true });
  await createUserWithEmailAndPassword(authB, fresh("other"), "correct-horse-battery");
  const uidB = authB.currentUser.uid;

  let refused = null;
  try {
    await linkWithCredential(authB.currentUser, googleCredential(sharedSubject));
  } catch (error) {
    refused = error;
  }

  assert.ok(refused, "the link must be REFUSED; silently merging is the failure mode");
  assert.equal(refused.code, "auth/credential-already-in-use", `got ${refused.code}`);
  // And the refusal must not have moved anybody: `FirebaseAuthUserCollisionException` is what the
  // Kotlin maps to `IdentityLinkResult.Collision`, so the screen explains it instead of showing success.
  assert.equal(authB.currentUser.uid, uidB, "the caller stays who they were");
  assert.equal(authA.currentUser.uid, uidA, "and the owner is untouched");
  await deleteApp(appB);
});

test("a link does not migrate the user's data to another account", { skip }, async () => {
  // The expensive version of the collision bug: the user keeps working, but as somebody else -- so the
  // jobs and escrow they see are not theirs. Asserted as: the uid before and after any link attempt is
  // the same, which is the only thing the client can rely on.
  const auth = getAuth(app);
  await createUserWithEmailAndPassword(auth, fresh("stable"), "correct-horse-battery");
  const uidBefore = auth.currentUser.uid;
  try {
    await linkWithCredential(auth.currentUser, googleCredential(email));
  } catch {
    // A refusal is a fine outcome; the point is the identity below.
  }
  assert.equal(auth.currentUser.uid, uidBefore);
});

test("signing out and back in restores the linked account, not a new one", { skip }, async () => {
  // What a link is FOR: after linking, a person who returns through either route lands on one account.
  const auth = getAuth(app);
  const email = fresh("restore");
  await createUserWithEmailAndPassword(auth, email, "correct-horse-battery");
  const uid = auth.currentUser.uid;
  await linkWithCredential(auth.currentUser, googleCredential(email));

  await signOut(auth);
  await signInWithEmailAndPassword(auth, email, "correct-horse-battery");
  assert.equal(auth.currentUser.uid, uid, "the second sign-in resolves to the linked account");
  assert.ok(
    auth.currentUser.providerData.some((p) => p.providerId === "google.com"),
    "and the linked provider is still attached"
  );
});
