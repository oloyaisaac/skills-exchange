# Test results — audit dated 2027-01-02

**Target:** current dirty worktree on `arena/15535ed2-skills-exchange`, HEAD `6bb7113e4ca913b5566c9ad837cf9b29ce271a33`. These are commands run for this audit, not copied from the November report. Tests ran with pre-existing uncommitted source/test edits intact; no source files were changed by this audit.

## Executed locally

| Command | Result | What it establishes | What it does not establish |
|---|---|---|---|
| `npm --prefix functions run build` | **PASS** — TypeScript `tsc` exited 0. | The current Functions TypeScript source builds in this environment. | No deployment, Emulator, provider, or connected Firestore result. |
| `npm --prefix functions run lint` | **PASS** — ESLint with `--max-warnings=0` exited 0. | The current Functions TypeScript source passes configured lint. | No Android lint/Gradle task or CI artifact gate. |
| `npm --prefix functions test` | **PASS: 3,266 passed; 0 failed, 0 skipped.** The `test:fresh` build-artifact freshness check also passed. | Aggregate local Node tests in `functions/test/*.test.mjs` and `functions/test/callables/*.test.mjs` pass against the current worktree. | This script does not execute the handler Emulator suites, Firebase Rules/Storage Emulator, deployed Firebase, Android, real SMS/FCM, real MoMo, or money movement. Mock/fake tests are not provider acceptance. |
| `npm --prefix admin-dashboard run build` | **PASS** — TypeScript check and Vite production build succeeded; 2,260 modules transformed. | The current read-only dashboard frontend builds. | No Vercel/Firebase deployment, live authentication, named operator or production acceptance. |
| `npm --prefix admin-dashboard test` | **PASS: 18 tests across 3 files.** | Current dashboard domain/access/callable-client unit tests pass. | No backend callable/Emulator/device/operator workflow execution. |
| `node scripts/check_story_status.mjs` | **PASS** — 403 stories, single vocabulary; DONE evidence/UNVERIFIED reasons and `TASKS.md` row consistency guard passed. | Current PRD/task-table structural consistency as implemented by this guard. | No implementation acceptance or correctness verification for 403 stories. |
| `node scripts/check_story_coverage.mjs` | **PASS** — 403 stories across 34 areas. | Current story/area coverage structure passes the guard. | No end-to-end test coverage guarantee or story promotion. |
| `node rules-test/storage.rules.check.mjs` | **PASS** — structural check reports 10 blocks and 10 headers. | Storage rules structure/parity checks performed by this script pass. | No rules parsing/evaluation against the Emulator; no observed HTTP 403 or permission behavior. |
| `node scripts/check_staging_configuration.mjs` | **PASS** — alias/workflow target shape accepted. | Current repo configuration includes a non-production staging alias selectable by the deploy workflow. | It explicitly does not prove that the staging project exists, is provisioned, or was deployed. |

The local test output reports the Functions suite total as **3,266**, although the TAP output's outer subtest numbering is not itself a one-to-one story count. The test total is not compared to or used as a PRD story-completion metric.

## Not run / not established

- `npm --prefix functions run test:handlers`, `npm --prefix functions run test:sos`, or Rules Emulator behavior: not run. The environment lacked Java/JDK and Firebase CLI, so the required emulator/runtime was unavailable.
- `npm --prefix rules-test test`: not run against an Emulator.
- Android Gradle build, Android unit/Robolectric/instrumentation tests, release build/signing, or connected device testing: not run. `java`, `javac`, `gradle` and `adb` were unavailable.
- Firebase project query, staging provisioning, rules/index/functions/storage deployment, live App Check, backup export, scratch restore, rollback drill or field pilot: not run.
- GitHub PR checks/CI results were not queried. Arena context states the PR is `pr_open`; that is not a current CI result.
- No SMS/OTP/FCM provider request or handset-delivery test; no MTN MoMo/provider request; no collection verification, reconciliation, escrow/fund holding, refund, payout or money movement.
- No legal review, regulator filing, named operator provisioning, staffed SOS/support drill, or real applicant/KYC/training/activation workflow.

## Environment and interpretation

The following executables were absent: `java`, `javac`, `gradle`, `firebase`, `adb`. Node was `v22.22.3`; npm was `10.9.8`.

Generated build output was not included as an audit deliverable. A passing build, local unit suite, structural rule check or configuration guard supports only that check's declared scope. It does not establish an external environment or user-facing journey, and it did not change a PRD status. For source gaps and open acceptance evidence, see [Integration Gaps](INTEGRATION_GAPS_2027-01-02.md); for readiness gates see [Pilot Readiness](PILOT_READINESS_2027-01-02.md).
