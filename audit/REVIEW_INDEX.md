# PRODUCTION READINESS AUDIT — Review Index

**Assignment:** complete source-code investigation, 30 review areas, strict sequential order.

> **Status:** this is the index of a **completed, dated audit round**, not current project status.
> Its 30 reviews were executed against the source as it stood during that round. For current status read
> `prd.json`, `TASKS.md` and `docs/DOCUMENT_MAP.md`. The figures in the "at audit start" column below are
> updated with the current value so a reader can see how far the tree has moved since; the historical
> figures are kept beside them rather than overwritten.
**Method:** source code and executable configuration are the only evidence. No `.md` claims used to
decide status (see `audit/AUDIT_METHOD.md`).
**Rule:** exactly one reviewer may be `IN PROGRESS` at a time. A reviewer reaches `REPORT VERIFIED`
before the next begins.

Allowed statuses: `NOT STARTED` · `IN PROGRESS` · `INVESTIGATION COMPLETE` · `REPORT VERIFIED`

| # | Review area | Status | Report |
|---|---|---|---|
| 1 | Project Architecture and Application Structure | **REPORT VERIFIED** | `audit/REVIEWER_01.md` |
| 2 | Authentication | **REPORT VERIFIED** | `audit/REVIEWER_02.md` |
| 3 | User Profiles and Account Management | **REPORT VERIFIED** | `audit/REVIEWER_03.md` |
| 4 | User Roles and Permissions | **REPORT VERIFIED** | `audit/REVIEWER_04.md` |
| 5 | Worker Registration | **REPORT VERIFIED** | `audit/REVIEWER_05.md` |
| 6 | Worker Verification | **REPORT VERIFIED** | `audit/REVIEWER_06.md` |
| 7 | Skills and Service Categories | **REPORT VERIFIED** | `audit/REVIEWER_07.md` |
| 8 | Client Job Creation | **REPORT VERIFIED** | `audit/REVIEWER_08.md` |
| 9 | Job Discovery and Matching | **REPORT VERIFIED** | `audit/REVIEWER_09.md` |
| 10 | Quotes and Bidding | **REPORT VERIFIED** | `audit/REVIEWER_10.md` |
| 11 | Job Lifecycle and Status Management | **REPORT VERIFIED** | `audit/REVIEWER_11.md` |
| 12 | Booking and Scheduling | **REPORT VERIFIED** | `audit/REVIEWER_12.md` |
| 13 | Location and Mapping | **REPORT VERIFIED** | `audit/REVIEWER_13.md` |
| 14 | Photos and File Uploads | **REPORT VERIFIED** | `audit/REVIEWER_14.md` |
| 15 | Messaging and Communication | **REPORT VERIFIED** | `audit/REVIEWER_15.md` |
| 16 | Notifications | **REPORT VERIFIED** | `audit/REVIEWER_16.md` |
| 17 | Payments and Financial Transactions | **REPORT VERIFIED** | `audit/REVIEWER_17.md` |
| 18 | Escrow and Job Completion Protection | **REPORT VERIFIED** | `audit/REVIEWER_18.md` |
| 19 | Reviews and Ratings | **REPORT VERIFIED** | `audit/REVIEWER_19.md` |
| 20 | Admin System | **REPORT VERIFIED** | `audit/REVIEWER_20.md` |
| 21 | Database and Data Integrity | **REPORT VERIFIED** | `audit/REVIEWER_21.md` |
| 22 | Firebase and Backend Architecture | **REPORT VERIFIED** | `audit/REVIEWER_22.md` |
| 23 | Security and Privacy | **REPORT VERIFIED** | `audit/REVIEWER_23.md` |
| 24 | Offline Functionality and Synchronization | **REPORT VERIFIED** | `audit/REVIEWER_24.md` |
| 25 | Error Handling and Reliability | **REPORT VERIFIED** | `audit/REVIEWER_25.md` |
| 26 | User Interface and User Experience | **REPORT VERIFIED** | `audit/REVIEWER_26.md` |
| 27 | Performance and Resource Management | **REPORT VERIFIED** | `audit/REVIEWER_27.md` |
| 28 | Testing and Quality Assurance | **REPORT VERIFIED** | `audit/REVIEWER_28.md` |
| 29 | Build, Release and Deployment | **REPORT VERIFIED** | `audit/REVIEWER_29.md` |
| 30 | Complete End-to-End Production Readiness | **REPORT VERIFIED** | `audit/REVIEWER_30.md` |

**Progress:** 30 of 30 `REPORT VERIFIED` · 0 `INVESTIGATION COMPLETE` · 0 `IN PROGRESS` · 0 `NOT STARTED`

## Cross-references (findings owned by another reviewer)

Recorded here so the current reviewer is never abandoned to chase them.

| Seen in | Belongs to | Observation |
|---|---|---|
| R1 | R2 | `FirebaseService.attachPhoneAuthActivity(this)` is called from `MainActivity.onCreate` and detached in `onDestroy` — phone auth depends on a live Activity. Needs verification in R2. |
| R1 | R23 | `CALL_PHONE`, `RECORD_AUDIO`, `CAMERA`, `READ_MEDIA_IMAGES` all declared; each needs a permission-use justification check in R23. |
| R1 | R17/R18 | `requestServerWalletCashout` states "Server cashouts are currently disabled pending payout safety review" — payment path reachability must be established in R17/R18, not assumed here. |
| R1 | R29 | `applicationId = "com.aistudio.skillsexchange.nxptvq"` (an AI-Studio generated id) with `compileSdk 37`. Identity and signing must be reviewed in R29. |
| R1 | R28 | Only 1 instrumentation test file (`ExampleInstrumentedTest.kt`); no on-device UI test coverage. Quantify in R28. |

| R2 | R20 | `isAdmin()` is a custom claim used throughout the rules; whether an operator can actually be granted and use it is R20's scope. |
| R2 | R22 | App Check is enforced on callables but **not** visibly on direct Firestore/Storage access; whether `request.app` is checked in the rules is R22's scope. |
| R2 | R23 | Local session trust (DataStore `isAuthenticated` gates UI) is a security finding to consolidate in R23. |
| R2 | R29 | A duplicate, syntactically impossible `google-services.json` sits at the repo root, is tracked, is not in `.gitignore`, and **breaks CI on main** (run `45458029642`). Must be removed in R29. |
| R9 | R7 | F-9.4 is F-7.1 from the browse side; the vocabulary defect is shared. |
| R9 | R13 | Location and distance semantics, GPS availability. |
| R9 | R17 | The UGX-vs-unit confusion in the rate band is a money-unit defect. |
| R9 | R11 | F-9.6 — jobs feed has no status predicate. |
| R8 | R9 | F-8.1/F-8.3 are discovery and dispatch failures; matching is R9's scope. |
| R8 | R11 | Doorstep-PIN verification and transition legality. |
| R8 | R16 | F-8.3 — the new-job notification channel is inert. |
| R8 | R18 | `onJobCreated` dispatch is escrow-adjacent. |
| R7 | R8 | `QuickRequestDrawer` picks job categories from the seven-token trade-family list, not the catalogue's five categories. |
| R7 | R9 | F-7.1 is the browse-filter failure; matching/ranking is R9's scope. |
| R7 | R10 | `qualExpected` and the dead `primaryEligible`/`additionalEligible` flags relate to quote gating. |
| R7 | R17 | `typicalRateUgx` may constrain money; R17's scope. |
| R7 | R29 | Hard-coded 125-entry catalogue, dead flags and a dead compatibility pair are release-hygiene items. |
| R6 | R3 | F-6.2 — `nationalIdNumber` is never uploaded, which makes the server-side NIN half of the self-guarantor check inert. |
| R6 | R7 | `service_providers.kycStatus` is the catalogue-side flag and the only KYC field anything writes. |
| R6 | R14 | F-6.6 — an owner can overwrite verification evidence in Storage after approval. |
| R6 | R22 | F-6.1 needs emulator reproduction; no deploy pipeline exists. |
| R6 | R23 | Guarantor third-party PII handling (masked NINs, salted fingerprints, short-TTL URLs) is a genuine strength to record. |
| R5 | R6 | F-5.1/F-5.5/F-5.6 — the registration→verification handoff is broken: `user_profiles.workerKycStatus` is never promoted to `APPROVED`, four KYC stores are unreconciled, and the Firestore `worker_kyc` document is never created. F-5.3 (unconstrained `create`) also restated there. |
| R5 | R7 | F-5.5 — `service_providers.kycStatus` is the catalogue-side KYC flag. |
| R5 | R17 | Activation confers bidding rights; money boundary. |
| R5 | R22 | F-5.3/F-5.6 need emulator + deployment-pipeline confirmation. |
| R5 | R29 | F-5.4 — five dead registration methods including `approveKyc`, a latent self-approval backdoor. |
| R4 | R6 | F-4.1/F-4.2 — `worker_kyc` and `worker_training` are owner-`create`/owner-`update` with **no field guard**, so KYC approval and training completion are self-forgeable. R6 owns remediation. |
| R4 | R7 | F-4.6 — `providers/{uid}` owner-write is unconstrained; the client payload happens to omit `isActivated`/`kycStatus`. |
| R4 | R10 | F-4.7 — `submitQuoteInternal` has no worker-authorization check; the only gate is in `VM.submitQuote`. |
| R4 | R22 | F-4.3 — Case 1 (`REQUESTED → ACCEPTED_FUNDED`) does not pin `assignedProviderId`; needs emulator reproduction. Also: no deploy pipeline exists for `firestore.rules`. |
| R4 | R20 | Admin claim provisioning and operator lifecycle. |
| R3 | R6 | `workerKycStatus` is forced to `"UNVERIFIED"` when a profile is restored/created rather than read back from the server; whether verification survives a device change is R6's scope. |
| R3 | R17 | `walletBalanceDisplay` defaults to `185.0` on the profile entity; its (non-)relationship to the ledger is R17's scope. |
| R3 | R22 | `touchesPrivilegedUserFields()` (`firestore.rules:100-103`) does **not** include `nationalIdNumber`, so an owner can rewrite their own national ID via a direct client write. Consolidate in R22. |
| R3 | R23 | F-3.1/F-3.2 — a hard-coded persona (`Sarah Namukasa`, `UG-8829104-B`, `+256 772 198 420`) is inherited by real accounts. Privacy findings list in R23. |
| R3 | R29 | Entity-level persona defaults should be removed before a release build; release hygiene. |
| R2 | R16 | Push-token deletion on logout implies registration exists; FCM delivery and registration are R16's scope. |

## Release blockers found so far

| Found in | Blocker |
|---|---|
| R11 | **F-11.1** — the secured state machine accepts none of the statuses the app writes. `addJobPost` writes `"Requested"` (`Repo:641`); seeds write `"Accepted"`/`"In Progress"`/`"Review"`/`"Completed"`; `JobStatus` contains none of these, so `fromValue` returns `null`, `isJobTransitionAuthorized` fails closed at `:2767` and `isValidTransition` at `:55`. The only status changes that can pass the boundary are cancel/dispute on a row that already holds an enum value. |
| R11 | **F-11.2** — three writers set `job_posts.status` with raw SQL, bypassing authorization, structural checks and the audit row: `Daos.kt:106` (`assignProvider` → `'Accepted'`), `Daos.kt:124` (`verifyDoorstepPin` → `'In Progress'`), `Repo:776` (escrow mapping). `JobStatusAuditEntity` therefore records no row for any normal job progression. |
| R10 | **F-10.1** — an accepted quote never reaches the job. `respondToQuoteInternal` sets `JobQuoteEntity.status='ACCEPTED'` and stops; `grandTotal` is written only at creation (`Repo:654`) and in seeds. `EscrowAndProofSheet.kt:127` charges `job.grandTotal`. The worker's quoted price therefore has **no financial effect**: the resident pays their own original budget whatever the quote said. The UI says so: "Quote response saved on this device." (`MainScreen.kt:787`). |
| R10 | **F-10.2** — `assignProvider` (`Daos.kt:106`) sets `assignedProviderId`/`assignedProviderName`/`status`/`escrowStatus` but **never `assignedProviderUid`**, and no code anywhere assigns that field. `getJobsVisibleTo` (`Daos.kt:72-74`) admits a non-open job only via `assignedProviderUid`. So the instant a job is hired it leaves the open-work branch and its own worker loses sight of it. |
| R9 | **F-9.1/F-9.2** — the provider browse feed is permanently empty because of **two independent always-false predicates**: `provider.hourlyRate` is compared against the hard-coded band `20.0..120.0` (`FilterState` defaults `VM:65-66`, and `setRateRange` has zero callers) while real hourly rates are 148,000–333,000 UGX; and `matchActivated` requires `provider.isActivated` (`:649`), a field with **no writer anywhere** (`Entities.kt:155` defaults it false). Fixing either alone still yields an empty feed. |
| R8 | **F-8.3** — `onJobCreated` queries providers by `neighborhood` **and** `kycStatus == "APPROVED"` (`index.ts:1902-1906`), but `syncProviderToFirestore` (`FirebaseService.kt:929-941`) writes an 11-field payload that omits `kycStatus`. The compound query can never match, so no SMS job alert is ever dispatched. |
| R8 | **F-8.6** — `ServiceProviderEntity.kycStatus` defaults to `"APPROVED"`, so the 8 seeded demo providers are browseable, while the only production writer sets `"PENDING_REVIEW"` (`VM:2100`) and nothing ever promotes a real worker. The marketplace shows demo workers and never real ones. |
| R8 | **F-8.1** — a job can be created with `district = "Current Location"` (the `FilterState` default, `VM:62`); `postQuickJob` never validates it, `addJobPost` never validates it, and the drawer's `canContinue` gate only checks title/description/budget (`QuickRequestDrawer.kt:516-520`). The job is then posted into a district that matches no provider. |
| R8 | **F-8.2** — every job is stamped `momoPhoneNumber = "+256 772 198 420"` (`Repo:656`), a number belonging to nobody, and synced to Firestore. Not a live money bug because `initiateMoMoCollection` fails closed, but it is a data-correctness and privacy defect on every job document. |
| R7 | **F-7.1** — the browse category filter uses a seven-token trade-family vocabulary (`Plumbing, Electrical, Mechanic, Tutoring, Cleaning, Carpentry, Gardening`) and compares it by exact string equality (`VM:645`) against a provider `category` seeded from the catalogue's five categories (`Construction, Cleaning, Technology, Automotive, Personal`). `Mechanic` appears nowhere in the 125-entry catalogue; `Cleaning` is a category but not a family; `Plumbing` is a family but never a category. Six of seven filter chips therefore empty the marketplace. Root cause: two vocabularies, no shared type (F-7.1/F-7.5). |
| R7 | **F-7.2** — `saveWorkerSkills`'s docstring promises a "Room + Firestore mirror" but `saveUserIdentity` writes a fixed 11-field map containing neither `primarySkill` nor `additionalSkillsCsv`, so worker skills are destroyed by a reinstall or device change. |
| R6 | **F-6.3** — there is no functioning identity-verification submission at all. `VM.submitWorkerKycVerification` (`:2088`) needs a `service_providers` row that no registration path creates (only seed paths write that table), the KYC status is never promoted (F-5.1), and the Firestore `worker_kyc` document is never created (F-6.2). The rules, storage prefixes and review UI all exist; the submitting client does not. |
| R5 | **F-5.1** — the worker registration journey terminates in a state nothing can produce. `user_profiles.workerKycStatus` has exactly one writer (`Daos.kt:406`), whose only repository wrapper (`Repo:536`) has **zero callers**; `activateWorker` requires `APPROVED` and is reachable only through `activateWorkerWithGate`, also with zero callers; the live admin callable `setWorkerActivationStatus` writes nothing back to the profile row; and `toUserProfileEntity` (`FirebaseService.kt:1845`) resets the field to `UNVERIFIED`. An approved worker can therefore never reach the dashboard (F-5.1, F-5.5, F-5.6). |
| R4 | **F-4.1/F-4.2** — `firestore.rules:109` allows `create` on `worker_kyc/{own uid}` with no field validation, and `:120` allows owner `update` on `worker_training`; `kycStatus` appears exactly once in the rules file (line 85, inside a helper). Any authenticated user can therefore assert their own KYC approval and training completion to the admin console and defeat `setWorkerActivationStatus`'s preconditions. |
| R3 | **F-3.1** — a brand-new account inherits a hard-coded national ID (`UG-8829104-B`), MoMo number (`+256 772 198 420`) and `walletBalanceDisplay = 185.0` from `UserProfileEntity`'s defaults (`Entities.kt:518-552`); `resolveAuthenticatedProfile` (`VM:3298`) and `toUserProfileEntity` (`FirebaseService.kt:1838`) both leave them unset. Not uploadable to Firestore (`saveUserIdentity` sends an explicit 11-field map) and the balance has no UI reader, but the identity fields are displayed as the user's own. |
| R2 | **F-2.7** — root `google-services.json` is tracked, invalid (`mobilesdk_app_id` contains non-hex `g`–`k`, no `api_key`), absent from both PR commits but present in `main`, and fails `check_repo_hygiene.mjs`, turning the Documentation-checks and Supply-chain jobs red on `main`. |

## Local execution limits (established once, used by every reviewer)

> **This table is a snapshot taken at the start of the audit and is kept as a record.** The two counts
> have both moved a long way since: as of `ea94a35` the backend suite is **405 tests, 405 pass** and
> there are **149 guards** (REM-091 added `check_alert_kinds.mjs`, which fails when a job writes an
> alert `kind` into `sms_admin_alerts` that the one reader of that collection does not fetch -- three
> alert kinds were already in that state, written hourly and shown to nobody; REM-087 added `check_pure_suite_isolation.mjs`, which fails when a pure-core test loads `lib/index.js` -- that leaves every test passing while the 90% coverage floor goes red, which is what happened at PR #175 and again at REM-086; REM-086 added `check_retention_targets.mjs`, which fails when a retention row names a collection or timestamp field nothing writes -- the sweep's query then matches nothing for ever, which is indistinguishable at runtime from "nothing is old enough"; REM-084 added `check_handler_registration.mjs`, which fails when a handler test calls `callable.x` and `x` was never added to the registry -- the test then throws on its first line on the emulator while the count check reports a test that exists; the consent-claims round added `check_consent_claims.mjs`, which fails when a compliance table claims a consent capability the code does not have -- it caught a row saying optional marketing consent was IMPLEMENTED while only an UNWIRED pure core modelled it; REG-007 added `check_state_is_rendered.mjs`, which asks whether an exposed view-model state has a reader, not just whether a function has a caller; GAP-006 added `check_orphaned_exports.mjs` and MSG-017 added `check_secret_mounting.mjs` and `check_unresolved_conflicts.mjs` (R16-5 added `check_ci_integrity.mjs` to the 78 recorded at `ea94a35`; T48 added `check_hardcoded_surfaces.mjs`; the compile-red round added `check_kotlin_file_shape.mjs`; T47 added `check_text_overflow.mjs` and `check_version_display.mjs`; the quote-rule round added `check_rules_status_vocabulary.mjs`; OBS-009 added `check_fab_clearance.mjs`; the 2026-11-24 audit added `check_string_localisation.mjs`; REM-009 added `check_staging_configuration.mjs`; REM-053/059 added `check_maps_key_wiring.mjs` and `check_money_path_reporting.mjs`; the callable-reachability round added `check_contracts_are_called.mjs` and `check_viewmodel_functions_are_called.mjs`; REM-118 added `check_job_transition_parity.mjs`, which fails when the server's job state machine and the Kotlin one disagree edge by edge, and `check_rules_worker_identity.mjs`, which fails when a rule gates on a catalogue id where only a uid can ever match; REM-120 added `check_dispute_resolution_policy.mjs`, which fails when the dispute callable's resolution vocabulary and the pure policy disagree, when the callable stops consulting the policy, or when it writes the raw request instead of the permitted decision; the compile-red round added `check_kotlin_escapes.mjs`, which fails on any malformed escape in any Kotlin string literal -- `Regex("^\d{4}$")` in a regular literal is not valid Kotlin, and one such line took down both Android jobs on 2026-11-24).
> Re-read them from the tree, not from here — `node scripts/check_guard_wiring.mjs`
> prints the live guard count. The environment limits below are still true and are why every Android
> claim in this audit is static analysis plus a cited CI run id.

Commands actually run in this environment:

| Command | Result |
|---|---|
| `node --version` / `npm --version` | `v22.22.3` / `10.9.8` — available |
| `java`, `javac`, `gradle`, `adb` | **not installed** |
| `ANDROID_HOME` | unset, no SDK directory |
| `cd functions && npm ci` | completed |
| `cd functions && npm run build` | exit 0 (tsc clean) |
| `cd functions && npm test` | **349 tests, 349 pass, 0 fail** — *at audit start; now **2383** at `a871071`* |
| `node scripts/check_*.mjs` (67 guards) | 17 pass, 1 fail (`check_lint_report.mjs` — needs a Gradle lint artefact) — *at audit start; now **149 guards, 147 green** (the two failures are environmental: `check_lint_report.mjs` needs a JDK, `verify_restore.mjs` needs arguments)* |

**Consequence:** Android compilation, unit tests, lint and instrumentation **cannot be run in this
environment**. Every Android claim in this audit is therefore static-analysis evidence plus, where
available, a cited CI run id. This limitation is restated in each report rather than buried.
