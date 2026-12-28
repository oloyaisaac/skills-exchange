# Partial Kotlin verification

This directory exists to answer one question without a working Android toolchain: **do the sources
actually compile, and does the logic actually behave as claimed?**

The full Gradle/AGP build has not run in this workspace: no Android SDK, `adb`, or emulator is available,
and the Gradle 9.5 wrapper distribution is not cached. An earlier wrapper download failed with TLS/EOF
errors. A Temurin JDK is now available, but it does not replace the Android SDK or AGP build. This partial
check does not make `:app:assembleDebug` impossible elsewhere; `.github/workflows/ci.yml` plus the note in
`docs/verification/ANDROID_BUILD_BLOCKED.md` describe the reproducible full-build path.

## What this proves

| Check | Evidence |
| --- | --- |
| Pure logic sources compile | Selected A3/A4 policy sources plus `IncapacityReportLogic.kt`, `SupportCheckLogic.kt`, `ActivationReasonLogic.kt`, and report/licensing logic compile with Kotlin 2.2.10 |
| Pure logic behaves correctly | 102 assertions **executed** (not merely compiled), including honest job-posting sync copy and GPS request-gate races/validation |
| Compose sheets are type-checked Kotlin | 15 selected UI/logic sources compile against hand-written API stubs; this is not the Android source set |
| The callable contracts are valid Kotlin | `CallableContracts.kt` compiles |
| The contract validator behaves correctly | 41 assertions executed against the real `payload()` function |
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
102 passed, 0 failed
41 passed, 0 failed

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
