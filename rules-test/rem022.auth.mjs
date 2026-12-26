/**
 * REM-022: an OTP verification must produce a REAL Firebase identity.
 *
 * The filed defect was "`verifyOtp` mints a local session and `loginUser` needs a UID that was never
 * created" — the app proceeded with an identity Firebase had never issued, so every later
 * authenticated call had nothing to present. The remediation is a server-signed custom token that
 * the client exchanges through Firebase's own credential flow. Nothing about that is visible in a
 * structural check: it depends on Firebase actually accepting the token and minting a user.
 *
 * The Auth emulator is Node-only, so unlike the Firestore/Storage suites it needs no JVM and can
 * run anywhere Node runs. This suite executes the full chain:
 *
 *   1. the Admin SDK creates the account and mints a custom token for its uid — exactly what
 *      `verifyOtp` does at `functions/src/index.ts:4574`;
 *   2. a CLIENT SDK (the same `signInWithCustomToken` call `PhoneVerificationService.kt:65` makes)
 *      exchanges that token;
 *   3. `auth.currentUser` is then non-null and its uid equals the uid the server minted;
 *   4. and a token is NOT a session for somebody else — a second uid's token resolves to that uid,
 *      so the exchange is not accidentally reusing a cached identity.
 *
 * WHY THIS IS A SEPARATE FILE AND A SEPARATE SCRIPT. It is deliberately NOT named `*.test.mjs`,
 * because `npm test` is `node --test` and would discover it: that run is pinned to an exact test
 * count in CI and starts only the Firestore/Storage emulators, so an extra file would both break
 * the pin and attempt to nest an emulator inside an emulator run. It runs as `npm run test:auth`
 * from its own CI step instead. `SKIP_AUTH_EMULATOR_TESTS=1` gates it out explicitly rather than
 * leaving it silently unrun, and the skip reason says so.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PROJECT = "demo-skills-exchange";
const AUTH_PORT = 9099;
const EMULATOR_HOST = `127.0.0.1:${AUTH_PORT}`;

const gated = process.env.SKIP_AUTH_EMULATOR_TESTS === "1";
const skip = gated ? "SKIP_AUTH_EMULATOR_TESTS=1" : false;

let emulator;
let adminAuth;
let clientAuth;

/**
 * Locate `firebase-tools`' entry point.
 *
 * Checked in order: the repository root (where CI installs it with `--no-save`), this package, and
 * the functions package. Returns an absolute path or throws with instructions — never silently
 * degrades, because a suite that "passes" without starting its own emulator is worse than one that
 * refuses to run.
 */
function resolveFirebaseCli() {
  const here = fileURLToPath(new URL(".", import.meta.url));
  const roots = [join(here, ".."), here, join(here, "..", "functions")];
  for (const root of roots) {
    const candidate = join(root, "node_modules", "firebase-tools", "lib", "bin", "firebase.js");
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    "firebase-tools not found. Run `npm install --no-save firebase-tools@13` at the repository root " +
      "(this is what CI does), or install it in rules-test/."
  );
}

async function waitForPort(port, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/emulator/v1/projects/${PROJECT}/config`);
      if (res.ok) return true;
    } catch {
      // Not listening yet.
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

before(async () => {
  if (gated) return;

  process.env.FIREBASE_AUTH_EMULATOR_HOST = EMULATOR_HOST;

  const projectDir = mkdtempSync(join(tmpdir(), "auth-emulator-"));
  writeFileSync(
    join(projectDir, "firebase.json"),
    JSON.stringify({ emulators: { auth: { port: AUTH_PORT }, ui: { enabled: false } } }, null, 2)
  );

  // Resolve the CLI explicitly. `npx --no-install firebase` looks ONLY in the current directory's
  // node_modules/.bin and its ancestors, and `firebase-tools` is installed at the REPOSITORY root by
  // CI (`npm install --no-save firebase-tools@N`) precisely so `npx firebase emulators:exec` works
  // from there. Spawning `npx` from a temp dir therefore found nothing and exited immediately --
  // and because an emulator left running by a previous step still answered on the port, the suite
  // went green against a server it had not started. That is the false green this rewrite removes:
  // if the CLI cannot be found, SAY SO instead of testing whatever is already listening.
  const cli = resolveFirebaseCli();
  emulator = spawn(
    process.execPath,
    [cli, "emulators:start", "--only", "auth", "--project", PROJECT],
    { cwd: projectDir, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FIREBASE_AUTH_EMULATOR_HOST: "" } }
  );
  let spawnLog = "";
  emulator.stdout.on("data", (d) => { spawnLog += String(d); });
  emulator.stderr.on("data", (d) => { spawnLog += String(d); });

  const ready = await waitForPort(AUTH_PORT);
  if (!ready) {
    emulator.kill("SIGKILL");
    throw new Error(
      `Auth emulator did not start on ${AUTH_PORT}. CLI=${cli}. Output: ${spawnLog.slice(-800)}`
    );
  }
  // A port that answers is not necessarily OURS: if our own child already exited, the listener is
  // some other process and every assertion below would be measuring it.
  if (emulator.exitCode !== null) {
    throw new Error(
      `Auth emulator exited (code ${emulator.exitCode}) but ${AUTH_PORT} still answers -- refusing to test against a server this suite did not start. Output: ${spawnLog.slice(-800)}`
    );
  }

  // Declared in `rules-test/package.json`. This was first written against the copy inside
  // `functions/node_modules` by absolute path — which works only where `functions` has been
  // installed, and CI's auth job does not install it. A test that borrows another package's
  // dependency tree is a test that passes on the author's machine and nowhere else.
  const { initializeApp } = await import("firebase-admin/app");
  const { getAuth } = await import("firebase-admin/auth");
  adminAuth = getAuth(initializeApp({ projectId: PROJECT }, `rem022-admin-${Date.now()}`));

  const { initializeApp: initClient } = await import("firebase/app");
  const { getAuth: getClientAuth, connectAuthEmulator } = await import("firebase/auth");
  const clientApp = initClient({ projectId: PROJECT, apiKey: "demo-api-key" }, `rem022-client-${Date.now()}`);
  clientAuth = getClientAuth(clientApp);
  connectAuthEmulator(clientAuth, `http://127.0.0.1:${AUTH_PORT}`, { disableWarnings: true });
});

after(async () => {
  if (emulator && !emulator.killed) {
    emulator.kill("SIGTERM");
  }
});

test("a server-minted token becomes a real signed-in UID on the client", { skip }, async () => {
  // Step 1 — what `verifyOtp` does server-side.
  // The phone number must be unique per run, not per test file: the Auth emulator keeps state
  // between invocations within one emulator lifetime, so a fixed number makes the SECOND run of
  // this suite fail with 'phone number already exists' — a test that passes only on a cold
  // emulator is a test that will go red for the next person for the wrong reason.
  const stamped = Date.now().toString().slice(-9);
  const uid = `rem022_uid_${stamped}`;
  const user = await adminAuth.createUser({ uid, phoneNumber: `+2567${stamped}` });
  const token = await adminAuth.createCustomToken(user.uid);
  assert.ok(token.length > 0, "the server must mint a non-empty custom token");

  // Step 2 — what `PhoneVerificationService.verifyOtp` does with it (`:65`).
  assert.equal(clientAuth.currentUser, null, "a clean client has no user before the exchange");
  const { signInWithCustomToken } = await import("firebase/auth");
  const credential = await signInWithCustomToken(clientAuth, token);

  // Step 3 — the AC: `auth.currentUser` exists and is the uid the SERVER chose.
  assert.ok(clientAuth.currentUser, "auth.currentUser must exist after verification");
  assert.equal(credential.user.uid, uid, "the exchange must yield the uid the server minted");
  assert.equal(clientAuth.currentUser.uid, uid, "auth.currentUser.uid must be the server's uid");

  // The identity is not a local invention: it is the account the backend created.
  const fetched = await adminAuth.getUser(uid);
  assert.equal(fetched.uid, uid, "the uid must be a real account the backend can look up");

  await clientAuth.signOut();
  assert.equal(clientAuth.currentUser, null, "sign-out must clear the identity");
});

test("a token authenticates only its own uid", { skip }, async () => {
  // Guards against a cached-identity bug: exchanging uid A's token must never yield uid B.
  const uidA = `rem022_a_${Date.now()}`;
  const uidB = `rem022_b_${Date.now()}`;
  await adminAuth.createUser({ uid: uidA });
  await adminAuth.createUser({ uid: uidB });
  const tokenA = await adminAuth.createCustomToken(uidA);
  const tokenB = await adminAuth.createCustomToken(uidB);

  const { signInWithCustomToken } = await import("firebase/auth");
  await signInWithCustomToken(clientAuth, tokenA);
  assert.equal(clientAuth.currentUser.uid, uidA, "token A must sign in as A");

  await signInWithCustomToken(clientAuth, tokenB);
  assert.equal(clientAuth.currentUser.uid, uidB, "token B must replace A, not be ignored");

  await clientAuth.signOut();
});

test("the uid survives a fresh client, which is what a session restore needs", { skip }, async () => {
  // The AC says "register, sign in and restore a session". The restore leg is proven here at the
  // Firebase layer: a SECOND client instance that signs in with the same token lands on the same
  // uid, so the identity is the account, not the in-memory app object. (The app's own
  // cached-uid-must-match-Firebase policy is unit-tested separately in
  // `RestoreSessionIdentitySecurityTest`; this proves the Firebase side it trusts.)
  const uid = `rem022_restore_${Date.now()}`;
  await adminAuth.createUser({ uid });
  const token = await adminAuth.createCustomToken(uid);

  const { initializeApp: initClient } = await import("firebase/app");
  const { getAuth: getClientAuth, connectAuthEmulator, signInWithCustomToken } = await import("firebase/auth");
  const freshApp = initClient({ projectId: PROJECT, apiKey: "demo-api-key" }, `rem022-fresh-${Date.now()}`);
  const freshAuth = getClientAuth(freshApp);
  connectAuthEmulator(freshAuth, `http://127.0.0.1:${AUTH_PORT}`, { disableWarnings: true });

  await signInWithCustomToken(freshAuth, token);
  assert.equal(freshAuth.currentUser?.uid, uid, "a fresh client must resolve to the same uid");

  const record = await adminAuth.getUser(uid);
  assert.equal(record.uid, uid, "and the account must still be the same account");
});
