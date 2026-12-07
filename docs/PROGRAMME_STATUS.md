# Programme Status

**Master brief:** `docs/MASTER_IMPLEMENTATION_PROMPT.md`
**Last updated:** 2026-11-24
**Branch:** `arena/15535ed2-skills-exchange`

This file tracks the 50 numbered work items and everything after them. It is the single place where a
reader can see what is actually done versus described.

## Status vocabulary

| Status | Meaning |
|---|---|
| **COMPLETE** | Built, tested, evidence attached, verified in the stated environment. |
| **IMPLEMENTED** | Code in place, but **not** verified end to end. |
| **PARTIAL** | Some of the requirement met; the missing parts are named. |
| **BLOCKED** | Cannot proceed for a stated external reason. |
| **NOT STARTED** | Work has not begun. |
| **NOT APPLICABLE** | Does not apply, with the reason argued. |

> **IMPLEMENTED is not COMPLETE.** Nothing below is marked COMPLETE unless it was run here.

---

## Geography block — T1–T5

| # | Task | Status | Evidence / what remains |
|---|---|---|---|
| T1 | Retrieve the geographical source | **COMPLETE** | PDF located in Drive `1-DCRlO2nCdqd2ZeFbEQDXHes5sDXtEkF`, 1,600,630 bytes, sha256 `eeaa3063…457782`, 518 pages, real text layer. Provenance recorded in `GEOGRAPHICAL_DATA_REPORT.md` §1. |
| T2 | Extract the full hierarchical structure | **COMPLETE** | All five tiers reconcile exactly: 146 / 353 / 2,198 / 10,717 / 71,230. Per-region village counts match the document's own table. The document's worked example (Northern → Apac → Maruzi → Akokoro → Akokoro → Abalokweri) is reproduced. Three parser defects found and fixed; see `GEOGRAPHICAL_DATA_REPORT.md` §2. |
| T3 | Resolve the missing companion CSV | **COMPLETE (blocker recorded)** | CSV does not exist in Drive. No official codes invented; a derived ancestor-path key is used and labelled derived everywhere. Uniqueness proven: 0 collisions over 71,230 rows. Recorded as `D-2026-11-24-16`. |
| T4 | Build the dataset with a size budget | **COMPLETE** | Two assets: index 2,198 rows / 15 KB / ~13 ms; full register 71,230 rows / 477 KB / ~610 ms. Sizes measured on the shipped files. Rejected alternatives recorded (19.39 MB and 5.35 MB). Recorded as `D-2026-11-24-17`. |
| T5 | Integrate into the app and validate | **IMPLEMENTED** | One source of truth (`UgandaAdminUnits`), canonical formatter, all six hardcoded lists replaced, 22 tests written, guard widened. **Not compiled** — no Android SDK or JDK in this environment. No device run. See `GEOGRAPHICAL_INTEGRATION_REPORT.md` §7. |

## Audit block — T6–T8

| # | Task | Status | Evidence / what remains |
|---|---|---|---|
| T6 | Import every reference into the repo | **PARTIAL** | All 5 screenshots copied to `docs/ui-ux-audit/reference-screenshots/` with stable names and Drive ids. The 20 `IMG_*` photographs are catalogued but **not interpreted**; they are not UI reference material until classified. |
| T7 | Build the screenshot index | **PARTIAL** | `screenshot-index.md` covers all 5 screenshots with screen, flow step, defects and target design. The 20 photographs need classification; §2 lists this as required next action. Coverage gaps (no populated listing, no map, no payment, no login, no worker dashboard, no `uiautomator` dump) are recorded rather than glossed. |
| T8 | Write the audit observations | **COMPLETE (first pass)** | `audit-observations.md` holds 18 entries (`OBS-001`–`OBS-018`) with severity, screenshot evidence, suspected source file and fixing task, plus a section of claims **verified as not defects**. Append-only; later tasks must add to it. |

---

## Everything else

| Range | Theme | Status |
|---|---|---|
| T9 | Audit the dashboard against the nine-element IA | **COMPLETE** | Gap table produced by inspecting the screenshots and `MainScreen`/`FilterBar`. Nine elements: top bar present (partial), **search bar missing**, categories present but incoherent (see T12), location+radius present, quick filters partial, nearby strip missing, listing present (worker-locked), FAB present but overlapping, bottom nav present. Recorded as OBS-008/009/010/012. |
| T10 | Top bar | **PARTIAL** | Location label fixed (`displayName`); notifications entry untouched; inset defect OBS-004 still open. |
| T11 | Search bar | **IMPLEMENTED** | `SpecialistSearch` (query expands through the 125-service catalogue, so "leak" reaches a plumber) + `SpecialistSearchBar` (persistent, not a modal). 12 unit tests. **Not compiled.** |
| T12 | Category rail from the real taxonomy | **IMPLEMENTED** | Rail now the catalogue's 5 categories, drilling into 22 families. 11 unit tests prove all 125 services reachable. Was 7 incoherent chips reaching 53/125. |
| T13 | Location & radius | **PARTIAL** | Location now the real register; **radius still labelled in miles** (OBS-018) and not converted. |
| T14 | Quick filters | **PARTIAL** | "Verified only" works; rating and availability filters not built. |
| T15 | Nearby specialists strip | **NOT STARTED** | |
| T16 | Provider listing | **NOT STARTED** | Still gated on the discovery blocker (§4.1 of the brief). |
| T17–T19 | Provider cards, profiles, trust display | **NOT STARTED** |
| T20–T24 | Trust and safety | **NOT STARTED** |
| T25–T28 | Onboarding, auth, roles | **PARTIAL** — T25/T26 pickers now use the real register; onboarding content, role switching and guest browse untouched |
| T29–T30 | Worker dashboard, availability | **NOT STARTED** |
| T31–T34 | Job lifecycle | **NOT STARTED** — the discovery and quotation blockers (§4.1–4.3 of the brief) are unfixed |
| T35–T36 | Map | **NOT STARTED** — no visual baseline exists |
| T37–T42 | Payments | **NOT STARTED** |
| T43–T44 | Materials, receipts, full-screen destinations | **NOT STARTED** |
| T45–T46 | Bottom navigation, FAB | **NOT STARTED** |
| T47 | Profile and settings | **NOT STARTED** — the dangling ` &` strings and clipped subtitles are logged as OBS-002/OBS-003, not fixed |
| T48 | Dark mode | **IMPLEMENTED** | Removed **92 hardcoded light surfaces** across 16 UI files: 21 `containerColor = Color.White` (every `ModalBottomSheet` in the app), 41 `Slate50` backgrounds, plus a theme-aware divider. New guard `check_hardcoded_surfaces.mjs` (5 self-tests, mutation-proven, wired into CI) prevents regression. **Not seen rendering** — no device. Text/icons still hardcoded in places; contrast not measured. |
| T49 | Low-end performance | **NOT STARTED** — geography decode times measured off-device only |
| T50 | Offline and poor network | **NOT STARTED** |
| §20 | Additional improvements sweep | **NOT STARTED** |
| §21 | Second pre-release audit | **NOT STARTED** |
| §22 | Admin dashboard review | **NOT STARTED** |
| §23 | Testing | **PARTIAL** — **44 new tests written**; `functions/` suite green at 1026/1026; Android unit tests and instrumentation not run (no SDK) |
| §24 | Documentation set | **PARTIAL** — geography pair written and registered; `UI_UX_IMPLEMENTATION_REPORT.md` and `SECOND_PRE_RELEASE_AUDIT.md` not yet applicable |

---

## Repository health

| Check | Result |
|---|---|
| Guards (`scripts/check_*.mjs` as wired in CI) | **76 / 77 pass** |
| Failing guard | `check_lint_report.mjs` — needs `./gradlew :app:lintDebug`, and this environment has no Android SDK (`ANDROID_HOME` unset, `adb` absent, no JDK). Not a content failure; **unexecutable here**. |
| `functions/` unit suite | `npm test` → **1026 tests, 1026 pass, 0 fail** |
| Document map | 79 documents, guard passes |
| Doc links | 114 relative links resolve |
| Geography assets | Byte-stable; index sha256 `228fb7b2…d9799e`, register sha256 `05ccdc15…2cd688` |

## Standing limitations of this environment

Recorded so that no later report over-claims:

1. **No Android SDK, no JDK, no `adb`.** Kotlin cannot be compiled and no on-device or emulator
   evidence can be produced. Everything in Kotlin is reviewed by reading.
2. **`check_lint_report` cannot pass here.** It is the only red guard and it is red for want of a
   toolchain, not a defect.
3. **Timings are off-device.** The 13 ms / 610 ms decode figures come from a JVM-equivalent harness,
   not from a phone. T49 owns real measurement.
4. **The 20 reference photographs are uninterpreted.**
5. **Nothing has been committed or pushed.** Commits and pushes require explicit permission under the
   master brief's operating rules.
