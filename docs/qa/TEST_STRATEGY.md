# Test strategy and release gates

**Owner:** QA lead · **Updated:** 2026-11-24 (MSG-011..017) · **Status:** gates exist and run in CI; gaps are listed in §7

This is the test plan the reviewer asked for: what is executed, where, with which command, what it
proves, and what would have to be true before a release could be called verified. Every number here
was produced by running the command in this document; where a number cannot be measured in the
remediation sandbox it is marked **UNVERIFIED** rather than estimated.

## 1. What runs, and where

| Layer | Suite | Command | Count | Runs in | Blocking |
|---|---|---|---|---|---|
| Backend units (pure TypeScript cores) | `functions/test/*.test.mjs` | `npm run test:cov` / part of `npm test` | **2208** | local + CI; the `npm test` suite pins 2640 including the 432 callables | yes |
| Backend coverage floor | same 131 pure-core files | `npm run test:coverage` | **2208** | CI, same job; thresholds 90/80/90 | yes |
| Backend callables (guarantor reuse, review queue, safety metrics, retention sweep) | `functions/test/callables/*.test.mjs` | `npm run test:callables` | **432** | local + CI; count pinned to 432 | yes |
| Callable handlers | `functions/test/handlers.emulator.mjs` + `functions/test/handlers/*.emulator.mjs` | `npm run test:handlers` under `firebase emulators:exec --only firestore` | **274** | CI (`Backend handler tests`), count pinned to 274 in CI; latest eight FULL-037/038/040/055 cases written/unrun locally | yes |
| Firestore rules (emulator) | `rules-test/firestore.rules.test.mjs` | `npm --prefix rules-test test` under the emulator | **216** (203 executable + 13 gated Storage; latest9 FULL-037/039/040 cases unrun locally) | **YES — CI run 48855966614 at `4fdcb70`** ran the whole suite green, and un-gating it (run 48860487842) produced `pass 174 / fail 13 / skipped 0`, which proves all 174 Firestore assertions execute. The 175th is the must-succeed regression test for the jobs-update evaluation error (run 48865474301). The 181st-182nd are GAP-009: a job the content moderator marked REFUSED, and one merely hidden, are both refused a quote while the SAME request against an ordinary open job is accepted in the same test — without that control, a rule that denied every quote would pass. The 176th-180th are SEC-003's denial-assertion self-test, which needs no emulator: it proves a "denied" assertion can distinguish a rule denial from `storage/unknown`, the error the gated Storage tests would otherwise report as a PASS. | **YES** |
| Auth emulator (OTP → real UID) | `rules-test/rem022.auth.mjs` | `npm --prefix rules-test run test:auth` (starts its own Auth emulator; Node-only, no JVM) | **3** | CI (`Auth emulator`), count pinned to 3 in CI | yes |
| Storage rules — structure | `rules-test/storage.rules.check.mjs` | `node rules-test/storage.rules.check.mjs` | static | CI (same job) | yes |
| Storage rules — **execution** | `rules-test/storage.rules.test.mjs` | gated behind `SKIP_STORAGE_RULES_TESTS=0` | **13** | **NO — 13/13 fail with `storage/unknown`.** Re-measured this milestone (run 48860487842): uploads are refused by the emulator before any rule is consulted, so REM-014's two acceptance criteria remain unverified. | **NO** |
| Android JVM + Robolectric + Compose | `app/src/test` (121 files) | `./gradlew :app:testDebugUnitTest` | measured per run (no pinned count) | CI (`Compile and unit tests`) | yes — **but not for the GAP-006 Kotlin**, see below |
| Android coverage | `:app:jacocoTestReport` / `:app:jacocoTestCoverageVerification` | `./gradlew :app:jacocoTestReport :app:jacocoTestCoverageVerification` | measured per run | CI, uploaded as `android-coverage` | yes (floor) |
| Accessibility semantics | `app/src/test/java/com/example/ui/AccessibilitySemanticsTest.kt` | part of the Android unit suite | **8** | CI (`Compile and unit tests`) | yes |
| Colour contrast (WCAG maths, no rendering) | `app/src/test/java/com/example/ui/theme/ContrastTest.kt` | part of the Android unit suite | **4** | CI, same job | yes |
| Offline queue drain | `app/src/test/java/com/example/data/PendingActionDrainTest.kt` | part of the Android unit suite | **9** | CI, same job, after two rounds of failures it caught | yes |
| Provider retry rule | `functions/test/providerRetry.test.mjs` | `cd functions && npm test` | **7** | CI (`Backend build and tests`) | yes |
| Supply chain: SBOM, licences, hygiene | `scripts/report_dependencies.mjs`, `scripts/check_repo_hygiene.mjs` | `node scripts/report_dependencies.mjs`, from the installed tree | **238** production components | CI (`Supply chain`), SBOM uploaded as an artefact | yes |
| Android Lint | `./gradlew :app:lintDebug` | `node scripts/check_lint_report.mjs` reads the XML | 120 issues, 1 allowlisted rule | CI (`Compile and unit tests`); first run found 54 `NewApi` errors | yes (Error/Fatal) |
| Dependency advisories | `npm audit --audit-level=high` | in `functions` and `supply-chain` jobs | 0 high / 0 critical (28 moderate recorded) | CI | yes |
| Release build (R8 + shrink) | `.github/workflows/android.yml` `release-build` | `./gradlew :app:assembleRelease` | not a test — a gate | CI, run 44799912835: APK 6.3 MB, mapping 679,287 lines | yes |
| Story status and coverage | `scripts/check_story_status.mjs`, `scripts/check_story_coverage.mjs` | part of the documentation job | 185 stories, one vocabulary, 27 areas | CI (`Documentation checks`) | yes |
| Money representation | `scripts/check_money_representation.mjs` | part of the documentation job | newest exported Room schema | CI (`Documentation checks`) | yes |
| Onboarding docs | `scripts/check_onboarding_docs.mjs` | part of the documentation job | 3 documents | CI | yes |
| Documentation and static guarantees | `scripts/check_*.mjs`, `scripts/secret_scan.mjs` | see `docs/DOCUMENT_MAP.md` | 150 guards (114 with `--selftest`) | CI (`Documentation checks`, `Supply chain`, `Secret scan`) | yes |
| Instrumented (device) tests | `app/src/androidTest` | — | 1 template | nowhere | **no** — see §7 |

The supply-chain count reads **238** from a clean `functions/` install (MIT 177, Apache-2.0 35,
BSD-3-Clause 12, ISC 11, 0BSD 1, BSD-2-Clause 1). This table said 234 until the post-merge remediation
re-measured it; 238 is what both `main` (`c176fae`) and the remediation branch produce, so the figure
had drifted from the lockfile rather than from any code change. Note that a sandbox with a stray
`firebase-tools` reports 640 components and fails on an unlicensed `fuzzy@0.1.3` — the count is only
meaningful from a clean install.

The backend suite count is asserted nowhere by hand: `npm test` discovers `test/*.test.mjs`, and
`scripts/check_test_registration.mjs` fails the build if a file in `functions/test/` is run by no
script, if `test:coverage` covers a different set from `test`, or if CI stops invoking any of the
three commands. Its `--selftest` proves the guard can fail.

## 2. Release gates

A gate is a command that fails the pull request. The following are blocking today:

1. `functions`: install, `tsc` build, `npm test` (2640 = 2208 pure-core + 432 callable), the same suite
   repeated three times with an identical pass count, `npm run test:coverage` against the floors in §3
   (2208 pure-core tests only), and `npm run test:callables` (432, pinned) as its own gate.
2. `functions-handlers`: the 274 handler tests on the Firestore emulator; the step asserts
   `# pass 274` and `# fail 0`, so a suite that silently runs nothing fails instead of passing.
3. `rules`: configured target is 216 emulator tests (203 executed when this gate runs, 13 gated; latest9 FULL-037/039/040 cases unrun locally) asserted `# tests 216`, `# pass 203` and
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
with `node scripts/report_coverage_transparency.mjs`. Measured on 2026-11-24 (Node 22.22.3):

| | Measurement | Tests | Line | Branch | Function | Enforced? |
|---|---|---|---|---|---|---|
| **A** | **Pure-core gate** — `test/*.test.mjs` over `lib/**/*.js` | 2208 | **96.68 %** | 90.46 % | 96.48 % | **yes, 90/80/90** |
| **B** | **Callable suite** — `test/callables/*.test.mjs` | 432 | `index.js` alone: 51.48 % | 65.85 % | 55.34 % | count-pinned, not coverage-gated |
| **C** | **Emulator integration** — handler + SOS tests | 274 + 6 | **not collected** | — | — | count-pinned |
| **D** | **Whole codebase** — unit and callable suites over `lib/**/*.js` | 2640 | **78.98 %** | 85.97 % | 86.18 % | **no floor; reported only** |

**A is the gate**, and it describes the pure cores, not the backend. At measurement it covers 119 of
125 compiled modules. `lib/index.js` is **not** among them: it is {INDEX} of {TOTAL} compiled lines
(**{PERCENT} %** of the artifact), loaded by the callable and emulator suites; its callable-suite
measurement is above. A line is a run of characters ended by `\n` plus any final unterminated run —
`tsc` writes every compiled file without a trailing newline, so `wc -l` undercounts each module by
one. See `scripts/lib/compiled_lines.mjs`; `report_coverage_transparency.mjs --check-docs` enforces the
split and the figures in gap 2 below. Read A as pure-core coverage, never as backend-wide coverage.

Among the modules outside A are `index.ts` (entry point), `collectionReservation.ts`,
`confirmationSuccess.ts` and `confirmationUpdate.ts`; the last three are exercised by the emulator
suite (`reserveCollectionTransaction` 5 call sites, `commitSuccessfulConfirmation` 4,
`confirmationRevision` 4, `updateConfirmationIfUnchanged` 6), which collects **no** coverage and makes
no coverage claim. The other 75 compiled modules — including the `matching/` and `messaging/`
directories — are all inside A, so the SMS send path, the delivery-tracking fold, the alert routing
and the dispatch window logic are all measured by the gate rather than merely run.

The lowest modules inside A are `messaging/service.js` (69.31 % lines), `escrowRelease.js` (87.50 %)
and `disputeWorkflow.js` (91.76 %); the provider-response branches that need a sandbox account are why
the floor is a floor and not a target. `messaging/service.js` is the lowest because the UgaText send
path's failure branches — a rejected send, a retry that gives up, a webhook for an unknown id — are
only reachable with a provider that answers, so the suite asserts the fail-closed side of each.
Thresholds are unchanged at **90 / 80 / 90** and no `--test-coverage-exclude` exists.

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
  assertion — `# pass 98` today, `# pass 19` at the time — is what made the failure visible instead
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
2. **`lib/index.js` is the largest unmeasured surface.** It is {INDEX} of {TOTAL} compiled lines
   ({PERCENT} %) and sits at 51.48 % lines, which is why the whole-codebase figure is 78.98 % against a
   96.68 % pure-core gate. The 274 handler tests and 432 callable tests exercise the safety and money
   callables; of the 124 `onCall` exports in `index.ts`, roughly 30 are not executed by any automated
   test. (Figures remeasured in continuation iteration14 after PR #234 by running all three coverage scopes with
   --experimental-test-coverage; prior PR #234 figures agreed with its CI annotation; the iteration7 code is locally verified only. The
   previous text quoted 33.19 / 74.03 / 97.66 / 98 / 85 / 55 and every one of them had gone stale;
   `report_coverage_transparency --check-docs` now reads this paragraph and refuses it when a figure
   disagrees with the tree, so the next drift is a red build rather than a wrong document.) The pure
   decisions behind them are, which is why this is second rather than first.

   **The CI runner and a developer machine do not agree, and this is unresolved.** At one commit CI
   measured 96.97 % pure-core where a developer machine measured 97.00 %, with an identical denominator —
   about seven lines. Part of it is run-to-run nondeterminism rather than an environment difference: the
   whole-codebase figure moved between two CI runs (75.84, then 75.86) with no document change in between.
   Locally 97.00 % was stable over five runs, including serialised ones, so it did not reproduce here.
   Until the cause is found, read any figure here as ±0.05, which is the tolerance
   `report_coverage_transparency --check-docs` applies to a percentage (every COUNT stays exact) — and do
   not clear a red coverage-doc step by copying a number from the machine in front of you, which is what
   turned this step red twice.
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
| "173 tests" (backend) | `README.md` | 310 at the time of this round | README no longer states a count; it names the command |
| "355 tests" (Android) | `README.md` | 478 at R11, 489 after the R12 suites, 494 after R13 | same |
| "The Android job is intentionally absent until REM-001…" | `ci.yml` header | the Android job has existed since R01 | header rewritten |
| "The rules job arrives with REM-019" | `ci.yml` header | arrived in R07 | header rewritten |
| Build logs and APKs in the repository root used as evidence | root `*.log`, `*.apk`, `diag-*.txt`, `ui-*.xml` | described commits that no longer exist; two 32 MB APKs | removed in R11; the README says where evidence actually comes from |
| "Only one placeholder instrumented test" / "no Compose tests" | the review (`REVIEW_11.md`) | seven Compose tests exist since R02 | recorded as closed by R02, not re-implemented |

## 9. What has never been executed

Said once, plainly: no test in this repository has run against a deployed Firebase project, a real
handset, a Mobile Money sandbox, an SMS gateway or a Maps billing account. Every claim about those
paths is **UNVERIFIED**, and the suites are built so that the fail-closed branch is what they assert.

### GAP-006 Android changes are UNVERIFIED, and this is the exact gap

The Android console work (capability model, parser, view-model plumbing, drawer and sheet gating) has never
been compiled by any toolchain. Stated as a fact about this milestone, not a caveat:

| Question | Answer |
| --- | --- |
| Does it compile? | **Unknown.** No Android SDK and no Gradle distribution exist in the authoring sandbox. |
| Why not? | `gradle-wrapper.properties` points at `gradle-9.5.0-bin.zip`; `services.gradle.org` is unreachable (`SSL_ERROR_SYSCALL`). No SDK, no `sdkmanager`, no `~/.gradle/dists` cache. |
| What WAS done? | Every edited file brace/paren-balanced by script; `check_viewmodel_functions_are_called.mjs` and the resource guards pass; 28 new JVM tests written (`AdminAccessParserTest`). |
| What would prove it? | The two `Android build` jobs on a commit that contains these files: `Compile and unit tests` (runs `:app:testDebugUnitTest` and lint) and `Release build (R8 + shrink)`. |
| Why hasn't CI proven it? | `Android build` last ran green at `836b5599`, which predates the GAP-006 Kotlin. The commits carrying it are local; pushing is outside this milestone's authority. |
| Exact remaining requirement | Push the branch and confirm `Android build` is green at the resulting SHA, then read `# pass` from the JVM run. Until then this row is **VERIFICATION_PENDING**, not DONE. |

Nothing in this milestone's Android section should be described as tested, built, or linted.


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
