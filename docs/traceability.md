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
| REQ-ACC-02 | Role permission matrix enforced server-side (§3) | `firestore.rules`, `app/src/main/java/com/example/ui/screens/MainScreen.kt` | `rules-test/firestore.rules.test.mjs`, `app/src/test/java/com/example/ui/viewmodel/WorkerAuthorizationSecurityTest.kt` | Rules exercised by the emulator job since R07 **for the rules that existed then**; the role-scoped SEC-010 rules have NOT been executed by any emulator (the last green run tested commit `836b5599`, which predates them -- see `docs/security/SEC_010_RULES_VERIFICATION.md` §4). The admin claim is still unprovisioned in any real project. The role-based replacement is tracked as **GAP-006** (authoritative, IN_PROGRESS); INT-015 describes the same work and is marked covered by it |
| REQ-LOC-01 | Location minimisation and district-level discovery (§4) | `app/src/main/java/com/example/util/LocationHelper.kt`, `firestore.rules` | NONE | Partial |
| REQ-KYC-01 | Exactly two distinct guarantors with recorded, dated consent and photographs (§5.2) | `app/src/main/java/com/example/util/GuarantorValidators.kt`, `functions/src/compliance.ts`, `firestore.rules` | `app/src/test/java/com/example/util/GuarantorValidatorsTest.kt`, `functions/test/compliance.test.mjs`, `rules-test/firestore.rules.test.mjs` | Consent is a server receipt with a version and a timestamp (R09); rules deny a filing without it |
| REQ-KYC-02 | NIN structural validation (§5.1) | `app/src/main/java/com/example/util/GuarantorValidators.kt` | `app/src/test/java/com/example/util/GuarantorValidatorsTest.kt` | Implemented |
| REQ-KYC-03 | Admin review queue with collusion flags (§5.4) | `functions/src/index.ts`, `functions/src/guarantorRisk.ts`, `functions/src/guarantorReview.ts` | `functions/test/guarantorRisk.test.mjs`, `functions/test/guarantorReview.test.mjs` | Server implemented; admin UI does not render flags yet |
| REQ-KYC-04 | Guarantor submission persistence (§5.3) | `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt` | `app/src/test/java/com/example/data/GuarantorVerificationPersistenceTest.kt` | Implemented; executed by the Android CI job |
| REQ-TRAIN-01 | Training completion gates worker activation (§6) | `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt` | NONE | Partial |
| REQ-TAX-01 | 125-service taxonomy validation (§7) | `app/src/main/java/com/example/data/db/ServiceTaxonomy.kt` | `app/src/test/java/com/example/data/db/ServiceTaxonomyValidationTest.kt` | Implemented; executed by the Android CI job |
| REQ-JOB-01 | Job lifecycle state machine and authorship (§9) | `firestore.rules`, `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt` | `app/src/test/java/com/example/data/JobStatusAuthorizationSecurityTest.kt` | Implemented; executed by the Android CI job |
| REQ-NOTIF-01 | SMS and FCM delivery for alerts (§10) | `functions/src/sms.ts`, `functions/src/sosDispatch.ts` | `functions/test/sms.test.mjs`, `functions/test/sosDispatch.test.mjs` | Implemented; provider credits/devices unavailable |
| REQ-NOTIF-02 | Provider-independent messaging with verified delivery receipts and offline-worker SMS fallback (§10) | `functions/src/messaging/smsProvider.ts`, `functions/src/messaging/ugatextProvider.ts`, `functions/src/messaging/webhookSignature.ts`, `functions/src/messaging/deliveryTracking.ts`, `functions/src/messaging/notificationPolicy.ts`, `functions/src/messaging/batching.ts`, `functions/src/messaging/service.ts` | `functions/test/messaging.ugatext.test.mjs`, `functions/test/messaging.delivery.test.mjs`, `functions/test/messaging.policy.test.mjs`, `rules-test/firestore.rules.test.mjs` | Implemented and executed (146 tests); no live send authorised, so acceptance-vs-delivery is unproven against a real handset |
| REQ-PAY-01 | MoMo collection initiation (§9) | `functions/src/momoCollection.ts` | `functions/test/momoCollection.test.mjs` | Implemented; sandbox unavailable |
| REQ-PAY-02 | Callback-confirmed escrow funding (§9) | `functions/src/momoConfirmation.ts`, `functions/src/index.ts` | `functions/test/momoConfirmation.test.mjs`, `functions/test/webhookAuth.test.mjs` | Implemented; sandbox unavailable |
| REQ-PAY-03 | Worker payout and settlement status (§9) | `functions/src/momoDisbursement.ts` | `functions/test/momoDisbursement.test.mjs` | Implemented; provider endpoint unavailable |
| REQ-AUTH-01 | Phone OTP yields a Firebase identity (§3) | `functions/src/otp.ts`, `app/src/main/java/com/example/data/remote/PhoneVerificationService.kt` | `functions/test/otp.test.mjs`, `app/src/test/java/com/example/data/remote/PhoneAuthServiceFailClosedTest.kt` | Implemented; real-project signup test outstanding |
| REQ-REL-01 | Artefacts, device data and keys are never tracked; the ignore rules are enforced (§17) | `.gitignore`, `scripts/check_repo_hygiene.mjs` | `scripts/check_repo_hygiene.mjs` | Implemented in R14; a tracked-file check plus an ignore-rule check, both with selftests |
| REQ-REL-02 | Static analysis runs on every pull request and its errors gate the build (§17) | `app/build.gradle.kts` (lint block), `.github/workflows/android.yml`, `scripts/check_lint_report.mjs` | `scripts/check_lint_report.mjs` | Wired in R14; the first real lint run is the CI job in this PR, no allowlist entries yet |
| REQ-REL-03 | Shipped dependencies are audited, inventoried and licence-gated (§17) | `functions/package.json`, `rules-test/package.json`, `scripts/report_dependencies.mjs`, `.github/workflows/ci.yml` | `scripts/report_dependencies.mjs`, `functions/test/*.test.mjs` | Implemented in R14; 0 high/critical advisories at HEAD, 28 moderate recorded |
| REQ-REL-04 | One file owns the version and a release build refuses to start without a signing key (§17) | `version.properties`, `app/build.gradle.kts` | `docs/ops/RELEASE_AND_SUPPLY_CHAIN.md` | Implemented in R14; validated at configuration time, proven by the CI release job |
| REQ-REL-05 | Deployment and rollback are documented, and what is untested is labelled untested (§17) | `firebase.json`, `.firebaserc`, `docs/ops/DEPLOY_AND_ROLLBACK.md` | `docs/qa/TEST_STRATEGY.md` | Documented in R14; no environment exists and no drill has been run |
| REQ-COMM-01 | Job chat between client and assigned worker, with a verified sender identity (§9) | `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt`, `app/src/main/java/com/example/data/remote/FirebaseService.kt` | `app/src/test/java/com/example/data/ChatSenderIdentityF5SecurityTest.kt` | Implemented earlier, traced in R15; the stream is bounded to the last 200 messages (R13) |
| REQ-DISP-01 | Dispute record and its authorization boundary (§9) | `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt`, `app/src/main/java/com/example/data/db/Entities.kt` | `rules-test/firestore.rules.test.mjs` | Implemented; there is no dispute UI path that is exercised by a test, which is stated as the gap |
| REQ-SUPPORT-01 | General account support-ticket lifecycle and operator controls (REM-132, §10) | `functions/src/supportTickets.ts`, `functions/src/index.ts`, `firestore.rules`, `firestore.indexes.json`, Android customer support models/service/sheet, and `admin-dashboard/src/App.tsx` plus `admin-dashboard/src/firebase/adminApi.ts` | `functions/test/supportTickets.test.mjs`, `functions/test/callables/supportTicketsFlow.test.mjs`, dashboard tests, Android parser tests, `rules-test/firestore.rules.test.mjs` | Customer support flow and server operator callables exist. The separate web engineering prototype reads only a minimized support queue; it has no ticket-update controls and is not an approved/deployed operational portal. The former native operator sheet is not composed on the customer/worker-only Android app. Local Functions suite passed 3,071/3,071 and dashboard tests 12/12; rules-emulator and Android verification were not run locally. Keep REM-132 `IN_PROGRESS` |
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
| REQ-ADMIN-01 | Admin claim provisioning and server-verified operator gate (§10) | `scripts/grant-admin.cjs`, `functions/src/admin.ts`, `app/src/main/java/com/example/ui/screens/MainScreen.kt` | `functions/test/admin.test.mjs` | Server gate and audit trail implemented; live claim provisioning untested |
| REQ-SEC-01 | Private documents, job evidence, and no personal data in cloud backup (§8) | `storage.rules`, `firestore.rules`, `app/src/main/res/xml/backup_rules.xml`, `app/src/main/res/xml/data_extraction_rules.xml` | `rules-test/firestore.rules.test.mjs`, `rules-test/storage.rules.check.mjs`, `scripts/check_backup_policy.mjs` | Firestore rules execute in the emulator; Storage rules and the backup policy are checked statically (no Storage emulator, no on-device restore test) |
| REQ-DOC-01 | Documentation precedence and link integrity (§17) | `docs/DOCUMENT_MAP.md`, `docs/traceability.md` | `scripts/check_document_map.mjs`, `scripts/check_doc_links.mjs`, `scripts/check_traceability.mjs`, `scripts/check_readme_claims.mjs` | Implemented and checked |
| REQ-QA-01 | Test suites are registered, non-empty and enumerated with the command that runs them (§17) | `.github/workflows/ci.yml`, `functions/package.json`, `scripts/check_test_registration.mjs`, `docs/qa/TEST_STRATEGY.md` | `functions/test/handlers.emulator.mjs`, `rules-test/firestore.rules.test.mjs` | Every CI suite asserts an exact pass count, and the registration guard (with a self-test that proves it can fail) rejects a test file that no script runs |
| REQ-QA-02 | Coverage is measured and gated rather than asserted (§17) | `.github/workflows/ci.yml`, `.github/workflows/android.yml`, `functions/package.json`, `app/build.gradle.kts` | `docs/qa/TEST_STRATEGY.md` | Backend floors 90 lines / 80 branches / 90 functions against a measured 96.38/85.94/96.81; Android line floor 20 %, recorded per run in the Android CI log and the android-coverage artifact |
| REQ-UI-01 | User-facing copy is externalised and translatable (§17) | `app/src/main/res/values/strings.xml`, `app/src/main/res/values-sw/strings.xml`, `docs/ux/ACCESSIBILITY_AND_LOCALISATION.md`, `scripts/check_ui_copy.mjs` | `app/src/test/java/com/example/ui/AccessibilitySemanticsTest.kt` | Started: 15 critical strings in two locales; 472 inline sentences remain, frozen by the guard so the number cannot grow. The Swahili draft has no native-speaker review |
| REQ-UI-02 | Screens are navigable with a screen reader: headings, live regions, described state (§17) | `app/src/main/java/com/example/ui/a11y/Accessibility.kt` | `app/src/test/java/com/example/ui/AccessibilitySemanticsTest.kt` | Headings, assertive/polite live regions and state descriptions are asserted in the semantics tree; no TalkBack pass has been run on a device |
| REQ-UI-03 | Text meets the WCAG AA contrast floor (§17) | `app/src/main/java/com/example/ui/theme/Color.kt` | `app/src/test/java/com/example/ui/theme/ContrastTest.kt` | Light palette measured and gated after two real defects were corrected; the dark scheme has no assertions yet |
| REQ-UI-04 | Interactive targets are at least 48dp (§17) | `app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt`, `app/src/main/java/com/example/ui/components/AuthModal.kt` | `app/src/test/java/com/example/ui/AccessibilitySemanticsTest.kt` | The panic and dismiss controls are asserted at the floor; the 28-32dp icons elsewhere are decorative, not tappable |

| REQ-TS-01 | Platform commission is a versioned, rule-based policy that refuses an incoherent rate rather than clamping it (§7) | `functions/src/commission.ts` | `functions/test/commission.test.mjs` | Implemented as a pure core with 20 executed tests; the callables still use the hardcoded 0.1 constant, so the policy is proven but not wired |
| REQ-TS-02 | Administrative authority is a least-privilege matrix, and sensitive records require a purpose (§16) | `functions/src/adminRoles.ts` | `functions/test/adminRoles.test.mjs` | Implemented as a pure core with 21 executed tests; no callable consults it yet |
| REQ-TS-03 | Enforcement is graduated, every action is recorded, and an appeal is always available (§18) | `functions/src/enforcement.ts`; `functions/src/enforcementReconciliation.ts`; `scripts/reconcile_enforcement_states.mjs`; `functions/src/incidentReporting.ts`; `functions/src/adminRoles.ts`; `functions/src/index.ts` (incident and appeal callables); `firestore.rules`; `app/src/main/java/com/example/ui/screens/MainScreen.kt`; `app/src/main/java/com/example/ui/components/SafetyAppealSheet.kt`; `app/src/main/java/com/example/ui/components/SafetyAppealQueueSheet.kt`; `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt`; `app/src/main/java/com/example/data/remote/FirebaseService.kt` | `functions/test/enforcement.test.mjs`; `functions/test/enforcementReconciliation.test.mjs`; `functions/test/callables/appealDecisionCapability.test.mjs`; `functions/test/handlers/incidentReporting.emulator.mjs` (Emulator not run locally); `rules-test/firestore.rules.test.mjs` (Emulator not run locally) | Current local source state remains partial, not end-to-end accepted. Decision history and appeals are stored in top-level `enforcement_records` / `enforcement_appeals`; the canonical current aggregate is `users/{uid}/enforcement/current`. The subject-facing `getMySafetyRestrictions` callable returns only the signed-in person's restriction references and appeal state, and the Android appeal form can select a listed reference while retaining manual entry. `acceptDispatch` reads the canonical aggregate in the assignment transaction and refuses an active or malformed `accept_job` restriction; `quoteWorkflow.ts` uses the same aggregate for quote submission and acceptance, and explicit activation also refuses an active or malformed `accept_job` restriction. The operator queue component is not composed into a screen. New submissions persist `outcome: null`; FakeFirestore covers the pending queue query, but legacy missing-versus-null behavior is unverified without Emulator evidence. Queue and decision authorization use `appeal.decide`; the production callable refuses `REDUCED` before mutation until an approved replacement-expiry input/policy exists, `OVERTURNED` clears only linked revocations and rebuilds the aggregate, and `UPHELD` leaves the restriction unchanged. No appeal result or expiry restores provider activation automatically. Ordinary admin and dispute `WORKER_SUSPENDED` paths still deactivate the provider and advance the fence without creating a canonical enforcement decision/appeal link; duration, capability scope, appeal route, and reactivation authority remain unresolved. Local Functions/FakeFirestore tests and static checks passed as recorded in the trust-safety matrix, but no Firestore Emulator, Android/device, production, or field acceptance was run. End-to-end appeal availability and complete enforcement coverage are not established. |
| REQ-TS-04 | Consent is a versioned receipt and withdrawal is an event, never a delete (§8) | `functions/src/consentLedger.ts` | `functions/test/consentLedger.test.mjs` | Implemented as a pure core with 19 executed tests; the existing `compliance.ts` consent path is separate and unchanged |
| REQ-TS-05 | The job agreement is versioned and content-addressed, and an amendment never overwrites its original (§9) | `functions/src/jobAgreement.ts` | `functions/test/jobAgreement.test.mjs` | Implemented as a pure core with 21 executed tests; no callable or screen uses it yet |
| REQ-TS-06 | Exact location is default-deny and a public provider card is an allow-list (§8) | `functions/src/locationPrivacy.ts` | `functions/test/locationPrivacy.test.mjs` | Implemented as a pure core with 26 executed tests; the Android map still reads the stored location |
| REQ-TS-07 | A dispute freezes settlement and its appeal goes to a different decider (§9) | `functions/src/disputeWorkflow.ts` | `functions/test/disputeWorkflow.test.mjs` | Implemented as a pure core with 31 executed tests; the existing dispute record has no lifecycle |
| REQ-TS-08 | Cancellation follows the seven brief cases and never applies an unapproved penalty (§12) | `functions/src/cancellation.ts` | `functions/test/cancellation.test.mjs` | Implemented as a pure core with 22 executed tests; the policy ships unapproved, so no fee can be charged until a business decision sets one |
| REQ-TS-09 | A safety incident is triaged against an SLA and HIGH/CRITICAL act immediately (§13) | `functions/src/incidentReporting.ts`; `functions/src/index.ts`; `app/src/main/java/com/example/ui/components/SafetyIncidentSheet.kt`; `app/src/main/java/com/example/ui/screens/MainScreen.kt`; `app/src/main/java/com/example/data/remote/FirebaseService.kt` | `functions/test/incidentReporting.test.mjs`; `functions/test/handlers/incidentReporting.emulator.mjs` (Emulator not run locally) | The policy core, intake callable and Android submission sheet exist. `MainScreen` sends type/severity/narrative only, with no `subjectUid` or `jobId`; therefore the current app route cannot create a subject enforcement record or deactivate a provider. The callable requires auth and enforced App Check but accepts caller-supplied severity/subject/job; `fileIncident` rejects only a self-target and does not bind the subject to a job participant or wrap this export in `rateLimited(...)`. A caller meeting those auth/App Check gates can request HIGH/CRITICAL against a non-self UID. A direct callable request with a subject writes top-level `safety_incidents` and `enforcement_records` and separately deactivates an existing active provider; CRITICAL still writes a page request. These writes are non-transactional; if the provider-suspension audit write fails, the handler throws before its later `safety_incidents` write even though the error text says the incident was recorded, while prior enforcement/provider writes stand. The triage/decision/public-view lifecycle is not integrated to this intake, and Emulator evidence is outstanding. |
| REQ-TS-10 | An abusive review can be hidden, and the reputation aggregate is recomputed from visible reviews (§14) | `functions/src/reviewModeration.ts` | `functions/test/reviewModeration.test.mjs` | Implemented as a pure core with 19 executed tests; nothing calls it yet |
| REQ-TS-11 | Reading another person's private data appends a tamper-evident audit entry, including refusals (§8) | `functions/src/sensitiveAccess.ts` | `functions/test/sensitiveAccess.test.mjs` | Implemented as a pure core with 19 executed tests; the chained ledger is not persisted to `admin_audit` yet |
| REQ-TS-12 | Retention is decided per category and a legal hold outranks every expiry (§8) | `functions/src/dataRights.ts` | `functions/test/dataRights.test.mjs` | Implemented as a pure core with 18 executed tests; the statutory periods are placeholders awaiting legal review |

| REQ-INT-01 | A posted job reaches the dispatch engine (§4, §9) | `functions/src/index.ts` (owner-consent callable, scheduled sweep + ports), `functions/src/matching/`, `app/src/main/java/com/example/data/remote/FirebaseService.kt`, `app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt`, `app/src/main/java/com/example/ui/screens/MainScreen.kt` | `functions/test/callables/dispatchConsent.test.mjs`, `functions/test/callables/dispatchContactDelivery.test.mjs`, `functions/test/matchingDispatchRunner.test.mjs`, `functions/test/matchingEligibility.test.mjs` | Owner-controlled flow is wired: the Android job screen exposes consent only to its authenticated owner while the job is open/unassigned, calls `setJobDispatchEnabled`, and reads the server-confirmed choice; the full client mirror omits the server-owned flag. The callable rechecks ownership/state transactionally and the scheduled runner requires literal `dispatchEnabled == true`. Local Node/FakeFirestore and static tests cover the consent/engine path; Emulator, device, and live push/SMS execution remain unverified. |
| REQ-INT-02 | Workers are contacted only for jobs matching their skill and radius (§4) | `functions/src/matching/eligibility.ts` | `functions/test/matchingEligibility.test.mjs` | Proven; the electrician/plumber exclusion is asserted explicitly |
| REQ-INT-03 | Commission is a versioned policy, not a constant (§7) | `functions/src/commission.ts` (unwired), `functions/src/pricing.ts` (live) | `functions/test/commission.test.mjs`, `functions/test/pricing.test.mjs` | The live path uses `PLATFORM_FEE_RATE = 0.1`; the versioned module is imported by nothing |
| REQ-INT-04 | A job agreement is versioned, content-addressed and accepted by both parties (§9) | `functions/src/jobAgreement.ts` (unwired) | `functions/test/jobAgreement.test.mjs` | No agreement concept exists in the product |
| REQ-INT-05 | A dispute has a lifecycle and freezes settlement (§9) | `functions/src/disputeWorkflow.ts` (unwired), `functions/src/index.ts` (live) | `functions/test/disputeWorkflow.test.mjs` | Live system uses `reportedBy`/`RESOLVED|REJECTED|ESCALATED`; the module uses `raisedBy`/7 statuses — a migration, not a swap |
| REQ-INT-06 | Cancellation follows an approved policy and refunds through one path (§12) | `functions/src/cancellation.ts` (unwired), `functions/src/refund.ts` (live) | `functions/test/cancellation.test.mjs`, `functions/test/refund.test.mjs` | No cancellation policy exists; the policy ships unapproved so no fee can be charged |
| REQ-INT-07 | Consent is versioned and bound to the document content (§8) | `functions/src/consentLedger.ts` (unwired), `functions/src/index.ts` (live) | `functions/test/consentLedger.test.mjs`, `functions/test/compliance.test.mjs` | Live recording exists; content hashing does not |
| REQ-INT-08 | Retention is per category and a legal hold outranks expiry (§8) | `functions/src/retention.ts` (heldDocumentPaths and jobIdOf); `functions/src/index.ts` (idsUnderActiveDispute and scheduled applyRetentionPolicy) | `functions/test/dataRights.test.mjs`, `functions/test/callables/retentionProgressFlow.test.mjs`, `functions/test/callables/retentionSweep.test.mjs` | Node/FakeFirestore covers live-dispute matching, bounded-page progress, release-after-wrap, legacy statuses, failed-lookup fail-closed behavior, and expired records surviving a hold. LEGAL_HOLDS remains declarative and is not directly consulted by the sweep; dispute lookup and irreversible record erasure are not atomic (hold-creation TOCTOU remains), and Emulator/runtime evidence is outstanding. PRD INT-011 status remains unchanged. |
| REQ-INT-09 | A user can export, correct and delete their data (§8) | `functions/src/index.ts` (live), `functions/src/dataRights.ts` (unwired) | `functions/test/accountDeletion.test.mjs`, `functions/test/dataRights.test.mjs` | Export and deletion exist; **correction does not** |
| REQ-INT-10 | Exact location is default-deny and the public card is an allow-list (§8) | `functions/src/locationPrivacy.ts` (unwired) | `functions/test/locationPrivacy.test.mjs` | No gate is applied; the map reads stored coordinates |
| REQ-INT-11 | Review moderation repairs the aggregate it hides from (§14) | `functions/src/reviewModeration.ts` (unwired), `functions/src/ratingsCore.ts` (live) | `functions/test/reviewModeration.test.mjs`, `functions/test/ratingsCore.test.mjs` | No moderation path exists; ratings are add-only |
| REQ-INT-12 | Payment is verified, settled and refunded server-side with no fabricated state (§7) | `functions/src/momoCollection.ts`, `functions/src/momoConfirmation.ts`, `functions/src/escrowRelease.ts`, `functions/src/refund.ts` | `functions/test/momoConfirmation.test.mjs`, `functions/test/escrowRelease.test.mjs`, `functions/test/refund.test.mjs` | **Implemented and wired**; provider calls unverified for want of a sandbox |

| REQ-INT-13 | Enforcement restricts user capabilities and always allows an appeal (§18) | `functions/src/enforcement.ts`; `functions/src/enforcementReconciliation.ts`; `scripts/reconcile_enforcement_states.mjs`; `functions/src/index.ts`; `functions/src/quoteWorkflow.ts`; `functions/src/matching/acceptanceEligibility.ts`; `firestore.rules`; `app/src/main/java/com/example/data/remote/FirebaseService.kt` | `functions/test/enforcement.test.mjs`; `functions/test/enforcementReconciliation.test.mjs`; `functions/test/callables/appealDecisionCapability.test.mjs`; `functions/test/handlers/incidentReporting.emulator.mjs` (Emulator not run locally); `rules-test/firestore.rules.test.mjs` (Emulator not run locally) | Partial integration; do not mark the story complete. Top-level `enforcement_records` / `enforcement_appeals` remain history, while `users/{uid}/enforcement/current` is the canonical current aggregate. Current source gates include Firestore `post_job`, `accept_job`, direct pending quote creation and chat writes; callable `acceptDispatch`, shared quote submission/acceptance, activation, rating/message authorization, and payout/advance reservation paths. These gates are limited to their named capabilities and are not proof of complete coverage. `incidentReporting.isFrozenForSafety` remains a pure helper without callable Firestore-read wiring. Ordinary admin and dispute suspension still use provider flags plus the coordination fence without a linked canonical decision/appeal policy, so the owner-sensitive reactivation path remains unresolved. Reconciliation is bounded and dry-run-first but was not run; Rules Emulator, Android/device, production and field evidence are absent. Protected PRD status remains unchanged; do not substitute this trace row or local tests for acceptance. |
| REQ-INT-14 | A safety incident is one store, triaged against an SLA, acting before a human reads it (§13) | `functions/src/incidentReporting.ts`; `functions/src/index.ts`; `functions/src/reports.ts`; `app/src/main/java/com/example/ui/screens/MainScreen.kt`; `app/src/main/java/com/example/ui/components/SafetyIncidentSheet.kt` | `functions/test/incidentReporting.test.mjs`; `functions/test/reports.test.mjs`; `functions/test/handlers/incidentReporting.emulator.mjs` (Emulator not run locally) | The intake callable and Android sheet exist, but the sheet supplies no subject or job; a CRITICAL page request can be made without an enforcement freeze, and the callable now labels that response page-only with explicit no-freeze wording (FakeFirestore regression; Emulator not run). Intake persists to separate top-level `safety_incidents`, while the existing `reports` path remains; `publicIncidentView` and the triage/decision lifecycle are not wired into intake. The direct callable accepts caller-supplied severity/subject and has no subject/job participant binding or `rateLimited(...)` wrapper, so high/critical requests can target an unrelated non-self UID before review. Single-store migration, abuse/authorization controls, privacy projection and Emulator evidence remain open. |
| REQ-INT-15 | Administrative authority is a role, not a boolean (§16) | `functions/src/adminRoles.ts` (unwired), `functions/src/admin.ts` (live) | `functions/test/adminRoles.test.mjs`, `functions/test/admin.test.mjs` | 16 callables authorize through one claim check; all administrators are equivalent |
| REQ-INT-16 | Every read and write of a sensitive record is audited (§8) | `functions/src/sensitiveAccess.ts` (unwired), `functions/src/admin.ts` (partial) | `functions/test/sensitiveAccess.test.mjs`, `scripts/check_admin_audit_written.mjs` | 9 of 16 admin-gated callables are unclassified by the audit guard, including `refundEscrow`, which moves money |

| REQ-GAP-01 | The rules and functions under test are the ones actually deployed (§17) | `.github/workflows/deploy.yml`, `firestore.rules` | `scripts/check_deploy_ref_gate.mjs` | **Not achieved**: 122 deploy runs, every Deploy step skipped for want of a service-account secret |
| REQ-GAP-02 | A worker can complete identity verification inside the app (§5) | `app/src/main/java/com/example/data/remote/FirebaseService.kt` | `app/src/test/java/com/example/data/remote/UploadEvidenceContractTest.kt` | **Broken**: the upload method is defined and called by no production file; `index.ts:2396` records the same gap |
| REQ-GAP-03 | Every administrator action that changes data is attributed, and cannot silently go unaudited (§16) | `functions/src/index.ts` | `scripts/check_admin_audit_written.mjs` | **Partial**: 5 mutating callables unaudited; a failed audit write does not fail the operation |
| REQ-GAP-04 | A user can block another user (§13) | (none) | (none) | **Absent**: no implementation anywhere in the 113 Kotlin files |
| REQ-GAP-05 | Age and prohibited-service rules are enforced (§8, §13) | (none) | (none) | **Absent**: no age gate, no prohibited-service list |
| REQ-GAP-06 | Payments produce a receipt the payer can read (§7) | (none) | (none) | **Absent**: no receipt document type |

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
| `SCN` | 2 | `REQ-SAFE-01`, `REQ-SAFE-02`, `REQ-PRIV-01`, `REQ-PAY-04` | Real-world failure scenarios the master prompt names: worker incapacity mid-job and support impersonation. Both are PURE decision modules with tests (`workerIncapacity.ts` 25, `supportImpersonation.ts` 21) and no transport or UI yet, so the rows trace the logic rather than a shipped flow. Recorded as IN_PROGRESS rather than traced-to-nothing, because the wording and the decision rules are the part that must not be improvised under pressure |
| `MSG` | 1 | `REQ-NOTIF-02` | UgaText migration and offline-worker alerts; one story because it ships as one change set, traced to the messaging requirements rather than split artificially |
| `REM` | 152 | `REQ-ACC-01`, `REQ-ACC-02`, `REQ-AUTH-01`, `REQ-KYC-01`, `REQ-PAY-01`, `REQ-PAY-02`, `REQ-PAY-03`, `REQ-PAY-04`, `REQ-PAY-05`, `REQ-SAFE-01`, `REQ-SAFE-02`, `REQ-SAFE-03`, `REQ-SAFE-04`, `REQ-PRIV-01`, `REQ-PRIV-02`, `REQ-PRIV-03`, `REQ-PERF-01`, `REQ-PERF-02`, `REQ-PERF-03`, `REQ-PERF-04`, `REQ-PERF-05`, `REQ-REL-01`, `REQ-REL-02`, `REQ-REL-03`, `REQ-REL-04`, `REQ-REL-05`, `REQ-QA-01`, `REQ-QA-02`, `REQ-DOC-01` | Each remediation story implements one reviewer finding; the requirement rows are the behaviours those findings asked for. The round record in `reviewer_completions/` is the evidence |
| `RVW` | 15 | none | Review-programme bookkeeping (which reviewer runs when), recorded in `REVIEWER_IMPLEMENTATION_STATE.md`. Not a product requirement |
| `AUTH` | 12 | `REQ-AUTH-01`, `REQ-SESS-01` | Phone OTP identity, session handling and token revocation |
| `SEC` | 12 | `REQ-SEC-01`, `REQ-PRIV-01`, `REQ-PRIV-02`, `REQ-PRIV-03`, `REQ-ACC-02` | Rules, storage scope and PII handling. SEC-010, SEC-011 and SEC-012 were added by the T-01 GAP-006 design review. **SEC-012 is DONE** (`readAdminRolesClaim` refuses a malformed claim). **SEC-011 and SEC-010 are VERIFICATION_PENDING**: the provisioning CLI now assigns roles and audits before writing, but no account was ever provisioned; the rules now scope by role, but the 174-assertion suite has never executed in an emulator. Neither is claimed as verified, and the remaining requirement for each is recorded in `prd.json` and in `docs/security/SEC_010_RULES_VERIFICATION.md` §4. |
| `KYC` | 7 | `REQ-KYC-01`, `REQ-KYC-02`, `REQ-KYC-03`, `REQ-KYC-04` | Guarantor and NIN verification |
| `LOC` | 5 | `REQ-LOC-01`, `REQ-MAP-01` | District-scoped discovery and location minimisation |
| `JOB` | 5 | `REQ-JOB-01`, `REQ-DOC-01` | Job lifecycle and authorship |
| `PAY` | 5 | `REQ-PAY-01`, `REQ-PAY-02`, `REQ-PAY-03`, `REQ-PAY-04`, `REQ-PAY-05` | Collection, escrow, payout, refund and the ledger |
| `DISP` | 5 | `REQ-DISP-01` | Dispute records exist and are authorized; there is no tested dispute UI, which is the gap |
| `ADMIN` | 4 | `REQ-ADMIN-01` | Native operator surfaces remain removed; a limited read-only web prototype and scoped queue callables exist for engineering review, but not an approved or deployed operational dashboard. The §10 architecture/access specification and named operator authorization remain pending |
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
| `SAFETY` | 14 | `REQ-TS-01`, `REQ-TS-02`, `REQ-TS-03`, `REQ-TS-04`, `REQ-TS-05`, `REQ-TS-06`, `REQ-TS-07`, `REQ-TS-08`, `REQ-TS-09`, `REQ-TS-10`, `REQ-TS-11`, `REQ-TS-12` | The Phase 1-8 trust, safety and privacy cores. Each is a pure module with executed tests and no caller: the behaviour is proven, the integration is not, which is why every row above says implemented-not-wired. SAFETY-013 and SAFETY-014 were added by the T-01 GAP-006 design review: both are authorization defects in shipped callables (`appeal.decide` and `recovery.decide` are declared and enforced nowhere) |
| `INT` | 16 | `REQ-INT-01`, `REQ-INT-02`, `REQ-INT-03`, `REQ-INT-04`, `REQ-INT-05`, `REQ-INT-06`, `REQ-INT-07`, `REQ-INT-08`, `REQ-INT-09`, `REQ-INT-10`, `REQ-INT-11`, `REQ-INT-12`, `REQ-INT-13`, `REQ-INT-14`, `REQ-INT-15`, `REQ-INT-16` | Integration stories from `docs/PR183_INTEGRATION_AUDIT.md`. Each names the live implementation and the pure core it must be joined to; a story is only done when a user can reach the behaviour and the server enforces it |
| `GAP` | 26 | `REQ-GAP-01`, `REQ-GAP-02`, `REQ-GAP-03`, `REQ-GAP-04`, `REQ-GAP-05`, `REQ-GAP-06` | Gaps found by `docs/SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md` that had no PRD story at all. Each is NOT_STARTED with the evidence for the gap in its note |

## Known gaps

1. Two requirements have no automated test at all (`REQ-LOC-01`, `REQ-TRAIN-01` — `REQ-ACC-02` gained
   its rules-suite and Android coverage in R07); `REQ-SEC-01` has a static Storage-rules check but no
   Storage emulator run. REM-064 (executable
   Android suite) remains the gating task, and REM-019 (Firestore rules suite) closed in R07.
2. Android tests below `app/src/test` exist but cannot run in this environment; "implemented" here
   means the code and test source exist, not that the test passed.
3. This matrix claims no requirement is *verified*; it records where each requirement lives.

| FULL | 61 | REQ-INT-01, REQ-INT-12, REQ-INT-09 | Completion mission in requirement_file.md §20; each story tracks connected workflow acceptance, tests and explicit blockers. |


| FULL-037 | requirement_file.md §20.5 | kycSubmission.ts + index.ts owner state/correction, FirebaseService/repository/ViewModel/sheet |12 executed callable +1 source-wiring Node cases;2 Kotlin,2 emulator and1 rules case written/unrun | TESTING, real integration and FULL-038 open |

| FULL-038 | requirement_file.md §20.6 | index.ts owner-only status; typed Android parser/service/repository/ViewModel/screen |8 executed fake-callable +1 source-wiring case;8 new Kotlin and1 emulator written/unrun | IMPLEMENTING; course/duration/operator completion/real integration unfinished |

| FULL-055 | requirement_file.md §20.7–20.8 | index.ts atomic activation + in-app notice; FirebaseService bound receipt; AdminQueueSheet capability/outcome UI |21 executed callable +1 source-wiring Node cases;3 emulator +2 Compose written/unrun | TESTING; provider client override narrowed by FULL-039 but real rules/deployed, prerequisite provenance, push/handset and historical notes open |

| FULL-039 | requirement_file.md §20.9 | provider rules + owner-bound FirebaseService payload; docs/security/CLIENT_WRITE_AUDIT.md |6 executed source-contract checks;6 rules cases written/unrun | IMPLEMENTING; remaining sinks, historical trust data and real rules/Android open |
| FULL-040 | requirement_file.md §20.10 | strict fileDispute + canonical receipt; server-first Android filing; retired mirror/replay/decisions; server-only dispute rules |9 executed callable +4 source checks;3 Kotlin + strengthened queue,2 rules +2 handlers written/unrun | IMPLEMENTING; FULL-019 financial serialization, historical cases/evidence/readback/recovery and actual integration open |

| FULL-046 | requirement_file.md §20.11 | index.ts durable cursor/hold chunks; firestore.indexes.json; RETENTION.md recovery |14 executed compiled/fake cases and4 mutation probes;2 handlers+1 rules case written/unrun | IMPLEMENTING; FULL-047 legal policy, source/dispute isolation and deployed query/SLO unverified |

| FULL-039 quote follow-on | requirement_file.md §20.12 | job_quotes deny update/delete; quoteClientBoundary SOURCE tests; role-matrix expectation |4 new source cases and1/1 restored source probes;3 rules cases+2 strengthened denials written/unrun | IMPLEMENTING; create/read-role/historical, FULL-024 connected quote lifecycle and actual rules open |

| FULL-039 quote-create follow-on | requirement_file.md §20.13 | job_quotes isPendingQuoteSubmission schema; quoteClientBoundary SOURCE contracts |5 added source cases,6 restored source probes;3 rules/control cases written/unrun | IMPLEMENTING; arithmetic/metadata provenance, read roles, history/consent, FULL-024 workflow and real rules/operator checks open |


### Continuation iteration18 — FULL-039 KYC/training boundary

KYC and training decision records now deny every client create/update/delete, including legacy
and role-scoped admins and freshly authenticated owners. Legacy KYC creation bypassed callable
age/private-path/queue contracts; reviewer updates bypassed audited review, while direct deletion
could erase a decision and enable delete/recreate. Document-read capability is not write authority.
Owner/canReadKyc reads and approval vocabularies are unchanged. Existing Admin SDK KYC submit/
resubmit/review/guarantor mirror and account-erasure paths remain unaffected; their separate gates
are not certified by rules bypass. Android KYC intake/correction already invokes callables and
training status uses getMyWorkerTrainingState; only stale Android comments changed this slice.

No production training completion writer exists. FULL-038 programme/evidence/operator workflow
remains unfinished: denying the client backdoor does not implement certification. No endpoint,
programme/duration/fee/retention policy or operator authority invented. Old manual admin-client
writes and individual decision deletion will intentionally fail. Real rules, callable/operator
compatibility and erasure/hold acceptance must precede rollout; no deploy authorized.

Tests: `functions/test/identityDecisionClientBoundary.test.mjs`, `rules-test/firestore.rules.test.mjs`, `scripts/check_kyc_vocabulary.mjs`, `app/src/test/java/com/example/data/remote/SecurityRulesInvariantsTest.kt`.

6 new SOURCE contracts: baseline2pass4fail ->6pass. Six rules-source mutation probes restored
reviewer writes separately: KYC create/update/delete failed1/2/2 tests, training each failed1; exact
bytes restored. Vocabulary guard retires the dead legacy client helper, requires explicit complete
mutation denial with no in-block override and matching server approval readers/writer;16 selftests
include legacy half-fixes, comment-only denial, override and transactional-reader drift. This narrow
source check is not a rules compiler/evaluator or overlapping-wildcard proof. Kotlin invariant
expectations and4 real-rules unsafe success expectations updated.3 new real rules cases cover
legacy/all7 role claims, owners/strangers, own-path intake, decision rewrite/delete, unchanged reads
and rules-disabled server controls; WRITTEN NOT RUN locally (no Java/JDK). Kotlin also UNRUN.

TypeScript build and2669/2669 backend=2223core+446callable pass,0fail/skip. Core coverage floor
passes unchanged96.68/90.46/96.48 (line/branch/function). Rules discovery now226total/213runnable/
13Storage-gated, not a local execution claim. Prior merged PR236 CI does not verify these local
iterations. FULL-039 IMPLEMENTING, FULL-038 unfinished, overall NOT READY; actionable backlog
remains. No commit/push/merge/deploy/provider call. All retention/proposal changes preserved.


### Continuation iteration19 — FULL-039 unused identity-write retirement

Closed the unused users/{uid}/verification client-write override: all client writes are denied,
including identity reviewers; existing owner/canReadKyc reads stay unchanged. No production consumer
or SDK writer for this nested bucket was found. It is not a second KYC decision store, and closing
it does not migrate or erase historical records or implement an operator workflow.

Retired the unused Android workerId/Boolean submitGuarantorVerification overload to unconditional
false with no SDK/consent side effects; removed its private delete/recreate helper. The rules had
already denied those direct guarantor writes. Live repository calls the typed consentVersion
server-callable overload, whose body/payload/cancellation semantics remain byte-identical. No
fallback to the retired overload is allowed. Guarantor uploads/reads/server intake are unchanged.

Tests: `functions/test/identityLegacyClientBoundary.test.mjs`, `rules-test/firestore.rules.test.mjs`, `app/src/test/java/com/example/data/remote/SecurityRulesInvariantsTest.kt`.

4 new SOURCE tests: baseline2pass2fail ->4pass. Four separate source probes (reviewer write
restored, legacy fabricated success, legacy consent side effect, repository wired to retired
overload) each fail1 test, exact restored. Existing Kotlin verification invariant updated;2 new
real-rules cases cover anonymous/owner/stranger/legacy/all7 role admins, create/update/replace/
delete, surviving data, unchanged owner/reviewer read controls and rules-disabled SDK controls.
Real rules and Kotlin checks are WRITTEN NOT RUN locally without Java/JDK; source checks do not
prove rule evaluation, Kotlin runtime, operator compatibility or legal erasure.

TypeScript build2673/2673 backend=2227core+446callable PASS0fail/skip; core floor unchanged96.68/
90.46/96.48. Rules declarations/pins228total=215runnable+13Storage-gated (not an emulator-run claim).
FULL-039 remains IMPLEMENTING and overall NOT READY. Changes local/uncommitted on88d4cae; prior
merged PR236 CI does not validate them. No new endpoint/policy/fee/flag/provider call/push/deploy.


### Continuation iteration20 — FULL-056 exact collection evidence

4 new compiled-runtime regressions: expanded baseline35pass3fail ->38pass; covers parser/direct
adapter bypass, sub-ULP/safe-limit/long decimal fractions, invalid-no-effect, later exact recovery,
duplicate terminal verification and exact-format controls. Three compiled probes (parser only,
decision only,both) fail2/2/3 tests; exact restored. Fresh build2677/2677 backend=2231core+446callable,
0fail/skip, core90/80/90 floor unchanged96.68/90.46/96.48 PASS. Injected confirmation dependencies
are not Firestore isolation, provider or Android evidence. No real provider call/deploy/push/commit.

`functions/src/momoConfirmation.ts` and `functions/test/momoConfirmation.test.mjs` implement/test both boundaries. Connected polling/callback consumer in `functions/src/index.ts` is unchanged.


### Continuation iteration21 — FULL-057 exact collection job-reference evidence

4 new compiled-runtime cases: expanded42-case baseline39pass3fail ->42pass. Seven existing
positive/stale/money/currency fixtures carry the actual initiation job reference; assertions exact.
4 new compiled orchestration+real commit/update helper cases with fake Firestore cover provenance/
escrow staging, missing/mismatch no-effect, stale binding and competing queries. Fake commits are
explicitly serialized: initial unsynchronized execution exposed this fake's known lack of commit
isolation, not real Firestore behavior. A missing payable-budget fixture was corrected, not a
production eligibility gate.2 real Firestore handler cases written/unrun for competing commits/
shared updateTime and missing-reference recovery. No provider call or real isolation proof.

Four compiled probes: allow missing reference/remove equality/remove stored binding/omit checked
provenance fail3/3/1/3 tests; exact restored. Additional SOURCE mapper probe fails1; exact restored. Build2686/2686 backend=2235core+451callable0fail/skip
and core90/80/90 floor96.68/90.49/96.48 PASS. Rules228total/215runnable/13Storage-gated unchanged;
handler declarations/pin278 (2 added, not locally executed). Prior CI does not verify this work.

`functions/src/momoConfirmation.ts`, `functions/test/momoConfirmation.test.mjs`, `functions/test/callables/collectionJobReferenceFlow.test.mjs` and `functions/test/handlers.emulator.mjs` cover implementation and respective runtime/helper/unrun real-Firestore evidence.


### Continuation iteration22 — FULL-058 collection lookup identity

FULL-058 — collection lookup identity (TESTING). Stored payer/provider identifiers now retain
raw-type rejection instead of String coercion. The shared polling/callback loader checks at most two
provider aliases and refuses duplicate aliases or a document-id/other-row alias collision. Unique
canonical IDs, unique aliases and same-row dual matches remain compatible. Lookup errors propagate;
no direct-ID fallback bypasses an unavailable ambiguity check. Nonterminal malformed/blank/padded
stored provider references enter NEEDS_RECONCILIATION through the existing revision-CAS update before
configuration, credentials or provider access; stale holds fail without overwrite. Evidence is not
rewritten, escrow is not funded and payment must not be retried. Terminal historical semantics remain
unchanged; this is not a history repair or certification.

Callers reviewed: getMoMoCollectionStatus and callback pull-verification share the loader; initiation,
reservation, confirmationSuccess/confirmationUpdate and Android transactionRef contract stay unchanged.
This bounded identity fix is independent of unfinished FULL-001 migration and does not enable payments.
An extra indexed equality lookup is now required even for direct IDs. No uniqueness constraint or
serializable alias-insertion protection is claimed: concurrent alias creation, historical duplicates,
canonical identity/history audit and operator remediation remain open.

Evidence: fresh baseline2686/2686; initial new combined regressions45pass6fail of51, then51pass;
seventh assembled-callable case7/7pass. Final build and2696/2696 backend=2238core+458callable pass,
0fail/skip.52/52 combined confirmation/assembled lookup cases pass. Four independently restored
compiled probes (payer coercion, duplicate acceptance, alias collision acceptance, malformed-reference
bypass) fail1/1/1/3 tests; exact compiled bytes restored, then rebuilt before final coverage.
Core96.68/90.50/96.48; entry52.31/67.13/57.26; whole79.48/85.89/86.63 (line/branch/function).
Two real Firestore assembled-handler cases written, syntax checked, NOT RUN; handler declarations/pin
280. No Java available; fakes do not establish Firestore isolation. No authorized provider, Android,
rules-emulator or deployed acceptance executed. Existing rules228total/215runnable/13Storage-gated
unchanged. Four new failure witnesses are local mutation evidence, not external verification.

400 PRD stories=342preserved+58mission:37NOT_STARTED/4BLOCKED/5IMPLEMENTING/12TESTING;
0COMPLETED/VERIFIED_EXTERNALLY. All399 prior story objects retained. No flags, approved fee/rounding,
advance/retention policy, client payload, rules or index migration changed. No commit/push/deploy or
provider request. NOT READY — critical implementation or security gaps remain; independent backlog
continues. D-2026-11-24-71 and requirement§20.18 record the dependency deviation and release limits.

Final iteration22 checks:254/254 CI-declared simple guard commands PASS sequentially; Android lint-report checker excluded because no generated lint XML/JVM exists (not a pass). Five-document live coverage consistency PASS; secret scan PASS. An initial parallel guard run let two destructive secret-scan probes overlap; the synthetic config probe was removed by restoring the exact pre-iteration config bytes (baseline hash equals HEAD), then all254 guards rerun sequentially. No credential/config change retained.399 prior PRD story objects, every baseline file and ordinary index bytes preserved.14 existing paths changed plus the new assembled-callable test; no missing baseline files. Coverage first run overlapped mutation probes and was discarded; authoritative coverage rerun only after restoration and a clean rebuild.


### Continuation iteration23 — FULL-059 authorized confirmation snapshot

FULL-059 — preserve the authorized confirmation snapshot (TESTING). The assembled status callable
loaded and authorized one record, then the confirmation dependency resolved the public reference again.
A concurrent payer replacement or alias retarget could expose another record's terminal outcome or
attempt its verification without authorizing that second snapshot. This was a separate TOCTOU defect,
not a claim that client rules allow such privileged mutations.

The private confirmation-dependency factory now requires the entry point's server-loaded snapshot;
its loader returns only that snapshot for its canonical document ID, with no second reference lookup.
Polling and authenticated callback pull-verification both pass the selected snapshot. Caller-supplied
objects cannot enter this factory. Provider identity, revision and notification recipient/job now come
from the same selected record. Existing revision-CAS update and success/escrow commit helpers still
reject every stale mutation. Terminal results may reflect the authorized earlier snapshot, not a
freshness guarantee; no replacement payer or replacement alias is adopted. No core API, client payload,
terminal-history rule, financial policy/flag, provider request or index migration changed.

Four new assembled-callable regressions demonstrate ownership replacement, alias retarget to another
payer/document, stale malformed-reference hold, and deletion/interruption without payment recreation.
Red0pass4fail ->green4pass; independent compiled reload mutation fails all4, bytes restored. No provider
or network call. FakeFirestore exercises the real mapper, callable, confirmation orchestration and
revision-CAS update helper, but is not real Firestore commit-isolation evidence. Existing real-Firestore
confirmation concurrency/recovery handlers remain written/unrun; no new emulator execution claimed.

Final rebuild and2700/2700backend=2238core+462callable PASS0fail/skip, after mutation restoration.
Core96.68/90.50/96.48; entry52.36/67.17/57.26; whole79.49/85.91/86.63 (line/branch/function).
Entry15344of38602compiledlines39.7%; no coverage exclusions/floors weakened. An earlier full run
concurrent with the mutation was discarded; the authoritative full suite and coverage ran sequentially
after restoring/rebuilding. Runtime financial changes limited to the private dependency factory and its
two entry-point calls. Additional alias query from FULL-058 remains; global alias uniqueness/concurrent
alias insertion, canonical contracts/history, reservations/reconciliation/refunds/payouts/ledger and
independent marketplace/security/Android workflows remain open. No claim of completed FULL-001.

401 PRD stories=342preserved+59mission:37NOT_STARTED/4BLOCKED/5IMPLEMENTING/13TESTING;
0COMPLETED/VERIFIED_EXTERNALLY. All400 prior story objects preserved. FULL-059 depends on FULL-001;
this independent authorization fix precedes canonical migration without enabling dependent workflows.
D-2026-11-24-72 / requirement§20.19. No Java/JVM/Android SDK/device/authorized provider acceptance;
FULL-007 actual provider evidence, FULL-013 verified refund adapter, FULL-018 approved advance offsets
and FULL-047 approved legal retention remain blockers. No commit/push/deploy requested or performed.
NOT READY — critical implementation or security gaps remain; safely implementable backlog continues.

Final iteration23 evidence:56/56 targeted confirmation/lookup/authorization cases and the five-document live coverage consistency check PASS.254/254 CI-declared simple guard command invocations pass after correcting a prose ambiguity in TASKS (command invocations are not script-module count); lint-report artifact gate excluded, not passed. Separate scope review:11 baseline paths changed since iteration22 plus the new assembled-callable test; no baseline files missing, all400 existing PRD story objects and ordinary Git index bytes preserved. Secret scanner and its synthetic probes were run sequentially; no config/probe change retained. No real provider, emulator or Android acceptance claimed.


### Continuation iteration24 — FULL-060 stored collection state validation

FULL-060 — unknown stored collection state is not payment evidence (TESTING). The live mapper
String-coerced status arrays such as [SUCCESSFUL] into a canonical success; with an existing version
marker/timestamp this could manufacture a successful terminal response. Unknown state strings also
fell through as automatic pending verification. This is a durable-data trust-boundary defect, not
proof that client rules allow malicious payment writes.

The mapper now accepts only string status. One shared private classifier recognizes PENDING, UNKNOWN,
SUCCESSFUL, FAILED and NEEDS_RECONCILIATION without coercion. Both direct decision and orchestration
return NEEDS_RECONCILIATION/action none for malformed or unrecognized state, before config/token/query.
The response uses reason invalid_stored_status and explicitly says not to retry payment. No status,
version, timestamp or financial history is rewritten; this is a read-only response, NOT a persisted
hold or operator repair. Known string normalization and historical terminal evidence semantics remain
unchanged. No provider amount/currency, eligibility, reservation, CAS, commit or notification policy
changed. Polling and authenticated callback share the protected core and server-selected snapshot.

Writers/callers reviewed: initiation/reservation persist PENDING; provider verification writes canonical
PENDING/UNKNOWN/SUCCESSFUL/FAILED/NEEDS_RECONCILIATION; reservation/update/success helpers and status/
callback entry points were inspected. Legacy SUCCESS/SETTLED/REFUNDED/CANCELLED on a collection are
not automatically mapped to payment outcomes. Explicit canonical/history/operator reconciliation
remains open under FULL-001; dependency deviation is safe fail-closed validation, not payment rollout.

Fresh baseline2700/2700; new combined regressions47pass4fail/51 ->51pass. Three runtime plus three
assembled-callable regressions cover malformed states, any provider answer, repeated read-only results,
owner denial, no credentials/writes/escrow and recognized terminal/nonterminal compatibility. Two
compiled mutation probes restore mapper coercion/remove both state guards and fail2/4 tests; exact
bytes restored then rebuilt before final suite. One real-Firestore assembled-handler case written and
syntax checked NOT RUN (no Java); no provider/network/Firestore isolation or Android acceptance claimed.

Final build2706/2706backend=2241core+465callable0fail/skip. Core coverage floor96.69/90.54/96.48;
entry52.39/67.33/57.26; whole79.51/85.97/86.64 (line/branch/function). Entry15344of38621compiledlines
39.7%; no floors/exclusions weakened. Handler declarations/pin281; SOS6 and runnable rules215 unchanged.
402 PRD stories=342preserved+60mission:37NOT_STARTED/4BLOCKED/5IMPLEMENTING/14TESTING,
0COMPLETED/VERIFIED_EXTERNALLY. All401 prior story objects preserved. D-2026-11-24-73 / requirement§20.20.
No fee/rounding/advance/retention policy, flags, rules, client contract or indexes changed; no commit,
push, deployment or provider request. NOT READY — critical implementation or security gaps remain.
Safely implementable canonical financial/security/marketplace/Android backlog remains; provider evidence,
refund adapter, approved advance offset and legal retention blockers are not cleared by this slice.

Final iteration24 checks:254/254 sequential CI-declared simple guard command invocations and five-document live coverage consistency PASS. Android lint artifact gate excluded because no generated XML/JVM is available, not passed. Scope review:14 prior paths plus one new callable test; no baseline files missing; all401 prior PRD story objects and ordinary index preserved. Real provider/Firestore/Android/operator acceptance remains unverified.


### Continuation iteration25 — FULL-061 stored collection currency type

FULL-061 — preserve stored collection currency type (TESTING). The live mapper String-coerced a
stored singleton UGX array into valid currency. A matching stubbed provider success then wrote
successEvidenceVersion=1/jobReferenceEvidenceVersion=1 even though the atomic escrow helper correctly
refused the malformed raw payment currency. Provider success and monetary-evidence certification
could therefore disagree across real wiring. This is not a finding that client rules allow writes.

The mapper now accepts only string currency; the existing strict decision rejects malformed stored
amount/currency into revision-CAS NEEDS_RECONCILIATION without writing success evidence or locking
escrow. Original stored currency remains unchanged. Existing valid UGX, uncertainty/UNKNOWN recovery,
terminal-history semantics, and strict commit validation remain unchanged; no history migration.
This one-expression live-boundary fix is independent fail-closed work before FULL-001 completion.
Initiation/reservation, HTTP parser, confirmation orchestration, CAS update, atomic success/escrow,
notification and Android status contracts were reviewed; no client/rule/policy/flag/index change.

Three assembled-callable regressions run the real mapper, token/status HTTP adapter, parser, shared
confirmation core and update/success commit helpers. Firestore, axios I/O and FCM are substituted;
no authorized provider or emulator acceptance. Corrected fixture red1pass2fail ->green3pass. Initial
red0pass3fail included a fixture defect: FakeFirestore retained a serverTimestamp sentinel, so replay
could not recognize the persisted timestamp. The fixture now resolves that transform to an actual SDK
Timestamp at the substituted transaction write boundary, retaining the escrowLocked replay assertion.
Initial positive setup also reached the FCM credential resolver and failed; FCM transport is now
explicitly stubbed, alongside token/status HTTP. No actual provider request or external acceptance
claimed. No production code was changed to accommodate these fixture problems.

Cases: coercible currency cannot write either evidence version, externalId provenance or escrow;
exact currency commits once and replay neither queries provider nor rewrites payment; missing provider
amount stays UNKNOWN, then complete provider evidence reconciles malformed stored currency without
certification. Independent compiled mutation restores String coercion and fails2; exact bytes restored,
then rebuilt before final full verification. Fake transaction tests do not prove real commit isolation.

Final build2709/2709backend=2241core+468callable0fail/skip; core96.69/90.54/96.48;
entry52.82/67.33/58.49; whole79.68/85.95/86.89 (line/branch/function). Entry15344of38621lines39.7%.
Handler281/SOS6/rules215 pins unchanged and not locally executed.403 PRD stories=342preserved+61mission:
37NOT_STARTED/4BLOCKED/5IMPLEMENTING/15TESTING,0COMPLETED/VERIFIED_EXTERNALLY. All402 prior story objects
preserved. D-2026-11-24-74 / requirement§20.21. No payment flag, fee/rounding/advance/retention policy,
commit/push/deployment or real provider request. NOT READY — critical implementation or security gaps
remain. Canonical financial/readers/history, alias uniqueness/races, reconciliation/refunds/payouts/
ledger and independent marketplace/security/Android work remain; provider evidence, verified refund
adapter, approved advance offsets and legal retention remain explicit release blockers.

Final iteration25 / this-continuation evidence:2709/2709 full backend,468/468 separate callable subset,65/65 targeted confirmation/lookup/authorization/state/currency cases and unchanged core floor PASS.254/254 sequential CI-declared simple guard command invocations, five-document live coverage consistency,125-module isolated compiler parity and slice whitespace checks PASS. Android lint artifact gate excluded (no generated XML/JVM), not passed. Final stored-state and currency fixtures explicitly stub FCM transport; full suite and coverage rerun after this fixture correction. Scope since iteration23 baseline:14 existing paths plus2new callable tests; no baseline files missing, all401 pre-continuation story objects and ordinary Git index bytes preserved. No config/probe/index/policy/flag/client/rules change retained. Both new stories TESTING; no readiness upgrade.

Next safe work: continue FULL-001/FULL-003/FULL-039 connected canonical financial/immutable-binding and privileged-write audit, including global collection-reference uniqueness and concurrent alias insertion (FULL-058 does not enforce it). Inspect reservation/create/status/reconciliation callers before introducing any alias registry or history migration; add failing concurrency/recovery tests first. Continue independent marketplace/chat/data-rights/Android work rather than treating provider/legal/advance blockers as blanket permission to stop. Real Firestore isolation/handlers/rules and Android instrumentation still require JVM/SDK/artifacts; actual provider/operator acceptance requires an authorized environment. No additional deployment/financial enablement authorization inferred.

### Continuation iteration26 — FULL-003 reservation reference collision checks

FULL-003 collection reservation is now IMPLEMENTING, not complete. Prior lookup hardening refused
ambiguous collection references, but the reservation writer checked only prior collections for the
same job. Legacy/imported rows can use arbitrary document IDs/provider aliases; a new reservation
could collide with another job's reference, creating records the shared status loader must refuse.
Normal UUID-derived new IDs already protect against same-UUID create collisions; this slice addresses
legacy/cross-namespace collisions rather than claiming UUID collisions are common.

Before database access, reject malformed/blank/padded/nested server-minted IDs. After existing job,
price/ownership/pinned-field and duplicate-job gates, read both candidate document IDs and one bounded
providerReferenceId-in-two-identifiers query in the same reservation transaction, before any writes.
Reject collisions with generic invalid_job_state/reconciliation, no other-payer reference disclosed,
no payment/job mutation and no RequestToPay. Same-row dual identifiers remain supported. All original
reservation/uncertain-outcome blockers and fee/payer/job-validation logic remain intact. Existing token
acquisition can precede collision discovery; no new collection request is submitted. Query outages
propagate, never bypass checks. No automatic UUID regeneration, history repair, alias registry, new
collection/rules/index, credential/flag/policy change or dependent payment enablement.

Fresh2709baseline. Six compiled helper/orchestration regressions red0pass6fail ->green6pass; existing8
reservation cases plus new6=14pass. Cases cover both reference namespaces, foreign-history preservation,
malformed minted inputs, valid/same-row IDs, duplicate replay, RequestToPay suppression, lookup outage
and explicitly serialized competing fake reservations. No assembled-callable or real-provider claim.
Alias/document-check compiled mutations fail3/1 respectively; exact restored and rebuilt before full
suite. One actual Firestore transaction contention case written/syntax checked NOT RUN locally (no
Java). Different canonical IDs deliberately test query contention rather than merely create on the
same doc; real isolation/phantom-read correctness remains an explicit acceptance gate. The fake does
not provide commit isolation, so its concurrency test serializes complete transactions explicitly.

Final build2715/2715backend=2241core+474callable0fail/skip. Core96.66/90.51/96.48;
entry52.82/67.33/58.49; whole79.67/85.96/86.90 (line/branch/function). Entry15344of38643lines39.7%.
Handler declarations/pin282 (newcase unrun); SOS6/runnable rules215 unchanged.403stories=342historical+
61mission:36NOT_STARTED/4BLOCKED/6IMPLEMENTING/15TESTING,0COMPLETED/VERIFIED_EXTERNALLY. FULL-001 remains
unfinished; this independent fail-closed reservation boundary may precede canonical migration but does
not fulfill dependencies or authorize collections/payouts. D-2026-11-24-76 / requirement§20.23.

PR237 is actually merged as cdcf442, after all21checks passed on2c4ee89: pushCI49730064156,
pull_requestCI49730072374, Androidpush49730064047 and AndroidPR49730072362. This supplies real CI
handler/rules and Android build/unit/R8 evidence for the prior implementation, NOT this uncommitted
slice, device acceptance, actual provider evidence or full-system readiness. Previous pending-rerun
entries are historical and superseded by these run IDs. No new merge/deploy/publication authorization
inferred. No commit/push/deployment/provider request this iteration. NOT READY — critical implementation
or security gaps remain; canonical/history/privileged-write audit and independent backlog remain open.

Final iteration26 evidence:2715/2715 full backend,474/474 separate callable subset,14/14 targeted reservation tests,253/253 sequential CI-declared simple guard command invocations, five-document coverage consistency,125-module isolated compiler parity, secret scan and scoped whitespace checks PASS. Current guard extraction excludes the Android lint-report artifact gate, which is not run locally without generated XML/JVM.403story IDs and342historical story objects retained;400of403 prior story objects unchanged, only FULL-003 implementation and FULL-039/FULL-046 prior CI evidence extended.11 existing paths plus2new tests changed; no baseline file missing, ordinary index bytes unchanged;75preexisting missing coverage artifacts untouched/unstaged.

Next work: execute the new actual Firestore contention case before claiming reservation uniqueness for concurrent query inserts; audit every privileged collection writer/importer and immutable reference updates under FULL-001/FULL-039. Normal initiation's UUID-derived platform ID already serializes same-reference new writers, but arbitrary historical/import writes and later alias retargeting are not constrained by this helper. Continue canonical entitlement/quote/assignment, uncertain reservation recovery and independent marketplace/chat/data-rights/Android work. No second provider request or reservation expiry/clear may be inferred from an unknown outcome. Do not reopen or claim another merge from fulfilled PR237 authorization. Production readiness remains NOT READY.

### Continuation iteration27 — FULL-029 acknowledged chat send

FULL-029 is IMPLEMENTING, not complete. Inspection confirmed the live repository inserted a Room
message before calling a Firestore adapter that swallowed failures; the ViewModel ignored the result
and ChatDrawer immediately erased the draft. Quotes remain Room-only: investigation did not repair
FULL-021–024 or make them eligible/complete. This independent no-dependency chat slice proceeds while
canonical entitlement/provider/legal blockers remain open, without loosening rules or financial gates.

The connected send path now awaits a Boolean acknowledgement end to end. No pre-ack Room human-message
insert. A repository-lifetime coordinator retains immutable uid/job/text/message-ID/timestamp intents
on refusal, exception, timeout or cancellation; concurrent callers share a flight. Acknowledged sends
retire the intent, so a deliberately recomposed identical sentence can be a new message. The adapter
checks the current Firebase identity, uses a Firestore read-before-create transaction at the stable ID,
and acknowledges an existing row only when all four wire fields match. Conflicts are not overwritten;
no append-only update fallback. Sender perspective remains derived at read time, phone masking remains,
and errors log only the exception class, not message text, customer IDs or full exceptions. A 20-second
wait bounds the composer, but a timeout is UNCONFIRMED, never proof that nothing committed.

ChatDrawer awaits the outcome, disables input/send/quick actions during submission, shows a progress
indicator, clears only the acknowledged unchanged draft, and keeps failed drafts with an explicit
unconfirmed/retry message. Quick actions cannot overwrite an existing draft. The host captures the
conversation job instead of reading a mutable selected job when the callback eventually runs.

Verification: installed throwaway JRE via PyPI and Kotlin2.2.10 compiler/coroutines via npm outside the
repository. Production coordinator compiles; all9 shared executable pure Kotlin scenarios pass: invalid
identity/draft, stable uncertain retry/new acknowledged intent, exception, cancellation, timeout,
concurrent single-flight, account switch, job/draft isolation and cancelled waiter. Nine JUnit wrappers
are written, NOT run as JUnit locally. Six existing/extended source-contract methods compiled/executed
with minimal JUnit declarations; this is not a real JUnit, Android, Compose or Firebase SDK build.
Independent mutations forgetting uncertain IDs and trusting changed accounts each fail the actual
scenario runner. Production source was not mutated. Full backend2715/2715pass,0fail/skip (unchanged
2241core+474callable). Existing real-rules payload test expanded with missing-document transactional
create, read-only replay, conflicting terms, concurrent same-ID requests and stranger/forged-author
controls; syntax checked, NOT RUN locally. Rules declarations/pins remain215executable+13gated Storage;
no assertions removed, no rule grants changed. Prior PR237 CI does not verify this new Android slice.

Limitations: coordinator intent storage is in memory for the repository lifetime, NOT a durable outbox.
Compose saved draft state does not promise persistence through dismissal/logout/process death; a fresh
repository cannot guarantee retry deduplication across restarts. The capped200-message listener and
suppressed listener errors still require real pagination/error UI. Transaction/read-rule compatibility,
Firebase/Compose typing, cancellation after commit, phone masking, device lifecycle and cross-device
acceptance need actual emulator/Android CI and authorized device checks. A JRE is now locally available
under /tmp/chat-jre, but Android SDK/Gradle dependencies and emulator binaries are not available from
the allowed download hosts; no toolchain or emulator execution success is inferred. No deployment,
provider request, new payment enablement, commit or push. NOT READY; none of the six production-risk
areas is claimed fully fixed.

Next: execute the expanded Firestore transaction assertions and Android compile/unit/lint/R8 gates;
finish durable user/account-bound chat outbox/draft recovery, cursor-based history and error reporting.
Then continue server-authoritative quote submission/decision/assignment/readback with stale-term and
financial-evidence gates; recovery, older-client rollout and privacy export/deletion remain unfinished.
External FULL-007provider/FULL-013refund contract/FULL-018advance-offset/FULL-047legal approval blockers
remain explicit; do not invent policy, credentials or success evidence to bypass them.

Final iteration27 verification:253/253 sequential existing guard invocations PASS after correcting
three genuine guard failures: add Swahili error copy (not a translation exemption), update the live
Android-source count121->123 and audit row12 to965 stringResource/974 string-resource declarations.
No guard baseline/assertion was relaxed. Final9pure Kotlin scenarios and6source-contract checks pass;
backend2715pass0fail/skip. Two load-bearing mutations fail. New transaction assertions remain unrun,
and no new Android build/CI success is claimed.403stories remain342historical+61mission with
35NOT_STARTED/4BLOCKED/7IMPLEMENTING/15TESTING,0COMPLETED/VERIFIED_EXTERNALLY. Current FULL-029 is partial.

### Continuation iteration28 — FULL-029 durable retries and cursor history

FULL-029 remains IMPLEMENTING, not complete. The live chat now has explicit server-only older-history
pagination: last200 live messages,100 older rows per user request plus one lookahead, ordered by numeric
timestamp and document name. A full timestamp/document-reference value cursor avoids equal-millisecond
skips and survives cursor-document retention. Failed/offline/unauthorized queries are errors, never
fabricated EOF. A shared mapper preserves uid-derived authorship/perspective for live and older pages;
malformed/missing timestamps now produce an error rather than invented current-time evidence. Numeric
millisecond timestamps are the existing wire contract; unsupported historical formats need review.

The conversation/viewer-keyed panel merges/deduplicates loaded pages and live-tail displacement in
server numeric-time/UTF-8-document-name order, including late/backdated messages. Older pages remain
reportable using their actual selected author. The listener surfaces cached/pending-write metadata,
terminates on real read failures, and removes its registration. ViewModel turns failure into explicit
UI state, not a silent empty thread; refresh retry and older-page retry remain separate. A remembered,
viewer/job/attempt-keyed flow avoids resubscribing on every draft recomposition, and keying the WHOLE
collector by viewer prevents a previous account's last collected value entering a new account's panel.
Loaded history is transient, user-paged memory, not an immutable or snapshot-consistent archive.

Retry identity is now disk-backed in production: RoomChatIntentStore atomically persists/reuses exact
account/job/text intents in existing pending_actions before transport. AWAITING_ACK rows are deliberately
NOT PENDING/FAILED: no automatic queue replay, retry cap, false sync count or dead-letter discard.
Exact acknowledged intent removal cannot erase a replacement. Persistence failure prevents transport;
cleanup failure remains unconfirmed/retryable with the same ID. No Room schema, rules or indexes changed.
Logout closes Firebase authentication after token/push cleanup but BEFORE local erasure; the coordinator
serializes restoration/cache purge and invalidates older-session flights, including same-UID re-login.
Private intent text remains covered by the existing logout/deletion cache purge, not retained forever.

Verification: production pure Kotlin send/store-port/history logic compiles;21 executable shared pure
scenarios pass (prior9send+5persistence/session+7history). JUnit wrappers and3real Room regressions are
written; the Room adapter/Android JUnit/Compose/Firebase SDK were NOT compiled/executed locally.10
source-contract methods compile/execute with minimal JUnit declarations, NOT a real JUnit run. Three
independent mutated copies (ignore persisted identity, drop loaded history, remove timestamp ordering)
fail the actual scenario runner; production files not mutated. Backend build and2715tests pass,0fail/
skip. Existing real rules read test expanded with205equal-time fixtures, bounded200live query, exact
older-page boundary/no duplicates, cursor deletion and worker/stranger controls; syntax checked NOT RUN
locally. Existing send/rules checks remain intact; declaration/pins215executable+13gated Storage unchanged.
No new CI/deployed-provider/device evidence is inferred from older PR237 runs.

Remaining: actual Room/Android/Firestore/Compose/runtime lifecycle acceptance and offline reconnect/load
behavior; visible restoration/management of unconfirmed drafts (exact-text retry is durable, not an
automatic background outbox); deduplication after logout/cache purge is NOT promised. A crash after
confirmed intent cleanup but before UI draft acknowledgement has no durable UI receipt yet. Unsupported
legacy timestamps, history changes during paging and real query/index behavior remain explicit gates.
No payment flags, financial arithmetic, credentials or server authority were weakened. Quotes remain
Room-only in important production paths; payments/reconciliation, older-client rollout and privacy work
remain unfinished. FULL-007/FULL-013 provider contracts, FULL-018 advance-offset and FULL-047 retention
approval are external blockers, not permission to invent evidence or policy. No commit/push/deployment.
NOT READY. All403storyIDs and342historical objects preserved; no story promoted complete.

Final iteration28 evidence:253/253 sequential documentation-job guard invocations PASS, plus secret
scan, resource XML parsing and expanded rules-test syntax checks PASS. The first guard run252/253
correctly found the replaced ViewModel read method had no caller; removed that retired wrapper rather
than hiding it in an unreachable allowlist. Derived UI metrics now125Android test-source files,
969stringResource sites/980resource declarations/152composables; no baseline/assertion relaxed.
21pure Kotlin scenarios and10source-contract methods pass;3copied-source mutations are rejected.
Three actual Room regressions and the expanded Firestore paging assertions remain WRITTEN NOT RUN.
Backend build2715/2715pass0fail/skip. All403IDs preserved; only FULL-029 story object changed this turn;
342historical story objects unchanged. Of1154baseline files,1126remain byte-identical and28existing
files intentionally changed; the3preexisting tracked deletions are unchanged. Cumulative git diff
--check is NOT clean: five preexisting whitespace findings in AfricaTalkingService.kt:41,
MainScreen.kt:67, docs/DOCUMENT_MAP.md:38, functions/src/pricing.ts:336 and
verification/reports/VERIFICATION_04.md:1161 are recorded, not hidden or attributed to this slice.
No new Android/Room/Firestore execution or production acceptance claim. NOT READY.

## 2026-11-24 — iteration29: bounded governed exports and explicit receipt acknowledgement

User requested fixes for all six risks. This is an independent privacy/export safety slice, not
completion of that request or of FULL-029/FULL-042 dependencies. FULL-042/FULL-043 are IMPLEMENTING;
all403story IDs and342historical story objects retained. NOT READY; no financial gate enablement,
provider contact, rule expansion, retention-period change, merge or deployment.

Connected exportMyData now exhausts listed queries in100-row document-name cursor pages. Includes
modern payouts and legacy payouts, own collections/quotes, refunds from SERVER-discovered owned
jobs and participant nested chat. Projections omit provider payloads/phones; third-party guarantor
sanitisers retained. At5000rows/256queries/4MiB the entire synchronous export fails explicitly,
never returns a capped prefix; final response size is checked before writes. Manifest identifies
coverage as LISTED_QUERIES_ONLY, requiresOperatorReview=true, snapshotConsistent=false and names
omitted record types. Full inventory/async large exports remain unfinished, not papered over.

Preparation is no longer delivery. Transaction rechecks current verification and parent-job roles,
writes only content-bound receipt metadata plus mandatory admin audit, leaves VERIFIED. Identical
lost-response retry reuses receipt/time read-only; changed content produces a newly audited receipt.
Owner getMyDataAccessRequest action ACKNOWLEDGE_EXPORT with exact deliveryRef marks DELIVERED;
foreign/stale/cancelled/refused receipts fail, identical acknowledgement retries are read-only.
Cancellation/operator verify/refuse and same-day duplicate creation now transact on the request;
duplicates preserve decisions/deadlines. No copied export blob stored or new retention obligation.
Android typed registry/request adapter supports explicit acknowledgement but does not auto-ack or
restore the retired self-service export UI. An acknowledgement is not proof of saved/read contents
or legal fulfilment of the manifest's omitted categories.

Executed locally: build;2741/2741backend=2251core+490callable,0fail/skip;26new cases including missing
pages, role/cancellation races, limits, malformed projections, unchanged/concurrent retry, stale and
foreign receipts, and injected mandatory-audit commit failures with rollback/recovery. Reviewed the
two new transactional audit sites and increased audit-site gate27->29. Core96.68/90.65/96.45;
entry54.06/67.95/60.05; whole80.21/86.03/87.33 line/branch/function. Existing real-handler case expanded
with205messages/current+foreign payouts/refund and receipt controls; syntax checked, CI pending.
Android source changed; compile/runtime acceptance pending. Previous a36494f PR238 CI21/21 green
covered prior chat/reservation changes, not these new edits. Existing75missing generated coverage
artifacts remain excluded from publication. No tests, count pins or assertions removed/weakened.

Six-risk status: (1) live funding/outbound/refund evidence+contracts still externally gated; (2)
server-authoritative quote submission/acceptance/assignment/readback remains unfinished, next major
implementation; (3) uncertain payment/provider reconciliation still unfinished, no second charge;
(4) mixed-APK/offline replay acceptance unfinished, restrictive rules kept; (5) chat acknowledgement,
durable exact-retry identity and cursor-history code have prior green CI, device/draft-recovery gaps
remain; (6) silent export caps/current finance/chat omissions and premature DELIVERED addressed in
this slice, but full inventory/deletion/retention approvals and delivery workflow acceptance remain.
Next: run changed real-emulator/Android CI, then continue quote authority and remaining privacy
inventory/deletion work. Do not label all six risks fixed or production ready.

## 2026-11-24 — iteration30: connected authoritative labour quotes (validation in progress)

User repeated the six-risk fix request. FULL-021/022/023/024 are now IMPLEMENTING, not complete;
dependencies remain unfinished. All403story IDs and342historical story objects retained. Current
new-story counts:29NOT_STARTED/4BLOCKED/13IMPLEMENTING/15TESTING,0complete/external. Overall NOT READY.
PR239 was merged by someone else after final-head CI49795600994 and Android49795600911 passed;
remaining push Android49795592633 also passed. That is export-head evidence, not this quote slice.

New submitQuote/respondToQuote/getQuoteState callables: derive worker identity and stored name;
exact decimal rate*hours must produce whole UGX and safe minor units; labour-only with explicit UI
copy (no materials guessing/rounding). Hash-derived proposal ID survives retries/devices. Transaction
rechecks current age/activation/KYC, moderation, expiry, mutual blocks, trade licence and NEW_WORK
pause. Parent serialization and pending lookup prevent competing proposals/assignments. Acceptance
compares every displayed term, checks historic collection/payout/refund/dispute/material-advance/
escrow-ledger and agreement evidence, and refuses existing pricing/materials conflicts. Quote decision,
worker Auth UID and approved fee snapshot commit together. QUOTE_ACCEPTED means WORKER_SELECTED,
escrow stays QUOTE_PENDING: no invented funding, provider call, payment flag or fee-policy change.
Exact decision retries are read-only and verify the original committed pricing receipt.

Android public production mutations now call the server and validate receipts; legacy internal Room
helpers remain isolated for compatibility tests, not called by the public path. No optimistic Room
quote/assignment mutation or local notification masquerades as remote delivery. Foreground shared
reads poll every15seconds while collected, scoped to current Auth UID. Comparison only enables
accept/reject after confirmed open-job readback, shows read/decision uncertainty and prevents duplicate
taps. Read-only job overlays provide server price/assignment, including jobs not in this device's Room;
no catalog-ID=Auth-UID assumption, synthetic PIN, phone or precise-location projection. Invalid rows
or >200quotes/jobs per view or >2MiB payload fail the read explicitly, not capped-success. This is not
full lifecycle hydration, durable offline availability or realtime push notification delivery.

Local evidence: TypeScript build;2758backend regression pass (2255core+503callable),0fail/skip before
final hardening;17focused final-source quote cases pass. Six new Android decoder tests and two real
Firestore handler tests written; existing rules create/update denials extended for new authority fields.
Fake transaction commits now serialize version-check+apply, fixing a harness race that previously
allowed two concurrent winners; full regression passed with this correction. Android compile attempted
and blocked by absent JDK/JAVA_HOME. Coverage/docs checks and changed-head CI pending; do not claim
Android/emulator/device execution until actual evidence exists. Same75preexisting generated coverage
deletions remain excluded. No merge/deploy or secret/retention/financial enablement.

Remaining six-risk gates: real collections/outbound/refund provider contracts and evidence; uncertain
provider reconciliation and no-second-charge controls; full quote/materials/legacy/lifecycle hydration
and device/offline/mixed-APK tests; chat device/draft recovery; full privacy inventory, deletion and legal
retention approval. Next: finish quote validation, correct any CI failures, then continue these safe
implementation slices without declaring all six fixed.
