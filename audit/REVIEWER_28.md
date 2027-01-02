# REVIEWER 28 — Testing and Quality Assurance

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `75234ee`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** whether the test suite is what it says it is — that every test file runs, that the quoted
counts are true, that a green build means something, and that the audit's own evidence claims hold.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `app/src/test` (85 files, 679 `@Test`) | the Android suite |
| `.github/workflows/android.yml` | how the suite is executed |
| `app/build.gradle.kts` | source sets, `testOptions`, the coverage floor |
| `docs/qa/TEST_STRATEGY.md` | every quoted count |
| `docs/traceability.md` | the requirement matrix and its stated gaps |
| `scripts/check_test_registration.mjs` | the "a test nothing runs is not a test" guard |
| `scripts/check_onboarding_docs.mjs` | the guard-count guard |

---

## 2. F-28.1 — the quoted Android test-file count was stale, and nothing was watching it (LOW)

`TEST_STRATEGY.md` said:

```
| Android JVM + Robolectric + Compose | `app/src/test` (80 files) | … |
```

`app/src/test` holds **85**. Five files had been added since the sentence was written.

This is a low-severity finding with an unusually clear cause: the number reads like *description*
rather than like a *claim*, so nobody re-derived it. But a reader uses it to judge how much of the
app the suite covers, and an understated count is a wrong answer to a fair question — the same class
of defect as R22's index file, in prose instead of JSON.

**Fixed** — the count now reads 85 — and, more importantly, **made self-maintaining**:
`check_onboarding_docs.mjs` already derived the *guard* count from `scripts/` rather than trusting the
document. It now derives the Android test-file count from `app/src/test` the same way, with
`--selftest` cases for a correct count, a stale count, and a removed count. Proven against the real
file: restoring `(80 files)` makes the check fail with
`TEST_STRATEGY.md says 80 Android test files, app/src/test has 85`.

While extending it I also corrected its own success message, which claimed it verified "the quoted
guard count" and would now have been silent about the second count it checks.

---

## 3. Every other quoted count checked out

This is the first area in the audit where the numbers in the documentation were true as written, so
it is worth being specific about what was verified rather than implying it:

| Claim | Checked | Result |
| --- | --- | --- |
| `AccessibilitySemanticsTest` = **8** | `grep -c '@Test'` | 8 ✓ |
| `ContrastTest` = **4** | `grep -c '@Test'` | 4 ✓ |
| `PendingActionDrainTest` = **9** | `grep -c '@Test'` | 9 ✓ (updated by R24) |
| Rules **76**, handlers **50**, backend unit **405** | `check_suite_counts.mjs` | all match ✓ |
| 41 guards (22 with `--selftest`) | `check_onboarding_docs.mjs` | matches ✓ |
| 185 stories, one vocabulary, 27 areas | `check_story_status.mjs` | matches ✓ |
| 49 requirements, "2 without an automated test" | `check_traceability.mjs` | matches, and the two are named ✓ |

---

## 4. What is genuinely well built — this is the strongest area of the audit

**Nothing is skipped.** `grep '@Ignore|@Disabled'` over the whole suite: zero. There is no
disabled test holding a known failure in place.

**Nothing is assertion-free.** I parsed every `@Test` body looking for at least one assertion. One
test has none — `GreetingScreenshotTest.greeting_screenshot` — and it is *supposed* to: its assertion
is a `captureRoboImage` call that produces a screenshot. Correct by design, not a silent pass.

**Nothing is filtered out of the run.** `unitTests { }` sets `isIncludeAndroidResources` and
`isReturnDefaultValues` and nothing else — no `exclude`, no filter. `./gradlew :app:testDebugUnitTest`
runs all 679 tests across 30 plain-JUnit and 55 Robolectric/Compose classes. Failures are annotated
into the PR from the JUnit XML, so a red build names the test rather than the job.

**The "test nothing runs is not a test" problem is solved, on the backend side, thoroughly.**
`check_test_registration.mjs` proves that every `functions/test/*.mjs` is matched by exactly one npm
script, that `test:coverage` runs the same file set as `test`, and that CI invokes all three commands.
That is the exact failure mode (a `*.test.mjs` whose glob nobody updated) caught mechanically.

**Coverage is a floor with a stated purpose.** The JaCoCo rule is `LINE ≥ 0.20` and the comment says
why: *"A floor, not a target: it catches a collapse (a suite that stops running, a module that stops
being exercised), and sits below today's measured value so ordinary refactoring stays green."* That
is a defensible 20%, and it is wired into `android.yml` rather than defined and ignored.

**The traceability matrix states its own gaps.** It claims no requirement is *verified*, distinguishes
"the code and test source exist" from "the test passed", and names the two requirements with no test.
An audit artefact that says what it does not prove is worth more than one that says everything is
covered.

---

## 5. Recorded, not fixed

- **`docs/traceability.md` note 2 ("Android tests … cannot run in this environment") is about this
  sandbox, not CI.** In CI all 679 run. The note is accurate where it is written and would mislead
  anyone reading it as a product statement; I have left it, because it correctly describes the
  constraint the document was authored under.
- **`app/src/androidTest` holds 1 template test and runs nowhere.** Stated in `TEST_STRATEGY.md` §7
  as a known gap. REM-064 (an executable Android suite) remains the gating task.
- **679 tests against a 20% line floor** means the suite is broad but not deep by coverage. The area
  reviews have found real defects that a coverage number would never have caught — F-22.1 (an index
  file), F-23.1 (a constructor default), F-25.1 (catch ordering) all sit at 100% coverage of their
  own lines. That is an argument for the guards this audit has been adding, not for a higher floor.

---

## 6. Evidence block

| Claim | Evidence |
| --- | --- |
| The count was stale | `TEST_STRATEGY.md` said 80, `find app/src/test -name '*.kt'` → 85 |
| Nothing was watching it | the guard derived the guard count, not this one |
| The extension catches it | restoring `(80 files)` → `check_onboarding_docs` exits 1 |
| No test is skipped | `grep '@Ignore|@Disabled'` → none |
| The one assertion-free test is a screenshot | `captureRoboImage` in `GreetingScreenshotTest` |
| All tests run unfiltered | `testOptions.unitTests` sets no filter; `android.yml:108` runs the task |
| The coverage floor is enforced | `jacocoTestCoverageVerification` invoked at `android.yml:140` |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Files examined with line numbers
- [x] Checked the counts rather than the prose about the counts
- [x] Distinguished a real gap from a screenshot test that looks like one
- [x] Made the fix mechanical instead of correcting the number by hand
- [x] Verified the traceability claims before citing them
- [x] Said plainly that this area is strong, with the evidence for it

**REPORT VERIFIED.** Reviewer 29 (Build, Release and Deployment) is next and has not begun.
