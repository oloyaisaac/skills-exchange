/**
 * D-2026-11-24-2: a job is dispatched around the coordinates the customer pinned, and a job without
 * them produces NO_LOCATION rather than a guess.
 *
 * A4 keeps both sides honest: a current fix travels as a numeric pair, while no current fix means no
 * coordinate fields and the dispatcher's existing NO_LOCATION outcome. No stale last-known point,
 * default, or district-centre substitute may turn that absence into a location.
 *
 * These source-contract assertions connect the Android serializer to the TypeScript dispatcher. The
 * Firestore rules emulator test separately covers absent, explicit-null, half-pair, and valid-pair
 * create behavior; matching suites cover the no-contact NO_LOCATION result.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (relative) => readFileSync(new URL(`../../${relative}`, import.meta.url), "utf8");

function sliceKotlinMethod(source, signature) {
  const start = source.indexOf(signature);
  assert.ok(start >= 0, `missing Kotlin method: ${signature}`);
  // Bound by the next method KDoc, not a character count: long security comments must not hide
  // fields that are already inside the method under test.
  const end = source.indexOf("\n    /**", start + signature.length);
  return source.slice(start, end < 0 ? source.length : end);
}

test("a job can carry pinned coordinates", () => {
  const entities = read("app/src/main/java/com/example/data/db/Entities.kt");
  const job = entities.slice(entities.indexOf("data class JobPostEntity"), entities.indexOf("data class JobPostEntity") + 6000);
  assert.match(job, /var latitude: Double\? = null/, "a job must be able to hold a latitude");
  assert.match(job, /var longitude: Double\? = null/, "a job must be able to hold a longitude");
  // Null, not 0.0: (0, 0) is a real point in the Gulf of Guinea and would dispatch around it.
  assert.doesNotMatch(job, /var latitude: Double = 0\.0/, "0.0 is a real coordinate, not 'unknown'");
});

test("job creation persists the coordinates it was given", () => {
  const repo = read("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt");
  const addJob = repo.slice(repo.indexOf("suspend fun addJobPost"), repo.indexOf("suspend fun addJobPost") + 4000);
  assert.match(addJob, /latitude = latitude/, "addJobPost must pass its latitude into the entity");
  assert.match(addJob, /longitude = longitude/, "addJobPost must pass its longitude into the entity");
});

test("the Firestore mirror adds only the validated coordinate pair", () => {
  const service = read("app/src/main/java/com/example/data/remote/FirebaseService.kt");
  const sync = sliceKotlinMethod(service, "suspend fun syncJobToFirestore");
  assert.match(
    sync,
    /JobSyncPolicy\.jobLocationFields\(job\.latitude, job\.longitude\)/,
    "the job mirror must use the pair validator"
  );
  assert.match(sync, /\) \+ jobLocationFields/, "the validated pair is merged into the document payload");
});

test("a missing fix is omitted as absent, never serialized as null or zero", () => {
  const service = read("app/src/main/java/com/example/data/remote/FirebaseService.kt");
  const sync = sliceKotlinMethod(service, "suspend fun syncJobToFirestore");
  const policy = read("app/src/main/java/com/example/data/remote/JobSyncPolicy.kt");
  assert.match(policy, /fun jobLocationFields\(latitude: Double\?, longitude: Double\?\)/);
  assert.match(policy, /latitude == null[\s\S]*longitude == null[\s\S]*return emptyMap\(\)/);
  assert.doesNotMatch(sync, /"latitude" to \(job\.latitude \?: null\)/);
  assert.doesNotMatch(sync, /"longitude" to \(job\.longitude \?: null\)/);
});

test("only a REAL fix is posted, never the 0.0 placeholder", () => {
  // `GpsLocationState` starts at latitude = null and `isUsingCurrentLocation = false` until the GPS
  // callback delivers a fix (R10-P2-05). Sending the raw coordinates would eventually send a 0.0 that
  // looks like a real place to `resolveCentre`, which accepts (0, 0) and would dispatch around it.
  const vm = read("app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt");
  const guardStart = vm.indexOf("val fix = gpsLocationState.value");
  assert.ok(guardStart > 0, "the job sheet must read the device fix");
  const guard = vm.slice(guardStart, vm.indexOf("val jobId = repository.addJobPost("));
  // Asserted on the assignment itself, not merely on the presence of the words: a mutant that guards
  // only the LONGITUDE still leaves `isUsingCurrentLocation` and `takeIf` in this slice, and an
  // earlier version of this test passed it. Latitude is the one `resolveCentre` range-checks first.
  assert.match(
    guard,
    /val jobLatitude = fix\.latitude\?\.takeIf \{ fix\.isUsingCurrentLocation \}/,
    "latitude must be gated on a real fix and produce null, not a zero"
  );
  assert.match(
    guard,
    /val jobLongitude = fix\.longitude\?\.takeIf \{ fix\.isUsingCurrentLocation \}/,
    "longitude must be gated the same way"
  );
  const call = vm.slice(vm.indexOf("repository.addJobPost("), vm.indexOf("repository.addJobPost(") + 1200);
  assert.match(call, /latitude = jobLatitude/, "the job is created from the guarded value");
});

test("job location acquisition cannot reuse a cached or previous fix", () => {
  const helper = read("app/src/main/java/com/example/util/LocationHelper.kt");
  const acquisition = helper.slice(
    helper.indexOf("fun getCurrentLocation("),
    helper.indexOf("fun resolveNeighborhoodName(")
  );
  assert.doesNotMatch(
    acquisition,
    /getLastKnownLocation|useLastKnown/,
    "no current or persisted location may be substituted with a cached provider result"
  );
  assert.match(acquisition, /SystemClock\.elapsedRealtimeNanos\(\)/);
  assert.match(acquisition, /validateGpsFix\(/);
  assert.match(acquisition, /postDelayed\(timeout, CURRENT_FIX_TIMEOUT_MS\)/,
    "a silent provider must resolve as NO_LOCATION rather than leave an endless spinner");
  assert.match(acquisition, /finishListenerError\("A current position could not be read/);
  const requestGate = read("app/src/main/java/com/example/util/GpsLocationRequestGate.kt");
  assert.match(requestGate, /fixElapsedRealtimeNanos >= requestStartedAtNanos/);

  const main = read("app/src/main/java/com/example/ui/screens/MainScreen.kt");
  assert.doesNotMatch(main, /useLastKnown/,
    "the job-screen flow must use the helper's fresh-fix-only contract");
  const request = main.slice(main.indexOf("fun requestGpsLocationFix"), main.indexOf("val locationPermissionLauncher"));
  assert.match(request, /requestId = requestId/);
  assert.match(request, /onGpsLocationAcquired\([\s\S]*requestId = requestId/);
  assert.match(request, /requestGpsDetection\([\s\S]*requestId = requestId/);

  const vm = read("app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt");
  const start = vm.indexOf("fun beginGpsLocationRequest(");
  const end = vm.indexOf("fun isGpsLocationRequestActive", start);
  const requestStart = vm.slice(start, end);
  assert.match(requestStart, /gpsLocationRequestGate\.begin/);
  assert.match(requestStart, /isUsingCurrentLocation = false/);
  assert.match(requestStart, /latitude = null/);
  assert.match(requestStart, /longitude = null/);
  assert.match(requestStart, /detectedNeighborhood = null/);

  const gate = read("app/src/main/java/com/example/util/GpsLocationRequestGate.kt");
  assert.match(gate, /fun complete\(requestId: Long, action: \(\) -> Unit\)/);
  assert.match(gate, /activeGeneration != requestId/);
  assert.match(gate, /fun cancelActiveIf/);
});

test("a stale Android GPS callback cannot restore or fail a newer request", () => {
  const vm = read("app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt");
  const success = vm.slice(vm.indexOf("fun onGpsLocationAcquired("), vm.indexOf("fun requestGpsDetection(", vm.indexOf("fun onGpsLocationAcquired(")));
  const failure = vm.slice(vm.indexOf("fun requestGpsDetection("), vm.indexOf("fun dismissGpsBanner(", vm.indexOf("fun requestGpsDetection(")));
  assert.match(success, /gpsLocationRequestGate\.complete\(requestId\)/);
  assert.match(failure, /gpsLocationRequestGate\.complete\(requestId\)/);
  assert.match(success, /isValidGpsFix\(lat, lng, accuracy\)/);
  assert.match(failure, /latitude = null/);
  assert.match(failure, /longitude = null/);
});

test("onboarding and auth location reads are request-bound and singular", () => {
  for (const path of [
    "app/src/main/java/com/example/ui/screens/OnboardingScreen.kt",
    "app/src/main/java/com/example/ui/components/AuthModal.kt",
  ]) {
    const screen = read(path);
    assert.equal(
      [...screen.matchAll(/LocationHelper\.getCurrentLocation\(/g)].length,
      1,
      `${path} must route every location attempt through its single request-gated helper`
    );
    assert.match(screen, /gpsRequestGate\.begin/);
    assert.match(screen, /gpsRequestGate\.complete\(requestId\)/);
    assert.match(screen, /gpsRequestGate\.invalidate/);
    assert.match(screen, /cancelActiveIf/);
    assert.match(screen, /chooseManualDistrict\(district\)/);
    assert.match(screen, /Lifecycle\.Event\.ON_STOP/);
  }
});

test("the dispatcher still refuses to guess when they are absent", () => {
  // The server half is already correct and must not be weakened by this change.
  const runner = read("functions/src/matching/dispatchRunner.ts");
  assert.match(runner, /recordOutcome\(jobId, "NO_LOCATION", "job has no pinned coordinates"\)/);
  assert.match(runner, /export function resolveCentre/);
});

test("the create rule allows an absent or numeric pair and rejects malformed pairs", () => {
  // Absence is intentional for a job with no current fix; malformed pairs must not pass through.
  const rules = read("firestore.rules");
  const block = rules.slice(rules.indexOf("match /jobs/{jobId}"), rules.indexOf("match /jobs/{jobId}") + 12000);
  assert.match(block, /hasPinnedJobLocation\(\)/, "create must validate the optional coordinate pair");
  // And the helper must check the TYPE, not merely that both keys exist: a string latitude would
  // pass a presence check and then be rejected by `resolveCentre`, which reports NO_LOCATION --
  // silently, and only after the job was accepted.
  const helper = rules.slice(rules.indexOf("function hasPinnedJobLocation"), rules.indexOf("function hasPinnedJobLocation") + 700);
  assert.match(helper, /request\.resource\.data\.latitude is number/);
  assert.match(helper, /request\.resource\.data\.longitude is number/);
  assert.match(helper, /!request\.resource\.data\.keys\(\)\.hasAny\(\['latitude'\]\)/);
  assert.match(helper, /!request\.resource\.data\.keys\(\)\.hasAny\(\['longitude'\]\)/);
});
