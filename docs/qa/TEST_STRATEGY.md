# Test strategy and release gates

**Owner:** QA lead · **Updated:** 2026-11-24 (REM-144 baseline; counts and coverage refreshed for the current tree) · **Status:** gates exist and run in CI; gaps are listed in §7

This is the test plan the reviewer asked for: what is executed, where, with which command, what it
proves, and what would have to be true before a release could be called verified. Every number here
was produced by running the command in this document; where a number cannot be measured in the
remediation sandbox it is marked **UNVERIFIED** rather than estimated.

## 1. What runs, and where

Configured test counts are discovery pins, not a claim that every external path has been accepted.
The current tree contains 3,266 Functions tests (2,499 pure-core + 767 callables); CI pins and the
suite-count guard must match those totals. The earlier documented baseline was 3,118 (2,421 + 697);
subsequent updates added 78 pure-core and 66 callable cases, including submission-to-queue,
subjectless incident action, incident-intake suspension-audit failure, appeal submission/decision audit atomicity,
activation enforcement checks, capability-attributed appeal/recovery decisions, bounded enforcement reconciliation,
legacy WORKER_SUSPENDED dispute/audit detection, exact incident-audit/source-record correlation, and a
transaction-time marker rescan; malformed pricing-snapshot accounting and receipt pricing source/rate
reconciliation with a reservation-to-receipt context assertion; fail-closed legacy hold checks at quote,
activation, dispatch discovery, final contact, 11 malformed-current-refund amount cases, strict refund job-id
binding so malformed references cannot target a coerced jobs path, and payout success evidence requiring an
exact stored/provider amount plus explicit UGX currency; account-recovery decision/audit/read-ledger atomicity, failed-audit rollback, lost-response receipt replay, and bounded legacy-audit linking; and fractional/unsafe numeric escrow-application markers rejected by refund funding while Firestore Timestamp precision remains supported. Ordinary/unlinked suspension audits remain review cases.
Coverage figures in §3 are measured from the compiled tree; the documentation guard allows ±0.1
percentage points for measured coverage, while every count remains exact. The
reference-registry reservation code claims deterministic keys for both the collection document ID and
provider alias inside the reservation transaction. This is prospective: bounded reads still catch
some unclaimed legacy rows, but no history backfill or historical uniqueness proof exists. Fake
contention tests cannot model Firestore query phantoms; the real-emulator cross-job contention test is
present but was not run locally. The `applyRefundEffect` path delegates to `applyRefundEscrowEffect`, which reads all refund states in a
capped transaction pinned to the same per-job lock written by refund reservations. A strict pure history
resolver and FakeFirestore race regression cover status/amount handling and verify that a concurrent
reservation forces the effect transaction to retry and include the new RESERVED row. This remains local
FakeFirestore evidence, not Firestore Emulator isolation or an executed provider-backed refund effect.
Android and authorized provider/operator acceptance remain outstanding; refund/payout gates remain
disabled and production money movement is not authorized by this test evidence.

| Layer | Suite | Command | Count | Runs in | Blocking |
|---|---|---|---|---|---|
| Backend units (pure TypeScript cores) | `functions/test/*.test.mjs` | `npm run test:coverage` / part of `npm test` | **2499** | local + CI; the `npm test` suite pins 3266 (2499 pure-core + 767 callables) | yes |
| Backend coverage floor | same `test/*.test.mjs` pure-core suite | `npm run test:coverage` | **2499** | CI, same job; thresholds 90/80/90 | yes |
| Backend callables (worker training review, guarantor reuse, review queue, safety metrics, retention sweep, receipts, dispute appeals) | `functions/test/callables/*.test.mjs` | `npm run test:callables` | **767** | local + CI; count pinned to 767 | yes |
| Callable handlers | `functions/test/handlers.emulator.mjs` + `functions/test/handlers/*.emulator.mjs` | `npm run test:handlers` under `firebase emulators:exec --only firestore` | **315** | CI (`Backend handler tests`), count pinned to 315; includes a cross-job provider-reference claim contention regression; local emulator unavailable (no Java); prior288-handler PR suite passed at74d6ae0; duplicate push had a documented incapacity-contention failure before unchanged rerun passed | yes |
| Firestore rules (emulator) | `rules-test/firestore.rules.test.mjs` | `npm --prefix rules-test test` under the emulator | **246** (233 executable + 13 gated Storage; includes legacy-hold/account-deletion-lock profile-delete, canonical enforcement-state and direct quote activation gates) | CI (`Firestore rules tests (emulator)`); exact `# tests 246`, `# pass 233` and `# fail 0` pins. The 13 Storage cases remain gated because the emulator rejects uploads before rules are evaluated. | **YES** |
| Auth emulator (OTP → real UID) | `rules-test/rem022.auth.mjs` | `npm --prefix rules-test run test:auth` (starts its own Auth emulator; Node-only, no JVM) | **3** | CI (`Auth emulator`), count pinned to 3 in CI | yes |
| Storage rules — structure | `rules-test/storage.rules.check.mjs` | `node rules-test/storage.rules.check.mjs` | static | CI (same job) | yes |
| Storage rules — **execution** | `rules-test/storage.rules.test.mjs` | gated behind `SKIP_STORAGE_RULES_TESTS=0` | **13** | **NO — 13/13 fail with `storage/unknown`.** Re-measured this milestone (run 48860487842): uploads are refused by the emulator before any rule is consulted, so REM-014's two acceptance criteria remain unverified. | **NO** |
| Android JVM + Robolectric + Compose | `app/src/test` (141 files) | `./gradlew :app:testDebugUnitTest` | measured per run (no pinned count) | hosted CI (`Compile and unit tests`) | yes — Kotlin compile, JVM tests, lint and coverage passed at source SHA `2c42f1d8` |
| Android coverage | `:app:jacocoTestReport` / `:app:jacocoTestCoverageVerification` | `./gradlew :app:jacocoTestReport :app:jacocoTestCoverageVerification` | measured per run | CI, uploaded as `android-coverage` | yes (floor) |
| Accessibility semantics | `app/src/test/java/com/example/ui/AccessibilitySemanticsTest.kt` | part of the Android unit suite | **8** | CI (`Compile and unit tests`) | yes |
| Colour contrast (WCAG maths, no rendering) | `app/src/test/java/com/example/ui/theme/ContrastTest.kt` | part of the Android unit suite | **4** | CI, same job | yes |
| Offline queue drain | `app/src/test/java/com/example/data/PendingActionDrainTest.kt` | part of the Android unit suite | **9** | CI, same job, after two rounds of failures it caught | yes |
| Provider retry rule | `functions/test/providerRetry.test.mjs` | `cd functions && npm test` | **7** | CI (`Backend build and tests`) | yes |
| Supply chain: SBOM, licences, hygiene | `scripts/report_dependencies.mjs`, `scripts/check_repo_hygiene.mjs` | `node scripts/report_dependencies.mjs`, from the installed tree | **238** production components | CI (`Supply chain`), SBOM uploaded as an artefact | yes |
| Android Lint | `./gradlew :app:lintDebug` | `node scripts/check_lint_report.mjs` reads the XML | 120 issues, 1 allowlisted rule | CI (`Compile and unit tests`); first run found 54 `NewApi` errors | yes (Error/Fatal) |
| Dependency advisories | `npm audit --audit-level=high` | in `functions` and `supply-chain` jobs | 0 high / 0 critical (28 moderate recorded) | CI | yes |
| Release build (R8 + shrink) | `.github/workflows/android.yml` `release-build` | `./gradlew :app:assembleRelease` | not a test — a gate | CI, run 44799912835: APK 6.3 MB, mapping 679,290 lines | yes |
| Story status and coverage | `scripts/check_story_status.mjs`, `scripts/check_story_coverage.mjs` | part of the documentation job | 403 stories, one vocabulary, 34 areas | CI (`Documentation checks`) | yes |
| Money representation | `scripts/check_money_representation.mjs` | part of the documentation job | newest exported Room schema | CI (`Documentation checks`) | yes |
| Onboarding docs | `scripts/check_onboarding_docs.mjs` | part of the documentation job | 3 documents | CI | yes |
| Documentation and static guarantees | `scripts/check_*.mjs`, `scripts/secret_scan.mjs` | see `docs/DOCUMENT_MAP.md` | 152 guards (115 with `--selftest`) | CI (`Documentation checks`, `Supply chain`, `Secret scan`) | yes |
| Instrumented (device) tests | `app/src/androidTest` | — | 1 template | nowhere | **no** — see §7 |

The supply-chain count reads **238** from a clean `functions/` install (MIT 177, Apache-2.0 35,
BSD-3-Clause 12, ISC 11, 0BSD 1, BSD-2-Clause 1). This table said 234 until the post-merge remediation
re-measured it; 238 is what both `main` (`c176fae`) and the remediation branch produce, so the figure
had drifted from the lockfile rather than from any code change. Note that a sandbox with a stray
`firebase-tools` reports 640 components and fails on an unlicensed `fuzzy@0.1.3` — the count is only
meaningful from a clean install.

`npm test` discovers the backend tests, while CI pins exact pass counts so a reduced or empty run cannot
look green. `scripts/check_suite_counts.mjs` cross-checks the blocking 3,266-test, 2,499-test, and
767-callable pins against test declarations and this document. `scripts/check_test_registration.mjs` also fails if a file
in `functions/test/` is run by no script, if `test:coverage` covers a different set from `test`, or if CI
stops invoking any of the three commands; its `--selftest` proves the guard can fail.

## 2. Release gates

A gate is a command that fails the pull request. The following are blocking today:

1. `functions`: install, `tsc` build, `npm test` (3266 = 2499 pure-core + 767 callable), the same suite
   repeated three times with an identical pass count, `npm run test:coverage` against the floors in §3
   (2499 pure-core tests only), and `npm run test:callables` (767, pinned) as its own gate.
2. `functions-handlers`: the 315 handler tests on the Firestore emulator; the step asserts
   `# pass 315` and `# fail 0`, so a suite that silently runs nothing fails instead of passing.
3. `rules`: configured target is 246 emulator tests (233 executed when this gate runs, 13 gated; includes legacy-hold/account-deletion-lock profile-delete, canonical enforcement-state and direct quote activation gates; unrun locally because Java is unavailable) asserted `# tests 246`, `# pass 233` and
   `# fail 0`, plus the static Storage-rules check. The count is pinned twice because the suite
   prints it twice; both pins are checked, because a guard that reads one of two tripwires cannot be
   right about the pair.

   These figures were wrong here while the workflow was right: this paragraph said `# pass 98` for
   handlers and 141/131 for rules while the pins were 253 and 203/190 -- and it said 209 and 149/139
   in the very sentence claiming the drift could not recur. Both sets were once true, so nothing
   looked broken; the document simply stopped tracking the workflow. That sentence was itself false
   until now: `check_suite_counts` read the TABLE rows above but never this list, so this list had no
   check at all. It now reads the pins from `ci.yml` and fails on any disagreement, which is what
   makes the claim true rather than merely stated.
4. `android`: `:app:compileDebugKotlin`, `:app:testDebugUnitTest`, then
   `:app:jacocoTestCoverageVerification`.
5. `documentation`: link integrity, document map, traceability, README claims, architecture guards,
   query limits, consent version, backup policy, test registration and UI copy (each with a self-test),
   and the secret scan.

Non-blocking (run but do not gate): the `ci-schema` publication step, the failure-log publication
steps (each to its own `ci-logs-<source>` branch), the diagnostic uploads, and `CodeRabbit`.

The failure logs are published **per source**. All five publishers used to force-push the single
`ci-logs` branch, so each publish replaced the whole branch and only the last job to finish kept its
log — while every one of those steps reported success. A failing rules run was therefore
undiagnosable from the place the workflow said its evidence would be. `check_publish_refs.mjs`
enforces one ref per publisher.

**Not a gate, and not claimed as one:** instrumented/device tests, screenshot diffing against a
baseline, provider sandbox calls, and any test that would need a real SMS, FCM or Mobile Money round
trip.

## 3. Coverage

**Backend — four measurements that must never be quoted as each other.** Regenerate all four at once
with `node scripts/report_coverage_transparency.mjs`. Measured locally on 2026-11-24 in this working tree (Node 22.22.3); this is not Emulator or hosted-CI evidence:

| | Measurement | Tests | Line | Branch | Function | Enforced? |
|---|---|---|---|---|---|---|
| **A** | **Pure-core gate** — `test/*.test.mjs` over `lib/**/*.js` | 2499 | **95.38 %** | 90.00 % | 95.20 % | **yes, 90/80/90** |
| **B** | **Callable suite** — `test/callables/*.test.mjs` | 767 | `index.js` alone: 62.42 % | 68.99 % | 67.51 % | count-pinned, not coverage-gated |
| **C** | **Emulator integration** — handler + SOS tests | 315 + 7 | **not collected** | — | — | count-pinned |
| **D** | **Whole codebase** — unit and callable suites over `lib/**/*.js` | 3266 | **83.76 %** | 85.02 % | 88.91 % | **no floor; reported only** |

Historical baseline preserved: the earlier documented local measurement was 2,421 pure-core tests at
95.40/90.17/94.95, 697 callables at 58.74/69.40/64.83, and 3,118 combined tests at
81.95/85.50/88.25. The current tree adds 78 pure-core tests and 66 callable cases over that
baseline; among the follow-ups are pricing, appeal submission/decision, incident-intake authorization,
audit-atomicity, bounded enforcement reconciliation, legacy WORKER_SUSPENDED dispute/audit detection,
and exact correlation of incident WORKER_SUSPEND audit markers to their canonical source record. An
unlinked ordinary/admin suspension remains a review case. Coverage floors and external acceptance claims
did not change.

**A is the gate**, and it describes the pure cores, not the backend. At measurement it covers 145 of
153 compiled modules. Those numbers count instrumented JavaScript modules, not test files; the
`test/*.test.mjs` glob currently matches 157 pure-core test files in this checkout. `lib/index.js` is
**not** among the covered modules: it is {INDEX} of {TOTAL} compiled lines
(**{PERCENT} %** of the artifact), loaded by the callable and emulator suites; its callable-suite
measurement is above. A line is a run of characters ended by `\n` plus any final unterminated run —
`tsc` writes every compiled file without a trailing newline, so `wc -l` undercounts each module by
one. See `scripts/lib/compiled_lines.mjs`; `report_coverage_transparency.mjs --check-docs` enforces the
split and the figures in gap 2 below. Read A as pure-core coverage, never as backend-wide coverage.

The callable suite measures `lib/index.js` separately, while the whole-codebase row includes both
unit and callable tests. Emulator handlers are behavioral evidence only; that run collects **no**
coverage. The coverage reporter prints current module-level details alongside each aggregate, so a
single percentage should not imply uniform coverage of every module.

The per-module report is an investigation aid, not a per-file threshold; some individual modules remain
below the aggregate floor. Aggregate thresholds are **90 / 80 / 90**, and no
`--test-coverage-exclude` exists.

**Android** — JaCoCo over the debug classes, excluding generated code (`R`, `BuildConfig`, KSP
`*_Factory`/`*_Impl`, Compose singletons, Hilt aggregated deps). `:app:jacocoTestCoverageVerification`
fails below **20 % line coverage**. The number is published on every run (artifact `android-coverage`
and the `Summarise coverage` step); the value for a given commit is in that artifact, not in this
document, because this sandbox has no JDK and cannot measure it.

The 20 % floor is deliberately far below a healthy target: it exists to catch a collapse (a suite that
stops running, a module that stops being exercised), not to certify quality. Raising it is a
follow-up, and it should be raised only against a measured number.

## 4. Determinism and flake policy

- The backend suite is pure Node with injected fakes: no network, no Firebase, no wall clock (fixed
  epochs in the fixtures). CI runs it **three times** and requires the same pass count each time, so
  an order-dependent or clock-dependent test fails the gate.
- The rules suite runs against the emulator with a fixed project id and explicit allow/deny
  expectations; denials are asserted before any document is created (a mistake that R09's CI caught).
- Android tests use Robolectric with a fixed SDK and an in-memory Room database.
- The handler gate proved itself the day it was added: its first execution failed on an assertion that
  treated `breachingSla` as an envelope field when the queue returns it per row. The exact-count
  assertion — `# pass 312` in the current suite, `# pass 19` at the time — is what made the failure visible instead
  of silent.
- **No repeated-run evidence exists for the Android or rules suites.** Three Android runs cost ~11
  minutes of CI each; that is a deliberate, stated gap (§7, gap 3), not an oversight.

## 5. Critical-path coverage

| Path | Unit | Handler (emulator) | Rules | Android |
|---|---|---|---|---|
| Money: collection, confirmation, payout cores | yes | yes (release/payout) | no | escrow gating (Compose) |
| Pricing and fee ledger | yes | via collection | no | unit |
| Doorstep PIN | yes (`doorstepPin.test.mjs`) | no | no | contract test (no code in the worker's copy) |
| Account deletion | yes | no | yes | unit |
| SOS raise/clear/acknowledge | yes (`sosStatus`, `sosDispatch`) | dispatch outcome (R11), trigger body (6, R15) | yes | raise/clear authorization |
| Reports and triage | yes (`reports`) | file, queue, resolve (R11) | yes | — |
| Ratings | yes (`ratingsCore`) | record, duplicate, stranger (R11) | yes | authorization (device side) |
| Guarantor intake / duplicates | yes (`guarantorIntake`) | no | yes | shape validation |
| KYC review | yes (`guarantorReview`, `guarantorRisk`) | no | yes | — |
| Room migrations | n/a | n/a | n/a | 11 → 29 chain + per-step tests |
| Identity / auth | yes (`session`, `otp`) | no | yes | several suites |
| Compose journeys (onboarding + rotation, posting, quoting, escrow gating) | n/a | n/a | n/a | 7 tests in 3 files |

## 6. Adding a test

- Backend: drop `functions/test/<area>.test.mjs`. `npm test` picks it up; the registration guard fails
  if you name it anything else without registering it.
- Rules: extend `rules-test/firestore.rules.test.mjs`. Assert denials on fresh document ids *before*
  creating anything, or the permissive rule answers instead of the rule under test.
- Accessibility: add the assertion to `AccessibilitySemanticsTest` (semantics, touch targets, font
  scale) or `ContrastTest` (a colour pair). A new hardcoded sentence must become a string resource —
  `scripts/check_ui_copy.mjs` fails otherwise.
- Android: add a `@RunWith(AndroidJUnit4::class)` Robolectric or plain JUnit4 test under
  `app/src/test`. Compose assertions belong in `com.example.ui` next to `CriticalFlowComposeTest`
  (which already covers posting, quoting and the pipeline) or `EscrowGatingComposeTest`.
- Handler: add to `functions/test/handlers.emulator.mjs` and bump the exact count in
  `.github/workflows/ci.yml` — the count is a gate, so bumping it is a deliberate act.

## 7. Gaps, most risky first

1. **No device or instrumented test run.** `app/src/androidTest` holds the template only. Nothing
   proves the app works on a handset: permissions, the map, FCM receipt, photo capture. **UNVERIFIED.**
2. **`lib/index.js` is the largest surface outside the pure-core gate.** It is {INDEX} of {TOTAL} compiled lines
   ({PERCENT} %) and sits at 62.42 % lines, while the whole-codebase figure is 83.76 % against a
   95.38 % pure-core gate. The 315 handler tests and 777 callable tests exercise the safety and money
   callables; of the 158 `onCall` exports in `index.ts`, roughly 30 are not executed by any automated
   test. Current local figures were refreshed on 2026-11-24 with all three coverage scopes and
   `--experimental-test-coverage`; this is not Emulator or hosted-CI evidence. The iteration14/PR #234
   figures and variance notes below are historical context, not measurements of this tree. The earlier
   text quoted 33.19 / 74.03 / 97.66 / 98 / 85 / 55 and every one had gone stale;
   `report_coverage_transparency --check-docs` reads this paragraph and refuses it when a figure
   disagrees with the tree. The pure decisions behind the callables are, which is why this is second
   rather than first.

   **Historical execution-variance observation; current-commit comparison remains unverified.** At one
   earlier commit CI measured 96.97 % pure-core where a developer machine measured 97.00 %, with an
   identical denominator — about seven lines. Part of it was run-to-run nondeterminism rather than an
   environment difference: the whole-codebase figure moved between two CI runs (75.84, then 75.86) with
   no document change in between. Locally 97.00 % was stable over five runs, including serialised ones,
   so it did not reproduce there. The current `report_coverage_transparency --check-docs` tolerance is
   ±0.1 percentage points for measured coverage; counts remain exact. Do not treat those earlier values
   as current measurements or clear a red coverage-doc step by copying a number from another tree.
3. **No flake evidence for Android or rules suites.** The backend is run three times per PR; the other
   two layers are run once.
4. **Provider contracts are untested** (MTN, Africa's Talking, Gemini, Maps): there are no sandbox
   credentials in this environment, so the tests prove the fail-closed path, not the happy path.
5. **No screenshot baseline.** `GreetingScreenshotTest` and the Roborazzi setup exist, but no committed
   baseline is compared, so a visual regression would not be caught.
6. **The Android coverage floor (20 %) is low** and is not a quality target.
7. **No load or latency testing.** Nothing measures the p95 of a callable under concurrency.
8. **No TalkBack, Accessibility Scanner or native-speaker review.** The semantics tree is asserted and
   the palette is measured, but no human has listened to the app or read the Swahili drafts.
   `docs/ux/ACCESSIBILITY_AND_LOCALISATION.md` records the details.

## 8. Contradiction log

Claims found in the repository that the committed code did not support, and what was done:

| Claim | Where it was | What was true | Resolution |
|---|---|---|---|
| "173 tests" (backend) | `README.md` | 311 at the time of this round | README no longer states a count; it names the command |
| "355 tests" (Android) | `README.md` | 478 at R11, 489 after the R12 suites, 494 after R13 | same |
| "The Android job is intentionally absent until REM-001…" | `ci.yml` header | the Android job has existed since R01 | header rewritten |
| "The rules job arrives with REM-019" | `ci.yml` header | arrived in R07 | header rewritten |
| Build logs and APKs in the repository root used as evidence | root `*.log`, `*.apk`, `diag-*.txt`, `ui-*.xml` | described commits that no longer exist; two 32 MB APKs | removed in R11; the README says where evidence actually comes from |
| "Only one placeholder instrumented test" / "no Compose tests" | the review (`REVIEW_11.md`) | seven Compose tests exist since R02 | recorded as closed by R02, not re-implemented |

## 9. What has never been executed

Said once, plainly: no test in this repository has run against a deployed Firebase project, a real
handset, a Mobile Money sandbox, an SMS gateway or a Maps billing account. Every claim about those
paths is **UNVERIFIED**, and the suites are built so that the fail-closed branch is what they assert.

### GAP-006 — hosted Android evidence; operator and device acceptance remain open

Historical context (superseded): the earlier GAP-006 note referred to a then-present Android console
change—the capability model, parser, ViewModel wiring, and drawer/sheet gates—with 28
`AdminAccessParserTest` JVM cases written. At that time, local compilation/JVM execution was unavailable:
the authoring sandbox lacked the Android SDK and Gradle distribution, and the Gradle 9.5.0 download from
`services.gradle.org` failed with `SSL_ERROR_SYSCALL`; the last green Android run at `836b5599` predated
those edits. The note also recorded script-level brace/paren balance plus passing ViewModel/resource
guards; those static checks did not substitute for compilation. That history explains the old
`VERIFICATION_PENDING` status. It does not describe today's source, and the hosted evidence below
supersedes that compile/JVM gap for the current source.

The current product scope is customer/worker-only Android: native operator destinations and MainScreen
operator-sheet compositions are removed. Dormant operator-only ViewModel adapters/state are explicitly
registered as unreachable; they do not constitute a composed operator queue or console.

A separate limited read-only `admin-dashboard/` engineering prototype now consumes scoped queue callables;
it does not add review, activation, settlement, or ticket-update workflows and is not an approved or
deployed operational portal. Its dashboard tests (12/12) and production build passed locally in the earlier
admin-integration verification. Those checks do not exercise a live Firebase project or an emulator; no
operator/production acceptance is claimed. Keep `ADMIN-001` **UNVERIFIED**, `AUDIT-ADMIN-WEB` **BLOCKED**,
and `REM-132` **IN_PROGRESS**.

| Question | Answer |
| --- | --- |
| Does the current Android source compile? | **Yes.** On source SHA `2c42f1d8ec05858aceb8e729ffb0281c762dd944`, [Android build run 52378518401](https://github.com/oloyaisaac/skills-exchange/actions/runs/52378518401) passed `Compile debug Kotlin` and debug APK assembly. |
| Did JVM tests, lint and coverage pass? | **Yes.** The same run passed `Run JVM unit tests`, Android Lint, the lint-error gate, and JaCoCo coverage verification. Test reports were uploaded; this matrix does not pin a JVM case count. |
| Did the release build pass? | **Yes.** The same run passed `Release build (R8 + shrink)` and release assembly. |
| Did Firestore Rules execute? | **Yes.** [CI run 52378518498](https://github.com/oloyaisaac/skills-exchange/actions/runs/52378518498), on the same source SHA, passed all jobs, including the Firestore Rules emulator pin (`# tests 238`, `# pass 225`, `# fail 0`) and the static Storage-rules check. The 13 Storage behavior tests remain gated; this is not Storage emulator evidence. |
| What remains unverified? | Physical-device/Compose/TalkBack acceptance, cross-device operator-queue behavior (no current operator queue is composed), Storage Rules emulator execution, deployed Firebase/provider behavior, and production/operator acceptance. |
| What is the local limitation? | The authoring sandbox still lacks a JDK, Android SDK/Gradle toolchain and Firebase CLI; local Android/emulator execution was not possible. Hosted CI is the evidence cited above. |

These runs verify the current customer/worker Android build and the Firestore Rules emulator, not an operator
console. Keep `REM-082`, `REM-132` and `REM-145` `IN_PROGRESS`; keep `ADMIN-001` `UNVERIFIED` and the
operator-console audits `BLOCKED`. The user selected a separate web dashboard as product/platform direction
(`D-2026-11-24-87`), but the approved specification/access model and named operator authorization remain
required. No device, dashboard, deployment, provisioning or production acceptance is claimed.


### 2026-11-24 completion mission: current execution versus historical coverage

Current local build + complete Node suite: **2524 passed / 0 failed / 0 skipped**, including
**338 real-handler/fake-Firestore callable tests** and **2169 pure-core/contract tests**.
The emulator suite now declares **274** tests; its two new FULL-025 regressions have **not run
locally** (Java/Firebase CLI unavailable). Historical percentages above are not measurements of
these changes. Android now has two additional settlement-bus tests, also **not executed locally**.
See the FULL story evidence in `prd.json`; neither fake Firestore nor JVM unit tests are device or
real-provider verification.

Iteration 3 adds canonical collection-evidence/refund binding tests: 2510 total = 2169 core + 341
callable/fake-Firestore tests. Updated pure-core coverage: 97.05% lines, 90.29% branches, 96.63% functions.


### Completion iterations 4–5 (2026-11-24)

TypeScript build + full Node suite passed **2524/2524**, including **347** callable/fake-Firestore
cases and **2177** core/contract cases. Six new callable cases validate current acceptance geography,
mutual blocks, opt-in/ownership strict identifiers/attempts and fail-closed block-lookup errors; four pure cases validate shared
acceptance eligibility; four refund-status cases require exact monetary and refund-specific provenance.
Two additional real-emulator cases are written, **not run locally**, bringing the handler declarations
to **274**. A prior unsafe assertion that missing refund amount/currency may settle is strengthened to
require reconciliation; positive complete-evidence and currency-normalization assertions remain.

### 2026-11-24 continuation iteration 6 — contact boundary and SMS vocabulary

TypeScript build and full backend suite **2549/2549** (2192 core + 357 callable/adapter), no
failures/skips. Added 25 executed cases: 14 contact-policy/fake-transaction cases, 10 production
scheduled-handler cases using fake Firestore/FCM/fetch, and 1 SMS status-policy case. Core coverage
**97.10/90.38/96.85** lines/branches/functions. Four compiled mutations rejected (2/14/4/6 failures)
and exact bytes restored. No real emulator, Android, FCM, SMS or provider verification.

FULL-025 still lacks cross-job exclusivity and real race/device evidence. FULL-052 fixes canonical
SMS lifecycle spelling, TESTING. FULL-053 tracks the separate 90-second fallback versus 25-second
attempt/one-minute cadence mismatch, NOT_STARTED; do not revive expired offers to make SMS send.

Iteration6 final local guards:248 distinct current CI commands pass, including the required YAML
differential (95 assertions,374 steps cross-checked,0 mismatches); the prior247-command inventory
omitted that separate command. Original342 PRD objects unchanged; secret scan/syntax/diff checks pass.

### PR #234 — coverage-document CI repair

The backend test/build/flake/coverage-floor steps passed, but the live coverage-document check failed:
the layer table and §7 gap2 retained the earlier2479-test measurements. Reproduced locally at
commit4c15a0e, with index49.94% and whole-codebase78.37% matching CI's annotation. Remeasured all
three scopes, then updated the current table, gap2, module counts and exact handler/callable counts.
No guard, tolerance, floor, assertion or suite discovery changed. This is documentation drift, not a
new code-coverage claim or production-readiness upgrade. The test transparency command must be run
alongside the248 check_* commands: it is a separate report_* gate and was missed in that inventory.

### Continuation iteration 7 — deadline-aware opportunity fallback

Backend2562/2562 (2197 core +365 callable), no failures/skips. New5 pure timing/queue cases
and8 production-handler virtual-clock cases cover default immediate fallback, long-window enqueue/
scheduled send/accept, decline, opt-out, cancellation, expiry and uncertain outcomes. No sleeps or
provider calls. Core97.11/90.42/96.85; index50.25/63.46/53.39; whole78.50/85.79/85.80.
The live table and gap2 are refreshed from the separate transparency report, not only core coverage.
Three compiled mutations rejected4/1/2 cases and exact bytes restored. These are fake-clock/database/
transport results, not real scheduler cadence, handset latency, transaction contention or delivery.

### Continuation iteration 8 — initial KYC payload and queue contract

Build/backend2577/2577 (2201 core+376 callable), no failures/skips. Added4 validation/wiring cases
and11 real compiled callable/fake-Firestore cases: auth/schema/age/private paths, canonical queue
discovery, exact retry, conflicting/duplicate concurrency, missing account, interrupted commit and
review-wins race. Three compiled mutations rejected3/2/6 cases; bytes restored. Coverage core97.01/
90.46/96.76,index50.32/63.76/53.65,whole78.55/85.88/85.88. Core scope does not execute the new
persistence helper; callable tests do, so do not quote core coverage as total module coverage.
Two new Android contract tests are WRITTEN,NOT EXECUTED locally (no JDK/SDK). No changed rules or
new local rules/emulator/provider/device run. FULL-036/FULL-054 TESTING; resubmission/training open.

### Continuation iteration9 — FULL-037 bounded correction

Executed13 new Node cases (12 correction callables/fake transactions +1 Android source-wiring
regression); full2590/2590 and388 callable subset. Two new Kotlin contracts, two real-Firestore
handler races and one rules test are WRITTEN NOT RUN locally (no JDK/SDK/emulator). Suite totals
then declared268 handler tests and208 rules tests (195 Firestore/assertion cases +13 gated Storage);
these counts are discovery pins, not claims of local emulator execution. Core coverage excludes
execution of KYC persistence; callable tests cover correction history, stale/closed/foreign states,
retry, malformed/bounded history, missing rows and interrupted writes. No device/deployed proof.

### Continuation iteration10 — FULL-038 authority readback, not certification

Nine new executed Node cases (8 compiled owner-state callables +1 source-wiring regression) bring
the backend to2599/2599 and397 callable subset; no failures/skips. Pure core remains2202 cases.
Eight new Kotlin tests (3 response parsing,1 contract,2 privilege merge,2 Compose) are WRITTEN NOT
RUN locally. Existing unsafe tests allowing offline self-written training completion are strengthened
to require explicit server training completion; writer-count/placement checks remain and gain
server-read/owner/latest-response assertions. Existing33 Compose tests plus2 new ones declare35
in9 files; this is not evidence that the new two ran. One additional real-Firestore training readback
test is WRITTEN NOT RUN locally; handler declarations now269, with three FULL-037/038 cases unrun
here. Existing training-owner-write denial rules tests unchanged/unrun in this environment.

The server read endpoint projects only exact protected status, never module counts/profile flags;
it cannot create completion or activation. Android local module ticks are explicitly study notes.
Server completion readback is a point-in-time observation, not proof of course duration/evidence
or connected operator certification. No curriculum, training-duration enforcement, completion writer
or activation-policy change is delivered in this slice; FULL-038 stays IMPLEMENTING.


### Continuation iteration11 — FULL-055 atomic activation boundary

Build and expanded14 Node cases pass:13 actual compiled callable/fake-Firestore cases +1 source
wiring check. Latest measurement2613/2613=2202 core+411 callable, no failures/skips. Original red
baseline2pass7fail. Core96.68/90.46/96.48,index50.66/65.35/54.70,whole78.66/85.99/86.08. Three
compiled mutations (training read/version guard/detached audit) rejected1/2/8 tests, exact restore.
Suspension compensation/version matrix preserved rather than claiming it tests atomic activation.
Two real-Firestore tests and2 Compose tests are WRITTEN NOT RUN locally; handler declarations271,
Android120 source files/37 Compose tests across10 files. Source guards/fakes are not Kotlin build,
rendered behavior or real Firestore isolation. Actual lint, rules, App Check, Storage, device and
provider execution remain unverified. FULL-055 TESTING, FULL-038 IMPLEMENTING; NOT READY.


### Continuation iteration12 — FULL-055 durable in-app activation notice

New8 compiled-callable/fake-Firestore cases: initial4pass4fail, now8/8 pass; full2621/2621
(2202 core+419 callable), no failures/skips. Grant/audit/notification stage together; persistence
failure denies the new grant, callback retry keeps1 reference, lost response retains1 note, active
retry writes nothing/preserves read state, later reactivation gets a fresh note, legacy active rows
are not backfilled. Existing14 activation regressions retained with obsolete postcommit assertions
replaced by stricter atomic notification/allocation-failure checks. Mutations rejected detached
write3/unstable identity1/read-only bypass3; exact compiled bytes restored.

Core96.68/90.46/96.48,index50.66/65.28/54.70,whole78.66/85.99/86.08 line/branch/function. Real
Firestore same-updateTime test strengthened for notification and read receipt;1 new real-commit/
simulated-response-loss case WRITTEN NOT RUN. Handler declarations272, latest6 FULL-037/038/055
cases unrun locally. No new Android tests this slice; existing2 activation Compose cases remain
unrun. In-app persistence is not push delivery, handset receipt or real isolation proof. Actual
lint/emulator/Android/Storage/operator/deployed checks remain open. FULL-055 TESTING; NOT READY.


### Continuation iterations13–14 — client-write provider and dispute boundaries

Iteration13:6 new provider source-contract checks,0pass6fail→6pass. Iteration14:9 new actual compiled
filing/fake-Firestore cases +4 source-contract checks. Initial12 cases:5pass7fail; added party case:0pass1fail; expanded13/13pass. Source checks do not execute
Kotlin or rules. Latest backend2640/2640=2208 core (includes6 source checks)+432 callable, no failures/
skips. Core96.68/90.46/96.48,index51.48/65.85/55.34,whole78.98/85.97/86.18 line/branch/function.
Provider source mutation probes rejected override1/badge1/delete1; filing compiled probes rejected
request injection1/unbound receipt2/stored-party bypass1; exact bytes restored. Deterministic competing-commit fake test
is not a real serializable parallel scheduler; existing emulator duplicate-lock matrix is retained.

8 new rules cases (6 provider +2 dispute) and2 new handler cases WRITTEN NOT RUN; handler declarations
274 and rules216=203 executable+13 gated Storage. Current latest8 FULL-037/038/040/055 handler and9
FULL-037/039/040 rules cases unrun locally. Existing unsafe direct-write success assertions become
denials with ordinary owner create/edit/party-read controls retained.3 new receipt Kotlin cases and
strengthened pending-mirror test WRITTEN NOT RUN; Android121 source files, Compose37 across10 files
unchanged. No Java/SDK/emulator, actual lint artifact, device or deployed proof. FULL-039/FULL-040
IMPLEMENTING; FULL-019 financial serialization, historical trust/case reconciliation, evidence,
remaining direct sinks and receipt recovery remain open. Restrictive rules require staged rollout
and actual execution before deployment. NOT READY.


### Continuation iteration15 — retention progress and PR236 CI follow-up

14 new compiled-schedule/fake cases pass; initial9-case baseline0pass9fail. Backend2654/2654,
451callable subset, core floor unchanged. Cursor/CAS/blank-fields/disjunction probes rejected8/2/1/1,
exact compiled bytes restored.2 real-Firestore cases and1 checkpoint-denial rule case written and
syntax checked, NOT RUN locally; all indexes are config only. Updated current table/count pins.

PR236 was merged externally; checks at88d4cae show Android compile/unit/release and backend handler,
backend and documentation jobs passed, while rules failed. Published main diagnostics atbf5bb278
(run49610938449):201pass2fail13skip, stale admin-direct-suspension and badge-bearing-catalogue success
expectations. Both tests now match narrowed production authority, without permission widening. That
CI evidence does not cover this new patch, provider delivery, actual devices or deployed behavior.
Two existing provider source cases now enforce alignment with the emulator's payload/denial fixtures;
prior fixture replay4pass2fail, corrected6pass. No new rules-execution claim is made.


### Continuation iteration16 — quote mutation authority

4 new SOURCE contracts1pass3fail->4pass, no rule-evaluation claim; restoring admin update or fresh-
author deletion each fails1 then exact restoration.3 actor/control rules cases and2 old unsafe
success expectations strengthened, WRITTEN NOT RUN locally. Backend2658/2658 (2212core+451callable),
separate451callable and unchanged96.68/90.46/96.48 core coverage pass. No runtime backend changes
beyond preserved iteration15 retention. Current rules pins220total=207executable+13gated Storage;
handler pin278 unchanged, newest2 retention handlers still unrun locally. Prior PR236 CI does not
verify this local patch. Quote legacy create/read expressions unchanged; not a connected quote
acceptance, withdrawal or operator workflow. Full source/rules audit and FULL-024 remain open.


### Continuation iteration17 — quote-create proposal schema

5 SOURCE cases expand quote suite4pass5fail->9pass;6 independent source probes each fail1 and exact
rules restoration.3 new real rules cases with own-worker/privileged/minimal/metadata/fractional
controls WRITTEN NOT RUN locally. Source checks do not evaluate or compile rules. Backend2663/2663
(2217core+451callable),451 separate subset, unchanged core floor PASS. Current rules declarations/
pins223total=210executable+13gated Storage; new schema/status/authority/numeric cases await emulator.
Coverage unchanged; no Android/TypeScript runtime changes beyond preserved prior work. Actual
operator compatibility, quote lifecycle/pricing/metadata provenance and real rules remain gates.


### Continuation iteration18 — identity-decision source and real-rules contracts

6 new SOURCE contracts: baseline2pass4fail ->6pass. Six rules-source mutation probes restored
reviewer writes separately: KYC create/update/delete failed1/2/2 tests, training each failed1; exact
bytes restored. Vocabulary guard retires the dead legacy client helper, requires explicit complete
mutation denial with no in-block override and matching server approval readers/writer;16 selftests
include legacy half-fixes, comment-only denial, override and transactional-reader drift. This narrow
source check is not a rules compiler/evaluator or overlapping-wildcard proof. Kotlin invariant
expectations and4 real-rules unsafe success expectations updated.3 new real rules cases cover
legacy/all7 role claims, owners/strangers, own-path intake, decision rewrite/delete, unchanged reads
and rules-disabled server controls; WRITTEN NOT RUN locally (no Java/JDK). Kotlin also UNRUN.

TypeScript build and2669/2669 backend=2223core+451callable pass,0fail/skip. Core coverage floor
passes unchanged96.68/90.46/96.48 (line/branch/function). Rules discovery now226total/213runnable/
13Storage-gated, not a local execution claim. Prior merged PR236 CI does not verify these local
iterations. FULL-039 IMPLEMENTING, FULL-038 unfinished, overall NOT READY; actionable backlog
remains. No commit/push/merge/deploy/provider call. All retention/proposal changes preserved.

Remaining: real rules/handler/Kotlin/operator acceptance, historical decision reconciliation,
FULL-038 approved completion programme/writer, FULL-024 canonical quote lifecycle, FULL-019
settlement serialization and FULL-039 identity/SOS/Storage/read-policy/other sinks. No claim that
this audit, account erasure or mission is complete. D-67 / requirement §20.14 record this boundary.


### Continuation iteration19 — unused identity-write boundary

4 new SOURCE tests: baseline2pass2fail ->4pass. Four separate source probes (reviewer write
restored, legacy fabricated success, legacy consent side effect, repository wired to retired
overload) each fail1 test, exact restored. Existing Kotlin verification invariant updated;2 new
real-rules cases cover anonymous/owner/stranger/legacy/all7 role admins, create/update/replace/
delete, surviving data, unchanged owner/reviewer read controls and rules-disabled SDK controls.
Real rules and Kotlin checks are WRITTEN NOT RUN locally without Java/JDK; source checks do not
prove rule evaluation, Kotlin runtime, operator compatibility or legal erasure.

TypeScript build2673/2673 backend=2227core+451callable PASS0fail/skip; core floor unchanged96.68/
90.46/96.48. Rules declarations/pins228total=217runnable+13Storage-gated (not an emulator-run claim).
FULL-039 remains IMPLEMENTING and overall NOT READY. Changes local/uncommitted on88d4cae; prior
merged PR236 CI does not validate them. No new endpoint/policy/fee/flag/provider call/push/deploy.

Remaining: real rules/Kotlin/operator acceptance, historical verification-data and erasure
inventory, authoritative guarantor receipt validation (existing Filed response defaults are not
certified here), remaining identity/SOS/Storage/read-policy sinks, FULL-038 approved training
writer/programme, FULL-024 canonical quote lifecycle and FULL-019 settlement serialization.
Actionable backlog remains; this is not a completed client-write audit or readiness upgrade.
D-68 / requirement §20.15 record this bounded retirement.


### Continuation iteration20 — exact provider decimal boundary

4 new compiled-runtime regressions: expanded baseline35pass3fail ->38pass; covers parser/direct
adapter bypass, sub-ULP/safe-limit/long decimal fractions, invalid-no-effect, later exact recovery,
duplicate terminal verification and exact-format controls. Three compiled probes (parser only,
decision only,both) fail2/2/3 tests; exact restored. Fresh build2677/2677 backend=2231core+446callable,
0fail/skip, core90/80/90 floor unchanged96.68/90.46/96.48 PASS. Injected confirmation dependencies
are not Firestore isolation, provider or Android evidence. No real provider call/deploy/push/commit.

FULL-056 TESTING;56 mission stories37NOT_STARTED/4BLOCKED/5IMPLEMENTING/10TESTING,0complete/
external. NOT READY, actionable backlog remains. D-69 authorizes independent exact-input boundary
hardening before FULL-001 is fully migrated, not premature dependent payment enablement. Approved
D-48 worker-deducted5%+5%, combined10% half-up/odd shilling maintenance and historical stamps
unchanged. FULL-007/013 need authorized real provider/verified refund adapter; FULL-018 approved
advance-offset policy; FULL-047 approved retention/legal policy. Missing JVM/Android SDK/emulator
artifacts/device and outbound host restrictions still block real integration. Unfinished canonical
models/provider externalId/job binding/reservations/settlement/quote/guarantor receipt and other
sinks are not solved by decimal validation. No inference that all safely implementable work is done.


### Continuation iteration21 — collection job-reference confirmation

4 new compiled-runtime cases: expanded42-case baseline39pass3fail ->42pass. Seven existing
positive/stale/money/currency fixtures carry the actual initiation job reference; assertions exact.
4 new compiled orchestration+real commit/update helper cases with fake Firestore cover provenance/
escrow staging, missing/mismatch no-effect, stale binding and competing queries. Fake commits are
explicitly serialized: initial unsynchronized execution exposed this fake's known lack of commit
isolation, not real Firestore behavior. A missing payable-budget fixture was corrected, not a
production eligibility gate.2 real Firestore handler cases written/unrun for competing commits/
shared updateTime and missing-reference recovery. No provider call or real isolation proof.

Four compiled probes: allow missing reference/remove equality/remove stored binding/omit checked
provenance fail3/3/1/3 tests; exact restored. Additional SOURCE mapper probe fails1; exact restored. Build2686/2686 backend=2235core+451callable0fail/skip
and core90/80/90 floor96.68/90.49/96.48 PASS. Rules228total/217runnable/13Storage-gated unchanged;
handler declarations/pin278 (2 added, not locally executed). Prior CI does not verify this work.

FULL-057 TESTING;57 mission stories37NOT_STARTED/4BLOCKED/5IMPLEMENTING/11TESTING,0complete/
external.399 total stories, all398 prior objects preserved. Canonical FULL-001 identity/history,
accepted quote/assignment and escrow/reservation/reconciliation/refund/payout/ledger work remain
open. Stronger confirmation may hold an actual provider response lacking externalId; only real
provider/operator compatibility can clear that gate, never fabricated fields. New provenance is
not cryptographic proof or a completed privileged-write audit. No rollout before real tests.
D-70 / requirement §20.17 record this independent trust-boundary hardening before full canonical
migration, not dependent payment enablement. Approved fee/rounding/retention/advance policies,
all prior Android/rules/retention/index and other backend runtime unchanged. No commit/push/deploy
or provider call. Overall NOT READY; safely implementable backlog remains.


## 2026-11-24 — iteration22 collection lookup identity

FULL-058 — collection lookup identity (TESTING). Stored payer/provider identifiers now retain
raw-type rejection instead of String coercion. The shared polling/callback loader checks at most two
provider aliases and refuses duplicate aliases or a document-id/other-row alias collision. Unique
canonical IDs, unique aliases and same-row dual matches remain compatible. Lookup errors propagate;
no direct-ID fallback bypasses an unavailable ambiguity check. Nonterminal malformed/blank/padded
stored provider references enter NEEDS_RECONCILIATION through the existing revision-CAS update before
configuration, credentials or provider access; stale holds fail without overwrite. Evidence is not
rewritten, escrow is not funded and payment must not be retried. Terminal historical semantics remain
unchanged; this is not a history repair or certification.

Callers reviewed: getMoMoCollectionStatus and callback pull-verification share the loader; initiation,
reservation, confirmationSuccess/confirmationUpdate and Android transactionRef contract stay unchanged.
This bounded identity fix is independent of unfinished FULL-001 migration and does not enable payments.
An extra indexed equality lookup is now required even for direct IDs. No uniqueness constraint or
serializable alias-insertion protection is claimed: concurrent alias creation, historical duplicates,
canonical identity/history audit and operator remediation remain open.

Evidence: fresh baseline2686/2686; initial new combined regressions45pass6fail of51, then51pass;
seventh assembled-callable case7/7pass. Final build and2696/2696 backend=2238core+458callable pass,
0fail/skip.52/52 combined confirmation/assembled lookup cases pass. Four independently restored
compiled probes (payer coercion, duplicate acceptance, alias collision acceptance, malformed-reference
bypass) fail1/1/1/3 tests; exact compiled bytes restored, then rebuilt before final coverage.
Core96.68/90.50/96.48; entry52.31/67.13/57.26; whole79.48/85.89/86.63 (line/branch/function).
Two real Firestore assembled-handler cases written, syntax checked, NOT RUN; handler declarations/pin
280. No Java available; fakes do not establish Firestore isolation. No authorized provider, Android,
rules-emulator or deployed acceptance executed. Existing rules228total/217runnable/13Storage-gated
unchanged. Four new failure witnesses are local mutation evidence, not external verification.

400 PRD stories=342preserved+58mission:37NOT_STARTED/4BLOCKED/5IMPLEMENTING/12TESTING;
0COMPLETED/VERIFIED_EXTERNALLY. All399 prior story objects retained. No flags, approved fee/rounding,
advance/retention policy, client payload, rules or index migration changed. No commit/push/deploy or
provider request. NOT READY — critical implementation or security gaps remain; independent backlog
continues. D-2026-11-24-71 and requirement§20.18 record the dependency deviation and release limits.

Final iteration22 checks:254/254 CI-declared simple guard commands PASS sequentially; Android lint-report checker excluded because no generated lint XML/JVM exists (not a pass). Five-document live coverage consistency PASS; secret scan PASS. An initial parallel guard run let two destructive secret-scan probes overlap; the synthetic config probe was removed by restoring the exact pre-iteration config bytes (baseline hash equals HEAD), then all254 guards rerun sequentially. No credential/config change retained.399 prior PRD story objects, every baseline file and ordinary index bytes preserved.14 existing paths changed plus the new assembled-callable test; no missing baseline files. Coverage first run overlapped mutation probes and was discarded; authoritative coverage rerun only after restoration and a clean rebuild.


## 2026-11-24 — iteration23 authorized confirmation snapshot

FULL-059 — preserve the authorized confirmation snapshot (TESTING). The assembled status callable
loaded and authorized one record, then the confirmation dependency resolved the public reference again.
A concurrent payer replacement or alias retarget could expose another record's terminal outcome or
attempt its verification without authorizing that second snapshot. This was a separate TOCTOU defect,
not a claim that client rules allow such privileged mutations.

The private confirmation-dependency factory now requires the entry point's server-loaded snapshot;
its loader returns only that snapshot for its canonical document ID, with no second reference lookup.
Polling and authenticated callback pull-verification both pass the selected snapshot. Caller-supplied
objects cannot enter this factory. Provider identity, revision and notification recipient/job now come
from the same selected record. Existing revision-CAS update and success/escrow commit helpers still
reject every stale mutation. Terminal results may reflect the authorized earlier snapshot, not a
freshness guarantee; no replacement payer or replacement alias is adopted. No core API, client payload,
terminal-history rule, financial policy/flag, provider request or index migration changed.

Four new assembled-callable regressions demonstrate ownership replacement, alias retarget to another
payer/document, stale malformed-reference hold, and deletion/interruption without payment recreation.
Red0pass4fail ->green4pass; independent compiled reload mutation fails all4, bytes restored. No provider
or network call. FakeFirestore exercises the real mapper, callable, confirmation orchestration and
revision-CAS update helper, but is not real Firestore commit-isolation evidence. Existing real-Firestore
confirmation concurrency/recovery handlers remain written/unrun; no new emulator execution claimed.

Final rebuild and2700/2700backend=2238core+462callable PASS0fail/skip, after mutation restoration.
Core96.68/90.50/96.48; entry52.36/67.17/57.26; whole79.49/85.91/86.63 (line/branch/function).
Entry15344of38602compiledlines39.7%; no coverage exclusions/floors weakened. An earlier full run
concurrent with the mutation was discarded; the authoritative full suite and coverage ran sequentially
after restoring/rebuilding. Runtime financial changes limited to the private dependency factory and its
two entry-point calls. Additional alias query from FULL-058 remains; global alias uniqueness/concurrent
alias insertion, canonical contracts/history, reservations/reconciliation/refunds/payouts/ledger and
independent marketplace/security/Android workflows remain open. No claim of completed FULL-001.

401 PRD stories=342preserved+59mission:37NOT_STARTED/4BLOCKED/5IMPLEMENTING/13TESTING;
0COMPLETED/VERIFIED_EXTERNALLY. All400 prior story objects preserved. FULL-059 depends on FULL-001;
this independent authorization fix precedes canonical migration without enabling dependent workflows.
D-2026-11-24-72 / requirement§20.19. No Java/JVM/Android SDK/device/authorized provider acceptance;
FULL-007 actual provider evidence, FULL-013 verified refund adapter, FULL-018 approved advance offsets
and FULL-047 approved legal retention remain blockers. No commit/push/deploy requested or performed.
NOT READY — critical implementation or security gaps remain; safely implementable backlog continues.

Final iteration23 evidence:56/56 targeted confirmation/lookup/authorization cases and the five-document live coverage consistency check PASS.254/254 CI-declared simple guard command invocations pass after correcting a prose ambiguity in TASKS (command invocations are not script-module count); lint-report artifact gate excluded, not passed. Separate scope review:11 baseline paths changed since iteration22 plus the new assembled-callable test; no baseline files missing, all400 existing PRD story objects and ordinary Git index bytes preserved. Secret scanner and its synthetic probes were run sequentially; no config/probe change retained. No real provider, emulator or Android acceptance claimed.


## 2026-11-24 — iteration24 stored collection state validation

FULL-060 — unknown stored collection state is not payment evidence (TESTING). The live mapper
String-coerced status arrays such as [SUCCESSFUL] into a canonical success; with an existing version
marker/timestamp this could manufacture a successful terminal response. Unknown state strings also
fell through as automatic pending verification. This is a durable-data trust-boundary defect, not
proof that client rules allow malicious payment writes.

The mapper now accepts only string status. One shared private classifier recognizes PENDING, UNKNOWN,
SUCCESSFUL, FAILED and NEEDS_RECONCILIATION without coercion. Both direct decision and orchestration
return NEEDS_RECONCILIATION/action none for malformed or unrecognized state, before config/token/query.
The response uses reason invalid_stored_status and explicitly says not to retry payment. No status,
version, timestamp or financial history is rewritten; this is a read-only response, NOT a persisted
hold or operator repair. Known string normalization and historical terminal evidence semantics remain
unchanged. No provider amount/currency, eligibility, reservation, CAS, commit or notification policy
changed. Polling and authenticated callback share the protected core and server-selected snapshot.

Writers/callers reviewed: initiation/reservation persist PENDING; provider verification writes canonical
PENDING/UNKNOWN/SUCCESSFUL/FAILED/NEEDS_RECONCILIATION; reservation/update/success helpers and status/
callback entry points were inspected. Legacy SUCCESS/SETTLED/REFUNDED/CANCELLED on a collection are
not automatically mapped to payment outcomes. Explicit canonical/history/operator reconciliation
remains open under FULL-001; dependency deviation is safe fail-closed validation, not payment rollout.

Fresh baseline2700/2700; new combined regressions47pass4fail/51 ->51pass. Three runtime plus three
assembled-callable regressions cover malformed states, any provider answer, repeated read-only results,
owner denial, no credentials/writes/escrow and recognized terminal/nonterminal compatibility. Two
compiled mutation probes restore mapper coercion/remove both state guards and fail2/4 tests; exact
bytes restored then rebuilt before final suite. One real-Firestore assembled-handler case written and
syntax checked NOT RUN (no Java); no provider/network/Firestore isolation or Android acceptance claimed.

Final build2706/2706backend=2241core+465callable0fail/skip. Core coverage floor96.69/90.54/96.48;
entry52.39/67.33/57.26; whole79.51/85.97/86.64 (line/branch/function). Entry15344of38621compiledlines
39.7%; no floors/exclusions weakened. Handler declarations/pin281; SOS6 and runnable rules217 unchanged.
402 PRD stories=342preserved+60mission:37NOT_STARTED/4BLOCKED/5IMPLEMENTING/14TESTING,
0COMPLETED/VERIFIED_EXTERNALLY. All401 prior story objects preserved. D-2026-11-24-73 / requirement§20.20.
No fee/rounding/advance/retention policy, flags, rules, client contract or indexes changed; no commit,
push, deployment or provider request. NOT READY — critical implementation or security gaps remain.
Safely implementable canonical financial/security/marketplace/Android backlog remains; provider evidence,
refund adapter, approved advance offset and legal retention blockers are not cleared by this slice.

Final iteration24 checks:254/254 sequential CI-declared simple guard command invocations and five-document live coverage consistency PASS. Android lint artifact gate excluded because no generated XML/JVM is available, not passed. Scope review:14 prior paths plus one new callable test; no baseline files missing; all401 prior PRD story objects and ordinary index preserved. Real provider/Firestore/Android/operator acceptance remains unverified.


## 2026-11-24 — iteration25 stored collection currency type

FULL-061 — preserve stored collection currency type (TESTING). The live mapper String-coerced a
stored singleton UGX array into valid currency. A matching stubbed provider success then wrote
successEvidenceVersion=1/jobReferenceEvidenceVersion=1 even though the atomic escrow helper correctly
refused the malformed raw payment currency. Provider success and monetary-evidence certification
could therefore disagree across real wiring. This is not a finding that client rules allow writes.

The mapper now accepts only string currency; the existing strict decision rejects malformed stored
amount/currency into revision-CAS NEEDS_RECONCILIATION without writing success evidence or locking
escrow. Original stored currency remains unchanged. Existing valid UGX, uncertainty/UNKNOWN recovery,
terminal-history semantics, and strict commit validation remain unchanged; no history migration.
This one-expression live-boundary fix is independent fail-closed work before FULL-001 completion.
Initiation/reservation, HTTP parser, confirmation orchestration, CAS update, atomic success/escrow,
notification and Android status contracts were reviewed; no client/rule/policy/flag/index change.

Three assembled-callable regressions run the real mapper, token/status HTTP adapter, parser, shared
confirmation core and update/success commit helpers. Firestore, axios I/O and FCM are substituted;
no authorized provider or emulator acceptance. Corrected fixture red1pass2fail ->green3pass. Initial
red0pass3fail included a fixture defect: FakeFirestore retained a serverTimestamp sentinel, so replay
could not recognize the persisted timestamp. The fixture now resolves that transform to an actual SDK
Timestamp at the substituted transaction write boundary, retaining the escrowLocked replay assertion.
Initial positive setup also reached the FCM credential resolver and failed; FCM transport is now
explicitly stubbed, alongside token/status HTTP. No actual provider request or external acceptance
claimed. No production code was changed to accommodate these fixture problems.

Cases: coercible currency cannot write either evidence version, externalId provenance or escrow;
exact currency commits once and replay neither queries provider nor rewrites payment; missing provider
amount stays UNKNOWN, then complete provider evidence reconciles malformed stored currency without
certification. Independent compiled mutation restores String coercion and fails2; exact bytes restored,
then rebuilt before final full verification. Fake transaction tests do not prove real commit isolation.

Final build2709/2709backend=2241core+468callable0fail/skip; core96.69/90.54/96.48;
entry52.82/67.33/58.49; whole79.68/85.95/86.89 (line/branch/function). Entry15344of38621lines39.7%.
Handler281/SOS6/rules217 pins unchanged and not locally executed.403 PRD stories=342preserved+61mission:
37NOT_STARTED/4BLOCKED/5IMPLEMENTING/15TESTING,0COMPLETED/VERIFIED_EXTERNALLY. All402 prior story objects
preserved. D-2026-11-24-74 / requirement§20.21. No payment flag, fee/rounding/advance/retention policy,
commit/push/deployment or real provider request. NOT READY — critical implementation or security gaps
remain. Canonical financial/readers/history, alias uniqueness/races, reconciliation/refunds/payouts/
ledger and independent marketplace/security/Android work remain; provider evidence, verified refund
adapter, approved advance offsets and legal retention remain explicit release blockers.

Final iteration25 / this-continuation evidence:2709/2709 full backend,468/468 separate callable subset,65/65 targeted confirmation/lookup/authorization/state/currency cases and unchanged core floor PASS.254/254 sequential CI-declared simple guard command invocations, five-document live coverage consistency,125-module isolated compiler parity and slice whitespace checks PASS. Android lint artifact gate excluded (no generated XML/JVM), not passed. Final stored-state and currency fixtures explicitly stub FCM transport; full suite and coverage rerun after this fixture correction. Scope since iteration23 baseline:14 existing paths plus2new callable tests; no baseline files missing, all401 pre-continuation story objects and ordinary Git index bytes preserved. No config/probe/index/policy/flag/client/rules change retained. Both new stories TESTING; no readiness upgrade.

Next safe work: continue FULL-001/FULL-003/FULL-039 connected canonical financial/immutable-binding and privileged-write audit, including global collection-reference uniqueness and concurrent alias insertion (FULL-058 does not enforce it). Inspect reservation/create/status/reconciliation callers before introducing any alias registry or history migration; add failing concurrency/recovery tests first. Continue independent marketplace/chat/data-rights/Android work rather than treating provider/legal/advance blockers as blanket permission to stop. Real Firestore isolation/handlers/rules and Android instrumentation still require JVM/SDK/artifacts; actual provider/operator acceptance requires an authorized environment. No additional deployment/financial enablement authorization inferred.


## PR #237 first emulator execution and corrections

## 2026-11-24 — PR #237 emulator-check corrections (rerun pending)

User authorized fixing failing checks and then merging PR #237 once green; no deployment/payment enablement is authorized. Published commit8224064 ran on CI pull_request49728001917 (merge test8d7e6e5): handlers279pass2fail/281 and runnable rules214pass1fail/217 (13 Storage cases gated). Push49728033838 failed the same two jobs. Android compile/unit and R8 release jobs, backend, auth/SOS, supply-chain, documentation and secret checks passed; this is actual CI evidence for those jobs, not provider/device acceptance.

FULL-046 root cause: every successful retention category explicitly included error:undefined. The actual Firestore SDK rejects that nested array member synchronously at add(), before the promise catch. Initialize a typed category object without error; catch still adds a scrubbed error string for failed categories. Do not enable ignoreUndefinedProperties or serialize away undefined globally. Existing14 assembled retention tests now validate report writes with the installed SDK document validator; red0pass14fail ->green14pass, including interrupted/checkpoint-error evidence. The successful-category assertion requires error to be absent. No retention window, dispute hold, cursor, audit/delete ordering or rules change.

FULL-039 test correction: nested verification read test incorrectly denied adminRoles:[] even though server/rules deliberately treat it as the legacy all-role admin shape. Assert that read succeeds, keep absent-claim legacy and scoped-reviewer controls, retain every SDK mutation denial, and add malformed/non-list/unknown-role read denials. No firestore.rules change or broader permissions. This corrects a contradictory expectation rather than removing security coverage. Rules syntax checked locally; no JVM means real emulator rerun remains a CI gate before merge.

No new story/status/count claim:403existing stories, FULL-046/FULL-039 stay IMPLEMENTING; all61 mission stories remain incomplete, no external provider verification. Missing75preexisting generated coverage artifacts remain untouched/unstaged. Production readiness remains NOT READY; merging this bounded PR is not production acceptance.


## 2026-11-24 — iteration26 reservation reference collision checks

FULL-003 collection reservation is now IMPLEMENTING, not complete. Prior lookup hardening refused
ambiguous collection references, but the reservation writer checked only prior collections for the
same job. Legacy/imported rows can use arbitrary document IDs/provider aliases; a new reservation
could collide with another job's reference, creating records the shared status loader must refuse.
Normal UUID-derived new IDs already protect against same-UUID create collisions; this slice addresses
legacy/cross-namespace collisions rather than claiming UUID collisions are common.

Before database access, reject malformed/blank/padded/nested server-minted IDs. After existing job,
price/ownership/pinned-field and duplicate-job gates, read both candidate document IDs and one bounded
providerReferenceId-in-two-identifiers query in the same reservation transaction, before any writes.
Reject collisions with generic invalid_job_state/reconciliation, no other-payer reference disclosed,
no payment/job mutation and no RequestToPay. Same-row dual identifiers remain supported. All original
reservation/uncertain-outcome blockers and fee/payer/job-validation logic remain intact. Existing token
acquisition can precede collision discovery; no new collection request is submitted. Query outages
propagate, never bypass checks. No automatic UUID regeneration, history repair, alias registry, new
collection/rules/index, credential/flag/policy change or dependent payment enablement.

Fresh2709baseline. Six compiled helper/orchestration regressions red0pass6fail ->green6pass; existing8
reservation cases plus new6=14pass. Cases cover both reference namespaces, foreign-history preservation,
malformed minted inputs, valid/same-row IDs, duplicate replay, RequestToPay suppression, lookup outage
and explicitly serialized competing fake reservations. No assembled-callable or real-provider claim.
Alias/document-check compiled mutations fail3/1 respectively; exact restored and rebuilt before full
suite. One actual Firestore transaction contention case written/syntax checked NOT RUN locally (no
Java). Different canonical IDs deliberately test query contention rather than merely create on the
same doc; real isolation/phantom-read correctness remains an explicit acceptance gate. The fake does
not provide commit isolation, so its concurrency test serializes complete transactions explicitly.

Final build2715/2715backend=2241core+474callable0fail/skip. Core96.66/90.51/96.48;
entry52.82/67.33/58.49; whole79.67/85.96/86.90 (line/branch/function). Entry15344of38643lines39.7%.
Handler declarations/pin282 (newcase unrun); SOS6/runnable rules217 unchanged.403stories=342historical+
61mission:36NOT_STARTED/4BLOCKED/6IMPLEMENTING/15TESTING,0COMPLETED/VERIFIED_EXTERNALLY. FULL-001 remains
unfinished; this independent fail-closed reservation boundary may precede canonical migration but does
not fulfill dependencies or authorize collections/payouts. D-2026-11-24-76 / requirement§20.23.

PR237 is actually merged as cdcf442, after all21checks passed on2c4ee89: pushCI49730064156,
pull_requestCI49730072374, Androidpush49730064047 and AndroidPR49730072362. This supplies real CI
handler/rules and Android build/unit/R8 evidence for the prior implementation, NOT this uncommitted
slice, device acceptance, actual provider evidence or full-system readiness. Previous pending-rerun
entries are historical and superseded by these run IDs. No new merge/deploy/publication authorization
inferred. No commit/push/deployment/provider request this iteration. NOT READY — critical implementation
or security gaps remain; canonical/history/privileged-write audit and independent backlog remain open.

Final iteration26 evidence:2715/2715 full backend,474/474 separate callable subset,14/14 targeted reservation tests,253/253 sequential CI-declared simple guard command invocations, five-document coverage consistency,125-module isolated compiler parity, secret scan and scoped whitespace checks PASS. Current guard extraction excludes the Android lint-report artifact gate, which is not run locally without generated XML/JVM.403story IDs and342historical story objects retained;400of403 prior story objects unchanged, only FULL-003 implementation and FULL-039/FULL-046 prior CI evidence extended.11 existing paths plus2new tests changed; no baseline file missing, ordinary index bytes unchanged;75preexisting missing coverage artifacts untouched/unstaged.

Next work: execute the new actual Firestore contention case before claiming reservation uniqueness for concurrent query inserts; audit every privileged collection writer/importer and immutable reference updates under FULL-001/FULL-039. Normal initiation's UUID-derived platform ID already serializes same-reference new writers, but arbitrary historical/import writes and later alias retargeting are not constrained by this helper. Continue canonical entitlement/quote/assignment, uncertain reservation recovery and independent marketplace/chat/data-rights/Android work. No second provider request or reservation expiry/clear may be inferred from an unknown outcome. Do not reopen or claim another merge from fulfilled PR237 authorization. Production readiness remains NOT READY.

## 2026-11-24 — iteration27 chat send evidence and open acceptance gates

FULL-029 is IMPLEMENTING, not complete. Inspection confirmed the live repository inserted a Room
message before calling a Firestore adapter that swallowed failures; the ViewModel ignored the result
and ChatDrawer immediately erased the draft. Quotes remain Room-only: investigation did not repair
FULL-021–024 or make them eligible/complete. This independent no-dependency chat slice proceeds while
canonical entitlement/provider/legal blockers remain open, without loosening rules or financial gates.

The connected send path now awaits a Boolean acknowledgement end to end. No pre-ack Room human-message
insert. A repository-lifetime coordinator retains immutable uid/job/text/message-ID/timestamp intents
on refusal, exception, timeout or cancellation; concurrent callers share a flight. Acknowledged sends
retire the intent, so a deliberately recomposed identical sentence can be a new message. The adapter
checks the current Firebase identity, uses a Firestore read-before-create transaction at the stable ID,
and acknowledges an existing row only when all four wire fields match. Conflicts are not overwritten;
no append-only update fallback. Sender perspective remains derived at read time, phone masking remains,
and errors log only the exception class, not message text, customer IDs or full exceptions. A 20-second
wait bounds the composer, but a timeout is UNCONFIRMED, never proof that nothing committed.

ChatDrawer awaits the outcome, disables input/send/quick actions during submission, shows a progress
indicator, clears only the acknowledged unchanged draft, and keeps failed drafts with an explicit
unconfirmed/retry message. Quick actions cannot overwrite an existing draft. The host captures the
conversation job instead of reading a mutable selected job when the callback eventually runs.

Verification: installed throwaway JRE via PyPI and Kotlin2.2.10 compiler/coroutines via npm outside the
repository. Production coordinator compiles; all9 shared executable pure Kotlin scenarios pass: invalid
identity/draft, stable uncertain retry/new acknowledged intent, exception, cancellation, timeout,
concurrent single-flight, account switch, job/draft isolation and cancelled waiter. Nine JUnit wrappers
are written, NOT run as JUnit locally. Six existing/extended source-contract methods compiled/executed
with minimal JUnit declarations; this is not a real JUnit, Android, Compose or Firebase SDK build.
Independent mutations forgetting uncertain IDs and trusting changed accounts each fail the actual
scenario runner. Production source was not mutated. Full backend2715/2715pass,0fail/skip (unchanged
2241core+474callable). Existing real-rules payload test expanded with missing-document transactional
create, read-only replay, conflicting terms, concurrent same-ID requests and stranger/forged-author
controls; syntax checked, NOT RUN locally. Rules declarations/pins remain217executable+13gated Storage;
no assertions removed, no rule grants changed. Prior PR237 CI does not verify this new Android slice.

Limitations: coordinator intent storage is in memory for the repository lifetime, NOT a durable outbox.
Compose saved draft state does not promise persistence through dismissal/logout/process death; a fresh
repository cannot guarantee retry deduplication across restarts. The capped200-message listener and
suppressed listener errors still require real pagination/error UI. Transaction/read-rule compatibility,
Firebase/Compose typing, cancellation after commit, phone masking, device lifecycle and cross-device
acceptance need actual emulator/Android CI and authorized device checks. A JRE is now locally available
under /tmp/chat-jre, but Android SDK/Gradle dependencies and emulator binaries are not available from
the allowed download hosts; no toolchain or emulator execution success is inferred. No deployment,
provider request, new payment enablement, commit or push. NOT READY; none of the six production-risk
areas is claimed fully fixed.

Next: execute the expanded Firestore transaction assertions and Android compile/unit/lint/R8 gates;
finish durable user/account-bound chat outbox/draft recovery, cursor-based history and error reporting.
Then continue server-authoritative quote submission/decision/assignment/readback with stale-term and
financial-evidence gates; recovery, older-client rollout and privacy export/deletion remain unfinished.
External FULL-007provider/FULL-013refund contract/FULL-018advance-offset/FULL-047legal approval blockers
remain explicit; do not invent policy, credentials or success evidence to bypass them.

Final iteration27 verification:253/253 sequential existing guard invocations PASS after correcting
three genuine guard failures: add Swahili error copy (not a translation exemption), update the live
Android-source count121->123 and audit row12 to965 stringResource/974 string-resource declarations.
No guard baseline/assertion was relaxed. Final9pure Kotlin scenarios and6source-contract checks pass;
backend2715pass0fail/skip. Two load-bearing mutations fail. New transaction assertions remain unrun,
and no new Android build/CI success is claimed.403stories remain342historical+61mission with
35NOT_STARTED/4BLOCKED/7IMPLEMENTING/15TESTING,0COMPLETED/VERIFIED_EXTERNALLY. Current FULL-029 is partial.

## 2026-11-24 — iteration28 chat persistence/history evidence

FULL-029 remains IMPLEMENTING, not complete. The live chat now has explicit server-only older-history
pagination: last200 live messages,100 older rows per user request plus one lookahead, ordered by numeric
timestamp and document name. A full timestamp/document-reference value cursor avoids equal-millisecond
skips and survives cursor-document retention. Failed/offline/unauthorized queries are errors, never
fabricated EOF. A shared mapper preserves uid-derived authorship/perspective for live and older pages;
malformed/missing timestamps now produce an error rather than invented current-time evidence. Numeric
millisecond timestamps are the existing wire contract; unsupported historical formats need review.

The conversation/viewer-keyed panel merges/deduplicates loaded pages and live-tail displacement in
server numeric-time/UTF-8-document-name order, including late/backdated messages. Older pages remain
reportable using their actual selected author. The listener surfaces cached/pending-write metadata,
terminates on real read failures, and removes its registration. ViewModel turns failure into explicit
UI state, not a silent empty thread; refresh retry and older-page retry remain separate. A remembered,
viewer/job/attempt-keyed flow avoids resubscribing on every draft recomposition, and keying the WHOLE
collector by viewer prevents a previous account's last collected value entering a new account's panel.
Loaded history is transient, user-paged memory, not an immutable or snapshot-consistent archive.

Retry identity is now disk-backed in production: RoomChatIntentStore atomically persists/reuses exact
account/job/text intents in existing pending_actions before transport. AWAITING_ACK rows are deliberately
NOT PENDING/FAILED: no automatic queue replay, retry cap, false sync count or dead-letter discard.
Exact acknowledged intent removal cannot erase a replacement. Persistence failure prevents transport;
cleanup failure remains unconfirmed/retryable with the same ID. No Room schema, rules or indexes changed.
Logout closes Firebase authentication after token/push cleanup but BEFORE local erasure; the coordinator
serializes restoration/cache purge and invalidates older-session flights, including same-UID re-login.
Private intent text remains covered by the existing logout/deletion cache purge, not retained forever.

Verification: production pure Kotlin send/store-port/history logic compiles;21 executable shared pure
scenarios pass (prior9send+5persistence/session+7history). JUnit wrappers and3real Room regressions are
written; the Room adapter/Android JUnit/Compose/Firebase SDK were NOT compiled/executed locally.10
source-contract methods compile/execute with minimal JUnit declarations, NOT a real JUnit run. Three
independent mutated copies (ignore persisted identity, drop loaded history, remove timestamp ordering)
fail the actual scenario runner; production files not mutated. Backend build and2715tests pass,0fail/
skip. Existing real rules read test expanded with205equal-time fixtures, bounded200live query, exact
older-page boundary/no duplicates, cursor deletion and worker/stranger controls; syntax checked NOT RUN
locally. Existing send/rules checks remain intact; declaration/pins217executable+13gated Storage unchanged.
No new CI/deployed-provider/device evidence is inferred from older PR237 runs.

Remaining: actual Room/Android/Firestore/Compose/runtime lifecycle acceptance and offline reconnect/load
behavior; visible restoration/management of unconfirmed drafts (exact-text retry is durable, not an
automatic background outbox); deduplication after logout/cache purge is NOT promised. A crash after
confirmed intent cleanup but before UI draft acknowledgement has no durable UI receipt yet. Unsupported
legacy timestamps, history changes during paging and real query/index behavior remain explicit gates.
No payment flags, financial arithmetic, credentials or server authority were weakened. Quotes remain
Room-only in important production paths; payments/reconciliation, older-client rollout and privacy work
remain unfinished. FULL-007/FULL-013 provider contracts, FULL-018 advance-offset and FULL-047 retention
approval are external blockers, not permission to invent evidence or policy. No commit/push/deployment.
NOT READY. All403storyIDs and342historical objects preserved; no story promoted complete.

Final iteration28 evidence:253/253 sequential documentation-job guard invocations PASS, plus secret
scan, resource XML parsing and expanded rules-test syntax checks PASS. The first guard run252/253
correctly found the replaced ViewModel read method had no caller; removed that retired wrapper rather
than hiding it in an unreachable allowlist. Derived UI metrics now125Android test-source files,
969stringResource sites/980resource declarations/152composables; no baseline/assertion relaxed.
21pure Kotlin scenarios and10source-contract methods pass;3copied-source mutations are rejected.
Three actual Room regressions and the expanded Firestore paging assertions remain WRITTEN NOT RUN.
Backend build2715/2715pass0fail/skip. All403IDs preserved; only FULL-029 story object changed this turn;
342historical story objects unchanged. Of1154baseline files,1126remain byte-identical and28existing
files intentionally changed; the3preexisting tracked deletions are unchanged. Cumulative git diff
--check is NOT clean: five preexisting whitespace findings in AfricaTalkingService.kt:41,
MainScreen.kt:67, docs/DOCUMENT_MAP.md:38, functions/src/pricing.ts:336 and
verification/reports/VERIFICATION_04.md:1161 are recorded, not hidden or attributed to this slice.
No new Android/Room/Firestore execution or production acceptance claim. NOT READY.

## 2026-11-24 — iteration29 CI evidence and exact coverage-tolerance boundary

Published export slice as3f4f6e7; discovered PR238 was already merged by the repository owner, so
opened follow-up PR239 on the same branch. Push CI49793627625 passes including real282-handler
suite (expanded export paging/receipt assertions), rules, backend and docs. PR CI49793729024 also
passes handlers/rules/docs but its coverage-document comparator rejects80.21vs80.26: the intended
±0.05 boundary becomes0.05000000000001137 in binary subtraction. This is a comparator defect,
not an assertion that a partial export or test failure is acceptable. Scale only the floating-point
subtraction allowance to the operands for percentage claims; exact counts remain exact and the0.05
policy is unchanged. Thirteen pure selftest controls accept both exact boundaries and reject0.0501,
0.06, count drift and missing claims; selftest is now wired as a blocking documentation step.
Previous local253guards passed; new selftest makes254. No production code/fee/rule/retention flag
change in this correction. Updated head CI and Android still pending; overall NOT READY. PR239
is OPEN; no merge/deployment by this agent. Same75preexisting generated coverage deletions unstaged.

CI follow-up: the new comparator selftest raises the derived selftest count114->115; corrected
the onboarding count without changing its guard. Full documentation suite rerun before publication.

## 2026-11-24 — connected quote validation

FULL-021/022/023/024 remain IMPLEMENTING and NOT READY. Four new pure-core/source controls plus13
assembled callable cases pass, including exact retries, concurrent one-winner selection, hidden money
history and atomic rollback. Backend2758=2263core+503callable,0fail/skip. Current pure-core95.82/90.69/
95.53; entry54.76/68.44/60.40; whole80.36/86.12/87.67 line/branch/function. These are separate scopes,
not a claim of device acceptance. Six decoder JUnit cases and two new real-handler cases written;
new quote authority fields covered by existing create/update rules cases. Real284-handler suite,
rules and Android require changed-head CI. Local Android compile explicitly blocked by missing JDK.
Previous export head f901111 had green CI/Android; that does not validate this source.

### A2-A — FULL-038 worker training review request (2026-11-24)

The Android client sends an empty authenticated review request; the server derives the worker UID, requires
approved KYC, and idempotently records `IN_PROGRESS` / `PENDING_REVIEW`. Review queue and decision calls
require `verification.review`. A reviewer may request changes, but `APPROVE` fails closed until a trusted
course and attendance evidence source is configured. No path in this slice converts local module notes to
`COMPLETED` or activates a worker. The client caches server observations only for the current account;
module ticks remain local study notes.

Validation on the A2-A-only snapshot: Functions build passed; `npm test` passed 2,916/2,916
(2,314 pure-core + 602 callable); `npm run test:callables` passed 602/602; focused training/audit tests
passed 41/41; `npm run test:coverage` passed at 95.95/91.25/95.28 (line/branch/function) for pure-core.
Callable/index-only coverage was 58.21/67.58/64.69 and whole-code coverage was 82.29/86.28/88.77.
Android/Kotlin and Firestore-emulator tests are written but were not run locally; no operator, production,
or worker-activation acceptance is claimed.
