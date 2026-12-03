# Requirement Traceability Matrix

REM-070: requirement IDs are assigned here so every implemented feature can be traced from the
product requirement to the code that implements it and the test that exercises it. Gaps are shown
as `NONE` rather than implied: a requirement without an automated test is still unimplemented from
a verification standpoint.

- **ID scheme:** `REQ-<AREA>-<NN>`; areas match `requirement_file.md` sections.
- **Source of requirements:** `requirement_file.md` (authority 1 — see `docs/DOCUMENT_MAP.md`).
- **Keeping this honest:** `scripts/check_traceability.mjs` validates the table shape, unique IDs,
  section coverage 3–10 and that every referenced path exists. It also prints the test-gap count.

| ID | Requirement (section) | Implementation | Automated test | Status |
|---|---|---|---|---|
| REQ-ACC-01 | Unified client/worker account and mode switching (§3) | `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt`, `app/src/main/java/com/example/ui/screens/MainScreen.kt` | `app/src/test/java/com/example/ui/viewmodel/WorkerAuthorizationSecurityTest.kt` | Implemented; executed by the Android CI job |
| REQ-ACC-02 | Role permission matrix enforced server-side (§3) | `firestore.rules`, `app/src/main/java/com/example/ui/screens/MainScreen.kt` | `rules-test/firestore.rules.test.mjs`, `app/src/test/java/com/example/ui/viewmodel/WorkerAuthorizationSecurityTest.kt` | Rules exercised by the emulator job since R07; the admin claim is still unprovisioned in any real project |
| REQ-LOC-01 | Location minimisation and district-level discovery (§4) | `app/src/main/java/com/example/util/LocationHelper.kt`, `firestore.rules` | NONE | Partial |
| REQ-KYC-01 | Exactly two distinct guarantors with recorded, dated consent and photographs (§5.2) | `app/src/main/java/com/example/util/GuarantorValidators.kt`, `functions/src/compliance.ts`, `firestore.rules` | `app/src/test/java/com/example/util/GuarantorValidatorsTest.kt`, `functions/test/compliance.test.mjs`, `rules-test/firestore.rules.test.mjs` | Consent is a server receipt with a version and a timestamp (R09); rules deny a filing without it |
| REQ-KYC-02 | NIN structural validation (§5.1) | `app/src/main/java/com/example/util/GuarantorValidators.kt` | `app/src/test/java/com/example/util/GuarantorValidatorsTest.kt` | Implemented |
| REQ-KYC-03 | Admin review queue with collusion flags (§5.4) | `functions/src/index.ts`, `functions/src/guarantorRisk.ts`, `functions/src/guarantorReview.ts` | `functions/test/guarantorRisk.test.mjs`, `functions/test/guarantorReview.test.mjs` | Server implemented; admin UI does not render flags yet |
| REQ-KYC-04 | Guarantor submission persistence (§5.3) | `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt` | `app/src/test/java/com/example/data/GuarantorVerificationPersistenceTest.kt` | Implemented; executed by the Android CI job |
| REQ-TRAIN-01 | Training completion gates worker activation (§6) | `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` | NONE | Partial |
| REQ-TAX-01 | 125-service taxonomy validation (§7) | `app/src/main/java/com/example/data/db/ServiceTaxonomy.kt` | `app/src/test/java/com/example/data/db/ServiceTaxonomyValidationTest.kt` | Implemented; executed by the Android CI job |
| REQ-JOB-01 | Job lifecycle state machine and authorship (§9) | `firestore.rules`, `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt` | `app/src/test/java/com/example/data/JobStatusAuthorizationSecurityTest.kt` | Implemented; executed by the Android CI job |
| REQ-NOTIF-01 | SMS and FCM delivery for alerts (§10) | `functions/src/sms.ts`, `functions/src/sosDispatch.ts` | `functions/test/sms.test.mjs`, `functions/test/sosDispatch.test.mjs` | Implemented; provider credits/devices unavailable |
| REQ-PAY-01 | MoMo collection initiation (§9) | `functions/src/momoCollection.ts` | `functions/test/momoCollection.test.mjs` | Implemented; sandbox unavailable |
| REQ-PAY-02 | Callback-confirmed escrow funding (§9) | `functions/src/momoConfirmation.ts`, `functions/src/index.ts` | `functions/test/momoConfirmation.test.mjs`, `functions/test/webhookAuth.test.mjs` | Implemented; sandbox unavailable |
| REQ-PAY-03 | Worker payout and settlement status (§9) | `functions/src/momoDisbursement.ts` | `functions/test/momoDisbursement.test.mjs` | Implemented; provider endpoint unavailable |
| REQ-AUTH-01 | Phone OTP yields a Firebase identity (§3) | `functions/src/otp.ts`, `app/src/main/java/com/example/data/remote/AfricaTalkingService.kt` | `functions/test/otp.test.mjs`, `app/src/test/java/com/example/data/remote/PhoneAuthServiceFailClosedTest.kt` | Implemented; real-project signup test outstanding |
| REQ-REL-01 | Artefacts, device data and keys are never tracked; the ignore rules are enforced (§17) | `.gitignore`, `scripts/check_repo_hygiene.mjs` | `scripts/check_repo_hygiene.mjs` | Implemented in R14; a tracked-file check plus an ignore-rule check, both with selftests |
| REQ-REL-02 | Static analysis runs on every pull request and its errors gate the build (§17) | `app/build.gradle.kts` (lint block), `.github/workflows/android.yml`, `scripts/check_lint_report.mjs` | `scripts/check_lint_report.mjs` | Wired in R14; the first real lint run is the CI job in this PR, no allowlist entries yet |
| REQ-REL-03 | Shipped dependencies are audited, inventoried and licence-gated (§17) | `functions/package.json`, `rules-test/package.json`, `scripts/report_dependencies.mjs`, `.github/workflows/ci.yml` | `scripts/report_dependencies.mjs`, `functions/test/*.test.mjs` | Implemented in R14; 0 high/critical advisories at HEAD, 28 moderate recorded |
| REQ-REL-04 | One file owns the version and a release build refuses to start without a signing key (§17) | `version.properties`, `app/build.gradle.kts` | `docs/ops/RELEASE_AND_SUPPLY_CHAIN.md` | Implemented in R14; validated at configuration time, proven by the CI release job |
| REQ-REL-05 | Deployment and rollback are documented, and what is untested is labelled untested (§17) | `firebase.json`, `.firebaserc`, `docs/ops/DEPLOY_AND_ROLLBACK.md` | `docs/qa/TEST_STRATEGY.md` | Documented in R14; no environment exists and no drill has been run |
| REQ-COMM-01 | Job chat between client and assigned worker, with a verified sender identity (§9) | `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt`, `app/src/main/java/com/example/data/remote/FirebaseService.kt` | `app/src/test/java/com/example/data/ChatSenderIdentityF5SecurityTest.kt` | Implemented earlier, traced in R15; the stream is bounded to the last 200 messages (R13) |
| REQ-DISP-01 | Dispute record and its authorization boundary (§9) | `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt`, `app/src/main/java/com/example/data/db/Entities.kt` | `rules-test/firestore.rules.test.mjs` | Implemented; there is no dispute UI path that is exercised by a test, which is stated as the gap |
| REQ-MATCH-01 | Nearby verified workers are discovered by radius, filtered by hard eligibility, ranked, and dispatched in small groups without a collection scan (§4, §9) | `functions/src/matching/geohash.ts`, `functions/src/matching/discovery.ts`, `functions/src/matching/eligibility.ts`, `functions/src/matching/dispatch.ts` | `functions/test/matchingGeohash.test.mjs`, `functions/test/matchingDiscovery.test.mjs`, `functions/test/matchingEligibility.test.mjs`, `functions/test/matchingDispatch.test.mjs`, `functions/test/matchingAvailability.test.mjs`, `functions/test/matchingPersistence.test.mjs`, `functions/test/matchingDispatchRunner.test.mjs`, `functions/test/matchingAcceptance.test.mjs`, `functions/test/matchingOpportunity.test.mjs` | Availability, location publication, the discovery/eligibility/ranking/dispatch cores, attempt persistence and the orchestration are implemented and unit-tested (157 pure tests); the sweep, the availability callables and the rules assertions execute only in CI. Dispatch runs from a scheduled sweep, acceptance is a transactional callable, and opportunity notifications are built from the attempt record and delivered through the existing push helper; real FCM delivery is unverified |
| REQ-MAP-01 | The map degrades to a list when the Maps key is absent rather than crashing (§4) | `app/src/main/java/com/example/ui/screens/MainScreen.kt` | `app/src/test/java/com/example/MapEmptyProvidersOverlayTest.kt`, `app/src/test/java/com/example/MapsApiKeyFallbackTest.kt` | Implemented and asserted; no device render, so the fallback is proven only at the composable level |
| REQ-PERF-01 | Queued offline actions are executed, retried to a bound and dead-lettered, not dropped (§9) | `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt`, `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt`, `app/src/main/java/com/example/ui/components/OfflineBanner.kt` | `app/src/test/java/com/example/data/PendingActionDrainTest.kt` | Implemented in R13; executed by the Android CI job |
| REQ-PERF-02 | Every callable and SMS trigger declares a runtime; provider work gets the longer one (§10) | `functions/src/runtime.ts`, `functions/src/index.ts` | `functions/test/appCheck.test.mjs` | Implemented in R13; no deploy, so the deployed runtime is unverified |
| REQ-PERF-03 | Provider reads retry with bounded jittered backoff; writes are never retried (§9) | `functions/src/providerRetry.ts`, `functions/src/index.ts` | `functions/test/providerRetry.test.mjs` | Implemented in R13; applies to the MoMo status read only, no live provider call |
| REQ-PERF-04 | Client resources stay inside an install and cold-start budget (§15) | `app/src/main/res/drawable/`, `scripts/check_asset_budget.mjs` | `scripts/check_asset_budget.mjs` | Implemented in R13; the budget is static, cold-start time itself is unmeasured |
| REQ-PERF-05 | No unbounded Firestore listener or Room list read reaches the device (§9) | `app/src/main/java/com/example/data/remote/FirebaseService.kt`, `app/src/main/java/com/example/data/db/Daos.kt`, `scripts/check_query_limits.mjs` | `scripts/check_query_limits.mjs` | Implemented in R13; a static bound, not a load test |
| REQ-AI-01 | Server-side voice transcription (§9) | `functions/src/transcription.ts`, `app/src/main/java/com/example/data/remote/GeminiAudioTranscriptionService.kt` | `functions/test/transcription.test.mjs` | Implemented; deployment unavailable |
| REQ-SAFE-01 | SOS raise/acknowledge lifecycle (§10) | `firestore.rules`, `functions/src/index.ts` | `app/src/test/java/com/example/data/SosRaiseAuthorizationSecurityTest.kt`, `functions/test/sosDispatch.test.mjs` | Dispatch implemented server-side; FCM/SMS not exercised |
| REQ-SAFE-02 | A report about a person reaches an operator, with a priority and a response target (§10) | `functions/src/reports.ts`, `functions/src/index.ts`, `firestore.rules`, `app/src/main/java/com/example/ui/components/SafetyReportQueueSheet.kt`, `docs/safety/SAFETY_DESK_RUNBOOK.md` | `functions/test/reports.test.mjs`, `rules-test/firestore.rules.test.mjs` | Server collection, triage state machine and operator console implemented; no operator has ever used it |
| REQ-SAFE-03 | The alert's dispatch outcome is reported to the person, and never overstated (§10) | `functions/src/sosStatus.ts`, `functions/src/index.ts`, `app/src/main/java/com/example/data/remote/SafetyOutcomes.kt`, `app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt` | `functions/test/sosStatus.test.mjs` | Sentence composed server-side and shown verbatim; SMS/FCM delivery still unexercised |
| REQ-SAFE-04 | Guarantor identity reuse (NIN, phone, self-guarantee, velocity) is refused and recorded (§5.4) | `functions/src/guarantorIntake.ts`, `functions/src/index.ts`, `firestore.rules` | `functions/test/guarantorIntake.test.mjs`, `rules-test/firestore.rules.test.mjs` | Fingerprints computed server-side under a salt; refusals audited without storing a second identity copy |
| REQ-RATE-01 | Ratings and the reputation aggregate are written by the server, once per job per direction (§10) | `functions/src/ratingsCore.ts`, `functions/src/index.ts`, `firestore.rules` | `functions/test/ratingsCore.test.mjs`, `rules-test/firestore.rules.test.mjs` | Server-owned; the local row is a copy written only after the server accepts |
| REQ-PRIV-01 | Consent receipts, withdrawal and DSAR export (§8) | `functions/src/compliance.ts`, `functions/src/pii.ts`, `app/src/main/java/com/example/data/remote/ConsentVersions.kt`, `app/src/main/java/com/example/data/remote/FirebaseService.kt`, `docs/privacy/DSAR.md` | `functions/test/compliance.test.mjs`, `functions/test/pii.test.mjs`, `app/src/test/java/com/example/data/remote/ConsentVersionsTest.kt`, `rules-test/firestore.rules.test.mjs`, `scripts/check_consent_version.mjs`, `scripts/check_no_pii_logs.mjs`, `docs/privacy/ROPA.md` | Wired end to end since R09 (sheet records, export downloads, withdrawal recorded); client suite runs in CI |
| REQ-PRIV-02 | Retention schedule and the sweep that enforces it (§8) | `functions/src/retention.ts`, `functions/src/index.ts`, `docs/privacy/RETENTION.md` | `functions/test/retention.test.mjs`, `rules-test/firestore.rules.test.mjs` | Policy and sweep implemented; the schedule has never been observed running (nothing deployed) |
| REQ-PRIV-03 | Server-side account erasure in a defensible order (§8) | `functions/src/accountDeletion.ts`, `functions/src/index.ts` | `functions/test/accountDeletion.test.mjs`, `rules-test/firestore.rules.test.mjs` | Ordering, counts and refusal tested; every owner-writable Storage prefix is asserted; the Storage purge is not executed against a real bucket |
| REQ-PAY-05 | Platform fee and grand total are server-validated (§7) | `functions/src/pricing.ts`, `functions/src/momoCollection.ts` | `functions/test/pricing.test.mjs`, `functions/test/momoCollection.test.mjs` | Server rejects tampered stored quotes; Android still displays a local estimate |
| REQ-PAY-04 | Escrow release and refunds are server-authoritative (§7) | `functions/src/escrowRelease.ts`, `functions/src/refund.ts`, `functions/src/index.ts` | `functions/test/escrowRelease.test.mjs`, `functions/test/refund.test.mjs` | Policies tested; provider calls and client release path unverified |
| REQ-SESS-01 | Fresh authentication for destructive actions and token revocation (§3) | `functions/src/session.ts`, `firestore.rules`, `app/src/main/java/com/example/data/remote/FirebaseService.kt` | `functions/test/session.test.mjs` | Server/rules/client implemented; no project to verify token rejection |
| REQ-ADMIN-01 | Admin claim provisioning and server-verified operator gate (§10) | `scripts/grant-admin.js`, `functions/src/admin.ts`, `app/src/main/java/com/example/ui/screens/MainScreen.kt` | `functions/test/admin.test.mjs` | Server gate and audit trail implemented; live claim provisioning untested |
| REQ-SEC-01 | Private documents, job evidence, and no personal data in cloud backup (§8) | `storage.rules`, `firestore.rules`, `app/src/main/res/xml/backup_rules.xml`, `app/src/main/res/xml/data_extraction_rules.xml` | `rules-test/firestore.rules.test.mjs`, `rules-test/storage.rules.check.mjs`, `scripts/check_backup_policy.mjs` | Firestore rules execute in the emulator; Storage rules and the backup policy are checked statically (no Storage emulator, no on-device restore test) |
| REQ-DOC-01 | Documentation precedence and link integrity (§17) | `docs/DOCUMENT_MAP.md`, `docs/traceability.md` | `scripts/check_document_map.mjs`, `scripts/check_doc_links.mjs`, `scripts/check_traceability.mjs`, `scripts/check_readme_claims.mjs` | Implemented and checked |
| REQ-QA-01 | Test suites are registered, non-empty and enumerated with the command that runs them (§17) | `.github/workflows/ci.yml`, `functions/package.json`, `scripts/check_test_registration.mjs`, `docs/qa/TEST_STRATEGY.md` | `functions/test/handlers.emulator.mjs`, `rules-test/firestore.rules.test.mjs` | Every CI suite asserts an exact pass count, and the registration guard (with a self-test that proves it can fail) rejects a test file that no script runs |
| REQ-QA-02 | Coverage is measured and gated rather than asserted (§17) | `.github/workflows/ci.yml`, `.github/workflows/android.yml`, `functions/package.json`, `app/build.gradle.kts` | `docs/qa/TEST_STRATEGY.md` | Backend floors 90 lines / 80 branches / 90 functions against a measured 96.38/85.94/96.81; Android line floor 20 %, recorded per run in the Android CI log and the android-coverage artifact |
| REQ-UI-01 | User-facing copy is externalised and translatable (§17) | `app/src/main/res/values/strings.xml`, `app/src/main/res/values-sw/strings.xml`, `docs/ux/ACCESSIBILITY_AND_LOCALISATION.md`, `scripts/check_ui_copy.mjs` | `app/src/test/java/com/example/ui/AccessibilitySemanticsTest.kt` | Started: 15 critical strings in two locales; 472 inline sentences remain, frozen by the guard so the number cannot grow. The Swahili draft has no native-speaker review |
| REQ-UI-02 | Screens are navigable with a screen reader: headings, live regions, described state (§17) | `app/src/main/java/com/example/ui/a11y/Accessibility.kt` | `app/src/test/java/com/example/ui/AccessibilitySemanticsTest.kt` | Headings, assertive/polite live regions and state descriptions are asserted in the semantics tree; no TalkBack pass has been run on a device |
| REQ-UI-03 | Text meets the WCAG AA contrast floor (§17) | `app/src/main/java/com/example/ui/theme/Color.kt` | `app/src/test/java/com/example/ui/theme/ContrastTest.kt` | Light palette measured and gated after two real defects were corrected; the dark scheme has no assertions yet |
| REQ-UI-04 | Interactive targets are at least 48dp (§17) | `app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt`, `app/src/main/java/com/example/ui/components/AuthModal.kt` | `app/src/test/java/com/example/ui/AccessibilitySemanticsTest.kt` | The panic and dismiss controls are asserted at the floor; the 28-32dp icons elsewhere are decorative, not tappable |

## Story coverage by area (R15-P2-02)

The table above maps *requirements* to code and tests. The review's second finding was that it covered
only a fraction of the 185 stories in `prd.json`. This section closes that at the level the stories
actually belong to: every story's id starts with an area prefix, and every area is listed here with its
story count and either the requirement rows that cover it or an explicit statement that it is a gap.

`scripts/check_story_coverage.mjs` fails if a story area is missing from this table, if a count drifts,
or if a requirement id named here does not exist above. Counts are story counts, not status counts —
`scripts/check_story_status.mjs` reports the status distribution, which changes every round.

| Area | Stories | Requirement rows | Why it is, or is not, traced |
|---|---|---|---|
| `REM` | 73 | `REQ-ACC-01`, `REQ-ACC-02`, `REQ-AUTH-01`, `REQ-KYC-01`, `REQ-PAY-01`, `REQ-PAY-02`, `REQ-PAY-03`, `REQ-PAY-04`, `REQ-PAY-05`, `REQ-SAFE-01`, `REQ-SAFE-02`, `REQ-SAFE-03`, `REQ-SAFE-04`, `REQ-PRIV-01`, `REQ-PRIV-02`, `REQ-PRIV-03`, `REQ-PERF-01`, `REQ-PERF-02`, `REQ-PERF-03`, `REQ-PERF-04`, `REQ-PERF-05`, `REQ-REL-01`, `REQ-REL-02`, `REQ-REL-03`, `REQ-REL-04`, `REQ-REL-05`, `REQ-QA-01`, `REQ-QA-02`, `REQ-DOC-01` | Each remediation story implements one reviewer finding; the requirement rows are the behaviours those findings asked for. The round record in `reviewer_completions/` is the evidence |
| `RVW` | 15 | none | Review-programme bookkeeping (which reviewer runs when), recorded in `REVIEWER_IMPLEMENTATION_STATE.md`. Not a product requirement |
| `AUTH` | 12 | `REQ-AUTH-01`, `REQ-SESS-01` | Phone OTP identity, session handling and token revocation |
| `SEC` | 9 | `REQ-SEC-01`, `REQ-PRIV-01`, `REQ-PRIV-02`, `REQ-PRIV-03` | Rules, storage scope and PII handling |
| `KYC` | 7 | `REQ-KYC-01`, `REQ-KYC-02`, `REQ-KYC-03`, `REQ-KYC-04` | Guarantor and NIN verification |
| `LOC` | 5 | `REQ-LOC-01`, `REQ-MAP-01` | District-scoped discovery and location minimisation |
| `JOB` | 5 | `REQ-JOB-01`, `REQ-DOC-01` | Job lifecycle and authorship |
| `PAY` | 5 | `REQ-PAY-01`, `REQ-PAY-02`, `REQ-PAY-03`, `REQ-PAY-04`, `REQ-PAY-05` | Collection, escrow, payout, refund and the ledger |
| `DISP` | 5 | `REQ-DISP-01` | Dispute records exist and are authorized; there is no tested dispute UI, which is the gap |
| `ADMIN` | 4 | `REQ-ADMIN-01` | In-app operator surfaces only; the web dashboard required by §10 does not exist and is recorded as a gap in `requirement_file.md` §16 |
| `NOTIF` | 4 | `REQ-NOTIF-01` | SMS and FCM delivery |
| `REG` | 4 | `REQ-ACC-01` | Registration and onboarding state; the onboarding flow is asserted, the process-death path only by `StateRestorationTester` |
| `AT` | 4 | `REQ-NOTIF-01` | Africa's Talking integration; the provider is uncredited and unverified |
| `STAB` | 3 | `REQ-QA-01`, `REQ-QA-02` | Build stability, suites and coverage |
| `ROLE` | 3 | `REQ-ACC-02` | Client/worker mode switching and the permission matrix |
| `SKILL` | 3 | `REQ-TAX-01` | The 125-service taxonomy |
| `TRAIN` | 3 | `REQ-TRAIN-01` | Training gates activation |
| `MARKET` | 3 | `REQ-JOB-01` | Discovery, quotes and matching |
| `MAP` | 3 | `REQ-MAP-01` | Map fallback and key handling |
| `RATE` | 3 | `REQ-RATE-01` | Ratings are server-authoritative |
| `AI` | 2 | `REQ-AI-01` | Server-side transcription with no fabricated output |
| `COMM` | 2 | `REQ-COMM-01` | Job chat and sender identity |
| `SAFE` | 2 | `REQ-SAFE-01`, `REQ-SAFE-02`, `REQ-SAFE-03`, `REQ-SAFE-04` | SOS raise, dispatch, acknowledgement and the safety desk |
| `DB` | 2 | `REQ-QA-01` | Schema export and executed migrations; covered by QA rather than by its own row |
| `LEGAL` | 2 | `REQ-PRIV-01`, `REQ-PRIV-02`, `REQ-PRIV-03` | Consent receipts and retention; the privacy notice itself is UI copy with no DPIA |
| `OFF` | 1 | `REQ-PERF-01` | The offline action queue |
| `REL` | 1 | `REQ-REL-03` | Dependency and release-engineering tooling |
| `MATCH` | 16 | `REQ-MATCH-01` | Intelligent worker matching and automatic dispatch (phase 20). The geohash, discovery, eligibility/ranking and dispatch seams are implemented as pure, unit-tested modules; the Android surfaces, callables, rules and FCM delivery are not built, which is the gap |

## Known gaps

1. Two requirements have no automated test at all (`REQ-LOC-01`, `REQ-TRAIN-01` — `REQ-ACC-02` gained
   its rules-suite and Android coverage in R07); `REQ-SEC-01` has a static Storage-rules check but no
   Storage emulator run. REM-064 (executable
   Android suite) remains the gating task, and REM-019 (Firestore rules suite) closed in R07.
2. Android tests below `app/src/test` exist but cannot run in this environment; "implemented" here
   means the code and test source exist, not that the test passed.
3. This matrix claims no requirement is *verified*; it records where each requirement lives.
