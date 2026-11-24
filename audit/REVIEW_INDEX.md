# PRODUCTION READINESS AUDIT — Review Index

**Assignment:** complete source-code investigation, 30 review areas, strict sequential order.
**Method:** source code and executable configuration are the only evidence. No `.md` claims used to
decide status (see `audit/AUDIT_METHOD.md`).
**Rule:** exactly one reviewer may be `IN PROGRESS` at a time. A reviewer reaches `REPORT VERIFIED`
before the next begins.

Allowed statuses: `NOT STARTED` · `IN PROGRESS` · `INVESTIGATION COMPLETE` · `REPORT VERIFIED`

| # | Review area | Status | Report |
|---|---|---|---|
| 1 | Project Architecture and Application Structure | **REPORT VERIFIED** | `audit/REVIEWER_01.md` |
| 2 | Authentication | **REPORT VERIFIED** | `audit/REVIEWER_02.md` |
| 3 | User Profiles and Account Management | NOT STARTED | — |
| 4 | User Roles and Permissions | NOT STARTED | — |
| 5 | Worker Registration | NOT STARTED | — |
| 6 | Worker Verification | NOT STARTED | — |
| 7 | Skills and Service Categories | NOT STARTED | — |
| 8 | Client Job Creation | NOT STARTED | — |
| 9 | Job Discovery and Matching | NOT STARTED | — |
| 10 | Quotes and Bidding | NOT STARTED | — |
| 11 | Job Lifecycle and Status Management | NOT STARTED | — |
| 12 | Booking and Scheduling | NOT STARTED | — |
| 13 | Location and Mapping | NOT STARTED | — |
| 14 | Photos and File Uploads | NOT STARTED | — |
| 15 | Messaging and Communication | NOT STARTED | — |
| 16 | Notifications | NOT STARTED | — |
| 17 | Payments and Financial Transactions | NOT STARTED | — |
| 18 | Escrow and Job Completion Protection | NOT STARTED | — |
| 19 | Reviews and Ratings | NOT STARTED | — |
| 20 | Admin System | NOT STARTED | — |
| 21 | Database and Data Integrity | NOT STARTED | — |
| 22 | Firebase and Backend Architecture | NOT STARTED | — |
| 23 | Security and Privacy | NOT STARTED | — |
| 24 | Offline Functionality and Synchronization | NOT STARTED | — |
| 25 | Error Handling and Reliability | NOT STARTED | — |
| 26 | User Interface and User Experience | NOT STARTED | — |
| 27 | Performance and Resource Management | NOT STARTED | — |
| 28 | Testing and Quality Assurance | NOT STARTED | — |
| 29 | Build, Release and Deployment | NOT STARTED | — |
| 30 | Complete End-to-End Production Readiness | NOT STARTED | — |

**Progress:** 2 of 30 `REPORT VERIFIED` · 0 `IN PROGRESS` · 28 `NOT STARTED`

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
| R2 | R16 | Push-token deletion on logout implies registration exists; FCM delivery and registration are R16's scope. |

## Release blockers found so far

| Found in | Blocker |
|---|---|
| R2 | **F-2.7** — root `google-services.json` is tracked, invalid (`mobilesdk_app_id` contains non-hex `g`–`k`, no `api_key`), absent from both PR commits but present in `main`, and fails `check_repo_hygiene.mjs`, turning the Documentation-checks and Supply-chain jobs red on `main`. |

## Local execution limits (established once, used by every reviewer)

Commands actually run in this environment:

| Command | Result |
|---|---|
| `node --version` / `npm --version` | `v22.22.3` / `10.9.8` — available |
| `java`, `javac`, `gradle`, `adb` | **not installed** |
| `ANDROID_HOME` | unset, no SDK directory |
| `cd functions && npm ci` | completed |
| `cd functions && npm run build` | exit 0 (tsc clean) |
| `cd functions && npm test` | **349 tests, 349 pass, 0 fail** |
| `node scripts/check_*.mjs` (18 guards) | 17 pass, 1 fail (`check_lint_report.mjs` — needs a Gradle lint artefact) |

**Consequence:** Android compilation, unit tests, lint and instrumentation **cannot be run in this
environment**. Every Android claim in this audit is therefore static-analysis evidence plus, where
available, a cited CI run id. This limitation is restated in each report rather than buried.
