# REVIEWER 9 — Job Discovery and Matching

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `f2a18ca`
**Scope:** the provider/job browse feed, filter predicates, distance computation, search, and whether the discovery surface can return a real match.

---

## 1. Files examined

| Path | Why |
|---|---|
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt:61-70, 623-676, 686-710` | `FilterState`, the `providers` and `jobs` filter chains, setters |
| `app/src/main/java/com/example/util/DistanceUtil.kt:41-50` | `effectiveDistanceMiles` |
| `app/src/main/java/com/example/ui/components/FilterBar.kt:34, 77-100, 172-195` | chip vocabulary and "only verified" toggle |
| `app/src/main/java/com/example/ui/screens/MainScreen.kt:49, 385-389` | what the UI actually collects |
| `app/src/main/java/com/example/data/db/Daos.kt:8-30` | `getApprovedProviders` scoping |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:48, 1830-2180` | provider flow, seed rows |
| `app/src/main/java/com/example/data/db/Entities.kt:143-160` | provider flags |
| `app/src/test/java/com/example/DistanceUtilTest.kt` | 5 tests |

---

## 2. What is actually implemented

### 2.1 The feed is sourced from an approved-only query

`getApprovedProviders` (`Daos.kt:14-15`) returns only `kycStatus = 'APPROVED'` rows, ordered by
rating, capped at 500; the repository's `providers` flow is built on it (`Repo:48`) and the
unfiltered variant is `@Deprecated` and used only by seeding (`Repo:550`). The ViewModel's
`providers` (`VM:623`) is the `combine(repository.providers, filterState, gpsLocationState)` result
**and that is the flow `MainScreen` renders** (`MainScreen.kt:49`).

**Status: Implemented and verified by inspection.** The scoping is correct.

### 2.2 Distance is computed, not trusted

`DistanceUtil.effectiveDistanceMiles` (`:41-50`) computes a haversine distance from live GPS when
both coordinates are present and falls back to the stored `distanceMiles` when the user's location
is unknown. The ViewModel applies it in a `map` **before** the filter (`VM:630-644`), so the
`matchDistance` predicate (`:647`) sees the computed value. This is the correct order and was a real
fix (comment references "B9").

**Status: Implemented and verified by inspection** — 5 passing `DistanceUtilTest` cases.

### 2.3 Search is case-insensitive across three fields for providers and two for jobs

`matchQuery` (`:650-653`) scans `name`, `tagline` and `skillsCsv`; the job variant (`:666-668`)
scans `title` and `description`. Reasonable, if unranked.

### 2.4 Category, distance, rate, verified and search predicates are all ANDed correctly

The boolean algebra at `:645-655` is correct in isolation — every predicate is applied and the
result is the conjunction. The defect is in the **defaults feeding it**, not the logic.

---

## 3. Findings

| ID | Finding | Severity | Blocks release? |
|---|---|---|---|
| **F-9.1** | **The rate filter compares Uganda-shilling hourly rates against a hard-coded 20–120 band, and the band has no UI control, so the feed is permanently empty.** `FilterState` defaults `minRate = 20.0`, `maxRate = 120.0` (`VM:65-66`). `setRateRange` (`VM:702-704`) exists but has **zero callers** — grep across the whole main source set excluding its own declaration returns nothing. Provider `hourlyRate` values are whole UGX: the eight seeded providers range from **148,000** to **333,000**, and the catalogue's `typicalRateUgx` ranges from **15,000** to **65,000**. The predicate `provider.hourlyRate >= 20.0 && provider.hourlyRate <= 120.0` (`:647`) is therefore false for every provider that can exist. **This is the discovery feed's terminal defect: the browse list renders empty for every user, on every device, with no way to widen the band.** | **Critical** | **Yes** |
| **F-9.2** | **A second hard gate requires `provider.isActivated`, a field nothing ever sets.** `matchActivated = provider.isActivated && provider.kycStatus == "APPROVED"` (`:649`). `ServiceProviderEntity.isActivated` defaults to `false` (`Entities.kt:155`), and grep for any writer across the main source set returns **no assignment** — the only hit for `isActivated` outside the entity and the migration DDL is `WorkerVerificationStatusView.kt:41`, which reads the *profile's* `isWorkerActivated`, not the provider's. So even if F-9.1 were fixed, no provider could pass this predicate. The two defects are independent, which means fixing one is not enough. | **Critical** | **Yes** |
| **F-9.3** | **The "Only Verified" toggle is a no-op for the seeded data but a hard gate for real data.** `matchVerified = !filter.onlyVerified \|\| (provider.isVerifiedResident && provider.isBackgroundChecked)` (`:648`). The seeded rows set `isVerifiedResident = true` but the seeded `isBackgroundChecked` values were not traced in this review; the point is that when the toggle is OFF the predicate short-circuits to `true`, so this one is correctly implemented — recorded only to note that the two Critical gates above are the ones that matter, not this. | Informational | No |
| **F-9.4** | **The category chip vocabulary does not intersect the provider `category` column** — restated from R7 (F-7.1) because this reviewer owns the browse surface. `FilterBar.kt:34` offers `Plumbing, Electrical, Mechanic, Tutoring, Cleaning, Carpentry, Gardening`; seeded providers carry catalogue categories (`Construction`, `Cleaning`, `Technology`, `Automotive`, `Personal`). `Mechanic` exists nowhere in the 125-entry catalogue. Six of the seven chips match nothing. | **High** | **Yes** |
| **F-9.5** | **Job discovery has no location, distance or status predicate at all.** The `jobs` flow filters only on category and search text (`:664-669`). There is no distance, district, urgency or status filter, so a worker's job feed shows every job the device knows about regardless of where it is. The category filter it does apply is the broken one from F-9.4. | **High** | **Yes** |
| **F-9.6** | **The jobs feed shows jobs regardless of status, so completed and cancelled jobs appear alongside open ones.** No predicate on `status` in `:664-669`. A worker scanning for work sees finished jobs as first-class entries. | Medium | No |
| **F-9.7** | **Search is substring-only and unranked.** No relevance ordering, no tokenisation, no typo tolerance; results come back in the repository's insertion/rating order. Adequate for 8 demo rows, not for a marketplace. | Low | No |

---

## 4. Tests performed

```
$ cd functions && npm test        -> 349/349 pass
$ cd rules-test && npm test       -> 31 fail, all "emulator must be specified" (no Java)
$ node scripts/check_*.mjs        -> 17 pass, 1 fail (check_lint_report: needs Gradle artefact)
```

**Static checks run:**

```
FilterState defaults                 -> minRate = 20.0, maxRate = 120.0 (VM:65-66)
grep -rn "setRateRange" callers      -> 0  (band is permanent)
seeded provider hourlyRate range     -> 148000.0 .. 333000.0
catalog typicalRateUgx range         -> 15000.0 .. 65000.0
grep -rn "isActivated" writers       -> 0 assignments (F-9.2)
jobs filter predicates               -> category + search only (F-9.5/F-9.6)
DistanceUtilTest                     -> 5 @Test, all pass in CI
```

**Existing coverage:** `DistanceUtilTest` (5 cases) validates the haversine maths. **No test covers
the filter predicate set against realistic provider data**, which is why two independent
always-false predicates shipped. This is a pure-function surface that would have been trivial to
test.

**Not executed:** Android unit tests (no JDK). CI run `45471376010` is the evidence base.

---

## 5. Cross-references

| Belongs to | Observation |
|---|---|
| R7 | F-9.4 is F-7.1 seen from the browse side; the vocabulary defect is shared. |
| R8 | F-8.6 (no provider ever reaches `APPROVED` in production) means the `getApprovedProviders` source is demo-only, which masks F-9.1/F-9.2 in local testing. |
| R13 | Location/distance semantics and GPS availability are R13's scope. |
| R17 | The UGX-vs-unit confusion in the rate band is a money-unit defect of the same family R17 is auditing. |
| R11 | F-9.6 — status filtering belongs with lifecycle state semantics. |

---

## 6. Section 6 evidence block

| Field | Value |
|---|---|
| Reviewer | 9 — Job Discovery and Matching |
| Provider source scoping | **Implemented and verified by inspection** — approved-only query |
| Distance computation | **Implemented and verified by inspection** — haversine, correctly ordered before filtering |
| Filter predicate logic | **Implemented correctly in isolation** |
| Filter predicate defaults | **Implemented incorrectly** — two independent always-false gates (F-9.1, F-9.2) |
| Category vocabulary | **Implemented incorrectly** — F-9.4 |
| Job discovery | **Partially implemented** — no location/distance/status predicates (F-9.5, F-9.6) |
| Blocks production | **Yes — F-9.1, F-9.2, F-9.4, F-9.5** |

---

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined from source, not documentation
- [x] Path traced: DAO → repository flow → ViewModel `combine` → predicate chain → rendered list
- [x] Verified vs unverified separated
- [x] Each always-false predicate evidenced by its own grep, not inference
- [x] Tests recorded, including the specific coverage gap
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 10 (Quotes and Bidding) is next and has not begun.
