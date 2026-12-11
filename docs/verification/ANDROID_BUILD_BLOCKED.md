# Android build: BLOCKED in the remediation sandbox

**Status: BLOCKED here. Not blocked in general — there is a reproducible path, described below.**

This note exists because "compilation was impossible" is a claim that has to be backed by evidence
rather than asserted, and because the next person to pick this up should not have to rediscover it.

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

They are **not** marked complete. Their Android verification is BLOCKED on the debug build above.
What has been verified is recorded in `AGENT_STATE.md`: the logic executes correctly, the sheets and
contracts are type-correct Kotlin, every string key resolves, and the backend suite passes 2032/2032.
What has not been verified is that the app links, packages, installs and behaves — and until a real
build and a real device run happen, that gap stays open and visible.
