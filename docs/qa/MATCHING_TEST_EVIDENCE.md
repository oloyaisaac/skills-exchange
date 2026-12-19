# Matching test evidence: what ran, what did not

MATCH-015. Every row below is produced by

```
node scripts/report_match_test_evidence.mjs
```

which runs each suite it can, reads the counts from the suite's own files, and prints `NO` for
anything this environment cannot execute. It never reports an unexecuted suite as passing, and it has
a `--selftest` so that a reporter which stopped detecting anything would fail its own check.

## The suites

| Suite | Tests | Executable here | Where it runs |
|---|---|---|---|
| Backend unit (pure TypeScript cores) | 594 | **yes** | local + CI (`Backend build and tests`) |
| Backend handlers (Firestore emulator) | 83 | no | CI (`Backend handler tests`) |
| Firestore rules (emulator) | 95 | no | CI (`Firestore rules tests`) |
| Android JVM unit tests (Robolectric) | 712 | no | CI (`android.yml`, `Compile and unit tests`) |
| Android instrumented tests | 1 | no | **nothing runs it** |

Declared across the repository: **1,485**. Executable in this environment: **594**. Unexecuted here:
**891**, named above and never counted as passing.

## Why 891 are not executable here

This environment has **no JDK**. The emulator suites need one (the Firestore emulator is a Java
process), and Gradle cannot start without it. There is also no Firebase CLI and no Android SDK.

That is a property of the sandbox, not of the tests. The two emulator suites **have** run — they ran
on CI for every merged story in this phase (see the `Backend handler tests (Firestore emulator)` and
`Firestore rules tests (emulator)` checks on pull requests #108–#112). Their results are CI evidence,
quoted here as CI evidence, and not re-asserted as if this session observed them.

## The instrumented test is unexecuted everywhere, and that is a finding

`ExampleInstrumentedTest.kt` is a template test. No workflow invokes `connectedDebugAndroidTest`, so
it has never run and cannot pass or fail. It is listed as **unexecuted in every environment**, which
is the honest state; it is not counted as coverage anywhere.

## Concurrency (criterion 3)

Five tests claim a race, each asserted by `scripts/check_concurrency_coverage.mjs` to issue more than
one in-flight call *and* assert the aggregate outcome:

| Test | What it pins |
|---|---|
| `two workers accepting at the same moment produce exactly one winner` | atomic dispatch (MATCH-008) |
| `concurrent confirmation results apply at most once to the same snapshot` | idempotent MoMo confirmation |
| `concurrent collection reservations serialize on the job and preserve one record` | one collection record per job |
| `concurrent duplicate ratings cannot inflate the aggregate` | rating aggregate inflation |
| `concurrent wrong PINs cannot outrun the attempt limit` | PIN lockout under parallel guesses |

Four of these run in the emulator suite (CI only); none claims to have run here.

The guard exists because a test *named* `concurrent` can await each call in turn and still pass —
the shape of a race test that cannot fail. It fails such a test, and its self-test proves it: an
awaited loop is flagged, a real `Promise.all` race is accepted. Applying the guard to the existing
suite found that the acceptance race was named "at the same moment", which a narrower word list had
missed entirely — the most important race in the codebase was outside the check.

## What this document does not claim

- It does not claim coverage of the matching brief. It claims that the tests which exist are
  **registered**, that their counts are **pinned** in `ci.yml` and `TEST_STRATEGY.md`, and that the
  races named above are real races.
- It does not claim the Android suite passes. It has run in CI on merged pull requests; this session
  has not seen it run, and a Kotlin compile failure would surface there, not here.
- It does not claim the instrumented test is coverage. It is a template and it is unexecuted.
