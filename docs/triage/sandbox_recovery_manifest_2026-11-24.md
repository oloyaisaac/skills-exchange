# Sandbox Recovery Manifest — 2026-11-24

> **Recovery/evidence reconciliation only. No PR was created, no branch/ref changed, and no feature is claimed complete.**

## Decisions and story inventory

A–D are the only defined categories. **E remains undefined, unresolved, and unassigned.** The canonical PRD has 168 non-DONE stories, not the requested 169; no story was invented. A-D classifications are provisional.

| Measure | Result |
|---|---:|
| Canonical PRD stories | 403 |
| DONE | 235 |
| Non-DONE | 168 |
| Requested count | 169 (unresolved) |
| A / B / C / D | 33 / 41 / 67 / 27 |
| E | **UNRESOLVED — no definition or assigned story** |

The reconciled inventory is [`unfinished_story_inventory_reconciled_2026-11-24.md`](unfinished_story_inventory_reconciled_2026-11-24.md) with JSON companion [`unfinished_story_inventory_reconciled_2026-11-24.json`](unfinished_story_inventory_reconciled_2026-11-24.json). Current `prd.json` SHA-256: `83be3f93bdeeb8f3ec19fe4ce335a8e967ce51dc3fc46ab92f9f14b018283bc3`. Status counts: `{"BLOCKED": 4, "DONE": 235, "IMPLEMENTING": 15, "IN_PROGRESS": 22, "NOT_STARTED": 73, "TESTING": 15, "UNVERIFIED": 8, "VERIFICATION_PENDING": 31}`.

## Provenance and GitHub reconciliation

> **Date provenance remains unresolved:** The inventory label is 2026-11-24, but its JSON/Markdown filesystem mtimes were observed as 2026-12-28 before annotation; this manifest itself also had a 2026-12-28 mtime before final refresh. Filesystem mtimes do not prove content-generation time. Keep the date as a label only; the PRD hash binds source bytes but does not resolve chronology. Do not present it as a verified generation date or current snapshot until reconciled. GitHub separately reports PR #287 merged on 2026-12-27, also later than the supplied 2026-11-24 session/audit date.

- Branch/HEAD: `arena/15535ed2-skills-exchange` / `3a40682929f4b1a2d53dc491eb4c941a25c9a1d7`.
- `origin/main`: `140142561b91a3fa4f90976c8a184f30134c58be`; GitHub compare reports local HEAD 0 ahead / 894 behind. This checkout is shallow (two boundary commits); local `rev-list` returns 1/1 and cannot establish divergence.
- The live same-name GitHub branch is `25b2a09870efadcec9850e1ce1f384b124aacfe1`, 0 ahead / 3 behind `origin/main` by GitHub compare; it is already merged. The local `origin/arena/...` tracking ref is absent.
- Compared against origin/main blobs: 1352 files = 1215 byte-identical + 62 modified + 75 absent generated coverage files; 19 added; 81 changed/added source paths (manifest outputs excluded).
- Raw status vs old local HEAD: {'modified_vs_local_head': 220, 'deleted_vs_local_head': 4, 'untracked': 831} (1055 entries); staged: 0.
- Fresh GitHub query: zero open PRs. The Arena note says `pr_open`, but PR #287 is reported MERGED: [PR #287](https://github.com/oloyaisaac/skills-exchange/pull/287), head `25b2a09870efadcec9850e1ce1f384b124aacfe1`, merge `140142561b91a3fa4f90976c8a184f30134c58be`. It covers earlier GAP-011 receipt and GAP-015 emulator-verification work; do not duplicate it.
- GitHub reports mergedAt `2026-12-27T08:04:44Z`, later than session date `2026-11-24`; chronology conflict remains unresolved.
- No PR was opened: the latest Arena note says `pr_open`, but GitHub reports none open and the same-name branch is merged. Recovery-only remains the safe default. No commit, push, merge, branch switch, or creation occurred.

### Content preservation

The 75 main blobs absent from the checkout are under `functions/coverage/tmp/*.json` (generated coverage artifacts); none was restored or removed. Four deleted paths relative to the stale local HEAD are already absent from current `origin/main`, so they are not new deletions in this recovery pass. All other unrelated/ignored content was preserved and excluded.

## Feature scopes, evidence, dependencies, exclusions

| Scope | Related PRD state | Delivery state |
|---|---|---|
| `recovery-records-and-inventory` | `FULL-038` IMPLEMENTING (C) | `RECORDED_IN_WORKTREE_NOT_PUBLISHED` |
| `full-038-test-contract-alignment` | `FULL-038` IMPLEMENTING (C) | `VERIFIED_LOCALLY_NOT_PUBLISHED` |
| `synthetic-fixture-suppression` | `FULL-026` NOT_STARTED (C) | `SAFE_CANDIDATE_NOT_PR_READY` |
| `gps-fresh-fix-and-no-location` | `INT-003` NOT_STARTED (C), `FULL-027` NOT_STARTED (A), `FULL-025` TESTING (A) | `SAFE_CANDIDATE_NOT_PR_READY` |
| `appeal-retry-identity-and-admin-single-flight` | `GAP-015` VERIFICATION_PENDING (A) | `SAFE_CANDIDATE_NOT_PR_READY` |
| `canonical-kyc-and-worker-privilege-boundary` | `FULL-036` TESTING (B), `FULL-037` TESTING (B), `FULL-038` IMPLEMENTING (C) | `EXCLUDED_FROM_CURRENT_DELIVERY` |
| `job-dispatch-consent-and-contact` | `FULL-025` TESTING (A), `FULL-052` TESTING (B), `FULL-053` TESTING (B) | `EXCLUDED_BY_USER_SAFETY_CONSTRAINT` |
| `honest-job-posting-local-message` | `FULL-024` IMPLEMENTING (C) | `SAFE_CANDIDATE_NOT_PR_READY` |
| `chat-phone-masking` | No story mapping asserted | `SAFE_CANDIDATE_NOT_PR_READY` |
| `partial-kotlin-harness-changes` | `FULL-027` NOT_STARTED (A), `GAP-015` VERIFICATION_PENDING (A) | `NOT_EXECUTED_AND_NOT_ANDROID_EVIDENCE` |

### `recovery-records-and-inventory`

Reconciles the 168-story source snapshot, preserves 169 as unresolved and E undefined, records the test-only FULL-038 assertion correction, and maps documents. No feature status or production state was upgraded.

**Exact changed files:**
- `AGENT_STATE.md`
- `CHANGELOG.md`
- `DECISIONS.md`
- `README.md`
- `TASKS.md`
- `prd.json`
- `docs/DOCUMENT_MAP.md`
- `docs/ops/PRODUCTION_CONFIGURATION.md`
- `docs/qa/TEST_STRATEGY.md`
- `docs/triage/KAMPALA_PILOT_READINESS_2027-03-22.md`
- `docs/triage/unfinished_story_inventory_reconciled_2026-11-24.json`
- `docs/triage/unfinished_story_inventory_reconciled_2026-11-24.md`
- `docs/verification/A4_MISSING_GPS_EVIDENCE.md`
- `scripts/render_unfinished_story_inventory.py`

**Dependencies/status from current PRD:**
- `FULL-038` `IMPLEMENTING`; depends on FULL-037 (TESTING).

**Evidence:**
- Inventory renderer validated 168 source records and bound the markdown companion to the PRD hash.
- Story-status and document-map guards passed.

**Blockers/limits:**
- A-D classifications remain provisional. E is deliberately undefined and unassigned.
- Only one FULL-038 test_results entry was appended; status remains IMPLEMENTING.

### `full-038-test-contract-alignment`

Corrected a stale source-string assertion to check the current server-backed training state expression. No application behavior changed.

**Exact changed files:**
- `functions/test/callables/trainingAuthorityFlow.test.mjs`
- `prd.json`

**Dependencies/status from current PRD:**
- `FULL-038` `IMPLEMENTING`; depends on FULL-037 (TESTING).

**Evidence:**
- The initial full run failed only because the static test expected trainingStatus while FirebaseService uses trainingState.status.
- After the test-only correction, the isolated full Functions suite passed 3,051/3,051.

**Blockers/limits:**
- No trusted training evidence, Android execution, or activation was established; FULL-038 remains IMPLEMENTING.

### `synthetic-fixture-suppression`

Removes fictional bootstrap records and excludes the exact legacy sample provider/job IDs from Room browse feeds.

**Exact changed files:**
- `app/src/main/java/com/example/data/db/Daos.kt`
- `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt`
- `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt`
- `functions/test/providerFixtureContainment.test.mjs`

**Dependencies/status from current PRD:**
- `FULL-026` `NOT_STARTED`; depends on FULL-025 (TESTING).

**Evidence:**
- The static provider-fixture source-contract test passed within the selected 119/119 Node suite.

**Blockers/limits:**
- No Room DAO execution or Android/JVM test ran. Repository and ViewModel have unrelated edits; split hunks.
- Does not establish real local worker supply or review.

### `gps-fresh-fix-and-no-location`

Request-scoped GPS callbacks, freshness/accuracy validation, cancellation, optional coordinate pairs, and honest NO_LOCATION behavior.

**Exact changed files:**
- `app/src/main/java/com/example/util/GpsLocationRequestGate.kt`
- `app/src/main/java/com/example/util/LocationHelper.kt`
- `app/src/main/java/com/example/ui/components/AuthModal.kt`
- `app/src/main/java/com/example/ui/components/GpsLocationBanner.kt`
- `app/src/main/java/com/example/ui/components/TopHeaderBar.kt`
- `app/src/main/java/com/example/ui/screens/MainScreen.kt`
- `app/src/main/java/com/example/ui/screens/OnboardingScreen.kt`
- `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt`
- `app/src/main/java/com/example/data/remote/JobSyncPolicy.kt`
- `app/src/main/java/com/example/data/remote/FirebaseService.kt`
- `app/src/test/java/com/example/util/GpsLocationRequestGateTest.kt`
- `app/src/test/java/com/example/data/remote/JobSyncPolicyTest.kt`
- `functions/test/jobDispatchLocation.test.mjs`
- `functions/test/matchingEndToEnd.test.mjs`
- `firestore.rules`
- `rules-test/firestore.rules.test.mjs`
- `docs/verification/A4_MISSING_GPS_EVIDENCE.md`
- `docs/DOCUMENT_MAP.md`

**Dependencies/status from current PRD:**
- `INT-003` `NOT_STARTED`; depends on INT-001 (NOT_STARTED), INT-002 (NOT_STARTED).
- `FULL-027` `NOT_STARTED`; depends on FULL-026 (NOT_STARTED).
- `FULL-025` `TESTING`; depends on none recorded.

**Evidence:**
- Node location/NO_LOCATION tests passed as part of the selected 119/119 suite.
- PRD statuses remain INT-003 NOT_STARTED and FULL-027 NOT_STARTED.

**Blockers/limits:**
- Kotlin GPS tests, Android/JVM compile/tests, Firestore rules emulator, and physical-device scenarios were not run.
- MainScreen, ViewModel, FirebaseService, JobSyncPolicy, rules, and tests contain overlapping feature edits; hunk split required.
- No real worker was contacted.

### `appeal-retry-identity-and-admin-single-flight`

Room-backed request identity across process restart, exact server read-back, and per-account admin decision single-flight. This is an incremental client durability change, not the already-merged backend appeal feature.

**Exact changed files:**
- `app/src/main/java/com/example/data/remote/DisputeAppealReadback.kt`
- `app/src/main/java/com/example/data/repository/RoomDisputeAppealIntentStore.kt`
- `app/src/main/java/com/example/ui/viewmodel/DisputeAppealDecisionFlightGuard.kt`
- `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt`
- `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt`
- `app/src/main/java/com/example/ui/components/AdminDisputeArbitrationSheet.kt`
- `app/src/main/java/com/example/ui/screens/MainScreen.kt`
- `app/src/main/res/values/strings.xml`
- `app/src/main/res/values-sw/strings.xml`
- `app/src/test/java/com/example/data/remote/DisputeAppealStatusTest.kt`
- `app/src/test/java/com/example/data/repository/RoomDisputeAppealIntentStoreTest.kt`
- `app/src/test/java/com/example/ui/viewmodel/DisputeAppealDecisionFlightGuardTest.kt`
- `functions/test/callables/disputeAppealJourney.test.mjs`

**Dependencies/status from current PRD:**
- `GAP-015` `VERIFICATION_PENDING`; depends on INT-008 (DONE).

**Evidence:**
- The fake/callable appeal journey test passed in the selected 119/119 Node suite.
- PR #287 contains earlier GAP-011 receipt and GAP-015 emulator-verification work; this scope is client retry persistence, not a replay of its backend changes.

**Blockers/limits:**
- Room/JVM/Android tests and Firestore handler emulator were not run.
- Several UI/ViewModel/repository/resource files overlap other edits; extract exact hunks.
- No appeal transition is evidence of payment/refund/payout; none was executed.

### `canonical-kyc-and-worker-privilege-boundary`

Canonical worker_kyc status precedence, server-fresh KYC/activation/training reads, quote/discovery eligibility checks, and fail-closed client cache projection.

**Exact changed files:**
- `functions/src/matching/kycStatus.ts`
- `functions/src/index.ts`
- `functions/src/quoteWorkflow.ts`
- `functions/src/matching/acceptanceEligibility.ts`
- `functions/src/matching/contactEligibility.ts`
- `functions/src/matching/eligibility.ts`
- `functions/test/workerKycStatus.test.mjs`
- `functions/test/acceptanceEligibility.test.mjs`
- `functions/test/callables/quoteWorkflowFlow.test.mjs`
- `functions/test/callables/savedWorkersFlow.test.mjs`
- `functions/test/callables/dispatchCurrentEligibility.test.mjs`
- `functions/test/dispatchContactEligibility.test.mjs`
- `functions/test/callables/dispatchContactDelivery.test.mjs`
- `functions/test/handlers.emulator.mjs`
- `functions/test/handlers/quoteWorkflow.emulator.mjs`
- `firestore.rules`
- `rules-test/firestore.rules.test.mjs`
- `scripts/check_kyc_vocabulary.mjs`
- `app/src/main/java/com/example/data/remote/FirebaseService.kt`
- `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt`
- `app/src/main/java/com/example/ui/components/WorkerVerificationStatusView.kt`
- `app/src/main/java/com/example/ui/components/TopHeaderBar.kt`
- `app/src/main/java/com/example/ui/screens/MainScreen.kt`
- `app/src/test/java/com/example/data/NoLocalPrivilegeGrantTest.kt`
- `app/src/test/java/com/example/ui/viewmodel/WorkerPrivilegeGrantN6Test.kt`

**Dependencies/status from current PRD:**
- `FULL-036` `TESTING`; depends on none recorded.
- `FULL-037` `TESTING`; depends on FULL-036 (TESTING).
- `FULL-038` `IMPLEMENTING`; depends on FULL-037 (TESTING).

**Evidence:**
- KYC vocabulary guard passed; KYC/eligibility fake and callable tests were included in the selected 119/119 suite.
- The isolated full Functions suite passed 3,051/3,051.

**Blockers/limits:**
- No Android/JVM or Firestore rules emulator tests ran.
- This code can change worker eligibility/quote access and shares files with dispatch contact; user safety constraints keep it out of delivery.
- No trusted training evidence or activation policy was added.

### `job-dispatch-consent-and-contact`

Adds an owner callable that can set dispatchEnabled=true, consent UI, eligibility rechecks, and alert routing; if deployed it can cause real worker FCM/SMS contact.

**Exact changed files:**
- `functions/src/index.ts`
- `functions/src/matching/acceptanceEligibility.ts`
- `functions/src/matching/contactEligibility.ts`
- `functions/src/matching/eligibility.ts`
- `functions/src/messaging/alertRouting.ts`
- `functions/test/acceptanceEligibility.test.mjs`
- `functions/test/callables/dispatchConsent.test.mjs`
- `functions/test/callables/dispatchContactDelivery.test.mjs`
- `functions/test/callables/dispatchCurrentEligibility.test.mjs`
- `functions/test/dispatchContactEligibility.test.mjs`
- `functions/test/jobAlertDispatch.test.mjs`
- `functions/test/jobDispatchLocation.test.mjs`
- `functions/test/matchingEndToEnd.test.mjs`
- `functions/test/messaging.alertRouting.test.mjs`
- `firestore.rules`
- `rules-test/firestore.rules.test.mjs`
- `app/src/main/java/com/example/data/remote/CallableContracts.kt`
- `app/src/main/java/com/example/data/remote/FirebaseService.kt`
- `app/src/main/java/com/example/data/remote/JobSyncPolicy.kt`
- `app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt`
- `app/src/main/java/com/example/ui/components/MatchingStateCard.kt`
- `app/src/main/java/com/example/ui/screens/MainScreen.kt`
- `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt`
- `app/src/main/java/com/example/util/CustomerMatchingState.kt`
- `app/src/main/res/values/strings.xml`
- `app/src/main/res/values-sw/strings.xml`
- `app/src/test/java/com/example/data/remote/JobSyncPolicyTest.kt`
- `app/src/test/java/com/example/ui/MatchingStateCardConsentTest.kt`
- `app/src/test/java/com/example/util/CustomerMatchingStateTest.kt`

**Dependencies/status from current PRD:**
- `FULL-025` `TESTING`; depends on none recorded.
- `FULL-052` `TESTING`; depends on FULL-025 (TESTING).
- `FULL-053` `TESTING`; depends on FULL-025 (TESTING), FULL-028 (NOT_STARTED).

**Evidence:**
- Fake/callable tests for consent, eligibility, location, and alert policy passed in the selected 119/119 suite; test transports were not live.

**Blockers/limits:**
- The callable can opt in an open job and enable later contact if deployed. No PR/deployment/worker contact is authorized here.
- Cross-job exclusivity remains unimplemented; overlapping same-job tick serialization/claim semantics remain unverified. Keep FULL-025 open.
- No real worker, SMS, FCM, or provider was contacted.

### `honest-job-posting-local-message`

Replaces a local claim that a job was broadcast with text reflecting the latest server mirror acknowledgement and durable outbox state.

**Exact changed files:**
- `app/src/main/java/com/example/data/repository/JobPostingSystemMessage.kt`
- `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt`
- `app/src/test/java/com/example/data/repository/JobPostingSystemMessageTest.kt`

**Dependencies/status from current PRD:**
- `FULL-024` `IMPLEMENTING`; depends on FULL-023 (IMPLEMENTING).

**Blockers/limits:**
- Kotlin/JVM test was written but not run. Repository file also contains fixture/sync changes; isolate hunks. No notification or worker contact is implied or proven.

### `chat-phone-masking`

Masks phone numbers in message text in the ChatDrawer presentation.

**Exact changed files:**
- `app/src/main/java/com/example/ui/components/ChatDrawer.kt`

**Blockers/limits:**
- No Android compile, UI/JVM test, or device assertion was run. No canonical PRD story mapping is asserted.

### `partial-kotlin-harness-changes`

Updates a partial Kotlin assertion harness/stubs and documentation; this is not a Gradle build or Android verification.

**Exact changed files:**
- `verification/kotlin-check/README.md`
- `verification/kotlin-check/run.sh`
- `verification/kotlin-check/runner/ExecutedAssertions.kt`
- `verification/kotlin-check/stub/R.kt`

**Dependencies/status from current PRD:**
- `FULL-027` `NOT_STARTED`; depends on FULL-026 (NOT_STARTED).
- `GAP-015` `VERIFICATION_PENDING`; depends on INT-008 (DONE).

**Blockers/limits:**
- No java, kotlinc, gradle, or firebase executable was found on PATH; the temporary JDK path previously mentioned in a dated report was also absent. The harness was not run. Do not treat stub sources as Android/JVM evidence.

## Test evidence and limits

| Check | Result | Evidence boundary |
|---|---|---|
| `npm run build` | **PASS** | Disposable isolated snapshot based on origin/main plus selected local source deltas; not original dirty checkout. |
| `npm run lint` | **PASS** | Same isolated snapshot, rerun after test-only correction. |
| `npm run test:fresh` | **PASS** | Same isolated snapshot, rerun after correction. |
| `node --test test/workerKycStatus.test.mjs test/acceptanceEligibility.test.mjs test/callables/savedWorkersFlow.test.mjs test/callables/dispatchContactDelivery.test.mjs test/callables/dispatchCurrentEligibility.test.mjs test/dispatchContactEligibility.test.mjs test/callables/dispatchConsent.test.mjs test/jobDispatchLocation.test.mjs test/matchingEndToEnd.test.mjs test/callables/quoteWorkflowFlow.test.mjs test/providerFixtureContainment.test.mjs test/callables/disputeAppealJourney.test.mjs` | **119/119 PASS** | Node unit/callable/fake/source-contract tests in isolated snapshot. |
| `npm test` | **3,051/3,051 PASS; 0 failures, 0 skipped** | After stale FULL-038 static assertion correction; /tmp/skills-exchange-isolated-full-functions-final.log. |
| `node scripts/check_kyc_vocabulary.mjs` | **PASS** | Isolated snapshot. |
| `node scripts/secret_scan.mjs` | **PASS; no high-confidence credential patterns** | Isolated snapshot. |
| `node scripts/check_story_status.mjs` | **PASS; 403 stories; no status changes** | Original worktree. |
| `node scripts/check_document_map.mjs` | **PASS; 217 tracked Markdown files classified** | Original worktree. |
| `python3 scripts/render_unfinished_story_inventory.py` | **PASS; 168 records; PRD hash validated; E undefined/unassigned; date conflict labeled unresolved** | Original worktree. |

Initial full run was 3,050/3,051 because one static test expected the old `trainingStatus` expression. The assertion now matches the current `trainingState.status` expression; the rerun passed 3,051/3,051. This is not Kotlin/Android or trusted training evidence.

**Not run/not established:**
- Kotlin/Gradle compile and Android/JVM tests; no java, kotlinc, gradle, or firebase executable was found on PATH, and app/build plus rules-test/node_modules are absent.
- Firestore rules or handler emulator execution; fakes/source contracts are not real emulator evidence.
- Android/device GPS, UI, Room DAO execution, process-death recovery, or real FCM/SMS behavior.
- Production deployment, worker activation/contact, provider, legal/pilot acceptance, payment provider, escrow, collection, refund, payout, or money movement.
- Cross-job active assignment/exclusivity and atomic overlapping dispatch-tick claims.

## Exact worktree delta ledger vs `origin/main`

Each current modified/added path appears once with current SHA-256 and, for modifications, its origin/main Git blob OID. Scope tags can overlap because one source file contains multiple hunks. Manifest outputs self-excluded.

| State | Path | Current SHA-256 | Origin blob OID | Scope tags |
|---|---|---|---|---|
| modified | `AGENT_STATE.md` | `dcbe6e02e82d9a8adbf7b6144a4b7ae4cf4cf3900b8c87972bf41113068b5265` | `d2214d13af4dab7e0912ae3874fefc0f5b219222` | `recovery-records-and-inventory` |
| modified | `CHANGELOG.md` | `05668320cac15b0a870a12a476ad7b41d0b3e662cbc33cf9a86276e9ba4a2253` | `b172dd32b4365b7054629a69cde0452e20b59e7f` | `recovery-records-and-inventory` |
| modified | `DECISIONS.md` | `db937ec473fbad3f35354da16f8a0cdfd5cb1bf2135791535811bdf7aad85e82` | `2f60a2e4ac1377b9233e4af5f3f347c14d2de200` | `recovery-records-and-inventory` |
| modified | `README.md` | `b2de7532cb5e443b0689e03c99964c71cc9da490df6b2c4c6c71c19270f9b35d` | `8ff339dc701439a199a6784964789a9d9778a7a7` | `recovery-records-and-inventory` |
| modified | `TASKS.md` | `34f41b06c7ee0cba83e280415004715277062dd95748f987e2e210638acfbbcc` | `a988810e0a48db11d67b0546de91a3cb3405d0e8` | `recovery-records-and-inventory` |
| modified | `app/src/main/java/com/example/data/db/Daos.kt` | `edf6e3ba1d722f5b2887bd6e48d0c940be6068fb3a33745d7afc66180ae55bcd` | `84ee0f5ebd9fa5a08c54fe2bc4562ee868ea556c` | `synthetic-fixture-suppression` |
| modified | `app/src/main/java/com/example/data/remote/CallableContracts.kt` | `96612c8eda76e3853139763e674093d9507334773cfecb32d6ef29edbbd2163d` | `60a930d7a8e64c92098e2245a515fe2c9eef048d` | `job-dispatch-consent-and-contact` |
| modified | `app/src/main/java/com/example/data/remote/DisputeAppealReadback.kt` | `729ff4008b04e4ca5e8cf68a2b2ff2dea99e4cab5733ea3cd40defcfbf8391f7` | `0361f66baf1137e096713f1701be1effcdfed8c1` | `appeal-retry-identity-and-admin-single-flight` |
| modified | `app/src/main/java/com/example/data/remote/FirebaseService.kt` | `7d3b7f75ca749788844c8c151cda471e4236cf0d937a1a0046834b51b0651867` | `6f73cb0bf3fcd423f443af7dd07a9aede2029151` | `canonical-kyc-and-worker-privilege-boundary`, `gps-fresh-fix-and-no-location`, `job-dispatch-consent-and-contact` |
| modified | `app/src/main/java/com/example/data/remote/JobSyncPolicy.kt` | `20770781b5ab2253fd4588d8e22c6e44f57119f34b3da39611008b46c5a2f702` | `854c51cc39af02931e1c8712faa7ac4256f2d8e1` | `gps-fresh-fix-and-no-location`, `job-dispatch-consent-and-contact` |
| added | `app/src/main/java/com/example/data/repository/JobPostingSystemMessage.kt` | `aaf933c12ede217b718948bb8c267a4deef84a69373c473af8c5c54488949d7b` | `—` | `honest-job-posting-local-message` |
| added | `app/src/main/java/com/example/data/repository/RoomDisputeAppealIntentStore.kt` | `95084269ab5d16d673afc89611b3aee350aeb6a33d67b2d6e35aa009063822ca` | `—` | `appeal-retry-identity-and-admin-single-flight` |
| modified | `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt` | `31f3cd775a01aadf700186ce9024f3f548d18e78edbbf89e02ce0cfb29a75419` | `4b665968e44c72ed8b822b417fb63a80b6c710f6` | `appeal-retry-identity-and-admin-single-flight`, `honest-job-posting-local-message`, `synthetic-fixture-suppression` |
| modified | `app/src/main/java/com/example/ui/components/AdminDisputeArbitrationSheet.kt` | `79749b951c50d5b78dbafe46e4cc92f13ea208126509d235e3155561a6d1ada1` | `2fecade09e17db234b29d68bb7c77023e35e3a5e` | `appeal-retry-identity-and-admin-single-flight` |
| modified | `app/src/main/java/com/example/ui/components/AuthModal.kt` | `541d72461ddaef2e771aef57bfb43ac777c39a09127d1a9550ae808633f030c1` | `5aacf629a6bc33ff228b48cf4503deb812790cda` | `gps-fresh-fix-and-no-location` |
| modified | `app/src/main/java/com/example/ui/components/ChatDrawer.kt` | `bb1b41bf0c6d186c59a9928435cbbe204385bbbefdbe1703951ea0e33e54a1fa` | `7887a500b53ab4127c42288493b73df4819bdea3` | `chat-phone-masking` |
| modified | `app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt` | `a3676a767773a9be1d80ea7814a053c62810db7f8f71eb700d16429f18d09e95` | `e9eaeedf60536f4bf98c03feb89f302f1419a440` | `job-dispatch-consent-and-contact` |
| modified | `app/src/main/java/com/example/ui/components/GpsLocationBanner.kt` | `bcf1d9d079798b58da2f7cd59b58665daeb3c2d8623e3e1268223fec93380350` | `9e143d5fb641b2437f526deb92eb55ff6cce07eb` | `gps-fresh-fix-and-no-location` |
| modified | `app/src/main/java/com/example/ui/components/MatchingStateCard.kt` | `58db80d192dd8872c8c545e97fcb1d2c26986ae1f40da1ad1379e97af14fb094` | `e494abdee3a7f7c5d450d213789d4e9a30d7dbd1` | `job-dispatch-consent-and-contact` |
| modified | `app/src/main/java/com/example/ui/components/TopHeaderBar.kt` | `6b4428587c3bf4fd98458e8a285f4bf3102514dcfeef38148a6f017387a78ea7` | `1a5259edfbc239671cf657ecf7ef1d19b227b652` | `canonical-kyc-and-worker-privilege-boundary`, `gps-fresh-fix-and-no-location` |
| modified | `app/src/main/java/com/example/ui/components/WorkerVerificationStatusView.kt` | `c09f92c6331d68822bbc2eea278546023d384c3ccbd9ab8197f6e126f43209bf` | `557b0ae34d273d7906c0e9262a89f1e7e0c45e14` | `canonical-kyc-and-worker-privilege-boundary` |
| modified | `app/src/main/java/com/example/ui/screens/MainScreen.kt` | `22a13f5a945eae1bbccea4b6baebf7c691589f215586dbf4f591f6cc5dd6f505` | `3f2b51308b4110b8fd2ee457e1e12e7ff904ade1` | `appeal-retry-identity-and-admin-single-flight`, `canonical-kyc-and-worker-privilege-boundary`, `gps-fresh-fix-and-no-location`, `job-dispatch-consent-and-contact` |
| modified | `app/src/main/java/com/example/ui/screens/OnboardingScreen.kt` | `ccaa1ec94b6ef150a4e50d0fcbebe3cf6ff3931c352c9dce49af4a335cb10685` | `77e533d2390e9e64f83aaeed724d27c00b8efbd3` | `gps-fresh-fix-and-no-location` |
| added | `app/src/main/java/com/example/ui/viewmodel/DisputeAppealDecisionFlightGuard.kt` | `8deb1fac69a24205c4f73d87f2c47e3621649a1b7663bd655e12b982a42677a7` | `—` | `appeal-retry-identity-and-admin-single-flight` |
| modified | `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` | `cd08ac2e36c032000384a097a1b86d29429512653c5e4a85d2503af68a1bbf60` | `9b9c00e743fed2bd4548ec08aa25e13ad0a95885` | `appeal-retry-identity-and-admin-single-flight`, `canonical-kyc-and-worker-privilege-boundary`, `gps-fresh-fix-and-no-location`, `job-dispatch-consent-and-contact`, `synthetic-fixture-suppression` |
| modified | `app/src/main/java/com/example/util/CustomerMatchingState.kt` | `0802432fa4d1dada851825f98c2ad74e917ea51a856a4e73d72b6252d2a41cd4` | `83c8159982f693884ef700f1a46f4e27dbd854ce` | `job-dispatch-consent-and-contact` |
| added | `app/src/main/java/com/example/util/GpsLocationRequestGate.kt` | `d31b46c93175d0d4e93444bc5745519b00263ac4c59e0a451dd803571b857eed` | `—` | `gps-fresh-fix-and-no-location` |
| modified | `app/src/main/java/com/example/util/LocationHelper.kt` | `e5048c2e9fea8acc424ee7d57744456b9812544fb673dd96c4d8eb53531bddf5` | `e69a352f74795ee2127a69c7b04cbbe3bb94d8e8` | `gps-fresh-fix-and-no-location` |
| modified | `app/src/main/res/values-sw/strings.xml` | `6aa0b69e1b654f4f629eb9ea978f21f80c1576d87174a92404ce0da95b297140` | `02ec23547b60acd704204fa475397863d670e3ce` | `appeal-retry-identity-and-admin-single-flight`, `job-dispatch-consent-and-contact` |
| modified | `app/src/main/res/values/strings.xml` | `1badd006d3bf012b87f55ab51552e36c46e3ed80f3f8f9f54a1e5866be6214c6` | `dbd7fda4e8132b26ff0a9204298b06260facb6cf` | `appeal-retry-identity-and-admin-single-flight`, `job-dispatch-consent-and-contact` |
| modified | `app/src/test/java/com/example/data/NoLocalPrivilegeGrantTest.kt` | `5cae446959bcd15382a3c737befa803bb6d973038558cadf7a725363e75b9577` | `c3f059f9bb73f4677a3b0668c8f70b0dd6c976bd` | `canonical-kyc-and-worker-privilege-boundary` |
| modified | `app/src/test/java/com/example/data/db/DoorstepPinAndScopeTest.kt` | `a02e3f430f0946a524a8ec221e42fc13d21128ad4b5ff50111010603c6d58010` | `85854d5c545d72e7d62c4931a48a8feed32420d5` | mixed/unassigned |
| modified | `app/src/test/java/com/example/data/remote/DisputeAppealStatusTest.kt` | `f5f4e0d8b739261e3d3a66399e03383a697bf90fcd75099ae5533c574b1b16e7` | `dbd1e697d1a57bd0855fea25d3d9e8efdf6dd392` | `appeal-retry-identity-and-admin-single-flight` |
| modified | `app/src/test/java/com/example/data/remote/JobSyncPolicyTest.kt` | `150e60ed61efb6948a9e92dcf36083d5bc33ca3cdc21854aabfed35365646da0` | `230a4147573aa41edb43d10c84a72e401c740cab` | `gps-fresh-fix-and-no-location`, `job-dispatch-consent-and-contact` |
| added | `app/src/test/java/com/example/data/repository/JobPostingSystemMessageTest.kt` | `1300352b9c30b92ce9f8b772b6fb40f82cd649c3c612e901fc4c2c31fe3e4154` | `—` | `honest-job-posting-local-message` |
| added | `app/src/test/java/com/example/data/repository/RoomDisputeAppealIntentStoreTest.kt` | `753ea0223b66c424881529812c3c3be7b7f6e4445fad4326eb9933499b368b81` | `—` | `appeal-retry-identity-and-admin-single-flight` |
| added | `app/src/test/java/com/example/ui/MatchingStateCardConsentTest.kt` | `de514fbbf2426d06203535d86c4150243dd3725f8c9f9feb7ab1195f8b073293` | `—` | `job-dispatch-consent-and-contact` |
| added | `app/src/test/java/com/example/ui/viewmodel/DisputeAppealDecisionFlightGuardTest.kt` | `dc8417f8489bfaa5f7c916ee029c2d6a2940dbe638e2d89d29146c8761a1cda4` | `—` | `appeal-retry-identity-and-admin-single-flight` |
| modified | `app/src/test/java/com/example/ui/viewmodel/WorkerPrivilegeGrantN6Test.kt` | `b44d5f7126c3dcd000b4c8d8583951980fa0274bf49b3874ed8e26c222a1a6ca` | `6b3ae59f26a66f92d0f4b21f2564c0bb424c3f65` | `canonical-kyc-and-worker-privilege-boundary` |
| modified | `app/src/test/java/com/example/util/CustomerMatchingStateTest.kt` | `33f8898449f2a52fb244d4c180bb35153837e55e7c72c568886ffef661677e54` | `a0227972562d738539597f93fbeaf2ace3f2bb83` | `job-dispatch-consent-and-contact` |
| added | `app/src/test/java/com/example/util/GpsLocationRequestGateTest.kt` | `bb4577a78f4faadd2d1977ba040a43fb50c2f0998e87dc0772e99f0db8af016a` | `—` | `gps-fresh-fix-and-no-location` |
| modified | `docs/DOCUMENT_MAP.md` | `e390fce60103602e16a839c500542b52b16e025742911a6bec6fb7f91867ea2b` | `2e675b253156efb555522f2b3f1072d8c5ee1e53` | `gps-fresh-fix-and-no-location`, `recovery-records-and-inventory` |
| modified | `docs/ops/PRODUCTION_CONFIGURATION.md` | `801535f99c132b3b879a3ab65269cc9a695125b308d625a87d816f92497624ab` | `e113aee5165edbdf000c36eb0a0d60727be1b3d4` | `recovery-records-and-inventory` |
| modified | `docs/qa/TEST_STRATEGY.md` | `27cf7043900cbfc9f7c8a7d214ac4a9c2d1a13803ca7ce3b14c5e94e3c9fffe9` | `00a8da5f73d6c47b16504eb49ea684849bf2d3ba` | `recovery-records-and-inventory` |
| added | `docs/triage/KAMPALA_PILOT_READINESS_2027-03-22.md` | `5a96b8b1e84fbbb65cc9a1e45f841d9636ff98e74121f6136cf42abd118f1b26` | `—` | `recovery-records-and-inventory` |
| added | `docs/triage/unfinished_story_inventory_reconciled_2026-11-24.json` | `cbaa75a9f4a8af8f2191e4c8ecf6db7b5b3e34943302bf30fd18cca784ea6fa3` | `—` | `recovery-records-and-inventory` |
| added | `docs/triage/unfinished_story_inventory_reconciled_2026-11-24.md` | `d00cc9b832e467695d342f784f0c7cc0d72a7d4ffab4dbac55673d7585776475` | `—` | `recovery-records-and-inventory` |
| added | `docs/verification/A4_MISSING_GPS_EVIDENCE.md` | `98040345984fadc3f5db1f661f6572d0ed7e6a4f2041a3d6f43433209ac68717` | `—` | `gps-fresh-fix-and-no-location`, `recovery-records-and-inventory` |
| modified | `firestore.rules` | `cd849399c2d18a292c5294130ca5f493520c64d4197f194518f1fb56bdbfa762` | `e8528ed7f30752748885ff73fc2f0873386d1c0b` | `canonical-kyc-and-worker-privilege-boundary`, `gps-fresh-fix-and-no-location`, `job-dispatch-consent-and-contact` |
| modified | `functions/src/index.ts` | `ffbee64b0b546072310027a55cb59da9ba75e2ceef94119b8ad7a207abbc78ec` | `9e234e5236ae6b9aac0c665211e8b6712c15a169` | `canonical-kyc-and-worker-privilege-boundary`, `job-dispatch-consent-and-contact` |
| modified | `functions/src/matching/acceptanceEligibility.ts` | `25dcfdbb3095b23c541824d1c0a6e72186e5b3c492592c5f6c12735698c6515f` | `eacc60b84f98711d1295c0e4088aa15e7e3712ac` | `canonical-kyc-and-worker-privilege-boundary`, `job-dispatch-consent-and-contact` |
| modified | `functions/src/matching/contactEligibility.ts` | `8da8c55c29ddace568c63d2f0b190142caff01a68d3b74e757d643ff608cfde3` | `04333715df4b694ce872a2ef2933ec4493484c9c` | `canonical-kyc-and-worker-privilege-boundary`, `job-dispatch-consent-and-contact` |
| modified | `functions/src/matching/eligibility.ts` | `8b37cf1c34d69ddc625525558fbda4f7eaac401b86ebe75d838850b4a6690e46` | `0795e32d82db96eb1c72118a20f4572845919325` | `canonical-kyc-and-worker-privilege-boundary`, `job-dispatch-consent-and-contact` |
| added | `functions/src/matching/kycStatus.ts` | `1059e5b51193ac532816e7c0b6f5be6eca666ffd8a8895448170801163acd3f0` | `—` | `canonical-kyc-and-worker-privilege-boundary` |
| modified | `functions/src/messaging/alertRouting.ts` | `307f07ef22b74140219221f97c7f315e97cef99fffa94a02c02024f1b597b739` | `6d4538f5872c3fafca4d88c36c809b7473c8b9ba` | `job-dispatch-consent-and-contact` |
| modified | `functions/src/quoteWorkflow.ts` | `0768b049c289eb0a929700cc2d7cec32c9b6837265f9977f615d7a8a686a5b20` | `1577a44ed6cbbb80cb1b5bef454daa0307903c82` | `canonical-kyc-and-worker-privilege-boundary` |
| modified | `functions/test/acceptanceEligibility.test.mjs` | `d688598fded2615b9c245b106551921108d6adb7eba1632fe32aefe4c14cd6c0` | `9f053e4f84e01413f8af7931eab87f94d7a3263c` | `canonical-kyc-and-worker-privilege-boundary`, `job-dispatch-consent-and-contact` |
| added | `functions/test/callables/dispatchConsent.test.mjs` | `e3aab853429896dfde0f7411a7fcc67a0241dde8fb76bd7338401f5b91e3ff1f` | `—` | `job-dispatch-consent-and-contact` |
| modified | `functions/test/callables/dispatchContactDelivery.test.mjs` | `f5a164b9acdea66dfc76791d8bc003aed9797a4211dab06b701c111bfffe89ad` | `6a2e7a8534be93ad9fa9ba4f483faf754177bc5a` | `canonical-kyc-and-worker-privilege-boundary`, `job-dispatch-consent-and-contact` |
| modified | `functions/test/callables/dispatchCurrentEligibility.test.mjs` | `429c1335fb166c4da656316d51769e9e07a655f81b6c9a02e39c0504c4c841d1` | `e213396024d9892aaa1cef42c8eb2fc13673b8bf` | `canonical-kyc-and-worker-privilege-boundary`, `job-dispatch-consent-and-contact` |
| added | `functions/test/callables/disputeAppealJourney.test.mjs` | `f7d266cf1e20177739863a29a76d659244d5b362c93706d850f57cff21960a4d` | `—` | `appeal-retry-identity-and-admin-single-flight` |
| modified | `functions/test/callables/quoteWorkflowFlow.test.mjs` | `e0d9ab6f1af14e909d4891e1d5081636f76f1e0c2fa41431fc30a7ecf59c5a12` | `5909477415694ba8c420d744c54234aefa56f4fc` | `canonical-kyc-and-worker-privilege-boundary` |
| added | `functions/test/callables/savedWorkersFlow.test.mjs` | `82f73c8a095c54cc0ad350eae24d45f367c8454505f53b329b1f5aacd71e7c40` | `—` | `canonical-kyc-and-worker-privilege-boundary` |
| modified | `functions/test/callables/trainingAuthorityFlow.test.mjs` | `af0326ceed5e867960b7e5b8d2e2ee978235ce390f23d5cd7c876624ef9fda8e` | `60465abb8c6c3cec208c675f8d275f35487657e0` | `full-038-test-contract-alignment` |
| modified | `functions/test/dispatchContactEligibility.test.mjs` | `40a22fd4ac2ee990cadb4f8f3119d738439b7c3064a3cc6da0b99a9d5e4a80c2` | `a2ea8ec742bbfc3a3b9d3cae96ac5aae7623c94f` | `canonical-kyc-and-worker-privilege-boundary`, `job-dispatch-consent-and-contact` |
| modified | `functions/test/handlers.emulator.mjs` | `e4d55ee4adad70ed35c8c44e7b174c41ef5c7f2e0bb962e3e16d4d84500e3d4a` | `4fcb3137b408e12f7033018e9e3594f493b7956d` | `canonical-kyc-and-worker-privilege-boundary` |
| modified | `functions/test/handlers/quoteWorkflow.emulator.mjs` | `94e3c24538d6b56aaae30467f978ddebfa00d1dad3bcf946f0361dc10997c337` | `102a3d3c8f6b69543830b2891ad8c32061d6ecde` | `canonical-kyc-and-worker-privilege-boundary` |
| modified | `functions/test/jobAlertDispatch.test.mjs` | `30a62fada4ad8257b065f3928ffa8d26e74a0318ddbabf96cf959b5bc5bdf584` | `e3aab7dd41a19ac502bd743c196897d9662a6a3a` | `job-dispatch-consent-and-contact` |
| modified | `functions/test/jobDispatchLocation.test.mjs` | `4a9dec0c6f9d0cc763d7754ed5bb08f80f9532b6e1837c307633435491d6b636` | `9157e1f60e5577c5f9964e3bd683eb979fea06bf` | `gps-fresh-fix-and-no-location`, `job-dispatch-consent-and-contact` |
| modified | `functions/test/matchingEndToEnd.test.mjs` | `38c45f4dffa4d9a8ca2cea31968f5b0c69d887f8e9c3117119691fb115994a17` | `2a992e1c7a8b89a1558c6fda3bb4f3eada36a04b` | `gps-fresh-fix-and-no-location`, `job-dispatch-consent-and-contact` |
| modified | `functions/test/messaging.alertRouting.test.mjs` | `8d64c115c1397d2405d13a4ae39285769d1266a1b902605a08f09947b49ed7d7` | `6d7c08a34e0ab1a4e62bf8c43d8d338f0bccd98f` | `job-dispatch-consent-and-contact` |
| added | `functions/test/providerFixtureContainment.test.mjs` | `8036e868ec8898997ad43fda192abc0466461e8ee26933f245f88f3f0919a5bc` | `—` | `synthetic-fixture-suppression` |
| added | `functions/test/workerKycStatus.test.mjs` | `471f32efd3605caca6c6d73343d4406575e697829c0fe07f1a494ed52a00f72b` | `—` | `canonical-kyc-and-worker-privilege-boundary` |
| modified | `prd.json` | `83be3f93bdeeb8f3ec19fe4ce335a8e967ce51dc3fc46ab92f9f14b018283bc3` | `83a6f64b8b55224ecfbb0de79f20300dc90b5d49` | `full-038-test-contract-alignment`, `recovery-records-and-inventory` |
| modified | `rules-test/firestore.rules.test.mjs` | `ab5637e3f01461b4b7dd5cc3b6695e798f055a3f1e178fcaf08641c12272197d` | `577ee81a597731d563ca3514ed78bd649d6b673a` | `canonical-kyc-and-worker-privilege-boundary`, `gps-fresh-fix-and-no-location`, `job-dispatch-consent-and-contact` |
| modified | `scripts/check_kyc_vocabulary.mjs` | `a999d7cad16637513aaa83dbb53f9d9b0272fb08579a71ca4d5e2d28d439a989` | `4b3647507514094fb12c747d813cc7fd6d3abe62` | `canonical-kyc-and-worker-privilege-boundary` |
| modified | `scripts/render_unfinished_story_inventory.py` | `aa1836c642148c9dd5331646bc66e656c478b64f94278dcdc5a2c27b601d0222` | `652142a5dc332611a164b2d627649989a315fbcb` | `recovery-records-and-inventory` |
| modified | `verification/kotlin-check/README.md` | `625c5887f85eb0df80a4ea9a5970cd0da46240f51de6ca69cbf0835339984513` | `2e50ae28e1430b9e476244097c949513b39e3031` | `partial-kotlin-harness-changes` |
| modified | `verification/kotlin-check/run.sh` | `ac068e0ff771961f6e536d4383462d73f66d811b26745adb3224f3761418ba09` | `e4886371ec82e51a7a2c3447dfcced828660f496` | `partial-kotlin-harness-changes` |
| modified | `verification/kotlin-check/runner/ExecutedAssertions.kt` | `1d0aca3e89ec3bc75ab59e192b5b0d768e5cf6ac8118471fa9b69f2503089d84` | `c38ca28da27f288f05627adfd6363d4eb443a503` | `partial-kotlin-harness-changes` |
| modified | `verification/kotlin-check/stub/R.kt` | `16da1cc00fa302652ea1c59f31726b3284a1c96c9c91492f5c4f36a19298eed0` | `2be344d98fd1623ac183d5e3646788a5368c465d` | `partial-kotlin-harness-changes` |
### Mixed/unassigned paths

No feature category was inferred for these paths; preserve and review before any PR:
- `app/src/test/java/com/example/data/db/DoorstepPinAndScopeTest.kt`

## Next safe task

1. Reconcile branch/PR identity; do not duplicate merged PR #287 or publish from stale local HEAD.
2. In an authorized isolated delivery context, split only an approved fail-closed scope (fixture suppression or GPS no-fabrication) into exact hunks; run Android and rules-emulator checks before making claims.
3. Keep dispatch/contact, worker eligibility/activation, money-moving paths, and pilot operations excluded. Keep FULL-025 open; do not invent cross-job or overlapping-tick lock policy.
4. Update PRD statuses only with matching exact-commit evidence; no status was upgraded here.
