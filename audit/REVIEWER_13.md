# REVIEWER 13 — Location and Mapping

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `17b9bc8`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** whether "where is the user" is answered truthfully — from GPS, from the geocoder, and
from the manual district pickers.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `app/src/main/java/com/example/util/LocationHelper.kt` | the GPS read and the reverse geocode |
| `app/src/main/java/com/example/util/DistrictVocabulary.kt` | what counts as a real district |
| `app/src/main/java/com/example/util/DistanceUtil.kt` | haversine and its fallback |
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` | GPS state, district state, provider filter |
| `app/src/main/java/com/example/ui/components/AuthModal.kt` | district on the signup path |
| `app/src/main/java/com/example/ui/screens/OnboardingScreen.kt` | district on the onboarding path |
| `app/src/main/java/com/example/ui/components/GpsLocationBanner.kt` | manual district picker |
| `app/src/main/java/com/example/ui/components/TopHeaderBar.kt` | district dropdown |
| `app/src/main/java/com/example/ui/screens/MainScreen.kt` | GPS call sites |

---

## 2. F-13.1 — a place the phone never found became the user's district (MEDIUM)

`resolveNeighborhoodName` ended:

```kotlin
            "Sunnyside District"
        } catch (e: Exception) {
            "Sunnyside District"
        }
```

Three ways to reach it, all ordinary: `Geocoder.isPresent()` is false (no Play services, no
backend geocoder), it returns an empty list, or it throws. In each case the app answered with a
plausible neighbourhood name and no error.

That string is indistinguishable from a real district to every caller. It travelled:

```
resolveNeighborhoodName → DeviceLocationResult.neighborhoodName → onGpsLocationAcquired
    → setDistrict("Sunnyside District") → the user's profile
    → the `district` on every job they post
```

And `AuthModal` had the same shape twice more: a failed GPS read wrote the literal `"Sunnyside"`
into the signup district field, so an **account** could be registered in a neighbourhood nobody
chose.

The user-visible effect is the bad one: they see a normal-looking district, not an error. Nothing
distinguishes a fabricated district from a chosen one, so it looks like a decision they made.

### The fix

- `resolveNeighborhoodName` now returns `String?` and yields `null` when it does not know.
- `DeviceLocationResult.neighborhoodName` is `String?` — a real fix and a resolved name are two
  separate facts.
- `onGpsLocationAcquired` keeps the coordinates, keeps the district the user already had, and sets
  `"Found your position, but not which district it is in. Choose your district."`
- The four picker sites (`AuthModal` ×2, `OnboardingScreen` ×2) only replace the chosen district with
  a resolved name.

This is R10-P2-05's rule applied to the name rather than the coordinates. That fix already stopped
the fabricated *coordinates*; it never touched the fabricated *place name*, even though the name is
what routing keys on.

---

## 3. F-13.2 — the district list is duplicated six ways, in two vocabularies (LOW)

Six files each define their own district list, and they do not agree:

| File | Vocabulary |
| --- | --- |
| `AuthModal.kt`, `OnboardingScreen.kt`, `GuarantorVerificationSheet.kt`, `AccountComplianceDialog.kt` | `Wakiso`, `Mukono` |
| `GpsLocationBanner.kt`, `TopHeaderBar.kt` | `Wakiso District`, `Mukono District` |
| `TopHeaderBar.kt` (only) | `Downtown Core`, `Greenfield South`, `Maplewood East`, `Oakridge Heights`, `Riverdale North` |
| `GpsLocationBanner.kt` (only) | `Kira`, `Nansana`, `Jinja`, `Mbarara`, `Gulu`, `Mbale`, `Masaka`, `Fort Portal` |

So the same real place is `"Wakiso"` or `"Wakiso District"` depending on which control the user
touched. **Recorded, not fixed:** today this is inert, because no surface matches on district
equality between a user and a job — see §4. It becomes a real routing bug the moment one does, and
the fix is one shared list plus a normaliser, not a patch at each site. Worth doing before any
district-based matching ships.

## 4. F-13.3 — the district never filters anything (informational)

`FilterState.district` is read in three places, none of which is a filter:

- the `TopHeaderBar` label (`MainScreen.kt:271`),
- the GPS banner's current selection (`:385`),
- the endorsement author name, `"Resident (${filterState.value.district})"` (`ViewModel:1407`).

`JobPostEntity.district` is written on post and **never compared to anything**. The job feed
(`ViewModel:739`) filters on category and search text only. Provider discovery (`ViewModel:719`)
filters on category, distance, rate, verified and KYC — not district.

**Recorded, not fixed.** A neighbourhood marketplace where the neighbourhood does not narrow the
feed is a product decision, not a coding error, and inventing one here would be me choosing the
product. It is listed because it makes §3's duplication cheap *today* and expensive *later*.

## 5. What is genuinely correct here

- **R10-P2-05 is properly implemented.** With location services off, `getCurrentLocation` calls
  `onError` with `"Location services are off, so your position is unknown."` rather than returning
  a city-centre default. No default coordinates exist anywhere in the GPS path.
- **`DistanceUtil` degrades honestly.** With no user fix it returns the stored `fallbackMiles`
  rather than `0.0` — which would have made every provider look adjacent and defeated the radius
  filter entirely. `effectiveDistanceMiles` is the right shape.
- **`DistrictVocabulary` is strict and single-purpose.** It refuses placeholders, and the job-post
  boundary (`ViewModel:925`) refuses to persist one with a reason the user can read. F-8.1 landed
  properly.
- **The reverse geocode's suffix logic is deliberate.** Adding `" District"` to a bare sub-locality
  is a presentational normalisation, not a fabrication: the place is real, only the string is
  decorated. It is the *fallback* that was the defect.
- **Permission handling is correct.** Both `FINE` and `COARSE` are accepted, `FINE` is not required
  alone, and the launcher result is checked rather than assumed.

## 6. Evidence block

| Claim | Evidence |
| --- | --- |
| The resolver fabricated a place | `"Sunnyside District"` returned in the else and the catch |
| The signup path did too | `selectedDistrict = "Sunnyside"` in two `onError` blocks |
| The fabricated value reached persistence | `onGpsLocationAcquired` called `setDistrict(neighborhood)` unconditionally |
| No surface filters jobs by district | the feed's only predicates are category and search |
| Six district lists, two vocabularies | table in §3, each verified by grepping its file |
| Coordinates were already handled correctly | all five `onError` branches, no default coordinates |
| Both fixes are pinned | `check_location_fabrication` → 4 problems on `origin/main`, 0 on the fix |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Files examined listed
- [x] Traced the value from the framework call to persistence, not just to the screen
- [x] Distinguished a defect (2) from a product gap (§4) and said which is which
- [x] Every test assertion checked against the real sources; two were vacuous and were rewritten
- [x] Confirmed the guard fails on the old code for the right reasons, not by accident

**REPORT VERIFIED.** Reviewer 30 (Integrations and Third-Party Services) is next and last.
