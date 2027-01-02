#!/usr/bin/env python3
"""Build the Agent 1 story ledger.

Titles, statuses, priorities, phases and dependency edges are read from the
authoritative `prd.json` rather than typed here, so the ledger cannot drift from
the master record or invent a story title. Everything under ASSESS is this
agent's own evidenced judgement and is labelled as such.

Run from the repository root:  python3 docs/triage/AGENT_1_2027-01-02/build_ledger.py
"""
import json
import hashlib
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[3]
OUT = pathlib.Path(__file__).resolve().parent

ASSIGNED = """SEC-003 ADMIN-001 SCN-003 SCN-008 REM-124 REM-125 REM-126 REM-127
REM-128 REM-129 REM-130 REM-131 REM-132 REM-133 REM-134 REM-135
REM-136 REM-137 REM-138 REM-139 REM-140 REM-141 REM-142 REM-143
REM-144 REM-145 PAY-005 REG-001 REG-004 COMM-002 LEGAL-001 AUTH-012
MAP-003 AT-004 REM-003 REM-007 REM-008 REM-009 REM-011 REM-014
REM-017 REM-027 REM-034 REM-035 REM-038 REM-040 REM-047 REM-049
REM-053 REM-056 REM-057 REM-058 REM-059 REM-061 REM-063 REM-065""".split()

# outcome vocabulary
#  IMPLEMENTED_UNVERIFIED  source exists and is connected; acceptance evidence unobtainable here
#  IMPLEMENTED_STALE_RECORD PRD note is factually contradicted by current source
#  PARTIAL                 some acceptance criteria met, some genuinely absent or disconnected
#  ABSENT_IMPLEMENTABLE    nothing exists; a safe slice was identified but is not isolatable here
#  BLOCKED_D86             payment/money boundary (owner decision D-2026-11-24-86)
#  BLOCKED_D87             operator access boundary (owner decision D-2026-11-24-87)
#  BLOCKED_OWNER           product, legal, privacy or operational decision required
#  BLOCKED_TOOLCHAIN       needs JDK/Gradle/Android SDK/device/Firebase CLI not present
#  BLOCKED_EXTERNAL        needs live provider traffic, credential, or deployment approval
#  NO_IMPLEMENTATION_DUE   PRD explicitly says do not implement now

ASSESS = {
"SEC-003": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="`storage.rules:93`-`205` gate `users/{userId}/kyc/**`, `guarantors/**` and certificates to the document owner or a caller holding `kyc.document.read` (SEC-010), with size/type bounds. `node rules-test/storage.rules.check.mjs` -> PASS, 10 blocks / 10 headers (structural only).",
  gap="No Storage Rules Emulator run, therefore no observed allow/deny. `java`/`firebase` absent.",
  blocker="Firebase Storage Rules Emulator (requires Java + firebase-tools).",
  slice="None available here; the remaining work is evidence, not code."),
"ADMIN-001": dict(
  outcome="BLOCKED_D87",
  code="partial", verification="not achieved",
  evidence="A read-only prototype exists (`admin-dashboard/`, `admin-dashboard/src/App.tsx`, `src/domain/`, `src/firebase/`). No approved architecture/access model is recorded. D-2026-11-24-87 records the web direction and states the specification, access/protection model and named operator authorization remain outstanding.",
  gap="The deliverable is an approved specification and access model owned by the product owner, not code.",
  blocker="Owner-approved access architecture + named operator authorization (D-87). Do not invent operator authority.",
  slice="None. Writing a spec in this report would not satisfy an owner-approved architecture."),
"SCN-003": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="`functions/src/workerIncapacity.ts` (596 lines) + `incapacityTransaction.ts`, `functions/test/workerIncapacity.test.mjs` (377 lines); 27 references in `functions/src/index.ts`. Covers resident-raised, short-note, timer/money freeze and proportional settlement as pure decisions.",
  gap="The freeze/settlement effect on a live job needs Emulator transaction evidence and an Android journey.",
  blocker="Firestore Emulator + device.",
  slice="Agent 1 added `functions/test/workerIncapacitySurfaces.test.mjs` (14 tests) reaching the surfaces the callable and app actually bind to - `incidentQueueRow`, `reportabilityOf`, `reporterRoleFor`, `freezeFor`, `isDuplicateOf`, `statusForReporter` and two validation branches of `fileIncapacityReport` - which were unreached. Measured `workerIncapacity.js`: branch 85.48% -> 96.04%, line 77.02% -> 100.00%, funcs 60.00% -> 100.00%. No production code changed."),
"SCN-008": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="`functions/src/supportImpersonation.ts` (342 lines), `functions/test/supportImpersonation.test.mjs` (199 lines), 10 references in `functions/src/index.ts`; Android `ui/components/SupportImpersonationSheet.kt`.",
  gap="No device/UI rendering evidence and no Emulator check that the purpose-bound OTP refusal fires on the live callable.",
  blocker="Emulator + device.",
  slice="Agent 1 added `functions/test/supportImpersonationBoundary.test.mjs` (17 tests) and **fixed one real defect found while measuring coverage**: `classifyInboundNumber` compared the configured SMS-sender list with exact string equality while comparing the support line with `sameNumber`, so a genuine platform sender (`+256750000999`) typed without the `+` was answered \"Someone is pretending to be us\" - the exact wrong answer the module's own comment names. The sender list now uses `sameNumber`; foreign lookalikes and one-digit variants are still refused. Measured `supportImpersonation.js`: branch 87.04% -> 98.46%, funcs 87.50% -> 100.00%, line 97.94% -> 100.00%. This is a production behaviour change and needs independent review; details and the regression proof are in the completion report. Remaining nuance NOT changed: the local leading-zero form is still not matched, because `normalisePhone` deliberately refuses to assume a country."),
"REM-124": dict(
  outcome="ABSENT_IMPLEMENTABLE",
  code="absent", verification="n/a",
  evidence="`functions/src/jobTransitions.ts:35`-`49` declares exactly 13 states (DRAFT..EXPIRED). `PAUSED` is absent, confirming the story's premise. `TRANSITIONS` (`:66`-`80`) has no pause edges. The graph is guarded for parity against the Kotlin client (`JobStatus.validTransitions`), so a server-only edit breaks a build guard.",
  gap="The whole story: a PAUSED state, its legal transitions, resume semantics, penalty exemption, and the Kotlin mirror.",
  blocker="Needs the Android/Gradle toolchain for the Kotlin parity guard, plus a product decision on pause duration/limits and who may resume.",
  slice="Identified but not isolatable: a pure `pauseDecision` module would repeat the repo's recorded defect class (implementation present, call site never connected — see MSG-001 note in `prd.json`) unless it is wired into `jobTransitions.ts`, `index.ts` and `firestore.rules` in the same change."),
"REM-125": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="Dispatch gating: `functions/test/matchingAvailability.test.mjs`, `matchingEligibility.test.mjs`, `acceptanceEligibility.test.mjs`, `dispatchContactEligibility.test.mjs`. Android availability write/read surfaces present in `ui/components/FreelancerDashboardView.kt`, `BrowseFilterSheet.kt`, `data/WorkerFilter.kt`, `data/remote/CallableContracts.kt`. The PRD's own note records that the pause-persistence emulator assertions exist but were NOT RUN.",
  gap="`functions/test/handlers.emulator.mjs` pause-persistence and concurrent pause/publish cases have never been executed here.",
  blocker="Firebase Emulator (Java + firebase-tools).",
  slice="None; evidence only."),
"REM-126": dict(
  outcome="ABSENT_IMPLEMENTABLE",
  code="absent", verification="n/a",
  evidence="Searched `functions/src` for `phoneHash`, `suspended_phone`, `suspendedNumber`, `numberSuspension`: no match. Suspension is keyed on UID only, confirming the premise that a re-registration mints a fresh unsuspended UID.",
  gap="The whole story: a durable, normalised identity for a suspended phone number and a sign-up refusal.",
  blocker="Owner/privacy decision required first: storing a hash of a suspended number is a new identity-adjacent record with retention and appeal consequences. Also needs Emulator + Android sign-up evidence.",
  slice="None. Implementing identity retention without an owner privacy decision would violate the project's fail-closed identity rules."),
"REM-127": dict(
  outcome="IMPLEMENTED_STALE_RECORD",
  code="complete", verification="partial",
  evidence="Two-way rating is implemented. `functions/src/ratingsCore.ts:93` states \u201cOnly the resident and the worker on a job can rate each other\u201d; `reviewRating` derives the side from the job document and sets the subject to `assignedProviderUid` for a resident rater and `postedByUid` for a worker rater. `functions/src/index.ts:10230` `submitRating` is a transactional callable writing `worker_stats/{subjectUid}`; `index.ts:11738` states \"`submitRating` lets either party rate the other after a job\". One rating per job per direction via `ratingDocumentId(jobId, raterUid)`.",
  gap="The PRD note (\"Not started. No worker analytics surface exists\" for REM-143 and the one-sided premise here) is contradicted by source. What is genuinely unverified is that a *resident's* aggregate is displayed to a worker in the UI.",
  blocker="Device/UI evidence for the resident-side reputation surface.",
  slice="None to implement; the record needs correcting, not the code."),
"REM-128": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="Android `ui/components/MessageReportSheet.kt`, `ReportHistorySheet.kt`, `ChatThreadPanel.kt`, `ChatDrawer.kt`; server `functions/src/jobContentModeration.ts` (90 lines) + `reviewModeration.ts` (243 lines) with tests (83 / 212 lines).",
  gap="No device evidence that a reported message reaches a moderator queue with the message, timestamp and attribution intact.",
  blocker="Device + Emulator operator-queue evidence.",
  slice="None; evidence only."),
"REM-129": dict(
  outcome="BLOCKED_TOOLCHAIN",
  code="absent", verification="n/a",
  evidence="No Room-to-Firestore conflict test exists. The intended behaviours are asserted only in comments, which is exactly the story's complaint.",
  gap="A Robolectric/JVM test that holds a stale offline status plus a payment, reconnects, and asserts what reaches the server.",
  blocker="Requires the Android/JVM toolchain (`java`, `javac`, `gradle` all absent).",
  slice="None. A test written but never executed would be a false claim, and the PRD forbids treating declared tests as evidence."),
"REM-130": dict(
  outcome="ABSENT_IMPLEMENTABLE",
  code="absent", verification="n/a",
  evidence="`functions/src/pushDelivery.ts` is 21 lines and exposes only `privatePushEnvelope` and `registrationEvidence`; there is no outbox, delivery ledger or history collection. Confirms the premise.",
  gap="An outbox/ledger that records intent, attempt, outcome and failure, plus the history read surface.",
  blocker="Wiring must go through the single `sendUserPush` path (D-2026-11-24-13) in `functions/src/index.ts`, plus `firestore.rules` and an Android surface.",
  slice="None isolatable: `sendUserPush` lives in the 20,855-line `index.ts` that three concurrent agents share, and a ledger written by nothing would be a second instance of the repo's recorded defect class."),
"REM-131": dict(
  outcome="BLOCKED_OWNER",
  code="absent", verification="n/a",
  evidence="No appointment entity: searched `appointment` across `functions/src` and `app/src/main/java`; the only hit is a feature-flag name in `functions/src/featureFlags.ts` and an unrelated composable. Confirms the premise.",
  gap="An appointment entity, availability of staff, and the onboarding entry point.",
  blocker="Operational decision: appointments require named human staff and a rota. None is established, and the audit records no staffing.",
  slice="None. Building a booking surface with nobody to book would misrepresent operational capacity."),
"REM-132": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="`functions/src/supportTickets.ts` (131 lines) + `functions/test/supportTickets.test.mjs` (98 lines) + `functions/test/callables/supportTicketsFlow.test.mjs`; `SUP-` references in `caseReference.ts`; Android `ui/components/SupportTicketCenterSheet.kt` and `AdminSupportTicketSheet.kt`; server transitions `canSupportOperatorTransition`. Status already `IN_PROGRESS` with a detailed evidence note.",
  gap="Operator-side queue handling and device evidence; D-87 keeps the operator surface off Android.",
  blocker="Named operator + controlled deployment (D-87).",
  slice="None; evidence only."),
"REM-133": dict(
  outcome="ABSENT_IMPLEMENTABLE",
  code="absent", verification="n/a",
  evidence="Searched `functions/src` for `minSupportedVersion`, `minimumVersion`, `versionCode`, `forceUpdate`, `updateRequired`, `minClientVersion`: no match. Confirms the premise that no floor exists.",
  gap="A version-floor decision, a client-supplied build identifier, a refusal code the app can distinguish, and an update prompt.",
  blocker="Owner/product decision on the floor value (inventing a version number would be fabricating policy), plus Android UX and Emulator evidence.",
  slice="None isolatable: the mechanism is trivial but the value is an owner decision, and an unwired predicate would satisfy nothing."),
"REM-134": dict(
  outcome="BLOCKED_D87",
  code="absent", verification="n/a",
  evidence="No server-side analytics aggregation exists (searched `analytics` in `functions/src`: no match). Confirms the premise that any dashboard would have to read client telemetry.",
  gap="Server-derived aggregation over jobs/payments/disputes plus a surface to read it.",
  blocker="The only consumer is an operator dashboard, which D-87 leaves unapproved and unprovisioned.",
  slice="None. Building the aggregation for a dashboard that is not approved would invent operator scope."),
"REM-135": dict(
  outcome="BLOCKED_OWNER",
  code="absent", verification="n/a",
  evidence="`functions/src/bugReporting.ts:25` records a deliberate contrary stance: \"No screenshot upload, no logcat dump, no 'attach everything'. A blob the user cannot inspect is a...\". The absence is therefore a recorded decision, not an oversight.",
  gap="A screenshot path with a storage location, a rule governing it, redaction and retention.",
  blocker="Decision conflict: the story asks for screenshots; the code records a privacy reason for refusing unattributable blobs. An owner must resolve which governs before code.",
  slice="None. Implementing against a recorded stance without resolving it is exactly the stop condition in rule 6."),
"REM-136": dict(
  outcome="BLOCKED_OWNER",
  code="absent", verification="n/a",
  evidence="Searched `scheduledFor`, `scheduled_start`, `desiredDate`, `preferredDate`, `scheduleAt` across `functions/src`: no match. Confirms jobs are implicitly 'now'.",
  gap="A scheduled start field, its dispatch-timing semantics, and the UI to set it.",
  blocker="Product decision on dispatch semantics for booked work (when an invitation is issued, how it expires, what happens if the worker is late). Also full-stack: rules, dispatch, Android.",
  slice="None. Dispatch timing is a product decision, not an implementation detail."),
"REM-137": dict(
  outcome="PARTIAL",
  code="partial", verification="partial",
  evidence="The reason registry EXISTS server-side: `functions/src/accountDeletion.ts:217` `retainedRecords()` returns `{category, reason, retentionDays}` with plain-language reasons (e.g. anti-money-laundering/tax, KYC, consent). It is NOT connected to the deletion screen: a search of `app/src/main/java` for `retainedRecords`, `retentionDays` and `whatIsKept` returns no reader.",
  gap="The user-facing copy at the moment of deletion. The backend can state why; no surface asks it.",
  blocker="Android UI (unverifiable without the toolchain) and a legal review of the final wording; the retention-period conflict (400-day purge vs 2,555-day hold on `reconciliation_reports`) is separately open.",
  slice="Correctly identified as a *disconnected* implementation. Connecting it needs the Android screen, which cannot be built or run here."),
"REM-138": dict(
  outcome="BLOCKED_OWNER",
  code="absent", verification="n/a",
  evidence="Searched `professionId`, `professional_profile`: no match. Workers are modelled against services, confirming the premise.",
  gap="A first-class profession record plus a worker-to-profession-to-services relationship, and the Room migration chain.",
  blocker="Data-model and product decision, a Room migration (versioned schema on devices), Android toolchain, and Emulator evidence.",
  slice="None. This is a schema migration of the kind the audit flags as needing a single owner and independent review."),
"REM-139": dict(
  outcome="PARTIAL",
  code="partial", verification="not achieved",
  evidence="`functions/src/publicServiceTaxonomy.ts` (134 lines) exists and is wired (`index.ts`), but its first line is `/* Generated from app/src/main/java/com/example/data/db/ServiceTaxonomy.kt. */` - a static mirror of the compiled Kotlin object, regenerated by a build step, not a remotely authoritative catalogue. A new category still needs a Play release.",
  gap="A catalogue whose authority is the server, with the client reading it at runtime and degrading safely when stale.",
  blocker="Product decision on catalogue governance (provider decisions are explicitly not privileged-client edits - D-2026-11-24-62), plus Android runtime evidence.",
  slice="None. A server copy already exists; adding a second would be the duplicate implementation the assignment forbids."),
"REM-140": dict(
  outcome="PARTIAL",
  code="partial", verification="not achieved",
  evidence="`functions/src/publicProviderDirectory.ts:45`-`116` bounds a provider's `serviceArea` to a list of text labels (max 8) and `:403` projects it publicly. There is no per-service travel limit, and no radius/geometry per service. So a service that cannot travel is still offered at whatever radius the ladder picks.",
  gap="A per-service service-area constraint applied inside matching, not merely a display label.",
  blocker="Geospatial product decision plus matching changes in `functions/src/matching/**` and live-region evidence.",
  slice="None. Changing the matcher without a geo policy decision would silently exclude workers."),
"REM-141": dict(
  outcome="IMPLEMENTED_STALE_RECORD",
  code="complete", verification="partial",
  evidence="Implemented and wired: `functions/src/savedWorkers.ts` (153 lines) + `functions/test/savedWorkers.test.mjs` (134 lines); callables at `functions/src/index.ts:17088`-`17190` using `saved_workers/{ownerUid}__{providerId}`; Android `ui/components/SavedWorkersSheet.kt`, `MainScreen.kt`, `SkillsExchangeViewModel.kt`; strings in both `values` and `values-sw`.",
  gap="The PRD note reads \"Not started. No favourites collection or UI exists\" - contradicted by the files above. The repeat-hire path and device evidence remain unverified.",
  blocker="Device evidence for the rehire flow.",
  slice="None to implement; the record is stale."),
"REM-142": dict(
  outcome="IMPLEMENTED_STALE_RECORD",
  code="complete", verification="partial",
  evidence="Implemented and wired: `functions/src/referrals.ts` (262 lines) + `functions/test/referrals.test.mjs` (236 lines); `referral_codes`, `referral_code_index`, `referral_attributions` collections at `functions/src/index.ts:16960`-`17070`; Android `ui/components/InviteFriendsSheet.kt`, `CallableContracts.kt`, `FirebaseService.kt`. The fraud handling the story demands is present in comments and code (`:16994` refuses rather than queues suspicious attributions).",
  gap="The PRD note reads \"Not started. No referral entity, code or reward path exists\" - contradicted by source. Reward amounts are deliberately unconfigured, which is a product decision, not a gap.",
  blocker="Owner decision on reward amounts (explicitly not configured) and device evidence.",
  slice="None to implement; the record is stale."),
"REM-143": dict(
  outcome="IMPLEMENTED_STALE_RECORD",
  code="complete", verification="partial",
  evidence="Implemented: `functions/src/workerPerformance.ts` (201 lines) + `functions/test/workerPerformance.test.mjs` (222 lines); `functions/src/index.ts:13633` documents the three outcomes and the denominator rule. Android reads it in `ui/screens/MainScreen.kt`, `ui/viewmodel/SkillsExchangeViewModel.kt`, `ui/components/InteractiveMapView.kt`.",
  gap="The PRD note reads \"Not started. No worker analytics surface exists\" - contradicted by source. Device rendering of the worker's own scorecard is unverified.",
  blocker="Device evidence.",
  slice="None to implement; the record is stale."),
"REM-144": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="`functions/src/caseReference.ts` registers `DISPUTE: { prefix: \"DSP\" }` in an exhaustive compile-time map (`:24`), with a phone-safe alphabet excluding 0/O/1/I/L. Wired at `functions/src/index.ts:17653`-`17667`; day-bucket and format asserted in `functions/test/disputeWorkflow.test.mjs:58`. Admin search normalises via `normalizeCaseReference(purpose, \"DSP\")`.",
  gap="The PRD note records that the added Kotlin receipt tests are written but NOT RUN because `JAVA_HOME` is unset and `java` is absent - the same condition holds in this environment.",
  blocker="Android/JVM toolchain for the Kotlin assertions; Emulator for the handler assertions.",
  slice="Agent 1 added `functions/test/caseReference.test.mjs` (8 tests) - the module had no dedicated test file, and two throw branches plus most of the normaliser were unreached. Measured `caseReference.js`: line 95.24% -> 100.00%, branch 65.22% -> 100.00%. No production code changed."),
"REM-145": dict(
  outcome="IMPLEMENTED_STALE_RECORD",
  code="complete", verification="partial",
  evidence="The single boolean was replaced by a capability model: `app/src/main/java/com/example/data/remote/AdminCapability.kt` opens with \"The console used a single boolean. `isAdminUnlocked` was true for a `support_officer` and for a `super_admin` alike\" and defines 28 capabilities matching the server's names, with a test asserting the two lists agree. `AdminQueueSheet.kt` / `AdminSosDeskSheet.kt` now take `canReviewVerification`, `canSuspendUser`, `canReadIncidents`, `canInvestigateIncidents` alongside the flag. `NavigationDrawer.kt` no longer renders operator entries at all (D-87 removed them from Android).",
  gap="The story's premise (drawer entries gated by a host boolean) no longer describes the code. Residual: the sheet-level `isAdminUnlocked` gate still coexists with the capability checks.",
  blocker="Device/UI evidence; and D-87 means the Android operator surface itself is out of scope.",
  slice="None. Re-scoping this story against D-87 is an owner/record decision, not a code edit."),
"PAY-005": dict(
  outcome="BLOCKED_D86",
  code="complete", verification="partial",
  evidence="The 5% + 5% = 10% split on agreed labour, materials excluded, is implemented and executed at import time: `functions/src/workerDeductedQuote.ts` (`WORKER_COMMISSION_BPS = 500`, `WORKER_MAINTENANCE_BPS = 500`, total defined as their sum, `assertPolicyRatesReconcile()` runs on load). `functions/test/workerDeductedQuote.test.mjs` has 12 tests including the owner's worked example (100,000 labour -> 5,000 + 5,000, 90,000 net), materials exclusion, half-up-on-total rounding, and \"the quote carries no field a caller could use to claim a customer fee\". All four disclosure values PAY-005 asks for are returned as distinct fields.",
  gap="The money-moving half (collection, deduction from an actual settlement) is correctly disabled. D-86 states cash-fee administration is UNRESOLVED and that acknowledgement is not proof of payment.",
  blocker="D-2026-11-24-86 hard hold. Requires a new explicit owner decision plus a lawful manual process, disclosure, evidence and dispute handling.",
  slice="Agent 1 took the one slice D-86 explicitly permits - local tests that preserve disabled/fail-closed behaviour: `functions/test/workerDeductedQuoteFailClosed.test.mjs` (9 tests) closing the fail-closed paths of `workerDeductionAtBps`, including the >100% refusal and the record-vs-policy arithmetic agreement. Measured `workerDeductedQuote.js`: branch 77.27% -> 89.29%, line 93.94% -> 96.36%. The three remaining uncovered branches are the throw branches inside `assertPolicyRatesReconcile`, reachable only by editing the shipped constants. No production code changed, no provider called, no money moved."),
"REG-001": dict(
  outcome="NO_IMPLEMENTATION_DUE",
  code="none", verification="n/a",
  evidence="`prd.json` description: \"Do not invent a breakdown. Do not implement payment processing now.\" The UGX 20,000 breakdown is explicitly unspecified.",
  gap="The amount's purpose/breakdown is unspecified by the owner, and collection is a D-86 capability.",
  blocker="Owner decision (breakdown + lawful collection route) and D-86.",
  slice="None. Any implementation would invent a breakdown the record forbids inventing."),
"REG-004": dict(
  outcome="IMPLEMENTED_STALE_RECORD",
  code="complete", verification="partial",
  evidence="Profile photo capture and storage exist: `app/src/main/java/com/example/ui/components/PublicProviderProfileEditor.kt`, `AccountCenterSheets.kt`, `ui/screens/ProofPhotoCapture.kt`, `data/remote/PublicProviderDirectory.kt` (`photoStoragePath`), plus `CallableContracts.kt`. The public directory projects the photo through a rule-governed field.",
  gap="Device evidence that the selected picture is the one clients see, and that the private/KYC folder can never satisfy the public path.",
  blocker="Device + Storage Emulator.",
  slice="None; evidence only."),
"COMM-002": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="The removal has been performed: `app/src/main/java/com/example/data/db/AppDatabase.kt:399` carries the migration \"COMM-002: Community feature removal - drop the neighborhood_posts table\". Remaining `community` matches are unrelated (a training-module description and a guarantor role label), not the Community feature.",
  gap="No device/Room migration evidence that the table drop runs cleanly on an upgraded install, and no confirmation that navigation/routes are fully clear.",
  blocker="Android toolchain + device.",
  slice="None. Removing code again would risk deleting unrelated surfaces, which the record forbids."),
"LEGAL-001": dict(
  outcome="NO_IMPLEMENTATION_DUE",
  code="none", verification="n/a",
  evidence="`prd.json` description: \"Do not invent legal guarantees... The final legal wording should be reviewed for applicable Ugandan legal requirements before public launch. Do not implement this now.\"",
  gap="Qualified Ugandan legal review of the wording and its placement.",
  blocker="Named product/legal owner. No legal conclusion may be invented.",
  slice="None. Drafting disclaimer text without review would create the very liability claim the story warns against."),
"AUTH-012": dict(
  outcome="NO_IMPLEMENTATION_DUE",
  code="none", verification="n/a",
  evidence="`prd.json` description: \"Do not implement this now (this is a preservation note, not an implementation task).\" The existing flow it protects is intact: role selection -> authentication -> role onboarding -> main app, with worker activation/KYC/approval gates present (`activation` stages grant, audit and notice transactionally per the audit's gap #2).",
  gap="Nothing to build. The story exists to stop a future agent replacing the flow.",
  blocker="None. It is a constraint on other agents, not a task.",
  slice="None. Treated as a binding constraint in this report: no authentication or onboarding flow was altered."),
"MAP-003": dict(
  outcome="NO_IMPLEMENTATION_DUE",
  code="none", verification="n/a",
  evidence="`prd.json` description ends \"Do not implement this now.\" Current source moves away from a Google Maps hard dependency (`functions/src/places.ts`, `locationPrivacy.ts`; the audit records Maps as a visualisation layer only).",
  gap="A product decision plus Android evidence; and the note that the app currently has no Google Maps dependency to fall back from.",
  blocker="Owner go-ahead (the story itself defers) and a real Maps key, which is a credential decision.",
  slice="None. Implemented on instruction only, and the PRD withholds that instruction."),
"AT-004": dict(
  outcome="BLOCKED_EXTERNAL",
  code="n/a", verification="not achievable",
  evidence="OTP is server-side (`functions/src/otp.ts`; the callables `sendOtp`/`verifyOtp` are called from `app/.../PhoneVerificationService.kt`). An end-to-end test requires real SMS delivery to a handset.",
  gap="Actual provider traffic: send, deliver to a real handset, verify. Nothing in this environment can produce it.",
  blocker="Explicit authorization for live provider traffic + a handset + a provider account. Also note REM-011 and MSG-001 record a move off Africa's Talking toward UgaText, so the story's provider premise is itself superseded.",
  slice="None. Sending a real SMS would be an unauthorized external side effect."),
"REM-003": dict(
  outcome="BLOCKED_TOOLCHAIN",
  code="partial", verification="not achieved",
  evidence="Large Android units still exist (e.g. `SkillsExchangeViewModel.kt`, `SkillsExchangeRepository.kt` are multi-thousand-line files). Splitting them is a broad refactor requiring compilation to verify.",
  gap="The refactor itself, plus the JVM tests that prove behaviour is unchanged.",
  blocker="Android/Gradle toolchain absent; and my scope rules forbid broad refactors that would collide with two other agents on the same branch.",
  slice="None. A structural refactor cannot be proposed blind."),
"REM-007": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="`app/build.gradle.kts:79` `isMinifyEnabled = true`; `:58` a `signingConfigs` block with a release config applied at `:82`. No keystore, `.jks`, `.apk` or `.aab` is tracked (`git ls-files` match is empty), and `.gitignore` covers `*.jks`, `*.keystore`, `my-upload-key.jks`, `local.properties`, `.env`.",
  gap="An actual signed release build. R8/shrink correctness and signing can only be proven by running Gradle.",
  blocker="Android SDK + JDK + a real upload keystore (a credential; must not enter the repo).",
  slice="None; evidence only."),
"REM-008": dict(
  outcome="PARTIAL",
  code="partial", verification="partial",
  evidence="The Node engine mismatch is fixed: `functions/package.json` declares `\"engines\": { \"node\": \"22\" }` and `.nvmrc`-era Node 18 is gone. Fresh `npm audit --omit=dev` in `functions/` reports **8 moderate** production advisories (down from the 16 the story records), all via `@google-cloud/storage` -> `retry-request` -> `teeny-request`.",
  gap="8 moderate advisories remain; the transitive fix is `npm audit fix --force` (breaking) or an upstream release. Android/Gradle dependency advisories cannot be audited without Gradle.",
  blocker="Upgrading `firebase-admin`/its transitive chain is a dependency-wide change requiring the full suite plus a provider-path review; the Gradle half needs the Android toolchain.",
  slice="None attempted: a forced major upgrade in a shared lockfile is a cross-agent collision and would need independent review."),
"REM-009": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="`firebase.json:11` declares a `predeploy` block. A staging alias exists and `node scripts/check_staging_configuration.mjs` -> PASS (a non-production staging alias is selectable by the deploy workflow). A `DEPLOY_AND_ROLLBACK.md` procedure is recorded. The check states explicitly it does NOT prove the staging project exists or was ever deployed to.",
  gap="A real staging deployment, a rollback drill, and a provisioned backup/restore. The audit records no export schedule, bucket or retention.",
  blocker="Owner-authorized staging project + Firebase CLI + deployment approval.",
  slice="None. Deployment is a stop condition."),
"REM-011": dict(
  outcome="PARTIAL",
  code="complete", verification="not achieved",
  evidence="Source side is clean: `git grep` for provider key material across tracked non-documentation files returns no source match (the only hit is the audit CSV quoting this very story's text). No `.env`, keystore or service-account file is tracked. OTP now runs server-side via the `sendOtp`/`verifyOtp` callables, so the APK no longer needs a provider key.",
  gap="**Rotation cannot be verified or performed from here.** The key must be revoked and reissued in the provider's console; that is credential handling outside this environment. Git history is a single squashed import commit, so past exposure cannot be reconstructed from history either.",
  blocker="Owner/provider-console action to revoke and reissue. Requires the provider account.",
  slice="None. No credential operation may be attempted, and a rotation cannot be claimed without doing it."),
"REM-014": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="`storage.rules` binds job-photo writes to stored ownership rather than self-asserted custom metadata (the owner-or-capability shape seen at `:96`-`166`, with the private KYC branch explicitly excluded from the public path at `:203`). Structural check passes.",
  gap="No Emulator run, so the actual allow/deny on a forged metadata write is unproven.",
  blocker="Storage Rules Emulator.",
  slice="None; evidence only."),
"REM-017": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="App Check is enforced, not merely declared: `functions/src/appCheck.ts:12` `APP_CHECK = { enforceAppCheck: true }` and `:19` `withAppCheck` is applied by `callable()` / `providerCallable()` in `runtime.ts`, which every callable uses. `rateLimit` appears 30 times in `index.ts`, and `functions/src/rateLimit.ts` exists.",
  gap="No Emulator/live App Check evidence and no observed throttle rejection.",
  blocker="Firebase Emulator + App Check configuration on a real project.",
  slice="None; evidence only."),
"REM-027": dict(
  outcome="BLOCKED_D86",
  code="complete", verification="blocked",
  evidence="The refund *policy* is implemented as pure functions with a reservation-bound design: `functions/src/refund.ts`, `refundEscrowEffect.ts`, `refundProviderOutcome.ts`, `refundProviderRequest.ts`, `refundReceiptCommit.ts`, `refundReservation.ts`, `refundStatus.ts`, plus tests (`feeLedger`, `collectionEvidence`, `disputeResolution` families). `refund.ts` requires exact whole-UGX amounts, caps at the verified remaining balance, and refuses unresolved history until an operator reconciles.",
  gap="The provider call and any actual money movement. D-86 forbids enabling, testing against a live provider, or deploying it.",
  blocker="D-2026-11-24-86 hard hold: no refund, payout, escrow or provider request is authorized.",
  slice="Permitted scope already satisfied (safe local contract review + tests preserving disabled behaviour). No further work is safe."),
"REM-034": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="`functions/src/sosDispatch.ts` (103 lines) + `sosDispatchClaim.ts` (65) + `sosIntake.ts` (56) with tests (114/76/96 lines). The story's complaint was that `dispatchEmergencySosAlert` logged and returned SENT without sending.",
  gap="Provider acceptance and handset delivery are not handset evidence; and no staffed response exists (the runbook records no rota, paging provider or second operator).",
  blocker="Named safety staff + authorized live messaging + device evidence.",
  slice="Agent 1 added `functions/test/sosIntakeBoundary.test.mjs` (13 tests) covering the server-side door an alarm comes through: the transactional-store requirement, identifier shape (traversal and length bounds), location/lifecycle/origin-mode validation, owner binding including the legacy `clientId` spelling, replay refusal when an incident identity is bound to another job or its origin record survives, corrupt-counter refusal, and an exhausted throttle that writes neither an incident nor an origin. Measured `sosIntake.js`: branch 78.72% -> 100.00%, line 100%, funcs 100%. No SMS sent, no provider called, no alarm raised."),
"REM-035": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="Server push and escalation exist: `functions/src/pushDelivery.ts`, `sosStatus.ts` (210 lines), `sosAbuse.ts` (221) with tests. The story's complaint was \"no `admin.messaging` send exists\".",
  gap="FCM registration and actual delivery to a device, plus the acknowledgement/escalation path with a named operator.",
  blocker="FCM credentials + device + named operator.",
  slice="None; evidence only."),
"REM-038": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="`functions/src/sosAbuse.ts` (221 lines) + `functions/test/sosAbuse.test.mjs` (284 lines) cover throttling and duplicate suppression; administrative SOS actions route through the audited capability path (`incident.investigate`).",
  gap="No Emulator run of the throttle/dedup boundary and no observed admin audit entry.",
  blocker="Firestore Emulator.",
  slice="None; evidence only."),
"REM-040": dict(
  outcome="BLOCKED_D87",
  code="partial", verification="not achieved",
  evidence="Escalation depends on an operator capability that cannot currently be provisioned end-to-end: D-87 records that no named operator roster or provisioning approval is established, and the web dashboard is read-only with no decision/activation/settlement calls. Android operator destinations were removed under the same decision.",
  gap="A provisioned, named operator able to receive and act on an escalation.",
  blocker="Named operator authorization (D-87). Do not invent operator authority.",
  slice="None. This is a provisioning and authorization gap, not a code gap."),
"REM-047": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="partial", verification="not achieved",
  evidence="A dedicated migration exists: `app/src/main/java/com/example/data/db/MoneySchemaMigration.kt` with `toMinorUnitsExact(amount: Double): Long?`. Residual `Double` money-shaped fields remain (e.g. `amountUgx: Double?` in `FirebaseService.kt:6032`, `amount: Double` in `MoMoPaymentService.kt:11`,`:23`,`:55`); other `Double` uses in `Entities.kt` are latitude/longitude/ratings.",
  gap="Completion of the migration across the remaining call sites, and a Room migration test proving no rounding drift on upgrade.",
  blocker="Android/JVM toolchain for the Room migration test; also D-86 bounds what may be touched in the payment path.",
  slice="None. Editing money types without a runnable migration test would be unverifiable, and the payment path is D-86 scoped."),
"REM-049": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="`functions/src/index.ts` has 109 `limit(` call sites and a validated server cursor for chat history (`:4832`-`4836` rejects a malformed cursor; D-2026-11-24-78 records server cursor history and bounded governed exports).",
  gap="No Emulator evidence that every list read is bounded, and no index verification against a live project.",
  blocker="Firestore Emulator + deployed index check.",
  slice="None; evidence only."),
"REM-053": dict(
  outcome="BLOCKED_EXTERNAL",
  code="partial", verification="not achievable",
  evidence="Some provider retry/webhook scaffolding exists (`functions/src/providerRetry.ts`, `webhookAuth.ts`) with tests. The Maps key complaint is **partly** addressed: `app/build.gradle.kts:381` still falls back to the literal `DEFAULT_MAPS_API_KEY`, but `:462` refuses to build a release bundle when the key is that default unless `allowMissingMapsKey` is set, so the placeholder cannot silently ship in a bundle.",
  gap="Provider contract tests need a provider sandbox; a real Maps key needs a billing-enabled Google Cloud project.",
  blocker="External provider credentials + owner authorization for provider traffic. D-86 also bars live provider calls on the payment side.",
  slice="None. Placing a credential is explicitly forbidden, and live provider traffic is a stop condition."),
"REM-056": dict(
  outcome="PARTIAL",
  code="partial", verification="not achieved",
  evidence="Localisation has started: `app/src/main/res/values` and `app/src/main/res/values-sw` both exist (English + Swahili) with shared keys (e.g. the saved-worker and support-ticket strings appear in both). Typography changes are Compose-level.",
  gap="Font-scale/typography audit and full externalisation of inline copy; needs rendering on a device to judge 8-11sp legibility.",
  blocker="Android toolchain + device/accessibility evidence.",
  slice="None. Type-scale changes cannot be validated without rendering."),
"REM-057": dict(
  outcome="PARTIAL",
  code="partial", verification="not achieved",
  evidence="Money formatting is partly standardised through the deducted-quote module's discrete fields and `displayRating`'s single rounding rule, and error copy is externalised into `values`/`values-sw`. The specific complaints (payout truncating with `toInt`, raw exception text reaching users) are not demonstrably closed.",
  gap="A single money formatter and an error-presentation map, plus proof no raw throwable message reaches a user.",
  blocker="Android toolchain + device; partly D-86 scoped (payout presentation).",
  slice="None verifiable without rendering."),
"REM-058": dict(
  outcome="BLOCKED_TOOLCHAIN",
  code="absent", verification="not achievable",
  evidence="`testTag` count across `app/src/main/java` is **0**, confirming the story's premise precisely. A JVM test source set does exist (`app/src/test/java/com/example/...`, e.g. `ActivationOutcomeComposeTest.kt`, `AdminQueueDecisionsTest.kt`), so a harness is present; the test hooks and screenshot/golden tests are not.",
  gap="`testTag` coverage and screenshot/golden tests.",
  blocker="Android instrumentation + a device or a Roborazzi-style JVM setup, neither available (no `java`, no `adb`).",
  slice="None. Screenshot tests cannot be authored blind and cannot be run here."),
"REM-059": dict(
  outcome="PARTIAL",
  code="partial", verification="not achieved",
  evidence="**Crash reporting is implemented**, contrary to the story's premise: `app/build.gradle.kts:282` adds `libs.firebase.crashlytics` and `:12` applies the plugin; `app/src/main/java/com/example/util/CrashReporting.kt` wraps the SDK behind a null-safe `CrashSafeReporting` used at 48 call sites, and `MainActivity.kt:42` records that collection stays off until opt-in. The build file states the design reason directly: \"REM-059: crash reporting... Analytics is deliberately NOT added: the privacy notice describes crash reports, and a second collector would need its own disclosure before it shipped.\" **ANR and performance telemetry are still absent** (no perf SDK in the build).",
  gap="ANR detection and performance telemetry; and no evidence a report has ever arrived in a Crashlytics console.",
  blocker="The remaining collector is a data-protection decision the code explicitly defers to a disclosure, plus a provisioned project and a device.",
  slice="None. Adding a second collector would ship an undisclosed data flow the build file deliberately withheld."),
"REM-061": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="`functions/src/collectionStatusPush.ts` exists and has a test (`functions/test/collectionStatusPush.test.mjs`), i.e. push replaced polling on that path. `pushDelivery.ts` carries the private envelope.",
  gap="Actual FCM delivery to a handset; and D-86 means collection status push must stay disabled while collections are unavailable.",
  blocker="FCM credentials + device; D-86 for the collection path itself.",
  slice="None; evidence only."),
"REM-063": dict(
  outcome="IMPLEMENTED_UNVERIFIED",
  code="complete", verification="not achieved",
  evidence="`functions/src/providerRetry.ts` implements retry/circuit-breaking policy with a test, and `runtime.ts` assigns explicit runtimes (`CALLABLE_RUNTIME`, `PROVIDER_CALL`) so timeouts are a reviewed decision rather than a default.",
  gap="SLOs and alerting: no SLO definition or alerting destination exists, and none can be created without a monitoring project.",
  blocker="External monitoring infrastructure + owner-defined SLO targets.",
  slice="None. An SLO threshold is an owner commitment, not something to invent."),
"REM-065": dict(
  outcome="PARTIAL",
  code="partial", verification="partial",
  evidence="Functions coverage tooling exists and is wired: `functions/package.json` `test:coverage` runs `node --test --experimental-test-coverage` with `--test-coverage-lines=90 --test-coverage-branches=80 --test-coverage-functions=90`. Critical-path E2E (signup/pay/rate/SOS) on Android does not exist.",
  gap="Android coverage tooling and a critical-path E2E suite; `pay` is additionally barred by D-86.",
  blocker="Android instrumentation + device; D-86 for the pay leg.",
  slice="None. The backend half is already gated; the missing half is unbuildable here."),
}

def sha256(path):
    h = hashlib.sha256()
    h.update(path.read_bytes())
    return h.hexdigest()

def sh(cmd):
    try:
        return subprocess.run(cmd, cwd=ROOT, shell=True, capture_output=True, text=True).stdout.strip()
    except Exception:
        return ""

def main():
    prd = json.loads((ROOT / "prd.json").read_text())
    by_id = {s["id"]: s for s in prd["stories"]}

    missing = [a for a in ASSIGNED if a not in by_id]
    unassessed = [a for a in ASSIGNED if a not in ASSESS]
    extra = [k for k in ASSESS if k not in ASSIGNED]
    if missing or unassessed or extra:
        raise SystemExit(f"ledger incomplete: missing={missing} unassessed={unassessed} extra={extra}")

    rows = []
    for sid in ASSIGNED:
        s = by_id[sid]
        a = ASSESS[sid]
        rows.append({
            "id": sid,
            "title": s["title"],                      # verbatim from prd.json
            "prd_status": s["status"],                # verbatim; NOT changed by this agent
            "priority": s.get("priority"),
            "phase": s.get("phase"),
            "depends_on": s.get("depends_on") or [],
            "acceptance_criteria": (s.get("description") or "").strip(),
            "prd_verification_note": (s.get("verification_note") or "").strip(),
            "outcome": a["outcome"],
            "code_completion": a["code"],
            "verification_completion": a["verification"],
            "evidence": a["evidence"],
            "gap": a["gap"],
            "blocker": a["blocker"],
            "smallest_safe_slice": a["slice"],
            "prd_status_changed_by_agent_1": False,
        })

    doc = {
        "document": "Agent 1 story ledger — Skills Exchange 2 January 2027 allocation",
        "authority_note": ("Story titles, statuses, priorities, phases, dependency edges and acceptance "
                           "criteria are copied verbatim from the repository's prd.json at the recorded "
                           "HEAD. This agent did not change any PRD field. `outcome`, `evidence`, `gap`, "
                           "`blocker` and `smallest_safe_slice` are Agent 1's evidenced judgement."),
        "repository": sh("git config --get remote.origin.url"),
        "branch": sh("git rev-parse --abbrev-ref HEAD"),
        "head": sh("git rev-parse HEAD"),
        "prd_sha256": sha256(ROOT / "prd.json"),
        "audit_reference_prd_sha256": "440322a639c0fb941cf83bcc4337fea28750083a1664b0b704d805148a39740e",
        "assigned_count": len(ASSIGNED),
        "generated_by": "docs/triage/AGENT_1_2027-01-02/build_ledger.py",
        "stories": rows,
    }
    (OUT / "AGENT_1_STORY_LEDGER.json").write_text(json.dumps(doc, indent=2) + "\n")

    from collections import Counter
    print("wrote AGENT_1_STORY_LEDGER.json:", len(rows), "stories")
    for k, v in sorted(Counter(r["outcome"] for r in rows).items()):
        print(f"  {v:3d}  {k}")
    print("prd.json sha256:", doc["prd_sha256"])
    print("prd sha matches audit reference:", doc["prd_sha256"] == doc["audit_reference_prd_sha256"])

if __name__ == "__main__":
    main()
