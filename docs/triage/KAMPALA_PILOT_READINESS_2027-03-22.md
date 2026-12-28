# Kampala pilot readiness audit — target 22 March 2027

**Audit date:** 24 November 2026 (UTC)
**Decision:** **NO-GO on the evidence available in this checkout.**
**Scope:** readiness audit and planning records only; no application feature implementation.

## Executive decision

The repository is not ready to support a supervised Kampala/Kira pilot today. The strongest release blocker found in source is that a fresh local database can be populated with eight fictitious, pre-approved provider cards whose Kampala labels conflict with San Francisco-area coordinates; the user-facing provider feed selects `APPROVED` local rows. Separately, the server activation path requires both approved KYC and trusted training completion, while the worker-facing training progress is local study notes and the review path refuses certification without a trusted course/attendance source. Neither a real local worker cohort nor a successful reviewer/device journey was established here.

The customer job path has durable local outbox state and the source writes `dispatchEnabled = true` on the Firestore mirror, but source inspection and unit tests do not prove a Kampala job reached real workers. A missing GPS fix remains `NO_LOCATION`; district text is not substituted as a dispatch coordinate. No Android/device run, Firestore/Storage emulator run, Firebase deployment, real provider call, real FCM/SMS acceptance, or field pilot was performed in this audit.

**Payment scope is deliberately narrower than the product's future feature list.** Retain the existing 10% total worker deduction policy (5% platform commission + 5% maintenance on agreed labour; materials excluded). Defer provider APIs, escrow/fund holding, automated collection verification, refunds and payouts. The available cash action records a payment agreement only; it does not prove that cash changed hands or that the platform collected the fee. The fee's manual handling for a cash pilot remains unresolved. No payment capability is represented as active by this decision.

A source-backed, prioritized pilot gate list appears below. It is a **pilot-focused subset**, not a replacement for the requested 169-story inventory: the canonical PRD has 168 non-`DONE` story objects and the 169-versus-168 discrepancy remains unresolved. No 169th story is invented, and no story status was changed by this audit.

## Scope, provenance, and evidence boundaries

- Repository: `/home/user/skills-exchange`; branch `arena/15535ed2-skills-exchange`; base/HEAD at audit start `3a40682929f4b1a2d53dc491eb4c941a25c9a1d7`.
- This is the existing, extensively dirty owner worktree, not a clean checkout. The pre-audit preservation manifest is `/tmp/skills-exchange-audit-status.EsMv1N.txt`, SHA-256 `c0e71e0e4219c250cb2c7b496bc30125753c5d24175c8ad26df62b613b19c041` (reported before this audit's documentation-only additions). No reset, clean, broad staging, restore, or feature-source edit was made.
- Pre-audit `prd.json` SHA-256: `ed9f987741c9acb9fe0f12bce7c9ff9f5f8ccbe03358f4fbee96aa22e44af40e`. It recorded `last_updated: 2026-12-26`, which is in the future relative to the audit clock. December-dated verification statements and inventories are therefore treated as provenance claims to reconcile, not evidence that those events have occurred as of this audit. The top-level date/readiness metadata was updated additively; story objects and historical decisions were not rewritten.
- The prior project readiness text was `FAIL - 0/13 domains pass; 15/15 reviews FAIL; reconciliation R01-R15 merged, 0 deployed`. This audit did not rerun that 15-review programme, inspect a live Firebase project, or independently establish the deployment count; it is preserved as a prior recorded statement, not presented as a newly verified result.
- Parsed current PRD story objects: 403 unique IDs; 235 have `status: DONE`; 168 are non-`DONE`. The top-level `completed_stories` array has 114 entries, omits 131 story objects marked `DONE`, and contains 10 IDs whose story-object status is not `DONE`. Use each story object's status for this inventory; reconcile the top-level list separately.
- Existing unfinished-story inventory snapshots are not hash-bound to the current pre-audit PRD bytes. The 2026-12-26 inventory records source hash `a190fb504330946c6cd4deba6559c710659adfa2be420a95cccac4def647027e`, not the pre-audit hash above, and its date is future-dated. It is not treated as a current PRD inventory.
- `reviewers/reports/INTEGRATED_AUDIT_2026-11-24.md` is a prior supplemental NO-GO report whose reviewed source SHA was reported unavailable. Its historical findings are useful context but it is not validation of this current dirty checkout. The README index has been corrected to say so and to point at this audit.
- Source observations below describe files in the current worktree. They are not claims of deployed behavior, a complete source/security audit, provider acceptance, or a user journey executed on a device.

## Journey trace and consequential findings

### 1. First open, identity, and onboarding

`MainActivity.kt` waits for session restoration and then routes to onboarding or the main screen (`app/src/main/java/com/example/MainActivity.kt:110-135`). The ViewModel seeds initial data before `restoreSession()` (`SkillsExchangeViewModel.kt:439-451`). Phone/Google authentication and routing are present in source, but no OTP provider, session-restoration, permissions, or new-account flow was exercised on a handset. The current test run does not establish SMS reachability in Uganda.

**Readiness:** source-defined routing exists; real authentication and first-run acceptance remain unverified. `MSG-001` is still recorded as `VERIFICATION_PENDING`; provider/network/device acceptance is a gate, not inferred from module tests.

### 2. Worker intake, verification, and activation

The local provider seed includes eight names and profile cards in `SkillsExchangeRepository.kt:2423-2570`, each with `kycStatus = "APPROVED"`, verification/background-check booleans, Kampala/Kira-facing place labels, and coordinates around latitude 37 / longitude -122. `seedInitialDataIfNeeded()` inserts these rows on an empty local provider table (`:644-658`); the ViewModel invokes it at startup. The repository feed is `getApprovedProviders()` and the DAO query filters only local `kycStatus = 'APPROVED'` (`SkillsExchangeRepository.kt:132-136`; `app/src/main/java/com/example/data/db/Daos.kt:21-22`). This is not a real Uganda identity review and must not be used as pilot supply or presented as a verified local worker.

The backend activation transaction explicitly requires `worker_kyc.status == "APPROVED"` **and** `worker_training.status == "COMPLETED"` (`functions/src/index.ts:7610-7615`). The training screen labels module completion as local study notes (`AccountComplianceDialog.kt:1095-1115,1195`); the server-side review queue and reviewer path do not accept a client claim as completion, and the `APPROVE` path refuses while a trusted course/attendance evidence source is absent (`functions/src/index.ts:7122-7167`). Thus an applicant can study/request review without the audit having evidence of a production-capable trusted training certification path. The app's activation prerequisites are not accepted until this is resolved and exercised with real reviewers.

Initial KYC submission and resubmission callables exist in source (`functions/src/index.ts:7012-7078`), and relevant unit/callable tests were included in the local Functions suite, but the KYC/guarantor uploads, Storage authorization, actual review queue, changes-required round-trip, reviewer permissions, and activation on real accounts were not exercised. Static Storage checks are not a substitute for the emulator/device path.

**Readiness:** no-go on supply and worker activation. A release must not show seeded rows as eligible real people, and no worker should become dispatchable from local study notes or demo state.

### 3. Discovery and location

The worker feed is a local Room feed of approved rows; no live public provider-directory acceptance was established. The checked-in catalogue validation describes the catalogue manifest as infrastructure-only and without service data. The job path requires a real district and only sends coordinates when the current GPS state has a fix (`SkillsExchangeViewModel.kt:1517-1552`). A job with no coordinates is intentionally not assigned an invented district centroid; the matching path may report `NO_LOCATION`. That privacy-safe refusal still needs pilot UX and an operating fallback for users who choose not to grant precise GPS.

**Readiness:** real Kira/Kampala coverage, service/rate quality, radius behavior, and the no-GPS journey remain open. The PRD still lists `FULL-026` and `FULL-027` as `NOT_STARTED` in the pre-audit snapshot.

### 4. Posting, quote, assignment, and dispatch

`postQuickJob` rejects the placeholder district, uses coordinates only from a current GPS fix, and returns after local persistence (`SkillsExchangeViewModel.kt:1499-1581`). The repository commits the local job, mirror action, and selected-photo references atomically, tries a remote mirror, and returns the local job ID even if remote mirroring is not acknowledged (`SkillsExchangeRepository.kt:780-839`). The job mirror writes `dispatchEnabled = true`, catches a denied/failed write and returns `false` (`FirebaseService.kt:3190-3219`). Failed and queued work is surfaced by the offline bar and recovery dialog (`OfflineBanner.kt:26-92`, `JobSyncProblemsDialog.kt:27-127`), so this audit does **not** flag the existence of a local outbox as a silent-loss bug. It does mean a locally created request is not proof that a server job was published or workers were contacted.

The source has connected quote and dispatch paths; the backend unit/callable suite exercises many policy paths. It did not execute the Firestore handler/emulator tests, scheduled dispatcher, worker/customer Android flow, or real push/SMS delivery. The existing `FULL-021..025`, `FULL-052/053`, `GAP-019`, and `GAP-025` records remain planning/test gates; no connected Kira job was created in this audit.

**Readiness:** local implementation evidence is not live marketplace evidence. The pilot exit test must prove one real resident-to-worker round trip, including the no-GPS/refusal case, remote publication, actual worker contact, terms/quote readback, assignment, and recovery when network or notification delivery fails.

### 5. Work, proof, safety, and complaints

The source provides job lifecycle, work proof, doorstep PIN, SOS/reporting, dispute, and appeal paths. The help/incident text must remain explicit that SOS is not an emergency-service dispatch. No field drill established a reachable support operator, response window, worker/customer contact chain, or actual SMS/FCM delivery in Kampala. `GAP-015` remains `VERIFICATION_PENDING`; backend callable/unit tests passed locally (see test section), but no Android customer appeal submission/readback, Firestore handler emulator, or device recovery after process death was performed here. `FULL-048/049/050` and the supervised pilot story `GAP-019` remain relevant acceptance gates.

**Readiness:** a route in code is not an on-call operating model. Before inviting users, name who receives incidents and disputes, how cases are triaged/escalated, and what users should do if nobody responds.

### 6. Payment and the 10% policy

- `EscrowAndProofSheet.kt:939-942` labels Mobile Money unavailable and presents a cash-settlement choice; `:1198-1202` records `CASH_SETTLEMENT_ACKNOWLEDGED`, and `:1232-1250` renders the recorded agreement. The backend/repository message says no funds are held (`SkillsExchangeRepository.kt:911`). This is not a receipt, an escrow lock, or a platform collection.
- Android `FirebaseService.initiateMoMoCollection()` is locally fail-closed and returns `FAILED_PRECONDITION`; its legacy status result is `NEEDS_RECONCILIATION` with `escrowLocked = false` (`FirebaseService.kt:5381-5395`). The Functions source has `OUTBOUND_PAYOUTS_ENABLED`, `REFUNDS_ENABLED`, and `VERIFIED_REFUND_STATUS_SUPPORTED` set to `false` (`functions/src/index.ts:11857-11861`). No provider call was made.
- The payment sheet displays the D-2026-11-24-48 worker deduction as a display calculation: 5% commission + 5% maintenance on labour, not a customer surcharge (`EscrowAndProofSheet.kt:434-467`). The real policy integration is still represented as in progress by `GAP-026` and `INT-006`; the older-quote UI itself warns that it does not have a settled fee/payout breakdown (`EscrowAndProofSheet.kt:912-918`).
- Therefore retain the existing 10% total worker deduction policy and do not silently replace D-48, but do not state that a cash customer, worker, or platform has paid/collected it. A manual fee/commission process, evidence, dispute path, and user-facing terms are unresolved. If that is not decided lawfully and operationally, the fee cannot be represented as collected during the pilot.
- The PRD's `GAP-001` production deployment story depends on `GAP-021` MTN MoMo sandbox verification. That is a scope/dependency mismatch if the pilot intentionally defers provider APIs: keep the full payment story open, and create an explicit pilot-only deployment acceptance/dependency decision instead of marking the MoMo story done or enabling a money path.

**Readiness:** no-go until the cash-only/no-holding pilot contract and 10% fee handling are written and tested for truthful UI states. The user's explicit deferral is recorded in additive decision `D-2026-11-24-86`; D-48 is preserved unchanged.

### 7. Legal, privacy, deployment, and release

In the pre-audit PRD snapshot, `GAP-023` (DPIA/data-collector registration), `GAP-024` (published lawyer-reviewed terms/privacy notice), `GAP-018` (release signing/Play artifact), and `GAP-019` (supervised real-device pilot) were `NOT_STARTED`. `GAP-001` deployment was also `NOT_STARTED`; `.firebaserc` contains default, production, and staging aliases, but that is not evidence a project is provisioned, configured, rules/indexes/functions deployed, or serving this app. The Android release build expects a release keystore supplied outside the source tree (`app/build.gradle.kts:58-82,470-472`); this audit did not verify CI signing secrets or build a release artifact. No Firebase CLI or Java/JDK was present at test time.

The project still needs Uganda-specific legal/privacy review of the actual pilot scope and data handling, privacy/consent/retention and support procedures, the service-specific risk boundaries, named administrative roles and audit, production configuration, monitoring, rollback, support ownership, and a signed deliverable build. No external legal or regulator evidence was fetched or supplied by this audit.

## Prioritized pilot gate inventory

Ranks below are **audit order**, not new PRD story IDs. PRD status labels are copied as planning context only; this audit did not reclassify stories.

| Rank | Gate / evidence required to exit | Existing story trace / pre-audit status |
|---|---|---|
| **G0 — scope and records** | Confirm pilot geography/personas, no-provider/no-escrow/no-refund/no-payout payment scope, the still-retained 10% worker policy and a lawful, explicit cash/fee-handling procedure. Reconcile the future-dated PRD/inventory evidence and the 169-vs-168 / `completed_stories` mismatch. Keep historical D-48 intact. | `GAP-021` MoMo sandbox `NOT_STARTED`; `GAP-022` escrow legal characterization `NOT_STARTED` (re-scope, do not call it complete); `GAP-026` and `INT-006` `IN_PROGRESS`; PRD record issue. D-86 additive scope note. |
| **G1 — real local supply** | Disable or strictly isolate demo seed in release; prove that only real, consenting, reviewed Kira/Kampala workers appear, with accurate location, categories, prices, availability, verification labels, and enough coverage for the pilot. Test empty-directory behavior. | `FULL-026` and `FULL-027` `NOT_STARTED`; `GAP-019` `NOT_STARTED`. |
| **G2 — trusted worker intake and operations** | Execute one real applicant's phone account, KYC + two-guarantor evidence, reviewer queue/role/audit, changes-required correction, trusted training evidence, activation, and worker visibility. Define review SLA and reject self-asserted completion. | `GAP-002/003` and `GAP-006` `VERIFICATION_PENDING`; `SEC-003` `VERIFICATION_PENDING`; `FULL-036/037/054/055` `TESTING`; `FULL-038` `IMPLEMENTING`. |
| **G3 — one connected marketplace lifecycle** | On the exact candidate build and authorized Firebase project, run a resident and real worker through post → server publication → discovery/dispatch → quote → acceptance → chat → work/proof/PIN → cash-agreement disclosure → completion, including no-GPS, offline/mirror retry, concurrency, and notification failure. Preserve a reproducible test record; no production money movement. | `FULL-021..025` `IMPLEMENTING`/`TESTING` as recorded; `FULL-052/053` `TESTING`; `GAP-019`, `GAP-025`, `GAP-001` `NOT_STARTED`; `FULL-048/049/050` `NOT_STARTED`. |
| **G4 — safety, support, and communications** | Rehearse a real report/SOS/dispute path with a named operator, response/escalation and fallback contact; keep “not emergency services” copy; exercise actual SMS/FCM and appeal submission/readback on devices. | `MSG-001` `VERIFICATION_PENDING`; `FULL-028` `NOT_STARTED`; `GAP-015` `VERIFICATION_PENDING`; `SAFETY-001..008` and `SAFETY-010..012` are recorded `VERIFICATION_PENDING` (`SAFETY-009` is `DONE` in the PRD snapshot); `FULL-052/053` `TESTING`. |
| **G5 — law, privacy, security, and launch control** | Obtain documented Uganda-specific legal/privacy sign-off for the scoped pilot; publish accurate terms/privacy/consent; validate DPIA/data-collector obligations; confirm reviewer least privilege, retention/incident process, production rules/indexes/functions, environment separation, monitoring, rollback, and support ownership. | `GAP-023/024` `NOT_STARTED`; `GAP-006` / `SEC-003` `VERIFICATION_PENDING`; `GAP-001` `NOT_STARTED`; `GAP-022` remains a future-scope issue if escrow is deferred. |
| **G6 — release and field acceptance** | Build/sign the release artifact; run Android unit/instrumentation and Firestore/Storage emulator gates; install on supported low-cost devices; verify network, location, photo, permissions, app update, crash reporting, notification and recovery behavior; run a supervised no-money pilot rehearsal and record the owner go/no-go. | `GAP-018/019` `NOT_STARTED`; `FULL-048/049/050` `NOT_STARTED`. No current local evidence for Android, emulator, production, provider, or field acceptance. |

### Recommended calendar (planning estimate, not a commitment)

There are **90 calendar days** from 24 November 2026 to the proposed implementation cutoff of 22 February 2027, followed by **28 calendar days** before the 22 March 2027 target. Preserve the latter as validation/field-rehearsal time rather than planning to finish core work on the target date.

1. **By 8 December:** resolve G0 scope/provenance, cash/10% handling, target geographies, consent/terms owners, and the explicit no-payment capabilities.
2. **By 5 January:** isolate fictitious seed data; secure a real local worker cohort; prove KYC/guarantor/training review and reviewer operations end to end.
3. **By 1 February:** complete the connected non-money job lifecycle, location/no-GPS behavior, operator support drill, and real notification acceptance on the target network/device set.
4. **By 22 February:** freeze implementation scope; close legal/privacy and production-security gates; build/sign the candidate; run emulator, Android and recovery checks; record unresolved exceptions explicitly.
5. **23 February–21 March:** supervised, limited no-money rehearsals and field acceptance with consented participants; monitor support burden and correct defects. **22 March:** owner go/no-go; do not launch solely because the date arrived.

If G0/G1/G2 or legal/data-protection gates cannot close in time, reduce the scope or move the target; do not use demo profiles, unverified credentials, or unavailable payment features to preserve the date.

## Checks run in this audit

Current dirty-worktree Functions checks (after installing the existing Functions lockfile dependencies):

- `npm run build` — **PASS** (TypeScript compile).
- `npm test` — **PASS, 3018/3018** tests, zero failures/cancellations/skips; includes the Functions unit and callable suites and build-freshness guard. It does **not** run the Firestore handler emulator or Android suite.
- `npm run lint` — **PASS**.
- `npm run test:coverage` — **PASS** configured thresholds; summary reported 95.38% lines, 90.53% branches, 95.04% functions; freshness check passed.
- Root `npm run guard` — **PASS**; `npm run guard:workflow` — **PASS** (3 workflow files parsed, required job/step structure present).
- `npm run catalog:verify` — **PASS, 21/21** tests and generated representations current; `npm run catalog:check-evolution` — **PASS**.
- `node rules-test/storage.rules.check.mjs` — **PASS** (9 structural blocks/headers); `node --test rules-test/storage.denial.assert.test.mjs` — **PASS, 5/5** static assertion tests.

Dependencies/build output created for these checks are ignored workspace artifacts (`node_modules`, `functions/lib`); no application source or tracked dependency manifest was edited by the audit.

**Not run / not established:** Java/Kotlin/Gradle build; Android unit, Robolectric, instrumentation, or device journey; Firestore/Storage/Auth emulator; Functions handler-emulator and scheduled-dispatch tests; live Firebase deployment, production configuration, rules/indexes activation, push/SMS delivery, OTP/provider acceptance, MTN MoMo or other provider call, legal/regulator sign-off, reviewer actions, release signing/Play artifact, or a field trial. The environment had no `java`/JDK or Firebase CLI. No account activation, deployment, provider request, cash settlement, refund, payout, or money movement was performed.

## Record updates and immediate next steps

- `prd.json`: project readiness is now explicitly **NO-GO on available evidence** and `last_updated` is set to the audit date. Story IDs/statuses/acceptance criteria were not deleted or reclassified; the prior future-dated value and status reconciliation issue are recorded above.
- `DECISIONS.md`: added `D-2026-11-24-86` as an additive pilot scope note; `D-2026-11-24-48` remains unchanged.
- `TASKS.md` and `AGENT_STATE.md`: append this pilot gate register and current verification boundary; the report is the evidence source.
- `README.md`: mark payment capabilities deferred for the pilot and distinguish the historical integrated audit from this current-checkout source review.
- Do not treat the future-dated 2026-12-25/26 inventory or December-dated test claims as current evidence on the 2026-11-24 audit clock. After the owner reconciles chronology and story-count metadata, regenerate the full hash-bound non-`DONE` inventory; preserve the unresolved 169-versus-168 count until an authoritative 169th canonical story is identified.
- Next execution order: (1) owner confirms G0 payment/scope and chronology, (2) isolate demo seed and recruit the real pilot cohort, (3) supply trusted KYC/training/reviewer operation, (4) provision an authorized test project and Java/Android/emulator toolchain, (5) run connected journey and legal/privacy gates, then decide whether to keep 22 March.

**Conclusion:** NO-GO today. Local backend quality checks are useful evidence of code behavior, not proof that the Kampala marketplace, operator system, payment scope, production environment, or field operations are ready.
