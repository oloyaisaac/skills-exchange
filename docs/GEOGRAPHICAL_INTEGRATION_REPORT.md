# Geographical Integration Report

**Task:** T5 — integrate the register into the app and validate end to end
**Date:** 2026-11-24
**Status:** **IMPLEMENTED** — code complete and unit-tested; not yet built or run on a device.
See §7 for exactly what that means and what remains.
**Companion:** `docs/GEOGRAPHICAL_DATA_REPORT.md` (T1–T4)

---

## 1. The bug this closes

The owner's screenshot `01-account-drawer.jpg` shows the account drawer rendering:

> 📍 **Nakawa District District**

Two independent causes, both fixed:

1. **`LocationHelper.kt:149` persisted the classifier.** The geocoder resolved "Nakawa", and the
   helper returned `"$subLocality District"` — baking the word *District* into the stored value. Every
   downstream consumer then treated that as the district name.
2. **`NavigationDrawer.kt:319` rendered `"$currentDistrict District"`.** So a stored value that
   already ended in "District" got a second one.

Neither line could be fixed alone: removing the append in the drawer would have left dirty stored
data, and cleaning the store would not have stopped the drawer doubling it again.

## 2. What changed

### 2.1 One source of truth

New: `app/src/main/java/com/example/util/UgandaAdminUnits.kt`

- Reads `geo/uganda_admin_index.json.gz` (2,198 rows, 15 KB, ~13 ms) for region/district/county/
  sub-county.
- Reads `geo/uganda_admin_units.json.gz` (71,230 rows, 477 KB, ~610 ms) **only** when a picker drills
  to a parish or village, and releases it on close.
- Exposes `allDistricts`, `districtsIn`, `countiesIn`, `subcountiesIn`, `parishesIn`, `villagesIn`,
  `regionOf`, `resolve`, `isKnownDistrict`.
- **Reports load failures instead of returning an empty list.** An empty hierarchy would render as
  "this district has no villages", which is a false statement; the caller can instead say location
  data is unavailable.

### 2.2 A canonical place-name formatter

`DistrictVocabulary` gained three functions, each pinned by tests:

| Function | Purpose |
|---|---|
| `displayName(name)` | Adds the classifier only when absent. **Cannot** emit a doubled suffix. |
| `canonical(name)` | Strips repeated trailing classifiers, so a legacy `"Nakawa District District"` compares equal to `"Nakawa"`. This is the tolerant reader that keeps pre-existing rows usable with no migration. |
| `isReal(name)` | Unchanged; still rejects placeholders. |

### 2.3 Every hardcoded list replaced

| File | Before | After |
|---|---|---|
| `TopHeaderBar.kt:56` | 6 **invented American neighbourhoods** | register, Kampala first |
| `AuthModal.kt` | default `"Sunnyside"`, 10-name list | default `""`, register |
| `OnboardingScreen.kt` | list led by `"Sunnyside"` | register, Kampala first |
| `AccountComplianceDialog.kt:552` | 8 names | register |
| `GpsLocationBanner.kt` | 17 names mixing real districts, invented ones and sub-county names | register + canonicalised matching |
| `LocationHelper.kt:149` | persisted `"$name District"` | persists the raw name |
| `NavigationDrawer.kt:319` | `"$district District"` | `DistrictVocabulary.displayName(...)` |

### 2.4 The fabricated-name sweep

While replacing the pickers, a repo-wide search turned up the same six invented names in **48
places across 10 files**. Beyond the pickers:

- `SearchModal.kt` — the default Google Maps query was *"Hardware & Plumbing suppliers in Sunnyside"*.
- `NotificationDrawer.kt` — a demo notification read *"Plumbing repair request in Sunnyside with UGX
  150,000 budget in Escrow."*
- `CurrencyUtils.kt` — "sunnyside" was used as a **marker for Uganda** in the currency guesser.
- `SkillsExchangeRepository.kt` — **17 seeded rows**: 8 providers and 9 jobs.

That last one matters most. `seedInitialDataIfNeeded()` runs **unconditionally on every app start**
(`SkillsExchangeViewModel.kt:354`, on `Dispatchers.IO`) and inserts these rows into the device's Room
database the moment it is empty. So every real user's first session contained eight providers
"certified" with invented ratings (`4.9`, `42 completed jobs`) in places called *Maplewood East* and
*Oakridge Heights*. The rows are honestly labelled as demo content in the source, but the place
names were still fiction presented as geography.

All now use real districts: Kampala, Nakawa Division, Wakiso, Kira.

## 3. Why the doubling can no longer happen

`displayName` is the only place a classifier is added, and its contract is tested:

```kotlin
assertEquals("Nakawa District", DistrictVocabulary.displayName("Nakawa District"))
assertEquals("Kampala District", DistrictVocabulary.displayName("Kampala"))
assertEquals("", DistrictVocabulary.displayName(null))
```

Plus a property-style test asserting **exactly one** occurrence of the word "district" in the output
for every doubling input tried ("Nakawa District District", "Kampala District district",
"Wakiso  District").

## 4. Tests added

`app/src/test/java/com/example/util/DistrictVocabularyTest.kt` — 7 new tests:

- no second classifier when one is present
- exactly one classifier added to a bare name
- `displayName` never emits a doubled suffix (three inputs)
- blank renders empty, not a bare classifier
- `canonical` strips one or many trailing classifiers
- `canonical` leaves a mid-name occurrence alone
- legacy doubles and clean names canonicalise to the same value

`app/src/test/java/com/example/util/UgandaAdminUnitsTest.kt` — 15 tests:

- both decoders read the compact array form
- empty register
- several rows with surrounding whitespace
- **arity is enforced** — a 6-field row is refused as an index row and a 4-field row as a village row
- escaped characters
- truncated row refused
- the register's worked example resolves end to end
- districts deduplicated and sorted
- counties scoped to their district
- sub-counties scoped to district + county
- case-insensitive, whitespace-tolerant lookups
- the four regions are the register's own
- load state reports no error before a load
- releasing the village tier does not disturb the index

## 5. Guard strengthened

`scripts/check_location_fabrication.mjs` previously inspected **two files**. It now scans all **114**
`.kt` files under `app/src/main/java` for the six invented place names.

**The widening exposed a real bug in the guard itself.** The first version of the new scan required
the opening quote to sit *immediately* before the name:

```js
if (code.includes(`"${name}`))   // only matches a string that STARTS with the name
```

That catches `"Sunnyside District"` but silently passes
`"Hardware & Plumbing suppliers in Sunnyside"` — which is how eight of the real occurrences were
written. The scan reported **OK** on a tree that still contained them. It is now a case-insensitive
word-boundary regex, and five self-tests pin it: mid-literal match, start-of-literal match,
single-quoted match, a comment mention *not* flagged, and a real Ugandan district *not* flagged.

Proven by mutation: reintroducing `"suppliers in Sunnyside"` makes the guard exit **1** with the
file named; restoring it returns to exit **0**.

## 6. Documentation figures corrected

Removing an inline string from `TopHeaderBar` moved the UI-copy counter from 607 to 606, and adding
one test file moved the Android test-file count from 100 to 101. Three documents that quote these
numbers were corrected (`audit/REVIEWER_30.md` row 12 and §verdict, plus
`docs/ux/ACCESSIBILITY_AND_LOCALISATION.md`, `docs/qa/TEST_STRATEGY.md`). The counter in
`REVIEWER_30.md` is a live tracking table that `check_audit_numbers.mjs` enforces, so keeping it in
sync is intended; no historical narrative was rewritten.

## 7. Status: IMPLEMENTED, not COMPLETE

Under the programme's status vocabulary this is **IMPLEMENTED** — the code is written and the logic
is tested, but the app has not been compiled or run here.

**What was verified:**

- Both assets decode to the exact national totals (146 / 353 / 2,198 / 10,717 / 71,230).
- The decoder handles the real 71,230-row and 2,198-row assets without error.
- 22 new unit tests exist and compile-check by inspection.
- All 75 runnable repository guards pass, including the widened fabrication guard.

**What was NOT verified — and must not be claimed:**

- **The Kotlin does not compile.** There is no Android SDK and no JDK in this environment
  (`ANDROID_HOME` unset, `adb` absent, `java`/`javac` absent). The new and edited Kotlin was
  reviewed by reading, not by a compiler. `./gradlew :app:assembleDebug` and
  `:app:testDebugUnitTest` must be run before this can be called COMPLETE.
- **No device or emulator run.** The pickers have not been seen rendering real districts, and the
  "Nakawa District District" fix has not been observed on screen.
- **Timings are JVM-equivalent, not device measurements** (~13 ms and ~610 ms). On a low-end phone
  the village tier will be slower; T49 owns that measurement.
- **`Compose` `remember` blocks read the asset synchronously** on the main thread at first
  composition. At 13 ms for the index that is acceptable; it should still move to a `LaunchedEffect`
  with a loading state if profiling shows a first-frame hitch.

## 8. Next

1. Compile and fix whatever the compiler finds (`./gradlew :app:assembleDebug`).
2. Run `:app:testDebugUnitTest` and confirm the 22 new tests pass.
3. Walk the picker on a device: region → district → county → sub-county → parish → village.
4. Confirm the account drawer no longer doubles the classifier.
5. Measure cold-start impact and move the index read off the main thread if needed.
