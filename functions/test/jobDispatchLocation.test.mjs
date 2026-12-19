/**
 * D-2026-11-24-2: a job is dispatched around the coordinates the customer pinned, and a job without
 * them produces NO_LOCATION rather than a guess.
 *
 * That decision was written down, implemented on the server, and then never wired end to end:
 *
 *   - `JobPostEntity` has NO latitude/longitude fields, so the value could not be carried;
 *   - `syncJobToFirestore` therefore never writes them;
 *   - `firestore.rules` never mentions them, so nothing pins them on create either;
 *   - and `resolveCentre` reads exactly those two fields.
 *
 * The result is that every job created by this app resolves to `NO_LOCATION`, dispatch records that
 * outcome and stops, and automatic matching never runs for a real job. Nothing failed loudly, because
 * NO_LOCATION is a legitimate state for a job that genuinely has no coordinates -- the system cannot
 * tell "the customer did not give a location" from "the app never asked".
 *
 * These assertions are on source because each link is in a different language. The behavioural half --
 * that a job WITH coordinates dispatches around them -- is covered by the existing matching suites.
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

test("the Firestore mirror writes them to the job document", () => {
  const service = read("app/src/main/java/com/example/data/remote/FirebaseService.kt");
  const sync = sliceKotlinMethod(service, "suspend fun syncJobToFirestore");
  assert.match(sync, /"latitude" to/, "the dispatcher reads jobs.latitude; the mirror must write it");
  assert.match(sync, /"longitude" to/, "the dispatcher reads jobs.longitude; the mirror must write it");
});

test("an absent fix is written as absent, never as zero", () => {
  const service = read("app/src/main/java/com/example/data/remote/FirebaseService.kt");
  const sync = sliceKotlinMethod(service, "suspend fun syncJobToFirestore");
  // resolveCentre rejects null; it would ACCEPT 0.0 and dispatch around the Gulf of Guinea.
  assert.match(sync, /job\.latitude \?: null/, "a missing latitude must reach Firestore as null, not 0.0");
  assert.match(sync, /job\.longitude \?: null/, "a missing longitude must reach Firestore as null, not 0.0");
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

test("the dispatcher still refuses to guess when they are absent", () => {
  // The server half is already correct and must not be weakened by this change.
  const runner = read("functions/src/matching/dispatchRunner.ts");
  assert.match(runner, /recordOutcome\(jobId, "NO_LOCATION", "job has no pinned coordinates"\)/);
  assert.match(runner, /export function resolveCentre/);
});

test("the create rule requires a pair and pins it on create", () => {
  // Without this, a client could post a job with no coordinates and the dispatcher would silently
  // NO_LOCATION -- which is exactly the state this fix is repairing.
  const rules = read("firestore.rules");
  const block = rules.slice(rules.indexOf("match /jobs/{jobId}"), rules.indexOf("match /jobs/{jobId}") + 12000);
  assert.match(block, /hasPinnedJobLocation\(\)/, "create must require a coordinate pair");
  // And the helper must check the TYPE, not merely that both keys exist: a string latitude would
  // pass a presence check and then be rejected by `resolveCentre`, which reports NO_LOCATION --
  // silently, and only after the job was accepted.
  const helper = rules.slice(rules.indexOf("function hasPinnedJobLocation"), rules.indexOf("function hasPinnedJobLocation") + 700);
  assert.match(helper, /request\.resource\.data\.latitude is number/);
  assert.match(helper, /request\.resource\.data\.longitude is number/);
});
