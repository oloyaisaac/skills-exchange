# Trust, Safety, Privacy and Payments — Gap Matrix

**Date:** 2026-11-24 (source audit and local Functions checks refreshed; no Emulator or production acceptance implied)
**Branch:** `arena/15535ed2-skills-exchange`

> **Historical post-merge snapshot retained, not current verification:** at the earlier post-merge
> review, the reconciled tree had `tsc` 0 errors and `node --test` **1479/1479 passing** across
> `functions/test/` (1387 pure-core + 92 callable). That count describes the earlier tree.
>
> **Earlier continuation checkpoint (2026-11-24; retained):** Functions TypeScript build and lint passed;
> `npm --prefix functions test` passed **3124/3124** (2,424 pure-core + 700 callables), including the
> focused incident-intake callable tests **2/2**. That checkpoint measured pure-core coverage
> **95.40 / 90.19 / 94.95**, callables **60.09 / 69.24 / 65.82**, and whole-codebase
> **82.49 / 85.44 / 88.49** (line / branch / function). These are local Node and FakeFirestore results,
> not Firestore Emulator or production evidence.
>
> **Prior Requirement 48 follow-up verification (preserved; before activation enforcement):** Functions TypeScript build and lint passed;
> `npm --prefix functions test` passed **3138/3138**; and `npm --prefix functions run test:coverage` passed
> its 90/80/90 floor with `lib/**/*.js` coverage at **95.40 / 90.19 / 94.95** (line / branch / function).
> `npm run guard` passed **95 assertions**. The suite covers authenticated self-restriction discovery, the
> aligned `appeal.decide` queue/decision gate, and active/expired `accept_job` enforcement cases. These are
> local Node/FakeFirestore and static-check results. No Firestore Emulator or Android build was run; the
> available environment has no Java or Gradle executable. This is not production or field verification.
>
> **Prior enforcement/capability follow-up (2026-11-24; before strict persisted-record validation):** Functions build and lint passed;
> `npm --prefix functions test` passed **3144/3144** (2,427 pure-core + 717 callable tests), and the pure-core
> coverage gate passed at **95.40 / 90.19 / 94.96** (line / branch / function). `acceptDispatch`, the shared
> worker-eligibility check used by `submitJobQuote` and the acceptance branch of `decideJobQuote`, and
> `setWorkerActivationStatus(activate=true)` read top-level `enforcement_records` inside their transactions
> and refuse an active or malformed `accept_job` restriction. Quote submission/acceptance tests cover active,
> expired, malformed and unavailable enforcement lookups; an active record added after proposal submission
> blocks assignment without pricing or decision writes. Expiry/appeal lift permits only a later explicit,
> authorized activation; it does not restore `providers.isActivated` itself. `isRestrictedAt` now treats
> malformed matching records as restricted. `SAFETY_APPEAL_DECIDE` and `RECOVERY_DECIDE` audit rows record a
> validated `capability` field (`appeal.decide` / `recovery.decide`); the recovery denial regression also verifies a
> `support_officer` refusal is appended to the hash-chained access ledger without mutating the request.
> The focused activation/appeal/quote callables passed **44/44** after the final regression edits;
> dispatch current-eligibility passed **22/22**, and recovery separation separately passed **19/19**.
> CI-integrity (95 assertions), workflow,
> registration, capability, admin-audit, KYC-vocabulary and coverage-document checks passed. Evidence remains
> local Node/FakeFirestore plus static checks; no Firestore Emulator, Android, deployment, production or field
> acceptance is claimed. No PRD/ADMIN50 status changed.
>
> **Prior enforcement-fence source audit (2026-11-24; preserved before canonical aggregate follow-up):** `isRestrictedAt` rejects matching records with malformed identity, action, interval, or action-inconsistent revocation sets before expiry can grant capability; only a record with a non-empty `liftedByAppeal` may carry an empty revocation list, and `decideSafetyAppeal` validates the appeal/record link before writing that lift. Appeal submission, decision, and queue projection validate record/subject linkage and finite, ordered timestamps; Firestore document IDs override persisted `enforcementRef`/`appealRef` values in safety readers. The shared per-UID `enforcement_fences/{uid}` document is coordination metadata, not another restriction source. `setWorkerActivationStatus(true)`, `acceptDispatch`, and the shared `quoteWorkflow` eligibility path (quote submission and quote acceptance) read it in the transaction that makes the eligibility decision. Restriction writers advance it atomically with their state change: `reportIncident` creates the enforcement record and deactivates an already-active provider in one transaction; OVERTURNED/REDUCED appeal decisions update the linked enforcement expiry and fence together; ordinary admin suspension and `resolveDispute`'s `WORKER_SUSPENDED` path CAS-write the provider state and fence in one batch. Account deletion purges the coordination marker, and activation separately reads `account_deletion_locks/{uid}` and refuses both PURGING and PURGED locks. `incidentReporting.isFrozenForSafety` is a pure helper with no callable Firestore-read path. Firestore client access to fences is denied. The two flag-only admin/dispute suspension paths still do not create an `enforcement_records` decision/appeal reference; the fence closes the race but does not decide the owner-sensitive reactivation/override policy. Local regression coverage includes incident-vs-activation, quote submission/acceptance, dispatch acceptance, ordinary/dispute suspension, appeal lift, and deletion-lock races. Functions build and lint passed; the 11-file targeted suite passed **200/200**; the coverage-gated pure-core suite passed **2,432/2,432** at **95.34 / 90.14 / 94.98**; the coverage reporter measured **723** callables at **60.61 / 69.62 / 66.54** for `index.js` and **3,155** whole-tree tests at **82.59 / 85.38 / 88.56** (line / branch / function). `report_coverage_transparency.mjs --check-docs` passed for five documents. These are local Node/FakeFirestore and static checks, not real Firestore transaction or Rules evidence. The Firestore Rules Emulator, Android/device, provider, production, legal, and field acceptance have not run; no PRD/Admin50 status changed.
>
> **Prior canonical aggregate / payout follow-up (2026-11-24; local evidence; before the latest appeal-policy hardening):** the canonical
> `users/{uid}/enforcement/current` aggregate now drives fail-closed `receive_payout` checks for escrow
> release, wallet cashout, and material advances. Payout and advance reservation transactions reread the
> recipient projection atomically; the disbursement core checks before credentials/reservation and again
> after reservation, avoiding the provider request and retaining a reconciliation record if eligibility
> is lost. Focused payout checks passed **66/66**; Functions build, lint, full tests **3,173/3,173**,
> pure-core coverage gate (**2,445** tests at **95.29 / 89.95 / 95.02**), coverage-document check,
> suite-count and test-registration guards, and `git diff --check` passed. Firestore Rules (current configured
> target **245 total / 232 executable**) and handler Emulator checks were not run locally because Java is
> unavailable; CI pins were updated. `OUTBOUND_PAYOUTS_ENABLED` remains `false`; no provider request, migration, deployment, live
> money movement, or PRD/Admin50 status change occurred. The incident-reporting safety helper still has no
> callable Firestore-read wiring.
>
> **Latest appeal/enforcement follow-up (2026-11-24; local evidence):** the pure helper now accepts a
> `REDUCED` outcome only for timed RESTRICTION/SUSPENSION records with an explicit finite replacement
> expiry strictly after both issue and decision time and strictly before the original expiry. The production
> `decideSafetyAppeal` callable rejects `REDUCED` with `failed-precondition` before any appeal-outcome,
> enforcement-history, aggregate, fence or decision-audit mutation; no approved reduced-expiry policy/input exists, and `decidedAt` is not
> treated as the replacement deadline. The operator queue UI no longer offers `REDUCED`; its existing
> label remains for rendering a historical persisted outcome. `OVERTURNED` clears only its linked decision's
> revocations and rebuilds the aggregate; `UPHELD` leaves restriction state untouched. Focused appeal/enforcement tests
> passed 63/63; full Functions tests passed 3,176/3,176 (2,447 pure-core + 729 callable); the pure-core
> coverage gate passed at 95.29/89.97/95.02 (line/branch/function). Suite-count, test-registration,
> Admin50, coverage-document and diff checks passed. No Emulator, Android, production or field acceptance is
> claimed; no PRD/Admin50 status changed.
>
> **Unresolved suspension path, not changed:** `resolveDispute(WORKER_SUSPENDED)` writes
> `providers/{uid}.isActivated=false`, advances the enforcement fence and records `WORKER_SUSPEND`, but does
> not create an enforcement-history record or rebuild `users/{uid}/enforcement/current`. Existing local
> FakeFirestore tests verify provider/fence/audit behavior; the handler Emulator cases are present but were
> not locally executed. No duration, capability set, appeal linkage or reactivation override has been selected
> for this suspension shape. The consolidated safety owner questions for this review are: (1) approve a
> reduced-appeal expiry rule/input or keep `REDUCED` unavailable; (2) decide whether dispute/ordinary admin
> flag suspensions must become canonical enforcement records and, if so, specify action, capabilities,
> duration/expiry, appeal route and reactivation authority; and (3) confirm whether the existing 72-hour
> incident freeze and 28-day appeal window are approved. No policy mapping was invented.
>
> **Bounded canonical-state reconciliation and writer/fence inventory (2026-11-24; local evidence):** `functions/src/enforcementReconciliation.ts` is not exported as a callable or trigger; the only operational entry point is `scripts/reconcile_enforcement_states.mjs`. The wrapper requires a `demo-*` project and loopback Firestore Emulator host for both modes, defaults to dry-run, and writes only with explicit `--apply`. It enumerates stable user-document-ID pages (default 50, maximum 100), paginates indexed enforcement, audit, and party-keyed dispute queries, caps each query at 1,000 rows plus an overflow sentinel, and returns a resumable cursor that remains before the first failed UID. A successful apply changes only the current aggregate and its coordination fence; it never writes history. It flags legacy user/provider hold markers, unresolved incident deactivation markers, unlinked `WORKER_SUSPEND` audits, reporter-keyed legacy `DISPUTE_RESOLVE` audits (`after.suspendedWorker`), and dispute decisions in `resolutionType`, `decisionRecord.resolutionType`, or `appeal.originalDecision.resolutionType` across `reportedUserId`/`respondentUid` keys. An incident-generated `WORKER_SUSPEND` is correlated only when the audit's `after.suspendedByIncident` matches the exact retained record's `sourceIncidentId`, `evidenceRef`, `SAFETY-{incidentId}` document ID, target UID, `SUSPENSION` action, and `system:safety-intake` actor; any provider `suspendedAt` marker must match that record's `issuedAt`. This permits projection from an already-canonical incident decision, but does not approve ordinary admin/dispute suspensions or create policy from audit labels. The commit transaction repeats the same bounded, marker-only audit/dispute queries so a newly committed legacy decision forces a fresh UID scan instead of racing an empty projection into place. Unlinked/ambiguous legacy holds, unresolved inactive-provider deactivation, malformed/capped source history, malformed current state, deletion locks, and rebuilds that remove or shorten a restriction are skipped as `NEEDS_REVIEW`; no audit/dispute prose, notes, evidence narrative, or appeal grounds are loaded.
>
> **State writers and concurrency fences:** `initializeUserEnforcementState` is the new-user initializer; it reads the user's retained records and deletion lock before creating a missing projection. `reportIncident` writes the canonical suspension record, rebuilt aggregate, fence, and any active-provider deactivation in one transaction. `decideSafetyAppeal` mutates the aggregate and fence only for `OVERTURNED`, together with the linked appeal/record and operator audit; `UPHELD` leaves the restriction untouched, and production `REDUCED` is rejected before mutation. Ordinary `setWorkerActivationStatus(false)` and `resolveDispute(WORKER_SUSPENDED)` still write provider deactivation plus fence atomically and audit afterward, but deliberately have no canonical decision/appeal mapping; those unresolved cases are not synthesized by the reconciler. Fenced eligibility transactions are `setWorkerActivationStatus(true)`, `acceptDispatch`, shared quote submission/acceptance in `quoteWorkflow`, `submitRating`, and public-provider contact-message append. Payout/advance reservation paths also re-read the canonical aggregate inside their money reservation transactions. Account deletion publishes a deletion lock and purges the internal fence; reconciliation checks the lock both while inspecting and at commit.
>
> The client create/update rules now protect `suspended`, `isSuspended`, and `isRestricted`, and `saveUserIdentity` uses merge semantics so profile sync cannot erase server-owned fields. Direct `job_quotes` creation now independently requires strict provider activation, the canonical `accept_job` state, current approved KYC, and all six legacy hold aliases (`suspended`, `isSuspended`, `isRestricted` on both user and provider rows) to be false or absent; targeted Rules tests cover each hold and the active control. This follow-up specifically covers the legacy dispute writer that keyed `DISPUTE_RESOLVE` by `reportedBy` while storing the suspended worker only in `after.suspendedWorker`; it now scans that indexed marker and the dispute's direct/appeal-original decision fields without loading notes, evidence narratives, or appeal grounds. Review of ordinary `WORKER_SUSPEND` audits concluded they must not all be treated as uncanonical: only an exact canonical safety-incident link is correlated; ordinary admin/dispute or otherwise unlinked rows still require review. The tests cover both the exact link and a mismatched actor marker, and a lifted WARNING is not accepted as an explanation for provider deactivation. Local verification: reconciliation tests **26/26**, full Functions tests **3,202/3,202**, a focused eligibility/appeal/enforcement/quote run **127/127**, and pure-core coverage **2,473/2,473** at **95.21 / 89.72 / 95.09** (line / branch / function); coverage transparency measured whole-tree **83.20 / 84.91 / 88.96** and callable `index.js` **61.40 / 69.03 / 67.52** (line / branch / function). Build/lint, suite-count, continuous-register, Rules-field-parity and moderation checks passed. These are local Node/FakeFirestore or static results. The wrapper's safety guards were exercised without contacting an Emulator. Rules Emulator and Android execution remain unavailable because Java/Firebase CLI/Android tooling is missing; no Emulator or live reconciliation was run, and no PRD/story status changed.
>
> **Canonical and legacy dispatch-eligibility follow-up (2026-11-24; local Node/FakeFirestore evidence):** matching discovery hydrates canonical KYC, corresponding user hold rows, and each worker’s `users/{uid}/enforcement/current` projection in bounded batches. A current `accept_job` restriction, missing/malformed projection, or unreadable enforcement lookup excludes the candidate; an expired restriction follows the shared `isRestrictedAt` policy and no longer blocks. The three retained legacy markers (`suspended`, `isSuspended`, `isRestricted`) on provider and user documents remain a separate fail-closed guard: only absent or literal `false` is clear, and no canonical decision is synthesized from a legacy value. The final `dispatchContactAllowed` transaction rereads canonical state and both marker-bearing rows alongside job, KYC, attempt and contact-preference inputs, before push, immediate SMS, or delayed SMS; a concurrent canonical write invalidates the read and forces a transaction retry. `acceptDispatch` retains its separate canonical assignment gate. D-2026-11-24-88 limits this decision to scored dispatch discovery and final opportunity contact; no policy was extended to the public directory, saved workers, referrals, or district SMS. Canonical discovery/final contact regressions and the preceding legacy checks are covered by the focused 105/105 dispatch FakeFirestore run; full Functions tests pass **3,234/3,234**. Build, lint, and the pure-core coverage gate pass (**2,492** tests; **95.28 / 89.87 / 95.11** line / branch / function). No Rules/handler Emulator, Android/device, or production evidence is claimed. The separate `onJobCreated` district SMS remains default-off, district-only, consent-gated and outside this decision; client-created jobs normally lack create-time consent and scored dispatch has a separate fallback.
>
> **Incident-intake failure/recovery review (2026-11-24; source and FakeFirestore only):** `reportIncident` commits the canonical enforcement record/projection/fence and any existing-provider deactivation first, then writes the suspension audit, incident row, and critical alert separately. A suspension-audit failure is caught, after which incident/page writes proceed and the callable returns an error naming the incident; incident-row failure can leave the freeze/audit without a report or page, while critical-page failure can leave the report/freeze without an alert. Those latter failures return without a durable recovery/outbox handle; every client retry gets a new server-generated incident ID and can create another intake. Existing callable coverage proves the audit-failure branch only. No idempotent recovery behavior, actual Firestore failure semantics, or Emulator behavior is established; recovery remains unresolved and no policy/status was changed.
+>
+> Other source observations, with no inferred common policy: the public directory uses current explicit profile publication, approved KYC, strict activation, and `provider.isSuspended !== true`, but not the canonical aggregate/user holds; `toggleSavedWorker` uses approved KYC and denies `provider.isSuspended === true` or `isActivated === false`, while missing activation does not satisfy that denial and neither canonical/user-level holds nor the other provider hold aliases are checked. `getSavedWorkers` returns stored rows, marks `availableNow` only when `isActivated === true && isAvailable !== false`, and does not consult the aggregate. Referral attribution checks `users/{referrer}.isSuspended !== true` but not activation/canonical state; rewards remain disabled, so attribution is not payout evidence. No reader-policy change was made.
+>
+> **Escrow mirror source trace:** `JobSyncPolicy` withholds `RELEASED_TO_WORKER`, refund terminals and `CANCELLED`, but does not withhold `FUNDS_LOCKED_IN_ESCROW`; the merge-based full job mirror includes the local escrow field. The visible `EscrowAndProofSheet` calls `updateEscrowStatus` for `CASH_SETTLEMENT_ACKNOWLEDGED`, `WORK_IN_PROGRESS` and `PROOF_SUBMITTED`, not for `FUNDS_LOCKED_IN_ESCROW`; the server's `confirmationSuccess` path writes the funded state. The Rules predicate permits an unchanged escrow value and actor-specific nonterminal transitions, not a client transition into the funded state. Static review therefore found no client path that originates this state, but a stale/forged mirror changing it should be denied by the rules. No Emulator/device test was run, so this is not runtime validation or a bypass finding.
+>
+> **Dispute-created suspension remains owner-policy unresolved:** `resolveDispute(WORKER_SUSPENDED)` stores the dispute decision, sets the reported worker's `providers.isActivated` false and advances the shared enforcement fence, then records `WORKER_SUSPEND`; it does not create/update `enforcement_records` or `users/{uid}/enforcement/current`. The fence orders that flag mutation with activation, but selects no duration, capabilities, appeal path or reactivation authority. The readback on the system's source history and ambiguity reconciliation remains review-only; no reconciler was run. No source or policy changes were made in this follow-up, no production/Emulator/Android evidence was added, and Kampala remains **NO-GO**.
+>
+> **Earlier guard snapshot retained:** this section previously recorded 149 of 150 guards and a
> pure-core coverage measurement of **97.75 / 90.50 / 97.64**. Those values describe an earlier tree,
> not the current suite. The current `scripts/*.mjs` glob contains 154 files; the tree-derived expected
> guard tally is **153 of 154**, with `check_lint_report.mjs` the documented JDK-dependent exception.
> That tally is not a claim that every script was rerun in this continuation. Earlier in this review,
> `npm run guard` passed 95 assertions, `npm run guard:workflow` parsed 3 workflows, the Admin50
> register checker passed, and focused traceability/document/story/trust checks passed.
> (`scripts/check_doc_guard_count.mjs` derives the expected denominator from the script glob and keeps
> the one documented toolchain exception explicit; it is a count check, not evidence that all scripts
> executed.)
> **Current profile-deletion / legacy-hold follow-up (2026-11-24; source and static checks only):** the direct unverified-profile delete rule now also requires no server account-erasure lock and no user-document `suspended`, `isSuspended`, or `isRestricted` marker other than absent/literal `false`. This closes the client delete/recreate route that could otherwise erase a user-only legacy hold while its owner-policy mapping remains unresolved. `deleteMyAccount` is separate Admin-SDK erasure: source review shows it removes the profile, canonical enforcement subcollection and coordination fence, retains top-level enforcement history, and leaves a `PURGED` deletion-lock tombstone on successful cleanup; create/update Rules refuse the locked UID. `initializeUserEnforcementState` returns for a valid surviving projection and otherwise checks current user/provider legacy holds and the deletion lock before creating an empty projection. A new Rules test covers each true hold, a malformed marker, the active deletion lock, and the clear false control; the static identity guard and Rules parity/scope/test-coverage/suite-count checks pass. The Rules suite now declares **246** cases (**233** default-executable + **13** gated Storage), but Java/Firebase CLI are absent, so the Emulator assertions were not run. The full `JobSyncPolicyTest.kt` was reviewed: it source-checks merge-based identity sync and exclusion of legacy hold fields; no Android/JVM run occurred. No canonical mapping, capability set, expiry, appeal, reactivation, PRD status, or reconciliation action changed. `EXEC-169` remains `OWNER_DECISION_REQUIRED`; Kampala remains NO-GO.

> **Prior refund-effect binding follow-up (2026-11-24; local Node/FakeFirestore only; before the payout-evidence follow-up below):** the independent `applyRefundEscrowEffect` boundary now rejects a missing, non-string, empty, untrimmed, or slash-containing persisted `jobId` before constructing a Firestore path. This prevents false/zero from silently skipping the confirmed-refund effect and `true` from being coerced to `jobs/true`; regressions verify no unrelated job is changed. The focused refund reader set passed **45/45**, full Functions **3,258/3,258**, callables **763/763**, build/lint, and coverage checks (**2,495** pure-core tests at **95.35/89.92/95.20**; whole codebase **83.70/84.95/88.88** line/branch/function). This remains local evidence only: the provider-status/refund gates remain false, the scheduled payment reconciler remains inert, and no provider API, Emulator, real record, or money movement occurred. Malformed bindings still require human resolution because no trustworthy target job can be inferred. D-2026-11-24-86 and the unresolved D-48/D-51 policy questions remain unchanged; no PRD status changed and Kampala remains NO-GO.

> **Current payout-success evidence follow-up (2026-11-24; local pure-core evidence only):** `decidePayoutStatus` previously treated absent provider amount/currency as acceptable when the status label was `SUCCESSFUL`; the adapter also dropped numeric-string amounts, which made amount evidence appear absent. The success decision now requires a valid stored positive safe-integer UGX amount, an explicit matching provider currency and amount, and refuses malformed/coercible amounts to `NEEDS_RECONCILIATION`; exact whole-UGX decimal strings are parsed without rounding. Four focused regressions cover incomplete evidence, malformed amounts, exact amount/currency comparisons, and malformed stored values. Red-baseline reproduction confirmed missing fields returned `PAYOUT_SUCCESSFUL`; the corrected tests pass. `OUTBOUND_PAYOUTS_ENABLED`, provider-status queries and collection/refund gates remain false. Full Functions **3,262/3,262**, callables **763/763**, pure-core coverage **2,499 at 95.36/89.96/95.20**, and whole-codebase coverage **83.71/84.99/88.88** passed locally. No provider query, Emulator, deployment, payout or money movement occurred; no PRD status changed and Kampala remains NO-GO.

**Scope of this pass:** Phases 1–8 of the brief, limited to work that can be executed and observed in
this environment. See §0 for why that limit exists and what it excludes.

This document answers one question per capability: **what is actually true right now?** It is written
to be useful to a reader who will not run anything, so every "implemented" claim carries a test count
that a reader can reproduce with one command, and every "not implemented" claim names the reason.

---

## 0. What this environment can and cannot prove

| Constraint | Consequence | How it is recorded |
|---|---|---|
| No Java runtime (`java: command not found`) | 113 Kotlin files cannot be compiled; no Android UI can be built, run or screenshot-tested | Every Android item is **BLOCKED**, never "done" |
| No local Firestore emulator (needs Java) | This branch changes Firestore enforcement gates and other Rules behavior; the Rules change was not executed locally | The configured CI rules job pins 246 cases (233 executable, 13 gated Storage); only its PR check can validate these edits against the Emulator |
| No Firebase project / service account | No callable can be deployed or invoked end to end; nothing here has ever run against a real backend | Integration items are **UNWIRED**, not done |
| No MTN MoMo sandbox credentials | No collection, payout or refund can be exercised; no real money is moved anywhere in this work | Payments integration is **BLOCKED** |

**The rule applied throughout:** a module with executed tests is *proven logic*; it is not a *feature*.
A feature needs a caller, an authorization path, and a rules assertion. This pass produces the first;
it does not pretend to produce the second. That distinction is the single most important thing in this
document.

---

## 1. Summary table

| # | Capability | Status | Where | Tests (executed) |
|---|---|---|---|---|
| 1 | Commission / platform fee policy | **IMPLEMENTED, UNWIRED** | `functions/src/commission.ts` | 24 |
| 1a | Shared fee calculator (one rounding rule for four call sites) | **WIRED** (`pricing.ts`, `feeLedger.ts`, `momoCollection.ts`, `workerDeductedQuote.ts` all call it) | `functions/src/platformFee.ts` | 7 |
| 2 | Administrative role matrix, least privilege | **WIRED** (`requireCapability` gates 47 callable surfaces; 0 on the flat claim, pinned by `check_capability_enforcement.mjs`) | `functions/src/adminRoles.ts` -> `requireCapability` in `index.ts` | 35 |
| 3 | Enforcement, suspension, appeals | **PARTLY WIRED** (server-maintained `users/{uid}/enforcement/current` aggregate backs fail-closed checks: Rules gate `post_job`, `accept_job`, and direct chat writes; callable/payout paths gate `accept_job`, `send_message`, `submit_review`, and `receive_payout`. A bounded, dry-run-first reconciliation wrapper is restricted to a loopback `demo-*` Firestore Emulator; ambiguous legacy holds, incomplete history, and any less-restrictive rebuild require review. Historical event records remain top-level; the safety freeze helper has no callable Firestore-read path, flag-only suspensions lack linked enforcement records, and Emulator verification is outstanding.) | `functions/src/enforcement.ts`, `functions/src/enforcementReconciliation.ts`, `scripts/reconcile_enforcement_states.mjs`, `functions/src/index.ts`, `firestore.rules` | 51 enforcement + 19 reconciliation pure-core tests; cross-cutting coverage in callable/Rules suites |
| 4 | Consent ledger, versioned legal documents | **IMPLEMENTED, UNWIRED** | `functions/src/consentLedger.ts` | 19 |
| 5 | Versioned job agreement and amendments | **WIRED** | `functions/src/jobAgreement.ts` | 21 |
| 6 | Location privacy and public provider card | **WIRED** (`getWorkerWhereabouts`) | `functions/src/locationPrivacy.ts` | 26 |

**Row 2, measured rather than asserted.** This table said "WIRED" while almost none of it was, and a
reader would have taken the word to mean administrators are held to their roles. The history below is
kept because the mistakes are the useful part — each one was a plausible choice that would have been
wrong. What is true on 2026-11-24, measured:

- `requireCapability` exists and works, and it is now enforced at **47** callable gates, for **23** of the
  28 declared capabilities (`announcement.publish`, `appeal.decide`, `audit.read`, `audit.reconcile`,
  `bug.triage`, `dispute.decide`, `dispute.read`, `incident.investigate`, `incident.read`,
  `kyc.document.read`, `payment.read`, `payment.refund`, `platform.maintenance`, `privacy.request.read`, `recovery.decide`,
  `recovery.review`, `review.moderate`, `role.assign`, `support.ticket.manage`, `user.read`,
  `user.suspend`, `verification.licence`, `verification.review`).
  `appeal.decide` joined the list in SAFETY-013: `decideSafetyAppeal` had been gating on
  `incident.investigate`, which let a `safety_officer` decide an appeal the matrix reserves to a
  `dispute_investigator`.
- `recovery.decide` joined in SAFETY-014, which ADDED the missing writer `decideAccountRecovery`.
  `recovery.review` had a reader and no decider, so the capability the matrix reserves to
  `safety_officer` was enforced nowhere and the two-person recovery rule described in §2.3 lived only
  in prose. **0** admin callables still authorise on the flat
  `admin: true` claim: every administrative callable now names the capability it needs.
- Five party-scoped reads — `getRefundStatus`, `readRefundStatus`, `readJobRefundStatus`,
  `getMyPaymentReceipt`, and `getSosDispatchStatus` — preserve ordinary requester, job-owner, payer,
  reporter, or assigned-provider access without an admin role. Their separate administrative alternatives
  use `adminCan`, which performs `checkAdminCaller` (including Firebase's signed second-factor check)
  before applying the required role capability. Those are not admin-only surfaces, and an earlier count
  wrongly treated party reads as un-gated admin callables. Gating the whole callable would lock people out
  of their own refund, receipt, or SOS status.
- There was **no callable that assigns roles at all** — `canChangeRoles`, which encodes
  "no self-edit, only a super_admin confers super_admin", was tested and called by nothing. Roles
  could only be created by hand in the Firebase console, with no audit row.

REM-092 closed the second bullet: `assignAdminRole` is gated on `role.assign`, enforces the tested
policy, and audits before it writes. REM-093 closed the first bullet for the emergency surface, which
was the worst place to leave it open: `getSosQueue`, `getSafetyMetrics`, `acknowledgeSos` and
`resolveSosIncident` were reachable by any holder of the flat claim — including a
`payment_administrator`, whose role has no incident capability at all — and the queue returns the
precise GPS of a person who has just pressed SOS. All four now require the capability the grant matrix
already named (`incident.read` to look, `incident.investigate` to act), and
`test/callables/incidentCapability.test.mjs` fails if that gate is removed while a `safety_officer`
and a pre-migration `admin: true` token still work.

REM-094 took `setWorkerActivationStatus`, which is two powers in one callable and therefore needed two
capabilities rather than one: `activate: true` is an approval (`verification.review`), `activate: false`
is a safety hold (`user.suspend`). Gating both on `verification.review` would have handed the
verification officer — who approves documents and has no safety role — the power to suspend anyone,
which is a widening of their authority dressed as a hardening; gating both on `user.suspend` would have
stopped the officer who vets a worker from ever admitting one.

REM-096 closed the verification, safety-desk, dispute and moderation surfaces: `reviewWorkerApplication`,
`getPendingVerificationQueue`, `reviewGuarantorSubmission` and `getGuarantorSubmission` on
`verification.review`; `getReportsQueue` on `incident.read` and `resolveReport` on
`incident.investigate` (the same read/act split as the SOS desk); `getDisputesQueue` on `dispute.read`;
`decideReviewReport` on `review.moderate`. It also found `getSmsMessagingOverview` was not admin-only at
all: it wrote `await checkAdminCaller(context);` and discarded the result, so an ANONYMOUS caller
received platform SMS spend, the provider wallet's health and the delivery funnel. `checkAdminCaller`
returns a refusal rather than throwing, and only this callable ignored the return value.

FULL-038 adds `getPendingWorkerTrainingReviews` and `reviewWorkerTraining` under `verification.review`.
The queue returns only the worker UID, request timestamp and normalized status, not training evidence or
free-text review material. A reviewer can request changes, but cannot certify completion until a trusted
course-and-attendance source exists; the decision audit is written in the same transaction as the state
change.

REM-097 closed the last three, the reconciliation callables, and the exercise found a gap in the grant
matrix itself: there was no capability meaning "may **write** audit evidence". `audit.read` could not be
it — `read_only_auditor` holds that capability, and its definition in this very file is "can read audit
evidence and do nothing else", so `audit.read` would have given the read-only auditor the power to sign
off a broken audit chain. The alternatives were `role.assign` (reserved to `super_admin`, but named for a
different act, which would have told a future reader that reconciling a broken chain is a role change) or
leaving the three on the flat claim. Added `audit.reconcile` for the write, held by `super_admin` alone,
which matches how consequential the act is: a reconciliation marker is the durable record that says a
failed audit write was examined and resolved.

**What is NOT closed by any of this**, and is why the row's evidence column still points at
`adminRoles.ts` rather than at a deployment: no deployed administrator has been migrated onto scoped
`adminRoles` claims. A token carrying `admin: true` and no role list resolves to `LEGACY_ADMIN_ROLES` —
every capability — so the matrix's narrower grants only bind once claims are actually scoped. That is an
operator rollout (create a `super_admin`, assign roles, revoke the blanket claim), not a code change, and
it is listed in §3. Claiming the row is fully closed without it would repeat the original error in the
opposite direction.

These numbers are not prose. `scripts/check_capability_enforcement.mjs` measures the file, pins the
callable-to-capability pairing, and refuses the build if the sets here and in the code disagree —
including the count of callables still on the flat claim.
| 7 | Dispute lifecycle and settlement freeze | **WIRED** (`settlementPermitted` gates `resolveDispute`) | `functions/src/disputeWorkflow.ts` | 39 |
| 8 | Cancellation, cases A-G | **WIRED** (`cancelJob`) | `functions/src/cancellation.ts` | 22 |
| 9 | Retention by category and legal holds | **WIRED** (`deletionPermitted` gates `deleteMyAccount`; retention holds in `index.ts`) | `functions/src/dataRights.ts` | 18 |
| 10 | Safety incident reporting and SLA | **WIRED** (`fileIncident`) | `functions/src/incidentReporting.ts` | 21 |
| 11 | Review moderation and reputation repair | **WIRED** (`fileReviewReport`, `decideReport`, `recomputeAggregate`) | `functions/src/reviewModeration.ts` | 19 |
| 12 | Sensitive-access audit (hash-chained) | **WIRED** (`recordSensitiveRead`) | `functions/src/sensitiveAccess.ts` | 24 |
| — | **Total new pure-core tests** (every row above that names a core) | | | **301** |
| 13 | Matching / eligibility / dispatch | **ALREADY IMPLEMENTED** (pre-existing) | `functions/src/matching/` | 204 (pre-existing) |
| 14 | Callables that invoke the new cores | **NOT STARTED** | `functions/src/index.ts` | 0 |
| 15 | Authorization rules for the new collections | **BLOCKED** (no emulator) | `firestore.rules` | 0 |
| 16 | Android screens for any of this | **BLOCKED** (no JDK) | `app/` | 0 |
| 17 | Payments / MoMo integration | **BLOCKED** (no sandbox) | `functions/src/momo*.ts` | 0 live |
| 18 | Admin web dashboard (§16 of the brief) | **NOT STARTED** | — | 0 |
| 19 | Ugandan legal compliance sign-off | **BLOCKED** (needs a lawyer) | `docs/legal/UGANDA_COMPLIANCE_REGISTER.md` | n/a |

Reproduce: `node --test functions/test/*.test.mjs` → **944 passed, 0 failed** (681 pre-existing + 263 new).

---

## 2. Per-capability detail

### 2.1 Commission policy — `commission.ts`

**Before:** the platform fee was the literal `0.1` in the fee path. There was no way to change a rate,
no record of which rate applied to an old job, and no way to express a different rate for a category.

**Now:** a `CommissionPolicy` carries a version, and the rate is resolved by ordered bands that must be
gapless, non-overlapping and bounded by 10 000 bps. A policy that is internally incoherent is
**refused**, never clamped — clamping a malformed 120 % rate to 100 % would silently charge a fee the
business never approved. A 10 % policy reproduces the legacy behaviour exactly, which is the test that
proves the migration is behaviour-preserving.

**Not true:** no callable reads this. The old constant still decides what is charged.

**Why it is still unwired, and what changed on 2026-11-24.** Wiring it was blocked on a fact rather than
on effort: the module could resolve and apply a rate but had no way to express *"nobody has approved this
one"*, so a callable that used it would have charged whatever number was in the config with nothing
recording that a human had signed it off. That is the error `D-2026-11-24-37` exists to prevent, and
`cancellation.ts` had already modelled the answer (`approvedForProduction`, and
`policyUsableInProduction` refusing an unapproved policy for real money). `commission.ts` now has the
same gate, plus `discloseApprovedCommission` as the entry point a money path must call: the calculator
still computes for review and for the arithmetic tests, and the charge path checks approval first and
returns a reason instead of numbers.

So the remaining step is a business decision, not code. `pricing.ts` charges 10% today via
`LEGACY_PLATFORM_FEE_BPS`, and `feeLedger` already stamps `platformFeePolicyVersion` on every entry --
which means the 10% in force IS a named policy (`legacy-customer-surcharge-v1`) and adopting it through
`commission.ts` would reproduce today's behaviour exactly. No such policy has been recorded as approved,
so none has been wired, and this row stays UNWIRED until one is.

### 2.2 Administrative roles — `adminRoles.ts`

**Before:** one flat `isAdmin()` boolean. Any administrator could do anything.

**Now:** eight backend roles against 28 capabilities. The standalone dashboard prototype is a limited,
read-only engineering-review artifact, not an approved or deployed operational portal; its callable
allowlist accepts only the five initial dashboard roles. The three historical payment, safety, and
audit-only roles remain valid for their existing backend workflows but cannot enter that dashboard. An
unknown role name grants **nothing** (a typo in a hand-edited admin document must not grant everything,
and must not fail open). A revoked actor keeps no capability whatever roles it still lists. Reading a
sensitive record (`kyc_document`, `private_message`, `dispute_evidence`, `payment_record`) needs both the
capability **and** a purpose reference, and an administrator cannot read their own record through an
administrative path.

**Not true any more:** this paragraph used to end "no callable consults the matrix yet, so today's
enforcement is still the flat check". As of REM-097 that sentence is false in the other direction:
every administrative callable consults the matrix, **0** are on the flat claim, and the coverage is
pinned by `scripts/check_capability_enforcement.mjs` rather than asserted here. What IS still true is
that no deployed administrator has been migrated onto `adminRoles` claims — a token carrying
`admin: true` and no role list resolves to `LEGACY_ADMIN_ROLES`, every capability, so the matrix's
narrower grants take effect only for callers whose claims were actually scoped. That migration is an
operator task, not a code change, and pretending otherwise would be the same mistake this table made
when it called least privilege WIRED while 2 of 21 capabilities were enforced.

### 2.3 Enforcement and appeals — `enforcement.ts`

**Policy core:** `WARNING` (recorded, removes nothing), `RESTRICTION`, `SUSPENSION`, `TERMINATION`. A timed
restriction lifts itself at `expiresAt`; `TERMINATION` is refused without an evidence reference and
refused *with* an expiry (a permanent action with a date is a contradiction). `SUSPENSION` deliberately
keeps `sign_in`, because an account that cannot log in cannot appeal — which is what the brief's §18
requires. Appeals run inside a window with self-review banned and three outcomes
(`UPHELD`/`OVERTURNED`/`REDUCED`); an overturned appeal keeps the original decision on record. This is
pure-core behavior; it does not prove a production gate reads the records. See §2.10 for the live boundary.

**Design invariant worth stating:** nothing here deletes a record. Suspension is a capability
restriction, never a data deletion.

### 2.4 Consent ledger — `consentLedger.ts`

**Now:** required versus optional purposes; acceptance is bound to a document's content hash, so
accepting an older version is **stale** rather than valid; `outstandingDocuments` computes what a user
still has to accept; withdrawal is an **event**, not a row deletion. Critically, an optional marketing
purpose can never block service — a common defect where "decline marketing" is treated as "decline
terms".

### 2.5 Job agreement — `jobAgreement.ts`

**Now:** a 16-term agreement addressed by SHA-256 content hash; an amendment creates a new version and
never overwrites the original; an amendment against a superseded version is refused; acceptance binds
only when both parties accept the same version. This is the evidence a dispute needs, and it is why
the original must be immutable.

### 2.6 Location privacy — `locationPrivacy.ts`

**Now:** `maySeeExactLocation` is default-deny and opens only inside an assigned job. `publicProviderCard`
is an **allow-list** — it cannot emit address, NIN, phone or coordinates even if a future field is
added to the source record. `distanceVerdict` returns `UNKNOWN` for an approximate or stale distance
rather than denying a provider on a guess, which the brief's §9 forbids.

### 2.7 Dispute lifecycle — `disputeWorkflow.ts`

**Now:** 7 statuses, a deadline clock, evidence under a size cap and a hash, a decision that requires an
assigned administrator plus a reason plus evidence, and an appeal that must go to a **different**
decider. `settlementPermitted` is false while any dispute is open or under appeal — the money gate and
the dispute state cannot disagree because they are the same function.

**Defect this suite caught:** the first draft's `withdraw()` refused only `RESOLVED`, so a **`DECIDED`**
dispute could be withdrawn — erasing an adverse outcome, the evidence and the settlement freeze in one
call. The guard is now "no decision exists yet".

### 2.8 Cancellation — `cancellation.ts`

**Now:** the brief's seven cases (A–G) each produce a split where `refund + provider + platform ===
collected`; a duplicate payment refunds only the duplicate and forces human review. **The module
contains no forfeiture percentage**, which §12 explicitly forbids inventing. A fee applies only after a
business decision configures one, and the policy ships `approvedForProduction: false`, so today no fee
can be charged at all.

### 2.9 Retention and data rights — `dataRights.ts`

**Now:** 12 categories, each with a purpose, an access model, an expiry period and an expiry *action*
(`delete` or `anonymise`). A **legal hold is checked before the clock**, so an open dispute cannot lose
its evidence to a nightly job; holds are scoped to one subject and one category and must name their
author. The deletion plan reports per category what will be deleted, anonymised or retained, so a user
learns what survives *before* confirming.

**Not true:** the statutory day counts are **placeholders**. See the legal register — none of them may
be represented as law until a Ugandan lawyer confirms the period.

### 2.10 Incident reporting — `incidentReporting.ts`

**Policy core:** `HIGH` maps to an immediate freeze and `CRITICAL` also maps to a safety-officer page; the pure module permits reporting without a job, subject or evidence, requires a named triage owner/SLA, requires an enforcement reference for `ACTION_TAKEN`, and projects a reporter-free public view.

**Live intake boundary:** the Android `SafetyIncidentSheet` is composed in `MainScreen` and calls the `reportIncident` callable, but `MainScreen` passes only type, severity and narrative — no `subjectUid` or `jobId`. The UI can file a HIGH/CRITICAL report without naming an account; in that route the handler does not create an enforcement record or deactivate a provider, although CRITICAL still writes an `sms_admin_alerts` page request. This follow-up now reports `NONE` for a HIGH report without a subject and `PAGE_SAFETY_OFFICER` for a CRITICAL report without a subject, with explicit no-freeze wording; a callable FakeFirestore regression covers both. No Emulator verification has been obtained. The callable requires authentication and enforced App Check. It now derives the reporter only from auth, applies a 10-calls/minute per-UID rate limit, validates optional subject/job fields, and checks any job reference against the stored participant UIDs before intake writes. A named subject requires a real job that includes both the authenticated reporter and the other participant; a job-only report also requires the reporter to be a participant. A named subject without a job and mismatched participants fail closed. The handler does not independently resolve the subject through Firebase Auth; the relationship evidence is the job document. FakeFirestore callable tests cover the refused and allowed bindings, authenticated reporter attribution, and the 10/11 rate-limit boundary. These are local tests, not an Emulator abuse reproduction or Emulator verification. For a direct callable request that names a subject, one Firestore transaction creates the top-level `enforcement_records` document, rebuilds `users/{uid}/enforcement/current`, advances that UID's enforcement fence, and deactivates an existing active provider. The `safety_incidents/{incidentId}` row, the conditional `admin_audit` suspension row, and any CRITICAL `sms_admin_alerts` page are written after that transaction, so the entire intake is not atomic. The current follow-up defers a suspension-audit failure until after writing the incident and any critical page; an injected FakeFirestore regression verifies that the restriction and provider deactivation remain committed, the incident/page persist, and the callable returns the audit error. Other individual write failures can still leave partial state. No real Firestore transaction or Emulator proof is claimed. The handler hard-codes a 72-hour intake expiry; approval of that duration was not established in this review.

**Appeal and lifecycle boundary:** the appeal submission and decision callables use the enforcement core and top-level `enforcement_appeals` / `enforcement_records`. Android has a subject-facing appeal form. It now calls `getMySafetyRestrictions`, which derives the subject UID from auth and returns only that person's enforcement references and their own appeal status/outcome; the form can select a returned case and retains manual reference entry as a fallback. FakeFirestore callable tests cover caller-scoped projection, active/expired state, pending legacy/null appeal outcomes, and decision rationale. This is not Emulator or Android-build evidence. `reportIncident` still returns the incident reference to the reporter; the subject discovers the enforcement reference through the new self-read callable instead of relying on that response. New appeal submissions now persist `outcome: null`, matching the queue's `outcome == null` filter; the projection treats both explicit-null and legacy-missing outcomes as pending. A callable FakeFirestore regression covers a new submission followed by queue retrieval. Real Firestore query behavior and retrieval of legacy documents written without the field remain unverified because no Emulator run has covered missing-versus-null semantics; historical queue coverage is not claimed. A queue callable and view-model methods exist, but `SafetyAppealQueueSheet` is not composed into a screen. SAFETY-013 now gives both queue and decision callables the same `appeal.decide` capability (`dispute_investigator` and `super_admin` in the scoped matrix); `safety_officer` can investigate incidents but cannot browse or decide appeals. The queue audit uses its distinct `safety_appeal` record type and withholds rows if the granted-read audit append fails. `toAppealQueueRow.actionable` still covers record, deadline and conflict state rather than duplicating the role gate; queue authorization now ensures only decision-capable operators receive those rows. The documented legacy unscoped-admin fallback remains a separate, broader migration boundary. The production callable rejects REDUCED before any decision writes until an approved replacement-expiry policy/input is defined; it does not use `decidedAt` as an expiry. For OVERTURNED, it clears only this decision's revoked capabilities and rebuilds the canonical aggregate; UPHELD changes no enforcement record. No appeal outcome or 72-hour record expiry restores `providers.isActivated`. `appealSafetyDecision` now creates the appeal and its `audit_logs` row in one Firestore transaction. Its FakeFirestore regression injects audit-write failure and verifies both records roll back, a retry saves both, and a later duplicate remains `already-exists`; this is not Emulator evidence. `decideSafetyAppeal` now reads the appeal and enforcement record in a Firestore transaction and commits the appeal outcome, the OVERTURNED-only record/aggregate/fence update where applicable, and its `admin_audit` row together; UPHELD leaves enforcement state unchanged, while REDUCED is rejected before that transaction. Its FakeFirestore regression injects an audit-write failure and verifies none of those changes remain; retry commits the decision once and a later duplicate is refused. Focused callable tests cover decision-role authorization, submission-to-queue, and rollback/retry/duplicate behavior for both submission and decision audit transactions; these are FakeFirestore results, not Emulator evidence. Separately, `acceptDispatch` reads `users/{uid}/enforcement/current` in its assignment transaction and applies `isRestrictedAt(..., "accept_job", ...)`; `quoteWorkflow.ts` reads the same canonical projection inside `submitJobQuote` and the acceptance branch of `decideJobQuote`; and `setWorkerActivationStatus(activate=true)` reads it in the activation transaction and refuses an active or malformed `accept_job` restriction. Top-level `enforcement_records` remain durable decision history used to rebuild the projection, not a parallel per-request access check. A restriction introduced after a proposal is submitted blocks assignment without pricing or quote-decision writes. FakeFirestore regressions cover active, expired, malformed, unavailable and concurrently changed aggregate state across the relevant activation, dispatch and quote paths. Expiry permits only a later explicit, authorized activation and does not automatically restore `providers.isActivated`. A legacy direct-client create rule for `job_quotes` still permits only a pending proposal shape; it cannot set the server `workflowVersion` or update/decide the quote, and the authoritative decision callable refuses it as legacy. That proposal-only Rules behavior has not been exercised in a real Emulator here. These are local transaction-double results, not real Firestore transaction/Rules evidence. Two existing deactivation writers also remain outside this record lifecycle: `setWorkerActivationStatus(false)` and `resolveDispute`'s `WORKER_SUSPENDED` resolution set `providers.isActivated=false` and write audit data, but do not create an `enforcement_records` decision/appeal reference. The activation callable rechecks KYC/training and record-backed restrictions, not those prior deactivation decisions; when no active enforcement record exists, an authorized `verification.review` caller can re-activate the provider. No change is made without an owner-defined relation/override policy. This leaves a policy-sensitive reactivation path: once either flag-only suspension is written and there is no active enforcement record, a later `verification.review` activation can pass the current KYC/training checks and reactivate the provider; no audited-record or dispute-state check distinguishes an intended recovery from an override. This is a source finding, not an authorization to change the workflow. The previous source review's per-user-store finding is partly resolved: a server-maintained canonical aggregate now lives at `users/{uid}/enforcement/current`, while top-level `enforcement_records` remain the decision history. Record-backed capabilities now include `post_job`, `accept_job`, `send_message`, `submit_review`, and `receive_payout` across Rules, callable, and payout reservation paths. This is still not completion of INT-013: `incidentReporting.isFrozenForSafety` is only a pure helper and has no callable Firestore-read wiring; the two flag-only suspension writers still lack linked enforcement records, leaving reactivation policy open; Firebase sign-in is unchanged; and Rules/transaction behavior awaits Emulator evidence. `publicIncidentView` is not called by the intake handler, and the existing `reports` store/lifecycle remains separate. Appeal submission/audit, decision/optional-expiry/audit, and the enforcement-record/provider/fence intake transaction are covered only by FakeFirestore; incident audit/page writes remain separate, and no Emulator evidence was obtained here. The code also sets a 28-day appeal window, whose owner approval was not established in this review. The pure enforcement gate now validates stable record reference, actor, policy, issuance time, appealability and well-ordered restriction intervals before allowing a timed record to expire; a malformed row with a past expiry remains restrictive. `functions/test/enforcement.test.mjs` adds expired/malformed-record cases and refuses incomplete enforcement identity at creation. This is local pure-core evidence; it does not change the appeal-window policy or complete INT-013.

### 2.11 Review moderation — `reviewModeration.ts`

**Now:** a factual accusation (`NOT_A_REAL_JOB`, `UNFAIR_OR_UNTRUE`) requires evidence before a review
can be hidden; the review's author and its subject are both refused as moderators (the conflict of
interest that makes review systems untrustworthy). `recomputeAggregate` folds only **visible** reviews
through the pre-existing `ratingsCore.applyRating`, so hiding an abusive review repairs the average it
had been dragging down — the defect a visibility flag alone leaves behind.

"Negative but truthful" is encoded as a named predicate, not a comment: a 1-star review with content is
not a violation.

### 2.12 Sensitive-access audit — `sensitiveAccess.ts`

**Before:** `scripts/check_admin_audit_written.mjs` requires *mutating* admin callables to write to
`admin_audit` and **exempts read-only ones** — which are exactly the calls that read KYC documents,
private messages, dispute evidence and payment records. Reading was unaudited.

**Now:** `readSensitive` returns the grant *and* the appended entry together, so there is no API that
grants access without producing a log line, and a **refusal is recorded too**. Entries are SHA-256
hash-chained: editing or deleting an entry in the middle is located by `verifyChain` at the first broken
position. The entry records the subject but never the contents — an audit log that copies the private
message it records is a second copy of the data it exists to protect.

**Honest limit:** this makes tampering detectable, not impossible. True immutability needs an external
append-only store, which is not configured.

**Wired to (2026-11-24):** `getDisputesQueue` and `getSosQueue`. The second was missed until REM-081
for a reason worth keeping: `recordSensitiveRead` hardcoded `recordType: "dispute_evidence"`, so the
recorder could not describe an emergency read truthfully. Filing a live-GPS disclosure as dispute evidence
would have put a false entry in a tamper-evident trail — worse than the silence it replaced — so the type
is now a required parameter and `sos_incident` is a `SensitiveRecord` mapped to `incident.read`.
The SOS queue still returns full coordinates; it adds a record, not a redaction.

**Android desk wiring (REM-082, 2026-11-24):** `loadAdminSosQueue` now requests `getSosQueue` through
a required-purpose callable contract and merges the decoded server response with Room's open rows, so a
server-only SOS can reach the desk while an offline local raise is retained. The ViewModel gates the read
on `incident.read`, scopes the response to the current authenticated session, and shows an explicit warning
for an unavailable or potentially truncated queue rather than presenting an empty list as an all-clear.
Android unit tests were added for the merge, purpose forwarding, server-only row and failure/limit decoding;
they remain unrun because no JDK is available here, so compilation and end-to-end device acceptance are not
claimed.

---

## 3. What remains before launch — must-happen list

These are ordered by what unblocks the most. None of them is a coding exercise that could have been
done in this pass without violating the "no unverified change" rule.

1. **Wire the cores to callables.** This said "12 modules have no caller"; measured on
   2026-11-24 it is **4**, and none of the four is a core waiting to be adopted. The count was stale
   because the other eight were wired after the matrix was written (dispute workflow, incident
   reporting, enforcement, the matching subsystem, the messaging subsystem). The four that remain are
   deliberate, and each says so in its own header:

   | Module | Why it has no caller |
   |---|---|
   | `workerDeductedQuote.ts` | Arithmetic for a fee model **the owner has not chosen**. Writing to job creation would change what every worker is paid. It is a business decision (D-2026-11-24-37), not a wiring task. |
   | `commission.ts` | The configurable replacement for the hardcoded 10%. Adopting it needs an approved rate *and* a migration for jobs priced under the old one. Same reason. |
   | `consentLedger.ts` | **Partly adopted (REM-098).** Its distinctive property — separating required from optional purposes — is now on the wired path too: `compliance.ts` has its own `OPTIONAL_CONSENT_KEYS`, `recordConsent` records a grant *or a refusal* per purpose, and `withdrawOptionalConsent` stops one purpose without revoking the required consent. What is still not adopted is the module itself: the live path records optional decisions as a nested map on the existing consent document rather than as `ConsentRecord`s in a ledger, and it has no `outstandingDocuments` notion of a superseded acceptance. That is a modelling difference, not a gap in the §7 property — the property is now enforced and tested where the app actually writes. |
   | `reconciliation.ts` | Triage for the **disabled** payout sweep, against a provider contract that is unvalidated. Its header says it never settles or authorizes a transfer, and that is the point. |

   So the remaining work here is one business decision (fee model), one legal/product decision
   (optional consent), and one blocked dependency (provider contract). None is "add a callable".
2. ~~**Rules assertions for the new collections.**~~ **DONE.** This said it required a local
   emulator; it requires *CI*, which has one. The 140-declaration rules suite now covers
   `retention_deletions` (immutable, one line per destroyed document — REM-085), `otp_challenges` and
   `otp_ip_limits` (unreadable by any client, including an admin — REM-086), and `consent_ledger`. The
   `Firestore rules tests (emulator)` job runs them on every push.
3. **A migration path for the fee rate.** **PARTLY DONE (REM-099) — and the part that was called
   "not a coding exercise" turned out to be one.** The business decision (what the rate should be) is
   still the owner's, and the constant is still `0.1`. What no longer has to wait for it is the
   migration *mechanism*, which is what "so an old job keeps its old rate" actually needs:

   * `pricing.computeStampedQuote` prices a new job and writes `platformFeePolicyVersion` +
     `platformFeeBps` onto the quote, so the rate is a fact recorded with the numbers it explains.
   * `validateStoredQuote` now **honours the stamp** instead of re-deriving the fee from the constant
     in force today. That was a live bug, not a missing feature: the day an approved rate replaced
     10%, every in-flight job priced under 10% would have failed validation with "platform fee
     mismatch", and `recordPlatformFee` **skips** a failed validation — so those fees would have
     silently never been recorded. The reconciliation report would have shown missing fees with no
     error anywhere.
   * A quote that carries a stamp **without** a rate is refused rather than resolved against the
     current constant, because falling back is precisely the re-pricing the stamp exists to prevent.
   * An unstamped quote (every job created before this change) still validates against the legacy
     constant, so nothing that works today stops working.

   What remains, stated plainly: choosing a rate, **and** calling `computeStampedQuote` at the point a
   job is created — which needs the approved policy (`commission.policyUsableInProduction` already
   refuses to charge without one). `computeStampedQuote` currently has no caller, so no job created
   today carries a stamp; the stamp path is tested but not yet taken. What is live now is the half that
   was a bug: **any** quoted job — stamped or not — is no longer re-priced by a later rate change,
   because a stamp is honoured when present and the fallback is the legacy constant that produced the
   existing numbers. So the mechanism no longer waits on the number, and the dangerous direction (a
   rate change invalidating sold jobs) is closed; adopting the stamp is one call at job creation.
4. ~~**Persist the audit chain.**~~ **DONE (REM-090).** The ledger was already persisted to
   `sensitive_access_ledger`, admin-read-only and unwritable by any client — this line was stale on
   that point. What was genuinely missing was the periodic verifier, and that now exists:
   `verifyAuditChains` runs nightly over every ledger, writes an `AUDIT_CHAIN` summary to
   `reconciliation_reports`, and raises a critical `audit_chain_broken` alert naming the ledger and
   the first broken position. It catches the case a naive check misses — a trail truncated to a
   shorter *prefix* still verifies from genesis, and only the stored `headHash` disagrees. An
   unreadable ledger is counted as a gap rather than paged, because an alarm that fires for an index
   error is how the real one gets ignored.
5. **Android surfaces.** Every one is BLOCKED on a JDK. The dispute screen, the incident report form,
   the cancellation flow and the admin console have no UI.
6. **A business decision on cancellation fees**, and a legal review of the retention periods.
7. **An admin web dashboard** (§16). Not started; the in-app operator surfaces are the only ones that
   exist.

## 4. What is genuinely ready today

- **The 12 policy cores**, as reviewed logic: each is a pure function, has no ambient state, and is
  covered by tests that execute in CI on every push. They can be adopted by a callable with confidence
  in the *logic*; the *integration* is what remains.
- **The test and guard infrastructure**, which passes 125 of 126 checks — the 126th needs a JDK.
- **The documentation set**: this matrix, the legal register, and a corrected test-strategy document
  whose numbers now match what the suites print.

Nothing in this repository is **deployed**, **legally certified**, or **exercised against a real
payment provider**. Any statement to the contrary would be false.

---

## 8. CI evidence (this branch, not a local claim)

Local runs can be misled by files that exist on disk but are not committed — that happened twice in
this pass and both are recorded below. The figures above were finalised against **real CI runs**.

**PR #183, head `13fb90b` — 11 of 11 checks pass:**

| Check | Result |
|---|---|
| Backend build and tests | pass |
| Backend handler tests (Firestore emulator) | pass |
| Firestore rules tests (emulator) | pass |
| SOS dispatch trigger (emulator) | pass |
| Auth emulator (OTP → real UID) | pass |
| Documentation checks (149 guards) | pass |
| Compile and unit tests (Android) | pass |
| Release build (R8 + shrink) | pass |
| Secret scan | pass |
| Supply chain (SBOM, licences, hygiene) | pass |

### Two corrections CI forced, both worth recording

1. **`INDEPENDENT_FINAL_VERIFICATION_REPORT.md` was listed in `DOCUMENT_MAP.md` but never committed.**
   The documentation job failed on a clean checkout with "listed but missing". The local run passed
   only because the file sat untracked on disk. Fixed by committing the report.
2. **Six documents quoted a coverage split the new modules invalidated.** Adding ~2,200 compiled lines
   moved the tree from 13,175 to 15,376 lines and the pure-core gate from 98.47 % to 98.27 %.
   `report_coverage_transparency.mjs --check-docs` recomputes this and failed on every document that
   quoted the old numbers.

**A number written from memory was wrong twice in this pass** — `257` new tests (actually 263) and
`98.63/90.33/99.46` (a `c8` measurement, not the gate's `98.27/90.35/98.42`). Both were corrected
against the command's own output. The lesson is in the process, not the arithmetic: a figure quoted in
a document must be pasted from a run, never recalled.
