# REVIEWER 7 — Skills and Service Categories

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `7b618cf`
**Scope:** service taxonomy, 125-service catalogue, worker skill selection and validation, category filtering, catalogue persistence and matching.

---

## 1. Files examined

| Path | Why |
|---|---|
| `app/src/main/java/com/example/data/db/ServiceTaxonomy.kt` (291 lines, all) | catalogue, validator, family compatibility |
| `app/src/main/java/com/example/ui/components/ServiceCatalogPicker.kt` | worker skill picker (catalogue-backed) |
| `app/src/main/java/com/example/ui/components/FilterBar.kt:34` | category filter vocabulary |
| `app/src/main/java/com/example/ui/components/QuickRequestDrawer.kt:463, 491` | job creation category vocabulary |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:69-78, 467-510` | catalogue exposure, `saveWorkerSkills` |
| `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt:643-690, 1975-2000` | filtering, skill save |
| `app/src/main/java/com/example/data/db/Daos.kt:8-30, 424` | provider scoping, skill update |
| `app/src/test/java/com/example/data/db/ServiceTaxonomyValidationTest.kt` | 11 tests |

---

## 2. What is actually implemented

### 2.1 The catalogue itself is correct, consistent and machine-verified

125 entries, `srv_001`–`srv_125`, **no duplicate IDs**, distributed across exactly five categories
that sum correctly (Construction 35, Cleaning 25, Technology 25, Automotive 20, Personal 20 = 125)
and 22 skill families that also sum to 125. The 11-test
`ServiceTaxonomyValidationTest` includes `catalog exposes all 125 services`.

**Status: Implemented and verified by inspection.**

### 2.2 The trade-family validation engine works

`validateWorkerSkills` (`:213-253`) enforces a maximum of two additional skills, resolves both
primary and additional by ID **or** name (case-insensitive), rejects unknowns, and requires each
additional skill to share the primary's family or a declared compatible cross-family pair.

**Status: Implemented and verified by inspection** (covered by 11 passing unit tests).

### 2.3 The skill save path is properly gated

`saveWorkerSkills` (`Repo:474-502`) fails closed on: no authoritative uid, validation failure,
no UID-bound profile row, and a row whose id ≠ actor uid. It then writes to Room.

**Status: Implemented and verified by inspection.**

### 2.4 Provider browsing is scoped to approved KYC

`getApprovedProviders` (`Daos.kt:14-15`) filters `kycStatus = 'APPROVED'`, and the repository's
`providers` flow uses it (`Repo:48`). The unfiltered read is explicitly `@Deprecated` and used only
by the seeding path (`Repo:550`). This is correct and well-annotated.

---

## 3. Findings

| ID | Finding | Severity | Blocks release? |
|---|---|---|---|
| **F-7.1** | **The category filter is matched against a vocabulary that does not exist in the catalogue, so every filtered view returns nothing.** `FilterBar.kt:34` and `QuickRequestDrawer.kt:491` both define `listOf("Plumbing", "Electrical", "Mechanic", "Tutoring", "Cleaning", "Carpentry", "Gardening")`. The catalogue's categories are `Construction`, `Cleaning`, `Technology`, `Automotive`, `Personal`, and its families are 22 values including `Plumbing`, `Electrical`, `Carpentry`, `Gardening`, `Tutoring` — but **not** `Mechanic` and **not** `Cleaning`. The filter compares the chip text to a provider's `category` column with an exact case-insensitive equality (`VM:645`, `VM:664`). Provider rows are seeded with catalogue categories (`Repo:1921, 2142` write `category = "Cleaning"`), so: selecting **"Plumbing"** matches zero providers (no provider has category `"Plumbing"`); selecting **"Mechanic"** matches zero providers and zero jobs (**the token appears nowhere in the 125-entry catalogue**); selecting **"Cleaning"** happens to work, and selecting **"Electrical"/"Carpentry"/"Tutoring"/"Gardening"** only works if a provider's *category* string was set to a *family* name by some other path. **Consequence:** the primary browse filter silently empties the marketplace for 6 of 7 chips. This is a user-visible functional failure of the discovery surface, caused by two disjoint taxonomy vocabularies with no shared type. | **High** | **Yes** |
| **F-7.2** | **Worker skills are device-local only and are destroyed on reinstall, despite the code claiming a Firestore mirror.** `saveWorkerSkills` calls `saveUserIdentityToServer(row.copy(primarySkill = …, additionalSkillsCsv = …))` (`Repo:492-499`) under a docstring promising "Room + Firestore mirror" (`Repo:470`). But `saveUserIdentity` (`FirebaseService.kt:1757-1781`) writes a **fixed 11-field map** that contains neither `primarySkill` nor `additionalSkillsCsv` — grep for both within that function returns 0. So the skill save is silent data loss across a device change, an app-data clear or a reinstall, and the neighbouring comment actively misleads a maintainer into believing it is durable. | **High** | **Yes** |
| **F-7.3** | **`primaryEligible` and `additionalEligible` are dead flags.** Both default to `true` (`ServiceTaxonomy.kt:12-13`), no catalogue entry overrides either (grep for `primaryEligible\s*=\s*false|additionalEligible\s*=\s*false` → **0**), and neither field is read anywhere outside its own declaration (grep across `app/src/main` excluding `ServiceTaxonomy.kt` → **0**). The model advertises a per-service eligibility policy that does not exist. `qualExpected` and `typicalRateUgx` were not traced to a consumer in this review and should be checked in R10/R17. | Medium | No |
| **F-7.4** | **A compatibility pair can never match.** `areFamiliesCompatible` (`:270-286`) declares `setOf("CateringEvents", "Personal")`, but `"Personal"` is a **category**, not a skill family — no catalogue entry has `skillFamily == "Personal"` (the 20 `"Personal"` occurrences are all in the category position). The pair is unreachable dead policy. It is harmless in itself but signals that the compatibility table was authored without the type system, which is the same root cause as F-7.1. | Low | No |
| **F-7.5** | **Two taxonomy UIs with different vocabularies and different defaults.** `ServiceCatalogPicker.kt:50` uses the correct five catalogue categories with `selectedCategory = "Construction"` as default; `FilterBar`/`QuickRequestDrawer` use the seven-token trade-family list. Both can be on screen in the same session. There is no shared constant, enum or sealed type between them. | Medium | No |
| **F-7.6** | **The catalogue is hard-coded in the APK.** 125 services with UGX `typicalRate` values ship as a compiled `listOf`. No remote config, no versioning, no migration path. A price or service change requires a Play Store release, and every installed client disagrees once two versions are in the field. | Medium | No |
| **F-7.7** | **`Mechanic` in the filter vocabulary has no counterpart anywhere.** Recorded separately from F-7.1 so the remediation checklist catches the specific chip. | Low | No |

---

## 4. Tests performed

```
$ cd functions && npm test        -> 349/349 pass
$ cd rules-test && npm test       -> 31 fail, all "emulator must be specified" (no Java)
$ node scripts/check_*.mjs        -> 17 pass, 1 fail (check_lint_report: needs Gradle artefact)
```

**Static checks run:**

```
grep -cE '^\s+ServiceTaxonomyItem\("srv_' ServiceTaxonomy.kt        -> 125
grep -oE '"srv_[0-9]+"' | sort | uniq -d                            -> empty (unique)
categories                                                          -> 35+25+25+20+20 = 125
families                                                            -> 22 values, sum 125
grep -c 'primaryEligible|additionalEligible = false'                 -> 0
grep -rn 'primaryEligible|additionalEligible' (excluding catalog)    -> 0
grep -c 'primarySkill|additionalSkills' in saveUserIdentity          -> 0 (F-7.2)
grep -c '"Mechanic"' ServiceTaxonomy.kt                              -> 0
```

**Existing test coverage:** `ServiceTaxonomyValidationTest` — 11 tests, all green in CI. They cover
the validator thoroughly and the count of 125 explicitly. **No test covers the filter vocabulary
against the catalogue vocabulary**, which is precisely why F-7.1 survived.

**Not executed:** Android unit tests (no JDK here); the CI run `45471376010` "Compile and unit
tests" job on this branch is the evidence they pass.

---

## 5. Cross-references

| Belongs to | Observation |
|---|---|
| R9 | F-7.1 is the discovery-surface failure; matching and ranking are R9's scope. |
| R8 | `QuickRequestDrawer` picks a job category from the wrong vocabulary — job creation is R8's scope. |
| R17 | `typicalRateUgx` defaults may feed quote validation; whether a catalogue price constrains money is R17's scope. |
| R10 | `qualExpected` and the dead eligibility flags relate to quote gating. |
| R3 | F-7.2 compounds R3's finding: skills sit in the same never-uploaded field group as the fake PII. |
| R29 | Hard-coded catalogue and dead flags are release-hygiene items. |

---

## 6. Section 6 evidence block

| Field | Value |
|---|---|
| Reviewer | 7 — Skills and Service Categories |
| Service catalogue | **Implemented and verified by inspection** — 125 unique, correctly partitioned |
| Trade-family validation | **Implemented and verified by inspection** — 11 passing tests |
| Skill persistence | **Implemented incorrectly** — device-local only, claims a mirror it does not do (F-7.2) |
| Category filtering | **Implemented incorrectly** — disjoint vocabularies (F-7.1) |
| Eligibility policy model | **Missing entirely** — dead flags (F-7.3) |
| Catalogue distribution | **Partially implemented** — hard-coded in the APK (F-7.6) |
| Blocks production | **Yes — F-7.1, F-7.2** |

---

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined from source, not documentation
- [x] Paths traced: catalogue → picker → validator → save → server mirror → filter → provider list
- [x] Verified vs unverified separated
- [x] Missing/defective identified (§3)
- [x] Tests recorded with real results and the coverage gap explained
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 8 (Client Job Creation) is next and has not begun.
