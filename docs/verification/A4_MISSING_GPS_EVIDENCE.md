# A4 — Missing GPS remains `NO_LOCATION`

**Date:** 2026-11-24

**Scope:** A4 only, relating to `INT-003` and `FULL-027`. This records local implementation evidence; it is not an acceptance or completion claim for either PRD story.

## Implementation

- `LocationHelper` now exposes a fresh-fix-only API: there is no last-known lookup and no `useLastKnown` switch. All callers use that contract. A fix is accepted only when its elapsed-realtime timestamp is at or after that request's monotonic start. A silent provider resolves to an unknown position after 15 seconds and the registered listener is removed.
- Each job-screen GPS attempt receives a monotonically increasing `Long` identity. Beginning B invalidates A before clearing the prior coordinates; success, failure, permission denial, and platform-listener attachment are all checked against the active identity. A completed or cancelled request is one-shot, so late success/error callbacks cannot mutate the active request's state.
- Starting a new location request clears both coordinates and the detected place name, keeps `isUsingCurrentLocation` false until a validated fix arrives, and cancels the previous platform listener. Location state is updated under the same generation gate as callback acceptance.
- A stale timestamp, invalid coordinate/accuracy, missing or revoked permission, provider failure, explicit cancellation, or lifecycle stop leaves the job location unknown. Registered provider listeners are removed on supersession, cancellation, lifecycle stop, or ViewModel teardown; a pending system permission prompt is not mistaken for a registered location listener.
- Firestore serialization adds `latitude` and `longitude` together only when both are finite and within the dispatcher's valid ranges. Missing, half, non-finite, or out-of-range values produce no coordinate keys; no zero/default coordinate is substituted.
- The existing rules behavior is unchanged: a create may omit both coordinates or provide a numeric pair; explicit-null and half-pairs are rejected. The dispatcher retains `NO_LOCATION` and does not contact workers for an absent location.

## Task-specific files changed

- `app/src/main/java/com/example/util/LocationHelper.kt` — fresh provider update only; request-start monotonic timestamp, permission, coordinate and accuracy validation; 15-second timeout and cancellable listener cleanup.
- `app/src/main/java/com/example/ui/screens/MainScreen.kt` — routes startup, retry, and permission-result flows through one request-bound callback path; cancels registered listeners on lifecycle stop/removal.
- `app/src/main/java/com/example/ui/screens/OnboardingScreen.kt` and `app/src/main/java/com/example/ui/components/AuthModal.kt` — gate GPS callbacks and permission results by request identity, invalidate pending reads on manual district selection, and cancel live reads on stop/disposal.
- `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` — owns request generations, clears the prior fix, rejects stale/duplicate callbacks, refuses invalid fixes, handles revoked permission and cancellation, and cancels the worker-location listener with its coroutine.
- `app/src/main/java/com/example/util/GpsLocationRequestGate.kt` — synchronized generation/one-shot completion gate, monotonic timestamp check, finite/range fix validation, and cancellable listener handle.
- `app/src/main/java/com/example/ui/components/GpsLocationBanner.kt` and `TopHeaderBar.kt` — show a live location only when a permission-backed coordinate pair exists; an unresolved district does not display a prior name.
- `app/src/test/java/com/example/util/GpsLocationRequestGateTest.kt` — Android-module JVM regressions for A→B, A→B→C, stale success/error, B success/failure, cancellation, permission refusal, monotonic freshness, invalid fixes, and serialized completion.
- `app/src/main/java/com/example/data/remote/JobSyncPolicy.kt` — validate and build an optional coordinate pair.
- `app/src/main/java/com/example/data/remote/FirebaseService.kt` — merge only the validated pair into the job mirror.
- `app/src/test/java/com/example/data/remote/JobSyncPolicyTest.kt` — absent, explicit-null-equivalent, half-pair, invalid-range, and valid-pair cases.
- `functions/test/jobDispatchLocation.test.mjs` — source-contract coverage for omission, fresh acquisition, and the optional-pair rules contract.
- `functions/test/matchingEndToEnd.test.mjs` — exercise `NO_LOCATION` with both location fields absent and assert zero contacts.
- `rules-test/firestore.rules.test.mjs` — extend create-rule coverage with an explicit-null pair denial; existing cases cover absent, numeric pair, half-pairs, and nonnumeric coordinates.
- `firestore.rules` — comment-only clarification of the already-established optional-pair contract; no rule logic changed.
- `docs/verification/A4_MISSING_GPS_EVIDENCE.md` — this evidence record.

`prd.json` and `requirement_file.md` were not edited. Current PRD status remains `INT-003: NOT_STARTED` (P1, phase 22; dependencies `INT-001` and `INT-002`) and `FULL-027: NOT_STARTED` (P1, phase 25). No status was changed; this slice does not complete either story.

## PRD / requirement cross-check

- `INT-003` acceptance requires: posting to require a location or the sweep to skip with a visible reason; `sweepDispatchWindows` to report the skipped count; and the business decision to be recorded in `DECISIONS.md`. Its scope includes `functions/src/index.ts` and excludes `firestore.rules` until emulator execution. A4 alone does not satisfy these criteria.
- `FULL-027` requires the accurate location to work through the authoritative connected workflow, safe failure for unauthorized/duplicate/stale/concurrent/interrupted requests, and relevant build/unit/integration/security checks with explicit limitations. This validation found a superseded-callback gap and could not run Android or Firestore emulator checks.
- `requirement_file.md` §4 permits device coordinates when permission is granted and manual correction. §13.6 requires respecting permission and accuracy limits and forbids claiming perfect GPS accuracy. §20 includes non-invented location in the full-system mission. These remain broader than this A4 containment slice.

## Verification

### Passed

Command:

```sh
node --test functions/test/jobDispatchLocation.test.mjs functions/test/matchingEndToEnd.test.mjs functions/test/matchingDispatchRunner.test.mjs
```

Earlier validation evidence on the same targeted command was **56 passed, 0 failed, 0 skipped**. After adding the generation/cancellation source contract, the current dirty-worktree run is **57 passed, 0 failed, 0 skipped** on Node.js `v22.22.3`. The passing run includes source-contract checks and the matching behavior case where both job coordinate fields are absent, the result is `NO_LOCATION`, and no candidate is contacted. It is not Android runtime or Firestore-emulator evidence.

**Historical candidate fingerprint:** At the earlier 57-test checkpoint, `HEAD` was `3a40682929f4b1a2d53dc491eb4c941a25c9a1d7` and the dirty-worktree source fingerprint was SHA-256 `6a238220bb5bd079e6b4a071ae8cce41f21f8cacbbb449750475e34bb8034f46` over 465 inputs (all `functions/src/**/*.ts` and files under `functions/lib/`, the three selected Node test files, relevant Android location/data/serialization sources and tests, `firestore.rules`, rules test and lockfiles, Firebase config, function manifests, and the freshness-check script). The stream is HEAD hash, then sorted relative path + NUL + file bytes + NUL. This is historical and does **not** identify the current worktree. The prior `587115c33488491a0aefa9ec17b6417300a71c57f2a9860a34539aeba8de08ec` belongs to the earlier 56-test candidate and is preserved as historical evidence only. `npm --prefix functions run test:fresh` passed at that earlier checkpoint; that repository guard compares mtimes, not source/lib byte equality.

The following syntax/whitespace checks also exited successfully:

```sh
git diff --check -- app/src/main/java/com/example/util/LocationHelper.kt app/src/main/java/com/example/ui/screens/MainScreen.kt app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt app/src/main/java/com/example/data/remote/JobSyncPolicy.kt app/src/main/java/com/example/data/remote/FirebaseService.kt app/src/test/java/com/example/data/remote/JobSyncPolicyTest.kt firestore.rules rules-test/firestore.rules.test.mjs
node --check rules-test/firestore.rules.test.mjs
node --check functions/test/jobDispatchLocation.test.mjs
node --check functions/test/matchingEndToEnd.test.mjs
```

### Blocked / unavailable

- Firestore rules emulator test command:

  ```sh
  node --test --test-name-pattern='job creation accepts an absent or numeric location pair' rules-test/firestore.rules.test.mjs
  ```

  Result: Node exited before test discovery because `@firebase/rules-unit-testing` is not installed (`ERR_MODULE_NOT_FOUND`). The lockfile pins the declared dependency at `4.0.1`; the local `rules-test/node_modules` is absent. No `firebase` CLI was found in PATH or either local `.bin`, `FIRESTORE_EMULATOR_HOST` was unset, and `127.0.0.1:8080` (configured Firestore emulator port) was closed. Therefore the added explicit-null rule assertion has **not** been executed against an emulator; it is not reported as passing.

  Reproducible setup and focused command (from the repository root):

  ```sh
  # Install Temurin JDK 21 first; the repository's CI rules job uses Java 21 for the emulator.
  npm ci --prefix rules-test
  npm install --no-save --no-audit --no-fund firebase-tools@15
  npx firebase emulators:exec --config firebase.json --only firestore --project demo-skills-exchange "node --test --test-name-pattern='job creation accepts an absent or numeric location pair' rules-test/firestore.rules.test.mjs"
  ```

  The rules test contains assertions for absent pair (allow), explicit-null pair (deny), each half-pair (deny), and a numeric pair (allow). Those assertions remain unexecuted locally.

- Android unit test / compilation command:

  ```sh
  ./gradlew :app:testDebugUnitTest
  ```

  Current environment: a Temurin JDK `25.0.5.1` runtime is available at `/tmp/skills-exchange-jdk/jdk4py/java-runtime/bin/java` (verified with `java -version`). `ANDROID_HOME` and `ANDROID_SDK_ROOT` remain unset; no Android SDK, `adb`, or emulator was found, and no Gradle 9.5 distribution is cached. An earlier wrapper download failed with TLS/EOF errors; it was not retried. Therefore `:app:testDebugUnitTest` and Android module compilation remain unrun. The partial Kotlin verification command below is not a replacement for them.

  Source-only review (not an Android build/runtime result): the request gate serializes generation start and callback completion; `MainScreen` captures one `requestId` through permission, success, and error callbacks; `LocationHelper` rejects fixes before the request's elapsed-realtime start and rechecks permission around reverse geocoding. There is no last-known API or fallback. The Android-module JUnit suite covers A→B and A→B→C supersession, stale success/error, one-shot completion, cancellation, permission refusal, timestamp boundaries, and invalid coordinate/accuracy cases, but that JUnit suite has not run here. A separate Kotlin assertion runner has since compiled the real request-gate/handle implementation and executed its pure race/validation assertions; it does not compile the Android helper or UI wiring.

- Device scenarios 1–6 were **not run**: the Android SDK, emulator, and `adb` are unavailable (although a standalone JDK is now present), so no connected device could be enumerated. Permission grant/denial, disabled services, no fix, late old callback, and fresh-after-retry behavior have no device evidence. No production services were used and no real workers were contacted.

- At that earlier checkpoint, no broader repository test suite had been run; the later Functions-suite result is recorded below. No deployment or production check was performed.

## Follow-up verification on the current working tree

This section supersedes the earlier 57-test checkpoint above for current A4 source/test assertions. It is still dirty-worktree evidence, not a commit-only run.

- `node --test functions/test/jobDispatchLocation.test.mjs functions/test/matchingEndToEnd.test.mjs functions/test/matchingDispatchRunner.test.mjs` — **58 passed, 0 failed, 0 skipped**. The additional source-contract case confirms Onboarding and AuthModal each have exactly one request-gated fresh-location call and that manual selection/lifecycle paths invalidate or cancel it. No provider or handset was exercised.
- Functions checks: `npm --prefix functions run build` (`tsc`) passed; `npm --prefix functions test` — **3,032 passed, 0 failed, 0 skipped**; `npm --prefix functions run lint` passed; `npm --prefix functions run test:fresh` passed. The freshness guard checks source/lib output mtimes, not byte-for-byte equality.
- `PATH="/tmp/skills-exchange-jdk/jdk4py/java-runtime/bin:$PATH" ./verification/kotlin-check/run.sh` — passed: **102 logic assertions** (including 5 job-posting sync-copy assertions and 13 GPS gate/handle checks) and **41 callable-contract assertions**, all with zero failures. The script compiles the real `JobPostingSystemMessage.kt`, `GpsLocationRequestGate.kt`, and runner using Kotlin 2.2.10 and hand-written Compose stubs. It does not compile `LocationHelper`, the ViewModel, or the GPS screens, and does not run Android JUnit.
- `git diff --check` — passed.
- Java runtime verified as Temurin `25.0.5.1`. Android SDK/emulator/`adb` and a cached Gradle distribution remain unavailable. The Firestore rules emulator test and device acceptance remain unrun.

The old SHA-256 values above remain historical fingerprints; no new commit SHA is claimed by this follow-up. The local branch HEAD is `3a40682929f4b1a2d53dc491eb4c941a25c9a1d7` and these results include uncommitted worktree changes.

## Review boundary

A4 is **not fully accepted**: source now generation-binds callbacks and has regression coverage written, but the Android unit tests/compile, Firestore emulator assertion, and device scenarios could not run here. `INT-003` and `FULL-027` remain at their existing statuses; this slice does not satisfy their broader end-to-end criteria. No PRD status was changed. The existing broad dirty worktree was preserved; this continuation added A4 verification assertions and reconciled the A4 evidence record, plus a small A3 copy check. Nothing was staged, committed, pushed, deployed, or activated.
