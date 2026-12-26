# VERIFICATION_05 — REM-059 / REM-025 / REM-053 / REM-009 / REM-066 / REM-032

**Date:** 2026-11-24.
**Branch:** `arena/15535ed2-skills-exchange`.
**Scope:** the six rows the previous pass had recorded as "blocked on something outside the repository",
re-measured and, where the code could be written here, written.

This file is deliberately structured so that every claim has a command under it. A reader who doubts a
number can run the command rather than trusting the sentence — which is the property REM-066 asks for.

The distinction this document keeps making, because the programme keeps blurring it:

| Term | Means | Verifiable here |
|---|---|---|
| **implemented** | the code exists, is wired to a caller, and a guard or test pins it | yes |
| **exercised** | it has actually been run against a real provider, device or project | **no** |
| **provisioned** | a key, project or account exists outside the repository | **no** |

Saying "implemented" about something that has never been exercised is the specific over-claim this
project has had to retract three times. Every row below states which of the three it is.

---

## REM-059 — crash, ANR and performance telemetry

**State: implemented. Not exercised. Not provisioned.**

What existed before this pass: `CrashSafeReporting` scrubbed identity numbers out of exception
messages at 48 call sites — for a crash reporter that was **not a dependency of the app**. The scrub was
correct and the destination did not exist.

What this pass added:

| Piece | Where |
|---|---|
| the dependency | `libs.firebase.crashlytics` in `gradle/libs.versions.toml`, `implementation` in `app/build.gradle.kts:282`, version from the Firebase BOM (34.15.0) |
| the R8 mapping upload | `com.google.firebase.crashlytics` Gradle plugin, pinned at `crashlyticsGradlePlugin = "3.0.6"` |
| the only permitted reporter | `app/src/main/java/com/example/util/CrashReporting.kt` |
| initialisation | `MainActivity.onCreate` — `setCollectionEnabled(!BuildConfig.DEBUG)` plus an `APP_START` breadcrumb |
| the guard | `check_crash_reporting_scrub.mjs` gained a bypass rule: a direct `FirebaseCrashlytics.getInstance()` / `recordException` outside `CrashReporting.kt` fails CI |

Three deliberate design decisions, each because the alternative is a defect:

1. **`SafeThrowable` severs the cause chain.** `recordException` uploads the whole chain; wrapping the
   original while keeping `cause` would ship the unscrubbed message the scrub was meant to remove,
   making the scrub decorative.
2. **Breadcrumbs are an enum, not a String.** `breadcrumb("paying $phone")` would put a phone number in
   the crash log, and no reviewer catches that reliably at 48 call sites.
3. **There is no `setUserId` and no `setCustomKey`.** An API that accepts arbitrary values will one day
   be given a phone number, and the privacy notice does not describe one being sent.

What is **not** claimed: that a report has ever arrived in a Crashlytics console. That needs a
provisioned project and a device with a forced crash.

```
$ node scripts/check_crash_reporting_scrub.mjs --selftest
check_crash_reporting_scrub --selftest: OK (9 cases)
$ node scripts/check_crash_reporting_scrub.mjs
check_crash_reporting_scrub: OK (every logged exception message is scrubbed first)
$ node scripts/check_unused_dependencies.mjs
Unused-dependency check passed: 38 declared dependency(ies) each have an importer in app/src
```

**Android compile status: unverified in this sandbox.** There is no JDK here, so CI's Android job is
the first compiler this code sees. That is stated rather than glossed: the Kotlin in `CrashReporting.kt`
has been reasoned about, not built.

---

## REM-025 — link phone and Google identities

**State: implemented and wired. NOT exercised. The row was wrong in both directions, twice.**

| Claim made earlier | Measured truth |
|---|---|
| "blocked on live auth credentials" | wrong — the code exists |
| "DONE" (first correction) | also wrong — the test is a source-text pin |
| **VERIFICATION_PENDING** (current) | implemented, wired, never linked against a real provider |

The evidence for the middle row, which is why this is not marked DONE:

```kotlin
// app/src/test/java/com/example/data/remote/AuthIdentityTest.kt
/**
 * Live Firebase behaviour cannot be exercised here (no project, no device), so these tests pin the
 * properties that can be read from source ...
 */
assertTrue("linkWithCredential must be used", service.contains("linkWithCredential"))
```

`service.contains("linkWithCredential")` is a string search over `FirebaseService.kt`. It proves the
call is written. It cannot prove a link succeeds, and the failure mode — two accounts, one person, split
jobs and escrow — is silent.

No code was written for this row in this pass, because the honest gap is a device and a real Google
account, not a missing function. **Marking it DONE would be the fourth correction on one row.**

---

## REM-053 — provider contract tests and a real Maps key

**State: the client half was already complete; the build half was broken and is now fixed.**

The previous pass recorded this as "correctly externalised, only provisioning is external". That was
mostly right and missed one real defect:

```kotlin
// app/build.gradle.kts, before
manifestPlaceholders["MAPS_API_KEY"] = "DEFAULT_MAPS_API_KEY"   // unconditional literal
```

The three comment lines above it described reading the key from `.env`. Nothing read `.env`. A real key
in `.env` was **silently ignored** and the app kept rendering the fallback card — so "only provisioning
is external" was not true: provisioning alone would not have worked.

Fixed by resolving through the same env → Gradle property → `.env` chain that
`GOOGLE_WEB_CLIENT_ID` already used, and by refusing to build a distributable bundle without a key:

```
$ grep -n "mapsApiKey" app/build.gradle.kts
43:    manifestPlaceholders["MAPS_API_KEY"] = mapsApiKey()
368:fun mapsApiKey(): String {
$ node scripts/check_staging_configuration.mjs   # unrelated guard, same style
```

The release gate is keyed on `bundleRelease`, not on "any task containing Release", because CI runs
`assembleRelease` as an R8 shrink check with no key and a gate that reddens every run is a gate somebody
deletes. `-PallowMissingMapsKey=true` exists for the one legitimate case (a size check on an
unshipped bundle).

Still absent, correctly: **a provisioned key.** `MapsApiKeyGuard` (already present, already tested)
refuses placeholders and renders a fallback card instead of crashing, which is why an unprovisioned
build is safe rather than fatal.

---

## REM-009 — predeploy, staging and rollback

**State: rollback documented (unchanged); staging now configured but NOT provisioned.**

Rollback was already documented and that part of the earlier "blocked" verdict was wrong. §4 of
`docs/ops/DEPLOY_AND_ROLLBACK.md` covers per-artefact rollback and the point that a financial change is
not rolled back by a deploy.

Staging was genuinely absent. What changed:

| Piece | State |
|---|---|
| `.firebaserc` `production` + `staging` aliases, different projects | added |
| `deploy.yml` `environment` choice input, resolved through the alias | added |
| refusal if the `staging` alias resolves to the production id | added, in the workflow **and** a guard |
| a staging **project** with Firestore, secrets, and a completed deploy | **not done — owner action** |

```
$ node scripts/check_staging_configuration.mjs --selftest
check_staging_configuration --selftest: OK (10 cases)
$ node scripts/check_staging_configuration.mjs
check_staging_configuration: OK (a staging alias exists, it is not production, and a deploy can
select its target). It does NOT prove the staging project exists or has ever been deployed to.
```

The guard's own output carries the disclaimer, so the pass line cannot be quoted as "staging works".

One deliberate asymmetry: an empty `environment` input resolves to **production**, because every
existing push-to-`main` deploy is a production deploy and silently redirecting those to staging would be
its own outage. The protection runs the direction that matters — staging can never resolve *to*
production.

The staging project id in `.firebaserc` (`skills-exchange-staging-6b2d`) is a **name chosen in this
repository**. If the project is created under a different id, the guard passes and the deploy fails;
§3 of the runbook says so in the same terms.

---

## REM-066 — reproducible verification evidence

**State: already stronger than recorded; this file is the demonstration.**

`scripts/report_match_test_evidence.mjs` distinguishes declared from executable and refuses to count
unrun tests as passing:

```
$ node scripts/report_match_test_evidence.mjs
declared tests: 2395; executable in this environment: 1291
unexecuted here: 1104 (named above, never counted as passing)
```

It also names the reason per suite and records that the single Android instrumented test is run by
**no job anywhere**.

This document is the reproducible artefact for the six rows above. It is generated by hand rather than
by a script, which is a real limitation: a hand-written evidence file can drift from the tree. The
commands under each claim are what make it checkable, not the prose.

---

## REM-032 — reconciliation and stuck-escrow alerting

**State: implemented, wired to a schedule, unit-tested. Not exercised against a real project.**

The design decision the row was waiting for, made explicitly:

- **What "stuck" means.** Aging = funded longer than its state implies (3 days). Stuck = past the
  decision point (7 days). A single threshold makes everything stuck on day one and invisible by day
  thirty.
- **Read-only with respect to money.** The sweep never releases, refunds or mutates a job. An automatic
  release on a timeout would pay a worker for work nobody confirmed — that is a business decision, not a
  cron job.
- **Quiet by design.** Terminal escrow never alerts. A live dispute is left to the dispute queue. A
  stalled refund is its own grade because it is a provider problem, not a resident who has not
  confirmed. An unreadable age is counted, not paged, so a row with no timestamp cannot alert forever.
- **Every alert carries the UGX at stake and the overdue transition**, because "job 123 is stuck" makes
  an operator open a console to find out whether a million shillings is at risk.
- **One document per (job, grade, UTC day).** An hourly sweep over 500 jobs must not write 12,000
  documents a day, and a row stuck for a week must still remind someone daily.

Wiring: `monitorStuckEscrow`, an hourly Pub/Sub schedule in `functions/src/index.ts`, writing to the
`sms_admin_alerts` collection the admin overview already reads (no new screen) and summarising into
`reconciliation_reports` with `kind: "ESCROW"`.

```
$ cd functions && npm test
# tests 1376
# pass 1376
# fail 0
$ node --test test/escrowAlerting.test.mjs
# tests 18
# pass 18
```

The audit-site pin in `adminAuditFailSafe.test.mjs` moved by **+103 uniformly across all five audited
call sites**, which is the property that test exists to prove: no audited call site was added, removed
or reordered. The new function contains no `recordAdminDecision`, so it contributes no audited site.

What is **not** claimed: that the sweep has run against a real Firestore. The `in` query over
`escrowStatus` is an all-equality query, which Firestore serves from automatic single-field indexes —
checked rather than assumed:

```
$ node scripts/check_firestore_indexes.mjs
check_firestore_indexes: OK (12 queries need a composite index, all covered; 12 declared, all needed)
```

---

## Summary

| Row | Implemented | Exercised | Provisioned |
|---|---|---|---|
| REM-059 telemetry | **yes** (this pass) | no | no |
| REM-025 identity linking | already yes | **no** | no |
| REM-053 Maps key | **yes** (this pass fixed the build half) | no | no |
| REM-009 staging | **yes** (this pass) | no | **no** |
| REM-066 evidence | yes | — | — |
| REM-032 stuck escrow | **yes** (this pass) | no | no |

Six rows, four of them moved by code, and **not one of them is exercised or provisioned**. That is the
honest shape of this pass, and it is why the project remains `NOT READY FOR PRODUCTION`.
