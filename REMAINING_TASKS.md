# REMAINING TASKS — VERIFIED STATUS

**Verification date:** 2026-11-30
**Verified against:** `main` @ `4541aea` (`remaining impl`)
**Method:** source code read directly. No claim below is taken from a prior report, changelog or
progress note in this file.

> **Why this file was rewritten.** The previous version contained contradictory statuses for the
> same task (e.g. `STAB-001-roborecovery` listed as both `NOT_STARTED` and `VERIFIED`), marked
> tasks `COMPLETED` with the note *"No new indicators added due to Android compilation blocker"*,
> and asserted **"JDK 25 (OpenJDK Temurin 25.0.4.1) IS available in the sandbox; `java -version`
> and `javac -version` both work"**. That assertion is false in this environment:
>
> ```
> $ java -version
> bash: java: command not found
> $ echo $ANDROID_HOME
> unset
> $ ls /usr/lib/jvm
> ls: cannot access '/usr/lib/jvm': No such file or directory
> ```
>
> The document was therefore not a reliable work list. This rewrite records what the source
> actually shows and is explicit about what cannot be verified here.

---

## Verification environment limits

| Capability | Available? | Consequence |
|---|---|---|
| Node.js / npm | ✅ | `functions/` build and tests run |
| `functions` `npm test` | ✅ | 349/349 pass |
| Firestore emulator | ❌ (no Java) | `rules-test/` cannot run — **31 tests all fail with "emulator must be specified"**, which is not a rule failure |
| JDK / Gradle | ❌ | No Kotlin compile, no unit tests, no lint |
| Android SDK / device | ❌ | No UI verification of any kind |
| MTN MoMo sandbox | ❌ | No live payment E2E |

**Any task whose acceptance criteria says "verify in UI", "run ./gradlew", or "test on device"
cannot be completed here.** It may still be *implemented*; it cannot be *verified*.

---

## Status of all 19 tasks

### LOW PRIORITY

| # | Task | Status | Evidence |
|---|---|---|---|
| 1 | `STAB-003-verification` | **Cannot verify here** | Requires Gradle test execution. No JDK. |
| 2 | `STAB-001-roborecovery` | **Cannot verify here** | Robolectric test; needs a JVM. The previous file asserted this was VERIFIED on the basis of "test assertion matches strings.xml" — that is reading two strings, not running a test. |
| 3 | Improve empty-state messages | **IMPLEMENTED** | `SearchModal.kt` contains both empty states: `"No verified service providers match your search criteria"` and `"No places found on Google Maps..."` (2 matches). Not UI-verified. |
| 4 | Improve loading indicators | **IMPLEMENTED (partially)** | `SearchModal.kt:222` has a `CircularProgressIndicator` for the Maps search. No app-wide loading system was found; this is one surface, not a systemic feature. |
| 5 | Improve error handling | **NOT IMPLEMENTED** | No error-state surface in `SearchModal.kt` (grep for `errorMessage`/`Snackbar`/`ErrorState` → 0). Other screens have ad-hoc handling; there is no unified error presentation. |

### MEDIUM PRIORITY

| # | Task | Status | Evidence |
|---|---|---|---|
| 6 | `ROLE-003-gate` | **ALREADY IMPLEMENTED** | `MainScreen.kt:399` renders the dashboard only when `isWorkerApprovedAndActivated`; the `else` branch at `:437` renders `WorkerVerificationStatusView`. The gate is real and fail-closed. |
| 7 | `SKILL-003-ui` | **ALREADY IMPLEMENTED** | `ServiceCatalogPicker.kt` implements category → primary → additional filtering using `ServiceTaxonomyCatalog`, with validation at `:247, 282, 319`. |
| 8 | `LOC-002-manual` | **ALREADY IMPLEMENTED** | `switchToManualDistrict` (`VM:1293`) is wired from `MainScreen:271` and `:380`. Note: no *geocoding* fallback was found — the district is a manual selection, which satisfies the task's core criterion but not the "geocoding fallback" clause. |
| 9 | `LOC-004-privacy` | **ALREADY IMPLEMENTED** | `ProviderDetailSheet.kt:36` takes `districtJobStats: Map<String,Int>`; `:405-411` renders the top 3 districts by count. No exact addresses are displayed. |
| 10 | `LOC-003-worker` | **ALREADY IMPLEMENTED** | `Repository:696` and `VM:1556` both expose `updateWorkerLocation(district, lat, lng, address)`. |
| 11 | `ROLE-002-mode` | **ALREADY IMPLEMENTED** | `VM:531` refuses `"Offer Skills"` without `canAccessWorkerFeatures()`; `currentActiveMode` persists at `Entities.kt:524`. |
| 12 | Complete offline synchronization | **PARTIALLY IMPLEMENTED** | `pending_actions` table exists with `flushPendingActions()` (`VM:2801`) and `DataBackupHelper.kt`. Queue draining exists. **No conflict-resolution policy was found**, and no dead-letter handling was traced. Not verified at runtime. |

### HIGH PRIORITY

| # | Task | Status | Evidence |
|---|---|---|---|
| 13 | `SEC-001-rules` | **IMPLEMENTED (with one known hole)** | 36 `match` blocks. The only authenticated-but-unscoped reads are `worker_stats` (`:265`) and `providers` (`:449`), both deliberate and documented as public-catalogue/reputation data carrying no PII. 19 rules are `write: if false` (server-only). **Hole:** `worker_kyc` create is `if isDocOwner(userId)` with no field guard, so a user can self-assert `kycStatus: 'APPROVED'` (audit finding F-4.1/F-6.1). |
| 14 | `SEC-003-storage` | **IMPLEMENTED** | `storage.rules` has 10 `match` blocks scoping uploads to `users/{uid}/**` with size and content-type limits. |
| 15 | `PAY-001-momo` | **IMPLEMENTED — deliberately disabled** | `initiateMoMoCollection` (`FirebaseService.kt:1724-1732`) is a hard-coded failure: `"Collections are unavailable pending payment safety review."` No client can start a payment. This is fail-closed, not broken. |
| 16 | `ROLE-001-data` | **IMPLEMENTED** | `UserProfileEntity` (`Entities.kt:523-524`) carries both `initialRole` and `currentActiveMode` on one row keyed by Firebase UID. |

### CRITICAL PRIORITY

| # | Task | Status | Evidence |
|---|---|---|---|
| 17 | Fix unauthorized database access | **PARTIALLY DONE — one real hole** | Comprehensive ruleset exists (36 blocks). But `worker_kyc` create has no field constraint (F-4.1), and `worker_training` update is owner-writable with no guard (F-4.2). Both let a worker forge their own verification state. **Cannot be verified**: the rules test suite cannot run here. |
| 18 | Verify real payment transaction security | **PARTIALLY DONE — cannot complete** | Verified by reading source: webhook treats the body as untrusted and re-queries the provider (`index.ts:1795-1815`); `authorizeWebhook()` exists in `functions/src/webhookAuth.ts` and is called at `index.ts:1819`; `wallet_entries` is `allow write: if false` (`firestore.rules:335`). **Cannot complete**: the task requires an MTN sandbox E2E and a doorstep brute-force test. Neither is possible here. |
| 19 | Complete Google authentication configuration | **IMPLEMENTED — cannot verify** | `app/google-services.json` exists and contains a real `oauth_client` (`420248329042-...apps.googleusercontent.com`). The previous file also flagged that an **invalid root `google-services.json`** breaks CI — that file is still tracked and still fails `check_repo_hygiene.mjs`. **Cannot verify**: signing in requires a device. |

---

## Summary

| Status | Count | Tasks |
|---|---|---|
| Already implemented (was listed as missing) | **6** | 6, 7, 8, 9, 10, 11 |
| Implemented, not UI-verified | **2** | 3, 4 |
| Implemented but with a known security hole | **2** | 13, 17 |
| Implemented — deliberately disabled | **1** | 15 |
| Implemented — blocked from verification by environment | **5** | 14, 16, 18, 19, 1 |
| Partially implemented | **2** | 12, 18 |
| Not implemented | **1** | 5 |
| Cannot verify without a JVM | **2** | 1, 2 |

**Six of the nineteen tasks were already complete when this file listed them as missing.** Tasks 6,
7, 8, 9, 10 and 11 required no work; writing them would have duplicated working code.

### What genuinely remains

| Real work | Blocked? |
|---|---|
| Task 5 — unified error presentation | Not blocked (Compose, but cannot be verified without a device) |
| Task 12 — offline conflict resolution and dead-letter handling | Not blocked to design; untestable here |
| Task 17 — field-guard `worker_kyc` create and `worker_training` update | **Blocked**: rules cannot be executed here, and shipping unexecuted security rules is how F-4.1 arose |
| Task 18 — payment E2E | **Blocked**: needs MTN sandbox |
| Task 19 — on-device Google sign-in | **Blocked**: needs a device |
| Tasks 1, 2 — test verification | **Blocked**: needs a JDK |

### To unblock the blocked work

1. **Restore a JDK + Android SDK** in this environment → unblocks tasks 1, 2 and any compile-level verification.
2. **Fix GitHub Actions billing** (`Account oloyaisaac · Actions $0.00 / $0.00 · Usage blocked`) → CI can run again.
3. **Remove the tracked invalid root `google-services.json`** → clears the two permanently-red
   hygiene checks on every branch.
4. **Provide an MTN sandbox credential** → unblocks task 18.

---

*This file records evidence, not intention. A task is only marked implemented when the code that
implements it is quoted above with a file and line reference.*
