# REVIEWER 1 — Project Architecture and Application Structure

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** repository root `/home/user/skills-exchange`, working tree at `main` (`8b635b4`)
**Scope:** architecture, modules, packages, dependencies, navigation, architectural consistency,
execution entry points.

---

## 1. Files examined

| Path | Why |
|---|---|
| `settings.gradle.kts`, `build.gradle.kts`, `app/build.gradle.kts`, `gradle.properties`, `version.properties` | module graph, plugins, SDK levels, dependency inventory |
| `app/src/main/AndroidManifest.xml` | components, permissions, exported surface |
| `app/src/main/java/com/example/MainActivity.kt` (83 lines) | actual entry point and top-level routing |
| `app/src/main/java/com/example/ui/screens/MainScreen.kt` (1225 lines) | primary navigation surface |
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` (3428 lines) | composition root, state ownership, coroutine surfaces |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt` (3422 lines) | data access layer |
| `app/src/main/java/com/example/data/db/{AppDatabase,Daos,Entities}.kt` | persistence layer and threading model |
| `app/src/main/java/com/example/data/remote/` (21 files) | remote integration surface |
| `functions/package.json`, `functions/src/**` (39 TS files, 11,380 lines) | backend module |
| `app/src/test/**` (71 files), `app/src/androidTest/**` (1 file) | test architecture |

---

## 2. Structure as built

### 2.1 Module graph — single module

`settings.gradle.kts` includes **one** Gradle module: `:app`. There is no `:core`, `:data`, `:domain` or
`:feature` split. The Kotlin source is organised by package convention only:

```
com/example                      1 file    MainActivity
com/example/data/db              5 files   Room entities, DAOs, migrations
com/example/data/local           1 file    SessionManager
com/example/data/remote         21 files   Firebase, Maps/Gemini, providers, FCM
com/example/data/repository      3 files   SkillsExchangeRepository + models
com/example/ui/a11y              1 file
com/example/ui/components       28 files   sheets, drawers, kanban, dialogs
com/example/ui/screens           2 files   MainScreen, OnboardingScreen
com/example/ui/theme             3 files
com/example/ui/viewmodel         1 file    SkillsExchangeViewModel
com/example/util                22 files   money, ids, validators, helpers
```

88 Kotlin files, 32,000 lines, in `app/src/main`.

**Status: Implemented, and internally consistent.** A single module is a legitimate choice for this
size of team; it is a non-blocking structural finding, not a defect.

### 2.2 Execution entry point — three-branch state machine, no navigation library

`MainActivity.onCreate` (`MainActivity.kt:33-78`) calls `setContent` and renders exactly one of four
states, decided by two observed flags plus one local flag:

```
showIntro (rememberSaveable, default true)
  ? AppIntro(isLoading = !isSessionRestored)
  : !isSessionRestored             -> full-screen CircularProgressIndicator
  : isOnboardingCompleted          -> MainScreen(viewModel)
  : else                           -> OnboardingScreen(viewModel)
```

**Verified by grep: there is no Navigation Compose dependency and no `NavHost`/`rememberNavController`
anywhere in `app/src/main`.** Routing inside `MainScreen` is driven by a `MutableStateFlow<String>` named
`activeMobileTab` (`SkillsExchangeViewModel.kt:162`, values `"List"`, `"Map"`, `"Jobs"`) and by a set of
independent boolean sheet flags (`isChatOpen`, `isEscrowSheetOpen`, `isQuoteComparisonOpen`,
`isIdentitySheetOpen`, …) declared as local `remember` state in `MainScreen`.

**Consequences established from the code, not assumed:**

1. **No back stack.** Pressing system Back from any sheet or from a non-default tab does not return to the
   previous screen; it leaves the Activity. Whether each `ModalBottomSheet` intercepts Back was not
   verified here and is a **cross-reference to R26**.
2. **Tab is a bare `String`.** `activeMobileTab == "List" || activeMobileTab == "Map"` (`MainScreen.kt:495`)
   means a typo in any future assignment silently falls through to a `else ->` branch. An `enum` (or
   sealed type) would make that a compile error. **Medium severity, non-blocking.**
3. **Deep links are absent** — no `<intent-filter>` other than `MAIN`/`LAUNCHER` in the manifest
   (`AndroidManifest.xml:47-58`). Notification navigation must therefore be in-app only; that is
   **cross-referenced to R16**.
4. **Process-death recovery is partial.** Only `showIntro` uses `rememberSaveable`. Tab selection and all
   sheet flags are plain `remember`, so they reset on process death; `activeMobileTab` is a ViewModel
   field so it survives configuration change but not process death. **Low severity.**

### 2.3 Composition root — manual dependency injection, one owner per dependency

There is **no DI framework** (no Hilt/Koin/Dagger; the only `hilt` string in `app/build.gradle.kts:166`
is a KSP exclusion filter). Dependencies are constructed eagerly in `SkillsExchangeViewModel`
(`SkillsExchangeViewModel.kt:85-101`):

```kotlin
class SkillsExchangeViewModel(application: Application) : AndroidViewModel(application)
  private val db             = AppDatabase.getDatabase(application)      // singleton
  private val firebaseService = FirebaseService(application)
  private val repository     = SkillsExchangeRepository(db, firebaseService)
  private val sessionManager = SessionManager(application)
  val geminiMapsService      = GeminiMapsGroundingService()
  val geminiAudioService     = GeminiAudioTranscriptionService()
```

`AppDatabase.getDatabase` is a correctly synchronised double-checked singleton
(`AppDatabase.kt:809-820`).

**Verified as a genuine architectural control:** exactly one `FirebaseService` exists per ViewModel and it
is injected into the repository, so the auth listener has a single owner. This matters because the
alternative (a second instance for UI) causes "who is signed in" to disagree with itself.

**Cost of the manual root:** the ViewModel is 3,428 lines and owns DB + Firebase + repository + session +
2 AI services. Every feature added to it grows the same class. **This is the single largest structural
risk in the application** and is a **High-severity maintainability finding, non-blocking for release**
(see F-1.4).

### 2.4 Layering — one real violation class, and one that turned out not to be

**Not a violation (checked, then dismissed):** 19 of 35 files under `ui/` import from `com.example.data.db`,
which looks like UI reaching into persistence. Inspecting what they import shows they import **entities
only** — `JobPostEntity` (9), `ServiceProviderEntity` (7), `UserProfileEntity` (4), and so on. No composable
receives `AppDatabase` or `SkillsExchangeRepository`; `grep` for `repository: SkillsExchangeRepository` or
`db: AppDatabase` as a composable parameter returns **nothing**. Entities are being used as view models,
which is a purity concern, not a layer bypass.

**Real violation:** `MainScreen` and several components receive 20–40 individual lambdas from the
ViewModel (e.g. `MainScreen.kt:440-450` passes `onStartTraining`, `onSwitchToClientMode`,
`onAdvanceStatus`, `onOpenChat`, `onOpenEscrowSheet`, `onOpenQuoteComparison`, `onCancelTask` …). This is a
"god-props" pattern that couples every screen to the full ViewModel surface and makes each composable
untestable in isolation. **Medium severity, non-blocking.**

### 2.5 Threading and concurrency model — sound

| Check | Result |
|---|---|
| `viewModelScope.launch` in ViewModel | **87** |
| `withContext(Dispatchers.IO)` in ViewModel | 1 |
| `Dispatchers.IO` anywhere in repository | **0** |
| Room DAO `suspend fun` | **121** |
| `allowMainThreadQueries()` | **absent** (verified: no match) |
| Firebase `.await()` in `FirebaseService` | **51** |
| `runBlocking` in `FirebaseService` | **0** |
| `runBlocking` in `app/src/main` | **0** |

The absence of explicit `Dispatchers.IO` looked like a main-thread-I/O defect; it is not. Every database
call goes through a Room `suspend` DAO, which Room dispatches onto its own query executor, and every
Firebase call uses the coroutine `.await()` adapter. `allowMainThreadQueries()` is not enabled. **This is
correct, and it is a deliberate looking design rather than an accident** (the Kotlin `suspend` boundary does
the dispatching). **No finding.**

### 2.6 Background work

- **No WorkManager.** `grep` for `WorkManager|WorkRequest|PeriodicWork` returns nothing.
- **FCM service exists and is registered**: `SkillsExchangeMessagingService : FirebaseMessagingService`
  (`data/remote/SkillsExchangeMessagingService.kt:24`) with `onNewToken` (:56) and `onMessageReceived`
  (:64), declared in the manifest with `exported="false"`.
- **Offline queue has a real driver, not just a table.** `PendingActionDao` (Daos.kt:217) is drained by
  `SkillsExchangeRepository.drainPendingActionQueue()` (:3072), triggered from
  `SkillsExchangeViewModel.flushPendingActions()` (:2803) which holds a `Mutex.tryLock()` single-flight
  guard, and **is invoked automatically on reconnect** by a collector over
  `NetworkConnectivityObserver.observe()` (`SkillsExchangeViewModel.kt:330-335`). Unknown action types are
  retried against a cap and then dead-lettered; the remaining count is published so the UI can show it.

**Verified: offline retry is wired end-to-end at the architectural level.** Whether each action type is
correctly implemented is **R24's** assignment, not this one.

### 2.7 Dependency inventory

Android (non-AndroidX): Firebase BOM with Auth, Firestore, Storage, Messaging, Functions, **Firebase AI**,
App Check (reCAPTCHA + Play Integrity + debug), Moshi, OkHttp + logging interceptor, Coil, Play Services
Auth 20.5.0, Google ID, Play Services **Maps**. `play-services-location` is **commented out**
(`app/build.gradle.kts:264`); location is obtained from the platform `LocationManager` instead
(`util/LocationHelper.kt:55-79`, `getLastKnownLocation`). That is a real accuracy limitation →
**cross-referenced to R13**, not a Reviewer 1 finding.

Backend (`functions/package.json`): exactly three runtime dependencies — `firebase-admin ^12.7.0`,
`firebase-functions ^6.0.0`, `axios ^1.4.0`. 39 TypeScript files, 11,380 lines. No web framework, no ORM.
This is a lean and honest backend dependency set.

### 2.8 Test architecture

| Area | Files |
|---|---|
| `app/src/test` (JVM/Robolectric) | **71** — `data` 40, `util` 13, `ui` 11, top-level 7 |
| `app/src/androidTest` (instrumentation) | **1** — `ExampleInstrumentedTest.kt` |

Frameworks: JUnit4, Robolectric, Roborazzi (screenshot), Compose UI test (in JVM via Robolectric),
coroutines-test. **There is effectively no on-device instrumentation coverage** — the single file is the
project template. Quantification belongs to **R28**; recorded here as a cross-reference because it is an
architectural property (all UI testing is JVM-hosted Robolectric, which is why `robolectric.properties`
must pin `sdk=34`).

---

## 3. Tests performed in this reviewer

Executed locally in this environment:

```
$ node --version            -> v22.22.3
$ java / javac / gradle / adb -> NOT INSTALLED
$ echo $ANDROID_HOME        -> (unset)

$ cd functions && npm ci    -> completed
$ cd functions && npm run build -> tsc, exit 0
$ cd functions && npm test
    # tests 349 | # pass 349 | # fail 0 | # cancelled 0 | # skipped 0 | duration_ms 2722

$ for f in scripts/check_*.mjs; do node "$f"; done
    -> 17 pass, 1 fail (check_lint_report.mjs: requires a Gradle lint artefact that only CI produces)
```

**Not run, and why:** Android compilation, JVM unit tests (582 per the last CI run) and lint **cannot** be
executed here — no JDK, no Android SDK, no Gradle. The assertions in §2.5 about threading are static
analysis of the source, not runtime observation. This limitation applies identically to every later
reviewer and is restated in each report.

---

## 4. Findings

| ID | Finding | Severity | Blocks release? |
|---|---|---|---|
| F-1.1 | No navigation library and no back stack; routing is `when`-on-`String` plus boolean sheet flags in one 1,225-line screen. Back behaviour from sheets is unverified. | Medium | No |
| F-1.2 | Tab state is a bare `String` (`"List"`/`"Map"`/`"Jobs"`) so a mistyped value silently falls into an `else` branch instead of failing to compile. | Low | No |
| F-1.3 | Process-death recovery is partial: only `showIntro` is `rememberSaveable`; tabs and sheet flags are plain `remember`. | Low | No |
| F-1.4 | **God object.** `SkillsExchangeViewModel` is 3,428 lines and `SkillsExchangeRepository` 3,422, both single files owning every feature. Composition root is manual with no DI framework. This is the largest structural risk in the codebase. | **High** | No (maintainability, not runtime) |
| F-1.5 | "God-props": screens accept 20–40 individual lambdas from the ViewModel, making them individually untestable. | Medium | No |
| F-1.6 | Single Gradle module; no `:data`/`:domain` separation. Entities used directly as UI models. | Low | No |
| F-1.7 | No on-device instrumentation coverage; all UI testing is JVM-hosted Robolectric. | Medium | No (owned by R28) |
| F-1.8 | `play-services-location` commented out; platform `LocationManager.getLastKnownLocation` used instead of Fused provider → stale/coarse fixes. | Medium | No (owned by R13) |

**No Architectural blocker was found.** The application has a coherent, working architecture: one module,
manual composition root, unidirectional state flow from ViewModel to Compose, Room+Firebase behind a
repository, coroutine-correct I/O, and an offline queue with a real reconnect driver.

---

## 5. Section 6 evidence block (consolidated)

| Field | Value |
|---|---|
| Reviewer | 1 — Project Architecture and Application Structure |
| Status | **Implemented and verified** (structure); **implemented, unverified at runtime** (behaviour) |
| Evidence | 88 Kotlin files / 32,000 lines `app/src/main`; 39 TS files `functions/src`; 349 backend tests passing locally; manifest with 1 activity, 1 FCM service, 1 FileProvider, no custom Application class |
| Verified how | Direct file inspection, `grep`-based call-graph checks, local execution of the backend suite and guard suite |
| Not verified | Any Android runtime behaviour (no JDK/SDK/device in this environment) |
| Blocks production | **No** — architecture is sound; F-1.4/F-1.7 are debt, not release blockers |

---

## 6. Report completeness check

- [x] Relevant source files identified
- [x] Implementation examined (not documentation)
- [x] Execution paths traced (entry point → routing → ViewModel → repository → Room/Firebase)
- [x] Verified functionality listed (§2)
- [x] Defects listed with paths/lines (§4)
- [x] Missing functionality identified (navigation stack, deep links) (§2.2)
- [x] Tests performed and results recorded (§3)
- [x] Local limits stated explicitly (§3)
- [x] Cross-references recorded in the index rather than chased

**REPORT VERIFIED.** Proceeding to Reviewer 2 (Authentication) only.
