# Agent 2 Completion Report — 2027-01-02 (audit inventory date)

## Identity and revalidation

- Repository: `oloyaisaac/skills-exchange`
- Branch: `arena/7ef05ef3-skills-exchange` (branched from `main` at
  `c2b893f413829c6d63adc8febaf717e8c2c9b535`)
- HEAD at start and end of this session: `c2b893f413829c6d63adc8febaf717e8c2c9b535`
  (no commit created by this agent; changes are in the working tree of the session branch)
- `prd.json` SHA-256 (start and end, unchanged — the file was never edited):
  `440322a639c0fb941cf83bcc4337fea28750083a1664b0b704d805148a39740e`
  — matches the 2 January 2027 audit value exactly.
- Initial `git status`: clean on `arena/7ef05ef3-skills-exchange`.
- Final `git status`: 12 modified files (listed under *Files changed*), plus this report.
  No pre-existing changes were present to preserve; nothing was reset, stashed or discarded.
- Environment actually available in this sandbox: Node `v22.22.3`, npm `10.9.8`.
  **No** Java/JDK, **no** Firebase CLI, **no** Android SDK, **no** emulator, **no** device.
  `functions/node_modules` and `functions/lib/` were absent at start; `npm install` was run
  locally (dependencies only; nothing committed).
- All 56 assigned IDs were re-read directly from the current `prd.json`. None is missing.
  No PRD status was changed — several stories whose code is present still carry stale
  `NOT_STARTED` statuses in the PRD; that discrepancy is reported per story below rather
  than "fixed" by editing `prd.json` (forbidden by the work instructions).

## Governing decisions applied

- **D-2026-11-24-86** (payment scope): no provider API integration, escrow/custody, automated
  collection verification, refunds/payouts or money movement was implemented, enabled or tested
  against any live provider. `FULL-001`–`FULL-005`, `GAP-011`, `INT-006`, `INT-009` and
  `GAP-021` were handled as local fail-closed contracts/documentation only.
- **D-2026-11-24-48 / D-2026-11-19-3**: the 10% worker deduction (5% commission + 5% maintenance
  on labour, materials excluded, no customer platform fee) is the recorded model. The banded
  `commission.ts` module remains deliberately unwired (see SAFETY-001 / GAP-026).
- **D-2026-11-24-87** (web operator surface): separate web dashboard selected in direction only;
  no approved specification, access model or named operator authorization exists. See REM-082
  and GAP-016.
- **D-2026-11-24-2** (INT-003): a job without pinned coordinates produces `NO_LOCATION`; no
  district-centroid fallback. This was already recorded; this session made the sweep report it.
- **GAP-002 ↔ GAP-003 cycle preserved.** Neither edge was rewritten, as instructed.

## What was implemented this session (smallest safe slices)

### 1. INT-003 — dispatch sweep reports skipped jobs, by reason

The decision existed (D-2026-11-24-2) and the runner already recorded `NO_LOCATION` on the job,
but `sweepDispatchWindows` logged only "dispatched / failed", so a sweep in which every job
lacked coordinates was indistinguishable from a quiet minute.

- `functions/src/index.ts` (`sweepDispatchWindows`): SKIPPED/STOPPED tick results are now
  counted, with a `NO_LOCATION` sub-count, and included in the sweep log line
  (`… N dispatched, M skipped (K NO_LOCATION), F failed`).
- `scripts/check_dispatch_status_agreement.mjs`: extended with checks that the sweep counts
  SKIPPED/STOPPED and reports the skipped/`NO_LOCATION` count, plus a selftest case that
  refuses a sweep log without it. Guard and `--selftest` both pass (exit 0).

### 2. GAP-013 — a provider can post one response per review

No provider-response path existed at all (searched Functions, rules and Android: only
`reportReview` / moderation). Implemented end-to-end at the callable layer, following the
existing `reportReview` pattern exactly:

- `functions/src/ratingsCore.ts`: new pure `decideProviderReviewResponse` — subject-only
  (review author and strangers refused), one response per review (second attempt refused,
  never an overwrite), refused against a `HIDDEN` review, text bounded to 1–1000 chars with
  over-long text **refused rather than truncated**.
- `functions/src/index.ts`: new `respondToReview` callable (rate-limited). Resolves the review
  by private id or opaque `publicReviewId` (same resolution as `reportReview`), then re-runs
  the decision **inside the write transaction** and stores
  `providerResponse` / `providerResponseAt` / `providerResponseByUid` on the rating document.
  Two concurrent responses cannot both land; the loser gets `ALREADY_RESPONDED`.
- `functions/src/rateLimit.ts`: explicit `respondToReview` policy (10/min, same as reporting).
- `functions/src/publicProviderDirectory.ts` + `getPublicProviderProfile`: a valid response
  (well-formed, not predating its review) is projected under a publicly shared, visible review
  only; malformed responses are omitted, never repaired into view.
- Android: `respondToReview` contract in `CallableContracts.kt`, `FirebaseService.respondToReview`,
  `ReviewResponseOutcome` in `SafetyOutcomes.kt`, repository wrapper, and parsing of the optional
  response into `PublicProviderReview` (invalid optional response omitted rather than failing
  the whole profile).
- Tests: 4 new pure-core tests in `functions/test/ratingsCore.test.mjs`, 1 new projection test
  plus source-pin/rate-policy asserts in `functions/test/publicProviderDirectory.test.mjs`.

**Explicitly not done for GAP-013:** the Compose entry point in the own-profile screen
(`PublicProviderDirectoryUi.kt`) and any Android compile/run — there is no Android SDK in this
environment. The callable, contract and repository path exist; the button does not yet. The
story is therefore **not** complete and its PRD status is unchanged.

## Verification actually executed

| Command | Result |
| --- | --- |
| `cd functions && npm install --no-audit --no-fund` | exit 0 (582 packages) |
| `cd functions && npm run build` (`tsc`) | exit 0 |
| Focused safety batch: `node --test commission/adminRoles/enforcement/consentLedger/jobAgreement/locationPrivacy/disputeWorkflow/cancellation/reviewModeration/sensitiveAccess/sensitiveReadWiring/dataRights.test.mjs` | 293/293 pass, exit 0 |
| `node --test test/ratingsCore.test.mjs test/publicProviderDirectory.test.mjs` (after changes) | pass, exit 0 (includes the 5 new GAP-013 tests) |
| `cd functions && npm test` (before changes) | 3266 pass / 0 fail, exit 0 |
| `cd functions && npm test` (after changes) | **3271 pass / 0 fail**, exit 0 (+5 new tests, no regressions) |
| `node scripts/check_dispatch_status_agreement.mjs` and `--selftest` | OK, exit 0 |
| `check_contracts_are_called` | OK — 141 contracts, 136 callables invoked (new contract is called) |
| `check_contract_field_parity` | OK — 122 agree (was 121; new callable agrees) |
| `check_orphaned_exports` | OK — all 22 registered helpers have a production caller |
| `check_policy_modules_are_reachable` | OK — 7 modules unreachable, each with a recorded reason |
| `check_capability_enforcement` | OK — 47 callables, 23 capabilities, 0 on the flat claim |
| `check_admin_audit_written` | OK — 17 mutating audit-writing, 20 disclosing, 9 read-only classified |
| `check_job_status_vocabulary_agreement` | OK — 7/7 selftest cases |

**Not run, and therefore not claimed:** Firebase Emulator (any), Firestore-rules emulator suite,
Android build or unit tests (no SDK/JDK), any device/graded run, any provider/sandbox call,
any deployment, any live SMS/OTP. Kotlin changes were pattern-matched against neighbouring
code and pass the Node-side contract guards, but they have **not** been compiled.

## Files changed (12) and why

| File | Change |
| --- | --- |
| `functions/src/index.ts` | INT-003 skipped/`NO_LOCATION` counting in `sweepDispatchWindows`; new GAP-013 `respondToReview` callable; pass response fields into `projectPublicReviews` |
| `functions/src/ratingsCore.ts` | GAP-013 pure `decideProviderReviewResponse` |
| `functions/src/publicProviderDirectory.ts` | GAP-013 optional provider-response projection |
| `functions/src/rateLimit.ts` | GAP-013 rate policy |
| `functions/test/ratingsCore.test.mjs` | 4 new GAP-013 tests |
| `functions/test/publicProviderDirectory.test.mjs` | 1 new GAP-013 projection test + source-pin/rate asserts |
| `scripts/check_dispatch_status_agreement.mjs` | INT-003 sweep-reporting checks + selftest case |
| `app/.../remote/CallableContracts.kt` | GAP-013 `respondToReview` contract |
| `app/.../remote/FirebaseService.kt` | GAP-013 wrapper + public-profile response parsing |
| `app/.../remote/PublicProviderDirectory.kt` | GAP-013 optional response fields on `PublicProviderReview` |
| `app/.../remote/SafetyOutcomes.kt` | GAP-013 `ReviewResponseOutcome` |
| `app/.../repository/SkillsExchangeRepository.kt` | GAP-013 repository wrapper |

No rules, indexes, `prd.json`, or other agents' stories were edited. `functions/lib/` and
`functions/node_modules` were generated locally by build/install and are not part of the diff.

## Story-by-story ledger (all 56 assigned IDs)

Outcome key: **Implemented-local** = code present and locally tested, acceptance still needs
emulator/device evidence · **Already implemented** = found present in code (often despite a
stale `NOT_STARTED` PRD status), not re-implemented · **Partial** · **Blocked** with owner named.
No story is claimed DONE; PRD statuses below are the current `prd.json` values, unchanged.

| ID | PRD title (current status; deps) | Outcome and evidence |
| --- | --- | --- |
| REM-082 | The operator desk cannot see an SOS raised on someone else's phone (IN_PROGRESS; REM-081 DONE) | **Partial / owner-blocked.** Server `getSosQueue` (capability `incident.read`, purpose `operator_sos_queue_refresh`, audited) and Android `SosIncidentQueue` merge with unit test exist. But the native operator desk was removed and the D-87 web prototype is read-only and not an approved operational dashboard; no SOS queue surface exists in it. Unblock: approved operator specification, access model and named operator roster (owner, per D-87). |
| SAFETY-001 | Versioned, rule-based commission policy that refuses rather than clamps (VERIFICATION_PENDING) | **Already implemented (pure core), deliberately unwired.** `commission.ts` + 20/20 tests (re-run in the 293 batch). `check_policy_modules_are_reachable` records it as reachable by nothing: the live price path uses the D-48 worker-deducted model in `platformFee`/`workerDeductedQuote`. Wiring the banded model needs an owner pricing decision; inventing one would violate D-48. |
| SAFETY-002 | Least-privilege administrative role matrix and purpose-gated sensitive-record access (VERIFICATION_PENDING) | **Already implemented, verification pending.** `adminRoles` pure core (21 scenarios in batch) and wired: `check_capability_enforcement` passes with 47 callables on 23 capabilities, 0 on the flat claim. Missing evidence: emulator-role runs and production token inventory before any deploy. |
| SAFETY-003 | Graduated enforcement with appeals and no record deletion (VERIFICATION_PENDING) | **Already implemented, verification pending.** `enforcement.ts` pure core in batch; wired via `enforcement_records`, per-user state/fence documents, intake freeze in `reportIncident`, and `isRestrictedAt` gates. Emulator evidence outstanding. |
| SAFETY-004 | Consent ledger with content-addressed legal documents and withdrawal (VERIFICATION_PENDING) | **Partial.** The live consent path is `compliance.buildConsentRecord` (server-pinned `contentHash`, required + optional purposes, withdrawal via `withdrawConsent`), written by `recordConsent` with merge-safe dotted optional writes. The separate `consentLedger.ts` pure module is tested (19 in batch) but unwired — recorded by the reachability guard. One live store exists (good); the ledger module is dead code until an owner decides records must move. |
| SAFETY-005 | Versioned job agreement with immutable originals and refused stale amendments (VERIFICATION_PENDING) | **Partial.** `jobAgreement.ts` pure core in batch; `proposeJobAgreement`/`acceptJobAgreement` callables, `agreements` rules and Android wrappers exist. Open: automatic creation on provider selection (INT-007) and emulator evidence. |
| SAFETY-006 | Location privacy: exact GPS is default-deny and the public card is an allow-list (VERIFICATION_PENDING) | **Already implemented, verification pending.** `locationPrivacy` used for whereabouts disclosure; public directory is an allow-list projection. Emulator/device evidence outstanding. |
| SAFETY-007 | Dispute lifecycle that freezes settlement and separates the decider from the appeal (VERIFICATION_PENDING) | **Already implemented (local), verification pending.** `disputeWorkflow` pure core in batch; dispute/appeal callables wired. Settlement movement itself stays disabled under D-86. Emulator evidence outstanding. |
| SAFETY-008 | Cancellation policy for the seven brief cases with no invented penalty percentage (VERIFICATION_PENDING) | **Partial / owner-blocked.** `cancellation.ts` wired into the cancel path, but the policy is `unapproved-default` and `policyUsableInProduction` is false, so no fee is charged. Needs owner/legal approval of rates before any fee may apply. |
| SAFETY-010 | Review moderation that repairs the reputation aggregate and refuses conflict-of-interest moderation (VERIFICATION_PENDING) | **Already implemented, verification pending.** `reviewModeration` pure core in batch; `reportReview`/`decideReviewReport` wired with aggregate recompute. Emulator evidence outstanding. |
| SAFETY-011 | Tamper-evident audit trail for reading another person's private data (VERIFICATION_PENDING) | **Partial.** Hash-chained `sensitiveAccess` ledger wired for the 20 disclosing callables the audit guard classifies; nightly `verifyAuditChains` scheduled. Remaining classification of reads is INT-016; emulator chain-verification run outstanding. |
| SAFETY-012 | Retention by category with legal holds that outrank every expiry (VERIFICATION_PENDING) | **Partial.** `dataRights` catalogue is pure/tested; the sweep honours holds only via live disputes (`heldDocumentPaths` ← `idsUnderActiveDispute`). `retention.ts` `LEGAL_HOLDS` is explicitly declarative and **not** consulted by the sweep, and the 400-day `reconciliation_reports` purge conflicts with the declared 2,555-day payment retention — recorded in source, unresolved. Statutory periods need counsel (GAP-023/GAP-024). |
| SAFETY-013 | A safety appeal is decided only by an operator holding appeal.decide (NOT_STARTED; dep GAP-006) | **Already implemented — PRD status is stale.** `decideSafetyAppeal` requires `appeal.decide` (granted to `dispute_investigator`, withheld from `safety_officer`), records the acting capability, and `check_capability_enforcement` pins the call site; `sensitiveReadWiring` test passed in this session's batch. Outstanding: emulator/Android evidence only. |
| SAFETY-014 | An account recovery is decided by a different operator than the one who reviewed it (NOT_STARTED; dep GAP-006) | **Already implemented — PRD status is stale.** `decideAccountRecovery` requires `recovery.decide` (safety_officer; support_officer holds only `recovery.review`), enforces separation of duties in-transaction against persisted reviewers, and records refusals in the hash-chained ledger. Guard pins the call site. Outstanding: emulator evidence only. |
| INT-001 | Bring posted jobs into the dispatch status vocabulary (NOT_STARTED) | **Already implemented — PRD status is stale.** Dual-spelling allowlist (`OPEN_TO_WORKERS` = REQUESTED/POSTED + QUOTED/QUOTING) in `matching/jobStatusVocabulary.ts`; the sweep query derives its `in` filter from it; both vocabulary guards pass. Outstanding: emulator proof (INT-004). |
| INT-002 | Write the dispatchEnabled opt-in (NOT_STARTED; dep INT-001) | **Already implemented — PRD status is stale.** Server-only `setJobDispatchEnabled` (owner-only, transactional, absent = off, existing rows untouched) with Android toggle (`MainScreen` → ViewModel → `FirebaseService`). Outstanding: emulator proof. |
| INT-003 | Decide the dispatch centre when a job has no coordinates (NOT_STARTED; deps INT-001, INT-002) | **Implemented this session (local).** Decision already recorded (D-2026-11-24-2, no centroid guess); runner records `NO_LOCATION` on the job; **this session added the sweep's skipped/`NO_LOCATION` count to its log** and extended the guard (+selftest passes). Outstanding: emulator observation of a no-GPS job. |
| INT-004 | Prove matching end to end on the emulator (NOT_STARTED; deps INT-001–003) | **Blocked — infrastructure.** Requires Firebase Emulator + Java; neither exists in this sandbox. Code-side prerequisites INT-001–003 are in place. |
| INT-005 | Stamp a pricing policy version on every job (NOT_STARTED) | **Already implemented.** `pricingPolicyVersion` (worker-deducted-v1) stamped by the server pricing-snapshot path on quote acceptance; legacy rows keep a missing version and are handled fail-closed by readers (`feeLedger`, `escrowRelease`). Outstanding: emulator evidence. |
| INT-006 | Replace the hardcoded 10 percent with resolveFeePolicy (IN_PROGRESS; dep INT-005) | **Partial / owner-blocked for live charging.** Single server calculator (`calculateWorkerDeductedQuote` via `platformFee`) feeds pricing, snapshot, ledger and release; stored-fee tampering is rejected by the collection path. The story's own gate — Bank of Uganda / MTN answers before any fee may be charged — is unmet and, under D-86, no live fee collection was attempted. |
| INT-007 | Create and accept a versioned job agreement (NOT_STARTED; dep INT-001) | **Partial.** `proposeJobAgreement`/`acceptJobAgreement` + Android wrappers + rules exist (manual proposal by either party, both-party acceptance, immutable versions). Not done: automatic creation on provider selection, and a verified gate that work cannot start before both acceptances. |
| INT-009 | Apply the cancellation policy through the existing refund path (NOT_STARTED; dep INT-008 DONE) | **Partial / owner-blocked.** Cancellation splits are computed through the tested pure core and the cancel callable, with refund+provider+platform = collected; but the policy is unapproved (no fee charged) and any actual refund movement is disabled under D-86. Legal review of fee terms outstanding. |
| INT-010 | Extend the existing consent documents instead of adding a second store (NOT_STARTED) | **Already implemented — PRD status is stale.** `users/{uid}/consents` records carry server-pinned `contentHash` and explicit required/optional purpose lists (`compliance.ts`); `exportMyData`/`subjectExport` still reports every consent; no second consent collection was created. Outstanding: emulator evidence. |
| INT-011 | Teach the retention sweep about legal holds (NOT_STARTED) | **Partial** (same evidence as SAFETY-012). Live-dispute holds are honoured before the clock; scoped legal holds from `dataRights` and the `LEGAL_HOLDS` catalogue are not consulted by the sweep, and the 400-day vs 2,555-day conflict is unresolved in source. |
| INT-012 | Implement the data correction right (NOT_STARTED) | **Partial.** Server-complete: `requestDataCorrection` (current value read server-side), `decideDataCorrection` (operator capability, audited in the same transaction), `withdrawDataCorrection`; identity/role fields are not self-editable per the pure core. Android transport added in the continuation session (contracts, FirebaseService, repository, `DataCorrectionOutcome`); the Account-Center UI entry point is still missing, so a user still cannot reach it from the app. |
| INT-013 | Create enforcement records that gate user capabilities (NOT_STARTED) | **Already implemented — PRD status is stale.** `users/{uid}/enforcement`-style state is the single restriction source; `isRestrictedAt` is consulted by capability checks (rating submission, advance reservation, incident intake, rules); `sign_in` is never restrictable so a suspended user can appeal. Outstanding: emulator evidence. |
| INT-014 | Merge incident reporting into the existing reports path (NOT_STARTED; dep INT-013) | **Partial.** Two of three criteria hold: a CRITICAL report freezes `accept_job` (72h intake suspension) before human triage, and the reported party cannot read the report (rules: reporter/admin only). Not done: the merge itself — `reports` (triage) and `safety_incidents` (safety) remain two stores. Merging is a cross-cutting migration, not attempted as a drive-by. |
| INT-015 | Replace the admin claim boolean with a role-based operator authorization (NOT_STARTED) | **Already implemented server-side — PRD status is stale.** `check_capability_enforcement`: 47 callables gated through `authorize(actor, capability)`, 0 on the flat claim (the story's "16" is superseded by the current count). Outstanding: emulator runs and the production token inventory in GAP-006's open items. |
| INT-016 | Audit every read and write of sensitive records (NOT_STARTED; dep INT-015) | **Mostly implemented, verification pending.** `check_admin_audit_written` classifies 17 mutating (audit-writing, incl. the five named in the story), 20 disclosing and 9 read-only callables; `verifyAuditChains` runs nightly and alerts on a broken chain. Outstanding: emulator evidence that the scheduled sweep and alerts fire. |
| GAP-001 | Deploy rules, indexes and functions to a real Firebase project (NOT_STARTED; dep GAP-021) | **Blocked — infrastructure/owner.** No staging project exists in `.firebaserc` (default only), and creating/deploying one needs owner approval and credentials. Nothing was deployed. |
| GAP-002 | Worker can submit identity verification from the app (VERIFICATION_PENDING; dep GAP-003) | **Already implemented, verification pending.** `submitWorkerKyc`/`resubmitWorkerKyc` + app submission path create `worker_kyc/{uid}` server-side. The GAP-002↔GAP-003 cycle was left untouched per instructions. Outstanding: emulator/Android/device evidence. |
| GAP-003 | Admin KYC approval writes an existing document (VERIFICATION_PENDING; dep GAP-002) | **Already implemented, verification pending.** Submission creates the document approval updates; pending-verification queue callable exists. Same outstanding emulator/device evidence; cycle preserved. |
| GAP-004 | Every money-moving admin callable writes an audit record (VERIFICATION_PENDING; dep GAP-005) | **Already implemented (local), verification pending.** Guard passes: 17 mutating admin callables write audit records (the story's "seven" is superseded by the current guard count), including `refundEscrow` and SOS resolution paths. Money movement itself remains disabled under D-86. |
| GAP-005 | The admin audit guard detects every gate form (VERIFICATION_PENDING) | **Already implemented (local), verification pending.** `check_admin_audit_written` and `check_capability_enforcement` both pass in this session. Emulator/CI/staging evidence outstanding per the story's own note. |
| GAP-006 | Role-based operator authorization replaces the claim boolean (VERIFICATION_PENDING; dep GAP-005) | **Already implemented (local), verification pending.** Rules wiring is done (zero admin `allow` statements on flat `isAdmin()` per the story note); parity guards pass here. Outstanding, exactly as the story records: emulator run, Android build, and a production token inventory before deployment. |
| GAP-009 | Prohibited services policy (IN_PROGRESS; dep GAP-008 DONE) | **Already implemented (local), verification pending.** Primary control in `firestore.rules` (`prohibitedTermAppears` refusal at create) with a parity guard against `prohibitedServices.ts`, plus the `onJobContentModeration` trigger backstop. Outstanding: emulator rules evidence. |
| GAP-011 | Payment receipts (IMPLEMENTING) | **Partial / D-86-blocked for live receipts.** `paymentReceipt.ts` pure builder, immutable receipt commit on the refund-confirmation path, and a payer-scoped receipt-history callable exist locally. Receipts for *live* confirmed collections cannot be produced without the provider verification D-86 forbids enabling. |
| GAP-013 | Provider response to a review (NOT_STARTED; dep GAP-012 DONE) | **Implemented this session (local) — not complete.** Pure one-response decision, transactional `respondToReview` callable, rate policy, public-profile projection, Android contract/service/repository and parsing; 5 new tests pass; full suite 3271/3271. Compose UI added in the continuation session (`ReviewResponseDialog`, ViewModel state, own-profile wiring, strings). Still missing: Android compilation (no SDK here) and emulator/device run. PRD status unchanged. |
| GAP-015 | Dispute appeals (VERIFICATION_PENDING; dep INT-008 DONE) | **Already implemented, verification pending.** One-appeal, different-decider, original-on-record semantics in `disputeWorkflow` (31 scenarios in batch) with wired appeal callables. Emulator evidence outstanding. |
| GAP-016 | Administrative web dashboard (NOT_STARTED; dep GAP-006) | **Blocked — owner decision (D-87).** A read-only prototype (`admin-dashboard/`) exists for engineering review; there is no approved specification, access model, or named operator authorization, so it is not an operational console and was not extended into one. |
| GAP-017 | Crash and ANR telemetry (NOT_STARTED; dep GAP-023) | **Partial / blocked by GAP-023.** Crashlytics is wired (plugin + SDK; collection enabled release-only in `MainActivity`; crash-safe reporting helpers). The story also requires a privacy review approving the reporter — GAP-023 (DPIA) has not been done, so that criterion is unmet. No device crash/ANR evidence was run. |
| GAP-018 | Release signing and Play artifact (NOT_STARTED) | **Blocked — owner/infrastructure.** Needs a signing key held outside the repository and a real-device install; no key material was requested, generated or committed. |
| GAP-019 | Supervised end-to-end pilot on real devices (NOT_STARTED; deps GAP-001–003, INT-001, INT-002) | **Blocked — infrastructure.** Needs staging (GAP-001), two devices and a consented cohort. None is available; no pilot was run or inferred. |
| GAP-020 | Accessibility pass with a screen reader (NOT_STARTED) | **Blocked — infrastructure.** TalkBack completion and on-device contrast/target measurement require a device; none was run. |
| GAP-021 | MTN MoMo sandbox verification (NOT_STARTED) | **Blocked — external/owner + D-86.** Sandbox verification needs provider credentials and would exercise the collection behaviour D-86 currently forbids enabling. No provider contact was made. This also gates GAP-001. |
| GAP-022 | Escrow legal characterisation (NOT_STARTED) | **Blocked — legal.** Requires written Ugandan legal confirmation on licensing and merchant-agreement payout terms. No legal conclusion is asserted anywhere in this session's changes. |
| GAP-023 | DPIA and data-collector registration (NOT_STARTED) | **Blocked — legal/owner.** No DPIA or registration was performed; this gates GAP-017 and GAP-024. |
| GAP-024 | Published, lawyer-reviewed Terms and Privacy Notice (NOT_STARTED; dep GAP-023) | **Blocked — legal.** `docs/legal/` holds the compliance register only; no lawyer-reviewed Terms/Privacy Notice exists to publish. Server-side consent recording (version + timestamp) already exists, but that is not a substitute for the missing reviewed documents. |
| GAP-025 | Job status vocabulary and dispatchEnabled are consistent end to end (NOT_STARTED) | **Partial.** Code-side consistency holds (INT-001/002 evidence, both guards pass, and this session's INT-003 sweep reporting). The end-to-end criteria (eligible electrician contacted, plumber/mechanic excluded, duplicates prevented) are exactly what INT-004's emulator run must prove and has not yet. |
| GAP-026 | Integrate the commission module into the real price path (IN_PROGRESS) | **Partial.** The live price path calls the single D-48 calculator (`calculateWorkerDeductedQuote`), stamps `pricingPolicyVersion`, and historical jobs keep original terms. The banded `commission.ts` module remains unwired by recorded reason; substituting a different rate model needs an owner decision. Android/backend fee agreement is via the server pricing callable; no shared-vector device run was performed. |
| MSG-001 | Migrate SMS and OTP to UgaText with a provider-independent layer and offline-worker alerts (VERIFICATION_PENDING) | **Unchanged — sandbox evidence only.** Per the story's own record: READY FOR SANDBOX TESTING, NOT READY FOR PRODUCTION, zero deployments/live sends. This session sent nothing, contacted no provider, and performed no live OTP verification, per instructions. |
| FULL-001 | Canonical payment contracts (IMPLEMENTING) | **Partial / D-86-blocked.** Canonical collection-evidence contracts exist locally with fail-closed consumers (bad/legacy evidence refused). No provider API, escrow, automated verification, refund or payout behaviour was enabled or tested live. Completing acceptance needs an owner D-86 change plus emulator evidence. |
| FULL-002 | Collection initiation (NOT_STARTED; deps FULL-001, FULL-021) | **Blocked.** D-86 forbids enabling collection initiation; FULL-021 belongs to another allocation (IMPLEMENTING) and was not edited. No initiation path was added. |
| FULL-003 | Collection reservation (IMPLEMENTING; dep FULL-001) | **Partial / D-86-blocked.** Local reservation safety (reference-collision prevention, malformed-ID refusal) exists and is tested locally. Real contention/provider acceptance was not run and live collection remains disabled. |
| FULL-004 | Collection verification (NOT_STARTED; deps FULL-001, FULL-003) | **Blocked — D-86 expressly forbids automated collection verification/polling.** Nothing was implemented toward live verification. |
| FULL-005 | Atomic collection escrow application (NOT_STARTED; dep FULL-004) | **Blocked — D-86 forbids escrow/custody and money movement.** Nothing was implemented toward escrow application. |

## Cross-agent and external dependencies (not edited)

- **FULL-021** (IMPLEMENTING, another agent's allocation): gates FULL-002. Not touched.
- **REM-081, INT-008, GAP-008, GAP-012** (all DONE, outside this allocation): upstream
  dependencies of REM-082, INT-009/GAP-015, GAP-009 and GAP-013 respectively. Read-only use.
- **Owner decisions outstanding:** D-86 scope (FULL-001–005, GAP-011, GAP-021, INT-006 live
  charging); D-87 operator surface specification/access model/roster (REM-082, GAP-016);
  cancellation/commission rate approval (SAFETY-008, INT-009, GAP-026); staging project and
  deployment approval (GAP-001); signing key custody (GAP-018).
- **Legal/external:** escrow characterisation (GAP-022), DPIA/registration (GAP-023),
  lawyer-reviewed Terms/Privacy (GAP-024), statutory retention periods (SAFETY-012/INT-011),
  MTN/BoU answers (INT-006, GAP-021).
- **Infrastructure:** Firebase Emulator + Java (INT-004, GAP-025 proof, and the emulator
  criterion on most VERIFICATION_PENDING stories), Android SDK/device (INT-012 UI, GAP-013 UI
  compile, GAP-017/019/020).

## Security / privacy / safety review of this session's diff

- `respondToReview` derives the responder from `context.auth` only; the subject is read from
  the stored rating inside the transaction. A crafted client cannot respond as another provider,
  cannot overwrite an existing response, and cannot respond to a hidden review.
- The public projection surfaces a provider response only on a review its author consented to
  publish and moderation left visible, and only when the stored response is well-formed and
  does not predate the review. No new collection, field exposure, or client-writable path was
  added (`ratings` writes remain `allow write: if false` in rules; only the Admin SDK writes).
- INT-003 change is log-line accounting only; no dispatch behaviour changed (which jobs are
  contacted is untouched — refused jobs were already refused, now visibly counted).
- No secrets, credentials, phone numbers, identity documents or personal records appear in the
  diff, tests or this report. No live provider, SMS, OTP, payment or deployment action occurred.
- Known residual risks (pre-existing, not introduced here): `dataRights` legal holds and the
  `LEGAL_HOLDS` catalogue are not consulted by the retention sweep (SAFETY-012/INT-011);
  `consentLedger.ts` and `commission.ts` are tested-but-unwired modules that future readers
  must not mistake for live paths (both are recorded by `check_policy_modules_are_reachable`);
  Kotlin changes in this diff are uncompiled (no SDK in this environment).

## Continuation addendum (second session on this branch)

Same branch, same HEAD (`c2b893f…`), PRD hash unchanged
(`440322a6…39740e`, re-verified). Two further smallest-safe slices were completed:

- **GAP-013 UI completed (code-complete, uncompiled).** The missing Compose entry point now
  exists: `ReviewResponseDialog` (new file, mirroring `ReviewReportDialog`; free text bounded
  to 1,000 chars with a live count, over-length refused rather than truncated), a
  `reviewResponseState` in the ViewModel with the same generation/double-tap guards as review
  reporting, respond-on-own-profile wiring in `PublicProviderDirectoryUi` (button shown only
  on the caller's own profile and only while no response exists; an existing response is
  rendered under its review), MainScreen wiring that reloads the profile after dismissal so a
  just-posted response appears, and the string resources. Still missing: Android compilation
  and any device/emulator run (no SDK/JDK in this environment) — the story remains not DONE.
- **INT-012 Android transport added.** `requestDataCorrection` / `withdrawDataCorrection`
  contracts, `FirebaseService` wrappers and repository functions, with a `DataCorrectionOutcome`
  type that carries only the request id/due date — never a claim the record changed, since the
  server reads the current value itself and an operator decides. The Account-Center UI entry
  point is still missing; INT-012 therefore remains partial.
- **Deliberately not attempted:** INT-007 auto-creation of an agreement on provider selection.
  Quote acceptance (`quoteWorkflow.decideJobQuote`) is a pricing-snapshot transaction that
  currently *refuses* when an agreement exists; deriving the 16 agreement terms automatically
  and gating work-start on both acceptances is a money-adjacent redesign, not a safe drive-by.

Verification this session: `npm run build` exit 0; full Functions suite **3271 pass / 0 fail**
(unchanged count — this session's changes are Android-side); `check_contracts_are_called` OK
(143 contracts, 138 invoked); `check_contract_field_parity` OK (124 agree, +2 for the INT-012
callables); `check_dispatch_status_agreement` OK. Kotlin remains uncompiled (no Android SDK);
the Node guards are the executable evidence for the Android changes.

Files added/changed this session (on top of the 12 above): `ReviewResponseDialog.kt` (new),
`PublicProviderDirectoryUi.kt`, `MainScreen.kt`, `SkillsExchangeViewModel.kt`, `strings.xml`,
plus further edits to `CallableContracts.kt`, `FirebaseService.kt`,
`SkillsExchangeRepository.kt`, `SafetyOutcomes.kt`.

## Commits / PRs

None created in this session. All changes above are uncommitted working-tree changes on
branch `arena/7ef05ef3-skills-exchange` at HEAD `c2b893f…`. No PRD status was altered, and no
story above should be read as DONE: most remain honestly **VERIFICATION_PENDING /
NOT_STARTED** until the named emulator, device, legal or owner evidence exists.


## Addendum — 2027-01-02 (continuation session 3+)

### GAP-013 UI chain repair (completed)
The earlier ViewModel/MainScreen wiring was found incomplete (a duplicated fragment appended to
MainScreen's tail; the ViewModel was missing the `ReviewResponseOutcome` import, `respondToReview()`
and `resetReviewResponseState()`). Repaired with sequential single edits and grep verification.
Chain now complete: `ReviewResponseDialog` -> `PublicProviderProfileDialog` respond button (own
profile only, no existing response) -> ViewModel `respondToReview`/`resetReviewResponseState` ->
repository -> `FirebaseService.respondToReview` -> server `respondToReview` callable; dialog
dismiss reloads the public profile so a posted response renders immediately.

### INT-012 Account Center UI (completed)
`ProfileSettingsSheet` now carries a "CORRECT MY DETAILS" section: field radio list
(fullName/phoneNumber/email/district/neighborhood per the server allowlist), correct-value field
with current-value hint where locally known, explanation field, submit disabled until both are
non-blank, Requested -> withdraw button, Withdrawn/Failed states. ViewModel `DataCorrectionUiState`
sealed interface mirrors the existing review-report pattern; submits never write the record locally
(an operator decides). Sheet open resets correction state.

### REM-082 bounded SOS summary feed (completed)
- Server: new `sos` kind on `getOperatorDashboardQueue` gated on `incident.read`, fixed purpose
  `operator_dashboard:sos_queue`, audited as new sensitive-record type `admin_dashboard_sos_queue`.
  `projectDashboardSosRow` emits status/raisedAt/acknowledgedAt only - no coordinates, address,
  notes or party uids. Two equality queries (ACTIVE, ACKNOWLEDGED) merged newest-first in memory:
  no composite `sosIncidents` index exists, and a newest-first window over all incidents could hide
  a live emergency behind resolved records.
- Web prototype: "SOS incidents" module (Siren icon), `projectSosRows` re-validator (rejects any
  non-live status, positional labels - no fabricated identity), loader gated on `incident.read`,
  overview stat card, DEV-only synthetic rows. `getSosQueue` is untouched and remains the only
  precise-location surface.
- Open owner decision (D-87 roster): `INITIAL_DASHBOARD_ROLES` excludes `safety_officer`, the role
  holding `incident.read`, and the web app rejects unknown roles fail-closed. If the owner adds
  `safety_officer` as a dashboard role server-side, one label line in `access.ts` admits it.
  Until then the feed is reachable by super_admin-class accounts holding `incident.read`.

### Verification (this session)
- functions: `tsc` build exit 0; full `npm test` 3272 pass / 0 fail (+1 REM-082 projector test).
- admin-dashboard: `tsc --noEmit` exit 0; `vite build` exit 0.
- Guards PASS: capability_enforcement, admin_capability_parity, dispatch_status_agreement,
  orphaned_exports, contracts_are_called, contract_field_parity, admin_audit_written,
  firestore_rules_admin_gating.
- Still NOT run/claimed (no JDK/Android SDK/emulator/device, no Firebase CLI): Android compile,
  emulator/rules tests, device verification, live deploy. Kotlin remains pattern-matched only.
- Working tree: 24 modified files (+1018/-18) plus untracked `ReviewResponseDialog.kt` and this
  report directory. `prd.json` untouched (SHA-256 `440322a6...39740e`). No commit/PR yet.


## Addendum — 2027-01-02 (continuation session 4)

### INT-011 retention sweep legal holds (completed, unit-verified)
The nightly `applyRetentionPolicy` already derived live-dispute holds (`idsUnderActiveDispute` ->
`heldDocumentPaths`) and skipped held documents in its execution loops, but the pure planner
(`planRetentionSweep` in `retention.ts`) was hold-blind: the hold-before-clock rule existed only in
untestable glue inside `index.ts`. Now:
- `planRetentionSweep` accepts `heldPaths`/`heldIds` and checks the hold BEFORE the clock, counts
  held records as retained, and scopes by full document path so a same-id sibling in another job
  (collection-group sweep) still sweeps. `SweepDoc` gained an optional `path`.
- `index.ts` passes `heldPaths: heldIds` and per-candidate `candidate.ref.path`; the execution
  loops keep their per-path check as defence in depth for shared-id resolution.
- 4 new tests in `retention.test.mjs`: held record survives an expired period in an ANONYMISE
  category (chat), same in a PURGE category (notifications), path-scoped same-id sibling control,
  and a source pin that the scheduled sweep feeds holds into the planner.
- Deliberately NOT done: applying the declarative `LEGAL_HOLDS` statutory floors as expiry
  extensions. The `reconciliation_reports` 400-day sweep row vs 2,555-day declared payments hold
  conflict remains flagged in-code for a legal decision (SAFETY-012: no statutory period invented).
- Verification: `tsc` build exit 0; full `npm test` 3276/3276 pass (+4); guards PASS incl.
  `check_retention_targets`, `check_policy_modules_are_reachable`, `check_job_status_vocabulary_agreement`.
  Emulator verification still outstanding (no Firebase CLI/emulator in sandbox) -- INT-011 is
  code-complete and unit-proven, not emulator-proven.
- Working tree: 26 modified files (+1110/-22) plus untracked `ReviewResponseDialog.kt` and this
  report directory. `prd.json` untouched. No commit/PR yet.


### INT-005 pricing policy stamp evidence (completed, unit-verified)
Recon showed the stamp already exists under D-2026-11-24-48 naming: `pricingSnapshotJobFields`
writes `pricingPolicyVersion` (+ commission/maintenance bps, snapshot version/source) from the
worker-deducted snapshot, via both writers (`acceptJobAgreement`, `onJobPricedByQuote`). The older
REM-099 surcharge stamp (`computeStampedQuote` in pricing.ts) was deliberately removed from the live
path by D-48. What was missing was evidence at field level. Added 2 tests to
`pricingSnapshot.test.mjs`: job fields stamp `pricingPolicyVersion` equal to the pricing snapshot's
policy (and a conflicting version from a second writer is a CONFLICT), and a legacy job with no
pricing fields has no snapshot evidence and still validates (WRITE when priced; never retro-priced).

### INT audit recon (no code change; code already present, statuses stale)
Verified by source inspection + passing guards this session:
- INT-001/INT-002: dispatch vocabulary guard and job-status vocabulary agreement pass; sweep selects
  only `dispatchEnabled == true` (absent field excluded, D-2026-11-24-3 opt-in); explicit server
  toggle path exists; `matchingDispatchRunner.test.mjs` covers `dispatchEnabled: undefined`.
- INT-010: `buildConsentRecord` (compliance.ts) stamps contentHash + explicit purposes into the
  single `users/{uid}/consents` store (merge on recordConsent); `subjectExport.ts:94` exports every
  consent in exportMyData. Guards check_consent_content_hash/claims/version pass.
- INT-013: `enforcement_records` + fences + `users/{uid}/enforcement` aggregate; `isRestrictedAt`
  consulted in live paths (e.g. submit_review); no `disableUser` anywhere -- suspension is a fence,
  sign-in survives for appeal. enforcement.test.mjs / blockEnforcement.test.mjs present.
- INT-015: 47 callables gated on 23 capabilities via adminRoles.authorize; guard reports 0 on the
  flat claim (story's "16 callables" count is stale).
- INT-016: scheduled `verifyAuditChains` (index.ts:5803) verifies ledgers nightly; audit guards
  classify the named mutating callables. Guard check_admin_audit_written passes.
Remaining for these: emulator/device verification only (unavailable in sandbox).

### INT-014 deliberately not attempted
`reports` (moderation report records via buildReportRecord) and `safety_incidents` (fileIncident
with enforcement freeze) are different domains with different schemas, readers and queues. Merging
into one store is a data migration with stranded-row risk (the story's own risk note) and needs the
emulator suite to prove rules/readers -- unavailable here. The other two ACs already hold in the
safety path (CRITICAL/HIGH freeze via enforcement transaction; reporter hidden from subject).
Revisit with emulator access.

Verification: full `npm test` 3278/3278 pass (+6 this session: 4 INT-011, 2 INT-005); guards PASS
incl. platform_fee_single_source, client_server_fee_parity, consent_*, dispatch_status_agreement,
orphaned_exports, policy_modules_are_reachable, retention_targets. Tree: 27 modified files plus
untracked ReviewResponseDialog.kt + report dir. prd.json untouched; no commit/PR.


## Addendum — 2027-01-02 (continuation session 5)

### SAFETY-013 / SAFETY-014 evidence completed
Both callables were already correctly gated (`decideSafetyAppeal` on `appeal.decide`,
`decideAccountRecovery` on `recovery.decide` with separation-of-duties + ledger-recorded refusal),
but the SoD derivation (`recoveryReviewers`/`recoveryApplicant`) was trapped in `index.ts` throwing
`HttpsError`, untestable without a callable context. Extracted as pure
`extractRecoveryReviewers`/`extractRecoveryApplicant` in `accountRecovery.ts` (malformed history is
a typed refusal); `index.ts` wrappers preserve the exact failed-precondition behavior.
Tests added (+6): reviewer extraction from both persisted shapes, 8 malformed shapes refuse,
applicant field precedence, SAFETY-014 source pin (recovery.decide gate + reviewer refusal +
SELF_REVIEW ledger record), SAFETY-013 core test (safety_officer NOT_GRANTED appeal.decide /
dispute_investigator allowed, incident.investigate control) + source pin (call-site gate and the
refusal message naming the capability). GAP-009 verified complete as-is (rules primary control,
onJobContentModeration backstop marks REFUSED/invisible, moderationVerdict unit-tested,
parity guard) -- remaining proof is the rules emulator only.

### What is actually blocking the remaining IDs (blocker taxonomy)
Status snapshot of assigned IDs in prd.json (frozen by instruction; evidence tracked here):
31 NOT_STARTED, 17 VERIFICATION_PENDING, 4 IN_PROGRESS, 3 IMPLEMENTING, 2 DONE (list reconstruction
matched 57 IDs incl. unassigned SAFETY-009; assigned set is 56). Most NOT_STARTED/VERIFICATION_PENDING
IDs are code-complete + unit-proven; the blocker is verification tier or an owner decision:
1. **Sandbox toolchain absent** -- no JDK/Android SDK/Firebase CLI/emulator/device. Blocks: compiling
   the GAP-013 + INT-012 Kotlin, every rules-emulator suite, REM-082 Android desk verification, and
   the PRD's own DONE condition for SAFETY-001..012 ("callable + rules path + emulator suite").
   Hosted CI at an older SHA passed for REM-082; current HEAD has not had a hosted run.
2. **D-86 (owner decision)** -- no live money movement pending provider/regulatory answers. Blocks
   GAP-011 refund adapter (also needs authoritative MTN refund-status docs), INT-006, FULL-001..005,
   GAP-021, live SAFETY-001/GAP-026 commission wiring.
3. **D-87 (operator surface)** -- no approved spec, access roster or named operators. Blocks REM-082
   desk sign-off and operator provisioning for SAFETY-013/014 (code done; provisioning is an owner act).
4. **Legal reviews pending** -- statutory retention periods are labelled placeholders (SAFETY-012);
   the reconciliation_reports 400d-vs-2555d conflict needs a legal call; DPIA gates GAP-017/023;
   GAP-022/023/024 are legal-blocked. Stories forbid inventing these periods.
5. **Keys/devices/accounts** -- GAP-018/019/020.
6. **Owner product/migration decisions** -- INT-007 auto-agreement creation (money-adjacent redesign,
   quote acceptance refuses when an agreement exists), INT-014 reports/safety_incidents merge
   (stranded-row migration risk, needs emulator).
7. **Process constraints** -- prd.json must not be edited (statuses stay stale by design; this report
   is the evidence record); GAP-002<->GAP-003 mutual cycle preserved by instruction; FULL-021
   (other allocation) gates FULL-002.
8. **Evidence standard** -- PRD DONE requires executed emulator/device/hosted evidence at current
   HEAD. Locally reachable ceiling is "code-complete + unit-proven", now reached for most IDs.

Verification: full `npm test` 3284/3284 pass (+6); guards PASS (capability_enforcement,
admin_capability_parity, admin_audit_written, orphaned_exports, contracts_are_called,
contract_field_parity, firestore_rules_admin_gating, policy_modules_are_reachable).
Unblocks, owner-side: hosted CI or JDK/SDK/emulator access; D-86 provider decision; D-87 roster
signature; legal review commission; device/key provisioning.
