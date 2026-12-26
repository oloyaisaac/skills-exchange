# Android build: verified on a real runner

**Status: BUILT AND TESTED — [run 48780723337](https://github.com/oloyaisaac/skills-exchange/actions/runs/48780723337) on `a49c346`, `success`; first green run [48778454236](https://github.com/oloyaisaac/skills-exchange/actions/runs/48778454236) on `2ae72cf`, `success`, 7m.**

The debug APK is built, not inferred. Everything below the historical section is the record of how that
was established and what each step actually proves.

## The run

| Item | Value |
| --- | --- |
| Commit tested | `a49c346` (HEAD of this branch); first pass on `2ae72cf03382e29f7c13e14b197f3dbce145cf90` |
| Workflow run | [48780723337](https://github.com/oloyaisaac/skills-exchange/actions/runs/48780723337) (push), green |
| Earlier green runs | [48778454236](https://github.com/oloyaisaac/skills-exchange/actions/runs/48778454236) and [48778465479](https://github.com/oloyaisaac/skills-exchange/actions/runs/48778465479) on `2ae72cf` |
| Result | `success`, 7 minutes |
| Artifacts | `debug-apk` (28 MB), `android-release-check` (5.7 MB), `android-test-reports`, `android-lint`, `android-coverage`, `room-schemas` |

Every step, in order, from the API's own step list:

| Step | Result |
| --- | --- |
| Set up JDK 21 (temurin) | success |
| Install Android SDK | success |
| Set up Gradle (wrapper `gradle-9.5.0`) | success |
| Generate throwaway signing key | success |
| **`Assemble release`** (R8 shrink, signed with the throwaway key) | success |
| Report shrink evidence / Publish size metrics / Upload release artefact | success |
| **`Compile debug Kotlin`** | success |
| **`Assemble debug APK`** (AAPT2 resource linking, manifest merge, D8 dexing) | success |
| Upload debug APK | success |
| Upload generated Room schemas | success |
| Cache + Pre-fetch the Robolectric runtime jar | success |
| **`Run JVM unit tests`** (928 tests across 72 classes) | success |
| **`Android Lint`** + **`Gate on lint errors`** | success |
| **`Unit-test coverage (JaCoCo)`** + `jacocoTestCoverageVerification` | success |
| Upload lint report / test reports / coverage report | success |

`Annotate Kotlin compile errors`, `Annotate AAPT2 and manifest errors` and `Annotate failed unit tests`
are `skipped`, which is the correct outcome: they only run on failure.

## What went wrong first, and why it counts

The build did not pass on the first attempt. It failed three times, and each failure was a real defect
that every local check had missed. They are recorded because the gap between "passes locally" and
"passes a compiler" is the whole point of this task.

| Run | Failure | Real cause |
| --- | --- | --- |
| [48775489559](https://github.com/oloyaisaac/skills-exchange/actions/runs/48775489559) | `compileDebugKotlin`, 10 errors | A scripted string edit inserted keys *after an opening tag* instead of after a closing one. The XML stayed well-formed, so every structural check passed, but AAPT2 emitted no id for `common_close`/`common_refresh` and five sheets failed with `Unresolved reference`. The same edit left a duplicated `@Composable`. |
| [48776594735](https://github.com/oloyaisaac/skills-exchange/actions/runs/48776594735) | `compileDebugKotlin`, 4 errors | `loadDisputesQueue()` called with no argument after it gained a required `purposeRef`; `AdminArbHeaderRow` had genuinely lost its `@Composable` when the duplicate was removed; `stringResource()` called inside `scope.launch {}`, which is not a composable context. |
| [48776605816](https://github.com/oloyaisaac/skills-exchange/actions/runs/48776605816) | `Run JVM unit tests`, 2 failures | Both were **wrong test expectations**: one asserted a sanitised reason that contradicted the server's own `sanitizeReason`, the other omitted a now-required field so it passed for the wrong reason. |

That last row is the one worth keeping. A test that has never been executed is not evidence. The local
harness asserted the correct escape behaviour while the JUnit copy asserted the prettier, wrong one, and
only a real runner compared them.

## What this does and does not prove

**Proves.** On `a49c346` (and identically on `2ae72cf`), the project compiles with Kotlin 2.2.10 and AGP 9.3.2 against SDK 37, AAPT2
links every resource in both locales, the manifest merges, D8 dexes, the debug APK packages and uploads,
R8 shrinks a release build, 928 JVM unit tests pass, lint passes with no errors, and coverage meets its
floor.

**Does not prove.** Nothing here ran on a physical device or an emulator. Robolectric is a JVM harness
that simulates Android; it is not a phone. Areas A and B still need device testing — see
`AGENT_STATE.md` for what remains, and note that a green CI run must not be read as device verification.

## The sandbox limit, for the record

## What was tried, and what happened

The directive was explicit: do not conclude compilation is impossible because one environment lacks a
JDK. Every avenue below was attempted before the status was set to BLOCKED.

| Attempt | Result |
| --- | --- |
| A JDK on the machine | None installed: no `java`, `javac`, `gradle` or `kotlinc` anywhere on disk |
| Debian/Ubuntu packages | `apt-get install default-jdk-headless` → *"Unable to locate package"*; `deb.debian.org` and `security.debian.org` do not resolve |
| A JRE from PyPI | **Succeeded.** `pip install --break-system-packages jdk4py` provides Temurin 25.0.5.1 — but it is **JRE-only**, with no `javac` |
| A JDK from PyPI | `jdk` is an empty 0.0.6 stub; `install-jdk` is only a downloader, and the hosts it downloads from are blocked |
| A JDK or Kotlin zip from GitHub Releases | `api.github.com` answers, but `release-assets.githubusercontent.com` is unreachable |
| Gradle | `services.gradle.org` and `plugins.gradle.org` unreachable; no distribution cached locally |
| AGP and androidx | `dl.google.com`, `maven.google.com`, `repo1.maven.org`, `repo.maven.apache.org`, `jitpack.io`, `storage.googleapis.com` all fail with `SSL_ERROR_SYSCALL` |
| A cached SDK or `android.jar` | `find /` for `android.jar`, `*.aar` and any `androidx` directory: nothing |
| Chaquopy stubs on PyPI | 64 packages, including material and kotlin-stdlib, but **none for Compose or Material3** |
| The Kotlin compiler | **Succeeded.** `npm install kotlin-compiler@2.2.10` — the exact version in `libs.versions.toml` |
| The Firestore emulator jar | `storage.googleapis.com` unreachable, so the emulator cannot run either |

The network here is allowlisted to `github.com`, `codeload.github.com`, `api.github.com`,
`registry.npmjs.org` and `pypi.org`. Every Android-relevant host is outside it.

**Conclusion:** a build needs AGP, the Android SDK and the androidx artifacts. All three live on hosts
that are unreachable, so `:app:assembleDebug` cannot run in this sandbox — regardless of JDK
availability. This is an infrastructure limit, established by the results above, not an assumption.

## What was achieved instead

Rather than report the limit and stop, as much of the compile as the allowed registries permit was
actually performed. See `verification/kotlin-check/`:

- **Kotlin 2.2.10** (matching the project) compiles `IncapacityReportLogic.kt` and
  `SupportCheckLogic.kt` clean, and **executes 27 assertions** against the real functions.
- The same compiler type-checks `WorkerIncapacitySheet.kt`, `IncapacityDeskSheet.kt` and
  `SupportImpersonationSheet.kt` against hand-written stubs shaped like the Compose API.
- `CallableContracts.kt` compiles and **29 assertions execute** against the real `payload()` validator.
- The `R` class used in those checks is **generated from `res/values/strings.xml` every run**, so a
  `stringResource` key that does not exist is a compile error. That is how 911 keys were confirmed.

That is genuinely useful evidence. It is also explicitly **not** an Android build, and it is not
counted as one.

## The workflow was verified, and it works

`.github/workflows/android.yml` is not untested infrastructure. A completed run on this branch —
[run 48755885937](https://github.com/oloyaisaac/skills-exchange/actions/runs/48755885937), `success`,
5m 38s — executed all of:

| Step | Result |
| --- | --- |
| Set up JDK 21 (temurin) | success |
| Install Android SDK from `dl.google.com` | success |
| Set up Gradle, wrapper `gradle-9.5.0` | success |
| `:app:compileDebugKotlin` | success |
| `:app:testDebugUnitTest` (Robolectric + JUnit) | success |
| `:app:lintDebug` + gate | success |
| `:app:jacocoTestReport :app:jacocoTestCoverageVerification` | success |

**What that proves, and what it does not.** The tree at that run (`8f92c411`) has a byte-identical tree
to this branch's base commit `16640b8` — verified with `git rev-parse 8f92c411^{tree}` versus
`git rev-parse 16640b8^{tree}`, both `e1262289`. So the environment, the SDK install, the wrapper, the
dependency resolution and the compiler all work on the code this work started from.

It does **not** prove that the newer commits compile. Those runs predate `ebd98f7`, `82dcc57`, `7682355`
and `18675dc`, and nothing here has been pushed. Until a run of the current branch completes, the honest
statement is: *the pipeline works; the new code has not been through it.*

### What changed in the workflow, and why

`compileDebugKotlin` type-checks Kotlin sources and stops. AAPT2 resource linking, the manifest merge and
D8 dexing all sit downstream of it, and each can fail on a change that compiles cleanly — so a green
compile is not a green build. `:app:assembleDebug` and an AAPT/manifest error annotator were added
specifically so the debug APK is *built* rather than inferred, with the APK uploaded as an artifact.

## The reproducible path

`.github/workflows/android.yml` runs on a GitHub runner, where all of the hosts above are reachable.
It sets up JDK 21, installs the Android SDK, and runs:

```
./gradlew :app:assembleDebug --stacktrace --no-daemon
```

which exercises everything this sandbox cannot: AAPT2 resource linking, the manifest merge, D8 dexing
and APK packaging. The job also runs `compileDebugKotlin`, `testDebugUnitTest` (including the JVM
tests for Areas A and B), `lintDebug`, coverage verification and `assembleRelease` for R8.

To reproduce locally on any machine with internet access:

```bash
git clone <repo> && cd skills-exchange
export JAVA_HOME=$(/usr/libexec/java_home -v 21 2>/dev/null || echo /usr/lib/jvm/java-21-openjdk-amd64)
export ANDROID_HOME="$HOME/Android/Sdk"        # or set sdk.dir in local.properties
./gradlew --no-daemon :app:assembleDebug
./gradlew --no-daemon :app:testDebugUnitTest --tests '*Incapacity*' --tests '*SupportCheck*'
```

## What this means for Areas A and B

The **compile and package** half is now done and proven: their sheets compile, the APK links and builds,
and their unit tests run and pass on a real runner.

They are still **not** marked complete, and the reason has narrowed to exactly one thing: **no physical
device has run them.** Everything they do — reporting a worker as incapacitated and seeing the job pause,
the payment freeze, escrow release, report retrieval and withdrawal, the admin queue, the support-number
check, the impersonation flow — is behaviour on a phone, and a JVM unit test cannot confirm it. Robolectric
simulates the framework; it does not simulate a handset, a network, or a person tapping a button twice.

So the honest split is:

| Dimension | Status |
| --- | --- |
| Kotlin compilation | **PASSED** on `2ae72cf` |
| Resource linking, manifest merge, D8, APK packaging | **PASSED** on `2ae72cf` |
| JVM unit tests (928) | **PASSED** on `2ae72cf` |
| Lint, coverage floor | **PASSED** on `2ae72cf` |
| Physical-device behaviour | **NOT DONE** — needs a device or emulator session |

The device run is the remaining blocker for Areas A and B, and it is external: it needs hardware this
environment does not have. It is recorded as open in `AGENT_STATE.md` rather than quietly dropped.
