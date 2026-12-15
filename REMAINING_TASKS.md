# REMAINING TASKS — VERIFIED STATUS

**Verification date:** 2026-12-11
**Verified against:** `arena/15535ed2-skills-exchange` @ `e1b9e193`, plus **CI runs `48868121702` / `48868121749` / `48860487842`**
**Method:** source code read directly. No claim below is taken from a prior report, changelog or
progress note in this file.

> **Why this file was rewritten.** The previous version contained contradictory statuses for the
> same task (e.g. `STAB-001-roborecovery` listed as both `NOT_STARTED` and `VERIFIED`), marked
> tasks `COMPLETED` with the note *"No new indicators added due to Android compilation blocker"*,
> and asserted **"JDK 25 (OpenJDK Temurin 25.0.4.1) IS available in the sandbox; `java -version`
> and `javac -version` both work"**. That assertion is false in this environment:
>
> ```
> $ java -version
> bash: java: command not found
> $ echo $ANDROID_HOME
> unset
> $ ls /usr/lib/jvm
> ls: cannot access '/usr/lib/jvm': No such file or directory
> ```
>
> The document was therefore not a reliable work list. This rewrite records what the source
> actually shows and is explicit about what cannot be verified here.

---

## Verification environment limits

| Capability | Available? | Consequence |
|---|---|---|
| Node.js / npm | ✅ | `functions/` build and tests run |
| `functions` `npm test` | ✅ | **2218/2218** pass; coverage **1933/1933** at 97.21% (floors met) |
| JRE (Temurin 25.0.5.1 via PyPI) | ✅ | `java` runs — but it is **JRE-only**: there is no `javac` |
| Kotlin compiler 2.2.10 (via npm) | ✅ | Logic and contract sources compile and their assertions execute — `verification/kotlin-check/run.sh`, **56/56** |
| Gradle / AGP | ❌ | The distribution and every plugin host are unreachable (`SSL_ERROR_SYSCALL`), so no Gradle task runs |
| Android SDK / androidx / device | ❌ | No `android.jar` or `.aar` exists on disk and Google Maven is blocked, so there is **no AAPT2, no manifest merge, no dexing, no APK, no device run** |
| Firestore emulator, **locally** | ❌ | Its jar is hosted on `storage.googleapis.com`, blocked in this sandbox |
| Firestore emulator, **in CI** | ✅ | **It runs.** `48860487842` executed 174 Firestore assertions (log in `ci-logs-rules`). The two rows are different environments and conflating them was an error in earlier reporting |
| Storage emulator uploads | ❌ | Re-measured this milestone: 13/13 upload tests fail `storage/unknown` before any rule is consulted (REM-014) |
| Android build (Gradle/AGP/SDK), **in CI** | ✅ | `Compile and unit tests` and `Release build (R8 + shrink)` both pass at `887b6ace`. Locally still ❌ |
| MTN MoMo sandbox | ❌ | No live payment E2E |

The JDK row changed in the 2026-11-24 verification round: a JRE is now obtainable, which is what made a
partial Kotlin compile possible. The Android row did **not** change, and the reason is recorded with
evidence in `docs/verification/ANDROID_BUILD_BLOCKED.md` — it is the absence of AGP and the SDK, not the
absence of a JDK.

**Any task whose acceptance criteria says "verify in UI", "run ./gradlew", or "test on device"
cannot be completed here.** It may still be *implemented*; it cannot be *verified*. Kotlin sources can
now be type-checked and their pure logic executed, which is a genuine step up from reading them, but it
is not an Android build and no task may be marked complete on the strength of it.

---

## Status of all 19 tasks

### LOW PRIORITY

| # | Task | Status | Evidence |
|---|---|---|---|
| 1 | `STAB-003-verification` | **Cannot verify here** | Requires Gradle test execution. No JDK. |
| 2 | `STAB-001-roborecovery` | **Cannot verify here** | Robolectric test; needs a JVM. The previous file asserted this was VERIFIED on the basis of "test assertion matches strings.xml" — that is reading two strings, not running a test. |
| 3 | Improve empty-state messages | **IMPLEMENTED** | `SearchModal.kt` contains both empty states: `"No verified service providers match your search criteria"` and `"No places found on Google Maps..."` (2 matches). Not UI-verified. |
| 4 | Improve loading indicators | **IMPLEMENTED (partially)** | `SearchModal.kt:222` has a `CircularProgressIndicator` for the Maps search. No app-wide loading system was found; this is one surface, not a systemic feature. |
| 5 | Improve error handling | **IMPLEMENTED (this branch)** | `ErrorStateView.kt` adds a shared `ErrorState` (`Retryable` / `Terminal`). Wired into a real gap: `updateJobStatus` used to return **silently** when `transitionJobStatus` rejected a transition — the resident tapped "Next", nothing moved, no message. Now surfaced via `jobTransitionError` → `InlineErrorBanner` in `JobPipelineKanban` (both call sites). Still **not compiled** locally (no JDK); CI is the judge. |

### MEDIUM PRIORITY

| # | Task | Status | Evidence |
|---|---|---|---|
| 6 | `ROLE-003-gate` | **ALREADY IMPLEMENTED** | `MainScreen.kt:399` renders the dashboard only when `isWorkerApprovedAndActivated`; the `else` branch at `:437` renders `WorkerVerificationStatusView`. The gate is real and fail-closed. |
| 7 | `SKILL-003-ui` | **ALREADY IMPLEMENTED** | `ServiceCatalogPicker.kt` implements category → primary → additional filtering using `ServiceTaxonomyCatalog`, with validation at `:247, 282, 319`. |
| 8 | `LOC-002-manual` | **ALREADY IMPLEMENTED** | `switchToManualDistrict` (`VM:1293`) is wired from `MainScreen:271` and `:380`. Note: no *geocoding* fallback was found — the district is a manual selection, which satisfies the task's core criterion but not the "geocoding fallback" clause. |
| 9 | `LOC-004-privacy` | **ALREADY IMPLEMENTED** | `ProviderDetailSheet.kt:36` takes `districtJobStats: Map<String,Int>`; `:405-411` renders the top 3 districts by count. No exact addresses are displayed. |
| 10 | `LOC-003-worker` | **ALREADY IMPLEMENTED** | `Repository:696` and `VM:1556` both expose `updateWorkerLocation(district, lat, lng, address)`. |
| 11 | `ROLE-002-mode` | **ALREADY IMPLEMENTED** | `VM:531` refuses `"Offer Skills"` without `canAccessWorkerFeatures()`; `currentActiveMode` persists at `Entities.kt:524`. |
| 12 | Complete offline synchronization | **PARTIALLY IMPLEMENTED** | Better than first recorded: `drainPendingActionQueue` (`Repo:3072-3102`) does bounded retries with `retryCount`/`maxRetries` then marks `FAILED`, keeps unsupported actions rather than deleting them, and idempotently re-mirrors SOS incidents — **which never actually landed until PR #64**: the `sosIncidents` rules block was nested inside `match /jobs/{jobId}`, so the top-level collection the client writes had no matching rule and every mirror was denied and retried forever. `DataBackupHelper.kt` exists. **Still missing: a conflict-resolution policy** (grep for `conflictResolution`/`deadLetter` → 0; the `FAILED` state is terminal but nothing surfaces or retries it). Not runtime-verified. |

### HIGH PRIORITY

| # | Task | Status | Evidence |
|---|---|---|---|
| 13 | `SEC-001-rules` | **DONE — the hole is closed and now executed** | 36 `match` blocks. The only authenticated-but-unscoped reads are `worker_stats` and `providers`, both deliberate and documented as catalogue/reputation data carrying no PII. 19 rules are `write: if false` (server-only). The former hole (`worker_kyc` create with no field guard) was closed by N5 and is **verified by an executing emulator suite** — the suite could not run at all when this row was written, because `firestore.rules` did not compile. | `firestore.rules`; `rules-test/firestore.rules.test.mjs` → pass in CI |
| 14 | `SEC-003-storage` | **IMPLEMENTED** | `storage.rules` has 10 `match` blocks scoping uploads to `users/{uid}/**` with size and content-type limits. |
| 15 | `PAY-001-momo` | **IMPLEMENTED — deliberately disabled** | `initiateMoMoCollection` (`FirebaseService.kt:1724-1732`) is a hard-coded failure: `"Collections are unavailable pending payment safety review."` No client can start a payment. This is fail-closed, not broken. |
| 16 | `ROLE-001-data` | **IMPLEMENTED** | `UserProfileEntity` (`Entities.kt:523-524`) carries both `initialRole` and `currentActiveMode` on one row keyed by Firebase UID. |

### CRITICAL PRIORITY

| # | Task | Status | Evidence |
|---|---|---|---|
| 17 | Fix unauthorized database access | **DONE** | Comprehensive ruleset (36 blocks). Both known holes are closed: `worker_kyc` create is now field-allowlisted (F-4.1, N5), and `worker_training` — whose `status` the activation callable gates on — is **no longer owner-writable** (F-4.2), so a worker can no longer self-certify the training that unlocks a paid, activated account. The sibling `users/{uid}/verification` bucket, which had no consumer and no field guard, is admin-only. A further pass found three more: `providers/{uid}` was owner-writable with no field guard, so a worker could set `isActivated: true` and undo a suspension (owner writes are now allowlisted to exactly the fields the client syncs); `syncProviderToFirestore` used a full `set()`, which deleted the server-owned `isActivated`/`kycStatus` on every client sync; and the whole `sosIncidents` rule block was nested inside `match /jobs/{jobId}`, so the top-level collection the client writes had **no rule at all** and every SOS mirror was denied and retried forever. All of it is **executed** by the emulator suite rather than read from source. | `firestore.rules`; `rules-test/` `rules-test/firestore.rules.test.mjs` (141 tests when recorded; 143 now) |
| 18 | Verify real payment transaction security | **PARTIALLY DONE — cannot complete** | Verified by reading source: webhook treats the body as untrusted and re-queries the provider (`index.ts:1795-1815`); `authorizeWebhook()` exists in `functions/src/webhookAuth.ts` and is called at `index.ts:1819`; `wallet_entries` is `allow write: if false` (`firestore.rules:335`). **Cannot complete**: the task requires an MTN sandbox E2E and a doorstep brute-force test. Neither is possible here. |
| 19 | Complete Google authentication configuration | **IMPLEMENTED — cannot verify** | `app/google-services.json` exists and contains a real `oauth_client` (`420248329042-...apps.googleusercontent.com`). The previous file also flagged that an **invalid root `google-services.json`** breaks CI — that file is still tracked and still fails `check_repo_hygiene.mjs`. **Cannot verify**: signing in requires a device. |

---

## Summary

| Status | Count | Tasks |
|---|---|---|
| Already implemented (was listed as missing) | **6** | 6, 7, 8, 9, 10, 11 |
| Implemented, not UI-verified | **2** | 3, 4 |
| Implemented, previously with a known security hole — now closed | **2** | 13, 17 |
| Implemented — deliberately disabled | **1** | 15 |
| Implemented — blocked from verification by environment | **5** | 14, 16, 18, 19, 1 |
| Partially implemented | **2** | 12, 18 |
| Not implemented | **0** | — (task 5 is implemented; see its row) |
| Cannot verify without a JVM | **2** | 1, 2 |

**Six of the nineteen tasks were already complete when this file listed them as missing.** Tasks 6,
7, 8, 9, 10 and 11 required no work; writing them would have duplicated working code.

> **Update, 2026-11-24 — this summary is scoped to the original nineteen tasks, and that scope hid a
> live money defect.** PAY-004 (material advance) was not one of the nineteen, so "Not implemented: 0"
> was true of this table and false of the product: tapping *Approve* on a 50% parts advance wrote
> `DISBURSED` into Room, invented a receipt id, and told the worker their MoMo wallet had been
> credited, while the callable that pays (`createMoMoMaterialAdvance`) had no client caller and could
> not be invoked at all. Wired end to end now; see `CHANGELOG.md` PAY-004. The lesson for this file:
> a count is only as good as its task list, and a task list assembled from a backlog cannot find a
> feature that was never entered into one.
>
> **Still open from that work:** worker receipt capture, and any settlement that would move a
> `PENDING` advance to a completed payout.

**No task in the original nineteen is now unimplemented.** Task 5 was the last one open, and it is done and *proven*: the
`Compile and unit tests` check compiles `ErrorStateView.kt` and runs the suite on every push, so the
"cannot be verified without a JVM" caveat that applied to it has been discharged by CI, not by
assertion. The remaining rows are verification gaps and the production blockers below, which are
not in the original nineteen.

### What genuinely remains

| Real work | Blocked? |
|---|---|
| Task 5 — unified error presentation | Not blocked (Compose, but cannot be verified without a device) |
| Task 12 — offline conflict resolution and dead-letter handling | Not blocked to design; untestable here |
| Task 17 — field-guard `worker_kyc` create and `worker_training` update | **Blocked**: rules cannot be executed here, and shipping unexecuted security rules is how F-4.1 arose |
| Task 18 — payment E2E | **Blocked**: needs MTN sandbox |
| Task 19 — on-device Google sign-in | **Blocked**: needs a device |
| Tasks 1, 2 — test verification | **Blocked**: needs a JDK |

### To unblock the blocked work

1. **Restore a JDK + Android SDK** in this environment → unblocks tasks 1, 2 and any compile-level verification.
2. **Fix GitHub Actions billing** (`Account oloyaisaac · Actions $0.00 / $0.00 · Usage blocked`) → CI can run again.
3. **Remove the tracked invalid root `google-services.json`** → clears the two permanently-red
   hygiene checks on every branch.
4. **Provide an MTN sandbox credential** → unblocks task 18.

---

*This file records evidence, not intention. A task is only marked implemented when the code that
implements it is quoted above with a file and line reference.*
---

## NOT DONE — required before production

These are **not** in the original 19 tasks and are not covered by them. They were found while
verifying the list above. Each is a defect that would affect real users or real money.

**Every defect-level finding N1–N11 and N13 is now fixed.** What remains is not a code defect except
N12, but it still blocks: the rules are written, tested and deployed by a pipeline that has never
run, because the service account does not exist yet.

| Finding | Was | Now |
|---|---|---|
| N1 | An accepted quote never became the job's price. | Pricing and status commit in one transaction. |
| N2 | A hired worker could not see the job they were hired for. | Assignment commits with the pricing write. |
| N3 | The provider browse feed was permanently empty (0 of 8 visible). | 8 of 8. |
| N4 | No live status value could enter the state machine. | One legal, owner-authorised edge per tap. |
| N5 | `worker_kyc` create was unconstrained. | Guarded, and now actually executed. |
| N6 | An approved worker could never reach the dashboard. | The admin's grants are read and applied. |
| N7 | Every job carried a stranger's MoMo number as its payer. | The resident's own number; the constant is retired by identity. |
| N8 | The `job_quotes` update rule allowed only no-ops. | Dead branch removed; six emulator tests pin it. |
| N9 | No deploy pipeline, so the rules never reached the project. | Pipeline written — **needs the owner's service account**. |
| N10 | New-job SMS alerts could never reach a worker. | Activation-gated, district-addressed, quoted in UGX. |
| N11 | Abandoned offline work was invisible. | Surfaced in the banner, separate from "still waiting". |
| N12 | No JDK locally. | **Still true** — Android claims are CI-verified, not local. |
| N13 | Root `google-services.json` broke hygiene checks. | Removed. |

| # | Item | Why it blocks production | Evidence |
|---|---|---|---|
| ~~**N1**~~ | ~~Accepted quote never becomes the job price~~ | **FIXED.** `respondToQuote` updated the quote row and told the worker "your quote has been accepted" while the job kept its original `grandTotal`, which is what `EscrowAndProofSheet` charges: a worker quoting 400,000 on a 250,000 job was paid out of a 250,000 escrow. The accepted total is now written to `grandTotal`/`budget` together with its labour, materials and fee components, **in the same transaction as the status change**, so the quote can never be `ACCEPTED` with a stale price. A quote that cannot be split into consistent non-negative whole-shilling parts is refused (`QuoteAmountNeedsReview`) rather than silently charged at the old price. | `JobMoney.fromAcceptedQuote`; `AcceptedQuotePricingTest` (6 cases); `Repository.kt:1468-1500`; `Daos.kt:120-140` |
| ~~**N2**~~ | ~~A hired worker cannot see their own job~~ | **FIXED.** `getJobsVisibleTo` shows open work (`POSTED`, `QUOTING`), the viewer's own jobs, and jobs where `assignedProviderUid` = the viewer — but the **quote-acceptance path never wrote that column**. Accepting a quote prices the job, tells the worker "your quote has been accepted", and moves it to `WORKER_SELECTED`, which is in neither the open-work branch nor the assigned branch: the worker was hired and then could not open the job at all. `respondToQuote` now assigns `quote.workerId` — which **is** a Firebase UID (`submitQuote` sets it from `resolveAuthoritativeUid`, and the column foreign-keys to `user_profiles.id`) — in the **same transaction** as the pricing write, so a job can never be priced for a worker it does not record. `assignedProviderId` is deliberately left NULL: a catalogue id and a UID are different identity classes. The assignment only fills a NULL/blank/self value, so a stale quote cannot reassign a job already held by another worker. The other assignment path (`hireProviderForJob`) has **zero callers** and takes a catalogue id it cannot turn into a UID; it is dead code, not a live hole. *(Corrected 2026-11-24: this read "zero callers", which is no longer true — see the audit note at the end of this file. `hireProviderForJob` now has a caller at `SkillsExchangeViewModel.kt:1396`, and that caller passes a catalogue id, so the "cannot turn into a UID" half of the claim is the part that still matters.)* | `Daos.kt:assignAcceptedQuoteWorker`; `Repo:1502-1521`; `AcceptedQuoteAssignmentN2Test` (5 cases, in-memory Room); existing feed test `DoorstepPinAndScopeTest` |
| ~~**N3**~~ | ~~Provider browse feed is permanently empty~~ | **FIXED.** Two always-false predicates: the rate band was `20.0..120.0` while every seeded rate is 148,000-333,000 UGX, and `provider.isActivated` gates the feed while **nothing in the app ever sets it**. There was also no UI calling `setRateRange`, so no user could widen the band. The band is now `0..10,000,000` and KYC approval (the real enforced trust signal) is the only remaining gate. Simulated against the 8 seeded providers: **0 of 8 visible before, 8 of 8 after.** | `SkillsExchangeViewModel.kt:60-72, 654-668`; seeded rates `Repository.kt:1844-1984` |
| ~~**N4**~~ | ~~No live status value can enter the job state machine~~ | **FIXED.** Three vocabularies disagreed: creation writes `"Requested"`, `JobStatus` has `POSTED`, and `firestore.rules` speaks `REQUESTED`/`ACCEPTED_FUNDED`. `JobStatus.fromValue("Requested")` is null, so every transition failed closed. Worse, the defect was **structural too**: the board's five columns collapse a twelve-state machine, so its single `Requested -> Accepted` tap is *not an edge at all*. `POSTED -> ACCEPTED` does not exist; the real owner path is `POSTED -> QUOTING -> WORKER_SELECTED -> ACCEPTED`. And `IN_PROGRESS -> COMPLETED` is the **worker's** action (asserted by `JobStatusAuthorizationSecurityTest`), which the resident can never perform — the board offered it to the resident and then refused it. Fixed by `JobStatusVocabulary` (one tested normalisation boundary), the board walking **one legal edge per tap**, grouping columns by canonical status (rows stored as `POSTED` matched no column before), and translating to the rules vocabulary on sync. Each of the three taps verified legal **and** owner-authorised; states with no resident authority now show no button instead of a failing one. | `JobStatusVocabulary.kt`; `JobStatusVocabularyTest.kt`; `Repository.kt:2821-2845,2790`; `JobPipelineKanban.kt:477-500,530`; `FirebaseService.kt:901` |
| ~~**N5**~~ | ~~`worker_kyc` create is unconstrained~~ | **FIXED and now executed.** The guard (`isKycClientSubmitted()`: field allowlist + `kycStatus != 'APPROVED'` + owner binding) had been *written* but never compiled, because `firestore.rules` did not parse — see "Root cause" below. With the file compiling, the rules suite runs and passes: run 46307247205, job 141485303857. | `firestore.rules:112-131`; `Firestore rules tests (emulator)` → **pass** |
| ~~**N6**~~ | ~~An approved worker can never reach the dashboard~~ | **FIXED.** `isWorkerAuthorized` needs six facts; **two had no writer anywhere in the app**. `workerKycStatus` was only ever written as `UNVERIFIED`/`NOT_APPLIED`/`SUBMITTED` (`updateWorkerKycStatus` had zero callers), and **nothing set `isWorkerActivated` to true at all**. `trainingCompleted` was fine — `completeTraining` does set it. Both grants already existed server-side and were already written by the admin callables (`worker_kyc/{uid}.status` by `reviewWorkerApplication`, `providers/{uid}.isActivated` by `setWorkerActivationStatus`), but **no client code read either collection** — the app only ever read `users/{uid}`, which deliberately carries no worker privilege. So an admin-approved, activated worker was refused the dashboard on every device, permanently. The client now reads both documents during `restoreSession()` (`FirebaseService.fetchWorkerPrivileges`) and merges them into the worker's own row (`resolveWorkerPrivileges`). It is read-only, upgrade-only, and fail-closed: a missing document, missing field, unexpected type, offline or failed read leaves local state untouched, so a dropped connection can never revoke a grant the worker already held, and nothing is granted that the server did not say. No rules change — owners may already read `worker_kyc` and `providers`. | `FirebaseService.fetchWorkerPrivileges`; `Repo:520-525`; `VM:resolveWorkerPrivileges,459-473`; `WorkerPrivilegeGrantN6Test` (8 cases) |
| ~~**N7**~~ | ~~Every job carries a stranger's MoMo number~~ | **FIXED.** `momoPhoneNumber` was the constant `"+256 772 198 420"` on every created job, and `EscrowAndProofSheet` pre-fills its **pay-from** field from `job.momoPhoneNumber` — so a resident tapping through the sheet was invited to pay *from a stranger's wallet*, and the number was written to Firestore on every job. Job creation now reads the owner's own profile number, and the four entity defaults no longer seed the constant (all four now default to `""`, i.e. "not set", never "wrong"). Because rows written earlier still carry it on devices and in Firestore, the value is **retired by identity** everywhere it is read: `ProfileValidators.effectivePaymentNumber` on the client (pre-fill, placeholder and supporting text all use it) and `RETIRED_PLACEHOLDER_MOMO_NUMBER` in `momoCollection.ts`, where a legacy job's stored placeholder is now ignored exactly like a missing number so the number the resident types is used instead. Previously a legacy job would have charged the stranger. Pinned by `LegacyPlaceholderMomoNumberTest` (6 cases) and a function test proven to fail without the fix. `paymentChannel = "MTN_MOMO"` stays hard-coded deliberately: MTN MoMo is the only channel the sheet offers. | `Repo:600-609,664`; `Entities.kt:160,281,524,543`; `ProfileValidators.kt`; `EscrowAndProofSheet.kt:98,996,1001`; `momoCollection.ts`; `LegacyPlaceholderMomoNumberTest` |
| ~~**N13**~~ | ~~No worker can be paid, and the reason was a double-payment race~~ | **THE CODE DEFECT IS FIXED; THE FLAG STAYS FALSE.** `OUTBOUND_PAYOUTS_ENABLED` was hardcoded `false` and its comment named why: "fail-closed until outbound reservation". `submitDisbursement` called the provider (step 4) **before** writing any payout record (step 5), so two concurrent `releaseEscrowToWorker` calls both found the duplicate gate empty, both paid, and because the id is deterministic (`PAYOUT-<jobId>`) and `persistPayout` uses `set()`, the second write **overwrote** the first. One payout in the books for two payments out of the account, invisible to the ledger. Fixed by moving the claim ahead of the provider: `reservePayout` uses Firestore `create()` (not `set()` — that distinction is the whole fix), so exactly one caller claims and a losing concurrent caller gets `already_pending` and never pays. Claims are released on every path where no money moved; a **timeout** keeps its claim as `PAYOUT_UNKNOWN`, because a timeout is the one case where money may have moved. Both new statuses are non-terminal so a crash can be retried. **What keeps the flag false is now GAP-021, not code**: no MTN sandbox credential exists, no payout has ever executed against a provider, and no Android build has run. | `functions/src/momoDisbursement.ts`; `functions/src/index.ts` (`reservePayout`/`releasePayout`); `scripts/check_payout_enablement.mjs`; `momoDisbursement.test.mjs` |
| ~~**N14**~~ | ~~The suite certified code it could not run~~ | **FIXED — and it is the most uncomfortable finding of the programme.** `PayoutDeps` gained two required members and **all 31 tests stayed green** while `deps.reservePayout` did not exist. They passed because the suite is `.mjs`, `tsc` never reads it (`functions/tsconfig.json` includes `test`, but there are 86 `.mjs` files and **zero** `.ts` ones, so that include has never done anything), and no existing test happened to reach the new member. The first thing to notice was a hand-written probe: `THREW: TypeError - deps.reservePayout is not a function`. Same class then appeared in a **second** fixture (`payoutCore.test.mjs`). `scripts/check_test_doubles_are_complete.mjs` now requires every required `*Deps` member in **every test file that builds that double**. It took two attempts: the first scanned the tree as one string, so a member present in *any* file satisfied it and it passed while a fixture was missing both members. It is per-file now, and was verified to fail on the broken fixture before being kept. | `scripts/check_test_doubles_are_complete.mjs`; `functions/test/momoDisbursement.test.mjs`; `functions/test/payoutCore.test.mjs` |
| ~~**N11**~~ | ~~The reachability register still held two entries, and both were real~~ | **FIXED — the register is EMPTY.** `getUserRatings` (`REG-006`): `submitRating` has always written `RatingEntity` rows and the browse cards have shown the aggregate since the reputation fix, but the written sentences were rendered by nothing. `ProviderDetailSheet` now shows them newest-first with the star count as text as well as glyphs (a screen reader can announce it), an explicit "rated, no written review" state, and whose voice each review is in. Wiring it exposed a **second** unreachable path: `reportReviewForModeration` had no UI caller and `reviewReportState` was rendered by nothing, so a client could neither report a review nor learn that a report was filed. A report control now sits on each written review and the server's answer is displayed — Filed and "the review was hidden" kept as different sentences, because a report asks a person to look. `setRateRange` (`REG-007`): `minRate`/`maxRate` filter every provider and nothing in the UI set them. Fixing it exposed a **third**: `isFilterDrawerOpen` had two setters and **zero readers**, so the filter button opened nothing at all. `BrowseFilterSheet` is now the drawer that button always aimed at, carrying the rate control. **149 public functions, 147 referenced from a screen, 0 unreachable.** | `ProviderDetailSheet.kt`; `BrowseFilterSheet.kt`; `MainScreen.kt:62,491-500,700-730`; `VM:getUserRatings, resetReviewReportState` |
| ~~**N12**~~ | ~~No guard could see a state that is written but never rendered~~ | **FIXED — and the guard took three attempts, which is the useful part.** `check_viewmodel_functions_are_called` passes on `setFilterDrawerOpen` because it HAS callers; the unreachable thing was the state. `check_rendered_not_just_declared` takes a curated list of composables, and a `MutableStateFlow` is not a composable. The new `check_state_is_rendered.mjs` asks whether every exposed view-model state has a reader outside the view model. **Version 1 counted a doc comment as a reader** and passed on the defect it was written for. **Version 2** stripped comments with regexes and was worse: a block-comment regex matched the `/*` inside the string `"image/*"`, found a `*/` 47 lines later, and **deleted 47 lines of real code** before measuring the hole, reporting eight rendered states as unrendered. Version 3 is a character scanner tracking strings, raw strings, chars and both comment forms; its selftest pins all six shapes that broke the earlier versions, it is wired into `ci.yml` with `--selftest`, and it was **verified to fail** on the re-introduced defect before being kept. | `scripts/check_state_is_rendered.mjs`; `.github/workflows/ci.yml` |
| ~~**N10**~~ | ~~The reachability register was mostly dead code wearing a "known gap" label~~ | **FIXED by deletion, not by wiring.** Five of the nine entries were not gaps waiting for a screen — they were **superseded or dangerous**, and every one had zero callers *and zero test references*, so nothing would have caught them coming back. `transitionJobState` set an arbitrary `status`+`escrowStatus` locally in front of a state machine that `firestore.rules` pins and refused server-side; its own register note said "this must not stay". `loginWithPhone`/`verifyOtpAndLogin` were a parallel auth path superseded by the callback `sendOtp`/`verifyOtp` pair, and `verifyOtpAndLogin` carried a real hazard: `loginUser(v.userId ?: africaStoredRequestId ?: africaPhoneError ?: "")` would fall through to an **error message string** as a user id. `updatePhoneNumberFromUi` was the dead setter for that dead path, setting `phoneNumberFromUi` — which the live `sendOtp` already sets directly. `isWorkerKycApproved` read `providers.kycStatus`, a field the client cannot legitimately change (`isProviderSelfEditable` excludes it, and creation forbids `APPROVED`), so it could only ever agree with a server that never writes it. Removing the two dead functions orphaned `otpSendState`, `otpVerifyState`, `africaPhoneError` and `africaOtpError` — all unread — so they went too. **Register 9 → 3.** The three that survived were then examined one at a time rather than assumed: `getUserDisputes` turned out to be a **dead twin** of `myDisputes` — the same `repository.getDisputesForUser(user.id)` call, and `myDisputes` is rendered by `TrustSafetySheet` at `MainScreen.kt:1166`, so it was deleted too (**9 → 2**). The two left are real and are labelled as such: `getUserRatings` (a worker's written reviews have no screen) and `setRateRange` (`minRate`/`maxRate` drive the browse filter at `VM:701` and nothing anywhere sets them — N3 widened the band, which fixed the empty feed but not the user's inability to ask for \"under 200,000\"). Verified by declaration-level diff: exactly eight removals, no collateral. That check earned its place here — the first cut silently took `uploadPendingProfilePhoto` with it, and was caught and restored byte-identically. | `SkillsExchangeViewModel.kt`; `scripts/check_viewmodel_functions_are_called.mjs` |
| ~~**N9**~~ | ~~No worker can file KYC, so the review queue can never contain one~~ | **FIXED.** The app **never wrote `worker_kyc`**: the only reference was a read (`FirebaseService.fetchWorkerPrivileges`). `IdentityVerificationSheet` was read-only and its own copy told the worker to "submit or update your KYC documents from your worker verification screen" — a screen with no such control. The one function that looked like a submission, `submitWorkerKycVerification`, wrote provider *catalogue* fields (`nationalIdNumber`, `idDocumentUrl`, `kycStatus: PENDING_REVIEW` on `providers/{id}`) that **no reviewer reads**, and had no caller. So the whole worker journey was unreachable at its first step: no `worker_kyc` document → nothing in the admin queue → `reviewWorkerApplication` can never approve → `isWorkerAuthorized` can never pass. Fixed with one path end to end: `uploadKycVerificationPhoto(uri)` stores a bounded read under `users/{uid}/guarantors/` (the prefix the creation rule checks, **not** `users/{uid}/kyc/` that `uploadKycDocument` writes), `submitWorkerKycApplication(photoPaths)` writes exactly the rule's four-field allowlist with `kycStatus: "SUBMITTED"` and fails closed, and `recordWorkerKycSubmitted` does the local flip **only after** the server write is accepted, so the "submitted for review" notice cannot describe a submission no reviewer can see. The sheet now has a real button behind the copy. The superseded `submitWorkerKycVerification` is deleted rather than deprecated, and the reachability register drops to **8**. | `FirebaseService.kt:1813-1872,1885`; `Repository.kt:2799-2825`; `VM:submitKycDocuments`; `AccountCenterSheets.kt:326-455`; `MainScreen.kt:1171-1200` |
| ~~**N8**~~ | ~~`job_quotes` update rule is a no-op~~ | **FIXED.** The branch read `affectedKeys().hasOnly([])`, which is true **only when no field changed at all** — so it allowed exactly the writes that do nothing and denied every real edit, the inverse of what its own comment claimed. It protected nothing. There is in fact **no client quote edit to allow**: nothing in the app or in `functions/` writes `job_quotes` (the client keeps quotes in Room; the resident's decision goes through the repository; a worker can only create or delete). `WITHDRAWN` exists in the status vocabulary but **no action produces it**, so permitting it would have been inventing a write path just to make an empty rule observable. The dead branch is removed (`allow update: if isAdmin()`), keeping the admin override that disputes and abuse reports genuinely use. Now pinned by six emulator tests in `rules-test/` — client cannot edit priced terms, cannot self-accept, a no-op is denied (the exact request the old rule allowed), the resident and a stranger cannot rewrite it, an admin can, and the worker can still delete their own quote with fresh auth. | `firestore.rules` job_quotes update; `rules-test/firestore.rules.test.mjs` (N8 block) |
| **N9** | Deploy pipeline added, **has run and correctly refused**, but **needs one-time owner setup** | `.github/workflows/deploy.yml` now deploys `firestore:rules`, `firestore:indexes`, `storage` and `functions`, but only from `main`, only after re-running the rules suite, the storage structural check and the function tests **in the deploying job** (it does not trust an earlier green run), and it refuses any ref not reachable from `main`. **It cannot deploy until the `FIREBASE_SERVICE_ACCOUNT` repository secret exists** — a service account with Firebase Rules Admin, Cloud Functions Admin, Service Account User and Datastore Index Admin on `skills-exchange-f9189`. Until that secret is set the job fails loudly with an explicit error rather than passing silently, so the rules are still **not live**. **Proven on the real merge of #61** (run [46471764697](https://github.com/oloyaisaac/skills-exchange/actions/runs/46471764697)): the `Verify before deploying` job passed and the deploy job stopped at the credential check with a `::error::`, exactly as designed. That run also exposed **two defects in this workflow**, both now fixed: the job was missing `permissions: contents: write`, so its diagnostics push exited 128 (the same trap `ci.yml` documents), and the "nothing was deployed" report was itself a `failure()`, which fired the diagnostics step and buried the explanation under a git error. **Re-verified on the next merge** (run [46474589650](https://github.com/oloyaisaac/skills-exchange/actions/runs/46474589650), `5f39643`): the diagnostics step is now skipped and the run carries the readable annotation *"Deployment skipped: FIREBASE_SERVICE_ACCOUNT is not configured, so NOTHING was deployed."* The refusal path is therefore proven, not assumed. | `.github/workflows/deploy.yml`; setup list in its header comment |
| ~~**N10**~~ | ~~Server SMS dispatch can never match a provider~~ | **FIXED.** Three defects, each independently fatal: the query filtered `.where("kycStatus","==","APPROVED")` on a field `syncProviderToFirestore` **never writes** (a missing-field equality returns zero documents silently, so it never errored — it just logged "dispatched to 0 workers" and exited 0); it then read `momoNumber`, **also never written**, so even a match had no number; and it rendered the amount as `$` on a UGX platform. The fix does **not** publish phone numbers into the catalogue — `firestore.rules` states the synced fields "contain no phone number, NIN or payout data", and a payout number is not consent to receive marketing SMS. Routing is now activation-gated (the admin-controlled field that *is* written) and addressed by a per-district **topic**, derived from the district when a row carries none, so it works for a catalogue synced before this fix. The escape hatch for deployments without topics is an explicit `dispatchPhone`, never `momoNumber`. Amounts render as `UGX 50,000`; the resident's street address is never included. A dispatch that reaches nobody now logs a warning instead of reporting success. | `functions/src/jobAlertDispatch.ts`; `index.ts` `onJobCreated`; `jobAlertDispatch.test.mjs` (17 cases) |
| ~~**N11**~~ | ~~Offline queue `FAILED` actions are invisible~~ | **FIXED.** Retries are bounded and dead-letter a row as `FAILED` — but **no query could read that status**. `getPendingActions`, `getPendingActionsList` and `countPendingActions` all filter on `'PENDING'`, so a dead letter was write-only: the action was accepted, retried to exhaustion and abandoned, while the banner read "0 queued" and every screen showed nothing. Work was dropped silently, by construction. Added `getFailedActions`/`countFailedActions`/`discardFailedAction` (the delete is scoped `AND status = 'FAILED'`, so acknowledging a loss can never destroy work that might still succeed), extended `PendingDrainReport` with `failedTotal` — `abandoned` alone would be forgotten by the next empty drain — and surfaced it in `OfflineStatusBar`, which now states the loss ahead of the pending count instead of folding the two together. The copy says to redo the action rather than pointing at a review screen that does not exist. `didNothing` now counts failures as activity, so the one log line that records the loss cannot stay silent. | `Daos.kt:288-309`; `Repo:1586-1605,3230-3245`; `VM:failedActionCount, failedActions, discardFailedAction`; `OfflineBanner.kt`; `strings.xml` + `values-sw`; `DeadLetteredActionsN11Test` (7 cases) |
| **N12** | No JDK / Android SDK in the dev environment | Every Android claim in every report is static analysis. Nothing Kotlin has been compiled or tested locally in this session. | `java: command not found`; `ANDROID_HOME` unset |
| ~~**N13**~~ | ~~Root `google-services.json` breaks hygiene checks~~ | **FIXED at `fc78372`.** The tracked root copy (invalid: `mobilesdk_app_id` not hex, no `api_key`) and `gradle_output.txt` were removed and gitignored; the valid `app/google-services.json` is untouched. `Documentation checks` and `Supply chain` now **pass**. | `node scripts/check_repo_hygiene.mjs` → passed, 491 files |

### What is genuinely blocked (cannot be finished here, for external reasons)

| Task | Blocked by |
|---|---|
| 1, 2 (test verification) | No JDK in this environment |
| 18 (payment E2E) | Needs an MTN MoMo sandbox credential |
| 19 (Google sign-in) | Needs a device or emulator |
| ~~17 (rules hardening)~~ | **Resolved** — CI runs the Firestore emulator, and the suite declares 195 executable tests (latest FULL-037 case written, not run locally) on every PR (174 + a must-succeed regression test + 5 SEC-003 assertions that prove a "denied" test can tell a rule denial from `storage/unknown` + GAP-009 and GAP-010 quote-gate and GAP-008 age-gate cases). |

### SEC-010 migration: blocked on owner authority, not on engineering

These are the three things between "the rules are verified" and "the rules may be deployed". Each is
**deliberately not done** here; see `docs/security/SEC_010_MIGRATION_READINESS.md`.

| Item | Blocked by | Ready when |
|---|---|---|
| Inventory live administrator claims | No credentials reach production or staging from any environment this work ran in. `scripts/inventory-admin-claims.cjs` is written, tested (33 unit + 4 cross-check), and read-only. | The owner runs it with their own credentials and brings back the output |
| Decide whether the ≤1h revocation window is acceptable | A demoted administrator's existing ID token still satisfies `firestore.rules` for up to one hour; only two money callables consult `revoked_sessions`. Closing it in the rules costs a document read on every request. | Owner decision: accept, or scope the rules change |
| Provision role-scoped claims **before** deploying the rules | Deploying first turns a correctly-scoped administrator into one who cannot reach their queue, and it looks like a bug. Each row needs a named approver (`ADMIN_ROLE_PROVISIONING.md`). | Roster populated and approved; claims re-provisioned and read back |

**Also unverified and not claimed:** REM-014's two Storage acceptance criteria (uploads are refused by the
emulator before any rule runs), and any behaviour on a real device — the Android checks that pass are CI's
Gradle build and JVM tests, not a phone.

### To go to production, in order

1. ~~**Fix N5**~~ — **done**, and now proven by an executing rules suite rather than by reading.
2. ~~Fix N2~~ — **done**; assignment and pricing now commit together when a quote is accepted.
3. ~~**Fix N3/N4**~~ — **done**; the feed shows 8 of 8 seeded providers and the board walks one
   legal, owner-authorised edge per tap.
4. **Deploy the rules (N9)** — a rules file that is never deployed protects nothing. This is now the
   **only** item between this codebase and a defensible production posture: the rules compile and
   pass their emulator suite, and `.github/workflows/deploy.yml` will ship them on the next `main`
   push — the moment someone creates the `FIREBASE_SERVICE_ACCOUNT` secret. Until then nothing this
   repo does reaches the live project.
~~5. Remove the root `google-services.json` (N13)~~ — **done at `fc78372`**.

---

## CI status, measured (not assumed)

**Current: all nine checks pass** on PR #61, run
[46465281960](https://github.com/oloyaisaac/skills-exchange/actions/runs/46465281960) (CI) and
[46465281678](https://github.com/oloyaisaac/skills-exchange/actions/runs/46465281678) (Android build).
This covers N2/N6/N7/N8/N9. Note the `CI` workflow runs **only on `pull_request`**, so pushes alone
never execute the rules emulator or the callable handler suites — the N8 rules change in particular
is only verifiable through a PR.

Earlier: PR #60 was green at `a92d596` — runs
[46307247205](https://github.com/oloyaisaac/skills-exchange/actions/runs/46307247205) and
[46307247269](https://github.com/oloyaisaac/skills-exchange/actions/runs/46307247269).

The table below is kept as the record of **why** each check was red, because the causes were not
obvious and three of them were repo defects, not flakiness. It was measured at `fc78372`.

| Check | Result | Reading |
|---|---|---|
| Secret scan | **pass** | — |
| Documentation checks | **pass** | Was red on every branch until `fc78372` registered `REMAINING_TASKS.md` in `docs/DOCUMENT_MAP.md`. |
| Supply chain | **pass** | Was red on every branch until `fc78372` removed the invalid root `google-services.json`. |
| Backend build and tests | **pass** | — |
| Release build (R8 + shrink) | **pass** | Proves the unbalanced-brace fix; R8/shrink is clean. |
| Compile and unit tests | 549/557 tests pass, 8 fail on **infrastructure** | Every failure is the identical `AssertionError: Failed to fetch maven artifact org.robolectric:android-all-instrumented:14-robolectric-10818077-i7` from `MavenArtifactFetcher.java:129`, i.e. a Maven Central download failure, not a code defect. The same commit passed this job on its push run, which is the proof it is transient. Mitigated in `android.yml` by caching the jar and pre-fetching it with retries. |
| Firestore rules tests (emulator) | **fail**, now **pass** | Cause: `firestore.rules` did not compile (`const`, then `is array`), and the suite loads that file directly. Not diagnosable at the time because `rules.log` was written to `$RUNNER_TEMP` and never published — see the publishing bug below. |
| Backend handler tests (Firestore emulator) | **fail**, now **pass** (42/42) | Cause: the same rules compile error — the emulator compiles the rules before serving any request, so all 42 tests died in setup, 0 pass. Reading it required fixing *three* diagnostics bugs first (below). |

### Why these failures were undiagnosable for so long

Three separate defects hid the above, all now fixed:

1. **`ci.yml` had `permissions: contents: read`.** Both the handler job's existing publish step and
   the new rules one push to the `ci-logs` branch, which is rejected under a read-only token —
   `git push` exits **128**. `android.yml` has `contents: write`, which is exactly why only Android
   diagnostics ever appeared. The two publishing jobs now grant `contents: write` themselves.
2. **The publishers shared one `README.txt`.** Both emulator jobs fail in the same run, so whichever
   ran last force-pushed over the other's log. Each writes its own `rules.README.txt` /
   `handlers.README.txt` now.
3. **The `ci-logs` branch itself is shared by every arena branch**, each force-pushing its own
   diagnostics. A published log can be replaced by an unrelated branch's run within minutes, so a
   log must be read promptly or it is gone.

**Consequence for the verdict:** the two remaining red checks were both *emulator* suites, and
neither had ever been shown to pass at any commit in this repository. Both now execute and pass
(run 46307247205: `Firestore rules tests (emulator)` **pass**, `Backend handler tests` **pass**,
42/42). Before that, "the rules enforce ownership" and "the handlers work" were **static claims,
not proven ones** — and the reason they had never passed is the defect below.

### Root cause found for BOTH emulator suites: `firestore.rules` does not compile

Once the diagnostics were actually readable (`handlers.log`, run 46304976327), the failure was
unambiguous:

```
3 INVALID_ARGUMENT: Error compiling rules:
L114:9 Unexpected 'const'.
L601:1 Unexpected '}'.
```

`firestore.rules` is not valid Rules syntax. Firestore rules functions allow **no local variables** —
only a single `return` — and `isKycClientSubmitted()` declared two with `const` (L114–126). The
emulator compiles the whole file before serving any request, so this one line made the file unusable
for every client, and:

- the **handler** suite died in setup on every test (0 pass / 42 fail);
- the **rules** suite could not load its rules either (`rules-test/firestore.rules.test.mjs:65`
  reads `firestore.rules` directly).

The `L601:1 Unexpected '}'` is a **cascade** from the same parse error, not a second defect — the
brace structure is correct (`service` → `match /databases` → `match /jobs` close at 599/600/601).
A naive brace count balances at 86/86 either way, which is why this survived static review.

**Fixed**, in two passes — the second found by CI, not by reading:

1. Inline the two locals into the single `return` (preserving the field allowlist and
   `kycStatus != 'APPROVED'`).
2. `request.resource.data.photos is array` → `is list`. The `is` operator accepts only
   `bool, bytes, constraint, duration, float, int, latlng, list, vector, set, number, map, string,
   timestamp, path, map_diff`; `array` is a JavaScript name the Rules language does not have. The
   emulator reported it as `L129:51 An unsupported type identifier was used with the 'is' operator`.
   Because the file is compiled as a whole, fixing L114 merely uncovered L129.

Two corrections to my own review are recorded here so they are not repeated:

- A claim that `x in ['A','B']` (7 occurrences) is invalid was **withdrawn**. The official operator
  table lists `a in b` as "Existence in list or map". Those lines are correct and were left alone.
- `L601:1 Unexpected '}'` was a cascade from the L114 parse error, not a defect. Brace structure is
  sound and a naive count balances either way.

**What this changes about N5.** N5 was written up as "`worker_kyc` create is unconstrained … no field
guard", i.e. a missing check. The truth is worse and simpler: the guard was written and **never
executed**, because the file it lives in has never compiled. `kycStatus != 'APPROVED'` was dead
source from the day it was written. Note also that a non-compiling rules file cannot be deployed —
`firebase deploy` would reject it — so **N9's missing deploy pipeline masked this**: the rules were
never shipped precisely because they could never have shipped.

**Honest status:** the fix is a source-level, statically-justified change (`const` is invalid
syntax), but it is **not yet proven by an executed rules run** — that awaits CI. Do not read this
entry as "the rules now enforce ownership"; read it as "the file now has a chance of compiling".

## Audit note, 2026-11-24 — dead functions that granted privileges or marked money sent

The PAY-004 audit (a receipt was never uploaded, but the worker's chat was told the money had moved)
turned up a second class of defect that no test could catch: **dead functions whose body performs an
unauthorized privileged write.** Both of the ones below had zero callers, which is exactly why they
survived — a function nothing calls raises no compile error, no test failure and no runtime warning, and
the next feature that wanted to "just set" a value had a one-line path to doing it on the device.

| Removed | Wrote | Why it mattered |
|---|---|---|
| `SkillsExchangeRepository.approveMaterialAdvance` | `jobs.materialAdvanceStatus = DISBURSED`, amount `materialsSubtotal * 0.5` computed **on the device** | Marked a 50% parts advance as paid without calling `createMoMoMaterialAdvance`. Amount and payee are server-derived (`R08-P2-03`); a client-computed amount is a client-chosen payout. |
| `SkillsExchangeRepository.updateWorkerKycStatus` | `user_profiles.workerKycStatus` | A KYC approval is the trust signal that unlocks the worker dashboard. N6 makes it server-owned (`worker_kyc/{uid}.status`, written only by `reviewWorkerApplication`); a local writer is a self-approval one autocomplete away. |
| `SkillsExchangeRepository.updateWorkerActivation` | `user_profiles.isWorkerActivated` | Same, for activation (`providers/{uid}.isActivated`, `setWorkerActivationStatus`). |
| `SkillsExchangeRepository.updateTrainingStatus` | `user_profiles.trainingCompleted` | Same field set. (`completeTraining` keeps a legitimate write: the worker did complete their own training, and `activateWorker` additionally requires `workerKycStatus == "APPROVED"`, so it cannot be self-served.) |

`firestore.rules` already denies client writes to all of these fields (`touchesPrivilegedUserFields`), so
the rules were never the gap — the gap was Room, which the rules do not govern.

Pinned by `NoLocalPrivilegeGrantTest` (source-level, 2 cases): it fails if a local writer of
`workerKycStatus`/`isWorkerActivated`, or any of the four removed functions, is reintroduced.

**Lesson for the tracker:** "zero callers" is not the same as "harmless". A dead writer of a privileged
field should be deleted, not left in place because nothing calls it yet.

## Audit note, 2026-11-24 (second pass) — 17 server modules could never run; 10 still cannot

> **Update (same day, later):** the scan below was run with a resolver that could not map a `.js`
> specifier back to its `.ts` source, so every import in this ESM-style codebase resolved to nothing.
> The headline number happened to be right, but the reachability reasoning was not, and the register
> could not notice when a listed module was wired. Both are fixed: `resolveImport` handles `.js` ->
> `.ts`, and the register now fails when an entry becomes reachable from `index.ts` (walked
> transitively). Re-measuring with the fixed resolver shows **10** modules still unreachable, and
> **7** that were wired or reachable all along --
> `adminRoles`, `cancellation`, `disputeRetention`, `disputeWorkflow`, `matching/discovery`,
> `matching/eligibility`, `sensitiveAccess` -- of which `cancellation` (REM-027) and
> `disputeWorkflow` (DISPUTE-14) were wired this session and the rest were already imported.
>
> One correction that matters: `enforcement.ts` is still unreachable. It is imported by
> `incidentReporting.ts`, and that module is itself an orphan, so the chain ends nowhere --
> which is exactly the case the non-transitive version of the check would have got wrong.

`scripts/check_orphaned_exports.mjs` checks a curated register of *helpers* that are exported, tested and
never called. It cannot see a whole *module* in that position, because the register names functions, not
files. Scanning imports directly found **17 modules under `functions/src/` that no other module imports**,
so no callable, trigger or sweep can reach anything they export:

```
adminRoles.ts          commission.ts        consentLedger.ts     dataRights.ts
disputeRetention.ts    disputeWorkflow.ts   enforcement.ts       incidentReporting.ts
jobAgreement.ts        locationPrivacy.ts   matching/discovery.ts
matching/eligibility.ts  reconciliation.ts  reviewModeration.ts  sensitiveAccess.ts
workerDeductedQuote.ts cancellation.ts
```

There are no dynamic imports and no barrel file in `functions/src`, so this is a true reachability
result, not a scanner artefact. Each module has a passing test file — which is exactly why the gap
survived: `npm test` is green, the code is reviewed and tested, and none of it has ever executed in
production.

Most are PHASE 1–8 policy modules written against the brief and never given a callable surface. Three
matter immediately and are tracked separately:

| Module | Consequence of being unwired |
|---|---|
| `cancellation.ts` | There is **no server-side job cancellation**, and no cancellation cost is ever computed. The client's cancel writes to Room only (see below). |
| `disputeWorkflow.ts` | No dispute state machine, response deadline or appeal step. `resolveDispute` is a single admin callable with its own inline logic. |
| `jobAgreement.ts` | No agreement or amendment record, so a price change overwrites rather than amends. |

**What was added:** `check_orphaned_exports.mjs` now also scans module reachability, so this class cannot
grow silently. It is a blocking CI step, so CI is **red on these 17** until each is either wired or
deleted. That is intentional: a green suite over unreachable code is the failure mode being fixed.

**Client complement, fixed in the same pass:** the Cancel Job dialog told the resident *"The secured
cancellation checks ownership and job state before anything changes"* while making no server call. It now
states that cancelling closes the job on the device only, does not move money, and that an escrow payment
needs an operator to review a refund. A resident who had paid into escrow and cancelled was previously
told nothing at all about their money.

## Audit note, 2026-11-24 (third pass) — the materials advance has no settlement path

PAY-004 stopped the client from *fabricating* a disbursement. What remains is that nothing can produce a
real one either. Traced end to end:

| Stage | State |
|---|---|
| Resident approves | calls `createMoMoMaterialAdvance` — correct since PAY-004 |
| Server records | writes `materialAdvances/{jobId}` with `status: "PENDING"`, then updates it back to `PENDING` with a `payoutRef` |
| **Settlement** | **does not exist.** `materialAdvances` is written in exactly one place (`index.ts:4987`) and read in none. No callable, trigger or sweep moves a document out of `PENDING`. |
| **Receipt capture** | **does not exist.** No server writer, no client upload UI, no storage rule for an advance receipt. |
| Client display | `DISBURSED` is unreachable — no code path writes it, locally or server-side |

So a `materialAdvances/{jobId}` document is permanently `PENDING`, and the `ADVANCE-{jobId}` payout that
`initiatePayout` would create never runs in the first place: `requireOutboundPayoutsEnabled()` throws
`failed-precondition` before it (`OUTBOUND_PAYOUTS_ENABLED = false`).

**Copy corrected in this pass.** Four places told the worker a receipt upload was mandatory within 60
minutes, or that one was "required", when no upload path exists:

| Location | Was | Now |
|---|---|---|
| `EscrowAndProofSheet.kt:690` | "Receipt upload required in 60m" | "Awaiting the payout service." |
| `index.ts` notification | "Please upload the hardware receipt within 60 minutes" | "has been initiated and is pending." |
| `index.ts` callable response | "Upload the hardware receipt within 60 minutes to release the funds." | "is pending." |
| `SkillsExchangeRepository.kt:1016` chat | "Mandatory receipt photo upload required within 60 mins." | no deadline claimed |
| `FirebaseService.kt:2352` fallback | same 60-minute instruction | "is pending." |

This is the same defect class as PAY-004 itself: the system told a worker to do something it had no way to
accept, in a flow where they had just been told money was moving. A deadline on an impossible action is
not neutral — it converts "nothing has happened yet" into "you are now late".

**What is genuinely left for PAY-004:** a receipt-capture screen, a storage rule and writer for the
receipt, and a settlement callable that moves `PENDING` to `DISBURSED` (or `FAILED`) from the provider's
verdict. Only after those exist is `MaterialAdvanceResult.Disbursed` reachable, and only then should the
sheet show it.

## Audit note, 2026-11-24 (fifth pass) — the second registry: `prd.json`

`TASKS.md` was not the only task list. `prd.json` holds **256 stories**: 157 DONE, 41 NOT_STARTED,
26 IN_PROGRESS, 23 VERIFICATION_PENDING, 9 UNVERIFIED. The 41 NOT_STARTED split into 16 `INT-` rows
(integration work) and 25 `GAP-` rows (product gaps).

**Fourteen of the `INT-` rows and several `GAP-` rows are the same defect as the 17 orphaned modules:**
the code exists, is tested, and nothing calls it. The story is marked NOT_STARTED because the *feature*
is not reachable — which is a more accurate description than "not written", and a more expensive one,
because the work looks finished in review.

### The one that costs money today: GAP-026 / INT-006

`commission.ts` exists to replace a hardcoded commission with an auditable, configurable policy. Its own
header says why: *"`pricing.ts` hardcodes `PLATFORM_FEE_RATE = 0.1`, which is a business decision baked
into a constant: changing it needs a code change, a review and a deploy, and nothing records which rate
was in force when a given job was priced."*

Measured state:

| Fact | Evidence |
|---|---|
| The 10 % is still hardcoded, in **two** places | `pricing.ts:6` (`PLATFORM_FEE_RATE = 0.1`) and `pricing.ts:43`; `momoCollection.ts:247` recomputes the same formula independently |
| The auditable replacement never runs | `commission.ts` is imported by **nothing** (still true; it delegates its rounding to `platformFee.ts`, so the arithmetic is shared, but nothing calls `resolveFeePolicy`) |
| No job records which rate priced it | no `feePolicyVersion` / `pricingPolicyVersion` field on any job |
| The two computations can drift | duplicated arithmetic, not a shared call |

**Consequence:** a resident is charged 10 % today because a constant says so. Changing the rate requires a
code change and a deploy, and an old job cannot be shown which policy priced it. That is exactly what
GAP-026 asks for and exactly what is missing. This is the highest-value unfixed item the audit has found
that does not require a device or a credential.

### Orphan modules: 7 left, and what blocks each one

The count was **17** on 2026-11-24; a corrected reachability scan (the resolver had been unable to map
`.js` specifiers to their `.ts` sources, so it resolved nothing) and this session's wiring brought it to
**7**. What remains is not "nobody got round to it" -- each one needs a decision that is not a
developer's to make:

| Module | Why it is still unwired |
|---|---|
| `commission.ts` | Needs a real `feePolicyVersion` stamped on every job and an owner decision on the rate. `resolveFeePolicy` is pure and tested; without a version on the document there is nothing to resolve against, and inventing one would silently re-price live jobs. |
| `workerDeductedQuote.ts` | **Wired, not unwired — this row was wrong until 2026-11-24.** It encodes the worker-deducted model, which is now the live one (`D-2026-11-24-48`): the customer pays labour + materials and no fee, and the worker bears 5% commission + 5% maintenance. `priceJobQuote` calls `calculateWorkerDeductedQuote`, `momoCollection` collects `labour + materials` with no fee term, and `escrowRelease` pays the snapshot's `workerNetEarningsUgx`. The customer-surcharge model this row used to describe is retired. What is still open is not wiring but evidence: no real collection or payout has run. |
| `reconciliation.ts` | `PayoutView`-based payout reconciliation. Needs the provider's settlement feed to reconcile against; wiring it without one would produce a report that always balances because it has nothing to compare. |
| `dataRights.ts` | DSAR (data-subject access) fulfilment: export and erasure. `RETENTION_CATALOGUE` states in its own header that the `statutory: true` periods are **placeholders requiring a Ugandan legal review**, not asserted as correct. Wiring `planDeletion` against them would purge real identity documents and payment records on unverified periods. `deleteMyAccount` currently deletes with no retention check at all, so the gap is real -- but the fix is a legal decision before it is a call site. |
| `consentLedger.ts` | Consent versioning and re-consent. Needs the actual consent text and its versions from the business, and a decision on what happens to an account that declines a re-consent. |
| `locationPrivacy.ts` | Rounding/cell coarsening for stored coordinates. Changing it retroactively would alter every stored location; it needs a migration decision, not just a call site. |
| `jobAgreement.ts` | The 17-item §11 agreement with content hashing. Its money model (`servicePrice + materials + additionalCharges`) is a **third** shape alongside `grandTotal`/`laborTotal`; wiring it as an authority requires reconciling those, and wiring it as a record-only side document would produce an agreement nobody enforces. |

Each is a product/business decision dressed as a coding task. Recording them here as decisions rather
than as unfinished code is the honest state.

### Other `GAP-` rows verified absent (not merely unwired)

| Story | Check |
|---|---|
| GAP-007 a user can block another user | no block field on the profile schema, no block collection, no callable |
| GAP-008 age confirmation at registration | no date-of-birth or age field anywhere in the schema |
| GAP-011 payment receipts | `PAYMENT_RECEIPT` exists only as a **notification type**; there is no receipt document, no renderer, no download |
| GAP-015 dispute appeals | the appeal lifecycle exists in `enforcement.ts` and is now reachable, because `reportIncident` writes the enforcement records and freezes an account. The `submitAppeal`/`decideAppeal` half still has no callable: an enforcement record is appealable but nothing yet accepts the appeal |
| GAP-022 escrow legal characterisation | documented as a legal question, no code |
| GAP-023 DPIA / data-collector registration | no artefact in the repository |

### What this means for the "done" counts

`TASKS.md` now reads 50 DONE of 73. That number counts *REM* remediation tasks, not product features. The
`prd.json` story statuses are the better signal for "can a person do this in the app", and they read
**157 of 256**. Both numbers are true; they measure different things, and the difference between them is
almost entirely the orphaned-module problem.

### The 41 NOT_STARTED stories, classified by measurement

Not all of them are "unwritten". Measured one by one, they fall into three kinds — and the largest kind
is the one that hides work, because the code exists:

**Kind 1 — written, tested, unreachable (the orphaned modules).** The story is NOT_STARTED because the
feature cannot be reached, not because it cannot be found. Each of these has a module with tests:

| Story | Module | State |
|---|---|---|
| GAP-026 / INT-006 | `commission.ts` | resolveFeePolicy; live path still hardcodes 10 % |
| INT-005 | `commission.ts` | pricing-policy version exists in the module; no job carries one |
| INT-009 | `cancellation.ts` | policy + refund path exist; imported by nothing |
| INT-011 | `dataRights.ts` | `LegalHold`, `RETAIN`/`LEGAL_HOLD`/`holdRef` implemented; orphaned |
| INT-013 / GAP-006 | `enforcement.ts`, `adminRoles.ts` | role-based operator authority; both orphaned |
| INT-014 | `incidentReporting.ts` | exists; not merged into the live reports path |
| INT-010 | `consentLedger.ts` | versioned consent; orphaned |
| INT-007 | `jobAgreement.ts` | versioned agreement; orphaned |
| GAP-015 | `enforcement.ts` | appeals implemented (one outcome per round); unreachable |

**Kind 2 — genuinely absent.** Grepped against the schema and the callables, not just the filename.
INT-012 (the data correction right) belongs here too: `dataRights.ts` implements erasure and legal holds,
but grepping it for correction returns only a comment about statutory periods — the right itself is
unwritten. Also absent:
blocking another user (GAP-007 — no field, no collection), age confirmation (GAP-008 — no DOB field),
payment receipts (GAP-011 — `PAYMENT_RECEIPT` is only a notification type), DPIA (GAP-023), escrow legal
characterisation (GAP-022), admin web dashboard (GAP-016), review moderation and responses (GAP-012/013/014),
prohibited-services and licensing policy (GAP-009/010).

**Kind 3 — not code at all.** GAP-001 (deploy), GAP-018 (release signing), GAP-019 (pilot on real devices),
GAP-020 (screen-reader pass), GAP-021 (MoMo sandbox), GAP-022, GAP-024 (lawyer-reviewed terms). These
cannot be closed by a commit; they need a person, a device, or a lawyer, and they are the reason the
project stays `NOT READY FOR PRODUCTION`.

**The pattern worth remembering:** every Kind-1 story reads as NOT_STARTED and every Kind-1 module reads as
DONE-and-tested. Both are true, and the gap between them is where the unfinished work lives.

## Audit note, 2026-11-24 (sixth pass) — the same defect one layer up: 16 callables no screen could reach

The Kind-1 pattern above is "written, tested, unreachable" at the level of *server modules*. This pass
found the identical defect one layer out: **callables registered in the client's `CallableContracts` that
the app never invokes.** The server implementation is complete, the handler tests are green, the contract
is registered and type-checked — and no user can reach it, because no screen calls it.

That is not hypothetical. Three of the callables built in this session — `reportIncident`, `reportReview`,
`decideReviewReport` — were fully implemented, audited and emulator-tested, and had **zero call sites** in
`app/src/main/java`. The safety pipeline was correct end to end and unreachable end to end.

**Why it survived review:** `CallableContractTest.kt` asserts only that every *invoked* callable is
*registered*. That is one direction, and it is the direction that catches a typo. The other direction —
every *registered* callable is *invoked* — was asserted nowhere, so an uninvoked callable was not a
failure but simply an absence.

**What was added.** `scripts/check_contracts_are_called.mjs` scans `app/src/main/java` for all four
ways this codebase calls a callable — `getHttpsCallable("x")`, the `val callable = "x"` variable form
(four of them in `FirebaseService.kt`), the typed `CallableContracts.payload("x"` form, and the local
`call("x")` wrapper in `ServerWalletService.kt` — and fails when a registered contract is in none of
them. It is a blocking CI step with a `--selftest`.

Getting the scan right mattered more than getting it strict: a literal-only version reported **13**
violations, of which four were false positives from the variable and wrapper forms. A guard that cries
wolf gets deleted. The version that ships reports **6**, and all six are deliberate:

| Callable | Why it is registered but uncalled |
|---|---|
| `createMoMoCollection`, `getMoMoCollectionStatus`, `requestWalletCashout`, `cancelWalletCashout` | The client wrapper is a stub returning `FAILED_PRECONDITION` pending the payment-safety review. The callable stays deployed; re-enabling is deleting a stub. |
| `getRefundStatus` | No wrapper exists; parked behind the same review. |
| `getWorkerAvailability` | A booking-time check for one worker read by another caller. Availability today is read from the worker's own profile document; this belongs to the scheduling flow. |

Each is recorded in `ALLOWED_UNCALLED` **with the reason naming the stub**, and the guard fails if an
excepted callable ever gains a call site — an exception list that cannot go stale is the difference
between a decision and a hiding place.

**What was wired this pass.** The three safety callables now have a full path: `FirebaseService` method
→ typed outcome in `SafetyOutcomes.kt` → `SkillsExchangeRepository` → a `*UiState` flow and function in
`SkillsExchangeViewModel`. The outcomes keep "the server accepted it", "the server refused it" and "we
never reached the server" distinct, because the screen may only tell someone their report was filed when
the server said so. `IncidentUiState.Filed` carries the server's own `immediateAction` rather than a
sentence the app composed: "we froze their account" and "we queued it" are different promises.

**Closed for `reportIncident` (commit `cd70ebe`).** `SafetyIncidentSheet.kt` is the screen, and the door
is in the drawer's ACCOUNT & SERVICES section — above the wallet, outside the admin block, because the
safety desk beside it is admin-gated and the person who was threatened is not an operator. The sheet is
deliberately *not* the existing report-a-user dialog: that files a complaint through `reportUser` and an
operator reads it later, while this one reaches a callable that freezes the named account at intake on a
HIGH severity. Two behaviours follow from that and are enforced in the UI: the consequence is stated
*before* submit when HIGH or CRITICAL is chosen, and the outcome shows the server's own
`immediateAction` — an unrecognised value falls back to the server's message instead of the device
guessing at a consequence.

**Still open.**

- **`reportReview` / `decideReviewReport` have no screen, and cannot have one yet: the app renders no
  review at all.** `getUserRatings` has a view-model entry and **zero** callers; `submitRating` writes
  `ratings` to Room and no UI ever reads them back. There is no review row on any screen to hang a
  "report this review" control on, and no moderation queue. The 24 `review_*` strings written for such a
  sheet were removed rather than left as dead resources. Building the review display is the prerequisite,
  and it is a larger piece of work than the report control itself.
- **None of this has run on a device.** CI compiles it (Kotlin compile and the R8 release build both
  pass) and the copy is in both locales, but a screen is only verified by a person using it.

### 15 view-model functions remain unreachable, and four more were deleted

`scripts/check_viewmodel_functions_are_called.mjs` asks the reachability question one layer above the
callable guard: can a composable reach every public view-model function? It is a register, not a sweep,
because deleting a public function is a guess about intent — so the 15 measured today are listed with
what each one is, and the guard fails on the 16th and on any entry that later gains a caller.

Getting it right took three corrections, all worth recording because each one produced a *confident
wrong answer*:

1. **A same-named sibling counted as a caller.** `submitGuarantorVerification` exists in both the view
   model and the repository, so a text search found the repository's definition and declared the view
   model's version reachable. Reachability now starts from the non-view-model files and follows calls
   *into* the view model, so a name in another file is not an edge.
2. **Seeding is not scanning.** The first fixed-point loop skipped any function already in the set, so a
   function called straight from a screen had its body scanned never and everything it alone calls
   stayed unreachable. `setDistrict` and `canAccessWorkerFeatures` were reported dead by a guard that
   was itself broken — through live call chains.
3. **Method references are calls.** `viewModel::saveGuarantorDraft` is how six of these are wired; a
   guard that only matches `name(` reports them dead.

**Deleted rather than registered (4):** `loginUserWithPhone`, `initFcm`, `onFcmTokenRefreshed`,
`clearFcmToken`. All four had no caller, and none was neutral. `loginUserWithPhone` set
`isAuthenticated = true` and `authState = SignedIn` from a raw string with **no server verification** —
a fake sign-in one caller away.

**The push-token deletion was wrong on the first attempt, and the correction is the point.** The
reasoning was that `onFcmTokenRefreshed` duplicated work already done by `syncPushTopic` →
`registerCurrentToken` and by `onNewToken`. That is true of *network* registration and false of
*persistence*: the deleted function was the only thing that called `SessionManager.saveFcmToken`, and
`restoreSession` reads `sessionManager.fcmToken.first()` on every launch. Deleting it would have left a
live read of a value nothing writes — not a crash, just a silently empty restore path, which is exactly
the class of defect this branch keeps finding. The write is now on the live path (`syncPushTopic`, which
runs on every sign-in), where it belongs.

The lesson is narrower than "check before deleting": a function can be redundant for one of its effects
and sole owner of another. `onFcmTokenRefreshed` did two things, one duplicated and one not, and reading
its body for "does something else do this" answers the wrong question unless you ask it per effect.

### The deletion that went wrong three times, and the check that would have caught it

Removing the six duplicate functions was intended to be mechanical. It broke the Android build three
times, each for a different reason, and the way it broke is more instructive than the removals.

The helper found the preceding `/**` within 3000 characters and deleted from there to the function's
closing brace. For `matchingStateFor` that comment block belonged to `openOpportunityLink`, so a live
function went with it — `MainActivity` calls it for every SMS deep link — and the whole MATCH-011
opportunity state block (`opportunity`, `opportunityLinkMessage`, `opportunityResponsePending`,
`opportunityDeadlineMs`) went with that. Two further deletions were collateral:

| What was lost | Why it mattered |
|---|---|
| `openOpportunityLink` | Called from `MainActivity` on every deep link. Restored. |
| The opportunity state block | Four declarations the compiler reported as "Unresolved reference 'opportunity'". Restored. |
| `getPendingActionsSnapshot` | No runtime caller, which is why the reachability guard could not see it — `PendingActionPreservationStep0Test` calls it. Restored. |

**The verification never had a chance.** After each deletion I checked with grep counts over the same
files. Grep and the deletion helper share one blind spot: both see text, not structure. A check built
from the same assumption as the change cannot catch the change's error.

**The check that would have caught all three at once** is a declaration-level diff against the previous
commit:

```
diff <(git show <prev>:file | grep -oE "^    fun [a-z]+") <(grep -oE "^    fun [a-z]+" file)
```

That is one command, and it shows exactly which functions and properties were added or removed. It is now
the rule for any structural deletion on this branch, and it is why the current state is verifiable:
view model 6 removed / 1 added, repository 3 removed / 1 added, nothing else touched.

**Reading the error was itself a failure.** `gh run view --log` and the job-log REST endpoints both
returned EOF from GitHub's blob storage on every attempt, across four commits. The **check-run
annotations** endpoint uses different storage and still worked; it carried the exact `Unresolved
reference` messages. When logs fail, annotations are the way in.

**The 9 still registered** fall in two groups.

*Superseded duplicates that look authoritative (4):* `transitionJobState` can set an arbitrary
`escrowStatus` — the rules refuse a forged transition, so the risk is bounded, but the function reads
like the authority on escrow state and is not. `loginWithPhone` and `verifyOtpAndLogin` are dead auth
paths that would route around the session and consent handling `loginUser` performs.
`isWorkerKycApproved` is a one-line predicate nothing consults.

*Real gaps where the absent caller IS the missing feature (5):* `getUserRatings` and `getUserDisputes`
have no screen because nothing lists them; `submitWorkerKycVerification` and `updatePhoneNumberFromUi`
have backend callables and no UI entry point; `setRateRange` is the only writer of the browse feed's rate
filter, so no user can widen it.

**Reputation was one of these and is now closed.** `provider.rating` was seed catalogue data — literals
4.9, 5.0, 4.8 — displayed on every card as if it were a review average, while `submitRating` computed a
real aggregate into `worker_stats` that nothing read. `firestore.rules` already permitted that read, so
`FirebaseService.fetchWorkerStats` is a direct document read: no callable, no deploy. The card now shows
the server's average with its review count, or "No reviews yet", and never the seed number.

---

## What "production ready" means here, measured

This file is long. The short version is below, and every line of it is checkable rather than a feeling
about the codebase.

### 1. Closed by code, this branch

- The three safety callables are reachable: drawer → `SafetyIncidentSheet` → view model → repository →
  callable. The consequence sentence shown is the server's own `immediateAction`.
- Two reachability guards with selftests, wired into CI: registered callables must have a call site, and
  public view-model functions must be reachable from a composable. The second found and removed a fake
  sign-in (`loginUserWithPhone`) and four dead functions.
- 1,409 backend tests, 173 handler tests, 139 rules tests, and 103 guards pass in CI.

That is the part a commit can do, and it is done.

### 2a. One blocker moved from "code" to "credential"

The reason **no worker can be paid** was `OUTBOUND_PAYOUTS_ENABLED = false`, and half of that was a
code defect: payouts asked the provider to move money *before* recording anything, so two concurrent
releases both paid and the books showed one. That ordering is fixed (`reservePayout` claims with
`create`-semantics first, and a losing concurrent claimant never reaches the provider), so the flag's
**code** precondition is satisfied and its selftest-guarded check now accepts the flip.

The flag still reads `false`, and the remaining reason is the row below: `GAP-021`. There is no MTN
sandbox credential in this environment, no payout has ever been executed against any provider, and no
Android build has ever run. Enabling real money movement on that basis would be trading a documented
risk for an undocumented one. Flipping it is now a legitimate act for whoever holds the sandbox
credentials and can watch the first live payout — and it stays a reviewed code change because that is
exactly the moment somebody should be reading the comment.

### 2. Not closeable by a commit — these are the blockers

| Blocker | What it needs | Consequence today |
|---|---|---|
| Deploy (`GAP-001`) | A `FIREBASE_SERVICE_ACCOUNT` repo secret | Nothing has ever been deployed. The rules in this repo are **not live**. |
| Release signing (`GAP-018`) | A keystore and owner decision | No signed release build exists. |
| Device pilot (`GAP-019`) | A phone and a person | **No Android code in this project has ever run.** Everything is compiled and read, never used. |
| Screen-reader pass (`GAP-020`) | TalkBack on a device | Accessibility is reasoned about, not experienced. |
| MoMo sandbox (`GAP-021`) | MTN sandbox credentials | No live payment has ever been made. The cashout/collection path is stubbed off pending exactly this review. |
| Terms (`GAP-024`) | A Ugandan lawyer | The agreement text and `RETENTION_CATALOGUE` statutory periods are placeholders. |
| Retention purge (`dataRights`) | The same legal review | A purge built on placeholder law would delete real identity documents. |

### 2a. The code side is now empty of known gaps

As of this round the reachability register holds **zero** entries: every public view-model function has a
screen, every exposed state has a reader, and both are enforced by guards that were each proven to fail
on the defect they were written for. That is a meaningful line to have reached, and it is the *end* of
what static analysis can settle. Two things follow from it that matter more than the number:

- **A green tree is not a working app.** Every one of these fixes is compiled, unit-tested and read —
  never run. The KYC submission uploads real bytes under a real rules prefix and has been executed by
  nothing. The review list queries Room through a DAO that has never returned a row to a rendered
  screen. `check_lint_report` is still red because there is no JDK in this environment to produce its
  report, so the one Android-static gate that inspects the *built* artifact has not run here at all.
- **The remaining blockers are the kind a commit cannot reach.** They are listed below and they are all
  credentials, hardware, or a professional's judgement. The correct next action is not another pass over
  the source.

### 2b. Same race, second money path — and then a rule instead of a third finding

Chasing the payout defect (AUDIT-R39) meant reading the collection path, which was already correct:
`reserveCollectionTransaction` validates the job *inside* the transaction that claims. Reading the
refund path next found the same check-then-act shape a second time — `performEscrowRefund` read the
refunds table, asked MTN, and wrote afterwards — so two concurrent resolutions of one dispute could
refund a resident twice, with each row looking legitimate. It is claimed with `create()` now
(AUDIT-R39b/R39c).

Two defects of one shape is where a third is assumed to exist. `check_money_moves_are_claimed.mjs`
now asserts the property directly: every provider call that can move money must hold a durable claim
first, with status reads exempt. Three findings and one already-correct path collapsed into one rule.

What that guard does **not** cover is written into it, not left for somebody to assume: it sees one
function body, and the payout claims and asks in different files, so that pairing stays
`check_payout_enablement.mjs`'s job. The refund switch had no guard at all until this round — it could
have been flipped on with nothing watching.

### 2c. The gap inside the fix: code that had never executed

Three rounds of money-path work exposed a pattern worth naming, because it is the most useful thing
this audit produced and it is not any single defect.

The payout reservation was fixed, reviewed and green. It had never run. The function lived as a
closure inside `buildPayoutDeps`, unreachable from a test, and the unit tests exercised a doubled
`PayoutDeps` -- so the transaction, the `create()`, the compare-and-set and the pinning were all
*described* by tests that could not possibly fail if they broke.

The refund claim was worse. It sat behind `REFUNDS_ENABLED = false`, and every refund test exercises
the disabled branch and stops at the gate. A double-refund defence written, reviewed, committed --
and never executed once in the lifetime of the repository.

Both are now extracted into `payoutReservation.ts` and `refundReservation.ts`, the same shape
`collectionReservation.ts` already used, and both are executed against real Firestore with
eight-way concurrency. The refund claim's four tests were its first execution ever. That is the
distinction worth keeping: a test suite that pins counts and quotes guards tells you what has been
*read*, not what has *run*.

Two guards were also wrong in opposite directions and both were caught by trying to break them:
`check_money_moves_are_claimed` failed on correct extracted code until taught to follow the helper,
and `check_payout_enablement`'s refund detector did the same -- found only by flipping the switch on
*correct* code and watching it complain. A guard that cries wolf on correct code gets switched off.

### 2d. A guard I did not read, and eleven indexes that were never missing

The most instructive mistake of this audit, recorded because the failure mode is a live risk for
anyone continuing here.

I decided eleven Firestore queries were missing composite indexes and added nine. Both halves were
wrong. Firestore serves compound **equality** filters by merging single-field indexes — the docs list
`where("state","==","CO").where("name","==","Denver")` under "Queries supported by single-field
indexes" and state that "`in` and `==` clauses use the same index". Every case I flagged was
equality-and-`in` with no `orderBy` and no range.

The damage would have been real and invisible: Firestore **refuses** an unnecessary composite with
HTTP 400 and aborts the whole `firebase deploy`. Nine bogus indexes would have broken every deploy,
while the CI check I wrote to justify them kept passing — because it measured my wrong belief instead
of the rule.

And `scripts/check_firestore_indexes.mjs` already existed: 439 lines, a selftest, wired into CI, and
it reported "12 queries need a composite index, all covered; 12 declared, all needed" **before** I
touched anything. It even encoded the rejection direction I had not thought about. I overwrote it
without running it, which is how a 439-line guard with two halves became a 171-line guard with one.

The lesson is not "be more careful". It is that a repository dense with guards makes it easy to assume
a missing guard is a missing check, when the check may exist and may already be right. Read the guard
that covers the file you are about to change — and run it against your hypothesis before writing code
that assumes the hypothesis is true.

Everything above is reverted; the tree is byte-identical to the commit before the mistake. The one
real residue is a harmless imprecision: the guard reads `in` as an equality. For every shape this
repository uses that resolves correctly, and no query here combines two `in` filters, so it is
documented and left alone rather than "fixed" by editing the part that was right.

### 3. The honest summary

The code side is in better shape than the numbers suggest and the product side is in worse shape than
the test suite suggests. A green CI on this project means "the parts that can be checked without running
the app are correct". It does not mean a person can sign up, get hired, be paid and be made safe — that
chain has never been walked end to end by anyone, on any device.

**`NOT READY FOR PRODUCTION` is not a stale label.** It is the accurate description of a codebase whose
entire evidence base is static.
## Open defects found by the 2026-11-24 verification round

Two findings the compilers and the new contract-parity guard produced. The first is fixed and guarded;
the second is **open** and deliberately left open.

### FIXED — the admin dispute queue could never be opened

`getDisputesQueue` requires `purposeRef` server-side: it refuses with `NO_PURPOSE` and writes a DENIED
line to the hash-chained sensitive-read ledger, because the queue returns both parties' statements and
evidence references. `CallableContracts.kt` declared only `status`, so `payload()` refused to carry the
purpose and the server refused every call. `AdminDisputeArbitrationSheet` therefore showed
"0 dispute(s) pending" forever, and the failure was indistinguishable from an empty queue.

Fixed end to end — contract, `FirebaseService`, repository, ViewModel (`adminDisputeError` added so a
failure is visible), and the sheet, which now asks for a reason and will not load without one. Covered by
two new JVM-style assertions and by `check_contract_field_parity.mjs`, which was demonstrated to fail when
the field is removed again.

### FIXED — `setWorkerActivationStatus` recorded no reason at all

`functions/src/index.ts` recorded the decision with `reason: data?.reason`, so the audit line for
activating or suspending a worker — the gate on their income — was meant to say why. The client contract
declared only `userId` and `activate`, so `payload()` dropped the field and **every** `WORKER_ACTIVATE` /
`WORKER_SUSPEND` row was written without a reason. `buildAdminAuditRecord` omits an absent reason rather
than storing `undefined`, so the row was not malformed; it was simply silent.

Fixed where the rule belongs, in both places:

- **`functions/src/admin.ts`** — `ACTIONS_REQUIRING_REASON` names the two actions, `sanitizeReason`
  normalises the text (control characters stripped, whitespace collapsed, bounded at 500 without
  splitting a surrogate pair), and `buildAdminAuditRecord` **throws** for those two actions when the
  sanitised reason is shorter than the minimum. That builder is the funnel every administrative decision
  passes through, so a later caller cannot walk past the rule.
- **`setWorkerActivationStatus`** — reads, sanitises and validates `data?.reason` as part of argument
  validation, which runs before the capability gate by this callable's documented ordering, and before
  any write. A refusal therefore leaves nothing to compensate: verified on the data, not just the code.
- **`resolveDispute`** — the other writer of `WORKER_SUSPEND` does not have an operator typing a reason;
  it has the dispute being decided. Its fallback is now sanitised and still satisfies the rule, so a
  legitimate suspension through arbitration cannot fail its audit.
- **Client** — the contract requires `reason`; `FirebaseService`, the repository and the ViewModel thread
  it through; `ActivationReasonLogic` holds the same bounds as the server (pinned by a JVM test); and
  `AdminVerificationQueueSheet` gained Activate/Suspend controls with a reason field.

**The deeper half of the same defect:** the operator sheet had no suspend/activate control at all, so even
a correct backend was unreachable — the same "built, tested, no caller" class as `reportIncident`. The
buttons are now there, and the ViewModel method they need finally has one.

Covered by `functions/test/callables/workerActivationReason.test.mjs`, which adds twenty cases, and
`app/src/test/java/com/example/ActivationReasonLogicTest.kt`, which adds eleven. The parity between the TypeScript
and Kotlin sanitisers is checked by executing both over the same inputs; they agree on every case.

### OPEN — `getPendingVerificationQueue` page size is server-only

`limit` is read server-side with a default of 50 and a clamp of 100, and the client deliberately does not
choose. Recorded so the next reader does not mistake the allow-list entry for an oversight.

