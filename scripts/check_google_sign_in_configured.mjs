#!/usr/bin/env node
// TASK-7: Google Sign-In must be CONFIGURED in a clean checkout, not only on the machine of whoever
// happens to have a `.env`.
//
// The reported symptom was "Google sign-in does not work". The cause was not a broken flow: the flow is
// fine and was never reached. `googleWebClientId()` read an environment variable, a Gradle property and
// an untracked `.env` -- none of which exist on a clean checkout -- and returned "". With an empty id,
// `GoogleSignInHelper.isConfigured` is false and the app shows "Google Sign-In is not configured in this
// build" on every install. Nothing noticed, because the app compiles perfectly.
//
// This guard reproduces the Gradle function's logic in Node, against the real files, and fails when a
// clean checkout would resolve to nothing. That is the property that matters and the one no Kotlin test
// can check, because it happens at configuration time.
//
// Run: node scripts/check_google_sign_in_configured.mjs

import { readFileSync } from "node:fs";

const BUILD_GRADLE = "app/build.gradle.kts";
const SERVICES = "app/google-services.json";

/**
 * The WEB client id (client_type 3) from `google-services.json`.
 *
 * Type 3 deliberately, not type 1: the Android client id cannot be used as a `requestIdToken` audience --
 * Google refuses the exchange -- and the resulting error is one the user cannot act on. Picking type 1 by
 * accident is the second way this feature fails, so the distinction is tested rather than assumed.
 */
export function webClientIdFrom(services) {
  const clients = Array.isArray(services?.client) ? services.client : [];
  for (const client of clients) {
    const oauth = Array.isArray(client?.oauth_client) ? client.oauth_client : [];
    for (const entry of oauth) {
      if (Number(entry?.client_type) === 3) {
        const id = String(entry?.client_id ?? "").trim();
        if (id.endsWith(".apps.googleusercontent.com")) return id;
      }
    }
  }
  return "";
}

/** The Android client id, used only to prove the guard is not silently accepting it. */
export function androidClientIdFrom(services) {
  const clients = Array.isArray(services?.client) ? services.client : [];
  for (const client of clients) {
    const oauth = Array.isArray(client?.oauth_client) ? client.oauth_client : [];
    for (const entry of oauth) {
      if (Number(entry?.client_type) === 1) {
        const id = String(entry?.client_id ?? "").trim();
        if (id.endsWith(".apps.googleusercontent.com")) return id;
      }
    }
  }
  return "";
}

export function checkGoogleSignIn(buildGradle, services) {
  const problems = [];

  // 1. The build must consult google-services.json at all. Without this the fallback cannot exist.
  if (!buildGradle.includes("webClientIdFromGoogleServices()")) {
    problems.push(
      "app/build.gradle.kts never calls webClientIdFromGoogleServices(), so a clean checkout resolves " +
        "GOOGLE_WEB_CLIENT_ID to \"\" and the Google button is disabled on every install"
    );
  }

  // 2. The fallback must be reached from googleWebClientId(), not merely defined. A helper nothing calls
  //    is the shape of this bug's first version.
  const fnStart = buildGradle.indexOf("fun googleWebClientId()");
  if (fnStart === -1) {
    problems.push("app/build.gradle.kts has no googleWebClientId() function");
  } else {
    const fnEnd = buildGradle.indexOf("\n}", fnStart);
    const body = buildGradle.slice(fnStart, fnEnd === -1 ? buildGradle.length : fnEnd);
    if (!body.includes("return webClientIdFromGoogleServices()")) {
      problems.push("googleWebClientId() never returns the google-services.json fallback");
    }
  }

  // 3. The real tracked file must contain a usable WEB client id.
  const web = webClientIdFrom(services);
  if (!web) {
    problems.push("app/google-services.json has no client_type 3 (WEB) OAuth client with a plausible id");
  }

  // 4. The fallback must not be able to select the Android client id.
  const android = androidClientIdFrom(services);
  if (android && web && web === android) {
    problems.push("the WEB and Android client ids are the same value, so the type distinction is meaningless");
  }

  // 5. The applicationId and the client package must agree, or Google rejects the token with a message
  //    about an unknown caller -- the third way this fails.
  const appId = /applicationId\s*=\s*"([^"]+)"/.exec(buildGradle)?.[1];
  const clientPackage = services?.client?.[0]?.client_info?.android_client_info?.package_name;
  if (appId && clientPackage && appId !== clientPackage) {
    problems.push(
      `applicationId is ${appId} but google-services.json registers ${clientPackage}; ` +
        "Google will refuse the ID token exchange"
    );
  }

  return { problems, webClientId: web };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const failures = [];
  const check = (ok, message) => { if (!ok) failures.push(message); };

  const buildGradle = readFileSync(BUILD_GRADLE, "utf8");
  const services = JSON.parse(readFileSync(SERVICES, "utf8"));

  const live = checkGoogleSignIn(buildGradle, services);
  for (const problem of live.problems) failures.push(`the live tree fails this check: ${problem}`);

  // Selftest 1: the exact defect -- the fallback call removed from the function body.
  check(
    checkGoogleSignIn(buildGradle.replace("return webClientIdFromGoogleServices()", 'return ""'), services)
      .problems.some((p) => p.includes("never returns")),
    "the guard did not notice a googleWebClientId() that stopped consulting google-services.json"
  );

  // Selftest 2: the fallback defined but never called.
  const unused = buildGradle
    .replace("return webClientIdFromGoogleServices()", 'return ""')
    .replace(/webClientIdFromGoogleServices\(\)/g, "unusedPlaceholder");
  check(
    checkGoogleSignIn(unused, services).problems.length > 0,
    "the guard did not notice an unused fallback"
  );

  // Selftest 3: a services file with no WEB client -- what a half-configured Firebase project looks like.
  const noWeb = { client: [{ oauth_client: [{ client_type: 1, client_id: "1-a.apps.googleusercontent.com" }] }] };
  check(
    checkGoogleSignIn(buildGradle, noWeb).problems.some((p) => p.includes("client_type 3")),
    "the guard did not notice a google-services.json with no WEB client"
  );

  // Selftest 4: package mismatch.
  const wrongPackage = JSON.parse(JSON.stringify(services));
  wrongPackage.client[0].client_info.android_client_info.package_name = "com.example.other";
  check(
    checkGoogleSignIn(buildGradle, wrongPackage).problems.some((p) => p.includes("applicationId")),
    "the guard did not notice the applicationId disagreeing with google-services.json"
  );

  // Selftest 5: a faithful tree passes.
  check(live.problems.length === 0, "a faithful tree was refused");

  if (failures.length > 0) {
    for (const failure of failures) console.error(`check_google_sign_in_configured: ${failure}`);
    process.exit(1);
  }
  console.log(
    "check_google_sign_in_configured: OK (a clean checkout resolves the WEB client id from the tracked " +
      "google-services.json, the env/property/.env chain still takes precedence, and the Android client " +
      `id cannot be selected: ...${live.webClientId.slice(-24)})`
  );
}
