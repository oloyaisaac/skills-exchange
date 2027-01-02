====================================================================================================
ID: FULL-006
STATUS: NOT_STARTED
PRIORITY: P0
PHASE: 25
TITLE: Collection failure recovery
DEPENDS_ON: ['FULL-003', 'FULL-005']

--- problem ---
Interrupted collection attempts need durable recovery without treating timeouts as failures.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Interrupted collection attempts need durable recovery without treating timeouts as failures.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Collection failure recovery works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-007
STATUS: BLOCKED
PRIORITY: P0
PHASE: 25
TITLE: Real MoMo verification
DEPENDS_ON: ['FULL-002', 'FULL-004', 'FULL-005', 'FULL-006']

--- problem ---
Sandbox source tests do not verify an actual provider lifecycle.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Sandbox source tests do not verify an actual provider lifecycle.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Real MoMo verification works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No authorized provider credentials/project or permission to execute provider calls; obtain owner-approved environment and run a real collection/refund/payout matrix.

--- blocker ---
No authorized provider credentials/project or permission to execute provider calls; obtain owner-approved environment and run a real collection/refund/payout matrix.

--- verification_note ---
No authorized provider credentials/project or permission to execute provider calls; obtain owner-approved environment and run a real collection/refund/payout matrix.
====================================================================================================
ID: FULL-008
STATUS: NOT_STARTED
PRIORITY: P0
PHASE: 25
TITLE: Automatic reconciliation
DEPENDS_ON: ['FULL-001', 'FULL-006']

--- problem ---
The scheduled reconciliation handler does not implement a bounded recoverable scan.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; The scheduled reconciliation handler does not implement a bounded recoverable scan.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Automatic reconciliation works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-009
STATUS: NOT_STARTED
PRIORITY: P0
PHASE: 25
TITLE: Manual reconciliation
DEPENDS_ON: ['FULL-008']

--- problem ---
Operators need audited least-privilege recovery of uncertain operations.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Operators need audited least-privilege recovery of uncertain operations.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Manual reconciliation works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-010
STATUS: TESTING
PRIORITY: P0
PHASE: 25
TITLE: Refund eligibility
DEPENDS_ON: ['FULL-001', 'FULL-005']

--- problem ---
Historical FAILED and provider success are not sufficient refund provenance.

--- root_cause ---
Automatic refund selected status SUCCESS although collection confirmation writes SUCCESSFUL; the reservation trusted status without current verification or escrow binding.

--- files_likely_affected ---
functions/src/refund.ts

--- implementation ---
Refund decision requires canonical SUCCESSFUL plus evidenceVersion 1 and a valid recorded escrow application.
  - Strict UGX currency and safe integer monetary inputs; no Number coercion from string/boolean values.
  - Automatic path resolves escrowLockedByTransactionId instead of arbitrary first successful collection.
  - Reservation verifies active collection, applied collection and payer/job identity in the same transaction.

--- acceptance_criteria ---
Refund eligibility works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
refund.test.mjs and refundReservationRetry.test.mjs: all 17 pre-existing assertions/test cases preserved with evidence-shaped success fixtures.
  - collectionEvidence.test.mjs: 4 new financial trust-boundary cases.

--- integration_tests ---
refundCollectionBinding.test.mjs: 3 tests call the real reservation helper with fake Firestore; passing.
  - Existing real-emulator refund/cancellation/concurrency fixtures upgraded to current writer evidence; NOT EXECUTED locally.

--- security_tests ---
Legacy success, provider success without escrow, malformed timestamp, mismatched owner/job/collection, missing payer, non-UGX and coercible amounts all refused without reservation writes.

--- test_results ---
2026-11-24: npm --prefix functions run build passed.
  - 2026-11-24: npm --prefix functions test: 2510 passed, 0 failed, 0 skipped; separate callable subset 341/341 passed.
  - Pure-core coverage gate: lines 97.05%, branches 90.29%, functions 96.63%; not whole-system coverage.
  - 247 CI-declared guard commands and secret scan pass. Four compiled-code sabotage checks rejected; generated files restored.
  - docs/FULL_SYSTEM_PROGRESS.md records exact commands, limitations and per-story remaining work.

--- limitations ---
No real-emulator/MTN execution. Refund history provenance and post-release/partial-fee policy require remaining FULL-011–015 work; this story is not complete.
  - REFUNDS_ENABLED remains false.

--- blocker ---
None

--- verification_note ---
TESTING: canonical evidence/job binding eligibility fixes implemented; external integration and policy-dependent workflow completion are unverified.
====================================================================================================
ID: FULL-011
STATUS: NOT_STARTED
PRIORITY: P0
PHASE: 25
TITLE: Refund idempotency
DEPENDS_ON: ['FULL-010']

--- problem ---
Same amount and job claims must survive retries and uncertain provider effects.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Same amount and job claims must survive retries and uncertain provider effects.

--- files_likely_affected ---
functions/src/refundReservation.ts

--- implementation ---


--- acceptance_criteria ---
Refund idempotency works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-012
STATUS: NOT_STARTED
PRIORITY: P0
PHASE: 25
TITLE: Refund execution
DEPENDS_ON: ['FULL-011']

--- problem ---
External refund execution must be fenced by a durable reservation.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; External refund execution must be fenced by a durable reservation.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Refund execution works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-013
STATUS: BLOCKED
PRIORITY: P0
PHASE: 25
TITLE: Refund status verification
DEPENDS_ON: ['FULL-012']

--- problem ---
Status polling must validate provider evidence and not fabricate completion.

--- root_cause ---
Refund policy accepted success without amount/currency; the available adapter queries the original collection, not a verified refund-specific status endpoint.

--- files_likely_affected ---
functions/src/refundStatus.ts

--- implementation ---
Refund success requires an exact positive safe stored amount and observed amount; no empty/boolean/exponent/hex numeric coercion.
  - Require explicit matching UGX currency; preserve harmless provider currency normalization and whole-UGX decimal strings.
  - Require internal refund-specific adapter provenance bound to the exact refund reference for terminal success or failure, so collection outcomes cannot certify a refund.
  - Feature gates remain false. No provider API response field, endpoint, success or verification is invented.

--- acceptance_criteria ---
Refund status verification works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
refundStatus.test.mjs: 27 passing cases including 4 added in this continuation. The unsafe prior missing-money-success assertion was strengthened to require reconciliation.

--- integration_tests ---
Complete backend suite executed with real compiled modules and fake-Firestore callable tests; real refund-provider integration remains unexecuted.

--- security_tests ---
Missing, malformed, coercible, fractional or mismatched monetary evidence requires reconciliation.
  - Collection-status provenance, missing/wrong refund reference and missing adapter provenance cannot mark either refund success or failure.

--- test_results ---
2026-11-24: npm --prefix functions run build passed.
  - Final restored-code npm --prefix functions test: 2524 passed / 0 failed / 0 skipped; includes 347 callable/fake-Firestore cases.
  - Pure-core coverage gate after all production edits: 97.06% lines / 90.33% branches / 96.63% functions.
  - Four continuation sabotage checks rejected mutual-block/radius/refund-provenance/currency regressions (2/2/1/2 failed cases respectively); compiled output restored exactly.
  - Real emulator and Android integration remain unexecuted; no provider calls or financial enablement.
  - Final rerun: all 247 CI guard commands, separate callable suite 347/347, secret scan, emulator-file syntax and diff whitespace checks pass.

--- limitations ---
No authenticated refund-specific provider response contract or adapter has been verified.
  - Atomic refund effects/recovery remain FULL-014/015, and must not be inferred from status-policy hardening.

--- blocker ---
Verified refund-specific provider status API/adapter is unavailable; the existing collection query is not refund evidence. Obtain owner-authorized isolated provider environment and verified refund request/status reference contract, implement the adapter, and execute duplicate/timeout/delayed/interrupted verification before enabling this feature.

--- verification_note ---
BLOCKED: pure monetary/provenance policy is hardened and tested, but the required refund-specific adapter/provider evidence does not exist. Gates remain off.
====================================================================================================
ID: FULL-014
STATUS: NOT_STARTED
PRIORITY: P0
PHASE: 25
TITLE: Refund recovery
DEPENDS_ON: ['FULL-013']

--- problem ---
Interrupted status and escrow effects require recoverable processing.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Interrupted status and escrow effects require recoverable processing.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Refund recovery works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-015
STATUS: NOT_STARTED
PRIORITY: P0
PHASE: 25
TITLE: Atomic refund effects
DEPENDS_ON: ['FULL-014']

--- problem ---
Provider result, job balance and ledger must not diverge or reopen paid escrow.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Provider result, job balance and ledger must not diverge or reopen paid escrow.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Atomic refund effects works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-016
STATUS: NOT_STARTED
PRIORITY: P0
PHASE: 25
TITLE: Payout execution
DEPENDS_ON: ['FULL-001', 'FULL-020']

--- problem ---
Payout must respect authoritative entitlement and dispute locks at execution.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Payout must respect authoritative entitlement and dispute locks at execution.

--- files_likely_affected ---
functions/src/payoutReservation.ts

--- implementation ---


--- acceptance_criteria ---
Payout execution works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-017
STATUS: NOT_STARTED
PRIORITY: P0
PHASE: 25
TITLE: Payout recovery
DEPENDS_ON: ['FULL-016']

--- problem ---
Uncertain outbound attempts must not be retried as new transfers.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Uncertain outbound attempts must not be retried as new transfers.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Payout recovery works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-018
STATUS: BLOCKED
PRIORITY: P0
PHASE: 25
TITLE: Material advances
DEPENDS_ON: ['FULL-016', 'FULL-017']

--- problem ---
Advance and final release currently overlap entitlement; approved offset policy is missing.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Advance and final release currently overlap entitlement; approved offset policy is missing.

--- files_likely_affected ---
functions/src/advanceReservation.ts

--- implementation ---


--- acceptance_criteria ---
Material advances works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
D-2026-11-24-51 requires owner decision on advance offset; do not invent repayment policy or enable payouts.

--- blocker ---
D-2026-11-24-51 requires owner decision on advance offset; do not invent repayment policy or enable payouts.

--- verification_note ---
D-2026-11-24-51 requires owner decision on advance offset; do not invent repayment policy or enable payouts.
====================================================================================================
ID: FULL-019
STATUS: NOT_STARTED
PRIORITY: P0
PHASE: 25
TITLE: Atomic dispute settlement
DEPENDS_ON: ['FULL-010', 'FULL-016']

--- problem ---
Dispute freeze and settlement must exclude concurrent money movement.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Dispute freeze and settlement must exclude concurrent money movement.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Atomic dispute settlement works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-020
STATUS: NOT_STARTED
PRIORITY: P0
PHASE: 25
TITLE: Financial ledger
DEPENDS_ON: ['FULL-001', 'FULL-005', 'FULL-015']

--- problem ---
Immutable integer ledger must reconcile all movements without inventing balances.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Immutable integer ledger must reconcile all movements without inventing balances.

--- files_likely_affected ---
functions/src/feeLedger.ts

--- implementation ---


--- acceptance_criteria ---
Financial ledger works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-021
STATUS: IMPLEMENTING
PRIORITY: P1
PHASE: 25
TITLE: Authoritative quotes
DEPENDS_ON: ['FULL-001']

--- problem ---
Android still displays locally calculated prices rather than authoritative pricing.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Android still displays locally calculated prices rather than authoritative pricing.

--- files_likely_affected ---
app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt

--- implementation ---
Server quote lifecycle commits approved pricing snapshot at selection, not through client arithmetic.
  - Connected Android submission/decision receipts and bounded shared foreground readback implemented; integration validation pending.

--- acceptance_criteria ---
Authoritative quotes works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
functions/test/quoteWorkflow.test.mjs
  - app/src/test/java/com/example/data/remote/QuoteWorkflowDecoderTest.kt

--- integration_tests ---
functions/test/callables/quoteWorkflowFlow.test.mjs
  - functions/test/handlers/quoteWorkflow.emulator.mjs

--- security_tests ---
Owner/identity, stale terms, blocks, KYC/activation, licence, money evidence, concurrent decision and atomic rollback controls.

--- test_results ---
Local TypeScript build and 17 focused backend tests pass; final private-readback coverage suites pass 2758 total (2255 core + 503 callable), 0 fail/skip. Core coverage 95.79/90.68/95.34 line/branch/function; no floor change.
  - Implementation head 4ae2203: PR CI49855718634 and Android49855718633 SUCCESS, push CI49855699788 and Android49855699731 SUCCESS. Real284-handler/215-rule/Auth/SOS suites and backend2758 pass; Android1048 JVM tests, debug/APK, lint, JaCoCo and R8 pass. Six new decoder tests and strengthened Compose gate executed. Local JDK absent; no physical-device/provider/deployment claim; full story acceptance remains unfinished.

--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.
  - Dependencies remain unfinished. Labour-only whole-UGX proposals only; legacy direct-write quotes require review and cannot be accepted by this workflow.
  - Foreground polling is read-only and not complete lifecycle Room hydration. Historical mixed-APK/offline replay and real-device acceptance remain open.

--- blocker ---
None

--- verification_note ---
Bounded safety implementation under the user six-risk request; not eligible/complete and no financial gate enablement.
====================================================================================================
ID: FULL-022
STATUS: IMPLEMENTING
PRIORITY: P1
PHASE: 25
TITLE: Quote submission
DEPENDS_ON: ['FULL-021']

--- problem ---
Quote submission is local Room state rather than an authorized server workflow.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Quote submission is local Room state rather than an authorized server workflow.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---
submitQuote callable derives worker identity/name, exact whole-UGX labour total and deterministic cross-device retry identity.
  - Transaction checks current eligibility, moderation, blocks, licensing, expiry and pending duplication; serializes on parent job.

--- acceptance_criteria ---
Quote submission works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
functions/test/quoteWorkflow.test.mjs
  - app/src/test/java/com/example/data/remote/QuoteWorkflowDecoderTest.kt

--- integration_tests ---
functions/test/callables/quoteWorkflowFlow.test.mjs
  - functions/test/handlers/quoteWorkflow.emulator.mjs

--- security_tests ---
Owner/identity, stale terms, blocks, KYC/activation, licence, money evidence, concurrent decision and atomic rollback controls.

--- test_results ---
Local TypeScript build and 17 focused backend tests pass; final private-readback coverage suites pass 2758 total (2255 core + 503 callable), 0 fail/skip. Core coverage 95.79/90.68/95.34 line/branch/function; no floor change.
  - Implementation head 4ae2203: PR CI49855718634 and Android49855718633 SUCCESS, push CI49855699788 and Android49855699731 SUCCESS. Real284-handler/215-rule/Auth/SOS suites and backend2758 pass; Android1048 JVM tests, debug/APK, lint, JaCoCo and R8 pass. Six new decoder tests and strengthened Compose gate executed. Local JDK absent; no physical-device/provider/deployment claim; full story acceptance remains unfinished.

--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.
  - Dependencies remain unfinished. Labour-only whole-UGX proposals only; legacy direct-write quotes require review and cannot be accepted by this workflow.
  - Foreground polling is read-only and not complete lifecycle Room hydration. Historical mixed-APK/offline replay and real-device acceptance remain open.

--- blocker ---
None

--- verification_note ---
Bounded safety implementation under the user six-risk request; not eligible/complete and no financial gate enablement.
====================================================================================================
ID: FULL-023
STATUS: IMPLEMENTING
PRIORITY: P1
PHASE: 25
TITLE: Quote acceptance
DEPENDS_ON: ['FULL-022']

--- problem ---
Client acceptance must atomically select the authoritative quote and reject stale terms.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Client acceptance must atomically select the authoritative quote and reject stale terms.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---
respondToQuote transaction verifies the complete displayed terms and owner, current eligibility and historic money/dispute/agreement evidence.
  - Selected worker UID, immutable fee snapshot and decision commit together; exact retries preserve the original receipt and never imply funding.

--- acceptance_criteria ---
Quote acceptance works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
functions/test/quoteWorkflow.test.mjs
  - app/src/test/java/com/example/data/remote/QuoteWorkflowDecoderTest.kt

--- integration_tests ---
functions/test/callables/quoteWorkflowFlow.test.mjs
  - functions/test/handlers/quoteWorkflow.emulator.mjs

--- security_tests ---
Owner/identity, stale terms, blocks, KYC/activation, licence, money evidence, concurrent decision and atomic rollback controls.

--- test_results ---
Local TypeScript build and 17 focused backend tests pass; final private-readback coverage suites pass 2758 total (2255 core + 503 callable), 0 fail/skip. Core coverage 95.79/90.68/95.34 line/branch/function; no floor change.
  - Implementation head 4ae2203: PR CI49855718634 and Android49855718633 SUCCESS, push CI49855699788 and Android49855699731 SUCCESS. Real284-handler/215-rule/Auth/SOS suites and backend2758 pass; Android1048 JVM tests, debug/APK, lint, JaCoCo and R8 pass. Six new decoder tests and strengthened Compose gate executed. Local JDK absent; no physical-device/provider/deployment claim; full story acceptance remains unfinished.

--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.
  - Dependencies remain unfinished. Labour-only whole-UGX proposals only; legacy direct-write quotes require review and cannot be accepted by this workflow.
  - Foreground polling is read-only and not complete lifecycle Room hydration. Historical mixed-APK/offline replay and real-device acceptance remain open.

--- blocker ---
None

--- verification_note ---
Bounded safety implementation under the user six-risk request; not eligible/complete and no financial gate enablement.
====================================================================================================
ID: FULL-024
STATUS: IMPLEMENTING
PRIORITY: P1
PHASE: 25
TITLE: Job synchronization
DEPENDS_ON: ['FULL-023']

--- problem ---
Hydration omits server-owned lifecycle fields and leaves stale local state.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Hydration omits server-owned lifecycle fields and leaves stale local state.

--- files_likely_affected ---
app/src/main/java/com/example/data/remote/JobSyncPolicy.kt
  - app/src/main/java/com/example/data/repository/JobMirrorRetryQueue.kt
  - app/src/test/java/com/example/data/PendingActionDrainTest.kt

--- implementation ---
Read-only Android quote job overlay supplies shared price/assignment across authenticated devices, including an absent local catalog row.
  - Bounded quote readback fails explicitly rather than returning truncated or empty success; full lifecycle hydration/recovery remains unfinished.
  - Global participant readback includes legacy jobs without quote migration; read-only Android overlay refreshes public metadata and strict participant arrival verification, clearing missing legacy arrival evidence. Confirmed global absence withdraws stale cached worker assignments from the view; unavailable reads preserve them, owned drafts/open feed remain, and Room history is untouched.
  - Known-key transactional job-retry enqueue preserves existing retry identity, budget and FAILED evidence beyond the first100-row page. Serialized bounded job drains acknowledge only unchanged queued action+job snapshots; edits during transport remain pending without resetting budget, and purge/cancellation cannot manufacture completion. Existing SOS adoption and retired quote/dispute replay restrictions remain unchanged.

--- acceptance_criteria ---
Job synchronization works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
functions/test/quoteWorkflow.test.mjs
  - app/src/test/java/com/example/data/remote/QuoteWorkflowDecoderTest.kt
  - Four additional QuoteWorkflowDecoderTest cases: immutable cached-row refresh, strict arrival boolean/whole-response rejection, confirmed inventory withdrawal versus offline preservation, and second-device hydration without a catalog row; Android execution pending CI.
  - Eight added Room/coordinator regressions for late-page enqueue, failed-row preservation, concurrent producers and drains, binding conflicts, newer edits during transport, cancellation, purge and uncertain exceptions. Written; actual Android CI required.

--- integration_tests ---
functions/test/callables/quoteWorkflowFlow.test.mjs
  - functions/test/handlers/quoteWorkflow.emulator.mjs
  - Two added fake-Firestore callable cases pass for private/no-write legacy lifecycle readback; one real-Firestore handler case written, execution pending CI (285 expected total).

--- security_tests ---
Owner/identity, stale terms, blocks, KYC/activation, licence, money evidence, concurrent decision and atomic rollback controls.

--- test_results ---
Local TypeScript build and 17 focused backend tests pass; final private-readback coverage suites pass 2758 total (2255 core + 503 callable), 0 fail/skip. Core coverage 95.79/90.68/95.34 line/branch/function; no floor change.
  - Implementation head 4ae2203: PR CI49855718634 and Android49855718633 SUCCESS, push CI49855699788 and Android49855699731 SUCCESS. Real284-handler/215-rule/Auth/SOS suites and backend2758 pass; Android1048 JVM tests, debug/APK, lint, JaCoCo and R8 pass. Six new decoder tests and strengthened Compose gate executed. Local JDK absent; no physical-device/provider/deployment claim; full story acceptance remains unfinished.
  - 2026-11-24 lifecycle slice at0e2fae7: build,19focused and2760backend pass (2255core+505callable,0fail/skip); all255local documentation commands pass. PR CI49869265035 and Android49869264900 SUCCESS, push CI49869250282 and Android49869250365 SUCCESS. Real285handlers/215rules/Auth/SOS and Android compile/unit/lint/JaCoCo/R8 pass, including four new decoder regressions. Core95.78/90.68/95.34, whole80.37/86.14/87.69; floors unchanged. No physical-device/provider/deployment claim; full acceptance remains unfinished.
  - 2026-11-24 reconnect slice at8589ca8: PR CI49879601926 and Android49879601918 SUCCESS; push CI49879587770 and Android49879587448 SUCCESS. Android debug/APK/JVM/lint/JaCoCo/R8 pass including8new Room/coordinator regressions. Local build+2760backend tests (0fail/skip) and255documentation commands pass; real285handlers/215rules/Auth/SOS/supply-chain/secrets/docs pass. Queue copy describes unconfirmed delivery without inviting blind duplicates. No physical-device/provider/deployment claim; IMPLEMENTING, NOT READY.

--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.
  - Dependencies remain unfinished. Labour-only whole-UGX proposals only; legacy direct-write quotes require review and cannot be accepted by this workflow.
  - Foreground polling is read-only and not complete lifecycle Room hydration. Historical mixed-APK/offline replay and real-device acceptance remain open.
  - This is existing job-mirror queue recovery, not authoritative migration of retired writes or complete lifecycle/offline cache. Serialization is per repository queue instance; real device/reconnect/mixed-APK acceptance remains required.

--- blocker ---
None

--- verification_note ---
Bounded safety implementation under the user six-risk request; not eligible/complete and no financial gate enablement.
====================================================================================================
ID: FULL-025
STATUS: TESTING
PRIORITY: P0
PHASE: 25
TITLE: Dispatch eligibility and pauses
DEPENDS_ON: []

--- problem ---
Acceptance trusts historical contact and does not recheck worker eligibility or job pause.

--- root_cause ---
acceptDispatch decided from job + historical attempt only; no current provider gates and no pause fields were passed. The runner omitted pause fields too.

--- files_likely_affected ---
functions/src/matching/acceptance.ts
  - functions/src/index.ts
  - functions/src/matching/contactEligibility.ts
  - functions/src/matching/dispatchRunner.ts
  - functions/src/messaging/queue.ts

--- implementation ---
Acceptance checks moneyMovementFrozen/timersSuspended before any new assignment while preserving read-only winner retries.
  - Current provider approval, activation, opt-in, both suspension fields and busy gates are read in the assignment transaction.
  - Reuse discovery eligibility for current skill, finite in-range coordinates, server-time location freshness and contacted radius.
  - Read both deterministic mutual block records, including absence, inside the same transaction; generic refusal hides the blocker. Lookup failure propagates without writes.
  - Refuse revoked dispatch opt-in, missing poster, self-assignment, invalid document paths and non-safe/coerced attempt numbers before assignment.
  - Dispatch runner skips paused jobs before loading/expiring attempts, discovering candidates or notifying workers.
  - Discovery queries both top-level block directions, deduplicates counterparties and fails closed on read errors, malformed relationships or either 500-row technical read ceiling.
  - Push, immediate SMS, queued-SMS insertion and queued-SMS delivery read current job/provider/attempt/user and both block records. Delivery requires a current active unexpired attempt, membership, no decline, eligibility, job-alert consent and channel permission.
  - External sends run only after the read transaction returns, never inside a retryable transaction body. Refused queued contacts are dropped with not_eligible.

--- acceptance_criteria ---
Dispatch eligibility and pauses works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
matchingAcceptance.test.mjs and matchingDispatchRunner.test.mjs: prior 6 pause/retry cases pass.
  - acceptanceEligibility.test.mjs: 4 new shared-policy cases for skill/location/freshness/radius/blocks/provider gates.
  - dispatchContactEligibility.test.mjs: 14 passing cases covering mutual-query bounds, current contact gates, stale discovery, revoked consent, errors and transaction-retry revocation; delivery stays outside transaction retries.

--- integration_tests ---
dispatchCurrentEligibility.test.mjs: 17 real compiled callable/fake-Firestore cases, including 6 added in iterations 4–5.
  - handlers.emulator.mjs: 4 cumulative FULL-025 real-emulator cases written; two added for block-after-contact and moved-outside-radius; NOT EXECUTED locally.
  - dispatchContactDelivery.test.mjs: 10 production scheduled-handler/fake-Firestore cases; real sweep and pending-SMS entry points with in-memory FCM/fetch transports. Includes FULL-052 canonical-status cases. No live/provider traffic.

--- security_tests ---
Either block direction refuses without revealing blocker identity; database failure cannot become absence of a block.
  - Current skill, out-of-radius/missing/invalid/stale/future locations, revoked opt-in, missing poster and self-assignment refuse with no job/attempt mutation.
  - Malformed/multibyte-overlength/path/control identifiers and coerced/unsafe attempt numbers refuse before database access.
  - Reverse blocks discovered and blocks added after discovery/before immediate SMS suppress delivery; current channel opt-out and expired attempts drop queued contacts without a transport call.

--- test_results ---
2026-11-24: npm --prefix functions run build passed.
  - Final restored-code npm --prefix functions test: 2524 passed / 0 failed / 0 skipped; includes 347 callable/fake-Firestore cases.
  - Pure-core coverage gate after all production edits: 97.06% lines / 90.33% branches / 96.63% functions.
  - Four continuation sabotage checks rejected mutual-block/radius/refund-provenance/currency regressions (2/2/1/2 failed cases respectively); compiled output restored exactly.
  - Real emulator and Android integration remain unexecuted; no provider calls or financial enablement.
  - Final rerun: all 247 CI guard commands, separate callable suite 347/347, secret scan, emulator-file syntax and diff whitespace checks pass.
  - Iteration 6, 2026-11-24: TypeScript build and complete backend suite 2549/2549 pass, 0 failures/skips; 2192 core and 357 callable/adapter cases.
  - Pure-core coverage: 97.10% lines, 90.38% branches, 96.85% functions. New contact module: 100% lines/functions, 91.55% branches.
  - Four iteration-6 compiled mutations rejected reverse discovery/final authorization/channel consent/canonical SMS statuses with 2/14/4/6 failures; exact bytes restored. Final repository guard results are recorded in docs/FULL_SYSTEM_PROGRESS.md.
  - Iteration6 final: restored complete suite2549/2549; separate callable/adapter subset357/357; all248 distinct current CI guard commands including required YAML differential pass. Secret scan, emulator-file syntax and temporary-index whitespace check pass; original342 story objects unchanged.

--- limitations ---
Cross-job active assignment/exclusivity is unfinished; provider.busy alone is not an atomic cross-job reservation.
  - Real Firestore transaction races, actual Android acceptance and deployment remain unverified.
  - Contact permission is point-in-time; external FCM/SMS cannot be atomic with a subsequent block or preference write.
  - 90-second SMS fallback versus default 25-second attempt and one-minute sweeps prevents timely delayed fallback; FULL-053 tracks redesign. Expired attempts must not be revived.
  - Broader notification preference/history/outbox and delivery recovery remain FULL-028; this gate rechecks master/channel switches, not every notification setting.

--- blocker ---
None

--- verification_note ---
TESTING: assignment and contact-boundary regressions pass, including production scheduled-handler wiring with fake transports. Cross-job exclusivity, real Firestore races, Android and connected notification timing remain unverified.
====================================================================================================
ID: FULL-026
STATUS: NOT_STARTED
PRIORITY: P1
PHASE: 25
TITLE: Real provider directory
DEPENDS_ON: ['FULL-025']

--- problem ---
Live browsing still relies on seeded demo providers rather than real eligible workers.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Live browsing still relies on seeded demo providers rather than real eligible workers.

--- files_likely_affected ---
app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt

--- implementation ---


--- acceptance_criteria ---
Real provider directory works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-027
STATUS: NOT_STARTED
PRIORITY: P1
PHASE: 25
TITLE: Accurate location
DEPENDS_ON: ['FULL-026']

--- problem ---
Unknown distance must not be invented and location must respect accuracy and permission.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Unknown distance must not be invented and location must respect accuracy and permission.

--- files_likely_affected ---
app/src/main/java/com/example/data/remote/FirebaseService.kt

--- implementation ---


--- acceptance_criteria ---
Accurate location works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-028
STATUS: NOT_STARTED
PRIORITY: P1
PHASE: 25
TITLE: Durable notifications
DEPENDS_ON: ['FULL-024']

--- problem ---
Fire-and-forget push needs retryable durable state and truthful delivery semantics.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Fire-and-forget push needs retryable durable state and truthful delivery semantics.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Durable notifications works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-029
STATUS: IMPLEMENTING
PRIORITY: P1
PHASE: 25
TITLE: Reliable chat and pagination
DEPENDS_ON: []

--- problem ---
Local send can falsely succeed and the capped history omits older messages.

--- root_cause ---
Live Room preinsert, swallowed Firestore send failures, ignored Boolean and immediate draft clearing manufactured success; history is capped and intent recovery is not durable.

--- files_likely_affected ---
app/src/main/java/com/example/data/remote/FirebaseService.kt
  - app/src/main/java/com/example/data/remote/ChatSendCoordinator.kt
  - app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt
  - app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
  - app/src/main/java/com/example/ui/components/ChatDrawer.kt
  - app/src/main/java/com/example/ui/screens/MainScreen.kt
  - app/src/main/res/values/strings.xml
  - app/src/test/java/com/example/data/remote/ChatSendScenarios.kt
  - app/src/test/java/com/example/data/remote/ChatSendCoordinatorTest.kt
  - app/src/test/java/com/example/data/remote/ChatPerspectiveContractTest.kt
  - rules-test/firestore.rules.test.mjs
  - verification/kotlin-check/run-chat-tests.sh
  - verification/kotlin-check/runner/ChatSendAssertions.kt
  - app/src/main/res/values-sw/strings.xml
  - verification/kotlin-check/README.md
  - app/src/main/java/com/example/data/remote/ChatHistory.kt
  - app/src/main/java/com/example/data/remote/ChatIntentStore.kt
  - app/src/main/java/com/example/data/repository/RoomChatIntentStore.kt
  - app/src/main/java/com/example/data/db/Daos.kt
  - TASKS.md
  - audit/REVIEWER_30.md
  - app/src/main/java/com/example/ui/components/ChatThreadPanel.kt
  - app/src/test/java/com/example/data/remote/ChatHistoryScenarios.kt
  - app/src/test/java/com/example/data/remote/ChatHistoryTest.kt
  - app/src/test/java/com/example/data/ChatSenderIdentityF5SecurityTest.kt
  - app/src/test/java/com/example/ui/CriticalFlowComposeTest.kt
  - app/src/main/java/com/example/data/repository/RoomChatDraftStore.kt

--- implementation ---
Await acknowledgement end-to-end; no local human-message success insert. Preserve uid/job/text-scoped immutable retry intents in repository memory and share concurrent flights.
  - Firestore get-before-create at stable ID; exact four-field replay readback, no update fallback, authenticated uid checked before transaction and acknowledgement.
  - Composer awaits response, disables duplicate taps/quick actions/input, shows progress and unconfirmed outcome, and clears only acknowledged unchanged draft; capture conversation job in host.
  - Server-only100row history pages+lookahead, full timestamp/document-name cursor, bounded200live tail, shared uid-derived mapper, UTF-8/timestamp merge and explicit cached/error/retry UI.
  - Viewer/job-scoped collection resets, stable remembered read flow, moderation of actual selected older-page messages and malformed-timestamp errors rather than invented now.
  - Production atomic Room intent persistence at AWAITING_ACK before transport, exact acknowledged cleanup, no generic queue replay; cache purge invalidates earlier-session flights and authentication closes before local logout erasure.
  - Account/job-scoped Room composer drafts restore after dismissal/recreation; loading/saving failures are explicit and failed reads cannot overwrite recovery data. Exact text is durably flushed before transport, and matching draft+intent cleanup is one Room transaction. Draft access and acknowledgement serialize with private-cache purge; no automatic replay or success bubble.
  - A bounded, account/job-scoped read surfaces unconfirmed Room intents in the composer without transport; the user explicitly retries the immutable request ID. Normal Send is blocked when its exact text already has an unconfirmed intent, phone masking is retained, read failures fail closed, and local creation refuses a 201st unconfirmed intent.

--- acceptance_criteria ---
Reliable chat and pagination works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
Nine shared executable Kotlin scenarios; JUnit wrappers written. Local pure runner executes actual coordinator using compiler/coroutines with no Firebase/Android stubs.
  - Six source-contract methods executed with minimal JUnit declarations, NOT a JUnit or Android SDK run.
  - 21shared executable pure Kotlin scenarios pass (prior9+5persistence/session+7history); store port substituted, NOT a Room execution test.
  - Three Room regressions written in ChatSenderIdentityF5SecurityTest; Android JUnit not run locally.10source-contract methods executed using minimal JUnit declarations, not real JUnit.
  - Two additional shared pure coordinator scenarios pass locally: account-bound draft access/purge serialization and acknowledgement/purge ordering (23 total send/history scenarios). Four Room regressions and two Compose restoration/error/retry cases written; Android execution pending CI.
  - 2026-11-24: explicit same-identity recovery adds two pure coordinator cases (25 send/history scenarios total), a 200-intent Room cap regression and a pending-status-read-failure Compose regression; the new Room/Compose tests are written but not run locally.

--- integration_tests ---
Existing rules-test real-payload case expanded with missing-doc transactional create, exact read-only replay, conflict/concurrent-ID checks and unauthorized controls. Syntax checked, NOT RUN locally.
  - Full Android compile/unit/lint/R8 and Firebase SDK/Compose runtime/device workflow remain unverified for this slice.
  - Existing real rules read case expanded:205equal-time fixtures,200live boundary, exact older-page results, deleted cursor, participant controls and stranger denial. Syntax checked, NOT RUN locally.

--- security_tests ---
No unauthenticated send, no account-crossing success or shared intents; retained sender perspective/phone masking and append-only rules.
  - Two independent coordinator mutations forgetting retry ID/trusting changed account fail scenario runner; source restored by construction (mutated copies only).
  - Three independent copied-source mutations ignoring durable identity/dropping prior history/removing time order fail actual scenario runner; real Room and Firebase authority/lifecycle acceptance still required.
  - Signed-out/account-switch/private-cache generation checks prevent prior-session acknowledgement; no rule or monetary gate widened.
  - Recovery-list reads validate account/job/message identity and reject duplicate IDs; a stale card or malformed candidate cannot allocate a replacement identity or start transport. Same-text Send is blocked until the user uses the explicit retry action.

--- test_results ---
Production coordinator compiles under Kotlin2.2.10;9/9pure scenarios pass. Six source-contract checks pass with minimal JUnit declarations, no JUnit execution claim.
  - Unchanged backend2715/2715pass0fail/skip; real-rules syntax and chat-create contract guard pass. Android/Firestore execution acceptance pending.
  - Final253/253guard invocations pass after real Swahili/count corrections, no relaxed guard.9pure scenarios and6source contracts pass;2mutations rejected. Android/Firestore execution remains pending.
  - Iteration28 TypeScript build2715/2715backendpass0fail/skip;21pure Kotlin scenarios and10source-contract checks pass. Three Room regressions and expanded real Firestore query/rules assertions written, NOT RUN locally.
  - Iteration28 final253/253documentation guard invocations pass after removing retired uncalled ViewModel wrapper; secret/XML/rules-syntax checks pass.21pure Kotlin scenarios,10source contracts,3mutations rejected. Cumulative diff has5preexisting whitespace findings; actual Android/Room/Firestore execution pending.
  - PR238 CI found rules paging reference-bound rejection (214pass/1fail/13skip) and obsolete reservation rollback fixture (281pass/1fail). Production and rules cursor now use plain document ID; real Android SDK construction regression added. Collision control retained; rollback test stages both writes and injects real create precondition failure. Local build2715pass0fail/skip and installed Web SDK cursor construction pass; updated Android/emulator CI pending. IMPLEMENTING, NOT READY.
  - 2026-11-24 draft recovery atf9316eb: PR CI49874048705 and Android49874048577 SUCCESS, push CI49874036056 and Android49874036486 SUCCESS. Android compile/APK/unit/lint/JaCoCo/R8 pass, including8new tests (4Room,2pure wrappers,2Compose); real285handlers/215rules/Auth/SOS and backend2760 pass. Local23pure scenarios,2lock-removal mutations rejected,255documentation commands pass. Prior disabled-field selector failure corrected with zero-edit-actions AND disabled-Send assertions, not weakened. No physical-device/provider/deployment claim; IMPLEMENTING, NOT READY.
  - 2026-11-24 local explicit-recovery follow-up: Kotlin2.2.10 run-chat-tests.sh compiled the real pure coordinator/history sources and passed25/25 scenarios;10 ChatPerspectiveContractTest source checks passed with minimal JUnit declarations (not JUnit). UI-copy, test-registration, Room query-bound, story coverage/status, repository hygiene, Kotlin file-shape, chat-create contract, string XML parsing and partial Kotlin-stub checks passed (84 logic +41 callable-contract assertions). The new 201st-intent Room-cap and pending-status-read-failure Compose regressions are written but unrun; Android JUnit/Gradle, Room, Compose runtime, Firestore emulator/rules and device acceptance were not run. FULL-029 remains IMPLEMENTING/NOT READY.

--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.
  - Local JRE installed from PyPI enables pure Kotlin checks only; Android SDK/dependencies and emulator binaries unavailable through allowed download hosts. Real Android/Firestore/Compose/device checks remain required.
  - The drawer now surfaces the oldest unconfirmed message for the open account/job and retries only on explicit action; this is not a general multi-conversation recovery manager or a background outbox. The local chat-intent table is capped at 200 unconfirmed rows and refuses new sends at the cap until intents are reconciled. Logout/cache purge removes private recovery rows; no post-purge deduplication guarantee.
  - Crash after successful intent cleanup but before UI consumes acknowledgement has no durable UI receipt. Real Room/Android/Firestore/Compose/device/offline/query/index behavior remains unverified.
  - Legacy nonnumeric/malformed timestamps now surface errors and require review; concurrent archival changes during paging are not a snapshot-consistent export.
  - Unsent keystrokes require a completed local save; saving/error UI must not be mistaken for durable delivery. This restores the current composer, not a complete browser/manager for all historical uncertain intents. Physical-device/reconnect acceptance remains required.

--- blocker ---
None

--- verification_note ---
IMPLEMENTING: acknowledged send, disk-backed explicit same-identity recovery UI, cursor history and read/error UI connected. Kotlin2.2.10 pure runner 25/25 and10 source-contract checks pass with minimal JUnit declarations; guards and partial stubs pass. Room/Android/Gradle/Compose execution, Firebase/Firestore rules and device acceptance, plus durable post-ack UI receipt behavior remain unverified. NOT READY.
====================================================================================================
ID: FULL-030
STATUS: NOT_STARTED
PRIORITY: P1
PHASE: 25
TITLE: Executed secure recovery
DEPENDS_ON: []

--- problem ---
GRANTED recovery records do not actually restore credentials securely.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; GRANTED recovery records do not actually restore credentials securely.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Executed secure recovery works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-031
STATUS: NOT_STARTED
PRIORITY: P1
PHASE: 25
TITLE: Incapacity operator lifecycle
DEPENDS_ON: ['FULL-019']

--- problem ---
Reported incapacity lacks a complete authorized operator workflow.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Reported incapacity lacks a complete authorized operator workflow.

--- files_likely_affected ---
functions/src/workerIncapacity.ts

--- implementation ---


--- acceptance_criteria ---
Incapacity operator lifecycle works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-032
STATUS: NOT_STARTED
PRIORITY: P1
PHASE: 25
TITLE: Incapacity reference recovery
DEPENDS_ON: ['FULL-031']

--- problem ---
People need durable human-readable case reference and recoverable follow-up.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; People need durable human-readable case reference and recoverable follow-up.

--- files_likely_affected ---
functions/src/workerIncapacity.ts

--- implementation ---


--- acceptance_criteria ---
Incapacity reference recovery works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-033
STATUS: NOT_STARTED
PRIORITY: P1
PHASE: 25
TITLE: Incapacity timer clocks
DEPENDS_ON: ['FULL-031']

--- problem ---
Pause must freeze and safely resume authoritative clocks.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Pause must freeze and safely resume authoritative clocks.

--- files_likely_affected ---
functions/src/workerIncapacity.ts

--- implementation ---


--- acceptance_criteria ---
Incapacity timer clocks works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-034
STATUS: NOT_STARTED
PRIORITY: P1
PHASE: 25
TITLE: Operator backend
DEPENDS_ON: ['FULL-009', 'FULL-031']

--- problem ---
Operator case mutations must enforce capability and durable audit.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Operator case mutations must enforce capability and durable audit.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Operator backend works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-035
STATUS: NOT_STARTED
PRIORITY: P1
PHASE: 25
TITLE: Operator Android workflow
DEPENDS_ON: ['FULL-034']

--- problem ---
Reachable operator controls must reflect server capabilities and outcomes.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Reachable operator controls must reflect server capabilities and outcomes.

--- files_likely_affected ---
app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt

--- implementation ---


--- acceptance_criteria ---
Operator Android workflow works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-036
STATUS: TESTING
PRIORITY: P1
PHASE: 25
TITLE: KYC payload compatibility
DEPENDS_ON: []

--- problem ---
Android DOB/adult-confirmation fields conflict with the KYC rules allowlist.

--- root_cause ---
Android directly wrote DOB/affirmation outside the narrow Firestore create allowlist; no connected authoritative initial-submission API existed.

--- files_likely_affected ---
functions/src/kycSubmission.ts
  - functions/src/index.ts
  - app/src/main/java/com/example/data/remote/FirebaseService.kt
  - app/src/main/java/com/example/data/remote/CallableContracts.kt
  - app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt

--- implementation ---
Added App-Check-enforced/authenticated submitWorkerKyc callable; owner derives only from auth. Strict evidence-only schema, bounded distinct owner-private paths and existing server-clock age policy validate before transaction.
  - Transaction requires existing account, creates initial application and returns an exact identical SUBMITTED retry read-only. Changed evidence, legacy/reviewed/changes-required records cannot be silently replaced. Concurrent create/review conflicts re-read current state.
  - Android uses the typed callable, checks literal success and SUBMITTED receipt and preserves cancellation; failure UI no longer claims nothing was filed after a lost response. No direct rule expansion or approval/activation grant.
  - Canonical operator queue fields are independently tracked as FULL-054. Changes-required resubmission is FULL-037, not smuggled into initial submission.

--- acceptance_criteria ---
KYC payload compatibility works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
kycSubmission.test.mjs:4 validation/fingerprint/age/path/Android source-wiring cases executed.
  - CallableContractTest.kt:2 new typed-evidence/status-injection cases written, NOT EXECUTED locally.

--- integration_tests ---
callables/kycSubmissionFlow.test.mjs:11 real compiled callable/fake-Firestore cases, including actual operator queue query, exact retry, duplicate/conflicting concurrent requests, interrupted commit and reviewer-wins race.

--- security_tests ---
Unauthenticated and foreign/URL/traversal/nested/duplicate paths rejected; caller cannot supply owner, status, review or activation fields.
  - Existing approved/rejected/under-review/changes-required documents remain unchanged. Missing account cannot create orphan. Transaction errors never produce success receipt.
  - Firestore/Storage rules unchanged; App Check runtime guard and contract parity remain enforced. Fake invocation does not itself prove live App Check or deployed rules.

--- test_results ---
Iteration8: TypeScript build and full2577/2577 backend tests pass (2201 core+376 callable), no failures/skips.
  - Core97.01/90.46/96.76,index50.32/63.76/53.65,whole78.55/85.88/85.88 line/branch/function coverage; not whole-system verification.
  - Three compiled mutations rejected queue-status drift3,age bypass2,review overwrite6; exact bytes restored.
  - Iteration8 final restored backend2577/2577, separate callable376/376, all248 check_* commands and live coverage-document report pass. Secret scan, syntax, compiled parity and temporary-index whitespace pass. Original342 story objects and Firestore/Storage rules unchanged. Latest Android/emulator/deployed verification not performed.

--- limitations ---
Android compile/JVM/device and real emulator/App Check/Storage integration for these edits are unexecuted locally. No deployment/provider call.
  - Path validation establishes ownership-shaped references, not blob existence, identity authenticity, complete required document set or final KYC approval. Twelve-photo bound is technical, not a document-completeness policy.
  - A retry with newly uploaded/different photo paths is not the identical request and is refused rather than silently replacing evidence. Recovery after re-upload and reviewed/changes-required resubmission remain FULL-037/operator lifecycle work.
  - Legacy direct-write create rules remain narrow and unchanged; older APKs still sending the rejected DOB payload need rollout. Approval and activation remain operator/server-authoritative.

--- blocker ---
None

--- verification_note ---
TESTING: initial Android-to-callable payload path, protected transaction and local regressions implemented; no resubmission/training completion or real Android/emulator/deployed verification claimed.
====================================================================================================
ID: FULL-037
STATUS: TESTING
PRIORITY: P1
PHASE: 25
TITLE: KYC changes-required resubmission
DEPENDS_ON: ['FULL-036']

--- problem ---
Owner cannot reliably resubmit a changes-required application.

--- root_cause ---
Direct owner updates are denied; initial submission intentionally refuses existing reviewed documents, and Android had no revision-checked correction API.

--- files_likely_affected ---
functions/src/kycSubmission.ts
  - functions/src/index.ts
  - app/src/main/java/com/example/data/remote/FirebaseService.kt
  - app/src/main/java/com/example/data/remote/CallableContracts.kt
  - app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt
  - app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
  - app/src/main/java/com/example/ui/components/AccountCenterSheets.kt

--- implementation ---
Added authenticated/App-Check owner-only state snapshot and evidence-only resubmitWorkerKyc with exact Firestore seconds:nanoseconds revision. No caller-selected account or status.
  - Correction transaction requires existing account and exact owner CHANGES_REQUIRED revision; atomically archives prior review metadata/fingerprints in deterministic correctionReceipts on protected parent and resets canonical queue/legacy submission fields. Removes old active review fields, no training/activation grant.
  - Identical lost-response retry is read-only only while same correction/evidence remains current SUBMITTED; stale, changed, reviewed, approved/rejected or foreign records refuse.
  - Android fetches authoritative state before upload, fails closed on lookup error/pending/closed state, forwards revision via repository/typed callable and confirms server receipt. Sheet hides upload for closed/pending states.
  - History remains on parent document to avoid new orphan descendants; no extra DOB/photo archive.32-receipt technical bound fails closed without history loss.

--- acceptance_criteria ---
KYC changes-required resubmission works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
One executed Android source-wiring regression in kycSubmission.test.mjs (not Kotlin compilation).
  - Two new CallableContractTest.kt cases written for required revision and no arbitrary owner selector; NOT EXECUTED locally.

--- integration_tests ---
12 actual compiled correction/state callable tests against existing FakeFirestore: state/auth/queue/history/retry/stale/closed/foreign/schema/age/path/concurrent/interrupted/review-race/bounds/missing rows.
  - Two real-Firestore handler duplicate/conflicting race tests written in handlers.emulator.mjs; NOT EXECUTED locally.

--- security_tests ---
Auth-derived owner; strict evidence schema, server age and owner-private path checks; exact revision transaction; closed/reviewed states refuse. No client rules broadened.
  - Atomic in-document review receipt and evidence replacement; failed update leaves original row; exact retry performs no write. History malformed/technical-bound checks fail closed.
  - One Firestore-rules test for owner history forgery/erasure and stranger/anonymous reads written, NOT EXECUTED locally. App Check runtime configuration is not deployed verification.

--- test_results ---
Iteration9 build and2590/2590 backend tests pass (2202 core+388 callable), separate388/388 callable subset; no failures/skips.13 new Node cases.
  - Coverage line/branch/function: core96.68/90.46/96.48,index50.40/64.17/54.04,whole78.61/85.92/85.98; core does not execute KYC persistence.
  - Compiled mutations rejected stale-revision bypass1, closed-state bypass1, history omission3; exact bytes restored. Final gates recorded in progress report.
  - Final restored2590/2590 backend and388/388 callable subset pass;248 locally runnable check_* commands, separate live coverage-doc, secret/syntax/parity/preservation/temp-index whitespace pass. Real lint report gate unrun without Gradle artifact; original342 stories and rules unchanged.

--- limitations ---
No Java/Android SDK/emulator/device/deployed verification locally; two Kotlin, two emulator-race and one rules test written/unrun. Fake transactions do not prove real Firestore concurrency.
  - Path shape does not establish blob existence/authentic identity/complete required document set. Real operator/Android/Storage/App-Check and parent account-rights/retention execution remain unverified.
  - 32-receipt cap is technical; reaching it needs operator assistance, never silent history erasure. Firestore document-size failure must remain unconfirmed, not success.
  - Android does not persist a replayable pending request across process death. A failed response is unconfirmed; current pending state prevents reupload replacement. No rejection reopening, training completion or activation granted.

--- blocker ---
None

--- verification_note ---
TESTING: versioned owner correction and Android caller source implemented with local backend regressions; real Android/emulator/Storage/operator/lifecycle verification remains open.
====================================================================================================
ID: FULL-038
STATUS: IMPLEMENTING
PRIORITY: P1
PHASE: 25
TITLE: Authoritative training
DEPENDS_ON: ['FULL-037']

--- problem ---
Room-only training cannot satisfy backend worker_training activation gate.

--- root_cause ---
Room-only finish marked local training/profile complete and announced activation eligibility, but no server completion was recorded. UI trusted Room status; three global first-row training collectors were not owner-scoped.

--- files_likely_affected ---
functions/src/index.ts
  - app/src/main/java/com/example/data/remote/WorkerTrainingStatus.kt
  - app/src/main/java/com/example/data/remote/FirebaseService.kt
  - app/src/main/java/com/example/data/remote/CallableContracts.kt
  - app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt
  - app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
  - app/src/main/java/com/example/ui/components/AccountComplianceDialog.kt
  - app/src/main/java/com/example/ui/screens/MainScreen.kt

--- implementation ---
Read-only auth/App-Check getMyWorkerTrainingState accepts no selector/evidence; returns only exact canonical protected server status. Missing is NOT_STARTED; malformed is UNCONFIRMED; read errors propagate. No writes or grants.
  - Android finish action now refreshes server status only; no Room COMPLETED write, hardcoded profile true or activation-ready notification. Exact server completion alone populates profile training fact; unknown clears legacy self-written completion.
  - Typed strict status parser, owner/response-generation guards before caching/rendering, UID-switched local-study flow replacing three global collectors. Local legacy COMPLETED is ignored for verified-completion display; local module ticks labelled study notes.
  - No curriculum, duration enforcement, completion writer, operator attestation or backend activation policy was invented; this remains partial implementation.

--- acceptance_criteria ---
Authoritative training works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
WorkerTrainingStatusTest.kt:3 parsing/evidence cases; CallableContractTest.kt:1 owner/read-only contract; WorkerPrivilegeGrantN6Test.kt:2 new completion/revocation cases. All WRITTEN NOT EXECUTED locally.
  - Prior unsafe offline cached-training assertions strengthened to deny unknown training; existing no-local-writer count/placement test retained and strengthened with server/owner/latest-response checks.

--- integration_tests ---
trainingAuthorityFlow.test.mjs:8 actual compiled read-only callable/fake-Firestore cases +1 Android source-wiring regression, executed.
  - TrainingAuthorityComposeTest.kt:2 new local-vs-server completion UI cases; handlers.emulator.mjs:1 real-Firestore readback case. WRITTEN NOT EXECUTED locally.

--- security_tests ---
Authentication before reads; no arbitrary account selection or client completion evidence; only owner protected status returned, no notes/profile fallback. Missing/malformed/error/repeated/concurrent/revoked states safe and no writes.
  - Unknown/failed Android training lookup denies local training grant; account/latest-response checks prevent delayed response attribution. Source/contract tests do not prove async Android execution.
  - Existing owner training-write-denial rules unchanged; no rule expansion, activation, financial or provider change.

--- test_results ---
Iteration10 TypeScript build and2599/2599 backend tests pass (2202 core+397 callable), separate397/397 callable subset, no failures/skips.9 new Node cases; all9 targeted failed before implementation.
  - Coverage line/branch/function: core96.68/90.46/96.48,index50.45/64.51/54.17,whole78.62/85.95/85.99. Three compiled mutations rejected auth bypass1/foreign record4/completion coercion1; exact bytes restored.
  - Final restored2599/2599 backend and397/397 callable subset, core floor, all248 runnable check_* commands, live coverage-doc, secret/syntax/parity/preservation/temp-index whitespace pass. Real lint artifact gate unrun. Original342 stories/rules and requirement prefix preserved; no Android/emulator execution or readiness upgrade.
  - 2026-11-24 isolated recovery snapshot (source-only): Functions build, lint, and freshness checks passed; the selected 12-file callable suite passed 119/119, and KYC vocabulary plus secret-scan checks passed. The full Functions suite first exposed one stale static assertion: the test expected the removed source expression `trainingCompleted = trainingStatus == WorkerTrainingStatus.COMPLETED`, while the current FirebaseService expression is `trainingCompleted = trainingState.status == WorkerTrainingStatus.COMPLETED`. Updated only the test expectation to match the current fail-closed server-state implementation; rerun `npm test` passed 3,051/3,051. This was a Node/Functions test on an isolated copy of the dirty source tree, not Kotlin compilation, Android/JVM/device, Firestore-emulator, provider, deployed-service, or worker-activation evidence. FULL-038 remains IMPLEMENTING; trusted training evidence/completion criteria remain open.

--- limitations ---
IMPLEMENTING only. No connected authoritative curriculum/version/assets, duration/attendance/assessment validation, operator certification/completion writer or completion evidence/provenance delivered.
  - Eight new Kotlin and1 emulator case written/unrun locally; no Java/SDK/device/deployed App Check or real integration execution. Fake/source coverage is not Android concurrency or live backend verification.
  - Canonical protected status readback is a point-in-time observation, not proof of programme duration/evidence or a continuous listener. Existing backend activation prerequisite read/write concurrency and KYC/activation local caching remain outside this slice.
  - New endpoint must deploy before client rollout or training stays unconfirmed. No deployment/provider/commit/push performed; no completion/activation policy invented.

--- blocker ---
None

--- verification_note ---
IMPLEMENTING: safe server-status readback and removal of false local completion delivered; authoritative training completion workflow and connected verification still unfinished.
====================================================================================================
ID: FULL-039
STATUS: IMPLEMENTING
PRIORITY: P0
PHASE: 25
TITLE: Client-write security audit
DEPENDS_ON: ['FULL-036']

--- problem ---
Audit all client writes against authoritative server ownership and payloads.

--- root_cause ---
Provider client create/update overrides allowed privileged tokens to bypass callable prerequisites and audit; local provider sync also published its own verified-resident badge. Other direct-write sinks remain under audit. Quote update allowed the job.monitor client to rewrite any field, while fresh-author or monitor deletion could erase the stored terms; neither is an audited server workflow. Quote create did not restrict lifecycle or fields, allowing pre-decided or authority-bearing documents despite update denial. KYC legacy intake bypassed callable validation; reviewer clients could rewrite KYC/training decisions without audited workflows, while direct deletion allowed decision reset. Unused nested verification records still granted reviewer-client writes, while an unused Android guarantor overload retained direct writes and delete/recreate despite restrictive rules.

--- files_likely_affected ---
firestore.rules
  - app/src/main/java/com/example/data/remote/FirebaseService.kt
  - functions/test/providerClientBoundary.test.mjs
  - rules-test/firestore.rules.test.mjs
  - docs/security/CLIENT_WRITE_AUDIT.md
  - functions/test/quoteClientBoundary.test.mjs
  - functions/test/rulesCollectionRoleMatrix.test.mjs
  - functions/test/identityDecisionClientBoundary.test.mjs
  - scripts/check_kyc_vocabulary.mjs
  - app/src/test/java/com/example/data/remote/SecurityRulesInvariantsTest.kt
  - functions/test/identityLegacyClientBoundary.test.mjs

--- implementation ---
Provider creates/updates are owner-only and restricted to eight catalogue keys with bound payload id; client admin overrides removed. Direct deletes denied to avoid erasing safety/trust state; authoritative server erasure remains separate.
  - Android provider sync requires current owner, omits isVerifiedResident, uses owner document id, retains merge and cancellation. Server Admin SDK writers remain unaffected.
  - Documented remaining literal Android direct-write inventory, unreviewed surfaces and rollout/historical trust-data limitations. Provider and stored-quote mutation slices are not the completed audit.
  - Iteration16 denies every client update/delete to job_quotes, including legacy/all role-scoped admins and freshly authenticated author. Quote read/create expressions unchanged; Admin SDK blocked-contact deletion and account-erasure paths remain unaffected.
  - Traced Android submit/respond to Room, optional server arithmetic and local status/assignment/notification writes; no connected Firestore quote decision or withdrawal endpoint exists. No new endpoint, policy, fee or successful server-acceptance claim invented.
  - Removed job_quotes from the helper-wiring role table because canMonitorJobs no longer appears in its rules. Dedicated source contracts retain existing author/job-owner/isAdmin read checks and deny all stored-quote mutations; no read privilege widened.
  - Iteration17 quote create additionally requires explicit PENDING and a13-key proposal-only allowlist; optional payload id matches document id, respondedAt absent/integer0, display strings and submittedAt safe nonnegative integer when supplied. Minor total is positive safe integer; positive rate/hours have the shared safe numeric ceiling.
  - Existing quote eligibility/moderation/licence/worker/job-binding and fee-stamp consistency predicates retained; reads and client update/delete denials unchanged. Optional proposal metadata stays compatible; no Android Firestore writer, quote decision or fee policy invented. This is not price arithmetic, authoritativeness of client time/stamp or full quote submission acceptance.
  - Iteration18 denies every client create/update/delete on worker_kyc and worker_training, preserving owner/reviewer reads and server SDK workflows. Android comments and Kotlin expectations corrected; dead legacy client helper removed and vocabulary guard accepts explicit complete mutation denial only when approval readers cover server status. No Android behavior or server training writer invented.
  - Iteration19 closes users/{uid}/verification client writes including reviewers, preserves owner/reviewer reads, retires unused workerId/Boolean Android guarantor overload to side-effect-free false and removes its private delete/recreate helper. Live repository/typed callable/SDK workflows unchanged; no replacement endpoint invented.

--- acceptance_criteria ---
Client-write security audit works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
Six Node source-contract regressions: initial0pass6fail, implementation6/6pass. These are source checks, not rules execution.
  - Four new quote SOURCE-contract cases: baseline1pass3fail, final4pass; no Firestore evaluator or Kotlin runtime claimed. Covers update/delete denial, existing read/create gates and negative emulator-fixture alignment.
  - Iteration17 adds5 SOURCE cases to quoteClientBoundary: expanded baseline4pass5fail ->9pass. Checks actual schema invocation/allowlist, explicit pending/zero response, id binding, safe numeric representation and optional metadata types. No rules interpreter/evaluation claimed.
  - Iteration18 identityDecisionClientBoundary6 SOURCE tests:2pass4fail baseline ->6pass; vocabulary guard16 selftests. Not rules/Kotlin execution.
  - Iteration19 adds4 identityLegacyClientBoundary SOURCE contracts:2pass2fail baseline ->4pass; unchanged read/live-callable controls. Not Kotlin or rules execution.

--- integration_tests ---
Six new real Firestore actor-matrix rules cases WRITTEN NOT RUN locally, including owner/legacy-admin/all7 role-scoped admin claims, privileged create/update/remove/replace, delete, cross-owner, id spoof and anonymous writes, with ordinary owner edit/create positive controls.
  - Three new quote actor-matrix/control rules cases WRITTEN NOT RUN locally; strengthens2 prior unsafe admin-update/fresh-author-delete success assertions to denial. Legacy/empty-role/all7 role-admin updates, arbitrary term/job/worker/status/stamp patches, pending/accepted deletion for all actor classes and read/create success controls.
  - Iteration17 adds3 real rules cases WRITTEN NOT RUN locally: pre-decided/missing/malformed statuses and nonzero response refusal; unknown authority fields/id injection for worker and privileged own-worker controls; invalid numeric/display/time values with minimal, optional-metadata/stamped and fractional-rate positive controls.
  - Iteration18 adds3 real-rules actor/read/server-control cases WRITTEN NOT RUN; legacy/all7 role claims cannot submit/certify/rewrite/delete KYC/training directly, owner/reviewer reads remain;4 stale direct admin/owner success expectations changed to denial. Rules-disabled controls are not callable authorization/erasure evidence.
  - Iteration19 adds2 real-rules actor/read/server-control cases WRITTEN NOT RUN: nested verification create/update/replace/delete denied for anon/owner/stranger/legacy/all7 roles, unchanged owner/reviewer-only reads and surviving document checked. Existing Kotlin invariant updated, unrun locally.

--- security_tests ---
Replaced obsolete success expectations for direct admin reputation writes and fresh-owner provider deletion with refusal assertions; legitimate own catalogue payload remains allowed.
  - No client permission broadened. Actual rules evaluation and Android runtime still require execution.
  - Rules-source mutation probes reintroduced admin update and fresh-author deletion separately:1 failure each, exact original bytes restored. Query/create/read and every other collection rule preserved byte-for-byte; source tests are not emulator evidence.
  - Iteration17 six separate rules-SOURCE mutations (unwire schema, remove PENDING, remove id binding, loosen integral minor total, allow authority field, allow response time) each fail1; exact bytes restored. Rules syntax check only, not compilation/emulator proof.
  - Iteration18 six source mutations separately reinstate reviewer create/update/delete: KYC1/2/2 failing tests, training1/1/1; original bytes exactly restored. No rules evaluation claimed.
  - Iteration19 four separate SOURCE probes (reviewer write grant, legacy fabricated success, legacy consent effect, repository retired-overload wiring) each fail1; exact original bytes restored.
  - PR237 corrects nested verification read expectation: empty adminRoles is legacy full-admin per existing server/rules policy and must succeed; malformed non-list/unknown-role claims denied. No rules or SDK write-grant change.

--- test_results ---
Iteration13 full2627/2627 backend tests pass=2208 core (including6 source-contract tests)+419 callable; no failures/skips. Rules test file syntax passes; actual emulator/JVM unavailable.
  - Final iterations13–14 backend2640/2640,432/432 callable subset, core coverage floor, live coverage-doc and248 runnable CI guard commands pass. Secrets/syntax/isolated125-JS parity/52-file temp-index whitespace and preservation pass. Gradle compile invocation blocked before compilation by missing JAVA_HOME/java (exit1); real Android/rules/handler/device/deployed checks remain unverified. No readiness upgrade or commit/push/deploy.
  - Iteration16 TypeScript build PASS,2658/2658 backend=2212core+446callables,446/446 separate subset,0fail/skip. Core96.68/90.46/96.48 and90/80/90 floor unchanged. New quote4/4 SOURCE cases pass. Real rules and connected Android/deployed checks still unverified for this patch.
  - Iteration17 TypeScript build PASS;2663/2663 backend=2217core+446callable,0fail/skip;446/446 separate callable subset; unchanged96.68/90.46/96.48 core and90/80/90 floor. New quote source suite9/9 (5 added); real rules/Android/deployed acceptance unrun locally for this patch.
  - Iteration18 TypeScript build and2669/2669 backend=2223core+446callable pass0fail/skip; core floor unchanged96.68/90.46/96.48. Six identity SOURCE cases pass. Real rules/Kotlin/operator/deployed checks unrun locally; no readiness upgrade.
  - Iteration19 TypeScript build and2673/2673 backend=2227core+446callable pass0fail/skip; unchanged core96.68/90.46/96.48 and90/80/90 floor. Four new SOURCE cases pass. Real rules/Kotlin/operator/deployed acceptance unrun locally.
  - PR237 initial pull_request CI49728001917:214runnable rules pass1contradictory empty-role read expectation fails;13Storage gated. Corrected expectation plus malformed-claim denials syntax checked; actual rerun pending before merge.
  - PR237 final2c4ee89: all21checks green, pushCI49730064156/PRCI49730072374 plus Android49730064047/49730072362; mergedcdcf442. Prior correction rerun-pending note superseded. No device/provider acceptance or overall completion inferred.

--- limitations ---
IMPLEMENTING: provider and quote create/update/delete boundaries narrowed; quote read-role policy, authoritative creation/selection/block-consent/provenance, historical records and other direct-write/dynamic/Storage/job/dispute/admin/identity/recovery/cache sinks remain unfinished.
  - No real Firestore rules/Android/device execution locally. New rules must not deploy until tested. Updated Android payload must precede rules restriction; old APK provider sync including isVerifiedResident will be refused.
  - Historical forged badges/reputation and current UI trust in old records are not reconciled. No new verification writer or catalogue operator mutation endpoint invented.
  - Client provider deletion intentionally retired in favor of server account erasure, whose financial/privacy blockers are separately unfinished. No deployment/provider/commit/push.
  - No connected quote submission/acceptance/rejection/withdrawal workflow certified. Existing local success notification copy/Room price and assignment are not canonical server agreement; FULL-024 remains NOT_STARTED. Denying client mutation does not reconcile historical altered/deleted quotes or implement an operator endpoint.
  - Quote create schema is a client proposal, not canonical acceptance or price arithmetic. It does not prove rate*hours equals total, stamp/time provenance, actual limits/product eligibility, duplicate/idempotency, pause/block consent, server receipt or reconciliation of historical pre-decided documents. New schema intentionally refuses old nonconforming create payloads after rollout; real rules/operator compatibility must precede deployment.
  - KYC/training boundaries deny clients, not complete workflows. No production training completion writer exists; FULL-038 approved programme/evidence/operator flow unfinished. Manual client certification/direct erasure intentionally refused; preserve server erasure/hold gates and review compatibility before rollout. Historical decisions and other direct-write sinks/read policies remain open.
  - Unused nested verification writes denied, but historical records/erasure inventory not reconciled. Retired guarantor direct overload intentionally returns false; no live caller found. Live typed callable and repository untouched, including existing response defaults: canonical receipt/idempotency validation remains open, not certified by this retirement.

--- blocker ---
None

--- verification_note ---
IMPLEMENTING: provider/quote/KYC/training boundaries and unused identity-write routes narrowed; real rules/Kotlin/operator/deployed checks, historical data, guarantor receipt validation, training completion writer, canonical quote workflow and remaining sinks open. NOT READY.
====================================================================================================
ID: FULL-040
STATUS: IMPLEMENTING
PRIORITY: P0
PHASE: 25
TITLE: Dispute callable boundary
DEPENDS_ON: ['FULL-019', 'FULL-039']

--- problem ---
Direct dispute writes bypass transactional freeze and audit.

--- root_cause ---
Live submitDispute used local-first full-document Firestore mirroring despite an existing server filing callable; rules also let operator clients mutate/delete disputes directly. Pending mirrors could replay stale case state; transport failure copy falsely claimed nothing was recorded.

--- files_likely_affected ---
functions/src/index.ts
  - firestore.rules
  - app/src/main/java/com/example/data/remote/FirebaseService.kt
  - app/src/main/java/com/example/data/remote/DisputeFilingReceipt.kt
  - app/src/main/java/com/example/data/remote/SafetyOutcomes.kt
  - app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt
  - app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt
  - app/src/main/java/com/example/ui/screens/MainScreen.kt
  - functions/test/callables/disputeClientBoundaryFlow.test.mjs
  - rules-test/firestore.rules.test.mjs
  - functions/test/handlers.emulator.mjs

--- implementation ---
Direct dispute creates/updates/deletes denied to all clients, including legacy/role-scoped admin tokens. Reads unchanged. Admin SDK callables remain the mutation authority.
  - Live ViewModel filing now uses the existing server callable first, no local dispute/status/notification fabrication, no local duplicate gate, no automatic mirror retry. Unsupported evidence attachment requests explicitly refuse rather than discard evidence. UID and response-generation checks guard UI attribution. Strict stored party ids are required before filing; neither booleans/numbers nor whitespace/path-bearing ids may be coerced into canonical respondents, including transaction revalidation.
  - fileDispute request accepts only jobId/category/description and validates path/type/schema before business reads. Receipt includes canonical job/reporter/respondent; Android parser validates exact binding/status/id/deadline before projecting a filed result.
  - Repository caches only confirmed canonical receipt, does not overwrite newer cache state, does not reinterpret projection failure as server refusal. Cancellation propagates. Legacy create/mirror entry points return false and local-only decision method refuses.
  - Legacy SYNC_DISPUTE pending actions preserved as FAILED with original payload/count and local record, never replayed/deleted or claimed delivered. Historical reconciliation is separate.

--- acceptance_criteria ---
Dispute callable boundary works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
Three DisputeFilingReceiptTest Kotlin cases WRITTEN NOT RUN locally; prior PendingActionDrainTest mirror-success expectation strengthened to preservation/no-replay/dead-letter behavior, also unrun.

--- integration_tests ---
Nine executed compiled callable/fake-Firestore cases plus4 source-contract checks. Initial12-case red baseline5pass7fail; later malformed-party regression0pass1fail; expanded13/13pass. Fake competing-commit test forces deterministic interference, not a real parallel scheduler.
  - Two new real Firestore handler tests for response loss and request-authority injection, two existing receipt tests strengthened. Two new rules actor-matrix cases; legacy direct-write success expectations strengthened to denials. All latest real rules/emulator cases WRITTEN NOT RUN locally.

--- security_tests ---
Auth/party checks, strict selector/authority schema, noncoerced stored party ids, canonical server parties, lock duplicate/changed-party/interrupted/lost-response behavior and source wiring tested. Compiled mutations rejected request injection1/unbound respondent2/stored-party bypass1 cases, exact restoration.
  - Client decision/status/notification fabrication and legacy retry producer/consumer retired. Read-only party access retained in rules matrix positive controls. No permission broadening.

--- test_results ---
Latest backend2640/2640 passes=2208 core (including6 provider source-contract cases)+432 callable (including9 new filing runtime and4 source-contract cases), no failures/skips. TypeScript build passes.
  - Coverage line/branch/function: core96.68/90.46/96.48,index51.48/65.85/55.34,whole78.98/85.97/86.18; index15273/38494 compiled lines. Source coverage is not Android/rules execution.
  - Final iterations13–14 backend2640/2640,432/432 callable subset, core coverage floor, live coverage-doc and248 runnable CI guard commands pass. Secrets/syntax/isolated125-JS parity/52-file temp-index whitespace and preservation pass. Gradle compile invocation blocked before compilation by missing JAVA_HOME/java (exit1); real Android/rules/handler/device/deployed checks remain unverified. No readiness upgrade or commit/push/deploy.

--- limitations ---
IMPLEMENTING only: this closes direct-client mutation paths in the working tree, not FULL-019 atomic dispute/financial settlement. Filing lock does not itself prove payout/freeze serialization. No new financial effects or policy invented.
  - No local Java/SDK/real Firestore rules/Android runtime/device/deployed verification. Three new Kotlin cases and strengthened queue case unrun. Backend receipt must roll out before new client; client migration/replay retirement before rule restrictions. Old APK mirrors will be denied, intentionally.
  - Unknown filing response can leave a durable case with no returned id and missing best-effort respondent notice; check existing cases before retrying. No request-id recovery/outbox, full server case readback, historical queue reconciliation or evidence intake delivered.
  - Server-confirmed case may fail local caching (success still reflects server receipt); local cache reconciliation is unfinished. Local deadlines/evidence/operator full lifecycle display still open. No deployment/provider/commit/push.

--- blocker ---
None

--- verification_note ---
IMPLEMENTING: server-first client filing and deny-direct-mutation boundary delivered with bound receipts and safe legacy replay retirement; FULL-019 financial serialization, real integration and historical recovery remain open.
====================================================================================================
ID: FULL-041
STATUS: NOT_STARTED
PRIORITY: P0
PHASE: 25
TITLE: Authentication audit
DEPENDS_ON: ['FULL-030', 'FULL-039']

--- problem ---
Recovery, claims and session mutations require actual security regression tests.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Recovery, claims and session mutations require actual security regression tests.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Authentication audit works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-042
STATUS: IMPLEMENTING
PRIORITY: P1
PHASE: 25
TITLE: Complete data export
DEPENDS_ON: ['FULL-029']

--- problem ---
Caps silently truncate records and modern payouts/nested chat are omitted.

--- root_cause ---
Confirmed connected callable used capped queries and omitted current financial/nested chat data; preparation was falsely marked delivered, was race-prone and blocked lost-response retry.

--- files_likely_affected ---
functions/src/dataRights.ts
  - functions/src/subjectExport.ts
  - functions/src/index.ts
  - functions/test/subjectExport.test.mjs
  - functions/test/callables/subjectExportFlow.test.mjs
  - functions/test/handlers.emulator.mjs
  - app/src/main/java/com/example/data/remote/CallableContracts.kt
  - app/src/main/java/com/example/data/remote/FirebaseService.kt

--- implementation ---
Connected document-name cursor collection of every listed query, bounded by 5000 rows/256 queries/4MiB; overflow or unavailable pages fail the entire response before preparation writes.
  - Canonical/legacy payouts, own collections and quotes, refunds discovered through owned jobs and nested participant chat added; fixed financial/chat projections and guarantor redactions. Manifest explicitly lists omissions and lack of snapshot consistency; no full-account completeness claim.
  - Transactional preparation with metadata-only content-bound receipts and mandatory audit; unchanged retries reuse receipt/time without extra writes. Explicit owner receipt acknowledgement alone marks DELIVERED and is idempotent; superseded receipts fail.
  - Final transaction rechecks verification and exact parent-job membership. Cancel/operator decisions and same-day request creation are transactional; duplicates cannot overwrite verification, deadlines, cancelled/delivered states. No sensitive export artifact stored.
  - Existing Android request adapter/typed registry accepts optional explicit acknowledgement; no automatic acknowledgement, new self-service export UI or completed delivery acceptance claimed.

--- acceptance_criteria ---
Complete data export works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
10 direct compiled collector tests over FakeFirestore: old caps, modern/legacy/foreign finance, nested chat, duplicate IDs, deleted cursor/exact page EOF, record/query/UTF8 byte bounds, unavailable page, manifest and malformed projected values.

--- integration_tests ---
16 compiled production-callable FakeFirestore tests cover gates, independent verification, metadata/audit, interrupted response retry, explicit/stale/foreign acknowledgement, concurrency, cancellation and role revocation, mandatory audit rollback/recovery, duplicate requests and terminal operator controls.
  - Existing real Firestore handler case expanded with205messages, current/foreign payout and refund, actual cursor paging and explicit acknowledgement/retry; written and syntax checked, awaits CI execution.

--- security_tests ---
No client subject/job list, provider contact, financial state mutation, expanded rules, provider response/phone disclosure, third-party guarantor identifier or copied export artifact. New audit-failure cases exercise both metadata and acknowledgement rollback.

--- test_results ---
Local TypeScript build and2741/2741backend=2251core+490callable pass0fail/skip;26new cases. Core coverage96.68/90.65/96.45; entry54.06/67.95/60.05; whole80.21/86.03/87.33 line/branch/function. Gates/pins increased, not relaxed. Android and changed real-emulator CI pending.

--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.
  - Independent fail-closed safety slice; FULL-029/FULL-042 dependency completion is not inferred. Both stories remain IMPLEMENTING and overall NOT READY.
  - Not a complete account inventory: manifest names identity/training, agreements/reviews/safety/operator records, blob contents, historical assignment paths and other unlisted fields requiring operator review.
  - No database-wide snapshot, immutable saved export or asynchronous oversized-artifact delivery. Concurrent data changes produce a newly audited receipt; latest explicit acknowledgement only. Owner acknowledgement does not prove file storage, reading or fulfilment of omitted categories.
  - No device/offline/support-assisted delivery acceptance or approved retention-period change; legal policy and deletion-discovery/financial blockers remain separate.

--- blocker ---
None

--- verification_note ---
IMPLEMENTING: bounded non-silent listed-query export and recoverable audited preparation/explicit receipt acknowledgement connected;2741backend pass. Full inventory, real emulator/Android/runtime/support workflow and retention/deletion acceptance remain open. NOT READY.
====================================================================================================
ID: FULL-043
STATUS: IMPLEMENTING
PRIORITY: P1
PHASE: 25
TITLE: Recoverable export delivery
DEPENDS_ON: ['FULL-042']

--- problem ---
Concurrent requests and pre-response DELIVERED marking lose reliable delivery.

--- root_cause ---
Confirmed connected callable used capped queries and omitted current financial/nested chat data; preparation was falsely marked delivered, was race-prone and blocked lost-response retry.

--- files_likely_affected ---
functions/src/index.ts
  - functions/src/subjectExport.ts
  - functions/test/subjectExport.test.mjs
  - functions/test/callables/subjectExportFlow.test.mjs
  - functions/test/handlers.emulator.mjs
  - app/src/main/java/com/example/data/remote/CallableContracts.kt
  - app/src/main/java/com/example/data/remote/FirebaseService.kt

--- implementation ---
Connected document-name cursor collection of every listed query, bounded by 5000 rows/256 queries/4MiB; overflow or unavailable pages fail the entire response before preparation writes.
  - Canonical/legacy payouts, own collections and quotes, refunds discovered through owned jobs and nested participant chat added; fixed financial/chat projections and guarantor redactions. Manifest explicitly lists omissions and lack of snapshot consistency; no full-account completeness claim.
  - Transactional preparation with metadata-only content-bound receipts and mandatory audit; unchanged retries reuse receipt/time without extra writes. Explicit owner receipt acknowledgement alone marks DELIVERED and is idempotent; superseded receipts fail.
  - Final transaction rechecks verification and exact parent-job membership. Cancel/operator decisions and same-day request creation are transactional; duplicates cannot overwrite verification, deadlines, cancelled/delivered states. No sensitive export artifact stored.
  - Existing Android request adapter/typed registry accepts optional explicit acknowledgement; no automatic acknowledgement, new self-service export UI or completed delivery acceptance claimed.

--- acceptance_criteria ---
Recoverable export delivery works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
10 direct compiled collector tests over FakeFirestore: old caps, modern/legacy/foreign finance, nested chat, duplicate IDs, deleted cursor/exact page EOF, record/query/UTF8 byte bounds, unavailable page, manifest and malformed projected values.

--- integration_tests ---
16 compiled production-callable FakeFirestore tests cover gates, independent verification, metadata/audit, interrupted response retry, explicit/stale/foreign acknowledgement, concurrency, cancellation and role revocation, mandatory audit rollback/recovery, duplicate requests and terminal operator controls.
  - Existing real Firestore handler case expanded with205messages, current/foreign payout and refund, actual cursor paging and explicit acknowledgement/retry; written and syntax checked, awaits CI execution.

--- security_tests ---
No client subject/job list, provider contact, financial state mutation, expanded rules, provider response/phone disclosure, third-party guarantor identifier or copied export artifact. New audit-failure cases exercise both metadata and acknowledgement rollback.

--- test_results ---
Local TypeScript build and2741/2741backend=2251core+490callable pass0fail/skip;26new cases. Core coverage96.68/90.65/96.45; entry54.06/67.95/60.05; whole80.21/86.03/87.33 line/branch/function. Gates/pins increased, not relaxed. Android and changed real-emulator CI pending.

--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.
  - Independent fail-closed safety slice; FULL-029/FULL-042 dependency completion is not inferred. Both stories remain IMPLEMENTING and overall NOT READY.
  - Not a complete account inventory: manifest names identity/training, agreements/reviews/safety/operator records, blob contents, historical assignment paths and other unlisted fields requiring operator review.
  - No database-wide snapshot, immutable saved export or asynchronous oversized-artifact delivery. Concurrent data changes produce a newly audited receipt; latest explicit acknowledgement only. Owner acknowledgement does not prove file storage, reading or fulfilment of omitted categories.
  - No device/offline/support-assisted delivery acceptance or approved retention-period change; legal policy and deletion-discovery/financial blockers remain separate.

--- blocker ---
None

--- verification_note ---
IMPLEMENTING: bounded non-silent listed-query export and recoverable audited preparation/explicit receipt acknowledgement connected;2741backend pass. Full inventory, real emulator/Android/runtime/support workflow and retention/deletion acceptance remain open. NOT READY.
====================================================================================================
ID: FULL-044
STATUS: IMPLEMENTING
PRIORITY: P0
PHASE: 25
TITLE: Deletion blockers
DEPENDS_ON: ['FULL-019', 'FULL-039']

--- problem ---
Open jobs and modern financial/investigation states are missing blockers.

--- root_cause ---
Connected deletion queried only legacy momo_payouts PENDING/PROCESSING by worker and coerced corrupt balances. Modern payouts, cashouts and payer/releaser bindings could pass the pre-purge gate. FULL-019/FULL-039 remain unfinished; this is independent fail-closed harm reduction, not dependency completion.

--- files_likely_affected ---
functions/src/accountDeletion.ts
  - functions/src/accountDeletionPayments.ts
  - functions/src/index.ts
  - functions/test/callables/accountDeletionPayments.test.mjs
  - functions/test/handlers.emulator.mjs
  - functions/src/accountDeletionRefunds.ts
  - functions/test/callables/accountDeletionRefunds.test.mjs
  - functions/src/accountDeletionJobs.ts
  - functions/src/matching/jobStatusVocabulary.ts
  - functions/test/accountDeletionJobStatus.test.mjs
  - functions/test/callables/accountDeletionJobs.test.mjs
  - functions/src/accountDeletionInvestigations.ts
  - functions/test/callables/accountDeletionInvestigations.test.mjs
  - docs/privacy/DSAR.md
  - docs/qa/TEST_STRATEGY.md
  - requirement_file.md
  - .github/workflows/ci.yml

--- implementation ---
Server-derived subject probes modern payouts workerId/clientUid, legacy momo_payouts workerId/clientUid/releasedBy, wallet_withdrawals uid, payer-bound momo_transactions.clientUid and wallet_entries.uid using equality-only limit(1) existence queries before purge; direct payer/ledger rows block even when the parent job or wallet aggregate is absent.
  - Legacy momo_transactions rows without clientUid are also discovered through surviving jobs whose canonical postedByUid or assignedProviderUid matches the subject. The known legacy owner alias clientId is considered only when postedByUid is absent/empty or malformed; a different non-empty string canonical owner is not overridden. Use 50-row document-name snapshot-cursor pages, at most200 distinct jobs per role and200 raw matches per identity field, plus jobId equality/limit(1) probes. Any linked status, overflow or discovery/evidence read failure blocks PENDING_PAYMENT. Missing-parent rows, ambiguous worker/catalogue aliases and former assignments remain unresolved.
  - Any bound outbound record remains blocked regardless of status while historical payouts are quarantined; provider terminal-looking labels do not prove internal settlement. No client-supplied bypass or financial-record mutation.
  - Existing wallet must have a numeric safe-integer zero balance; malformed/negative/fractional/nonzero balances and financial read failures block. Missing wallet alone does not block when no direct wallet-entry or other payment binding exists.
  - Interim guard does not grant indefinite retention or legal-policy approval; support review cannot yet clear the financial gate.
  - Customer refund subject discovery follows postedByUid jobs in50-document snapshot-cursor pages, independent of caller jobIds. For up to200jobs, probe refunds.jobId and refund_reservation_locks/{jobId}; any status/lock requires review. Legacy requestedBy direct guard remains without status exclusion.
  - Exact-page EOF is probed; deleted cursor bounds retained;10jobs checked concurrently. Inventory overflow or any discovery/refund/lock read failure blocks OUTSTANDING_REFUND before purge, never clears a prefix. Generic review guidance does not assert a refund exists on technical failure.
  - Lifecycle guard inspects canonical postedByUid/assignedProviderUid jobs without an active-status filter. Shared exact terminal predicate accepts COMPLETED/PAYMENT_RELEASED/RELEASED/CANCELLED/CANCELED/EXPIRED only; all active/missing/malformed/future states require review. No terminal financial clearance is inferred.
  - 50-row snapshot-cursor pages up to200rows per role. Exact full pages probed to EOF, deleted cursor bounds retained; overflow or read failure blocks OPEN_JOB before purge. No caller override, normalization-based clearance, mutation or deletion/write fence.
  - Connected ACTIVE_INVESTIGATION guard scans reports by authenticated subjectUid/reportedBy in50-row snapshot-cursor pages,200per role; only exact ACTIONED/DISMISSED clears moderation predicate. Missing/future/corrupt status,overflow or any failed page requires review before purge.
  - Exact WALLET reconciliation subjectId==uid existence blocks; no implemented closure/clearance means a manually written CLOSED/RESOLVED label is insufficient. Other payment subject types with an equal string ID are not wallet aliases. No client override or financial/evidence mutation.

--- acceptance_criteria ---
Deletion blockers works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
Eight compiled-callable/fake-Firestore tests: eight direct binding fields x17 statuses;10 malformed/nonzero wallets; unrelated/missing/zero controls; payer collection with missing parent and wallet-entry evidence with absent aggregate; synchronous and asynchronous per-probe failures;8 concurrent blocked requests; auth-before-probe.
  - Four additional fake-Firestore callable regressions: job-linked rows without clientUid across both canonical participant roles and all ambiguous statuses; later-page transaction evidence; exact 0/50/200 EOF and 201 overflow; discovery/evidence-query failures. The focused file passes 12/12 after a fresh TypeScript build.
  - Six isolated compiled-helper mutations rejected: omit modern payouts, omit cashouts, omit legacy payer aliases, coerce wallet, fail open on read error, filter only PENDING/PROCESSING.
  - Nine refund compiled-callable/helper regressions: operator/actor-only and direct legacy rows across11status values, orphaned/corrupt locks,101st-job refund, exact200/201overflow, foreign controls, discovery/refund/lock failures,8concurrent refusals, auth-before-read and deleted cursors with later refund/lock.
  - Six refund-helper mutations rejected: status filter, ignore lock, first-page-only, clear on overflow, fail open on read error and discover worker instead of customer.
  - Three new core cases cover exact terminal strings, current13Android enum members/9cloud mapping arms and malformed/future values. Eight callable/helper cases cover both canonical participants across16active and9invalid states, controls,101st-job tail, per-role200/201limits, page failures, deleted cursor,8concurrent refusals and auth-before-discovery.
  - Six lifecycle mutations rejected: omit worker, legacy-active-only predicate, first-page-only, overflow clears, read-error clears and coercion of corrupt terminal evidence. Restored11target cases pass.
  - Eight compiled-callable/helper investigation cases: both roles across10live/invalid statuses;wallet cases across5statuses and foreign-type controls;terminal report controls;101st-row tail;exact200/201overflow;first/later/async outages;deleted cursors;8concurrent refusals and auth-before-probe.
  - Five isolated compiled-helper mutations rejected: omit reporter,ignore wallet case,first-page-only,overflow clears,read-error clears. Restored target cases and full2795backend suite pass.

--- integration_tests ---
Real Firestore handler table regression added: six binding fields x6 statuses, malformed wallets, exact preserved profile/payment/message evidence, no deletion audit. Executed successfully in real-Firestore CI49884157170 at68e2835;286/286handler cases pass.
  - Added real-Firestore handler case with101customer jobs, operator refund on last job across5statuses and orphaned lock; preserves profile/job/message/refund/lock, emits no deletion audit. Executed successfully in PR CI49888110382 at46ce4aa;287/287real-Firestore handlers pass.
  - Added real-Firestore lifecycle handler regression: both participant fields with current/unknown/missing states, preserves identity/job/chat and no audit, plus101st-job active worker tail. Executed in PR CI49891207807 at74d6ae0;288/288real handlers pass. Duplicate push run initially failed existing incapacity contention case12, rerun passes with no changes; failure preserved.
  - Added real-Firestore investigation handler case: both report roles/current+unknown+missing states and wallet case; preserves identity/job/message/report/case,no deletion audit. Executed in the full Firestore-emulator handler suite in PR #250 CI run 50474242218 (the 301-handler count pin passed).
  - Added a real-Firestore orphan-evidence handler regression: payer-bound momo_transactions with a missing parent across absent/PENDING/SUCCESSFUL/FAILED/UNKNOWN/NEEDS_RECONCILIATION states, plus wallet_entries with no wallet aggregate; preserves records/account and writes no deletion audit. Executed in the full Firestore-emulator handler suite in PR #250 CI run 50474242218 (the 301-handler count pin passed).
  - Added a real-Firestore handler regression for job-linked legacy momo_transactions without clientUid, canonical owner/assigned-worker roles and the clientId owner fallback, across absent/PENDING/SUCCESSFUL/FAILED/UNKNOWN/NEEDS_RECONCILIATION states; it preserves jobs/records/account and writes no deletion audit. The canonical-only version executed in merged PR #249 CI run 50469292238 (301/301 handler cases). The updated clientId case executed in merged PR #250 CI run 50474242218 under the 301-handler count pin.

--- security_tests ---
Authenticated UID only despite supplied uid/blockers; no payment IDs in refusal, no writes before blocked response, unauthenticated/stale auth cannot probe financial records.

--- test_results ---
Local TypeScript build and2767/2767backend tests pass;0fail/skip. Core95.78/90.68/95.34, entry54.76/68.16/60.30, whole80.64/86.06/87.44 line/branch/function. Six mutations rejected; seven target cases pass restored.
  - Query-limit, Firestore index and CI integrity checks pass; existing test pins increased by7unit/callable and1emulator case, no assertions or floors weakened. Real emulator/remote CI pending.
  - Exact published68e283554c794b5ec8045b4f93920ca40c8cd8ef: PR CI49884157170/Android49884157039 and push CI49884094331/Android49884094420 SUCCESS.286real handlers,215rules/Auth/SOS,2767backend,Android debug/JVM/lint/JaCoCo/releaseR8 and documentation/supply-chain/secrets pass. No deployment/provider/device/legal approval claim.
  - Local fresh TypeScript build +2776/2776backend tests(0fail/skip),9refund target tests and6refund mutations rejected/restored. Core95.78/90.68/95.34;entry54.75/68.24/60.30;whole80.67/86.11/87.46 line/branch/function. New287-handler/521-callable pins await real CI.
  - Exact published46ce4aa7550eb5a13e94416c05d8a5dea2decf70: PR CI49888110382/Android49888110297 and push CI49888091667/Android49888091708 SUCCESS.2776backend,287real handlers,215rules/Auth/SOS,Android debug/JVM/lint/JaCoCo/releaseR8 and documentation/supply-chain/secrets pass. No merge/deployment/provider/device/legal approval claim.
  - Fresh TypeScript build and2787/2787backend tests(0fail/skip) pass.11new lifecycle target cases and6rejected mutations. Initial new source-parity test expected14enum/10mapping arms; verified actual13/9 and corrected to exact full-source counts, no existing assertion weakened.
  - Coverage core95.78/90.68/95.35;entry54.73/68.35/60.30;whole80.70/86.16/87.48 line/branch/function. Lifecycle real emulator and new remote CI pending.
  - 74d6ae0 PR CI49891207807/Android49891207801 and push Android49891195166 SUCCESS. PR288real handlers pass. Duplicate push CI49891195167 initially287pass1fail in preexisting concurrent incapacity case12: emulator INVALID_ARGUMENT Transaction is invalid or closed. Log preserved; one failed-job rerun pending, no assertions/source/pins weakened; initial failure not a pass.
  - Exact74d6ae0354b6f6851ba1ecc18a6c6f4ac715342d PR CI49891207807/Android49891207801 and push Android49891195166 SUCCESS. Push CI49891195167 attempt2 SUCCESS; initial existing incapacity contention failure retained, no determinism claim or assertion weakening. Current2787backend/288handler/215rules/Auth/SOS and Android debug/JVM/lint/JaCoCo/releaseR8/documentation/supply-chain/secrets pass.
  - Restored checkout Git HEAD unexpectedly3a40682 with prior74d6ae0 source represented as198tracked-file/large untracked cumulative patch; preserved all existing work. PR242 externally MERGED. No broad staging/reset/commit/push or new remote CI performed.
  - Installed locked functions dependencies after initial missing tsc. Fresh TypeScript build+2795/2795backend(0fail/skip),8investigation target cases,5rejected mutations. Core95.78/90.68/95.35;entry54.74/68.35/60.30;whole80.72/86.20/87.50 line/branch/function. Local guards pending; no production/provider/Android acceptance claim.
  - Safely reconciled restored Git HEAD/index to fetched existing active remote74d6ae0 using mixed reset after verifying no staged edits/index backup. SHA256manifest proves all1183preexisting file contents/missing paths unchanged;75generated coverage deletions preserved/excluded. All255local documentation/safety commands,coverage gate/transparency,story/suite/query/index/CI-integrity/secrets pass. New remote CI pending.
  - ab8623d PR CI49987849958/Android49987849933 and push Android49987802485 SUCCESS;289real handlers pass. Duplicate push CI49987801718 failed existing same-party incapacity race288/289(expected2already-exists refusals,got1);log preserved. No rerun-as-fix. Added narrowly bounded exact closed-query-read restart with5core+3callable cases,all2803backend pass;new injected real transaction case unrun. No commit/timeout retry,authorization rechecked,atomic evidence/freeze/audit preserved.
  - Published f2da1b276dc1f22a2b676692d9657d584fa9fa10 PR243: CI49989560890/Android49989560750 and push CI49989553305/Android49989553325 all SUCCESS(first attempts at this head).2803backend/290real handlers(investigation+injected read recovery+unchanged races)/215rules/Auth/SOS/Android debug JVM lint JaCoCo releaseR8/docs supplychain secrets pass. Prior failed heads retained,not universal concurrency/provider acceptance.
  - Current FULL-044 follow-up after merged PR #250: TypeScript build/freshness pass; focused accountDeletionPayments tests 12/12 and full functions npm test 2902/2902 pass (0 fail/skip). The bounded jobId scan recognizes the known legacy clientId owner fallback only when postedByUid is absent/empty or malformed; a different non-empty string canonical owner is not overridden. PR #250 merged at 641a8138378b6e2a4cdca3cc3d0ff90f48679b74. Final-head CI run 50474242218 passed the backend tests and Firestore-emulator handler suite, including the updated clientId and orphan-evidence cases under the 301-handler count pin; Android run 50474242220 passed. No human review was recorded before the user-requested merge. No story status, balance, quarantine, payout or cashout state changed; FULL-044 remains IMPLEMENTING and R04/condition 6/VC-05 remain open.

--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.
  - Direct payer-bound collections and UID-bound wallet-ledger rows are covered even without parent/aggregate. Job-linked momo_transactions without clientUid are covered only while a parent job survives and matches canonical postedByUid/assignedProviderUid, or the legacy clientId owner fallback when postedByUid is absent/empty/malformed; unbound collections with missing parents, ambiguous worker/catalogue aliases and former assignments, worker/split-settlement obligations, missing-parent refunds without direct attribution and non-wallet investigation subjects still need discovery/eligibility coverage.
  - No authoritative outbound reconciliation/clearance workflow exists yet; historical successful-looking/failed-looking rows are not safe to clear automatically or delete as a bypass.
  - No concurrent-write/deletion fence, full inventory, resumable erasure or mandatory durable deletion audit added. Client job-list/purge caps and moderation-hold gaps remain FULL-045 work. FULL-019/FULL-039 dependencies not completed.
  - Refund discovery is not an atomic snapshot or deletion/write fence. Beyond200customer jobs the synchronous eligibility check fails closed; support-assisted clearance remains unimplemented. Actual erasure still has caller-supplied job/purge caps.
  - Lifecycle eligibility is canonical current-participant scoped, not all historical/former assignments. Max200rows per role is a synchronous review budget, not erasure scope. Terminal job labels do not discharge finance/dispute/investigation obligations.
  - Duplicate push74d6ae0 emulator run initially failed concurrent incapacity filings with invalid/closed transaction; independent PR run and failed-job rerun pass unchanged. Existing contention/emulator robustness remains follow-up, not a deterministic/full acceptance claim.
  - Investigation check covers current reports and exact wallet subjects only, not non-wallet reconciliation-case subject resolution,all legal/safety holds or historical participants. Direct payer/ledger eligibility does not resolve investigation cases. No closure/assisted clearance or deletion/write fence added.
  - Restored checkout originally had base HEAD with cumulative uncommitted patch; safely reconciled HEAD/index only to actual active remote74d6ae0,all1183file contents/missing paths verified unchanged. Publish only new delta;75generated coverage deletions excluded.
  - Incapacity query-read recovery is max3 exact pre-write closed-transaction restarts only,not arbitrary retry or complete concurrency acceptance. Existing emulator races unchanged;new real injected-read execution pending.

--- blocker ---
None

--- verification_note ---
IMPLEMENTING: investigation and deletion guards remain partial. Merged PR #249 added bounded discovery of legacy job-linked momo_transactions missing clientUid through canonical postedByUid/assignedProviderUid; its real-Firestore handler regression executed in CI run 50469292238 (301/301 handler cases). Merged PR #250 adds the known clientId owner fallback only when postedByUid is absent/empty or malformed, with a conflicting non-empty string canonical owner taking precedence. TypeScript build, focused payment tests 12/12 and full backend 2902/2902 pass locally; final-head CI run 50474242218 passed backend and Firestore-emulator handler tests, including the updated clientId and orphan-evidence cases under the 301-handler count pin. Android run 50474242220 passed compile/unit and release checks. No human review was recorded before the user-requested merge. No product story completion or financial enablement; R04 condition 6/VC-05, VC-08, FULL-019/FULL-039 dependencies, authoritative clearance, missing-parent/ambiguous historical inventory, deletion/write fencing and resumable FULL-045 remain open. NOT READY.
====================================================================================================
ID: FULL-045
STATUS: NOT_STARTED
PRIORITY: P1
PHASE: 25
TITLE: Server-discovered deletion
DEPENDS_ON: ['FULL-044']

--- problem ---
Client-supplied capped job IDs cannot define erasure scope.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Client-supplied capped job IDs cannot define erasure scope.

--- files_likely_affected ---
functions/src/index.ts

--- implementation ---


--- acceptance_criteria ---
Server-discovered deletion works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-046
STATUS: IMPLEMENTING
PRIORITY: P1
PHASE: 25
TITLE: Retention starvation
DEPENDS_ON: []

--- problem ---
Repeated first-page processing leaves later old records untouched.

--- root_cause ---
Verified: the daily schedule always queried the oldest200 with no continuation, so held/already minimised rows permanently masked the tail. Compound job/status in filters also exceeded the30-disjunction bound on multi-job pages.

--- files_likely_affected ---
functions/src/index.ts
  - functions/test/callables/retentionProgressFlow.test.mjs
  - functions/test/handlers/retentionProgress.emulator.mjs
  - functions/test/support/fakeFirestore.mjs
  - firestore.indexes.json
  - rules-test/firestore.rules.test.mjs
  - docs/privacy/RETENTION.md

--- implementation ---
Per-category server-only policy-fingerprinted cursor, timestamp plus full document path ordering, limit200 per run and versioned wrap/reset; no changed retention periods or content fields.
  - Checkpoint only after completed page; transaction compares the exact prior checkpoint version so stale writers cannot regress a newer checkpoint. Interrupted/error pages do not advance.
  - Fully blanked marked records preserve their first redactedAt without repeat writes, counted separately; marker alone does not exempt unblanked contents. Existing dispute hold and deletion-log-before-delete behavior retained.
  - Size job in chunks using30/live-status-count; add required messages collection-group timestamp index configuration. No deployment.
  - Expose scanned/alreadyAnonymised/cycleComplete/checkpointSaved per-category fields; document reset, metadata sensitivity, throughput and race limits.
  - PR237 CI correction: omit absent error from typed retention category entries; real SDK rejects explicit undefined in nested report arrays. Scrubbed failure errors remain persisted. No global ignoreUndefinedProperties or policy change.

--- acceptance_criteria ---
Retention starvation works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---
14 compiled-schedule/fake-Firestore cases: held/already-minimised prefixes, wrap/released hold, timestamp/path ties, missing purged boundary, interrupted write/checkpoint outage, malformed state, stale absent/existing versions, backdated inserts, failed hold lookup and combined disjunction bound. Initial9-case baseline0pass9fail; final14pass.

--- integration_tests ---
2 real-Firestore handler cases and1 checkpoint client-denial rules case written, syntax checked, NOT RUN locally. New collection-group/dispute indexes are configuration only; deployment/index readiness unverified.
  - PR237: all14 assembled retention regression cases now apply installed Firestore SDK document validation at the report add boundary. Baseline0pass14fail ->fixed14pass; success must omit error and interruption/checkpoint failures retain error strings.

--- security_tests ---
Server-only checkpoint collection remains denied by existing default rules; test covers anonymous/owner/worker/admin read/create/update/delete (written, unrun). Invalid schema/policy/cross-category cursor refuses before changes; no contents copied to progress or reports.
  - Compiled probes: no cursor8fail, no checkpointCAS2fail, ignore blank-field check1fail, ignore disjunction bound1fail. Exact bytes restored.

--- test_results ---
TypeScript build PASS;2654/2654 backend tests,446/446 separate callable subset,0fail/skip. Core coverage unchanged96.68/90.46/96.48 (line/branch/function), floor90/80/90 unchanged. New14 schedule/fake cases pass; mutation probes restored.
  - PR237 initial pull_request CI49728001917:279handler pass2retention failures, caused by categories.0.error undefined. Fixed locally14/14; real emulator rerun pending before authorized merge.
  - PR237 final2c4ee89: all21checks green, pushCI49730064156/PRCI49730072374 plus Android49730064047/49730072362; mergedcdcf442. Prior correction rerun-pending note superseded. No device/provider acceptance or overall completion inferred.

--- limitations ---
IMPLEMENTING, not complete/external: no local JVM/emulator execution or deployed index/scheduler/throughput proof.
  - Finite scan cycles eventually revisit held/backdated rows; no time-bound retention SLO under unlimited backlog/insertion or persistent failures. Undated/non-numeric timestamp/index coverage remains outside this query.
  - Checkpoint CAS is not a lease and does not serialize erasure against a new dispute or concurrent source-document change; duplicate schedules can repeat page actions. Existing audit-log/delete atomicity, same-path recreation and hold TOCTOU gaps are not fixed.
  - One bounded server-only metadata row per category can hold a document path (including phone-keyed OTP boundary); path cleared at wrap. Legal category unification/retention approval FULL-047 remains BLOCKED; no new legal period chosen.

--- blocker ---
None

--- verification_note ---
Local compiled/fake regression evidence only; real checkpoint rules/query/index, failure recovery and deployed scheduler acceptance remain unverified. NOT READY.
====================================================================================================
ID: FULL-047
STATUS: BLOCKED
PRIORITY: P1
PHASE: 25
TITLE: Single retention policy
DEPENDS_ON: ['FULL-045', 'FULL-046']

--- problem ---
Executable deletion and retention disagree; legal periods need approval.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Executable deletion and retention disagree; legal periods need approval.

--- files_likely_affected ---
functions/src/retention.ts

--- implementation ---


--- acceptance_criteria ---
Single retention policy works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
Legal retention periods and exceptions lack approval; unify implementation only after approved category policy.

--- blocker ---
Legal retention periods and exceptions lack approval; unify implementation only after approved category policy.

--- verification_note ---
Legal retention periods and exceptions lack approval; unify implementation only after approved category policy.
====================================================================================================
ID: FULL-048
STATUS: NOT_STARTED
PRIORITY: P1
PHASE: 25
TITLE: Meaningful Android instrumentation
DEPENDS_ON: ['FULL-024', 'FULL-029', 'FULL-035', 'FULL-038']

--- problem ---
Generated package-name test provides no lifecycle or authority evidence.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Generated package-name test provides no lifecycle or authority evidence.

--- files_likely_affected ---
app/src/androidTest/java/com/example/ExampleInstrumentedTest.kt

--- implementation ---


--- acceptance_criteria ---
Meaningful Android instrumentation works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-049
STATUS: NOT_STARTED
PRIORITY: P1
PHASE: 25
TITLE: Cross-system lifecycle integration
DEPENDS_ON: ['FULL-007', 'FULL-018', 'FULL-028', 'FULL-040', 'FULL-043', 'FULL-045', 'FULL-048']

--- problem ---
Isolated tests miss disconnected Android/backend/rules financial and privacy flows.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Isolated tests miss disconnected Android/backend/rules financial and privacy flows.

--- files_likely_affected ---
functions/test/handlers.emulator.mjs

--- implementation ---


--- acceptance_criteria ---
Cross-system lifecycle integration works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-050
STATUS: NOT_STARTED
PRIORITY: P1
PHASE: 25
TITLE: Final readiness verification
DEPENDS_ON: ['FULL-049', 'FULL-047', 'FULL-041']

--- problem ---
Readiness must account for every acceptance criterion and external blocker.

--- root_cause ---
Audit finding to verify against connected callers and persisted records; Readiness must account for every acceptance criterion and external blocker.

--- files_likely_affected ---
AGENT_STATE.md

--- implementation ---


--- acceptance_criteria ---
Final readiness verification works through the authoritative connected workflow, including authorized Android callers where applicable.
  - Unauthorized, duplicate, stale, concurrent and interrupted requests fail safely without fabricated outcomes.
  - Relevant build, unit, integration and security checks pass; limitations and external dependencies are explicit.

--- unit_tests ---


--- integration_tests ---


--- security_tests ---


--- test_results ---


--- limitations ---
No external production verification; existing historical completion claims are not completion evidence for this story.

--- blocker ---
None

--- verification_note ---
Registered for implementation; no completion claimed.
====================================================================================================
ID: FULL-051
STATUS: TESTING
PRIORITY: P0
PHASE: 25
TITLE: Settlement push must not invent escrow application
DEPENDS_ON: ['FULL-001']

--- problem ---
Collection push copy and Android adoption equate provider SUCCESSFUL with escrow held.

--- root_cause ---
sendCollectionSettlementPush omitted outcome.escrowLocked; Android adopted SUCCESSFUL as escrowLocked=true.

--- files_likely_affected ---
functions/src/collectionStatusPush.ts
  - functions/src/index.ts
  - app/src/main/java/com/example/data/remote/CollectionSettlementBus.kt
  - app/src/main/java/com/example/data/remote/SkillsExchangeMessagingService.kt
  - app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt

--- implementation ---
Carry the server-confirmed escrow effect independently in both server push call paths and FCM payload.
  - Suppress SUCCESSFUL pushes without an applied escrow lock to protect older APKs that ignore the new field.
  - Android requires literal true plus SUCCESSFUL; legacy/malformed payloads default to unapplied. A push cannot adopt an initiating sheet with no matching transaction reference.

--- acceptance_criteria ---
Provider success without escrow application never shows funded success via polling, push text or Android adoption.
  - Both callable and webhook carry the exact confirmation escrow result; old server/client combinations fail closed.
  - Regression tests and Android compilation pass, including missing, false and malformed flags.

--- unit_tests ---
functions/test/collectionStatusPush.test.mjs: 12 passing, including 2 new financial regressions.
  - CollectionSettlementBusTest.kt: 2 new cases added, NOT EXECUTED locally.

--- integration_tests ---
Callable and webhook adapter source wiring checked; real FCM/Android integration remains unexecuted.

--- security_tests ---
Missing/non-boolean/contradictory escrow flags cannot create funded-success payloads; old APKs receive no unsafe success push.

--- test_results ---
2026-11-24: npm --prefix functions run build passed.
  - 2026-11-24: npm --prefix functions test: 2510 passed, 0 failed, 0 skipped; separate callable subset 341/341 passed.
  - Pure-core coverage gate: lines 97.05%, branches 90.29%, functions 96.63%; not whole-system coverage.
  - 247 CI-declared guard commands and secret scan pass. Four compiled-code sabotage checks rejected; generated files restored.
  - docs/FULL_SYSTEM_PROGRESS.md records exact commands, limitations and per-story remaining work.

--- limitations ---
Android compilation and the 2 new JVM tests require CI/JDK/SDK; device, actual FCM and provider verification remain absent.
  - Push delivery remains best-effort; durable notification history/outbox is FULL-028.

--- blocker ---
None

--- verification_note ---
Implementation and targeted tests pass; TESTING until Android build and cross-path integration evidence is available.
====================================================================================================
ID: FULL-052
STATUS: TESTING
PRIORITY: P1
PHASE: 25
TITLE: Canonical job statuses must reach SMS delivery
DEPENDS_ON: ['FULL-025']

--- problem ---
SMS fallback rejects the REQUESTED and QUOTED statuses actually written by the app, even when dispatch and push accept the job.

--- root_cause ---
messaging/notificationPolicy.jobStopReason maintained a separate POSTED/OPEN-only allowlist instead of the shared job-status vocabulary.

--- files_likely_affected ---
functions/src/messaging/notificationPolicy.ts
  - functions/test/messaging.policy.test.mjs
  - functions/test/callables/dispatchContactDelivery.test.mjs

--- implementation ---
Use shared isOpenToWorkers for canonical and local pre-hire states while retaining legacy OPEN compatibility in the pure notification policy. Final authoritative dispatch gate still refuses OPEN.
  - Keep cancelled/expired/assigned/closed and later lifecycle states suppressed; no eligibility, money or timer relaxation.

--- acceptance_criteria ---
Canonical REQUESTED/QUOTED jobs with eligible live attempts can reach immediate/queued SMS delivery; assigned, closed and unknown states cannot.
  - Regression tests exercise the production scheduled handlers, not only the policy helper.
  - Relevant build, security/integration checks and Android/emulator evidence pass; any missing external checks remain explicit.

--- unit_tests ---
messaging.policy.test.mjs: added canonical/local/legacy open-state and later-state refusal regression.

--- integration_tests ---
dispatchContactDelivery.test.mjs: two new production-handler/fake-transport regressions failed before the fix (zero sends), then passed for immediate REQUESTED and live queued QUOTED attempts.

--- security_tests ---
Contact gate still requires opted-in unassigned job, active nonexpired attempt and current mutually unblocked/eligible/consenting worker; no broadening of client rules.

--- test_results ---
2026-11-24: TypeScript build passes. Full backend 2549/2549; 2192 core + 357 callable/adapter cases, no failures/skips.
  - Reverting compiled canonical-status policy makes targeted suites fail six cases; exact compiled bytes restored.
  - Pure-core coverage gate 97.10/90.38/96.85 lines/branches/functions; not whole-system coverage.
  - Iteration6 final: restored complete suite2549/2549; separate callable/adapter subset357/357; all248 distinct current CI guard commands including required YAML differential pass. Secret scan, emulator-file syntax and temporary-index whitespace check pass; original342 story objects unchanged.

--- limitations ---
Fake transports are not provider/handset delivery verification. Real Firestore emulator and Android integration unexecuted locally.
  - Default delayed fallback cannot arrive within a default attempt: independently tracked FULL-053. The queued-positive fixture deliberately uses a still-live attempt, not the default end-to-end timing.

--- blocker ---
None

--- verification_note ---
TESTING: reproduced production-wiring failure and repaired shared status policy with passing regressions. Actual emulator/Android/provider delivery remains unverified; timing gap separately open.
====================================================================================================
ID: FULL-053
STATUS: TESTING
PRIORITY: P1
PHASE: 25
TITLE: SMS fallback must fit the authoritative dispatch window
DEPENDS_ON: ['FULL-025', 'FULL-028']

--- problem ---
Default push-then-SMS fallback waits 90000 ms, while default dispatch attempt acceptance lasts 25000 ms and production sweep runs every minute. A current-contact gate must refuse the expired attempt, so nominal delayed fallback cannot notify in time.

--- root_cause ---
Notification delay, sequential dispatch windows and scheduled delivery cadence were configured independently, without a connected timing acceptance test.

--- files_likely_affected ---
functions/src/messaging/notificationPolicy.ts
  - functions/src/messaging/queue.ts
  - functions/src/matching/dispatch.ts
  - functions/src/index.ts
  - functions/src/messaging/fallbackTiming.ts
  - functions/test/fallbackTiming.test.mjs
  - functions/test/callables/dispatchContactDelivery.test.mjs

--- implementation ---
After push is attempted, compare fallback delay plus one nominal pending-sweep interval strictly against the original deadline. If the queue cannot fit, attempt the already-permitted SMS immediately; do not enqueue known-stale default offers.
  - Longer configured offers retain delayed fallback; new pending rows pin the original attemptDeadline. Late sweeps or retry dueAt at/beyond that deadline expire the row. Legacy pending rows remain protected by the existing current-attempt transaction gate.
  - Decline is the existing authoritative acknowledgment signal; read it again before push-then-SMS fallback. Existing consent/blocks/current eligibility, cost caps, provider idempotency key and final authorization remain in force.
  - No default offer duration, generic90-second delay, schedule, feature/payment flag or fee policy changed. Notification fallback timing is explicitly earlier only when the existing queue cannot fit.

--- acceptance_criteria ---
Choose and document a coherent delivery/scheduling design so fallback is usable before its authoritative acceptance deadline. Do not silently extend expired offers or create overlapping acceptance windows.
  - A virtual-clock connected test proves default enqueue, push acknowledgment, scheduled send and accept/expire transitions, including races and retries.
  - Stale/expired/cancelled/blocked/declined offers remain suppressed; no duplicate SMS or acceptance is introduced.

--- unit_tests ---
fallbackTiming.test.mjs:5 executed cases for default timing, strict delay+sweep boundary, malformed timing, pinned retry/expiry/legacy queue behavior and production schedule/wiring agreement.

--- integration_tests ---
Investigation evidence only: dispatchContactDelivery.test.mjs proves an expired attempt cannot be revived by a due pending row. Positive queued fixtures use a deliberately still-live attempt.
  - dispatchContactDelivery.test.mjs:8 new virtual-clock production sweep/pending/acceptance cases; default uncertain-push immediate SMS and acceptance retain25000ms deadline,180000ms configured offer queues90s/sends at120s then accepts without extension. Expiry, decline, cancellation and opt-out suppress; repeated sweeps/uncertain SMS do not create new attempt/message keys.

--- security_tests ---
Required: expired attempt never reopens; a longer fallback delay must not bypass fresh eligibility, mutual blocks or consent.
  - Default offer never reopens. Expiry during push suppresses fallback and acceptDispatch returns deadline-exceeded. Late queued sweep drops window_elapsed; current consent/blocks still required.

--- test_results ---
2026-11-24 static trace confirms DEFAULT_FALLBACK_DELAY_MS=90000, default attempt window=25000 and every-1-minute schedules. No timing redesign implemented.
  - Iteration7: TypeScript build and full2562/2562 backend tests pass (2197 core +365 callable), no failures/skips.
  - Pure-core97.11/90.42/96.85, index50.25/63.46/53.39, whole78.50/85.79/85.80 lines/branches/functions. Coverage is not a production delivery claim.
  - Three compiled mutations rejected stale default queue, missing sweep budget and pinned-deadline bypass with4/1/2 failed cases respectively; exact bytes restored.
  - Iteration7 final restored suite2562/2562; separate callable365/365;248 current check_* guards plus live report_coverage_transparency --check-docs, secret scan, emulator-file syntax and temporary-index diff whitespace pass. Original342 historical story objects unchanged. No live scheduler/Android/provider verification or completion claim.

--- limitations ---
Nominal one-minute sweep budget is not a scheduler SLA. A delayed sweep still fails closed; a transport can finish afterexpiry and no handset delivery guarantee is made.
  - Default short offers can now incur an earlier SMS after push, under unchanged opt-out/cost caps. Actual SMS latency/cost and product/device usability need authorized external verification.
  - No new immediate-path retry/outbox recovery was added; uncertain sends retain their existing message/idempotency key. Broader notification recovery and cross-job exclusivity remain open.
  - Virtual clocks/fake Firestore/transport cannot establish real transaction contention, actual deployment scheduling or Android/provider delivery. No new external verification performed.

--- blocker ---
None

--- verification_note ---
TESTING: deadline-aware fallback is connected and virtual-clock regressions pass; no deadline extension or stale offer revival. Actual scheduler/handset/provider behavior and broader durable notification recovery remain unverified.
====================================================================================================
ID: FULL-054
STATUS: TESTING
PRIORITY: P1
PHASE: 25
TITLE: Initial KYC submissions must enter the operator queue
DEPENDS_ON: ['FULL-036']

--- problem ---
Even without the age-field rule rejection, the legacy Android writer used kycStatus/submissionTimestamp while the operator queue queried status/submittedAt; new KYC submissions could be invisible to the queue.

--- root_cause ---
KYC submission and review-queue consumers maintained incompatible status/timestamp field contracts.

--- files_likely_affected ---
functions/src/kycSubmission.ts
  - functions/src/index.ts
  - functions/test/callables/kycSubmissionFlow.test.mjs

--- implementation ---
Initial server submission writes canonical status=SUBMITTED and server submittedAt consumed by getPendingVerificationQueue, while preserving legacy kycStatus/submissionTimestamp for compatibility. No approval or activation is granted.

--- acceptance_criteria ---
A successful initial submission is discoverable through the actual capability-gated operator queue with canonical fields.
  - Submitted timestamps are server-issued and caller cannot inject review/priority/status metadata.
  - Legacy records, review races, retries and operator/Android connected verification are covered or explicitly left open.

--- unit_tests ---
Shared strict submission validation and fingerprint cases execute with FULL-036.

--- integration_tests ---
Real compiled submitWorkerKyc followed by getPendingVerificationQueue against FakeFirestore returns the submitted worker. Queue-status mutation causes3 targeted failures.

--- security_tests ---
Auth-derived owner, server queue timestamp and evidence-only schema; existing review records are not rewritten; queue capability gate unchanged.

--- test_results ---
Iteration8 full2577/2577 tests pass; shared11 submission callable cases include actual queue reader. No real emulator/device verification for new code.
  - Iteration8 final restored backend2577/2577, separate callable376/376, all248 check_* commands and live coverage-document report pass. Secret scan, syntax, compiled parity and temporary-index whitespace pass. Original342 story objects and Firestore/Storage rules unchanged. Latest Android/emulator/deployed verification not performed.

--- limitations ---
Legacy missing canonical fields are not bulk migrated or inferred approved. Safe backfill/reconciliation and actual operator UI verification remain open.
  - No actual deployed queue, Storage document fetch or Android workflow verification performed.

--- blocker ---
None

--- verification_note ---
TESTING: new writer and actual queue reader agree in compiled-handler/fake-Firestore regression; legacy migration and real operator/Android verification remain open.
====================================================================================================
ID: FULL-055
STATUS: TESTING
PRIORITY: P0
PHASE: 25
TITLE: Activation prerequisites and durable grant audit must commit atomically
DEPENDS_ON: ['FULL-037', 'FULL-038']

--- problem ---
Activation read KYC/training before a separate provider write, allowing stale eligibility and a transient unaudited grant before compensation.

--- root_cause ---
Eligibility reads, grant and audit had separate commit boundaries; compensating a failed audit cannot undo grants already observed by another operation.

--- files_likely_affected ---
functions/src/index.ts
  - functions/test/callables/activationPrerequisiteFlow.test.mjs
  - functions/test/handlers.emulator.mjs
  - app/src/main/java/com/example/ui/components/AdminQueueSheet.kt
  - app/src/main/java/com/example/data/remote/FirebaseService.kt
  - functions/test/callables/activationNotificationFlow.test.mjs

--- implementation ---
Activation transaction reads provider/KYC/training, checks prior provider version, and stages grant plus recordAdminDecision in the same transaction. Already-active eligible retry writes nothing.
  - Non-Https commit errors record UNCONFIRMED reconciliation with compensation not_required and tagged ACTIVATION_COMMIT_UNCONFIRMED error. Lost response may mean both grant and audit committed; no unbound compensation.
  - Suspension keeps existing CAS/conditional compensation. Compensation race tests now explicitly exercise suspension; activation has its own transaction races and interruption tests.
  - Android validates success/userId/isActivated receipt, keeps cancellation propagation, describes false as unconfirmed and separates activation verification.review from suspension user.suspend UI gates.
  - Iteration12: persist the in-app ACTIVATED notification with the provider grant and audit in the same transaction, using one preallocated notification reference per invocation across callback retries. No postcommit notification write; persistence failure aborts the grant. Copy describes a historical activation and instructs checking current status, not guaranteed present eligibility.

--- acceptance_criteria ---
Require existing verification.review authority for activation, user.suspend for suspension, strict request schema and authoritative exact KYC APPROVED and training COMPLETED at activation commit.
  - Read prerequisites and provider version, stage grant and durable audit atomically; no grant without audit; preserve concurrent provider safety updates rather than compensating over them.
  - Eligible already-active retry is read-only and revalidates prerequisites; duplicate/stale/interrupted/commit-response-loss behavior must not fabricate success, rollback or definite refusal.
  - Execute connected Firestore and Android evidence or explicitly keep verification open; notification delivery and global privileged direct-write bypasses must not be represented as solved.
  - New activation grant, durable audit and in-app notification persist together; failed notification persistence leaves no grant/audit; callback retries, lost responses and duplicate calls cannot duplicate/reset notifications. In-app persistence is not push delivery or handset receipt.

--- unit_tests ---
14 executed Node cases:13 compiled callable/fake-Firestore activation regressions and1 Android source/receipt/copy wiring check. Source checks are not Kotlin execution.
  - Iteration12 activationNotificationFlow.test.mjs:8 executed real compiled callable/fake-Firestore cases for atomic staging, failed note rollback/retry, lost commit response, stable callback-retry identity, duplicate concurrency, later reactivation, precommit interruption and legacy active no-backfill.

--- integration_tests ---
Three FULL-055 real-Firestore handler tests: same-updateTime grant/audit/notification plus read-only retry preserving read state; KYC/training revocation commit ordering; real commit followed by simulated response loss and read-only retry. All WRITTEN NOT RUN locally; iteration12 adds the third and strengthens the first.
  - ActivationOutcomeComposeTest.kt:2 rendered message/capability cases WRITTEN NOT RUN locally.

--- security_tests ---
Exact prerequisites checked at commit, capability denial before business reads/writes, schema/path rejection, concurrent provider abort, grant/audit write failure and unknown commit response tested.
  - Three compiled mutations rejected by1 training-read,2 provider-version and8 detached-audit regressions; exact compiled bytes restored.
  - Iteration12 compiled mutations rejected detached notification3/unstable retry identity1/active-retry rewrite3 tests. Exact compiled bytes restored. Existing14 activation cases preserved, with stricter same-commit notification/allocation-failure expectations replacing obsolete postcommit behavior.

--- test_results ---
Initial definitive red baseline2 pass/7 fail; initial implementation9 pass. Expanded target14/14 pass.
  - Latest measured backend2613/2613 (2202 core+411 callable), no skips/failures; TypeScript build passes. Coverage core96.68/90.46/96.48,index50.66/65.35/54.70,whole78.66/85.99/86.08 line/branch/function.
  - Iteration12 initial red baseline4pass4fail; implementation8/8 new tests pass. Full2621/2621=2202 core+419 callable, no failures/skips. Coverage core96.68/90.46/96.48,index50.66/65.28/54.70,whole78.66/85.99/86.08 line/branch/function.
  - Final iteration12 restored build2621/2621 backend,419/419 callable subset, unchanged core coverage floor, all248 runnable CI check_* commands and live coverage-doc pass. Secrets/syntax/isolated125-JS parity/42-file temp-index whitespace pass. Ordinary index and unrelated prior files/stories/rules/config preserved; actual lint, Android and emulator/deployed checks remain unrun.

--- limitations ---
TESTING, not complete. Three FULL-055 emulator and two Compose cases unrun locally; no Java/SDK, real Firestore isolation, device or deployed App Check proof.
  - Iteration12 supersedes the postcommit notification gap for newly handled activations by atomic in-app persistence. Notification storage outage now prevents new activation. Push/handset delivery, downstream consumers, historical missing notifications and suspension notification recovery remain open; read-only active retry deliberately does not backfill.
  - Iteration13 FULL-039 removes privileged direct provider write/delete overrides in the working-tree rules; real rules/deployed verification remains unrun. Other prerequisite provenance/admin-write bypasses, historical forged trust data and FULL-038 programme/duration/operator completion remain unfinished.
  - No deploy/provider calls, fee/flag/rules change, commit or push.

--- blocker ---
None

--- verification_note ---
TESTING: callable activation grant/audit/in-app-notification atomicity and honest client outcomes implemented; real Firestore/Android execution, privileged bypasses, historical notification reconciliation and push delivery remain unverified/open.
====================================================================================================
ID: FULL-056
STATUS: TESTING
PRIORITY: P0
PHASE: 25
TITLE: Collection evidence must reject fractional decimals before numeric conversion
DEPENDS_ON: ['FULL-001']

--- problem ---
Provider decimal strings with nonzero fractional digits can round to a safe integer and certify collection success/escrow locking.

--- root_cause ---
Both parseProviderStatusResponse and decideConfirmation validated decimal syntax with arbitrary fractional digits, then used Number and isSafeInteger; binary64 conversion discarded precision before whole-UGX validation.

--- files_likely_affected ---
functions/src/momoConfirmation.ts
  - functions/test/momoConfirmation.test.mjs
  - functions/src/index.ts

--- implementation ---
Require zero-only fractional digits before numeric conversion in both HTTP parser and direct adapter decision. Preserve existing positive safe-integer bounds and whole-UGX/zero-decimal compatibility.
  - Connected production consumers are queryMomoProviderStatus -> parseProviderStatusResponse and verifyAndConfirmCollection -> decideConfirmation, used by status polling and callback pull verification. No client payload, database schema, historical status, fee/rounding policy or flag changes.

--- acceptance_criteria ---
Reject nonzero decimal fractional evidence before Number conversion even when conversion would match the stored whole-UGX amount.
  - Apply the boundary both to authenticated HTTP parser output and direct/injected adapter decisions; no successEvidenceVersion or escrow commit on invalid evidence.
  - Keep invalid outcomes uncertain/recoverable; a later exact authenticated response may confirm, and repeated terminal verification must not duplicate the effect.
  - Retain valid positive safe integer numbers, whole-decimal strings, zero-only decimal suffixes and leading-zero compatibility; reject malformed/unsafe values.
  - Required local regressions/build/guards pass; keep actual provider/Firestore/Android verification explicit and do not claim full collection or production readiness.

--- unit_tests ---
Four added executed compiled-runtime tests: baseline35pass3fail across expanded38 cases ->38pass. Tiny fractions above/below integers, safe-limit fractions and300-zero suffix case rejected; valid exact whole/zero-only strings and limits retained.

--- integration_tests ---
Injected-dependency verifyAndConfirmCollection runtime case exercises parser and direct-adapter paths: no success marker/lock on fractional evidence, later exact response recovers, repeated verification commits only once. Not real Firestore/provider/device integration.

--- security_tests ---
Three compiled-code probes restore parser-only/decision-only/both loose decimal regexes:2/2/3 failures respectively. Compiled artifact bytes restored exactly.
  - Refund status already uses zero-only fractional syntax; unchanged. Numeric inputs are validated as represented safe integers; original JSON numeric text cannot be reconstructed after upstream JSON parsing.

--- test_results ---
Fresh baseline build2673/2673 backend and248/248 CI-declared guards passed before edits.
  - Restored implementation build and2677/2677 backend=2231core+446callables pass0fail/skip; core coverage90/80/90 floor passes96.68/90.46/96.48.
  - Final248/248 runnable CI guards,124/124 targeted regressions,446/446 separate callable subset,125-JS isolated compiler parity,5-document coverage consistency,secret/syntax and30-path temporary-index preservation/whitespace review PASS. Whole79.04/86.09/86.31; entry51.72/67.15/56.33. Gradle exit1 before compilation: JAVA_HOME/java missing. No real provider/emulator/Android/device/deployed verification; stays TESTING.

--- limitations ---
TESTING, not complete or externally verified. No actual provider authentication/status response, Firestore emulator, Android/device or deployed acceptance executed for this patch.
  - Historical evidence is not migrated or re-certified. Broader canonical state model, strict provider identity/job binding, reservation recovery, escrow eligibility, reconciliation, refunds and payouts remain separate unfinished work.
  - Do not enable payments or change approved fee/rounding/advance/retention policies.

--- blocker ---
None

--- verification_note ---
TESTING: exact decimal validation connected at both live collection boundaries with runtime failure/recovery/duplicate evidence; real provider/Firestore/Android and overall financial contract verification remain open. NOT READY.
====================================================================================================
ID: FULL-057
STATUS: TESTING
PRIORITY: P0
PHASE: 25
TITLE: New collection success must carry an exact provider job reference
DEPENDS_ON: ['FULL-001']

--- problem ---
Collection confirmation accepts provider success without the job reference sent at initiation, or can accept malformed stored job bindings when the reference is absent.

--- root_cause ---
The externalId comparison was conditional on presence; amount/currency equality and a provider-reference query silently waived the echoed job binding. No distinct provenance identified newly checked job references.

--- files_likely_affected ---
functions/src/momoConfirmation.ts
  - functions/test/momoConfirmation.test.mjs
  - functions/test/callables/collectionJobReferenceFlow.test.mjs
  - functions/test/handlers.emulator.mjs
  - functions/src/index.ts

--- implementation ---
Validate a usable single-document stored job reference and require a nonblank provider externalId exactly equal to it before a new success decision. Missing/unusable provider evidence stays UNKNOWN for later verification; contradictory references or malformed stored job binding require NEEDS_RECONCILIATION.
  - Persist jobReferenceEvidenceVersion=1 and the checked providerExternalId in the same success/escrow patch. Existing successEvidenceVersion=1 remains monetary evidence, not retroactive proof of a job-reference check. Historical terminal semantics/rows and non-success outcomes unchanged.
  - Existing initiation sends input.jobId as externalId. Both polling and callback pull-verification use the same parser/orchestration. Existing conditional update/commit helpers remain unchanged; no client callback body is trusted.
  - The live loadStoredTransactionByRef mapper no longer String-coerces jobId; non-string stored identifiers become an invalid empty binding and cannot pass the new check. No other query/authorization/commit adapter behavior changed.

--- acceptance_criteria ---
A new provider success missing a usable externalId cannot write success evidence or fund escrow; applies to parsed and direct adapter paths.
  - Require exact stored job equality without trimming/case-folding; do not silently accept malformed stored job paths. A conflicting reference requires explicit reconciliation, not automatic retry.
  - A later exact response may recover UNKNOWN and commit once; stale transaction revisions and competing confirmations must not overwrite newer bindings or duplicate escrow effects.
  - Persist the checked reference and additive check version with the success/escrow commit; do not migrate historical monetary-evidence tags into identity evidence.
  - Build/unit/helper regression and security probes pass; real Firestore/provider/operator/Android validation remains an explicit release gate, not a claim based on fakes.

--- unit_tests ---
Four added compiled-runtime tests: expanded42-case suite baseline39pass3fail ->42pass; missing/malformed provider/stored bindings, exact equality, UNKNOWN recovery, duplicate verification, mismatch hold and immutable historical version1 semantics.
  - Seven existing positive/stale/money/currency fixtures now include the job reference actually sent at initiation; assertions preserved, not weakened.
  - One SOURCE mapper contract in the helper file:4pass1fail baseline ->5pass. This pins the live raw-type boundary but does not execute the assembled callable/axios integration.

--- integration_tests ---
Four compiled orchestration + real update/commit helper tests with FakeFirestore: same-transaction provenance/escrow staging, missing/mismatched no-effect, changed payment binding abort and competing queries with explicitly serialized fake commits. Not real Firestore isolation.
  - Two real Firestore handler-suite cases WRITTEN NOT RUN: six competing confirmations with a single commit winner/shared updateTime; missing-reference no-effect then exact recovery/read-only retry. Provider remains injected, not actual MTN verification.

--- security_tests ---
Four compiled probes independently restore missing-reference acceptance/remove equality/remove stored binding validation/omit new provenance:3/3/1/3 tests fail. Exact compiled bytes restored.
  - Authenticated query still uses stored providerReferenceId; callbacks remain locator hints only. No rule widening, payment-flag, fee/rounding, SDK authorization or existing version1 consumer change.
  - Additional SOURCE mutation restores mapper String coercion and fails1 contract; source restored byte-for-byte. Compiled artifacts retain the intended mapper behavior.

--- test_results ---
TypeScript build and2686/2686 backend=2235core+451callable pass0fail/skip. Core90/80/90 floor passes96.68/90.49/96.48.
  - Pure confirmation42/42 and new helper/SOURCE5/5 pass. Emulator JS syntax passes, not execution.
  - Final248/248 runnable CI guards,133/133 targeted regressions,451/451 separate callable/helper subset,125-JS isolated compiler parity,5-document live coverage consistency,secret/syntax and32-path temporary-index scope/whitespace preservation PASS. Coverage core96.68/90.49/96.48,entry51.72/67.15/56.33,whole79.24/85.97/86.55. Real Firestore/provider/Android/operator checks remain unverified; no readiness upgrade.

--- limitations ---
TESTING, not complete/externally verified. Real provider response compatibility, Firestore isolation/handler cases, Android/operator/device and deployed acceptance unrun locally without JVM/artifacts/authorized environment.
  - New pending/unknown records whose provider omits externalId intentionally remain unconfirmed; do not retry collection or synthesize the missing reference. Preserve reservations until evidence/reconciliation.
  - Historical terminal records and version1 monetary evidence are not re-certified, rewritten or backfilled; downstream consumers still need the broader canonical-contract/history audit. The new tag describes this writer check, not cryptographic proof or a completed privileged-client audit.
  - FakeFirestore does not supply real commit isolation. Initial helper controls needed a valid legacy payable budget; an unsynchronized concurrent run exposed partial fake-commit visibility. The concurrency test now explicitly serializes fake commits with competing queries; only the unrun real Firestore tests can verify actual isolation.
  - Accepted-quote/assignment provenance, canonical financial lifecycle, reservation recovery, reconciliation, refund/payout/ledger and other sinks remain unfinished. No fee/flag/provider/deploy authorization inferred.

--- blocker ---
None

--- verification_note ---
TESTING: exact job-reference evidence enforced for new collection success through live shared confirmation; runtime/helper regressions pass. Historical identity provenance, actual provider/Firestore/Android/operator compatibility and broader financial workflows remain open. NOT READY.
====================================================================================================
ID: FULL-058
STATUS: TESTING
PRIORITY: P0
PHASE: 25
TITLE: Collection lookup must reject ambiguous and malformed identities
DEPENDS_ON: ['FULL-001']

--- problem ---
Collection status can authorize a coerced stored payer or select an arbitrary payment when public reference aliases collide; malformed provider identifiers reach provider access.

--- root_cause ---
Stored clientUid/providerReferenceId were String-coerced; limit(1) and direct-document precedence hid alias ambiguity, and nonterminal orchestration trusted durable provider identity before credentials.

--- files_likely_affected ---
functions/src/index.ts
  - functions/src/momoConfirmation.ts
  - functions/test/momoConfirmation.test.mjs
  - functions/test/callables/collectionLookupIdentity.test.mjs
  - functions/test/handlers.emulator.mjs

--- implementation ---
String-only payer/provider mapping; bounded two-alias lookup rejects duplicates and direct-document/other-row alias collisions. Shared by status polling and callback pull-verification.
  - Revision-CAS reconciliation hold for malformed/blank/padded nonterminal provider reference before config/token/provider access. Original evidence retained; terminal history unchanged.

--- acceptance_criteria ---
Never coerce stored payer into an authenticated uid or select first of multiple matching provider aliases.
  - Unique canonical document IDs, unique provider aliases and same-row dual matches still resolve; unknown/colliding references fail without writes; lookup errors cannot bypass checks.
  - Malformed nonterminal provider references cannot acquire credentials, query provider, certify success or fund escrow. Hold only exact snapshot; stale CAS cannot overwrite.
  - No automatic retry, history rewrite, flag/policy/rule widening; real Firestore/provider/Android evidence remains a release gate.

--- unit_tests ---
Three new compiled-runtime cases cover malformed reference hold, stale CAS and unchanged terminal semantics; full confirmation45/45 pass.

--- integration_tests ---
Seven actual assembled status-callable/mapper tests with FakeFirestore (no provider/network); combined confirmation/lookup52/52 pass.
  - Two real Firestore assembled-handler tests written/syntax checked NOT RUN (no Java). Fakes do not prove commit isolation.

--- security_tests ---
Four compiled mutations (payer coercion, duplicate acceptance, document/alias collision acceptance, malformed-reference bypass) fail1/1/1/3 tests; bytes restored and TypeScript rebuilt.
  - Owner denial, unknown refs, no writes on ambiguity, query error propagation, original malformed evidence preservation and no job/escrow creation tested.

--- test_results ---
Fresh baseline2686/2686. New regressions initial45pass6fail/51 ->51pass; seventh callable7/7pass.
  - Final build2696/2696=2238core+458callable pass0fail/skip; core96.68/90.50/96.48, entry52.31/67.13/57.26, whole79.48/85.89/86.63. Handler pin280 written, not run locally.

--- limitations ---
TESTING, not complete. Provider/real Firestore/Android/operator/deployed acceptance unrun. No external verification.
  - Bounded reads do not enforce global alias uniqueness or prevent concurrent alias insertion. Canonical identity/history audit and duplicate remediation remain open.
  - Direct-ID reads require an additional equality query; backend lookup failures intentionally fail closed. No UUID-format migration or terminal-history repair.
  - FULL-001 canonical workflows, reservations/reconciliation/refunds/payouts/ledger and independent backlog remain open.

--- blocker ---
None

--- verification_note ---
TESTING: local compiled runtime and assembled callable regressions pass; ambiguity/race/history and real provider/Firestore/Android/operator validation remain open. NOT READY.
====================================================================================================
ID: FULL-059
STATUS: TESTING
PRIORITY: P0
PHASE: 25
TITLE: Confirmation must retain the authorized server snapshot
DEPENDS_ON: ['FULL-001']

--- problem ---
A second record load after status-query authorization can adopt a changed payer or retargeted alias without authorizing that replacement snapshot.

--- root_cause ---
getMoMoCollectionStatus authorized its local stored snapshot, but buildConfirmationDeps loaded the original public reference again; selected reference/payer and actual confirmation snapshot could diverge.

--- files_likely_affected ---
functions/src/index.ts
  - functions/test/callables/collectionAuthorizedSnapshot.test.mjs

--- implementation ---
Require the server-selected snapshot in the private dependency factory; its loader returns only that snapshot for the canonical transaction ID.
  - Both status callable and authenticated callback pass their selected snapshot; no client data supplies the snapshot. Existing revision-CAS update/commit helpers remain authoritative against stale writes.

--- acceptance_criteria ---
No replacement payer, provider reference or aliased document can be adopted between authorization and confirmation.
  - Stale pending snapshots cannot update replacement/deleted rows or recreate a payment; error instructs no payment retry.
  - Terminal responses may reflect the authorized snapshot; no unauthorized replacement outcome is exposed. Preserve historical semantics and legitimate unique aliases.
  - Retain server-only credentials/provider verification and CAS success/escrow commit. No financial flag/policy/rule widening or deployment.

--- unit_tests ---
No pure-core API change; existing2238core tests and coverage floor remain green.

--- integration_tests ---
Four new real assembled-callable/FakeFirestore regressions: payer replacement, alias retarget, stale hold and deletion interruption.0pass4fail ->4pass. Actual mapper/orchestration/CAS helper executed, no provider contact.
  - Existing real-Firestore concurrent confirmation/recovery handlers written/unrun; this iteration does not claim actual isolation or provider acceptance.

--- security_tests ---
Independent compiled mutation restores dependency reload and fails all4 tests; original bytes restored and rebuilt before authoritative full verification.
  - No second public reference lookup; notification identity and confirmed snapshot stay aligned. Original owner receives only selected snapshot, not another payer outcome.

--- test_results ---
Final TypeScript rebuild2700/2700backend=2238core+462callable0fail/skip.
  - Core96.68/90.50/96.48; entry52.36/67.17/57.26; whole79.49/85.91/86.63. Existing handler280/SOS6/rules215 pins unchanged; unrun locally.

--- limitations ---
TESTING, not complete/external. Fakes do not prove real Firestore commit isolation. Actual provider/Android/operator/deployed acceptance absent.
  - Terminal responses use selected snapshot and are not a freshness guarantee; concurrent privileged mutations require broader immutable-binding/history audit.
  - Global alias uniqueness/concurrent alias insertion and FULL-001 canonical financial lifecycle remain unresolved.
  - Safe independent dependency-boundary hardening, not permission to enable payments or skip blocked policy/provider evidence.

--- blocker ---
None

--- verification_note ---
TESTING: authorized snapshot pinning connected across both entry points with4red-to-green assembled security regressions. Actual Firestore/provider/Android/operator and broader identity/financial verification open. NOT READY.
====================================================================================================
ID: FULL-060
STATUS: TESTING
PRIORITY: P0
PHASE: 25
TITLE: Malformed or unknown collection state cannot certify success or enter verification
DEPENDS_ON: ['FULL-001']

--- problem ---
Stored arrays can be coerced into terminal success and unknown durable states enter provider verification as though pending.

--- root_cause ---
The live mapper used String(status); decision and orchestration assumed all other states were valid nonterminal collection records.

--- files_likely_affected ---
functions/src/index.ts
  - functions/src/momoConfirmation.ts
  - functions/test/momoConfirmation.test.mjs
  - functions/test/callables/collectionStoredState.test.mjs
  - functions/test/handlers.emulator.mjs

--- implementation ---
String-only live status mapping; shared private classifier recognizes only canonical collection states without coercion.
  - Direct decision returns action none/reconciliation for invalid state; orchestration returns read-only reconciliation before config/token/provider with no evidence rewrite. Known string normalization and genuine terminal history preserved.

--- acceptance_criteria ---
Malformed or unknown stored state cannot manufacture success, acquire credentials, query provider, mutate payment or fund escrow.
  - Repeated verification stays read-only and owner-only; malformed status/version/timestamp evidence retained for explicit manual reconciliation.
  - Recognized PENDING/UNKNOWN and terminal string compatibility retained; do not map legacy or other payment-system statuses into canonical collection evidence.
  - No financial flags/policies, client/rules/index contracts or history migration changed; real provider/Firestore/Android acceptance remains open.

--- unit_tests ---
Three compiled-runtime cases cover malformed types/unknown state across provider outcomes, repeated effect-free orchestration, and valid string state/history compatibility. Expanded confirmation48/48 pass.

--- integration_tests ---
Three actual assembled-callable/mapper FakeFirestore cases exercise array-success coercion, repeated unknown-state reads/owner denial and historical canonical evidence. New combined runtime+callable51/51 pass.
  - One real-Firestore assembled-handler case written/syntax checked NOT RUN (no Java); no claim of provider or commit-isolation proof.

--- security_tests ---
Compiled mapper-coercion and both-state-guard removal mutations fail2/4 tests; bytes restored before build/full suite.
  - No config/token/provider/writes/escrow on invalid state; original malformed evidence preserved. Client write authorization audit remains separate.

--- test_results ---
Fresh baseline2700pass; new regressions47pass4fail of51 ->51pass.
  - Final build2706/2706backend=2241core+465callable pass0fail/skip; core96.69/90.54/96.48, entry52.39/67.33/57.26, whole79.51/85.97/86.64. Handler pin281 written, not executed locally.

--- limitations ---
TESTING, not complete/external. No real provider/Firestore/Android/operator/deployment acceptance.
  - Reconciliation response is read-only, not a persisted hold, evidence repair or operator workflow; unknown statuses remain original for explicit resolution.
  - Known genuine terminal semantics unchanged; no history re-certification. Canonical financial lifecycle/readers, immutable bindings and privileged-write audit remain open.
  - Safe independent fail-closed slice before FULL-001 completion; no rollout authorization or policy/fee change.

--- blocker ---
None

--- verification_note ---
TESTING: canonical state validation connected through both confirmation entry points; red-to-green runtime/assembled regressions pass. Explicit historical reconciliation and real provider/Firestore/Android acceptance remain open. NOT READY.
====================================================================================================
ID: FULL-061
STATUS: TESTING
PRIORITY: P0
PHASE: 25
TITLE: Stored currency coercion cannot manufacture monetary success evidence
DEPENDS_ON: ['FULL-001']

--- problem ---
Live confirmation can certify monetary success when malformed stored currency was String-coerced to UGX, while the actual escrow helper correctly rejects the original raw currency.

--- root_cause ---
The mapper normalized the stored currency type before the otherwise-strict decision; commitSuccess reads the raw document, exposing inconsistent validation across the assembled workflow.

--- files_likely_affected ---
functions/src/index.ts
  - functions/test/callables/collectionCurrencyMapping.test.mjs

--- implementation ---
String-only stored currency mapping; existing strict core rejects malformed currency without manufacturing evidence, while CAS update preserves raw currency.
  - No decision/commit policy change or historical terminal repair; valid canonical UGX and uncertainty recovery remain supported.

--- acceptance_criteria ---
Coercible durable currency cannot acquire successEvidenceVersion or jobReferenceEvidenceVersion, externalId provenance or escrow application from a matching provider response.
  - Exact UGX still commits checked success/escrow once; read-only retry does not repeat provider query or payment writes.
  - Incomplete provider evidence stays UNKNOWN, then complete evidence reconciles malformed durable currency without certification.
  - Keep original malformed currency/history, revision-CAS and all financial flags/policies/rules/index/client contracts unchanged.

--- unit_tests ---
Existing strict amount/currency core regressions and2241core tests remain green; no pure-core API or policy change.

--- integration_tests ---
Three actual assembled-callable/mapper/token-status adapter/parser/core/update-success helper cases, Firestore+HTTP+FCM I/O substituted. Corrected fixture1pass2fail ->3pass.
  - No actual provider, Firestore emulator, operator or Android acceptance; fake isolation and substituted server timestamp do not establish deployed semantics.

--- security_tests ---
Compiled mapper mutation restoring currency String coercion fails2tests; bytes restored and rebuilt before full verification.
  - Malformed evidence/provenance/escrow absence, raw currency preservation, UNKNOWN recovery, valid exact success and no-write/no-query retry asserted.

--- test_results ---
Final TypeScript build2709/2709backend=2241core+468callable0fail/skip.
  - Core96.69/90.54/96.48; entry52.82/67.33/58.49; whole79.68/85.95/86.89. Handler281/SOS6/runnable rules215 unchanged, unrun locally.

--- limitations ---
TESTING, not complete/external. Actual provider/Firestore/Android/operator and deployed acceptance absent.
  - Initial0pass3fail included a fixture defect: unmaterialized serverTimestamp made replay escrow false. Fixture models transform with actual SDK Timestamp and retains original replay assertion; production unchanged.
  - Initial positive setup reached FCM credential resolver and failed. FCM now explicitly stubbed, as are axios token/status methods; no real-provider acceptance inferred.
  - No history re-certification, canonical financial migration, global alias uniqueness/race closure or completed privileged-write audit.

--- blocker ---
None

--- verification_note ---
TESTING: live currency boundary fixed and assembled HTTP-adapter/parser/commit regressions pass with substituted I/O. Real provider/Firestore/Android and canonical/history workflows remain open. NOT READY.
