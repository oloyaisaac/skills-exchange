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
| T10 | Top bar | **PARTIAL** | Location label fixed (`displayName`); notifications entry untouched; inset defect OBS-004 **still open and annotated as open** — inset handling exists in 4 of 44 UI files and `NavigationDrawer.kt`, the screen in the evidence, has none. |
| T11 | Search bar | **IMPLEMENTED** | `SpecialistSearch` (query expands through the 125-service catalogue, so "leak" reaches a plumber) + `SpecialistSearchBar` (persistent, not a modal). 12 unit tests. **Not compiled.** |
| T12 | Category rail from the real taxonomy | **IMPLEMENTED** | Rail now the catalogue's 5 categories, drilling into 22 families. 11 unit tests prove all 125 services reachable. Was 7 incoherent chips reaching 53/125. |
| T13 | Location & radius | **PARTIAL** | Location now the real register; **radius still labelled in miles** (OBS-018) and not converted. |
| T14 | Quick filters | **PARTIAL** | "Verified only" works; rating and availability filters not built. |
| T15 | Nearby specialists strip | **NOT STARTED** | |
| T16 | Provider listing | **NOT STARTED** | Still gated on the discovery blocker (§4.1 of the brief). |
| T17 | Audit existing provider cards against T18 | **COMPLETE** | Current source audit and hardcoded/sample-data sweep: `docs/PROVIDER_CARD_AUDIT.md`. This closes the audit deliverable only; it is not runtime or provider-cohort evidence. |
| T18 | Canonical provider card | **PARTIAL** | Authenticated server-owned public directory plus Android provider-tab, search and map consumers. Directory cards show the canonical fields and provenance/freshness/privacy metadata. Public photos use a separate owner upload/consent flag, exact-profile-path Storage read gate, immutable 5 MB image uploads, owner-scoped metadata validation, and download-token rotation/revocation. Map pins are generated only from current eligible provider fixes and a separate map opt-in; the callable returns only a 0.05-degree grid centre (roughly 5.5 km), never local Room coordinates or exact provider coordinates. Pages remain capped at 30; client reads of server projections are denied. Caller-specific distance still uses an accepted monotonic client fix (0–120 seconds), which is client-side freshness enforcement rather than server-verifiable device attestation. Public-directory list, loaded-page text search and map consumers apply the selected taxonomy category; this is client filtering over fetched projections, not a claim of a server-side category query. Remaining: Android build/tests/device, Firestore/Storage emulator rule evaluation, live provider cohort, and deployment are unverified (Java/JDK and Firebase CLI/emulators are absent). Functions build/full suite and Storage structural checks pass. See `docs/PROVIDER_CARD_AUDIT.md`. |
| T19 | Full provider profile | **PARTIAL** | Android full-screen public profile and owner draft editor/publish flow; explicit public-review consent, rating breakdown and opted-in anonymous review display. Owner-only draft reads accept unpublished drafts. Refresh retains the last profile response while rechecking and shows server-check time/progress; each profile fetch revalidates the caller's monotonic location-fix age (maximum 120 seconds) before including an origin. “Request this service” creates a private server-validated request for the selected provider and taxonomy service, separate from the general marketplace job-post flow; providers see a participant-filtered inbox and can acknowledge or decline once. Standalone first-contact and follow-up messages use participant-checked contact threads independent of job chat; Firestore denies client writes and exposes reads only to recorded participants. Account deletion first writes an Admin-SDK-only UID fence; provider-profile/request/contact callables, Firestore thread reads and new public-photo uploads fail closed while it exists. It then withdraws the directory profile and public photos, removes service requests involving either participant and the account's verified-skill records, and purges contact-thread parents/messages for either participant; threads are marked `PURGING` before child cleanup. Failed cleanup keeps the Auth account and fence for retry; successful erasure retains the UID-only fence until its three-year post-completion retention window expires. Storage uploads are not part of a Firestore transaction, so an already-authorized upload racing the post-lock prefix purge is not claimed atomic. Remaining: Android/runtime, Firestore/Storage emulator behavior, concurrent deployed callables, push delivery, staging/cohort and deployment acceptance are unverified. See `docs/PROVIDER_CARD_AUDIT.md`. |
| T20–T24 | Trust and safety | **NOT STARTED** |
| T25–T28 | Onboarding, auth, roles | **PARTIAL** — T25/T26 pickers now use the real register; onboarding content, role switching and guest browse untouched |
| T29–T30 | Worker dashboard, availability | **NOT STARTED** |
| T31–T34 | Job lifecycle | **NOT STARTED** — the discovery and quotation blockers (§4.1–4.3 of the brief) are unfixed |
| T35–T36 | Map | **NOT STARTED** — no visual baseline exists |
| T37–T42 | Payments | **NOT STARTED** |
| T43–T44 | Materials, receipts, full-screen destinations | **NOT STARTED** |
| T45–T46 | Bottom navigation, FAB | **NOT STARTED** |
| T47 | Profile and settings | **PARTIAL** — OBS-002/OBS-003 are **fixed and annotated**: the strings were complete all along ("National ID & Verification"), the rows clipped them because `maxLines` was set without `overflow`, and Compose's default `TextOverflow.Clip` amputated the tail. Every clipped `Text` now states its overflow and `scripts/check_text_overflow.mjs` polices it. OBS-005 is also fixed: the footer reads `BuildConfig.VERSION_NAME`, fed from `version.properties`, and `scripts/check_version_display.mjs` stops a literal returning. Not re-photographed; no device has run this build |
| T48 | Dark mode | **IMPLEMENTED** | Removed **92 hardcoded light surfaces** across 16 UI files: 21 `containerColor = Color.White` (every `ModalBottomSheet` in the app), 41 `Slate50` backgrounds, plus a theme-aware divider. New guard `check_hardcoded_surfaces.mjs` (5 self-tests, mutation-proven, wired into CI) prevents regression. **Not seen rendering** — no device. Text/icons still hardcoded in places; contrast not measured. |
| T49 | Low-end performance | **NOT STARTED** — geography decode times measured off-device only |
| T50 | Offline and poor network | **NOT STARTED** |
| §20 | Additional improvements sweep | **NOT STARTED** |
| §21 | Second pre-release audit | **NOT STARTED** |
| §22 | Admin dashboard review | **NOT STARTED** |
| §23 | Testing | **PARTIAL** — On 2026-11-24, `functions/` build and lint passed; the full suite passed **3,094/3,094**, and focused provider/rate-limit/deletion/retention tests passed **58/58**. Storage rules structural checks passed (**10 blocks / 10 headers**) and denial-helper tests **5/5**. Android compilation/tests and Firestore/Storage emulator behavior remain unverified here (no JDK/Android toolchain or Firebase CLI/emulators). |
| §24 | Documentation set | **PARTIAL** — geography pair written and registered; `UI_UX_IMPLEMENTATION_REPORT.md` and `SECOND_PRE_RELEASE_AUDIT.md` not yet applicable |

---

## Repository health

As of `64e0c63`, with every workflow green on that commit:

| Measure | Value |
|---|---|
| Guards | **80 pass / 1 fail** — the failure is `check_lint_report`, which needs a Gradle lint artefact and cannot run here |
| Guard scripts | **85** (67 with a `--selftest`) |
| Backend unit suite | **1034 / 1034** |
| Android unit tests | **104 files / 856 `@Test`**, compiled and run green in CI |
| Firestore rules suite | **112** tests, green against the emulator |
| Backend handler suite | **98** tests, green against the Firestore emulator |
| `ci.yml` on a branch push | **runs** — it did not before `cfa1ac3` |

Guards added this round, each proven by mutation against the defect it exists for rather
than by assertion:

| Guard | Refuses |
|---|---|
| `check_rules_status_vocabulary` | a `jobs.status` compared against an escrow value (`QUOTE_PENDING`), which made the quote-create rule deny every quote |
| `check_fab_clearance` | a scrolling screen rendered in the FAB's content slot that reserves no bottom space (OBS-009) |
| `check_workflow_structure` (extended) | a workflow that runs a gate but cannot fire on a push |



| Check | Result |
|---|---|
| Guards (`scripts/check_*.mjs` as wired in CI) | **76 / 77 pass** (80 guards before this round; `check_kotlin_file_shape.mjs`, `check_text_overflow.mjs` and `check_version_display.mjs` added, so the count is 83 by `check_audit_numbers`'s own rule) |
| Failing guard | `check_lint_report.mjs` — needs `./gradlew :app:lintDebug`, and this environment has no Android SDK (`ANDROID_HOME` unset, `adb` absent, no JDK). Not a content failure; **unexecutable here**. |
| `functions/` unit suite | `npm test` → **1034 tests, 1034 pass, 0 fail** |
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
5. **Commits and pushes.** The owner granted commit/push permission for this round; everything is on
   `arena/15535ed2-skills-exchange`. `main` was merged *into* the branch (`aa5369c`) and the branch was
   then merged into `main` as PR #187 (`fd5f93b`). Work after that point is on the branch only.
6. **A quote never reaches the customer.** `submitQuote` writes to Room and calls `insertQuote`; no
   code path writes `job_quotes` in Firestore. The rule that would have refused such a write has been
   fixed (`fe71db7`), so the barrier is gone, but the write path does not exist. Until it does, the
   marketplace cannot match a worker's price to a customer, and the quote sheet now says so instead of
   claiming the quote was delivered.
7. **`ci.yml` did not run on this branch.** It triggered on `push: [main]` and `pull_request` only, so
   after PR #187 merged there was no backend verification for branch commits at all — the checks were
   absent rather than red. Fixed in `cfa1ac3` (`push: [main, "arena/**"]` plus a concurrency group),
   and `check_workflow_structure` now refuses any workflow that runs a gate but cannot fire on a push.

## Kotlin compilation — first real compiler evidence

Everything Kotlin in this programme was written without a compiler. On 2026-11-24 the first CI run
that could reach `./gradlew :app:compileDebugKotlin` reported what reading had missed, and each round
of it is listed here because "reviewed by reading" had a 100% miss rate on the first pass:

| Round | What the compiler caught | Files |
|---|---|---|
| 1 | `import` above `package` — 6 syntax errors per file, then every symbol in the file vanished | **16** |
| 2 | local functions inside an `inline fun`; unbound `context` resolving to `context(...)` | 2 |
| 3 | compiles and assembles; unit suite green | — |

Round 1 is the important one. 75 guards passed while the app could not compile, because no guard
looked at file *shape*. `scripts/check_kotlin_file_shape.mjs` now does, and it is mutation-proven
against the exact corruption that shipped.

**Verified in CI, not here.** Two consecutive green runs, the second with the search bar wired into
`MainScreen`:

| Run | `Compile and unit tests` | `Release build (R8 + shrink)` |
|---|---|---|
| `dcfd57e` | pass, 4m55s | pass, 5m11s |
| `6b4e5fd` | pass, 5m51s | pass, 3m42s |
| `356dbb7` (PR #196) | pass, 6m1s | pass, 4m18s |
| `3805cba` + `2dac5d8` (PR #196, REM-026 payout wiring) | pass, 6m1s | pass, 4m20s |

The suite is **106 test files / 873 `@Test` methods**, all green. That means the Kotlin
compiles and the tests pass. It does **not** mean the app runs: no device or emulator has executed it,
and nothing in this environment can produce that evidence.

**The first run on PR #196 failed, and that is the finding worth keeping.** `674b96f` (the PAY-004 fix)
had never been compiled — no CI run existed for it — and when one finally ran, it failed twice:

- `createMaterialAdvance` called `e.userMessage(...)`, a `private` member extension of
  `AfricaTalkingService`, a different class in a different file: an unresolved reference. The file
  could not compile, so the fix would never have produced an APK.
- `MaterialAdvancePaymentTest` set `assignedProviderId = "prov_1"`, a foreign key into
  `service_providers.id`, without inserting that provider. All four PAY-004 tests failed in `setUp`
  with `SQLITE_CONSTRAINT_FOREIGNKEY` — their assertions had never run, so the test that was written
  to prove the fix worked was itself unverified.

Both are fixed in `356dbb7`. The lesson: a commit that has not been through the compiler is a proposal,
not a fix, and a Robolectric test that fails in `setUp` reports "failure" without ever testing anything.

## Resolved: PR #187's merge topology (was the blocker)

`main` was a **single orphan commit** (`20279a4`, "docs: add UI/UX audit documentation…") with **no
merge base** against this branch, so the PR read `CONFLICTING` and `ci.yml` -- which triggers on
`pull_request` -- did not run on any commit after `8c2dc7d`.

**Route 1 was taken:** the branches were merged as unrelated histories (`--allow-unrelated-histories`)
in `aa5369c`. The result is 41 conflicted paths, every one of them resolved **to this branch**, because
in each case `main` held an older copy of a file this branch had since fixed. That was not assumed: the
discarded `main`-side lines were read first, and they contained the fabricated district names
("Sunnyside District", "Maplewood East", "Oakridge Heights", "Riverdale North"), the hardcoded
10-district picker with `initialDistrict = "Sunnyside"`, and the " District"-appending formatter -- all
defects this branch had already removed. Merging toward `main` on those files would have re-introduced
fabricated geography.

`main`'s 19 other files were kept. Six were `git mv`'d into `docs/ui-ux-audit/capture-setup/`, its eight
journey directories (`docs-ui-ux-audit/01-launch-and-auth` … `08-errors-and-edge-cases`) are preserved
as they were, and four genuinely empty placeholders were deleted.

After `aa5369c`: 691 of the 732 shared paths are byte-identical, `main` is an ancestor of this branch,
and the PR is `MERGEABLE`.

**PR #187 was merged into `main` on 2026-12-07** as merge commit `fd5f93b`, after CI went 11 of 11
green on `08fbe94`. `main`'s tree is byte-identical to this branch, so nothing on the branch is now
unmerged. Two defects had to be fixed to get there, and both were found by the handler suite running
against a real Firestore emulator for the first time:

1. `completeAuditReconciliation` compared the reconciliation evidence with `!==`. `failedAt` is a
   Firestore Timestamp, and two reads of one document yield two distinct objects holding the same
   instant, so every completion failed with `failed-precondition` -- including the first legitimate one.
   `sameEvidenceValue` now compares by value, and `reconciliationEvidence.test.mjs` drives it directly.
2. The handler test's marker fixture omitted `targetUid`, which the real writer stores, so the audit
   row could not be attributed and the write was rejected. The fixture was wrong, not the handler; it
   now carries `targetUid`, and the test asserts the audit row names the operator and the worker. The guard suite read 78 pass / 1 fail on the merged tree, the same as before
the merge, so the merge cost nothing that was passing.

One trap worth recording: `git checkout --ours` does **not** leave a clean file on an add/add conflict --
it writes conflict markers back into the working tree (31 files). `git checkout HEAD -- <paths>` is the
correct form.
