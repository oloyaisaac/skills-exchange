# Partial Kotlin verification

This directory exists to answer one question without a working Android toolchain: **do the sources
actually compile, and does the logic actually behave as claimed?**

In this environment the full Gradle/AGP build cannot run. `dl.google.com`, `maven.google.com`,
`repo.maven.apache.org`, `repo1.maven.org`, `plugins.gradle.org` and `services.gradle.org` are all
unreachable, so AGP and every androidx artifact are unobtainable. That makes `:app:assembleDebug`
impossible **here** — it is not impossible in general, and `.github/workflows/ci.yml` plus the note in
`docs/verification/ANDROID_BUILD_BLOCKED.md` describe the reproducible path that can build it.

## What this proves

| Check | Evidence |
| --- | --- |
| The logic files are valid Kotlin | `IncapacityReportLogic.kt`, `SupportCheckLogic.kt` compile with Kotlin 2.2.10 |
| The logic behaves correctly | 27 assertions **executed** (not merely compiled) against the real functions |
| The sheets are type-correct Kotlin | `WorkerIncapacitySheet.kt`, `IncapacityDeskSheet.kt`, `SupportImpersonationSheet.kt` compile against API stubs |
| The callable contracts are valid Kotlin | `CallableContracts.kt` compiles |
| The contract validator behaves correctly | 29 assertions executed against the real `payload()` function |
| Every `R.string` key exists | the `R` stub is **generated from `res/values/strings.xml`** each run, so a missing key is a compile error |

## What this does NOT prove

**Third-party SDK types.** The stubs model Compose, not Firebase. A wrong Firebase import compiles
here and fails `assembleDebug`, and that is not hypothetical: `FirebaseService` imported
`com.google.firebase.firestore.Timestamp`, which is not KGP-visible in the firebase-firestore
artifact this build resolves (the correct type is `com.google.firebase.Timestamp`, which the same
file already uses elsewhere). Every guard in this repository passed; the Android job failed at the
import line. If you touch a `com.google.*` type, treat CI's `Compile debug Kotlin` step as the only
authority -- not this directory.

- **No Android build.** AAPT2 resource linking, the manifest merge, D8/R8, the Compose compiler plugin
  and the Gradle dependency graph never run. A clean result here is not `:app:assembleDebug`.
- **Stubs are not androidx.** They are hand-written declarations shaped like the real API. A stub that
  is *wrong* about a signature would accept code that androidx would reject. They have been hardened
  against the real call sites in these files, which is the limit of the claim.
- **No JUnit.** JUnit is not obtainable here (the npm `junit` package contains no jars, and Maven is
  blocked). The runner is a `main()` that evaluates the same assertions as the JVM test files. It is
  literal assertions, labelled as such, not a JUnit run.
- **No device behaviour.** Nothing runs on Android, so layout, rendering, lifecycle and platform
  integration are untested.

The Android verification for these areas therefore stays **BLOCKED** until a real build runs.

## Running it

```bash
export PATH=<a JRE>/bin:$PATH      # e.g. pip install --break-system-packages jdk4py
./verification/kotlin-check/run.sh
```

The script installs `kotlin-compiler@2.2.10` from npm on first run (it matches `libs.versions.toml`)
into `$WORK`, which defaults to `/tmp/skills-exchange-kotlin-check`. Nothing is downloaded into the
repository, and the compiler is not committed.

Expected tail:

```
27 passed, 0 failed
29 passed, 0 failed

== PASSED: sheets type-check; logic and contract assertions executed.
```

## Why the stubs live here and not in the app

They are in `stub/`, not `app/src/`, so they cannot be mistaken for production code or accidentally
linked into a build. `run.sh` compiles them into a throwaway output directory that exists only for the
duration of the check.

`stub/R.kt` is **generated**, not checked in.

## Chat send acknowledgement (FULL-029)

`run-chat-tests.sh` compiles the real `ChatSendCoordinator.kt`, `ChatIntentStore.kt` and `ChatHistory.kt`, and runs the **same 25 pure
scenarios** as `ChatSendCoordinatorTest` and `ChatHistoryTest`. It needs a JRE and npm's Kotlin compiler installation:

```bash
python3 -m pip install --target /tmp/chat-jre jdk4py
npm install --prefix /tmp/chat-kotlin kotlin-compiler@2.2.10
PATH=/tmp/chat-jre/jdk4py/java-runtime/bin:$PATH \
  KC=/tmp/chat-kotlin/node_modules/kotlin-compiler \
  bash verification/kotlin-check/run-chat-tests.sh
```

The compiler package supplies the standalone coroutines runtime. Downloads and compiled output stay
outside the repository. This checks retry identity, explicit recovery reads/retries, acknowledgements, timeouts, cancellation,
concurrent calls and account isolation. **It does not compile the Firebase adapter, Compose UI or
Android app, run JUnit, or execute Firestore transactions/rules.** Those remain real CI/device gates;
passing this runner is not chat readiness. The Room adapter is NOT compiled by this runner.
Production explicitly persists retry identity in Room; the pure persistence scenarios substitute the
store port, not a database. The app now presents a bounded conversation-scoped card for an unconfirmed
send and requires an explicit same-identity retry; it is not a general draft manager or background
outbox, and deduplication after logout/cache purge is not guaranteed. The Room/Compose regressions
require the real Android JUnit suite.
