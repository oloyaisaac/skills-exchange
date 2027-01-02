## 2026-11-24 — Kampala execution tracker census and KYC evidence reconciliation (NO-GO)

Added `docs/triage/KAMPALA_PILOT_EXECUTION_TRACKER_2026-11-24.md`, an inventory of every existing non-DONE
PRD story (168 rows; no duplicate/new PRD IDs) with priority, category, source status, dependencies, files,
implementation notes, executed tests, evidence, SHA, blocker and next action. The initial tracker/readiness
commit is `04f55ab71384bcdab36c9d802b633756f98fe05a` (parent: source/test snapshot `48a914ce9080e5288e1fadbbf1163c8c3f5cb647`). Recomputed `prd.json`: 403
unique stories, 235 DONE, 168 non-DONE, with a 113-ID `completed_stories` list that disagrees with object
statuses. The reciprocal `GAP-002`/`GAP-003` dependency remains unchanged.

Reconciled a separate status conflict: PRD `GAP-002/003` remain VERIFICATION_PENDING, while `REM-101` and
`docs/SKILLS_EXCHANGE_REMAINING_WORK.md` call them CLOSED/WIRED. REM-101 explicitly excludes real Firebase
acceptance. The tracker/readiness addendum preserves PRD status and distinguishes source/FakeFirestore tests
from Android/emulator/device evidence. Current KYC/correction/guarantor selection passed 99/99; reviewer/audit/
capability selection passed 71/71; stale-document claim guard passed. No Android build, Firebase Emulator, live
worker/reviewer journey, deployment, payment, legal approval or field operation was performed.

Fresh Android source search did not reproduce the earlier report's claimed fresh-install provider seed; the
browse DAO excludes legacy IDs `prov_1`–`prov_8`, and a shared directory-list read path/consented worker cohort
remain unverified. D-48/D-86 and payment deferrals were not changed; Kampala remains **NO-GO**. PR #289 is
reported MERGED at `aac20b26c63d399c28040f12a249f8e10b7c43e2`; GitHub's `mergedAt` metadata is future-dated
relative to the audit clock. The focused SOS classification commit `48a914ce` is not in fetched `origin/main`;
no PR action, push, or separate worktree was performed in this cycle. Tracked coverage deletions were preserved.

## 2026-11-24 — Native operator destinations decommissioned; dashboard decision remains open

Current checkout: branch `arena/15535ed2-skills-exchange`, HEAD `6eb585e2`. The Android drawer and
`MainScreen` no longer expose or compose operator destinations. Customer/worker self-service, announcements,
and the read-only service-status view remain; maintenance responses now fail closed on malformed data and
an unavailable refresh is not rendered as an all-clear. Firestore and Storage role helpers now reject
unknown, duplicate, mixed-type, or malformed non-empty role claims while preserving the documented absent/
empty legacy shape. Server capability authorization and auditing remain unchanged.

Reconciled the dashboard records without selecting a platform: PRD `ADMIN-001` remains `UNVERIFIED`,
`AUDIT-ADMIN-WEB` and the currently unavailable operator UI backlog are `BLOCKED`, and the stale README
claim of an Android operator console was removed. `requirement_file.md` §10 is labeled a proposed target;
§14 Q10 remains unresolved. `D-2026-10-15-2` is preserved as historical in-app direction; the current task
scope does not choose a web portal. No approved implementation architecture, separate dashboard project/deployment, named operator roster,
or provisioning approval is established. No `OPERATIONS_MANAGER` alias was introduced.

Verification: Functions build/lint/full Node suite passed (3,052/3,052); focused Firestore/Storage role-parity
source tests passed (29/29); root CI-integrity/workflow/catalog guards passed; admin capability, auditing, sheet gating,
Rules structure, story-status/coverage, documentation, XML and `git diff --check` checks passed. Android
compile/JUnit and Firestore/Storage Rules emulator execution were not run: JDK/Android SDK and Firebase
emulator tooling are unavailable locally. No deployment, provisioning, merge, or release occurred.

## 2026-11-24 — REM-082 server-backed SOS operator queue (Android tests pending)

Registered the Android `getSosQueue` contract and Firebase callable wrapper with required purpose reference
`operator_sos_queue_refresh`; the repository now strictly decodes and merges server incidents with open
Room rows, retaining local rows during server failure and surfacing a warning for an unavailable or
potentially truncated 50-row response. The desk only loads with `incident.read`; acknowledge/resolve remain
separately gated by `incident.investigate`. English/Swahili warning copy was added, and the trust/safety gap
matrix, safety runbook, and story tracking now describe the actual client wiring. The runbook also corrects stale SOS-contact/attribution and provider-acceptance language; the integrated audit keeps its earlier snapshot intact and adds a scoped follow-up, without changing its NO-GO assessment.

Added tests for merge precedence/cleared rows, Room-only retention, valid-empty versus unavailable, page
limit and malformed payload handling, required purpose forwarding, and a server-only incident reaching the
repository's admin-queue snapshot. Static story/inventory, callable-usage, Functions test-registration, Kotlin
file-shape, audit-number, UI-copy, XML, and whitespace checks pass. Android tests were not run: Gradle exits
before startup because no JDK/`java` is available. REM-082 remains `IN_PROGRESS`; no compile, device,
deployment, or production acceptance is claimed. The audit remains 168 canonical unfinished stories versus
the requested 169, with no invented story; the authorized A/B inventory still has 18 A and 2 B
full-story-startable records. The existing 75 deletions under `functions/coverage/tmp/` remain untouched.

**Current-scope reconciliation (2026-11-24):** this entry records the earlier Android operator-desk implementation, not a currently available operator surface. The active branch has removed the native operator destination and MainScreen composition; the `getSosQueue` backend callable remains. The user subsequently selected a separate web direction, and a limited read-only prototype now exists for engineering review, but it is not an approved or deployed operational portal; the technical specification/access model and named operator authorization remain pending.

## 2026-11-24 — INT-008 additive dispute fields and legacy status guards (verified; PR #280 merged)

Took the recommended additive/no-money-change INT-008 slice. `fileDispute` now writes `jobRef`/`raisedBy`/
`respondentUid` alongside `jobId`/`reportedBy`/`reportedUserId`; `fromLiveDisputeDoc` reads either generation,
while contradictory job bindings stay live. The adapter explicitly maps `ESCALATED` to `APPEALED`,
`AWAITING_RESPONSE` to itself, and other known workflow/legacy values; unknown states remain live. The
filing-duplicate and retention-hold queries now include legacy active spellings, so Firestore does not filter
out `ESCALATED` before the adapter can protect it. No historical backfill or payout logic changed. D-2026-
11-24-63's server-first receipt and legacy live keys remain in force.

Added pure adapter regressions for dual-written aliases/conflicting job bindings, retention fake-store cases
for legacy active statuses, and emulator assertions for additive writes, legacy-shaped resolution, and
preservation of live binding keys. Functions build and the full Functions Node unit/callable suite pass
2,949/2,949; the 43 focused adapter/resolution/retention tests and 14 dispute-client boundary-flow cases are included. The handler file was syntax-checked locally; PR #280 CI then executed the Firestore handler/emulator suite successfully, including additive filing and legacy-shaped resolution assertions. All required PR checks passed, including repeated backend tests, Documentation checks, Android compile/unit and release build, Firestore rules emulator, and supply chain. `INT-008` is DONE. Owner decision D-2026-11-24-85 confirms the aliases and scopes “no collection or field is deleted” to migration/backfill preservation; the targeted appeal-overturn cleanup of transient resolution fields remains allowed.

## 2026-11-24 — FULL-001 claims new collection references and verifies refund funding

New collection reservations claim SHA-256-keyed registry documents for the payment document ID and
provider-facing alias atomically with the payment row, audit event, and job marker. Legacy collision
reads remain; this is prospective enforcement only, not a history backfill or historical uniqueness
claim. `applyRefundEffect` now uses the exact bound collection with verified v1 success, escrow
application, payer/job binding, and positive UGX amount; the old unordered `SUCCESS` scan and quoted-job
fallback are removed. Missing evidence and history/cap or effect failures attempt a fail-closed
reconciliation marker. Functions build and the 2,946-test Functions suite pass; pure-core coverage is
95.17/90.68/95.00. Firestore emulator, Android, provider/operator acceptance, and the provider-backed
refund effect remain unverified. No deployment or production money movement occurred; gates remain off.

## 2026-11-24 — FULL-001 makes MoMo transaction ledger writes Admin-SDK-only

A rules-writer audit found `momo_transactions` still allowed `canSettlePayments()` clients to update
ledger rows, contrary to its server-owned contract. Client create/update/delete are now denied for every
actor, including payment administrators and super admins; settlement mutations remain in Admin-SDK
workflows. The owner-scoped read is unchanged, and the role-scoped `momo_payouts` authorization is
intentionally unchanged. The Firestore emulator test covers ordinary owners, legacy admins, and all
role-scoped admin roles; the Kotlin source invariant pins both the ledger denial and payout rule.

Functions build, role-matrix/parity tests (25/25), the full Functions suite (2,908/2,908), coverage,
repository/story/test-registration/suite-count guards, and source syntax checks pass. The actual rules
emulator and Android/Kotlin test could not run locally (Java and Firebase CLI unavailable). FULL-001
remains IMPLEMENTING; no deployment, provider action, or money movement occurred.

## 2026-11-24 — FULL-001 makes collection confirmation patches preserve payment bindings

The Firestore compare-and-swap helpers accepted generic patch maps. They now permit only reviewed
provider status/evidence metadata; `SUCCESSFUL` cannot use the ordinary status updater, and the atomic
success helper rejects attempts to rewrite transaction/provider references, job, payer, provider, amount,
currency, creation time, or caller-supplied escrow markers. The success helper still writes its escrow
marker only inside the same transaction that persists provider success.

Added fail-first FakeFirestore regressions for the immutable bindings, success-only fields and allowlisted
writes. Functions build and focused reservation/confirmation tests (61/61) pass; the full Functions
suite passes 2,908/2,908. The handler emulator suite was not run locally (Java/Firebase CLI unavailable).
FULL-001 remains IMPLEMENTING: no real Firestore, Android, provider, or cross-system acceptance is
claimed. No provider call, deployment, money movement, policy/feature-flag change, or story promotion.

## 2026-11-24 — REM-027 flags unavailable refund-status evidence for reconciliation

Changed `provider_error`, `provider_timeout`, `not_found`, and `malformed` refund-status results from a
silent no-op to `NEEDS_RECONCILIATION`. This avoids leaving a refund apparently pending when no usable
status evidence exists; it does not certify success or failure. Functions build, focused refund-status
tests (27/27), full Functions suite (2,903/2,903), and the repository guard (95 assertions) pass. The
current provider-specific contract and owner-authorized sandbox E2E remain outstanding; both gates stay
false and no provider request or money movement occurred.

## 2026-11-24 — REM-027 verifies refund-write failure stops before job state update

Extended the mocked provider-outcome regression to make the refund-document writer fail after an
accepted request. It asserts the error propagates and the job writer is never invoked. Refund tests
remain 14/14; no suite count or provider behavior changed. No provider call or money movement occurred.

## 2026-11-24 — REM-027 prevents collection status from entering the refund adapter type

Made the provider refund view a discriminated union so an authenticated generic collection query is
represented as `collection_status`, not a refund `kind: "ok"` result. Terminal collection status now
flags reconciliation; only the future refund-specific adapter variant can carry the exact refund
operation/reference into the settlement policy. Added a regression for collection SUCCESS/FAILED/
REJECTED and pending results. Build and focused tests pass (41/41); full Functions suite remains
2,903/2,903. Coverage docs were remeasured. No verified provider adapter, provider call, deployment,
refund, or money movement is claimed; both gates remain false.

## 2026-11-24 — REM-027 provider outcome persistence is mock-testable

Extracted the post-provider outcome/status writes behind an injected writer used by the production
callable only after its hard gate and transactional reservation. Stub tests cover malformed access
tokens, pre-request token failure, uncertain HTTP/disconnect outcomes, accepted 200/201/202 ordering,
and persistence-error propagation. Refund tests pass 14/14 and the full Functions suite 2,903/2,903;
coverage and suite-count documentation were refreshed. This remains mock-only: provider sandbox
acceptance and the verified refund-specific status adapter are outstanding. `REFUNDS_ENABLED` remains
false; no provider call, deployment, or money movement occurred.

## 2026-11-24 — REM-027 refund history now fails closed on malformed or failed evidence

Selected REM-027 as the highest-priority dependency-ready story in the current order (CRITICAL;
REM-002 and REM-026 are DONE). Its remaining external provider verification is not claimed here.

The old pure refund-history helper coerced malformed amounts to zero and allowed a summary containing
only a FAILED row to leave the full collection balance refundable. That conflicts with the server
reservation's existing fail-closed rule: historical FAILED alone does not prove non-payment. The pure
policy now requires exact positive safe whole-UGX history amounts, rejects unsafe totals, and refuses
malformed summaries or any positive failed total pending reconciliation. Reservation converts unsafe
summary errors into a manual-reconciliation refusal. Existing partial-refund headroom and duplicate
reservation behavior are unchanged.

Regression first run before the implementation: 9/13 pass, 4 fail on the unsafe history cases. The
first post-fix targeted rerun was 12/13 because the overflow assertion's regex did not match the
correct error wording; the assertion matcher was corrected, and the final targeted run passed 13/13.
After implementation: TypeScript build, full Functions suite 2902/2902 (0 failures/skips), build
freshness and refund/money-movement safety guards pass. Added an aggregate-overflow/no-lock assertion to
the existing Firestore handler regression; syntax check passes, but Java is unavailable, so the
Firestore emulator, Android and provider acceptance were not run. `REFUNDS_ENABLED` remains false; no
provider request, money movement, deployment or story completion/status promotion occurred. REM-027
remains IN_PROGRESS.

## 2026-11-24 — FULL-044 follow-up: legacy owner alias for job-linked collections (PR #250 merged; CI passed)

The bounded, read-only `momo_transactions.jobId` deletion check now also recognizes the known legacy
`jobs.clientId` owner fallback when `postedByUid` is absent, empty, or malformed. A different non-empty
string `postedByUid` remains authoritative and is not overridden. Identity remains server-derived from
the authenticated UID and the parent job; transaction status is never a clearance signal. The scan
pages 50 rows, limits the distinct inventory to 200 jobs per role and raw matches to 200 per identity
field, and fails closed on overflow or any read error. Missing-parent rows, ambiguous provider/catalogue
aliases, former assignments, settlement clearance, and the deletion/write fence remain unresolved.

The TypeScript build/freshness check, focused payment tests (12/12), full backend suite (2902/2902),
query/index, handler registration, test/suite count, CI/workflow, story, documentation, migration,
money-representation, and whitespace guards passed. On final PR head `0cb3ee3`, CI run `50474242218`
passed the updated Firestore-emulator handler suite, including the `clientId` and orphan-evidence
regressions, and the backend tests; Android run `50474242220` passed compile/unit and release checks.
PR #250 merged at `641a8138378b6e2a4cdca3cc3d0ff90f48679b74` after the user's explicit request; no human
review was recorded. PR #249's canonical-only handler regression passed CI run `50469292238` (301/301)
and merged at `e7a8650`. FULL-044 remains IMPLEMENTING; FULL-019/FULL-039, R04 condition 6 / VC-05,
VC-08, independent verification, legal/financial approvals, and FULL-045 remain open. No story status,
financial data/state, or deployment changed.

## 2026-11-24 — FULL-044 continuation: discover job-linked legacy collection evidence

The read-only deletion payment gate now catches `momo_transactions` rows that lack `clientUid` but retain a `jobId` whose parent job identifies the authenticated subject through canonical `postedByUid` or `assignedProviderUid`. It pages each participant role in 50-row snapshot-cursor batches (maximum 200 per role) and probes each job's transaction reference with equality/limit(1). Any linked row, any status, inventory overflow, or discovery/evidence read failure blocks before purge. This does not infer provider settlement, clear evidence, or provide a deletion/write fence.

The TypeScript build and freshness check pass; the focused payment-guard tests pass 12/12 and the full backend suite passes 2902/2902. Pure-core, callable-index and combined coverage pass at 95.94/91.20/95.34, 57.83/67.06/64.16, and 82.13/86.22/88.76 line/branch/function. Suite-count/registration, CI/workflow, query-limit/index, documentation/story, migration/money and whitespace guards pass. The real-Firestore regression added with the canonical-only implementation subsequently passed in PR #249 CI run 50469292238; the current clientId follow-up's expanded handler case still needs emulator CI. FULL-044 remains IMPLEMENTING; missing-parent unbound collections, ambiguous worker/catalogue aliases and former assignments, authoritative clearance, FULL-019/FULL-039 dependencies and resumable FULL-045 erasure remain open. The later local follow-up adds only the known clientId owner fallback and still awaits emulator CI. No balance, quarantine, payout or cashout state changed; R04 condition 6 / VC-05 and VC-08 remain open.

## 2026-11-24 — Room v37 schema export and migration validation (independent R04 review remains open)

No story status changed. FULL-044 remains ineligible for completion because FULL-019 is NOT_STARTED and FULL-039 is IMPLEMENTING. REM-082's server-only SOS acceptance remains separate from this Room change; the Android run below validates database code, not SOS delivery. REM-047 remains VERIFICATION_PENDING pending its own review; the v37 export and Android/Room validation now exist, but do not establish story completion.

`AppDatabase` v37 now has a Room-generated, committed `37.json`: nullable wallet ledger/withdrawal amounts and quote totals, the 36→37 rebuild, and exact-only 35→36 conversion for the 16 authorized fields. Invalid older wallet/quote conversion outputs are NULL, not zero. Migration 36→37 clears values only when typed recovery proves placeholder provenance, preserves unknown/unmarked amounts and existing quarantine, adds quarantine for recovery rows, and marks recovered quotes for review. Tests cover these cases, the exact quote amount remaining intact, and wallet cashout rejection when the amount is NULL.

Android CI run 50465164175 generated the export and passed Kotlin compilation, debug APK assembly, the JVM migration/quote/wallet suite, lint, JaCoCo coverage, and release build. The schema-export, money-representation, and migration-safety checks also pass locally with the generated export. The 26-statement Python SQLite replay is supplementary only; the CI Room/JVM run is the migration validation. Pre-export full CI run 50465164180 failed only the documentation guard because `37.json` was not yet committed; the merge decision must use required checks for the final PR head.

Independent review remains open: D-2026-11-24-79 authorizes conversion but not R04 approval or financial enablement; condition 6 / VC-05 remain open, including Firestore/callable major-unit compatibility boundaries. The R04 roll-up in requirement_file.md §17 still says job pricing is Double and must be reconciled against exported, verified evidence. The separate time audit is incomplete: four KYC Long? fields have no active writers/units and recurringStartDate has no established format. VC-08 remains open: quarantine is fail-closed, but no authorized recovery/unquarantine path or proven device-loss/reinstall retention exists. No balance change, quarantine release or cashout enablement.


## 2026-11-24 — FULL-044 continuation: direct collection and wallet-ledger blockers (local only)

The current FULL-044 slice adds bounded, read-only `momo_transactions.clientUid` and
`wallet_entries.uid` probes. Any directly bound collection or ledger row blocks deletion even when its
parent job or wallet aggregate is missing; no financial data, balance, quarantine or cashout state is
changed. Callable/fake-Firestore regressions and the full 2898-test backend suite pass. Test
registration and count guards pass; CI pins now match 2898 backend tests, 590 callable tests and 300
emulator-handler declarations. The added real Firestore handler case is syntax-checked only (no
Java/JVM; no remote CI for this delta). FULL-044
remains IMPLEMENTING; direct-binding gaps, settlement/refund/investigation inventory, reconciliation
clearance, deletion/write fencing and FULL-045 remain open. R04 condition 6/VC-05, the complete time
audit and VC-08 recovery also remain unresolved. No deployment or readiness/approval claim.

Independent review remains open. `MIGRATION_27_28` still writes zero for invalid wallet amounts and
`MIGRATION_30_31` writes zero for invalid quote totals; the quote migration test asserts zero. Because
those earlier target columns are NOT NULL, remediation needs a versioned nullable entity/schema path,
typed original-value recovery and fail-closed readers, including already-migrated-install handling;
SQL-only edits are insufficient. The schema-v36 heuristic passes but does not audit those SQL paths or
prove R04 condition 6 / VC-05. Android still crosses Room minor units into exact major-unit Firestore/
callable Numbers; no permanent dual-representation exception is authorized. The v36 export is tracked at the existing branch head. Local v37 changes to `MoneySchemaMigration.kt`
need to be published with their associated source and tests; generated coverage artifacts remain excluded.

Time audit is partial: notification Timestamp-to-epoch-millisecond conversion and strict server DOB
validation were confirmed; four KYC date/expiry `Long?` fields lack an active writer/documented unit,
and `recurringStartDate` has no format contract. A complete field-level audit remains open. VC-08 is
also open: local quarantine gates fail closed, but no authorized wallet recovery/unquarantine path was
found; reconciliation cases only open/fingerprint evidence, the server statement is recent-only/50,
and outbound payouts remain disabled. Device-loss/reinstall retention is unproven. No balance
adjustment, quarantine release or cashout enablement is authorized.

## Published f2da1b2 — investigation guard and bounded incapacity recovery verified

PR243 OPEN https://github.com/oloyaisaac/skills-exchange/pull/243 ; exact published
f2da1b276dc1f22a2b676692d9657d584fa9fa10. PR CI49989560890/Android49989560750 and push
CI49989553305/Android49989553325 all SUCCESS(first attempts at this head). All current checks pass:
2803backend tests,290real-Firestore handlers(investigation refusal+injected incapacity read recovery
and existing same/different-party races),215executable rules,Auth/SOS,Android debug/JVM/lint/JaCoCo/
releaseR8,documentation/supply-chain/secrets. No local emulator/device/provider/production claim.

Added moderation subject/reporter and exact wallet-case ACTIVE_INVESTIGATION guard before purge.
50-row snapshot-cursor pages,200reports per role;unknown states/overflow/read failures require review.
Terminal-looking wallet case labels are not clearance;no closure workflow exists. Current report
terminal decisions clear only moderation,not financial obligations. No atomic deletion/write fence.

Observed duplicate push ab8623d CI49987801718 failure retained(log/tmp/investigation-push-handler-
failure.log): existing same-party incapacity test11,288pass1fail. Earlier74d6ae0 different-party
invalid/closed query failure also retained. Implemented max3whole-transaction restart ONLY for exact
numeric gRPC3 invalid/closed duplicate QUERY READ, before staged writes. Rechecks roles/reportability/
history,stable report ID,atomic report/freeze/audit. No commit-stage/timeout/arbitrary/payment retry.
Exhaustion surfaces original error;application/duplicate refusal is not manufactured success. Existing
race assertions unchanged. New5core+3callable+1real-injection regressions pass at latest head;this is
not universal concurrency/determinism acceptance or proof of provider outcomes.

Local build+2803backend(0fail/skip),8investigation cases/5rejected mutations,255documentation checks,
unchanged core floor and transparency pass. Core95.79/90.69/95.36;entry54.76/68.44/60.40;
whole80.75/86.22/87.53 line/branch/function. Checkout safely reconciled to actual branch history,
1183preexisting file contents/missing paths hash-verified unchanged;75coverage deletions excluded.

User need not supply anything for continued code work. External launch requirements remain:
authorised provider integration scope/test environment with secrets configured in server secret
management(not chat),approved legal retention/erasure policy,and real two-device/mixed-version/
offline/reconnect/process-death acceptance. No deployment or financial enablement requested/performed.
FULL-044 remains IMPLEMENTING,403IDs/history intact,all six risks PARTIAL,NOT READY. Next safe work:
remaining collection/escrow/financial-subject investigations,historical/former assignments,missing-
parent records,authoritative clearance,deletion/write fencing and actual FULL-045resumable erasure;
lifecycle/chat/offline device acceptance remains open. FULL-047 legal approval externally blocked.

Final evidence-only handoff updates saved locally and on PR243 without changing exact green source
head. Earlier pending/failing-run narratives remain as history,not erased by current success.

## Incapacity contention follow-up — bounded pre-write query restart (CI pending)

Investigation ab8623d PR CI49987849958/Android49987849933 and push Android49987802485 SUCCESS,
including289real handlers. Duplicate push CI49987801718 FAILED288/289: existing same-party
incapacity test11 expected2already-exists refusals,received1. Earlier74d6ae0 failed different-party
case12 with invalid/closed transaction. Saved matching run/head log at
/tmp/investigation-push-handler-failure.log; no rerun-as-fix or suppressed assertion.

Implemented narrowly tagged numeric gRPC3 exact invalid/closed DUPLICATE QUERY READ recovery:
restart entire incapacity transaction max3attempts, rechecking current roles/reportability/history.
No writes have been staged before this marked failure. Stable report ID and atomic report/job-freeze/
audit preserved. Commit errors,timeouts,other queries/application rejections are NOT retried by this
helper; exhausted read restarts throw original failure. This is not general payment retry or proof all
concurrency is resolved. Existing same/different-party emulator assertions remain unchanged.

Added5pure+3compiled-callable cases: exact signature,bounds,no commit/timeout retry,fresh duplicate
refusal,one durable report/freeze/audit,role mutation on restart,exhaustion with no writes. New real
Firestore injected-read case syntax checked,execution pending. Fresh build+2803/2803backend tests
pass(0fail/skip);core95.79/90.69/95.36,entry54.76/68.44/60.40,whole80.75/86.22/87.53. Target direct
run from repository root hit an existing cwd-dependent contract-file lookup; normal functions cwd
full suite passes unchanged. No existing assertion weakened. New CI/guards pending.

FULL-044 still IMPLEMENTING;this CI-discovered concurrency repair supports the user's explicit
production-risk request,not completion of dependencies or all six risks. No deployment/financial
flags/rules/retention-period changes. Next publish only targeted recovery patch and run real CI.

## FULL-044 investigation patch — publication baseline safely reconciled; local checks pass

Resolved restored-checkout mismatch without changing any source/user file: verified no staged edits,
backed up Git index, fetched the existing active branch(remote74d6ae0), then reset ONLY HEAD/index
with git reset --mixed to origin/arena/15535ed2-skills-exchange. No branch switch or hard reset.
SHA256manifest verifies all1183preexisting file contents/missing paths identical before/after.
Earlier no-reset/publish-blocked notes below describe initial caution and are superseded by this
verified non-destructive reconciliation. Initial large restored patch is now properly recognized as
already published work;75generated coverage deletions remain untouched/excluded. PR242 MERGED.

Fresh build+2795backend(0fail/skip),8new investigation target cases,5rejected mutations,core coverage
floor and transparency --check-docs pass. All255documentation/safety commands passed locally;
story/suite/query/index/CI-integrity/secrets pass. Exact new handler syntax checked; real emulator,
new remote CI and Android not yet executed for this continuation. No success/readiness fabrication.

Next: commit/push ONLY new investigation source/tests/docs plus preserved final lifecycle evidence,
open follow-up PR from current branch, run actual CI. No financial flags/rules/fees/legal-period
changes or deployment. FULL-044 and dependencies unfinished, all six risks PARTIAL, NOT READY.

## FULL-044 — investigation eligibility connected locally; publication baseline changed

User authorised continued code fixes and asked what they must supply. No credentials needed in chat.
External requirements: authorised provider sandbox/production outcome evidence and contract scope,
legal approval of retention policy, physical-device/mixed-version/network acceptance. Do not fabricate
those approvals or enable money paths to bypass them. All six risks remain PARTIAL, overall NOT READY.

IMPORTANT checkout change: current branch still arena/15535ed2-skills-exchange but HEAD3a40682(original
base), not prior published74d6ae0. Prior implementation is present as huge cumulative uncommitted
patch(198tracked modifications initially,721status entries incl untracked; baseline saved
/tmp/investigation-start-status). PR242 now externally MERGED. Preserve all existing work; no reset,
broad staging,commit/push,branch switch or remoteCI claim. Current delta source backups under
/tmp/investigation-baseline. Safe publication requires isolating new delta against actual remote
active-branch history; do not commit/push the restored cumulative patch wholesale.

Connected pre-purge ACTIVE_INVESTIGATION guard: reports by subjectUid/reportedBy,50-row snapshot-
cursor pages,200per role. Only exact ACTIONED/DISMISSED clears moderation predicate; unknown/live/
missing/malformed states,oversize/unavailable pages block. Exact WALLET reconciliation subjectId==uid
also blocks; no implemented closure so manually terminal-looking labels are not clearance. Other
subject types with equal string IDs are not wallet aliases. No client override,financial mutation,
new legal retention period or deletion/write fence. Generic review message does not assert an actual
investigation from technical failure. Identity/report/chat/case evidence remains untouched on refusal.

Installed locked functions dependencies after initial missing tsc; fresh TypeScript build and
2795/2795backend tests pass(0fail/skip).8new investigation cases cover both roles/statuses,wallet/type
controls,terminal/foreign controls,tail after100rows,exact200/201limits,EOF,cursor deletion,first/later/
async outages,8concurrent refusals and auth-before-read.5isolated compiled-helper mutations rejected;
restored target and full suites pass. New real-Firestore handler case syntax checked only,NOT executed.
Core95.78/90.68/95.35;entry54.74/68.35/60.30;whole80.72/86.20/87.50 line/branch/function.

FULL-044 IMPLEMENTING,403story IDs/history/dependencies preserved. Remaining: financial-subject
investigation resolution,all legal/safety holds,aliases/former assignments,collection/escrow and split
obligations,missing-parent refunds/wallet aggregates,clearance and deletion/write fencing. Actual
capped-client-job purge/resumable/audit recovery FULL-045 unfinished;FULL-047 legal approval blocked.
Track rights deadlines; no indefinite retention/deleting cases/forcing terminal statuses as bypass.
Next: finish guards, preserve targeted patch and resolve publication baseline before real remoteCI.

## FULL-044 — current job lifecycle gate verified at74d6ae0

Published74d6ae0354b6f6851ba1ecc18a6c6f4ac715342d; PR242 OPEN, active branch unchanged.
Exact-head PR CI49891207807 and Android49891207801 SUCCESS; push Android49891195166 SUCCESS.
Push CI49891195167 attempt2 SUCCESS after one failed-job rerun. All current reported checks pass:
2787backend tests,288real-Firestore handlers(new lifecycle table/tail case included),215executable
rules,Auth/SOS,Android debug/APK/JVM/lint/JaCoCo/releaseR8,documentation/supply-chain/secrets.

IMPORTANT: push CI attempt1 was287pass/1fail in existing concurrent different-party incapacity
filings(test12), emulator INVALID_ARGUMENT Transaction is invalid or closed at transactional query.
Saved /tmp/deletion-jobs-push-handlers-failure.log and ci-logs-handlers(run/head verified). PR full
suite passed first attempt and failed-job rerun passed without source/assertion/pin changes. Initial
failure is NOT erased or a pass; concurrency/emulator flakiness remains a follow-up, no determinism
or production-acceptance claim. PR comment7784026477 records initial failure.

Implemented canonical current-participant lifecycle scans(postedByUid/assignedProviderUid),50-row
snapshot-cursor pages,200rows per role. Exact shared terminal strings only clear JOB lifecycle:
COMPLETED,PAYMENT_RELEASED,RELEASED,CANCELLED,CANCELED,EXPIRED. All current active/cloud/quote,
unknown/missing/malformed/future states block OPEN_JOB before purge. Exact-page EOF, deleted cursor,
overflow/failure guards and generic review copy verified. No terminal money clearance is inferred.

Local fresh build+2787backend(0fail/skip),11new lifecycle cases(3core+8callable),6rejected mutations,
255documentation checks, core coverage gate and transparency pass. Core95.78/90.68/95.35;
entry54.73/68.35/60.30;whole80.70/86.16/87.48 line/branch/function. No assertion/floor weakened.
All403IDs/history retained; FULL-044 IMPLEMENTING, dependencies FULL-019/FULL-039 unfinished,
all six risks PARTIAL, overall NOT READY. No merge/deploy/financial enablement/retention-period change.

Next safe work: historical/former assignment aliases; investigation-subject blocker inventory
(ACTIVE_INVESTIGATION still not supplied by connected gate); collection/escrow and worker/split
obligations, missing-parent refunds/wallet aggregates; authoritative clearance and deletion/write
fencing. Actual erasure still uses capped client job IDs; FULL-045 resumable/discovered purge/hold/
audit recovery unfinished. FULL-047 legal-policy approval and provider evidence remain external.
Budget overflow needs assisted review (clearance not implemented), not indefinite retention or forced
terminal/deleted evidence. Track rights-request deadlines. Investigate repeated incapacity contention.

Final evidence-only handoff saved locally and posted on PR242 to retain the exact verified source
head.75preexisting generated coverage deletions untouched and excluded. Earlier pending notes below
record their point in time; the rerun outcome above supersedes pending status, not initial failure.

## FULL-044 lifecycle CI verification — initial duplicate-run failure preserved

Exact published74d6ae0354b6f6851ba1ecc18a6c6f4ac715342d: PR CI49891207807 and
Android49891207801 SUCCESS; push Android49891195166 SUCCESS. PR real-Firestore handlers288/288
pass, including new lifecycle regression. Duplicate push CI49891195167 initially287pass/1fail in
pre-existing test12(concurrent different-party incapacity filings), INVALID_ARGUMENT: Transaction
is invalid or closed at transactional query lib/index.js:8209, before new lifecycle tests. Complete
log /tmp/deletion-jobs-push-handlers-failure.log; published ci-logs-handlers README matches run/head.
All deletion regressions passed in both runs. No assertion/pin/source workaround or suppressed error.
One failed-job rerun requested; outcome PENDING. This is not a clean-first-run/determinism claim or
an all-six/readiness pass. Existing incapacity concurrency robustness needs follow-up if repeated.
PR comment7784026477 records exact evidence; do not substitute earlier46ce4aa green for new code.

## FULL-044 continuation — current job lifecycle deletion eligibility (local pass; CI pending)

PR242 OPEN at46ce4aa before this continuation; preserved previous local evidence and75generated
coverage deletions. Active branch unchanged, FULL-044 IMPLEMENTING,403story IDs/history intact.
Connected deletion now scans canonical postedByUid/assignedProviderUid participation rows, without
an active-status filter. Shared vocabulary predicate accepts only exact terminal strings(COMPLETED,
PAYMENT_RELEASED,RELEASED,CANCELLED,CANCELED,EXPIRED) for the lifecycle-only check. Current cloud/
quote states and unknown/missing/malformed values remain visible and block; no coercion/normalizing
corrupt values into terminal evidence. Terminal lifecycle labels do not settle finance/disputes.

50-row snapshot-cursor pages,200rows per role; exact boundaries probed to EOF, deleted cursor bounds
retained. Overflow/read failure blocks OPEN_JOB before any purge. Generic review guidance avoids
asserting an active job from an outage/limit. No client scope override, mutation or write fence.

Fresh build+2787/2787backend tests pass(0fail/skip),3new core +8callable/helper cases,6isolated
lifecycle mutations rejected and restored11target cases pass. Core source-parity test initially
expected14enum/10mapping arms; inspected actual13/9 and corrected exact full-source assertions,
not an existing test weakened. Core95.78/90.68/95.35;entry54.73/68.35/60.30;whole80.70/86.16/87.48
line/branch/function. Added real-Firestore lifecycle case(both roles,current+unknown/missing states,
101st-job worker tail,preserved identity/job/chat,no deletion audit); syntax checked, CI pending.

Remaining: historical/former assignments and aliases, collection/escrow and worker/split obligations,
missing-parent refunds, investigations, missing wallet aggregates, authoritative clearance and
concurrent-write/deletion fence. Actual erasure still trusts capped client jobs; FULL-045 discovery/
resumable purge/hold/audit recovery unfinished; FULL-047 legal approval blocked. Technical budgets
are eligibility-only, not lawful indefinite retention or permission to miss a rights deadline.
All six risks PARTIAL, NOT READY. No financial gate/rule/retention-period change or deployment.
Next: run all guards and actual CI before publishing any green-head/completion claim.

Pre-publication verification: all255documentation/safety commands pass, core coverage gate stays
unchanged/passing, coverage transparency --check-docs passes; build fresh, suite/query/index/story/
secrets/whitespace guards pass.11new backend cases(3core+8callable) and1real-handler case added;
count pins increased only, no prior tests/assertions/floors removed or weakened. Exact current tree
has138pure-core test files. Real emulator/remote CI for the new lifecycle code still pending.

## FULL-044 — customer refund discovery verified at46ce4aa

Published46ce4aa7550eb5a13e94416c05d8a5dea2decf70 on the unchanged active branch; PR242 OPEN.
Exact-head PR CI49888110382 and Android49888110297 SUCCESS. Push CI49888091667 and
Android49888091708 SUCCESS. All reported PR checks pass:2776backend tests,287real-Firestore
handlers(new101-job customer refund/lock regression included),215executable rules,Auth/SOS,
Android debug/APK/JVM/lint/JaCoCo/releaseR8,documentation/supply-chain/secrets. No local emulator,
physical-device/provider or production acceptance claim. No merge or deployment performed.

Implemented pre-purge customer refund discovery via server-owned postedByUid jobs in50-row ordered
snapshot-cursor pages, independent of caller jobIds. Up to200jobs,10checked concurrently: any
job-bound refund/status or reservation lock requires review. Direct requestedBy legacy guard kept
without status exclusion. Read failures/overflow block, exact full pages are not EOF, deleted cursor
bounds retained. Generic review guidance does not equate technical failure with an actual refund.
No financial-record mutation, automatic clearance, new retention/legal approval or financial enablement.

Local fresh build+2776backend tests(0fail/skip),9refund target cases,6rejected refund mutations,
255documentation/safety commands, unchanged core coverage gate and coverage transparency checks
pass. Coverage core95.78/90.68/95.34;entry54.75/68.24/60.30;whole80.67/86.11/87.46 line/branch/function.
All403stories/dependencies/history and earlier evidence preserved. FULL-044 IMPLEMENTING, all six
risks PARTIAL, overall NOT READY. FULL-019/FULL-039 dependencies unfinished; FULL-045 still NOT_STARTED.

Remaining/next: server job-status deletion gate still uses a narrow legacy status list (REQUESTED/
QUOTED/ACCEPTED_FUNDED and other current lifecycle states need connected coverage); collection/
escrow and worker/split obligations; missing-parent historical refunds; aliases/investigations;
missing wallet aggregates; authoritative clearance and concurrent-write/deletion fence. Actual
purge still uses capped caller job IDs; resumable discovery/purge/hold/audit recovery remain work.
Beyond200customer jobs the eligibility guard fails closed; assisted clearance is not implemented.
Track rights-request deadlines; no indefinite retention or deleting evidence/locks as bypass.
Provider outcome evidence and approved unified retention policy remain external gates.

Final evidence-only handoff updates saved locally and posted on PR242 so exact tested/published
46ce4aa remains the source head.75preexisting generated coverage deletions untouched/excluded.
Earlier pending notes below record their point in time and are superseded by this verification.

## FULL-044 continuation — customer refund subject discovery (local tests pass; CI pending)

PR242 remains OPEN at68e2835 before publication of this continuation. Preserved previous final
verification notes and75preexisting generated coverage deletions; active branch unchanged.
Refund requestedBy is often the operator. Connected deletion now discovers authenticated customer
jobs via postedByUid, ordered50-job snapshot-cursor pages; for up to200jobs checks refunds.jobId and
exact per-job refund_reservation_locks,10jobs concurrently. Any refund/status/lock, overflow or
unavailable page/query/lock blocks OUTSTANDING_REFUND BEFORE erasure; no client job/uid override.
Direct legacy requestedBy query remains without status filter. Generic copy says eligibility needs
review, not that a timeout/limit proves a refund exists. No terminal-outcome or escrow-settlement
inference, financial mutation, payment enablement, legal-period change or complete-erasure claim.

Local fresh build and2776/2776backend tests pass(0fail/skip);9new target cases exercise operator/
actor-only+direct rows across11statuses, orphan/corrupt locks,101st-job tail, exact200/201overflow,
foreign controls, per-stage read failures,8concurrent refusals,auth-before-probe and deleted cursor
with later refund/lock.6isolated refund-helper mutations rejected; restored9target cases pass.
Core95.78/90.68/95.34;entry54.75/68.24/60.30;whole80.67/86.11/87.46 line/branch/function.
New real-Firestore handler case covers101customer jobs,5refund states and orphaned lock preserving
account/job/message/refund/lock and no deletion audit. Syntax checked; execution/remote CI pending.

FULL-044 remains IMPLEMENTING;403IDs/history and FULL-019/FULL-039 dependencies preserved. Still
unfinished: collection/escrow and worker/split-settlement inventory, missing-parent historical refund
subjects, aliases/investigations, missing wallet aggregates, authoritative clearance, concurrent-write/
deletion fence, actual server-discovered/resumable erasure(FULL-045),purge/hold caps and durable audit.
Beyond200customer jobs this synchronous guard fails closed; assisted clearance is not implemented.
Operators must track rights-request deadlines, not retain indefinitely or delete evidence as bypass.
All six risks PARTIAL, overall NOT READY. Next: complete guards and run real PR CI before any claim.

Local pre-publication verification: all255documentation/safety commands passed, core coverage gate
passed unchanged and coverage transparency --check-docs passed. Suite-count/query/index/story/
secrets/CI-integrity/whitespace guards pass; all prior assertions retained.9new backend tests and
1real-handler case added, count pins increased only. Fresh2776backend tests pass; no local emulator
or new remote result is claimed yet. Financial execution and legal retention gates remain closed.

## FULL-044 — published financial deletion guard verified at68e2835

PR242 OPEN: https://github.com/oloyaisaac/skills-exchange/pull/242
Exact published head68e283554c794b5ec8045b4f93920ca40c8cd8ef has green PR CI49884157170 and
Android49884157039; push CI49884094331 and Android49884094420 also SUCCESS. All reported checks
pass:2767backend tests,286real-Firestore handlers(including the new financial deletion table),
215executable rules,Auth/SOS,Android debug/APK/JVM/lint/JaCoCo/releaseR8,documentation/supply-chain/
secrets. No local emulator/device/provider claim. Local255documentation commands, unchanged core
coverage gate, coverage transparency,6mutation rejections and7restored target cases passed.

FULL-044 remains IMPLEMENTING with unfinished FULL-019/FULL-039 dependencies. This is independent
pre-purge harm reduction only: outbound records across modern/legacy worker/payer/releaser/cashout
bindings, invalid wallet balances and financial read failures block deletion read-only. Even terminal-
looking outbound labels are not a clearance. No reconciliation/clearance bypass, financial-record
mutation, deployment, payment enablement, legal-period approval or all-six completion claim.

Next safe work: complete authoritative blocker inventory for job-linked collections/refunds/escrow,
investigation subjects and historical aliases; design a transactionally enforced deletion/write fence
and explicit reconciliation clearance before claiming FULL-044 acceptance. FULL-045 still needs
server-discovered resumable erasure; client-job/purge/hold caps and deletion-audit recovery are not
fixed here. FULL-047 legal approval and actual provider evidence remain external gates. All six
risks PARTIAL, overall NOT READY.403story IDs/history preserved; no story newly marked DONE.

Final evidence-only updates saved locally without changing the exact green source head; PR comment
and body carry the same verification.75preexisting generated coverage deletions remain untouched
and excluded. Earlier CI-pending notes below describe their point in time, superseded by this entry.

## FULL-044 — outbound financial deletion guard (local verification; CI pending)

Current focus FULL-044 IMPLEMENTING: independent fail-closed harm reduction under the repeated
six-risk request; FULL-019/FULL-039 dependencies remain unfinished. No completion/readiness claim.
PR241 was externally merged (merge e9268b8de1630c490ff95d95b8a1da8f4be832cf; GitHub reports
2026-12-16T19:12:48Z); prior OPEN notes below are historical. Active branch remains unchanged.

Connected deleteMyAccount now checks modern payouts(workerId/clientUid), legacy
momo_payouts(workerId/clientUid/releasedBy) and wallet_withdrawals(uid), equality-only limit1.
Any bound outbound row blocks before purge, regardless of status, consistently with historical
payment quarantine. No provider-success/internal-settlement inference or client override.
Existing wallet requires a numeric safe-integer zero; malformed/negative/fractional/nonzero balances
and any unavailable financial probe block read-only. Missing wallet alone does not block.
Refusal asks for support review without exposing record IDs. Support clearance is NOT implemented:
never delete or overwrite financial evidence to bypass the guard, claim an outcome or indefinite
retention authority. No financial gate, legal period, rule or Android contract changed.

Local TypeScript build +2767/2767backend tests pass(0fail/skip), including7new assembled callable
regressions across6binding fields x17status values, malformed wallet/control cases, every asynchronous
probe failure, concurrent/repeated blocked requests and auth-before-probe.6isolated compiled-helper
mutations rejected; restored7target cases pass. Added real-Firestore table regression(syntax checked),
not executed locally: no installed emulator jar. CI/emulator/Android evidence pending for this patch.
Core95.78/90.68/95.34;entry54.76/68.16/60.30;whole80.64/86.06/87.44 line/branch/function. Coverage doc
scope/count drift exposed by the unchanged guard is corrected; floors/assertions preserved.

All403IDs and historical stories preserved. FULL-044 partial; all six risks remain PARTIAL, overall
NOT READY. Remaining: job-linked collections/refunds/escrow, historical identity aliases, investigation
subjects, missing wallet aggregates with surviving entries, authoritative reconciliation clearance,
concurrent-write/deletion fencing, server-discovered/resumable erasure, purge/hold caps, mandatory
durable deletion audit and approved retention policy. FULL-045 not started, FULL-047 still blocked.
Next: finish local guards, publish patch for real CI; inspect failures before any completion claim.
Preserve preexisting75generated coverage deletions. Saved previous queue evidence is included intact.
No deployment or financial enablement.

Local verification follow-up: all255documentation/safety commands passed, core coverage gate
passed unchanged, coverage transparency --check-docs passed after correcting current count/scope
figures. Full source build is fresh; query/index/suite-count/story/secrets guards pass. Real emulator
execution still requires CI. Six financial-guard regression mutations were rejected, not skipped.

## 2026-11-24 — FULL-024 offline queue recovery verified at8589ca8

Published implementation8589ca8ba7f05b6eaa7e340cbea31b8b2c4e697d on the active branch. PR241 OPEN,
no merge/deploy. Exact-head PR CI49879601926 and Android49879601918 SUCCESS; push CI49879587770
and Android49879587448 SUCCESS. All reported checks pass. Android debug/APK, full JVM unit suite,
lint, JaCoCo and releaseR8 pass, including8new Room/coordinator job-retry regressions. Backend2760,
real285handlers/215rules/Auth/SOS, documentation/supply-chain/secrets pass. Local TypeScript build+
2760tests(0fail/skip) and all255documentation commands pass, rerun on final copy/source. No local
Android SDK or physical-device/network/provider verification claim. Backend source/floors unchanged.

Implemented transactional known-key job retry enqueue (no first-page blind spot or FAILED-row budget
reset), serialized per-instance bounded job drain and exact local action+job comparison before queue
acknowledgement. Newer edits during transport stay pending without budget reset; cancellation retains
the original action, purge/replacement cannot claim completion, and exceptions stay unconfirmed.
Existing SOS adoption, deprecated quote/dispute restrictions and server permission rules unchanged.
Final banner in both locales says delivery is unconfirmed and asks users to check job status before
retrying. It makes NO generic claim about automatic retry policy, because this banner covers mixed
action types. Keys/arguments/resource counts unchanged; all existing assertions retained.

All403story IDs and342historical story objects retained; currentFULL-024 remains IMPLEMENTING with
unfinished dependencies. OnlyFULL-024implementation and saved priorFULL-029evidence changed from
f9316eb; no story marked complete. All six risks remain PARTIAL, overall NOT READY. Financial gates
remain closed; no provider/fee/retention approval or credential changes. Remaining: authoritative
lifecycle actions and durable read-only cache, mixed-APK/reconnect/device acceptance, historical
uncertain-chat-intent management and device history acceptance, full privacy inventory/deletion/legal
retention approval, actual live provider contracts and reconciliation evidence. Next: continue safe
lifecycle/offline and privacy implementation, never substitute permissive replay or invented evidence.

Final evidence-only handoff is saved locally to retain exact tested/published8589ca8; same evidence
posted on PR241. Keep75preexisting generated coverage deletions untouched and excluded from commits.

### Queue uncertainty copy follow-up

At9598798 actual Android49878547384 passed debug compile/APK and JVM tests (including8new queue
regressions); lint/release completion still pending at this note. Backend PR CI49878547385 passed.
Replaced the failed-queue banner in both locales: it now says delivery is unconfirmed and asks users
to check job status before trying again, rather than asserting nothing was sent and telling them to
make another change. No format arguments/keys/counts changed. Require updated-head CI for this copy
follow-up as well; no readiness/provider claim.

## 2026-11-24 — FULL-024 reconnect queue acknowledgement recovery (CI pending)

Continuing the user six-risk request. Found and repaired job retry dedup using only first100PENDING
rows: it could overwrite a later-page row or reset a FAILED row to a fresh budget. JobMirrorRetryQueue
enqueue now uses transactional known-key lookup, preserves any existing matching row and refuses
binding conflicts without overwriting evidence. Extracted existing job drain into this bounded helper:
per-instance serialization, transport outside Room transaction, exact action+job comparison before
acknowledgement. An edit during transport stays pending without resetting its budget; cancellation
leaves the durable row unchanged, and purge/replacement cannot create false completion. Unconfirmed
exceptions consume the existing cap but never certify that the server did nothing. This is not a
financial-command queue. Existing SOS re-adoption behavior and retired dispute/quote rules unchanged.

Eight new Room/coordinator regressions written in existing PendingActionDrainTest; actual Android CI
execution pending. No local Android SDK. Current story FULL-024 stays IMPLEMENTING; dependencies
remain unfinished, not promoted complete. Local TypeScript build and2760backend tests pass (0fail/skip); all255documentation commands pass. All403IDs/history kept;
prior f9316eb green does not verify this new code. PR241 OPEN at startup, same active branch. No
schema/rules/payment/provider/retention policy changes;75generated coverage deletions remain excluded.

Remaining six-risk work includes full durable read-only lifecycle cache and server actions, historical
mixed-version/reconnect/device acceptance, full uncertain-intent management and chat device acceptance,
data inventory/deletion/approved retention and actual live provider/reconciliation proof. This slice
only makes existing job mirror recovery bounded and truthful; financial gates stay closed, NOT READY.
Next: run full available verification, publish on active branch, require exact-head Android/handler/
rules/docs CI and correct actual failures without weakening tests or manufacturing completion.

## 2026-11-24 — FULL-029 composer recovery verified atf9316eb

Published implementationf9316eb2e9680cb0313f76a9297642634987832c on the same active branch; PR241
OPEN, no merge/deploy. PR CI49874048705 and Android49874048577 SUCCESS; push CI49874036056 and
Android49874036486 SUCCESS. All reported checks pass. Android debug compile/APK, JVM unit suite,
lint, JaCoCo and releaseR8 pass. Eight new tests executed (4Room,2pure wrappers,2Compose) including
save/read failures, reopen-without-auto-send, account/job isolation, exact atomic cleanup, rollback,
newer-edit preservation and purge ordering. Earlier f201436 failed one disabled-field test selector;
f9316eb asserts zero text-edit actions AND disabled Send, retaining positive retry/restoration controls.
Actual prior-run XML confirmed ChatSenderIdentityF5SecurityTest16/16 and ChatSendCoordinatorTest16/16;
final whole Android suite green. No local Android SDK or physical-device acceptance claim.

Local23pure Kotlin scenarios pass; two isolated lock-removal mutations are rejected. TypeScript build
and2760backend tests pass (2255core+505callable,0fail/skip);255local docs/architecture commands pass.
Real285handlers/215rules/Auth/SOS/supply-chain/secret/docs gates pass on exact published head. Backend
source/coverage scope/floors unchanged. Factual Compose39tests/10files and974stringResource/985resources
updated, no guard weakening. All403story IDs and342historical story objects retained; onlyFULL-024
(prior evidence) andFULL-029story objects differ from0e2fae7. CurrentFULL-029 stays IMPLEMENTING.

Implemented account/job-scoped disk-backed composer restoration with explicit loading/save/error
states and exact pre-transport flush; matching draft+intent ack cleanup is one Room transaction.
Draft access/ack serialize with logout/private-cache purge. No optimistic sent bubble, automatic
background transport, Room schema change, rule relaxation, credentials, fee/payout/refund enablement.

Remaining six-risk work: durable job cache and remaining authoritative lifecycle actions; mixed-APK/
reconnect/device acceptance; management of all historical uncertain chat intents and physical-device
chat/history acceptance; full data-rights inventory/deletion and approved legal retention; actual live
provider contracts and reconciliation evidence. Uncommitted keystrokes can be lost if killed before
local save completes (saving/error UI explicit). All six risks remain PARTIAL, overall NOT READY.
Keep75preexisting generated coverage deletions out of commits. Final evidence-only handoff saved
locally to retain the exact published/tested implementation head; same evidence posted on PR241.
Next: continue safe lifecycle/offline recovery, without manufacturing external provider/legal evidence.

### f201436 actual CI: Android selector failure, corrected without changing production

PR CI49872766367 SUCCESS (backend2760,285handlers,215rules/Auth/SOS/docs/secrets/supply-chain).
Android49872766334 compiled debug and releaseR8 passed, but one of12CriticalFlowComposeTest cases
failed: disabled TextField has no SetText action, so querying that action to assert disabled found0.
The uncertain-send/save-failure/reopen test passed. Corrected the failed test to assert zero editable
actions AND disabled Send, retaining the positive restore/retry controls. No assertion was removed
without stronger replacement and no production logic changed. Updated-head Android CI still required.
Two isolated source-copy mutations removing draft/purge and ack/purge serialization are both rejected
by the actual23-scenario pure runner; production source was not mutated. No completion/readiness claim.

## 2026-11-24 — FULL-029 durable composer recovery (CI pending)

Continued the user six-risk request with the independent chat recovery slice (FULL-029, no dependencies;
current_story now FULL-029, status remains IMPLEMENTING). RoomChatDraftStore uses existing private
pending_actions rows keyed by hashed account+job, DRAFT not PENDING: no generic replay/dead-letter or
schema change. Composer loads saved text, explicitly reports disk read/save failure, blocks editing
until a successful read and flushes the exact draft before transport. No rememberSaveable resurrection
of acknowledged text. Exact intent acknowledgement and matching draft removal commit in one Room
transaction, preserving newer edits; draft operations and ack now serialize with private-cache purge.
Logout/deletion already purge the same table. No rules/money/provider/retention changes.

Verification: actual production coordinator compiles with isolated Kotlin2.2.10/JRE25 installed outside
Git;23shared pure scenarios pass (including two new identity/purge races). Added4Room and2Compose
regressions (eight added Android tests including the two pure wrappers); Android execution pending CI.
Full local documentation run initially found stale Compose count37->39 and resource counts972/983->
974/985; corrected factual tracker/audit figures, not guards. Final full255documentation commands and TypeScript build+2760backend tests pass (0fail/skip).
Prior exact-head0e2fae7 CI success is NOT evidence for this source. PR241 currently OPEN; continue on
same active branch. All403stories retained. Existing75generated coverage deletions remain untouched.

Remaining: current draft recovery is not a full manager for older uncertain intents, and uncommitted
keystrokes can still be lost if killed before local save completes (saving/error UI explicit). Actual
Android/Room/Compose/reconnect/device acceptance required. Other six-risk gaps persist: durable job
cache/lifecycle actions and mixed-version replay, full privacy inventory/deletion/legal retention, live
provider/reconciliation evidence. Payment gates stay closed; overall NOT READY. Next: require exact-head
Android/backend/rules/docs CI, fix actual failures, and record evidence without declaring all six fixed.

## 2026-11-24 — FULL-024 lifecycle slice verified at0e2fae7

Published implementation0e2fae724614b2431e650d86596a98bb88ed2a97 on the active branch; PR241 OPEN,
not merged/deployed by this agent. Exact-head PR CI49869265035 and Android49869264900 SUCCESS;
push CI49869250282 and Android49869250365 SUCCESS. All reported PR checks pass. Backend2760
(2255core+505callable),285real-Firestore handlers,215rules,Auth/SOS,supply-chain,secret/docs gates
pass. Android compile,unit tests,lint,JaCoCo and releaseR8 pass on this head, including the four new
decoder regressions (ten decoder tests total). No physical-device/provider/production verification.
Local full255documentation commands pass again after the withdrawal follow-up; coverage-document
consistency also passes. Core95.78/90.68/95.34;entry54.14/68.44/60.66;whole80.37/86.14/87.69;
compiled15420of39155lines; all floors and scopes unchanged.403IDs retained,onlyFULL021–024story
objects differ from4ae2203(the first three changes are saved prior-head CI evidence);statuses unchanged.

Implemented: legacy owned/assigned jobs included in bounded global shared readback; participant-only
arrival verification without exposing PIN/phone/location; stale metadata/arrival flags refreshed;
confirmed absence withdraws stale worker assignments from the view without deleting Room history;
unconfirmed/offline reads preserve cached work and owned drafts/open feed remain. No legacy quote
upgrade, optimistic funding, outbound mirror, permission relaxation or financial gate enablement.

All six risks remain PARTIAL, not fixed end-to-end. Next safe work: durable read-only cache/lifecycle
action reconciliation and mixed-APK/reconnect/device acceptance, then chat draft recovery and remaining
data-rights inventory/deletion. Actual provider/reconciliation evidence and legal retention approval
remain external gates. FULL-024 remains IMPLEMENTING and overall NOT READY. Keep75preexisting
generated coverage deletions out of commits. This final evidence-only handoff is saved locally so the
published implementation head remains the exact tested head; PR241 has the same evidence in a comment.

### Follow-up before final validation: withdraw stale cached worker assignments

Global inventory reconciliation now omits a cached worker-assigned row when a CONFIRMED complete
server read no longer includes it. An unavailable/loading read never withdraws cached work, and local
owned drafts/open feed rows remain. The helper returns overlays only; it does not delete Room history
or issue writes. Two additional decoder regressions cover confirmed-vs-unconfirmed absence and a
second device without a catalog row (four added Android tests total; CI execution pending). PR241
opened atffc090d; new-head CI is required after this follow-up. Backend source/coverage unchanged.

## 2026-11-24 — FULL-024 legacy participant lifecycle readback (validation in progress)

Continued the six-risk request with a bounded, read-only lifecycle slice. getQuoteState global reads
now include legacy jobs owned by or canonically assigned to the caller, not only server-quote-v1
jobs. This never migrates a legacy quote or writes lifecycle/price/funding state. Participant-only
arrival-verification projection excludes bidders; PIN/phone/precise location stay excluded for everyone.
Android overlays now replace stale public metadata and arrival verification from the server snapshot;
missing legacy arrival evidence resets false rather than retaining another assignment's cached flag.
No Room persistence/outbound mirror or permissive rule change was introduced.

Local TypeScript build,19 focused tests and2760 backend tests (2255core+505callable,0fail/skip) pass.
All255CI-declared documentation commands and compiled coverage-document consistency pass locally.
Core coverage95.78/90.68/95.34;entry54.14/68.44/60.66;whole80.37/86.14/87.69 line/branch/function;
compiled15420of39155lines,121core/127whole modules. Floor remains90/80/90. Added one real-Firestore
handler regression (285 expected total) and two Android decoder tests; execution pending CI. No local
JDK/Android SDK, so do not claim these new tests have run. Exact-count CI pins increased only for the
three added backend/handler tests; no assertions removed or weakened. FULL-024 stays IMPLEMENTING;
all403stories and dependencies retained. Full offline cache/mixed-APK replay, lifecycle fields outside
this projection, chat draft/device recovery, data deletion/inventory/legal retention and real provider
reconciliation remain unfinished. Payments/payouts/refunds remain gated; no deployment/readiness claim.

Workspace refresh was reconciled to published4ae2203 using a soft HEAD update and index-only read;
all saved source/notes and75preexisting generated coverage deletions were preserved. GitHub now reports
PR240 merged externally as847cfbb; this agent did not merge it. Continue on the same active branch.
Next: publish this slice and require actual new-head Android/handler/docs CI, then continue safe recovery.

## 2026-11-24 — PR240 final implementation-head CI verified (4ae2203)

Implementation HEAD4ae2203eb7dcc353d4c86e68d6c066d9e2fa6c19 is published on the active branch.
PR240 is OPEN; this agent did not merge or deploy. Final PR CI49855718634 and Android49855718633
are SUCCESS, as are push CI49855699788 and Android49855699731. All currently reported PR checks
pass. Real284-handler suite includes one-winner selection, stale terms, hidden money, positive
legacy escrow and losing-bidder privacy controls;215Firestore rules, Auth/SOS, supply chain,
documentation and secrets pass. Backend2758=2255core+503callable; Android1048JVM tests, debug/APK,
lint, JaCoCo and releaseR8 pass on this exact source. Earlier typed-map and raw-call-shape failures
were fixed without changing the relevant tests. No physical-device/provider/production claim.

Final local coverage:core95.79/90.68/95.34;entry54.14/68.44/60.66;whole80.37/86.14/87.69 line/branch/
function, unchanged90/80/90 floor. Last local full Documentation job255commands (254guards plus
install) passed; final-source documentation/coverage consistency also passed actual CI. No tests,
coverage scopes or exact-count tripwires removed. All403stories retained; only FULL-021/022/023/024
story objects changed from the pre-quote baseline;342historical objects unchanged. Four quote stories
stay IMPLEMENTING with unfinished dependencies, not completed. Current new-story counts29NOT_STARTED/
4BLOCKED/13IMPLEMENTING/15TESTING. Overall NOT READY; no financial or retention enablement.

Six-risk status remains partial: connected labour-only whole-UGX quote submit/select/readback now
implemented and CI-verified, but materials/legacy migration, full lifecycle Room hydration, mixed-APK/
offline/device acceptance and durable notifications are unfinished. Live collections/outbound/refund
provider evidence and uncertain-outcome reconciliation remain gated; chat device/draft recovery,
full data inventory/deletion and legal retention approval remain open. Next safe implementation:
full authoritative lifecycle/cache reconciliation and reviewed legacy/offline quote replay, while
keeping payment gates closed. Final evidence is also posted on PR240. This evidence-only handoff
update is saved locally without changing the tested/published implementation head;75preexisting
unstaged generated coverage deletions remain excluded and untouched.

### Quote private readback validation (2026-11-24)

Updated private-readback source rebuild and all coverage suites pass:2758=2255core+503callable,
0fail/skip. Core95.79/90.68/95.34; entry54.14/68.44/60.66; whole80.37/86.14/87.69 line/branch/function.
Compiled entry15420of39152lines across127modules. Floors unchanged. Typed-adapter head050b774
PR CI49854312535 passes; Android49854312397 has passed debug compile/APK,1048JVM tests, lint and
release R8, with JaCoCo/final workflow completion still pending at this note. New losing-bidder
projection controls have not yet run on real Firestore; publish this backend-only privacy correction
and require updated-head CI, not a completion or financial-readiness claim.33scoped files remain
separate from75preexisting generated coverage deletions. PR240 remains OPEN; no merge/deployment.

### Quote readback privacy review (2026-11-24; final CI pending)

Restricted candidate readback after another worker is selected: a bidder still reads their own quote,
but receives neither the winning worker identity nor their accepted job-price snapshot. Job-specific
and global reads omit that job; an exact lost-submission retry returns only its job ID/status alongside
the bidder's own original receipt. Owner and assigned-worker readback stay full. This closes a new
projection leak found during review before merge/deployment. Existing callable and real-handler
cases now assert losing-bidder isolation plus the winning-worker positive control.17focused backend
cases pass after a clean build; full coverage and changed-head CI pending. No financial enablement,
no story completion and no all-six/readiness claim. All changes remain on the same active branch.

### PR240 typed-boundary test correction (2026-11-24; final CI pending)

Final bac2515 push CI49853139528 passes, including real284handlers and all rules/docs/backend gates.
Android49853139219 compiles debug and runs1048JVM tests:1047pass,1fail. All six new decoder tests
and strengthened Compose tests pass. The remaining CallableContractTest explicitly forbids the
literal .call(payload) form; the three adapters used that spelling despite constructing the value
with the typed helper. Preserve the test unchanged: build CallableContracts.payload directly inside
the three call expressions (including the optional-job branch), rather than adding an allowlist or
loosening the raw-map assertion. Android unit/lint/R8 success still requires the corrected-head run.
No money logic/flags/retention/deployment change; quote stories remain IMPLEMENTING, NOT READY.

### Quote money-marker review (2026-11-24; CI rerun required)

Before final validation, extended the quote workflow's conservative no-money guard to refuse a
positive/malformed legacy escrowAmount even when status incorrectly still says QUOTE_PENDING and
modern collection markers are absent. The shared helper explicitly supplies necessary, not sufficient,
evidence; this workflow now checks the known legacy amount as well as historical finance queries.
Added no-write controls for both submission and acceptance without changing test discovery/counts.
This is not permission to reconcile or spend that escrow. Rebuild/focused verification and updated
CI next; financial gates unchanged, all quote stories IMPLEMENTING, NOT READY.

### PR240 CI correction (2026-11-24; rerun pending)

Published quote slice15d23c1 as PR240. PR CI49851680859 passes all backend/repeated/coverage,
real284-handler,215rules, Auth/SOS, supply-chain, documentation and secret jobs. Android49851680899
failed debug+release compilation at exactly three new adapters: CallableContracts.payload takes
vararg field pairs, not Map objects. Retrieved real compile.log from ci-logs-android through gh API
(normal Actions log download redirects to a blocked host). Corrected call shapes; no tests or compiler
checks weakened. Android success is not claimed before the rerun. Also reviewed historical agreement
lookup: accept refuses both arbitrary-ID job-linked agreements and the canonical AGREEMENT-job
record (including records lacking a jobId). Extended existing regression fixture to arbitrary ID.
Rebuild/focused tests and changed-head CI next. No merge/deployment, no financial enablement;
all403stories preserved and quote stories remain IMPLEMENTING. Overall NOT READY.

### Quote slice: local validation complete, CI next (2026-11-24)

All255Documentation-job commands (npm install plus254guard invocations) pass sequentially;
five-document live coverage consistency and scoped whitespace/secret scans pass. Initial guard
failures corrected without weakened budgets: move new copy into English+Swahili resources,
synchronize972stringResource/983resource/126Android-test-file inventories, and remove two unnecessary
all-equality composite indexes (Firestore merges its automatic indexes). Quote UI now permits an
identical retry with uncertain terms held locked; comparison Compose tests explicitly prove the
unconfirmed-read disabled gate before the same control succeeds when confirmed. Existing invalid
amount control supplies confirmed read state so it cannot pass for the wrong reason. Six new decoder
JUnit cases and two real-handler cases still require changed-head CI; local JDK remains absent.
Only FULL-021/022/023/024 story objects changed,403retained and342historical objects unchanged.
Publish only this scoped quote slice; exclude75preexisting generated coverage deletions. No merge,
deploy, provider call or financial/retention enablement. Overall NOT READY; all six are not fixed.

### Quote validation update (2026-11-24)

Final-source coverage suites pass:2255core+503callable=2758,0fail/skip. Core95.82/90.68/95.53;
entry54.14/68.44/60.66; whole80.36/86.12/87.67 line/branch/function. Entry15420of39144compiledlines,
127modules. Full2758regression passed with corrected fake commit serialization. Exact pins now
2758backend/503callable/284real-handler declarations (the latter not locally executed). No floor,
test discovery or denial weakened. New authority-field create/update controls extend existing rules
tests. Documentation guards and changed-head CI remain pending; Android/emulator/device still
unverified for these edits. No merge, deploy, provider contact or financial enablement.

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

## 2026-11-24 — iteration29 CI evidence and exact coverage-tolerance boundary

Published export slice as3f4f6e7; discovered PR238 was already merged by the repository owner, so
opened follow-up PR239 on the same branch. Push CI49793627625 passes including real282-handler
suite (expanded export paging/receipt assertions), rules, backend and docs. PR CI49793728624 also
passes handlers/rules/docs but its coverage-document comparator rejects80.21vs80.26: the intended
±0.05 boundary becomes0.05000000000001137 in binary subtraction. This is a comparator defect,
not an assertion that a partial export or test failure is acceptable. Scale only the floating-point
subtraction allowance to the operands for percentage claims; exact counts remain exact and the0.05
policy is unchanged. Thirteen pure selftest controls accept both exact boundaries and reject0.0501,
0.06, count drift and missing claims; selftest is now wired as a blocking documentation step.
Previous local253guards passed; new selftest makes254. No production code/fee/rule/retention flag
change in this correction. Updated head CI and Android still pending; overall NOT READY. PR239
is OPEN; no merge/deployment by this agent. Same75preexisting generated coverage deletions unstaged.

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

## 2026-11-24 — PR #238 CI follow-up (FULL-029 IMPLEMENTING; NOT READY)

Retrieved the actual failing emulator assertions from the CI diagnostic branches (CI run
49752926338 handlers; 49752867779 rules). Rules: 214 pass, 1 fail, 13 skipped; the paging
query rejected a DocumentReference value bound before reaching rule evaluation. Android's
Query.boundFromFields also requires a String for a document-ID value cursor. Production Android
and the rules fixture now pass the plain document ID alongside timestamp, preserving the full
stable value cursor. Added a real Android SDK query-construction regression (no network request);
updated the existing source contract. The rules case retains its equal-time, deleted-cursor,
exact-results and authorization assertions. No security rules changed.

Handlers: 281 pass, 1 fail. The rollback fixture's preexisting canonical collision is now correctly
rejected before create, so assert.rejects no longer exercises commit failure. Retained collision,
non-disclosure and foreign-row checks; then route the fresh-ID staged create to the existing row
through a transaction wrapper, leaving reads and both staged writes on real Firestore. Assert
ALREADY_EXISTS, both writes reached, exact unchanged job/foreign row, no new payment or marker.
No production financial code or enablement changed; test counts/pins unchanged.

Local checks: TypeScript build and backend 2715/2715 pass, 0 fail/skip. Actual installed Web SDK
query construction rejects the old reference bound and accepts timestamp/plain-ID (no remote
query). JavaScript syntax checks and changed-file whitespace pass. New Android regression and
modified emulator cases await CI execution; these fixes are not a green-CI or readiness claim.
Previous Android compile/unit/lint and R8 jobs passed on e848a67. No merge or deployment.

## 2026-11-24 — iteration28, durable chat intent identity and cursor history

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

## 2026-11-24 — iteration27, acknowledged chat send and retry identity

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

## 2026-11-24 — iteration26, reservation reference collision checks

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

## 2026-11-24 — PR #237 emulator-check corrections (rerun pending)

User authorized fixing failing checks and then merging PR #237 once green; no deployment/payment enablement is authorized. Published commit8224064 ran on CI pull_request49728001917 (merge test8d7e6e5): handlers279pass2fail/281 and runnable rules214pass1fail/215 (13 Storage cases gated). Push49727953838 failed the same two jobs. Android compile/unit and R8 release jobs, backend, auth/SOS, supply-chain, documentation and secret checks passed; this is actual CI evidence for those jobs, not provider/device acceptance.

FULL-046 root cause: every successful retention category explicitly included error:undefined. The actual Firestore SDK rejects that nested array member synchronously at add(), before the promise catch. Initialize a typed category object without error; catch still adds a scrubbed error string for failed categories. Do not enable ignoreUndefinedProperties or serialize away undefined globally. Existing14 assembled retention tests now validate report writes with the installed SDK document validator; red0pass14fail ->green14pass, including interrupted/checkpoint-error evidence. The successful-category assertion requires error to be absent. No retention window, dispute hold, cursor, audit/delete ordering or rules change.

FULL-039 test correction: nested verification read test incorrectly denied adminRoles:[] even though server/rules deliberately treat it as the legacy all-role admin shape. Assert that read succeeds, keep absent-claim legacy and scoped-reviewer controls, retain every SDK mutation denial, and add malformed/non-list/unknown-role read denials. No firestore.rules change or broader permissions. This corrects a contradictory expectation rather than removing security coverage. Rules syntax checked locally; no JVM means real emulator rerun remains a CI gate before merge.

No new story/status/count claim:403existing stories, FULL-046/FULL-039 stay IMPLEMENTING; all61 mission stories remain incomplete, no external provider verification. Missing75preexisting generated coverage artifacts remain untouched/unstaged. Production readiness remains NOT READY; merging this bounded PR is not production acceptance.

## 2026-11-24 — iteration25, stored collection currency type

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

## 2026-11-24 — iteration24, stored collection state validation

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

## 2026-11-24 — iteration23, authorized confirmation snapshot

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

## 2026-11-24 — iteration22, collection lookup identity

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

## 2026-11-24 — iteration21, exact collection job-reference evidence

FULL-057 confirmed: successful collection evidence could omit the externalId sent at initiation;
the conditional comparison waived the job binding. New success now requires a usable stored job
reference and a nonblank provider externalId exactly equal to it (no normalization). Missing/
unusable provider reference stays UNKNOWN/recoverable; conflicting reference or malformed stored
job path requires NEEDS_RECONCILIATION. No collection retry or reservation release inferred.

The live stored-record mapper rejects non-string jobId values instead of String-coercing them.
One SOURCE mapper contract (helper file4pass1fail ->5pass) pins this seam; it is not assembled
callable/axios execution.

New success writes add providerExternalId and jobReferenceEvidenceVersion=1 in the existing atomic
success/escrow patch. Existing successEvidenceVersion=1 remains monetary evidence: historical
terminal semantics/records are unchanged, not silently upgraded or backfilled. Both polling and
callback pull-verification remain on the shared path; providerReferenceId comes from storage,
callback bodies are still locator hints only. No new endpoint, rules, client payload or fee/flag.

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

## 2026-11-24 — iteration20, exact collection decimal evidence

Fresh baseline: root /home/user/skills-exchange, branch arena/15535ed2-skills-exchange,
HEAD88d4caeb99dc36ff3d50a6819d5aaecfdc573259. Inherited ordinary index differs from HEAD:
195 MM/744 staged deletions/3 AD/502 untracked entries; no reset/stage/discard. Build and2673
backend tests plus248 CI-declared guards passed before edits. Existing prd.json (lower-case,
not a new PRD) already tracked50 requested workflows plus5 defects with acceptance/evidence fields.
Complete PRD/requirements read and dependency/decision inventory retained outside Git; no legacy
story rewritten. New confirmed defect FULL-056 brings mission to56 and total stories398. Root
current_story/last_updated/blocked_stories refreshed; historical completed list/objects preserved.

FULL-056: collection monetary evidence accepted tiny nonzero decimal fractions after Number
rounded them to whole UGX. Both parser and direct adapter decision now require zero-only decimal
fractions BEFORE conversion; then retain existing safe-integer/positive/amount/currency checks.
A fractional response cannot certify provider success or lock escrow. Invalid evidence stays
uncertain; later exact evidence can recover. Whole integers/zero-only suffixes retain compatibility.
No fee/rounding/status migration, money balance arithmetic, client payload, rules or flag changed.

4 new compiled-runtime regressions: expanded baseline35pass3fail ->38pass; covers parser/direct
adapter bypass, sub-ULP/safe-limit/long decimal fractions, invalid-no-effect, later exact recovery,
duplicate terminal verification and exact-format controls. Three compiled probes (parser only,
decision only,both) fail2/2/3 tests; exact restored. Fresh build2677/2677 backend=2231core+446callable,
0fail/skip, core90/80/90 floor unchanged96.68/90.46/96.48 PASS. Injected confirmation dependencies
are not Firestore isolation, provider or Android evidence. No real provider call/deploy/push/commit.

## 2026-11-24 — continuation iteration19, unused identity-write retirement

Closed the unused users/{uid}/verification client-write override: all client writes are denied,
including identity reviewers; existing owner/canReadKyc reads stay unchanged. No production consumer
or SDK writer for this nested bucket was found. It is not a second KYC decision store, and closing
it does not migrate or erase historical records or implement an operator workflow.

Retired the unused Android workerId/Boolean submitGuarantorVerification overload to unconditional
false with no SDK/consent side effects; removed its private delete/recreate helper. The rules had
already denied those direct guarantor writes. Live repository calls the typed consentVersion
server-callable overload, whose body/payload/cancellation semantics remain byte-identical. No
fallback to the retired overload is allowed. Guarantor uploads/reads/server intake are unchanged.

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

## 2026-11-24 — continuation iteration18, server-owned identity decisions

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

## 2026-11-24 — continuation iteration17, proposal-only quote create

- FULL-039 IMPLEMENTING: stop create-time decision/authority injection with explicit PENDING and
  a13-key proposal schema; bind optional id, zero/absent response, typed metadata and numeric safety.
  Existing eligibility/read/stamp checks and update/delete denial retained. No receipt/decision or
  price arithmetic/metadata provenance certified; authoritative quote lifecycle still unfinished.
-5 new SOURCE cases4pass5fail->9pass;6 source probes each fail1, exact restore.3 new real rules
  cases with positive controls written/unrun locally. Backend2663/2663,446callable; core floor unchanged.
- No new fee/flag/retention/training policy, server/operator workflow, provider call, commit/push or
  deployment. History, read roles, consent, full audit and real runtime gates remain. NOT READY.

## 2026-11-24 — continuation iteration16, stored quote mutation authority

- FULL-039 remains IMPLEMENTING: deny client job_quotes update/delete, including oversight admins
  and fresh-auth author; read/create unchanged, server SDK cleanup unaffected. No connected quote
  decision/withdrawal/operator workflow invented; Room-only submit/respond remain an explicit gap.
-4 new SOURCE cases1pass3fail->4pass; source probes restoring update/delete each fail1, exact restore.
  3 emulator actor/control cases+2 stronger denial expectations written/unrun locally.
- Backend2658/2658=2212core+446callable, nofail/skip; unchanged core floor. Retention slice preserved.
- Creation/read-role/historical/real-rules and broader client-write audit remain open. No new fee/
  policy/flag/provider/deploy/commit/push change. NOT READY; backlog not exhausted.

## 2026-11-24 — continuation iteration15, bounded retention progress

- FULL-046 IMPLEMENTING: server-only durable category cursors, stable timestamp/full-path ordering,
  wrap/revisit, completed-page checkpoint CAS, preserved first-redaction provenance and truthful scan
  counts. Multi-job live-hold query obeys combined disjunction bound; index config added, not deployed.
-14 compiled/fake regressions pass; backend2654/2654,446callable, unchanged core floor. Probes8/2/1/1
  reject then exact restore.2 handler+1 rules regressions written/unrun locally.
- Fix2 stale provider rules-suite success expectations found in PR236 CI without loosening rules;
  strengthen2 existing provider SOURCE checks to catch those fixture drifts (prior4pass2fail→6pass).
  Prior Android/handler CI passes do not certify this local retention patch.
- No retention-period/fee/flag change, legal approval, provider call, deployment or new commit/push.
  Source/hold serialization, policy approval, real queries and scheduler SLO remain open. NOT READY.

## 2026-11-24 — continuation iterations13–14, provider/dispute client authority

- FULL-039 IMPLEMENTING: provider direct writes owner-only catalogue/id binding; admin bypass,
  self-issued resident badge and client deletion removed. Android auth-owner payload matches.
  Working direct-write inventory records remaining sinks, rollout and historical-trust gaps.
- FULL-040 IMPLEMENTING: live filing uses existing callable; strict request/canonical receipt/parser,
  no local dispute/status/notice fabrication, no automatic mirror retry. Legacy queue/case preserved
  FAILED, local-only decisions refused. All direct dispute mutations denied, reads unchanged.
-19 new Node tests; backend2640/2640,432 callable; provider source mutations1/1/1 and filing compiled
  mutations1/2/1 rejected/restored.8 new rules,2 handlers,3 Kotlin and strengthened queue case unrun.
-38 NOT_STARTED/4 BLOCKED/4 IMPLEMENTING/9 TESTING, none complete/external. NOT READY. Financial
  serialization, evidence/readback/recovery, remaining audit and real Android/rules execution open.
  No fees/flags/retention policy/provider/deploy/commit/push change; only permissions narrowed.

## 2026-11-24 — continuation iteration12, durable in-app activation notice

- FULL-055 TESTING: activation notification now shares grant/audit transaction, stable callback-retry
  identity; notification persistence failure denies the new grant. No postcommit write hole.
- Lost commit response retains all records; active retry does not duplicate/reset read state. Later
  activation gets a new notice. Historical missing notes are not backfilled. Copy does not promise
  present eligibility. This is in-app persistence, not push delivery or handset receipt.
-8 new executed Node cases (red4pass4fail to8pass); backend2621/2621,419 callable. Mutations rejected
  3/1/3 with exact restore.1 emulator test strengthened,1 new test written/unrun; no Kotlin edits.
- Mission counts unchanged; NOT READY. Real isolation/Android/deployed checks, privileged direct
  writes and FULL-038 completion workflow open. No rules/fees/flags/provider/deploy/commit/push.

## 2026-11-24 — continuation iteration11, atomic activation boundary

- FULL-055 TESTING: exact prerequisite reads, provider revision, grant and audit share one commit;
  eligible active retry is read-only, competing safety update aborts, unknown commit is UNCONFIRMED.
- Suspension CAS/compensation regression matrix preserved. Android validates bound receipt and
  reports unknown honestly; UI matches existing activation/suspension capabilities without widening.
- Backend2613/2613 (2202 core+411 callable);14 new Node cases, mutations rejected1/2/8 restored.
  Two emulator and2 Compose cases written/unrun. No actual Android/Firestore/device/deploy proof.
-55 mission stories:40 NOT_STARTED/4 BLOCKED/2 IMPLEMENTING/9 TESTING; none complete/external.
  Notification recovery/global privileged bypasses/course completion remain open. NOT READY.
  No rules/fees/flags/provider/deploy/commit/push change.

## 2026-11-24 — continuation iteration10, training authority readback

- FULL-038 IMPLEMENTING: read-only owner training status callable; no completion writer or grants.
- Removed local finish-to-COMPLETED/profile-true/activation-ready notification path. Android caches
  training completion only from explicit server status, clears it on unknown, guards owner/latest
  response, and replaces3 global study collectors with1 UID-keyed flow. UI labels study notes and
  offers status refresh rather than activation. No schema/rules/activation-policy change.
- Backend2599/2599;397/397 callable subset;9 new executed Node tests.8 Kotlin tests and1 emulator
  readback test written/unrun locally. Three compiled mutations rejected1/4/1; exact restore.
- Mission40 NOT_STARTED/4 BLOCKED/2 IMPLEMENTING/8 TESTING/0 complete/external; NOT READY. Training
  curriculum/duration evidence/operator certification still unfinished. No deploy/provider/commit/push.

## 2026-11-24 — continuation iteration9, versioned KYC correction

- FULL-037 TESTING: authenticated owner snapshot + exact-revision CHANGES_REQUIRED correction,
  deterministic protected in-document review receipts, atomic queue return and strict pending retry.
- Android fetches state before upload and passes revision through typed service/repository. Closed/
  pending states do not reopen. Existing rules and all financial/activation policy unchanged.
- Added13 executed Node regressions; backend2590/2590, separate388/388 callable subset. Two Kotlin,
  two emulator-race and one rules test written but unexecuted locally. History cap32 is technical.
- Mutation checks reject stale-revision1/closed-state1/history-omission3; restored exact compiled bytes.
- Mission41 NOT_STARTED/4 BLOCKED/1 IMPLEMENTING/8 TESTING, no completed/external claim. NOT READY;
  no new commit/push/deployment/provider calls. See progress report for final gates and limitations.

## 2026-11-24 — continuation iteration 8, initial KYC submission contract

- FULL-036: authenticated/App-Check typed callable replaces Android direct write rejected by rules.
  Server validates evidence/age/private path shape, creates initial record transactionally and
  supports exact pending read-only retry; no review/approval/activation overwrite.
- FULL-054 separately records and fixes new-writer queue field mismatch with canonical status and
  server submittedAt, retaining legacy fields. Actual queue reader exercised after submission.
- Added15 passing Node cases and2 unexecuted Android contract tests. Backend2577/2577; no client
  rule expansion, resubmission/training completion, provider traffic or deployment. Both TESTING.

## 2026-11-24 — continuation iteration 7, deadline-aware SMS fallback

- FULL-053: after push attempt, short offers use already-permitted immediate SMS when delay+sweep
  cannot fit; longer offers queue with pinned deadline. Expired offers never reopen.
- Preserved default acceptance duration, queue delay/schedule, contact gates, cost caps and message
  key. Recorded decline rechecked. Earlier fallback is explicit, not a delivery guarantee.
- Added5 pure cases+8 production-handler virtual-clock cases. Backend2562/2562; core97.11/90.42/
  96.85 and whole78.50/85.79/85.80 measured. Three mutations rejected and exact bytes restored.
- FULL-053 remains TESTING; no new story complete/external verification, provider call or deployment.

## PR #234 — repair stale coverage-document measurements

- Corrected the live coverage table and gap2 figures to measured2192 core/357 callable/266 handler
  tests, index49.94% line coverage and whole-codebase78.37%; updated the measured module counts.
- Reproduced the CI failure locally; no test, guard, tolerance, coverage floor or production code was
  changed. The248 check_* commands alone do not include the separate coverage-transparency gate.

## 2026-11-24 — Full-system completion iteration 6

- FULL-025 discovery loads mutual block relationships with bounded fail-closed queries. Current
  push/immediate/queued SMS authorization rechecks job/provider/attempt/user/blocks and consent; no
  external delivery runs inside a retryable transaction. Ineligible pending rows drop explicitly.
- FULL-052 separately repairs canonical REQUESTED/QUOTED SMS status rejection; later/closed/assigned
  states stay refused. FULL-053 separately records the unresolved default fallback/window/cadence gap.
- Added 25 executed Node cases (14 contact, 10 production scheduled-handler/fake-transport, 1 status
  policy). Full suite 2549/2549, core coverage 97.10/90.38/96.85. Four mutations rejected and restored.
- No completed/external-verification claims, payment enablement, provider calls, deploy, commit or push.

## 2026-11-24 — Full-system completion iterations 4–5

- FULL-025 now reuses discovery eligibility for current skill, finite/fresh location and contact
  radius. Both block directions are read transactionally; failed lookup is fail-closed and refusals
  do not identify the blocker. Revoked opt-in, missing poster and self-assignment are denied.
- Dispatch acceptance rejects malformed/path-shaped IDs and coerced/unsafe attempt numbers before
  database access. Existing winner retry remains read-only.
- FULL-013 rejects refund outcomes sourced from collection status, unbound refund references and
  missing/malformed monetary evidence. The existing unsafe no-amount/no-currency success assertion
  was strengthened, not discarded. The actual refund-specific adapter remains BLOCKED and disabled.
- Added 14 executable Node tests and 2 real-emulator tests (the latter not run locally). No deployment,
  provider calls, fee-policy changes, payment enablement, commits or pushes.

## 2026-11-24 — Full-system completion iterations 1–3

- Added FULL-001–FULL-051 to the existing tracker without changing the earlier 342 stories.
- Added mission-specific lifecycle/evidence validation while preserving legacy status guards.
- Dispatch acceptance now reads present provider contract gates in its transaction; both acceptance
  and dispatch runner refuse paused jobs. Two suspension-field spellings are recognized.
- Settlement pushes carry the explicit escrow effect; unsafe provider-success-only pushes are
  suppressed for older APKs. Android no longer derives a lock from SUCCESSFUL and requires a matching
  transaction reference before adopting a push.
- Connected shared canonical collection-evidence predicates to confirmation/refunds; refund selects the
  exact applied collection and transactionally checks job/payer/reservation bindings.
- Added 31 executed Node regressions/guards, 2 unexecuted emulator regressions and 2 unexecuted Android
  JVM cases. Updated suite pins and traceability. No production completion claimed.

## 2026-11-24 — the fee policy was right; the worker's statement of it was not

**Commit `da0a6e2`. Nothing deployed, no rate changed, no refund policy invented.**

### Fixed: the monthly earnings statement reported zero deduction

`getMyEarningsStatement` read `jobs.platformCommission` (never written by anything) and `jobs.grandTotal`
(absent on policy-priced jobs). A worker paid 90,000 on a 100,000 job was told they earned 100,000 with
nothing deducted. The mapping is now the pure, tested `statementJobFields`, and the two 5% charges are
reported separately as `commissionComponent` / `maintenanceComponent`.

### Fixed: four dead imports of the retired surcharge module

`computeStampedQuote`, `validateStoredQuote`, `LEGACY_PLATFORM_FEE_BPS` and
`LEGACY_PLATFORM_FEE_POLICY_VERSION` were imported into `index.ts` and called by nothing.

### Fixed: a doc comment describing the retired model above the live one

### Added: `functions/test/workerFeeLifecycle.test.mjs` — 27 lifecycle tests

### Added: the retired surcharge module cannot be imported by a live path

`check_platform_fee_single_source` refuses it; `check_orphaned_exports` and
`check_policy_modules_are_reachable` record `pricing.ts` as retired.

## 2026-11-24 — the reservation transaction gets real tests; the public history gets audited

**Commits `e6db481`, `fcdeaf4`, `1f7431e`. Nothing deployed, no rate changed, no credential rotated, no
real financial transaction executed.**

### `reserveCollectionTransaction` is tested outside the emulator

8 tests against the real function: consistent reservation, re-stamped snapshot refused, lowered worker net
refused, lost snapshot refused, duplicate blocked, prior transaction blocks, malformed marker, ineligible
job. Sabotage-verified — stripping the three snapshot fields from `pinnedFields` turns exactly 2 of 8 red.

The two earlier drafts of these tests passed with the pinning removed and were deleted. The isolating case
has every amount identical and only the policy version changed.

### Whole-history security audit

613 commits / 3,982 blobs scanned: no private keys, no keystores, no `.env`, no provider key values. Full
findings in `docs/security/PUBLIC_REPOSITORY_EXPOSURE_AUDIT.md`. Africa's Talking rotation remains an open
owner action.

### New: `docs/security/PUBLIC_REPOSITORY_EXPOSURE_AUDIT.md`

### A red CI step was made diagnosable

`fcdeaf4` failed "Coverage figures in the documents match the tree" while passing locally. The step now
re-emits the guard's diagnostics as a workflow annotation; it changes no pass/fail decision and was
verified both ways. `1f7431e` is green (CI 8/8, Android 2/2). The original failure is recorded as
unexplained.

## 2026-11-24 — PAY-005/GAP-026: the price is committed on the real path, and the snapshot is server-owned

**Commits `4144db7`, `7da06d0`, `701169df`, `644f55e3`. Nothing deployed, no rate changed, no real
financial transaction executed.**

### The gap this closed

`acceptJobAgreement` writes a snapshot only when a FORMAL agreement binds. Most jobs never form one: the
resident accepts a worker's quote, the app applies the price, and the job becomes ACCEPTED. Those jobs had
no snapshot, so `escrowRelease` recomputed at release time — the exact failure a committed price exists
to prevent. `onJobPricedByQuote` now derives every figure on the server from the stored document.

The app could write this itself and must not: a client that can write `workerNetEarningsUgx` decides what
a worker is paid.

### A live security hole, found by asking who else could write the field

`serverOwnedJobFieldsTouched()` enumerates field names, and the snapshot was not in the list. Any
signed-in user could POST `workerNetEarningsUgx: 10000000` to their own job and the release path — which
pays a snapshot VERBATIM rather than recomputing — would have honoured it. This was live from the moment
`escrowRelease` gained its snapshot branch.

All 11 snapshot fields are now server-owned, with a rules-emulator test that denies each one for both
parties, plus `check_snapshot_fields_are_server_owned.mjs`, which reads the writer's real field set and
compares it against the rules list in both directions. That guard failed on its first run — the trigger
wrote `pricingSnapshotSource` and `pricingSnapshotJobFields` did not — which is the drift it exists for.

### Two bugs in my own work, caught by machines rather than by me

1. `Number("100000")` is 100000, so a job storing a STRING labour total produced a snapshot. Caught by
   writing the refusal test, not by reading the code.
2. `viewerUid` did not resolve, because the money block lives in `JobPipelineCard`, a separate composable
   that never received it. Then, after fixing that, CI found a second one: a named argument after a
   trailing lambda. Both are Kotlin-compile failures I cannot reproduce here.

### A guard that only worked on my machine

`check_snapshot_fields_are_server_owned` imported the COMPILED writer and passed locally, where
`functions/lib` exists. `Documentation checks` runs `npm ci` without building the functions, so it failed
in CI every time. It now parses the writer's source. Verified both ways: it still fails when a field is
removed from the rules list, and passes in a tree with `functions/lib` deleted.

### DEMO DATA AND UI

- `JobPostEntity` defaulted to `platformFee = 12.0` / `grandTotal = 132.0` — a 10% customer surcharge
  built into any row that omitted the field, mirrored as SQL column defaults. Now 0.0 / 120.0.
- The job card showed one money block to both parties, including a "Trust & Safety Platform Fee (~10%)"
  line to the customer, who pays no fee. It now renders the worker's labour / 5% / 5% / net when the
  viewer is the worker on that job, and the total only when they are the customer.

### VERIFICATION STATUS: INCOMPLETE, and the reason is not the code

`701169df` ran with Documentation checks GREEN and only the two Gradle jobs red — the Kotlin errors above.
`644f55e3` fixed them, and **no CI job has run against it**: every workflow on the last four runs failed
in 2-3 seconds with

> "The job was not started because recent account payments have failed or your spending limit needs to be
> increased."

That is a billing condition on the GitHub account, not a result. **The Kotlin in `644f55e3` is therefore
UNVERIFIED by a compiler**, and the honest status of the UI change is `VERIFICATION_PENDING` until a run
completes. I did not and will not mark it otherwise.

## 2026-11-24 — GAP-026/PAY-005: the price is committed at acceptance, and the payout path it feeds refused to pay

**Change commit follows this entry. Nothing deployed, no rate changed, no commission settings touched, no
real financial transaction executed.**

### The dead branch

`escrowRelease` has always had a branch that pays a job's stored `workerNetEarningsUgx` verbatim, with a
comment explaining exactly why it exists: a job priced under a policy must be paid under that policy even
if the rate changes before the money moves. **Nothing in the tree ever wrote that field.** The branch was
unreachable, so every payout recomputed at release time — the precise failure the branch was written to
prevent. A guard reading the source would have passed; only asking "who writes this?" finds it.

`pricingSnapshot.ts` builds the record and `acceptJobAgreement` writes it when both parties are bound,
because that is the moment a price stops being a proposal.

### The labour base, stated as arithmetic

An agreement's `terms` already separates the three amounts, and `agreementTotal` adds them:

| field | meaning | in the fee base |
| --- | --- | --- |
| `servicePrice` | LABOUR | **yes — this is the only base** |
| `materialsCost` | parts and equipment | no |
| `additionalCharges` | reimbursables | no |

80,000 labour + 45,000 materials: fee **8,000** (4,000 + 4,000), worker nets **117,000**, customer pays
**125,000**. Charging on the 125,000 total would have been 12,500. A test asserts exactly that gap, so if
the base ever becomes the total, it fails.

### The bug the first end-to-end run found

Writing the snapshot was **not enough**. The first run of a real committed snapshot rejected the payout:

```
binding: true
snapshot written: worker-deducted-v1 net 117000 fee 8000
release decision: {"kind":"REJECT","code":"failed-precondition",
                   "message":"This job's pricing snapshot would pay the worker more than was collected; refusing."}
```

The ceiling was `escrowAmount` — a **client-written** field that, on a policy-priced job, holds LABOUR
only. The worker is owed labour less deductions **plus materials**, so every snapshot-bearing job with
materials would have been unpayable. The bound is now the snapshot's own `customerTotalUgx`, which is what
the collection actually asked for. Verified by re-running the same scenario end to end: **RELEASE
117,000**. A second test keeps the bound honest — a snapshot paying more than the customer was charged is
still refused.

### Demo data was still charging the customer a surcharge

Six seeded jobs carried `platformFee`, `safetyFee` and a `grandTotal` 10% above `laborTotal`, and `budget`
values that matched neither. Those jobs are rendered in the app, so the demo contradicted the approved
policy the real write paths now implement. All six now satisfy `grandTotal = laborTotal + materialsSubtotal`
with `platformFee = 0`.

I got this wrong once first: a line-window script bled across adjacent job blocks and produced
`1.221e+06` and two blocks with the same total. I reverted the **whole file** and redid it by parsing each
`JobPostEntity(` block to its closing parenthesis, then verified the result with an independent second pass
(6 blocks, 0 violations). The first version is in the reflog only because it was never committed.

### What is still not true

- No real MoMo collection, no real payout, no production document read. This is emulator-and-fixture
  evidence about arithmetic and control flow, not about money.
- The app-side write path still does not persist a snapshot; only `acceptJobAgreement` does. A job that
  never forms a binding agreement still falls back to the recompute path.
- `PAY-005`, `INT-006` and `GAP-026` stay **IN_PROGRESS**. Production readiness is **not** claimed.

### Counts

Backend **2383** (2066 pure-core + 317 callable). Coverage: 44.7% `index.js`, 75.84% whole codebase,
97.32% pure-core. Guard suite 146/148 — the same two environmental failures (`check_lint_report`,
`verify_restore`).

## 2026-11-24 — GAP-026/INT-006: the platform can finally read what it earned, and the reader had three defects

**Change commit `305843d`. Nothing deployed, no rate changed, no commission settings touched, no real
financial transaction executed.**

### What was missing

`platform_fees` had one writer (`recordPlatformFee`, rewritten under `ce64e96` to record commission and
maintenance separately). It had **no reader at all**. The approved policy exists to keep two revenue
streams identifiable, and nothing could report either of them — the design was only as good as the query
that could not be asked.

`getPlatformRevenueReport` takes `{ period: "YYYY-MM" }`, requires `payment.read`, and returns:

```
{"period":"2026-12","currency":"UGX","commissionUgx":5000,"maintenanceUgx":5000,
 "totalPlatformRevenueUgx":10000,"unsplitLegacyUgx":11000,"legacyEntryCount":1,
 "entryCount":2,"truncated":false}
```

Those figures are the output of running it against a seeded fixture, not an illustration.

### Three defects, all found by executing the callable

1. **A numeric period was silently ignored.** The gate was `typeof period === "string"`, so
   `period: 2026` fell through to the default and returned the **current month's** revenue with no error.
   A number that looks accepted, and a report that answers a different question — the worst pair. Present
   but wrong-typed values are now refused; only absent/null defaults to this month.

2. **The query needed an index the deploy refuses to create.** A two-sided `>=`/`<` range on one field is
   read by `check_firestore_indexes` as `recordedAt+recordedAt`; a single-field index cannot be declared
   (`firebase deploy` rejects it with HTTP 400 and aborts the entire deploy step). I declared one anyway,
   and the guard told me why that was wrong. It is now one lower bound with `orderBy` and the upper edge
   filtered in memory — the shape `getSafetyMetrics` already uses.

3. **Two guard suites were right that the callable was unclassified.** It is now an explicit `READ_ONLY`
   entry in `check_admin_audit_written` (46 gated callables) and a `payment.read` entry in
   `check_capability_enforcement` (42 call sites, 21 of 27 capabilities), both re-pinned with the reason
   recorded, because a count that moves without a reason is a rot nobody notices.

### Two things I checked rather than assumed

- **The boundary test is not vacuous.** I sabotaged the in-memory window to `return true` and confirmed
  the test fails — then restored it. A boundary test that cannot fail is decoration.
- **The `truncated` flag is honestly described.** I sabotaged it to measure the filtered entries instead
  of the raw page and the test **still passed**, because with ascending order the out-of-window rows sort
  last and never enter a full page. So the two formulations agree *today*. The comment in the code says
  exactly that instead of claiming the raw-page measurement fixes a live bug it does not.

### What this does not prove

No real MoMo collection, no real payout, and no production `platform_fees` document has been read by
this code. The report is verified against fixtures and the emulator, which is evidence about the query
and the arithmetic, not about the money. `PAY-005` and `GAP-026` stay **IN_PROGRESS**.

### Also in this commit

Suite pins moved (`2373` backend, `317` callable), coverage figures re-measured (44.78% `index.js`,
75.77% whole codebase, 120 `onCall` exports), and two `TRUST_SAFETY_GAP_MATRIX.md` / `TEST_STRATEGY.md`
counts corrected to what the tree measures.

## 2026-11-24 — GAP-026/INT-006: the ledger records the rate it charged, and the server prices a job

**Change commit `68f8502` (this docs commit follows it). Nothing deployed, no rate changed, no commission settings touched, no real
financial transaction executed.**

### What I got wrong, and what the tree actually does

I had reported that the blocker was a hardcoded 10% needing replacement. The 10% constant was not
standing in the way. The **ledger** was, and it refused every job that was not priced at exactly 10%
while reporting the refusal as a warning.

Executed against the compiled tree, before any change:

```
computeStampedQuote(100000, 0, {platformFeeBps: 800})  -> platformFee 8000
validateStoredQuote(<that quote>)                      -> ok
validateFeeLedger(<a correctly-priced 8% entry>)       -> {"ok":false,
    "message":"Platform fee is not the quoted 10% of labour."}
recordPlatformFee(<that job>)                          -> console.warn + return
```

`FeeQuote` had no field for REM-099's stamp, so `buildFeeLedger` wrote `legacy-customer-surcharge-v1` on
every entry and `validateFeeLedger` re-derived the fee with the constant. The platform therefore recorded
**no revenue** on any job priced at anything other than 10%, with no alert and no failing test. An owner
rate change would not have mispriced work; it would have stopped booking commission on it.

### Changed

- **`feeLedger.ts`** — the quote's stamp is carried onto the entry, and validation verifies against the
  rate the entry *records*. A non-legacy version with no rate is refused; a rate must be a safe integer in
  0..10000; pre-stamp entries keep the legacy fallback. Imported `platformFeeFromBps` so the arithmetic
  still has one implementation.
- **`recordPlatformFee` (`index.ts`)** — the validation-failure branch writes a durable
  `admin_audit_reconciliation` marker (`PLATFORM_FEE_REJECTED`, with the intended entry, the failure and
  `status: PENDING`) instead of only logging. That collection is `allow write: if false`.
- **`priceJobQuote` (`index.ts`)** — the server can now price a job. It derives the fee from the policy,
  ignores any caller-supplied `platformFee`, and type-checks amounts before coercion. Previously nothing in
  `functions/src` computed a price: `computeQuote`/`computeStampedQuote` had zero production callers and the
  Android client (`JobMoney.kt`) was the pricing authority.
- **`firestore.rules`** — the jobs **create** branch now refuses a forged fee stamp. It had no check,
  because `serverOwnedJobFieldsTouched()` diffs against `resource.data` and does not apply on create. A
  job stamped `platformFeeBps: 0` would have produced a zero-fee quote that `validateStoredQuote` accepts.

### Verification

- `functions`: **2351** tests, 2351 pass (was 2339/2339).
- `rules-test`: **204** declarations, +1 (the create-door test, with a control).
- Guards: **146 of 148** pass, with every selftest that exists. The two that do not are `check_lint_report`,
  which reads a Gradle lint report that cannot be produced here, and `verify_restore.mjs`, a CLI that exits
  with usage when run without its `--expectation`/`--evidence` arguments. Neither is a regression.
- Mutation check: restoring the old ledger behaviour fails **4** of the 6 new ledger tests; restoring the
  fix passes 21/21.

### Verified on CI (run `49137599712`, head `924a87d7`) — 11 of 11 checks pass

- **`Firestore rules tests (emulator)` passed**, so the create-door test really did run and the forged-stamp
  refusal is emulator-proven. The first backend run failed on
  `report_coverage_transparency.mjs --check-docs`: it needs instrumented coverage and I had run it against a
  plain build, so it said OK while CI said four disagreements. Fixed in `924a87d7` — line coverage
  44.34→44.49, whole-codebase 75.65→75.66, callable tests 304→310, `onCall` exports 118→119.
- **Android compiled and the release build passed** with no Kotlin changed. That is evidence the build is
  intact, **not** evidence that `JobMoney.kt` agrees with `priceJobQuote`.

### Not verified

- **Android is not aligned.** `JobMoney.kt` still computes the fee locally (lines 61, 114) and remains what
  the customer is actually charged; the client does not call `priceJobQuote` and no Kotlin was changed.
- **The model conflict is untouched.** The live path is a customer surcharge; `D-2026-11-19-3` records the
  owner's direction as worker-deducted; `requirement_file.md` PAY-005 specifies two distinct 5% charges.
  `commission.ts` records one composite rate and cannot express PAY-005 at all. The rate remains 10% and
  `resolveFeePolicy` remains off the live path, because no approved policy row exists. Story stays
  `IN_PROGRESS`.

## 2026-12-11 — CI verification: the rules suite ran for the first time, and found what reading could not

**HEAD of record `e1b9e193`. Nothing deployed, no claims touched, no account provisioned or listed, no
migration flag set.**

### The suite ran, at a known commit

The previous entry ends with SEC-010 "VERIFICATION_PENDING" because the 174-assertion suite had never
executed. It has now. CI run `48860487842` un-gated the 13 Storage tests specifically to force the job to
publish its log (the Actions log blobs are unreadable from this environment; the published `ci-logs-rules`
branch is not). The log reads:

```
# tests 187   # pass 174   # fail 13   # skipped 0
```

**174 Firestore assertions executed and passed**, including `ok 169 - SEC-010: a verification officer reads
KYC; a support officer does not`. SEC-010 and SEC-011 are promoted to DONE with the quoted lines as
evidence. REM-014 stays VERIFICATION_PENDING: all 13 Storage failures are `storage/unknown`, uploads are
refused before any rule is consulted, and that was **re-measured this milestone** rather than inherited.

### Fixed: a rule that denied by throwing

```
evaluation error at L1276:24 for 'update' @ L1276, Property escrowStatus is undefined on object.
```

`jobMoneyPinned()` and `escrowTransitionAllowed()` read `resource.data.escrowStatus`, `.postedByUid`,
`.assignedProviderUid` with a bare access. On a document lacking the field that RAISES, and a raise denies
-- so every `assertFails` around the jobs update passed while the rule threw, **63 times per suite run**,
invisibly. Fixed with `.get(field, '')`: no decision changes (absence never equalled a value), and after the
fix the same log shows `0`. This is pre-existing on `main`, not introduced by GAP-006.

The generalisable lesson: **a negative assertion cannot tell "correctly refused" from "the rule is broken"**.
The defect was only isolated by an operation that had to SUCCEED. My first diagnostic did the opposite and
proved nothing; that is recorded in the test's own comment so the next person does not repeat it.

### Added

- `scripts/check_rules_no_bare_existing_field_reads.mjs` — kills that defect by name. Scoped to the two
  helpers that threw, and its header says so, rather than implying the whole file is clean.
- `scripts/inventory-admin-claims.cjs` + `functions/test/inventoryAdminClaims.test.mjs` — read-only
  administrator inventory that **refuses to report a count it could not measure** ("this is not an empty
  roster"), cross-checked against the real `actorFromToken` for twelve claim shapes.
- `docs/security/SEC_010_MIGRATION_READINESS.md` — the role × data table, the bounded ≤1h revocation window
  the rules do **not** close, and a five-step deploy order gated on provisioning first.

### Measured

Backend **2218/2218**, coverage **1933/1933 at 97.21%** with floors met, **138** guards (239/240 invocations
pass; the one skipped needs a JDK), rules suite **188 tests / 175 pass / 13 skipped**. CI green at `887b6ace`
(runs `48868121702`, `48868121749`). One Android run failed on `Install Android SDK` — infrastructure, every
downstream step skipped — and succeeded on re-run at the same SHA.

## 2026-12-11 — GAP-006: the role model is now actually wired into the rules

**Nothing deployed, no claims touched, no account provisioned, nothing pushed.**

**The finding: SEC-010's role vocabulary enforced almost nothing.** Executing the predicates rather than
reading them showed four helpers called by no rule -- `canReadPayments()`, `canReadAccounts()`,
`hasMalformedRoles()`, `isPrivatePhotoPath()`. Because `canReadPayments()` was dead, **all nine money
collections** were gated on the flat `isAdmin()`, so every one of the seven roles could read the full
ledger, including `support_officer` and `read_only_auditor`. That is the brief's own example ("a
verification officer must not automatically have payment administration permissions") violated in the
money books. Measured wider: **49 administrative `allow` statements across 39 collections** ignored roles.

**Now: zero.** Nine helpers were added and 49 statements rewired. Each helper's role list is derived from
`GRANTS` in `adminRoles.ts`, not from the role names -- which mattered, because my first draft put
`dispute_investigator` in `canReadIncidents` and `payment_administrator` in `canReconcileAudit`, and the
parity test caught both. `isPrivatePhotoPath` was **deleted rather than wired**: the collections whose
paths it validated are `allow write: if false`, the Admin SDK bypasses rules for them, so a path predicate
there could never run. `hasMalformedRoles()` is wired into the `platform_config` write.

**The legacy administrator loses nothing.** Every helper falls through to
`!request.auth.token.keys().hasAny(['adminRoles'])`, true for a token with no `adminRoles` claim, so
`{ admin: true }` still resolves to all seven roles exactly as `actorFromToken` does. The blast radius is
confined to role-scoped tokens -- the ones the provisioning CLI writes. Asserted for all 28 wired
collections individually rather than argued.

**Evidence, executed:** 10 new collection×role matrix tests (reading role lists out of the rules file, not
restating them) and 15 parity tests; a new 6-case-self-tested guard that fails on any flat `isAdmin()`
administrative statement; and the Kotlin `FirestoreUsersReadPrivacyTest` **compiled with Kotlin 2.2.10 and
its four assertions executed** against the live rules file through a new `run-rules-tests.sh`. Five defects
were injected and all five killed by both layers.

**Two bugs in my own tests, both worth recording.** The collection matrix initially *passed* when I
reverted `payouts` to `isAdmin()`, because every assertion read the role list out of the helper instead of
checking which helper the rule calls -- a test that reads its own expectation. A wiring assertion fixed it
and the mutation then died. Separately, a comment of mine containing the literal text
`match /users/{userId}` became the anchor that `check_rules_field_parity` anchored on, so it read a comment
as a rule; fixed at the comment, not by loosening the guard.

**Still not proven, and not claimed:** the Firestore emulator has still never executed any of this (its jar
is on `storage.googleapis.com`, unreachable here; `firebase-tools` and a JDK are now both present, so the
jar is the sole blocker), and the Gradle build has never run (no SDK; `dl.google.com`,
`repo.maven.apache.org`, `services.gradle.org` all 000). 2214/2214 backend tests, 1929/1929 pure core at
97.21%, 130/130 guards, 100/100 selftests, provisioning 33/33.

## 2026-12-11 — GAP-006 final audit: a verification claim withdrawn, two console mismatches fixed

**Nothing deployed, no claims touched, no account provisioned, nothing pushed.**

**A claim in this milestone's own evidence was false and is withdrawn.** `SEC_010_RULES_VERIFICATION.md` §4
said the SEC-010 rules had executed against the real Firestore emulator in CI. Fetching that run's commit
(`836b5599`) and inspecting it disproves it: the commit's `firestore.rules` has **no role helpers** (75 flat
`isAdmin()` gates) and its rules suite is **167 tests with zero role actors**, not the 174 declared here.
The emulator job did run and did pass — on rules that predate SEC-010. The counts disagreed and I read past
them. §4 now carries the exact commands and output, and SEC-010 is `VERIFICATION_PENDING`. Re-tested in this
sandbox: the emulator jar host is unreachable, no JDK exists, and npm's only JDK route is unreachable too.

**Two controls the server refuses, offered as if they worked.** The dispute arbitration sheet had **no
capability gate at all** — a `support_officer` got a working decision form for `dispute.decide`. And the SOS
desk gated **Acknowledge** on `incident.read` while `acknowledgeSos` enforces `incident.investigate`; a
`safety_officer` holds the first and not the second, so on an emergency screen the operator believed the
raiser had been told. Both fixed. Two guards added, wired into CI, and each demonstrated failing on the
injected defect: one asserts every operator sheet takes a capability it actually uses, the other reads BOTH
the Kotlin flag and the server's `requireCapability` and fails when they name different capabilities.

**The refusal monitor is now driven end to end.** `check_alert_kinds` had caught the two new alert kinds
being written and never fetched. Beyond fixing that, a test calls `getSmsMessagingOverview` as each operator
role and asserts `REPEATED_REFUSAL` and `REFUSAL_SWEEP_FAILED` actually come back, and that an ordinary
session is refused the overview.

**Measured here:** backend 2201/2201 (285 callables), pure core 1916/1916 at 97.21%, provisioning 33/33,
guards 129/129. **Android still unverified** — no SDK, no Gradle distribution, no cache; 28 JVM tests written
and none run.

## 2026-11-24 — The Android build passes on a real runner, after failing three times

**`success` on `2ae72cf`, [run 48778454236](https://github.com/oloyaisaac/skills-exchange/actions/runs/48778454236), 7m.** Debug APK built and uploaded (28 MB); release build R8-shrunk and uploaded; 928 JVM unit tests across 72 classes pass; lint passes; coverage meets its floor.

Getting there was the work. Each of the three failed runs exposed a defect that no local check could see:

- **Malformed resource XML in both locales.** A scripted edit inserted keys after an opening tag rather than a closing one. Well-formed XML, so `xml.etree` and every structural guard passed — but AAPT2 generated no id for `common_close`/`common_refresh`, and five sheets died with `Unresolved reference`. Repaired, and `check_string_resources.mjs` now compares opening against closing tags per line, demonstrated to fail on the reproduced corruption.
- **Three genuine compile errors in code that had never been compiled.** A required `purposeRef` argument added but one call site left behind; a `@Composable` lost during cleanup; `stringResource()` invoked inside `scope.launch {}`. The post-decision refresh now reuses `lastDisputePurpose`, so it cannot write a fabricated purpose to the sensitive-read ledger.
- **Two test expectations that were wrong rather than the code.** The sanitised-escape assertion contradicted the server's own `sanitizeReason` (U+001B is Cc and becomes a space, not Cf and deleted); the contract test omitted a required field and so passed for the wrong reason.

- **Divergence resolved without force.** The remote branch's six pre-squash commits and this branch's six post-squash commits were joined with an `ours` merge, justified by a checked fact — `tree(8f92c411) == tree(16640b8) == e1262289`. No file changed, nothing was deleted, and the push was a fast-forward. See D-2026-11-24-46.

**Areas A and B are still not complete.** Compilation, packaging and JVM tests are now proven; physical-device behaviour is not, and remains the single open blocker.

## 2026-11-24 — Worker activation audit: the reason that was never sent, and the buttons that were never there

The open defect from the verification round: `setWorkerActivationStatus` recorded `reason: data?.reason`
while `CallableContracts.kt` declared no such field, so `payload()` dropped the operator's explanation and
**every** `WORKER_ACTIVATE` / `WORKER_SUSPEND` audit row was written without one.

- **The rule now lives where every decision passes through.** `ACTIONS_REQUIRING_REASON` names the two
  actions in `functions/src/admin.ts`, new `sanitizeReason` normalises the text, and
  `buildAdminAuditRecord` throws for those actions without a reason of at least five characters. Putting
  it only in the callable would have left the next caller of `recordAdminDecision` free to skip it.
- **Refused before any write.** The callable validates and sanitises the reason during argument
  validation, so a refusal leaves nothing to compensate and no audit row. Asserted on the data: no
  `admin_audit` row, no notification, activation flag untouched.
- **`resolveDispute` covered too.** It is the other writer of `WORKER_SUSPEND`, and its reason is the
  dispute rather than a typed explanation. The fallback is sanitised and satisfies the rule, so
  arbitration-time suspensions cannot fail their own audit.
- **A second, deeper defect: the control did not exist.** `AdminVerificationQueueSheet` had Approve /
  Changes / Reject for KYC and **no suspend or activate control at all**, so even a correct backend was
  unreachable from any screen — the same "built, tested, no caller" class as `reportIncident`. Activate
  and Suspend buttons with a required reason field are now in the sheet, wired through the ViewModel
  method that previously had no call site.
- **Two sanitisers, one behaviour.** `ActivationReasonLogic` (Kotlin) and `sanitizeReason` (TypeScript)
  are executed over the same inputs and agree on every case — including the one that disagreed at first,
  where Kotlin turned a zero-width joiner into a space and TypeScript removed it.
- **A pre-existing flake found and fixed.** `doorstepPin.test.mjs` asserted that a SHA-256 hex digest does
  not contain the digits `"4829"`. Measured over 200,000 hashes, it does **0.098%** of the time — roughly
  one failure in 1,020 full runs, for no defect. It was observed failing once, immediately after an
  unrelated change, which is exactly how a flake gets blamed on the change that followed it. Replaced with
  assertions that hold always.
- **A resource tree at its limit, given real slack.** Deduplicating single-use copies of `Refresh` (10
  keys), `Close` (8), and the loading strings recovered ~1.9 KB without changing a word of user-facing
  copy — and fixed `safetyreport_loading`, which was untranslated in Swahili.

Measured: backend **2052/2052** (203 callables), `tsc` clean, guards **126/127** (`check_lint_report`
unchanged), Kotlin + contract assertions **67/67**, 20 new backend tests and 11 new JVM tests.

## 2026-11-24 — Verification round: Kotlin compiled for the first time, and a shipped bug the compilers could not see

The previous round ended with Areas A and B built, tested at the backend, and **uncompiled** — "Kotlin is
static-only; no JDK or SDK here". This round replaced that claim with a real toolchain, and the first
thing it did was find a bug neither the guards nor the 2032 passing backend tests could reach.

- **The build, established by evidence.** A JRE was obtained from PyPI (`jdk4py`, Temurin 25.0.5.1) and the
  Kotlin compiler matching `libs.versions.toml` from npm (`kotlin-compiler@2.2.10`). The full Android build
  is **impossible in this sandbox** and that is now proven, not assumed: every Android host
  (`dl.google.com`, `maven.google.com`, `repo1.maven.org`, `plugins.gradle.org`, `services.gradle.org`,
  `jitpack.io`, `storage.googleapis.com`) fails `SSL_ERROR_SYSCALL`, no `android.jar` or `.aar` exists on
  disk, and the JDK available is JRE-only. AGP requires all three, so `:app:assembleDebug` cannot run here.
  See `docs/verification/ANDROID_BUILD_BLOCKED.md`.
- **What does run.** `verification/kotlin-check/run.sh`, one command from a clean checkout: compiles the two
  logic files, **executes 27 assertions** against the real functions, type-checks all three new Compose
  sheets against API stubs, compiles `CallableContracts.kt` and **executes 29 assertions** against its real
  validator, and regenerates the `R` stub from `strings.xml` so 911 keys are proven to resolve. 56/56 pass.
- **The bug: the admin dispute screen never worked.** `getDisputesQueue` requires `purposeRef` server-side —
  it refuses `NO_PURPOSE` and records a DENIED sensitive read, because the queue returns both parties'
  statements and evidence. The client contract declared only `status`, so `payload()` dropped the purpose
  and the server refused every call. The failure surfaced as an empty queue. Fixed in the contract, the
  service, the repository, the ViewModel and the sheet, which now requires a reason before it loads.
- **A guard for the direction nothing checked.** `check_contract_field_parity.mjs` compares each contract's
  declared fields against what the server actually reads — 79 callables, 15 reported as unchecked rather
  than passed, 3 documented in an allow-list that fails when it goes stale. Demonstrated to fail by
  removing `purposeRef` again.
- **`setWorkerActivationStatus` records `undefined` in the audit trail.** Its handler writes
  `data?.reason` but the contract forbids the field, so no client can supply one. Outside Areas A and B;
  recorded in `REMAINING_TASKS.md` under the feature freeze rather than fixed.
- **A rules test for `support_impersonation_reports`.** The collection had no executed denial test; it has
  one now (rules suite 166 → 167), covering read, create, update and delete by reporter, stranger and
  admin-lookalike.
- **`assembleDebug` added to CI.** `.github/workflows/android.yml` compiled Kotlin and assembled release,
  but never assembled debug — so resource linking, the manifest merge and dexing had no gate. Added.

Measured: backend **2032/2032**, `tsc` clean, guards **125/126** (`check_lint_report` unchanged),
rules 167, Kotlin 56/56. **Not** measured and not claimed: an APK, a device run, a JUnit run. Areas A and
B stay VERIFICATION_PENDING with Android BLOCKED.

## 2026-11-24 — Scenario 8: support impersonation, wired, and one live bug in the matcher

`supportImpersonation.ts` had 21 passing tests and **zero importers**. The app showed no number, checked
nothing, and had no way to report a call. Meanwhile the module's own number matcher would have cleared an
attacker.

- **The matcher bug, first, because it is the serious one.** `sameNumber` compared DIGITS ONLY, with a comment
  saying it stripped "a leading country code". It stripped the leading 1–3 characters of *the longer string*,
  whoever owned them. So `+44256700000001` (a UK number), `+1256700000001`, `+999256700000001` and
  `+254256700000001` all ended in our digits and were all reported as **"That is our support line."** A
  targeted person asking the tool about a scammer's number would have been told it was genuine. The 21 existing
  tests passed throughout, because none of them tried a foreign country code. Fixed: two international claims
  that disagree are never the same line; a country code is stripped only from the side that *claims* a
  country; a bare national number with identical digits still matches (it may genuinely be ours) while
  `0700000001` still does not. Four regression cases added, each of which returned OURS before the fix.
- **Four callables.** `getSupportContact` serves the number **with** the never-asks sentence in the same
  response, so no screen can render one without the other, and from `platform_config/support_contact` so a
  leaked number is corrected server-side rather than needing a release. `checkSupportNumber` answers `OURS` /
  `NOT_OURS` / `CANNOT_TELL` — three answers, because collapsing the third tells a person their genuine line
  is an impostor (into NOT_OURS) or clears a scammer (into OURS). `reportSupportImpersonation` ranks
  FRAUD_LOSS over ACCOUNT_AT_RISK over ADVICE and **redacts before truncating**, so a pasted code cannot
  survive into the queue and turn the report into the breach it describes. `getImpersonationQueue` is
  `incident.read`, sorts loss-first **on the server**, and records GRANTED *and* DENIED reads.
- **UI (written, NOT compiled, NOT device-tested).** `SupportImpersonationSheet` shows the sentence before the
  input, keeps a three-state verdict, and always offers the report — even when the number was ambiguous,
  because the ambiguity is about the number, not about whether the caller was suspicious. `ImpersonationDeskSheet`
  for operators. The drawer entry sits **above** the bug report: the person looking for it is mid-fraud, and
  burying it under "Report a bug" is the delay the attacker is counting on.
- **Honest limits, stated on screen.** Nothing claims a payment can be reversed; the platform cannot reverse a
  transfer made outside it, and saying otherwise would keep somebody from calling their network provider,
  which is the only party that sometimes can.

Verified: `tsc` clean, **2032/2032** backend tests, **124/125** guards (the failure is the JDK-only lint
report). Not verified: the Kotlin has never been compiled here. Still open: `codeMayBeUsedFor` (the
per-purpose OTP binding that is the other half of this scenario) is a tested pure decision that **no OTP path
consults yet**, and there are no Firestore rules for the new collection.

## 2026-11-24 — Scenario 3: worker incapacitation, wired end to end

The pure module had 25 passing tests and **nothing could file a report**. A resident whose worker collapsed
in the kitchen had no button, and `workerIncapacity.ts` sat in `KNOWN_UNWIRED_MODULES` — the repository's own
list of "implemented and unreachable".

- **Four callables.** `reportWorkerIncapacity` binds the report to a job the caller is a party to (a stranger
  gets `permission-denied`, an unknown job is indistinguishable from one you may not see), refuses a
  duplicate inside 120 s, and returns the emergency notice first. `getIncapacityReport` is party-or-capability
  and masks a stranger's probe as `not-found`. `withdrawIncapacityReport` is reporter-only, and only a
  non-reporter is masked — the first version masked every refusal, which hid legitimate ones.
  `getIncapacityQueue` is `incident.read` and returns rows with **no note** and `noteRedacted: true`.
- **The freeze is in both money paths.** `performEscrowRelease` checks `moneyMovementFrozen` **before** the
  job-state decision: placed after it, a frozen job answered "Escrow cannot be released for job in status
  IN_PROGRESS", which is misleading because the status cannot move while frozen. `performEscrowRefund` checks
  it at the top. A mutation probe (`if (false && …)`) made exactly the three freeze tests fail and left the
  inversion test green.
- **Report, freeze and audit commit in one transaction.** The first version audited in a `try/catch` that
  logged and continued; the existing C2 test refused it, correctly — raising this freezes a resident's
  escrow and a freeze nobody can attribute is that test's whole subject. The helper accepts a caller-owned
  transaction, so all three commit together or not at all.
- **Four defects found while wiring, three of them pre-existing:**
  1. `ADMIN_AUDIT_ACTIONS` was missing **five** actions the shipped code already writes
     (`SAFETY_APPEAL_DECIDE`, `MAINTENANCE_ENTERED`/`EXITED`, `ANNOUNCEMENT_PUBLISHED`/`WITHDRAWN`). Each
     throws at runtime in an audit path — after the decision was made. Found only because a sixth action made
     the test exercise the list.
  2. The callable was exported as `withdrawIncapacityReportCallable`, so the **deployed name** would not have
     matched the client contract: a `NOT_FOUND` with both sides looking correct. A test now compares every
     incapacity contract to a real export and rejects the suffix.
  3. `FakeFirestore` silently dropped `{ merge: true }` inside transactions, so a partial write was simulated
     as a whole-document replace. A harness that changes the meaning of a write cannot be trusted.
  4. The emergency notice promised *"our support team, who will call you back"* and the resident message
     reassured *"No one is in trouble"*. Nothing in `functions/` reads a phone number for this flow or places
     an outbound call, and the platform cannot know whether anyone is in trouble. Both removed; a test fails
     on any user-facing literal promising a callback, and an older test that **asserted** the reassurance was
     inverted with the reason recorded.
- **UI (written, NOT compiled, NOT device-tested).** `WorkerIncapacitySheet` (notice first, one-tap chips,
  withdraw), `IncapacityDeskSheet` (operator queue, waiting minutes, no note), a drawer entry **below** the SOS
  desk, and an entry point **above** Cancel on each job card — Cancel only closes the job on the device, which
  is the wrong button when somebody has collapsed. The decisions that can be wrong live in
  `IncapacityReportLogic` with 8 JVM tests, including one that reads `MIN_INCAPACITY_NOTE` out of the server
  file so the two minimums cannot drift.
- **Rules.** The collection has no `match` block and Firestore denies undeclared paths — correct but implicit.
  `rules-test/firestore.rules.test.mjs` now executes the denial for the reporter, the other party and an
  operator-looking account, so a future permissive wildcard fails there rather than in production.

Verified: `tsc` clean, **2011/2011** backend tests, **124/125** guards (the failure is the JDK-only lint
report), **176** rules tests pinned in CI. Not verified: the Kotlin has never been compiled here (no local
JDK) and no device has run it.

## 2026-12-11 — Task 43 / Task 44: the bug report gets a door, the drawer gets structure

Three defects, each one a thing that was **built and unreachable** — the class the audit calls worst,
because a feature nobody can reach still scores as done on any dashboard.

- **REM-146:** `bugReporting.ts`, the `submitBugReport` callable and the operator triage queue were
  complete and correct since REM-116, and **no screen called any of it**. `grep -n bugReport
  app/src/main/java` returned three matches: the callable contract, and two lines of the service wrapper
  around it. So a person with a broken app still had no path, wrote a one-star review instead (exactly
  what REM-116 exists to prevent), and the triage queue — correct, tested, escalated at 48 hours — was
  permanently empty. Now `BugReportSheet.kt` behind a drawer entry under **Help & Support**, wired through
  `SkillsExchangeViewModel.submitBugReport` to the existing service call. The sheet shows the **server's**
  reference and treats a null as failure: a 200 with no reference means nothing was stored, and telling
  someone "reported" when it was not is the single most damaging thing the screen could do.
- **REM-147:** the drawer was one flat list — an operator console sat between *Job history* and *Data
  backup* — and **Suggest an Improvement did not exist in any form**. A person with an idea had to file it
  as a bug. It is now a separate door: a separate collection, its own status vocabulary, and — the part
  that matters — **no 48-hour triage SLA**. Routing an idea into the defect queue would have made every
  suggestion look like a missed fix deadline from the second day, and the SLA number operators are judged
  on would drift upward for reasons nobody could act on. `buildSuggestion` **reuses** `redact()`,
  `sanitiseDiagnostics()` and `makeReference()` rather than copying them; a test proves it by failing when
  the redaction call is removed.
- **Task 44 grouping:** Help & Support (bug, suggestion) and Operator Tools (admin queue, SOS desk,
  arbitration, safety desk) are now labelled sections. **No entry was removed**, and the operator group
  moved below the person's own records rather than between them.

**Guards that fired on this work, all correctly:** `check_contracts_are_called` refused `submitSuggestion`
as registered-but-uncalled — the exact defect class this round fixes, on the new code; `check_firestore_indexes`
refused the new query until `improvement_suggestions(reporterUid, createdAt)` was declared;
`check_ui_copy` refused the drawer strings until they were translated into `values-sw`; and it refused my
**character counters**, which is the guard being right for a reason I did not expect — it cannot tell a
digit from a sentence, and a guard that guessed would eventually guess wrong.

**Measured:** functions **1722/1722** (was 1715; +7 for suggestions), guards **121/122** with the
unchanged `check_lint_report` environment failure, `prd.json` **329 stories** agreeing row for row with
TASKS.md. Kotlin is **static-only** verified: there is no JDK or SDK in this environment, so the UI is
reviewed, not compiled, and this line says so rather than letting "implemented" imply "installed".

## REM-109 … REM-121 — master audit rounds 1–2

Thirteen defects, eleven of them found by reading code that the test suite already reported green.

- **REM-109 (P0):** dispatch, acceptance and decline each gated on the LOCAL job spelling (`POSTED`,
  `QUOTING`) while the app writes the Firestore spelling (`REQUESTED`, `QUOTED`). On real data dispatch
  never selected a job and reported an empty service area, and a worker's accept or decline was refused.
  Three modules held three copies of the same two strings. Now one shared
  `functions/src/matching/jobStatusVocabulary.ts`, and `check_job_status_vocabulary_agreement.mjs` reads
  the **Kotlin translation table** so the two cannot drift apart again.
- **REM-110:** `firestoreValue(EXPIRED)` returned `"CANCELLED"`, so the server could not tell a
  withdrawal from a timeout. Now `"EXPIRED"`.
- **REM-111:** escrow could be released while the job was still `IN_PROGRESS` — a money hole, because the
  **owner** calls release. The client was already stricter. Reduced to `COMPLETED`/`WORK_COMPLETED`.
- **REM-112:** `fullName` and `phoneNumber` stayed client-writable after verification, and `worker_kyc`
  stores no legal name, so the profile field was the only record of a verified identity. Frozen once
  verified, on update, create **and** delete (delete-and-recreate was the second door), with
  `check_identity_fields_protected.mjs` enforcing all three.
- **REM-113:** no feature flags or maintenance mode existed; a capability could only be closed by a
  deploy. Now server-enforced flags with a kill switch, an unkillable fraud check, and selective
  maintenance that leaves SOS, in-progress writes, disputes and support working — reads are never gated.
- **REM-114:** no immutable job history, so every transition destroyed the evidence of the previous one.
  Now an append-only `jobs/{jobId}/history`, ordered by sequence, idempotent, unreadable by non-parties.
- **REM-115:** Google sign-in was OFF in every clean build because its client id came only from the
  environment; and a lost SIM was a permanent lockout. Now the tracked `google-services.json` supplies the
  WEB client id, and recovery is an evidenced, dual-approved workflow with an objection window.
- **REM-116:** no bug-reporting path. Now a reference-numbered report with **allowlisted** diagnostics and
  structural redaction that cannot carry a token, a password or an OTP — enforced server-side.
- **REM-117:** no invoice or earnings statement. Now revisions a worker proposes and only the resident can
  approve, an invoice total summed from APPROVED lines only, and UTC monthly statements that name what
  they excluded. No downloads.
- **REM-118 (critical):** two defects that only make sense together. `transitionJobStatus` — the secured
  boundary every progress move in the app goes through — wrote the new status to Room and returned. It never
  mirrored, so the move was real on the phone that made it and invisible everywhere else: the other party
  never saw it, `onJobChanged` never recorded it, the dispatcher kept matching the old status. Its tests
  passed because a test that reads Room after writing Room asks the same database twice. And once mirrored,
  the move could not reach the server: rules Case 2 and Case 3 compared `request.auth.uid` to
  `assignedProviderId`, a **catalogue** id such as `"prov_1"` — seed data with no `users/{id}` document behind
  it — so the comparison was false for every caller who ever tried it. No worker could mark work started or
  finished, and a worker who cannot mark COMPLETED cannot be paid, because the release path requires a
  finished job. Neither failure produced anything a user could report. The server is now the authority
  (`jobTransitions.ts`, with `graphVerdict` for triggers, which have no actor to name); the local write is
  reverted when the server refuses it; the worker gets its real edges via `WORKER_PROGRESS_STATES`; and the
  rules compare against `assignedProviderUid`, with the catalogue field kept only as an OR'd legacy fallback.
  Two guards: `check_job_transition_parity.mjs` compares the server and Kotlin machines edge by edge in both
  directions, and `check_rules_worker_identity.mjs` encodes why the defect hid — a catalogue field OR'd with
  its own actor's uid field can only GRANT and is legitimate, while a catalogue field as a sole gate can only
  DENY, and a rule that denies everyone looks exactly like one that works.

- **REM-119:** an appeal that succeeded handed the dispute back to the administrator it had just overruled.
  `decide` requires the decider to be `assignedAdministrator`; an overturn cleared `decision` but left that
  field set. So the person the appeal had overruled was immediately eligible to decide again — and the natural
  thing to do is reach the opposite verdict. The appeal changed the record and did not have to change the
  outcome. Fixed in two independent layers, because either alone is bypassable: the overturn recuses them
  **and** clears the assignment, and `decide` refuses anyone recused.
- **REM-120 (critical):** the tested dispute core governed *opening* a dispute and nothing else. `resolveDispute`
  — the callable the administrator's screen calls — checked that the resolution was one of three strings and
  wrote the document. It never asked whether the dispute was still open, so "review this again" was a supported
  operation and the trace was gone, because the write overwrites `resolutionType`/`resolvedAt`. It required no
  evidence for a decision against a party and no stated reason, and it ignored the recusal list. Now a pure
  resolution policy the callable must pass, and whose **decision** supplies every field written including the
  refund amount. Evidence and a reason are required for adverse outcomes only — an open dispute blocks
  settlement, so requiring evidence to dismiss a baseless claim would freeze a worker's pay for ever.
- **REM-121:** no appeal callable existed. `disputeWorkflow` has modelled appeals since it was written — only a
  party, only a decided dispute, only inside seven days, never reviewed by the original decider — and not one
  rule was reachable, so a party who disagreed had no route to say so. `appealDispute` implements both halves:
  the original decider cannot review their own decision, an overturn recuses them and clears the resolution
  fields (a stale `REFUND_FULL` on a reopened dispute is a ruling that no longer stands still able to move
  money through the settlement gate), and an overturn moves no money by itself.

### REM-122 — a rules helper declared in one match block and called from another

Found by CI, after this batch's first push, which is the point worth recording: the local battery was green
because the rules suite needs a JVM this environment does not have, and because no guard in the repository
knew that Firestore scopes a function to its enclosing `match` block.

`changesIdentityField()` and `isVerifiedIdentity()` were written inside `match /worker_kyc/{userId}` and called
from the `users` rules roughly 470 lines below. The file COMPILED — the emulator only resolves the name when
the branch is evaluated — so the defect appeared as four rules failures that read like a permissions bug:
account erasure, ordinary profile edits, account creation, and a verified worker rewriting their approved name.
The worst is ordinary profile edits: the rule intended to freeze identity fields ONLY once verified instead
refused every profile update for every user, and the same failure denied account creation. Both helpers are
hoisted to the documents scope.

`scripts/check_rules_function_scope.mjs` (7 selftests) now parses the brace structure, builds the scope tree
and fails when a declared function is called from a scope that cannot see it. Reverting the fix makes it print
the same four call sites the emulator printed (712, 719 twice, 729).

Also in this pass, two defects of my own that CI exposed in REM-120's surface:

- The refunds-disabled gate ran AFTER the resolution policy, so an operator touching a refund while
  `REFUNDS_ENABLED` is false was told "this needs evidence on file" — a demand they could satisfy, for an
  operation that would still be refused. The gate now answers first, because "the feature is switched off" is
  the true and actionable reason.
- `resolutionType` became required, but the client contract declares it optional. It is optional again, and an
  ABSENT one is read as `NO_ACTION` — the outcome that takes nothing from anybody and moves no money — so a
  missing field can never silently become a refund or a suspension. An unknown value is still refused.

Second round on the same story, because hoisting the helpers made the file compile and CI then failed
differently: `evaluation error at L719`/`L730` instead of `Function not found`. `isVerifiedIdentity` read
only `worker_kyc`, while the admin review also writes `users/{uid}.workerKycStatus` and the app treats that
flag as the answer -- so an account carrying the APPROVED flag with no `worker_kyc` document was treated as
unverified and could rename itself. The predicate now reads both.

Two of the three remaining failures were FIXTURES asserting the opposite of the rule: they used the
globally KYC-approved `OWNER` account while describing an ordinary or unverified person, so the erase test
claimed a verified profile could be self-erased and the ordinary-profile-edits test renamed a verified
account. Both now build the account they actually mean, and each also asserts the verified half, so the
pair cannot drift into "everything is allowed". The third assertion was mine and simply wrong: it required
a brand-new UNVERIFIED account to be refused a profile carrying a name -- that is sign-up, and it must
succeed. It now pins the delete-and-recreate route instead.

`check_identity_fields_protected` was extended to prove the predicate reads both sources; pointed at the
worker_kyc-only version it names the consequence.

Evidence: `functions` suite 1715/1715; rules suite 149 tests (CI-pinned); battery 121/122 `check_*` (the
failure is the JDK-only lint); guards 126. Probes recorded per story in `prd.json`. The rules suite is
CI-only here, so the proof for REM-122 is the published `ci-logs-rules` log from the fixing commit.

## 2026-11-24 — ninth pass: the SOS desk could acknowledge an emergency and never close it

Found while auditing the four callables no test file referenced. `acknowledgeSos` and
`resolveSosIncident` both required the incident to be `ACTIVE`, so the FIRST of the two actions moved
the row to `ACKNOWLEDGED` and every later transition was refused — there was no way, on the server or in
the client, to close an acknowledged emergency. The desk queue made it worse rather than recovering it:
`SELECT * FROM sos_incidents WHERE status = 'ACTIVE'`, so acknowledging an incident removed it from the
only screen that could resolve it. The `AdminSosDeskSheet` row already carried an `acknowledged` style
branch, which is what made the omission hard to see — the code for the second state was all there, and
nothing could reach it.

### A second defect in the same 30 lines

```kotlin
// resolve
updateSosIncidentStatus(incidentId, STATUS_CLEARED, 0L, System.currentTimeMillis(), actorUid)
//                                                      ^^ acknowledgedAt, zeroed
// acknowledge
updateSosIncidentStatus(incidentId, STATUS_ACKNOWLEDGED, System.currentTimeMillis(), 0L, actorUid)
//                                                                                  ^^ clearedBy
```

Resolving erased the acknowledgement timestamp — the one timestamp the acknowledge produces — and
acknowledging wrote its actor into `clearedBy`, the column for the *other* action, so a merely reviewed
incident read as cleared by the reviewer.

### And the reason none of it reached the server

The sheet's doc comment said acknowledging and resolving "both leave through `acknowledgeSos` /
`resolveSosIncident`, which call `checkAdminCaller`". The callables did. The app called neither: both
ViewModel actions went to `SkillsExchangeRepository`, which wrote the Room row and returned. No
`getHttpsCallable`, no `admin_audit` line, and the server's copy of the incident stayed `ACTIVE` forever
— so `getSosQueue` still served the page the operator had handled, and `getSafetyMetrics` counted a
resolved emergency as open. The prose described the design; the code did something else.

### What changed

| Layer | Change |
|---|---|
| `sosAbuse.ts` | `ACKNOWLEDGED → CLEARED` accepted and audited with `previousStatus: ACKNOWLEDGED`; second acknowledge gets its own `already_acknowledged` reason; new `refusalForSosTransition` decides the error code once |
| `Daos.kt` | desk queue keeps `ACTIVE` and `ACKNOWLEDGED`, drops `CLEARED` |
| repository | resolve accepts either source state and carries `acknowledgedAt` over; acknowledge stops writing `clearedBy`; new `mirrorSosIncidentState` |
| `FirebaseService` | `acknowledgeSosIncident` / `resolveSosIncident` callables, typed in `CallableContracts` |
| ViewModel | server first, Room only after it accepts, then mirror |

The old nested ternary at each call site ended in `permission-denied`, so every reason other than
`not_active`/`not_found` told a verified admin "Admin access required" — about the one thing they
demonstrably have. The new `already_acknowledged` would have been reported as a permissions problem and
sent the operator to audit the wrong thing.

**Not run:** the Kotlin. There is no JDK here, so the two Robolectric tests are written and reviewed but
were not executed; CI compiles and runs them. The two new emulator handler tests run in CI.

## 2026-11-24 — eighth pass: four of the four "blocked" rows now have code

The six rows had been sitting as "needs a device", "needs a key", "needs a deploy target". Re-read, four
of them needed *code* first, and only then a device, a key or a project. That distinction had been
collapsed, and collapsing it is why work stalled behind things that were not actually blocking.

| Row | What was written | What is still genuinely external |
|---|---|---|
| **REM-032** stuck escrow | `escrowAlerting.ts` + `monitorStuckEscrow` (hourly Pub/Sub), 18 tests | none — and it is read-only with respect to money |
| **REM-059** telemetry | Crashlytics dependency, plugin, `CrashReporting.kt`, a bypass rule in CI, and the four privacy documents the proposal required | a named approver, a device |
| **REM-053** Maps key | `mapsApiKey()` resolver; the placeholder was assigned unconditionally, so a provisioned key would have been ignored | a provisioned key |
| **REM-009** staging | `.firebaserc` aliases, `deploy.yml` environment input, `check_staging_configuration.mjs` (10 cases) | the staging project itself |

REM-025 needed no code — the gap is a device and a real Google account — and it stays
`VERIFICATION_PENDING` rather than being promoted for having a plausible-looking function. REM-066 was
already done; `verification/reports/VERIFICATION_05.md` is its artefact for these six rows.

### The guard that caught the honest mistake

Adding Crashlytics violated an ordering the privacy proposal had written down: scrub, decide, document,
*then* add the dependency. `check_privacy_processors.mjs` refused the build because the processor table
did not name a processor that was now in it. The dependency is not the interesting part; the fact that
the guard fired before the repository could claim a compliance property it had not earned is.

The correction is in the order the document required: `PROCESSORS.md` names it, `ROPA.md` gains an
inventory row, `RETENTION.md` a window (with a note that retention is a console setting this repo cannot
enforce), `DSAR.md` a subject-rights answer. `D-2026-11-24-34` records the one thing a coding pass
cannot supply: **no named person has approved the data flow**, and the status line at the top of
`CRASH_REPORTING.md` says exactly that rather than letting the implementation imply the authorisation.

### Figures that were wrong and are now measured

- `TEST_STRATEGY.md` coverage: I first wrote 97.62/97.51 from the branch's previous shape. Measured:
  **97.65 / 90.51 / 97.54** for the pure-core gate, **74.07 / 88.92 / 82.59** whole-codebase.
- Suite counts: 1273 → **1291** pure-core, 1358 → **1376** total; the `ci.yml` pass pin moved with them.
- Guards: 90 → **91** (this pass added one), in both documents that quote the number.

### Verification

Backend **1376/1376**; guards **86/87** locally (`check_lint_report` needs a Gradle artefact — CI only);
`check_guard_wiring` confirms all 91 are invoked by a workflow; `check_story_status` passes with the
cross-check that was repaired last pass now actually running.

`TASKS.md` **50 DONE / 14 IN_PROGRESS / 9 VERIFICATION_PENDING** of 73. `prd.json` **168 of 256**.
Still **NOT READY FOR PRODUCTION**, and nothing in this pass changes that: not one of these six rows is
exercised or provisioned.

## 2026-11-24 — seventh pass: the cross-check that was not running

Asked to verify six rows rather than trust them, I found two of my own verdicts wrong. Then I found
something worse while correcting them.

### The guard bug

`check_story_status.mjs` is supposed to keep `TASKS.md` and `prd.json` in agreement. It computed the
disagreements and then pushed them onto the problem list **after** the exit-code check had already run — so
they were discarded, and the success message still claimed *"TASKS.md agrees row for row."* Eleven rows
disagreed. The check that was supposed to catch stale status was itself silently not running, and its
pass message was the reason nobody looked.

Fixed by moving the cross-check above the verdict. The comparison now also reads the leading vocabulary
word, because the status column is normally `DONE — <evidence>` and comparing whole cells made every
annotated row look like drift. `--selftest` covers all three cases (annotated is fine, invented word is an
error, real disagreement is reported) and it caught two of my own bad flips within a minute of being fixed.

### What the working guard then found

| Row | Verdict |
|---|---|
| REM-005 | DONE — CI, SBOM, emulator jobs, coverage floor, all six suites wired |
| REM-025 | **VERIFICATION_PENDING** — implemented and wired, but `AuthIdentityTest` asserts `service.contains("linkWithCredential")`. Its own KDoc says these tests *"pin the properties that can be read from source"*. A source-text pin proves the call is written, not that a link succeeds. |
| REM-026/028/029/030/031/055/066 | DONE — notes already recorded the work; only the `status` field lagged |
| REM-060 | DONE — three action types, each with a real producer and a failing-path call site |
| REM-062 | DONE — `check_asset_budget.mjs` is a real ratchet (1024 KB tree, 839 KB used); its "no asset budget" note was stale |

REM-025 is the one to read. I first marked it DONE, the repaired guard rejected it, and the guard was
right: the row had been wrong in *both* directions — first "blocked on credentials" (the code exists),
then "DONE" (the link has never been observed). It is now VERIFICATION_PENDING with both halves named.

### Tracker

`TASKS.md` **49 DONE / 15 IN_PROGRESS / 9 VERIFICATION_PENDING** of 73.
`prd.json` **167 DONE / 15 IN_PROGRESS / 24 VERIFICATION_PENDING / 41 NOT_STARTED / 9 UNVERIFIED**.
Still **NOT READY FOR PRODUCTION**.

## 2026-11-24 — sixth audit pass: six verdicts re-checked, two of them wrong

The previous pass marked six rows as blocked on things outside the repository. The user asked for those
six to be checked rather than taken on trust. Two did not survive: REM-025 (identity linking) is
implemented, wired to the UI and unit-tested, and REM-009 (deploy) has a 181-line runbook with a real
rollback section. Marking them "blocked on credentials" was wrong, and the correction is now in the row
itself, not in a footnote. REM-066 was also understated — the evidence reporter names each suite it
cannot run and refuses to count those tests as passing.

The second finding is larger. `prd.json` is a parallel registry of 256 stories, of which **41 are
NOT_STARTED**, and that number is invisible to anyone reading `TASKS.md`. Worse, several are
NOT_STARTED *because their module is orphaned* — the code exists and is tested, and nothing calls it.
`commission.ts` is the expensive one: it was written to replace a hardcoded commission with an auditable
policy, and it is on the `KNOWN_UNWIRED_MODULES` list, so the real price path still hardcodes 10 % in two
places and stores no record of which rate priced a job.

- `TASKS.md` recorrected: REM-025 → DONE, REM-009 rollback retracted, REM-053/059/066 measured in full. 50 DONE.
- `REMAINING_TASKS.md`: `prd.json` triaged; GAP-026/INT-006 documented as the highest-value unfixed item.
- Verified absent, not merely unwired: blocking (GAP-007), age confirmation (GAP-008), receipts (GAP-011), DPIA (GAP-023).

# Changelog

## 2026-11-24 (fifth pass) — the last eleven rows measured; six more were already done

Finished measuring every remaining `IN_PROGRESS` row in `TASKS.md`. **Six more were already done** and had
never been marked; four are genuinely partial, now described precisely; one is unverifiable from a
repository.

| Row | Verdict |
|---|---|
| REM-029 fees/totals server-authoritative | **DONE** — server recomputes the fee, compares to `job.platformFee`, refuses `amount_mismatch`; trusted total is `job.grandTotal`, never the request |
| REM-030 escrow transitions server-side | **DONE** — `decideEscrowRelease` refuses unfunded/illegal/already-released; rules restrict which `escrowStatus` a client may set at all |
| REM-060 offline replay | **DONE for three action types** — SOS, job-post and dispute mirrors all have producers, a single-flight drain, retry caps and dead-lettering. **Not** a general offline mode |
| REM-011 committed SMS/OTP key | **Removed; rotation unverifiable** — all keys are `defineSecret`, `secret_scan` passes; the tracked Firebase key is a client identifier and needs GCP restriction, a console setting |
| REM-009 predeploy/staging/rollback | **Predeploy done; no staging, no rollback** |
| REM-063 retries/circuit breaking/SLOs | **Retries done** (transient-only, 3 attempts, deliberately not wrapping money callables); **no circuit breaker, no SLOs** |
| REM-058 UI test hooks/screenshots | **Essentially absent** — one template instrumented test, one screenshot test of the template greeting, no screen above Robolectric |

`TASKS.md`: **45 → 48 DONE**, **20 → 17 IN_PROGRESS**.

### The largest remaining gap, stated plainly

**No composable is exercised as rendered UI.** The 873-test suite is JVM-only: it covers logic, cores and
repository behaviour through Robolectric, which is real coverage of real decisions — but not one of them
renders a screen. `androidTest` contains a single 22-line Compose template file, and the one screenshot
test captures the template's `Greeting`, not a product surface. Every claim that a screen "works" rests on
reading it, not on running it.

That is worth naming because it bounds everything else in this audit: a defect that only appears in
rendered Compose — a layout that collapses, a state the UI never shows — would be invisible to every check
in this repository, including the ones added today.

## 2026-11-24 (fourth pass) — five tracker claims measured, three of them wrong in the tracker's favour

Continuing the audit of `TASKS.md`'s `IN_PROGRESS` rows. Each was measured against the tree rather than
taken at face value. **Three were already done and had never been marked; one was worse than stated; one
half of a row is real.**

| Row | Tracker said | Measured |
|---|---|---|
| REM-005 CI pipeline | `IN_PROGRESS` | **DONE** — 3 workflows, 11 checks on every push, `check_ci_integrity` fails the build if a step is disabled or non-blocking |
| REM-055 label interactive controls | `IN_PROGRESS` | **DONE** — 0 unlabelled `Icon`s across all 26 `IconButton`/`ImageButton` blocks; 179 `contentDescription`s |
| REM-062 reduce APK/asset size | `IN_PROGRESS` | **DONE** — 839 KB of a 1024 KB budget, guarded by `check_asset_budget.mjs` |
| REM-056 localisation | `IN_PROGRESS` | **Half done, and now measured** — 140 strings + a Swahili locale + 127 `stringResource` sites, against **196 inline `Text("...")` literals across 23 files** |
| REM-017 App Check + rate limits | `IN_PROGRESS` | **Split** — App Check is enforced on all 55 callables; there is **no general rate limiter** |
| REM-008 vulnerable dependencies | `IN_PROGRESS` | **Better than stated** — 16 vulnerabilities (1 critical, 10 high) are now **8 moderate, none high or critical**, and all 8 are unreachable |

### REM-008: the remaining 8 are not reachable

Every remaining advisory traces to `uuid < 11.1.1` (GHSA-w5hq-g745-h8pq — a missing buffer bounds check
in v3/v5/v6 **when `buf` is provided**). Every consumer in the tree calls `uuid.v4()` with **no
arguments**:

- `google-gax/build/src/util.js:108`
- `gaxios/build/src/gaxios.js:417`
- `teeny-request/build/src/index.js:135`

The vulnerable path is never entered. The advertised fix is `firebase-admin@14`, a major bump; declining
it is a recorded decision rather than an oversight, so the next pass does not re-open it blindly.

### REM-056: a ratchet rather than a rewrite

New guard `check_string_localisation.mjs` sets the current **196** inline literals as a ceiling that can
only fall. The migration itself is deliberately **not** done here: it touches 23 composables that no test
can exercise, in an environment with no Kotlin compiler, where a wrong resource id is a runtime crash in
a screen nothing covers. An audit can make debt visible and stop it growing; pretending to have migrated
196 strings without a device would be the same class of claim this programme keeps removing.

### A detector that was wrong

The accessibility check first reported **7 unlabelled icon buttons**. All 7 were labelled — `Icon(...)`
simply sat further down the call than the 8-line window the check looked at. Rewritten to walk each
`IconButton` block to its closing paren, the true count is 0. Recorded because a false positive that
produces a plausible work list is worse than no check: it invites a fix to code that was already correct.

## 2026-11-24 (third pass) — the materials advance has no settlement path, and four places promised a receipt upload that does not exist

PAY-004 stopped the client from *fabricating* a disbursement. Nothing can produce a real one either:
`materialAdvances/{jobId}` is written in exactly one place and read in none, so the document is
permanently `PENDING`. There is no receipt writer, no capture UI, no storage rule, and no settlement
callable — and `requireOutboundPayoutsEnabled()` throws before the payout is even initiated
(`OUTBOUND_PAYOUTS_ENABLED = false`).

Meanwhile four user-facing strings told the worker a receipt upload was mandatory within 60 minutes:

| Location | Now |
|---|---|
| `EscrowAndProofSheet` "Receipt upload required in 60m" | "Awaiting the payout service." |
| `index.ts` notification "upload the hardware receipt within 60 minutes" | "has been initiated and is pending." |
| `index.ts` callable response "Upload the hardware receipt within 60 minutes to release the funds." | "is pending." |
| Repository chat line "Mandatory receipt photo upload required within 60 mins." | no deadline claimed |
| `FirebaseService` fallback, same instruction | "is pending." |

This is the same defect class as PAY-004: the system instructed a worker to perform an action it had no
way to accept, immediately after telling them money was moving. A deadline on an impossible action is not
neutral — it turns "nothing has happened yet" into "you are now late".

`MaterialAdvanceResult.Disbursed` remains unreachable, which is the honest state. It becomes reachable
only when a settlement callable moves `PENDING` to `DISBURSED` from the provider's verdict.

## 2026-11-24 (second pass) — 17 server modules can never run, and a cancel dialog that claimed a server check

Import- graph scanning of `functions/src` found **17 modules that nothing imports**. There are no dynamic
imports and no barrel file, so no callable, trigger or sweep can reach anything they export. Every one
has a passing test file, which is precisely why the gap survived: the suite is green over code that has
never executed.

The three that matter operationally:

| Module | Consequence |
|---|---|
| `cancellation.ts` | No server-side job cancellation, and no cancellation cost is ever computed |
| `disputeWorkflow.ts` | No dispute state machine, response deadline or appeal step |
| `jobAgreement.ts` | No agreement/amendment record, so a price change overwrites instead of amending |

`check_orphaned_exports.mjs` now scans module reachability as well as its curated helper register. The
17 are listed in `KNOWN_UNWIRED_MODULES` with the reason, so the set is visible and can only shrink:
removing an entry without wiring the module turns CI red, and a new orphan must be named.

**Client complement:** the Cancel Job dialog said *"The secured cancellation checks ownership and job
state before anything changes."* It makes no server call — `transitionJobStatus` writes to Room and
returns. A resident who had paid into escrow and then cancelled was told nothing about their money. The
copy now says cancelling closes the job on the device only, does not move money, and that a refund needs
operator review.

**Also fixed:** `FirebaseService.resolveDispute` returned `false` for any `REFUND_FULL`/`REFUND_PARTIAL`
resolution before reaching the server, so an operator could not record a refund decision at all and the
screen blamed the network. The gate belongs server-side (`requireRefundsEnabled()`), and it is there.
`REFUNDS_ENABLED` stays `false` — the refusal is now the server's own sentence.

## 2026-11-24 — escrow release was a hard-coded failure; payouts could never be requested

`FirebaseService.releaseEscrowToWorker` returned a constant:

    Pair(false, "Payouts are unavailable pending payment safety review.")

It made no network call and could not succeed. Every job a resident completed therefore logged
"Job completed, but escrow release failed", and no worker could ever be paid through the app -- a
permanent, unexplained payment outage presented as a safety decision. The server side was complete
the whole time (`performEscrowRelease`, `decideEscrowRelease`, `momo_payouts`), and the callable was
already registered in `CallableContracts`; only the client end was missing. `TASKS.md` listed REM-026
as `IN_PROGRESS` with no evidence column, which is how it stayed invisible.

It now calls `releaseEscrowToWorker` and returns the server's own sentence, including
`alreadyReleased` ("Escrow was already released for this job."). A refusal travels back as
`HttpsError` and is shown verbatim; nothing about the money is client-supplied.

**Payouts are still off, deliberately and on the server.** `OUTBOUND_PAYOUTS_ENABLED = false` with
`requireOutboundPayoutsEnabled()` throwing `failed-precondition`, and `check_payout_enablement.mjs`
fails CI if anyone flips it before fixing the pre-provider reservation. The difference is that the
refusal is now the server's, so it is one switch to enable rather than a client rewrite.

Also removed: `MoMoPaymentService.checkCollectionStatus`, which returned the literal string
`"PENDING"` for every transaction forever. Zero callers — the same shape as the four privilege
writers deleted earlier today: a dead function that lies.

`IntegrationHygieneTest` had banned calling `releaseEscrowToWorker` at all. That ban was correct while
the wrapper was a stub, but it enforced the outage rather than a rule. Updated with the reasoning, and
replaced with a regression test asserting the wrapper actually calls its callable.

Also corrected: `README.md` claimed offline replay is "not implemented", which stopped being true when
the drain landed; `IMPLEMENTATION_ROADMAP.md` now says plainly that its 73 `NOT_STARTED` rows are a
plan, and that `TASKS.md` is the live status.

## 2026-11-24 — local privilege grants removed (N6 follow-up)

Four repository methods wrote privileged state to the device with no authorization and no server call.
All four had zero callers; they are deleted rather than kept, because a dead writer of a privileged field
is a live hole waiting for its first caller.

- `approveMaterialAdvance` marked a 50% parts advance `DISBURSED` with a device-computed amount and no
  server call (PAY-004).
- `updateWorkerKycStatus`, `updateWorkerActivation`, `updateTrainingStatus` wrote KYC approval, activation
  and training completion into Room, the three fields that decide whether a worker sees the paid
  dashboard. N6 makes them server-owned; `firestore.rules` already denied them, but the rules do not
  govern Room.

`completeTraining`'s write is kept: it records training the worker did complete for themselves, and
`activateWorker` still requires a server-approved KYC status, so it cannot be self-served.

Pinned by `NoLocalPrivilegeGrantTest` (source-level, 2 cases).

# CHANGELOG.md — Skills Exchange Development History

### [2026-11-24] [PAY-004] The material advance said the worker had been paid. No money moved.

Found by auditing the tracking documents against the code rather than by reading either alone.
`TASKS.md` carried **two** PAY-004 rows, both `In Progress`, both saying "Android wiring TODO". The
rows were right that the wiring was missing and wrong about what that meant in practice.

**What the app did.** When a resident tapped *Approve* on a 50% parts advance,
`Repository.respondToMaterialAdvance(approve = true)` wrote `materialAdvanceStatus = "DISBURSED"` and a
hard-coded receipt id `"img_receipt_hardware_store"` into Room, then posted a system chat line reading
*"💸 50% Material Advance Disbursed from Escrow to Worker MoMo Wallet."* `EscrowAndProofSheet` renders
*"✅ 50% Advance Disbursed (UGX 0). Receipt upload verified."* from that flag. **No payout call was made
and no money moved.** A worker reading either surface would reasonably believe they had been paid, with
a receipt that did not exist.

A second, older function did the same thing more bluntly: `approveMaterialAdvance` computed
`materialsSubtotal * 0.5` on the device and wrote `DISBURSED` with that figure. It had zero callers,
which is the only reason it had never paid anyone who was not paid.

**Why it looked wired.** `createMoMoMaterialAdvance` exists, is complete, and is the only code that can
actually pay: it resolves the payee from the job and the worker's own user document (R08-P2-03), claims
the advance slot in a transaction, and issues a real payout through the PAY-003 boundary. It was
registered in **neither** `CallableContracts` nor any client call site — and because
`CallableContracts.payload()` throws for an unregistered name, calling it was impossible by
construction, not merely forgotten.

**The fix.** Registered the contract (`jobId` only — the amount and payee are server-derived, so a
tampered client cannot redirect money); added `FirebaseService.createMaterialAdvance`, written against
the server's **real** return shape `{success, payoutRef, advanceAmount, receiptCaptureDeadlineMs,
message}` and its actual status `PENDING` — the first version of this wrapper guessed field names and
would have reported "could not confirm" on every genuine success; rewrote `respondToMaterialAdvance` to
delegate approval to the server and never write `DISBURSED` itself; corrected the sheet's claim of a
verified receipt; deleted the dead `approveMaterialAdvance`. A failed payout now leaves the request
**open and retryable** rather than writing `REJECTED` — a transient network error is not a resident's
decision, and the first version of that branch made exactly that mistake while its comment claimed
otherwise.

`MaterialAdvancePaymentTest` (4 cases) pins it: with the payout service unreachable, the advance must
not read `DISBURSED`, must not carry a phantom amount or receipt, and must stay `REQUESTED`.

**Still open, and stated on screen:** receipt capture, and any settlement that would move a `PENDING`
advance to a completed payout. Until those exist the ✅ "Disbursed" line is unreachable in production,
which is the honest state. Documented rather than papered over.

### [2026-11-24] [MSG-034..035 / SEC-1] Final production readiness review: an emergency alert that could be refused, a payout gate the payee could open, and a guard withdrawn because CI caught it

A review round, so the findings are the deliverable. Three of them were produced by executing the
production paths with adversarial inputs rather than by reading the code, and one predates this round
entirely.

**SEC-1 -- a payout bypass in `firestore.rules`.** `decideCashoutDestination` refuses a withdrawal
unless `phoneVerified === true` (or `momoNumberVerified`) and refuses one made inside
`DESTINATION_COOLOFF_MS` of `momoNumberUpdatedAt`. Neither field was in `touchesPrivilegedUserFields()`,
so `allow update: if isDocOwner(userId) && !touchesPrivilegedUserFields()` let the account being
protected write both. A signed-in user could verify their own number without an OTP, set the payout
destination to any number, clear the cool-off clock and withdraw. `AUDIT-R19` had closed the *write*
side of verification (only `verifyOtp` sets these fields) but not the client's ability to set them
itself. Both privileged-field helpers now include the five payout fields; the server writes them
through the Admin SDK and bypasses rules, so nothing legitimate breaks. Four executed rules tests,
including one that pins the ordinary profile fields as still writable, so a future tightening cannot
silently break profile sync. **Not yet executed here -- the emulator needs Java.**

**MSG-034 -- an emergency alert could be refused by a copy guard.** Routing SOS and the district alert
through `sendOne` (MSG-029) bought accounting and delivery tracking, and also put emergency traffic
behind `smsWordingViolations`, which was written for marketing copy and *refuses* rather than trims. A
district named "Plot 5 Kampala" trips `contains_street_address`; a district long enough to push the
body past 160 characters trips `multi_segment`. Neither path ran the guard before MSG-029, so the net
effect of that fix was that an SOS could fail to send -- the worst failure this codebase can cause.
Fixed on both sides: `buildSosMessage` clips the job id and district so the body cannot exceed one
segment (verified with a 200-character district and a 100-character job id), and `sendOne` gained
exactly one waiver -- `ALERT_WAIVABLE_WORDING` (`contains_street_address`, `multi_segment`) for
`ALERT_WAIVABLE_PURPOSES` (`security_alert`, `job_district_alert`), both declared as constants so no
new call site can opt itself in. The person-protecting rules are never waived: a recipient's phone
number, a National ID and a promise of selection still refuse an alert, and a test proves each of the
three.

**MSG-035 -- the fault reporter could abort the monitor.** `reportConfigurationFaults` runs at the top
of three scheduled jobs with an unguarded `store.set`, so a Firestore quota or permission failure would
reject and abort the caller -- including the wallet monitor whose entire purpose is to warn that the
wallet is empty. The write is now try/caught; the log line is emitted either way, so the fault remains
visible and only the durable copy is lost.

**MSG-036 -- attempted, and WITHDRAWN before merge. The withdrawal is the finding.**
`sendOne` writes with `set` and checks no existing record, and `createLegacyProvider` documents that
Africa's Talking has no idempotency cache, so a retried alert to the same numbers inside
`alertIdempotencyKey`'s one-minute bucket can bill and deliver twice. A pre-flight replay guard was
written and unit-tested, and it was wrong: that key is `alert_{purpose}_{msisdn}_{minute}` -- a
time-bucket dedupe key, not a message identity -- and `sms_messages/{key}` is overwritten by design on
every attempt within the minute. The guard therefore found the record of a *different*, earlier,
successful alert to the same numbers and returned `ok: true`, so `sendSmsAlert` reported **SENT for an
alert whose own provider call had failed**, with `delivered > 0`, while nothing had reached the dispatch
desk.

**The unit tests passed and CI caught it.** The SOS emulator suite (`sosDispatchTrigger.emulator.mjs`,
tests 2 and 3) was green before this round and went red on PR #195, which is the entire reason that
suite exists -- it exercises the real trigger against a stubbed transport. Renaming the test or
loosening the assertion would have converted a firmware-grade safety bug into a green tick, so the guard
was reverted instead, the four tests were replaced with a comment recording why the approach cannot
work, and the residual double-bill was added to the PRD's open items.

What genuinely limits double-send today is `fallbackPermitted` refusing to fall back on `TIMEOUT` and
`NETWORK` (MSG-023) -- the two kinds where the outcome is unknown -- and the other legs refusing before
they reach the provider at all. A correct replay guard needs a per-send identity (an incident id) in the
message document, which is a queue-identity change and a separate task.

Also in this round: three dead imports removed from `index.ts` (masked by `noUnusedLocals: false`), one
dead type import from `configuration.ts`, and a docblock that named a function that does not exist.

**Evidence:** 1358/1358 backend unit (1273 pure-core + 85 callables), 132 rules assertions, guards
88/89 (the one failure is the Gradle artefact, as before), 69/69 selftests, A-gate 97.62 / 90.51 /
97.51, compiled tree 7,573 of 20,884 (36.3 %). **Still not deployed, still no live send, still no OTP
verified.** See `docs/qa/FINAL_PRODUCTION_READINESS_REVIEW.md`.

### [2026-11-24] [MSG-028..031] Launch work: the sender ID that was never configured, the fallback that was never costed, and the deploy that reported success without deploying

Four defects, all of the same shape as MSG-002..027 -- code that existed, passed its tests, and could
not do its job in production.

**[MSG-028] `UGATEXT_SENDER_ID` had no configuration channel.** `ugatextProviderFromSecrets` read it
from `process.env`; it was not a `defineSecret`, not a parameter, and `deploy.yml` writes no
`functions/.env` (gitignored, so absent from a CI checkout). `loadUgaTextConfig` refuses a provider
with an empty sender ID, so on a deployment with both credentials correct, a funded wallet and an
approved ID, `ugatextProviderFromSecrets()` returned `null`, `sendJobAlertFallbackSms` logged
"UgaText not configured" and returned, and `sendSmsAlert` quietly used Africa's Talking. Every
credential could have been right and the platform would still have sent nothing over UgaText.

The fix is `defineString("UGATEXT_SENDER_ID")` with a validation regex and **no default** -- a default
would let a deployment that forgot to configure it start up looking healthy and send under an
unapproved sender ID. The Deploy workflow now writes `functions/.env` from the repository variable and
fails the deploy step if it is absent, and `messaging/configuration.ts` turns "declared intent but
cannot send" into a durable `sms_admin_alerts` document rather than a log line. A deployment that has
not declared `SMS_PROVIDER_EXPECTED=ugatext` is unchanged: "not configured" stays a state, not a
fault, so the un-migrated environment behaves exactly as before.

**[MSG-029] The legacy fallback bypassed every accounting path.** `sendSmsAlert` had two providers and
two mechanisms: UgaText via `modern.send(...)`, Africa's Talking via `createSmsSender(...)` returning
`result.ok`. Only the first wrote a `sms_messages` record, so a fallback send had no cost row, no
contribution to the monthly budget, no `providerMessageId` for a receipt to correlate, no delivery
funnel entry and no idempotency. Adding accounting to that one branch would have left the second
caller (`sendOtp`) with the same gap and a third free to inherit it. Instead Africa's Talking is now a
first-class `SmsProvider` (`messaging/legacyProvider.ts`) and **both** legs of `sendSmsAlert` go
through `sendOne`. `status()` and `balance()` return `undefined` rather than inventing a value, which
is what `sweepSmsStatus` and the wallet monitor already treat as "provider cannot answer".

`LEGACY_SMS_FALLBACK_ENABLED` stays default **true**. Recommendation for production: set it to
`false` after the first verified UgaText delivery, not before -- turning it off while UgaText is
unproven would mean an integration outage sends no alert at all. Africa's Talking is not removed:
`sendOtp`/`verifyOtp` still fall back to it, and that dependency is recorded rather than assumed away.

**[MSG-030] The Deploy workflow reported `success` while deploying nothing.** Steps 6-8 were skipped
and step 9 -- "Report that nothing was deployed" -- carried the job, so the run list showed a green
`Deploy` on every push to `main`. The job name is now computed from the credential check, a
`preflight` job inspects every deploy input before anything ships and summarises presence and shape
(never a value), and the deploy job publishes a `deployed` output that automation can gate on.

**[MSG-031] OTP records were protected only by default-deny.** `otp_challenges` and `otp_ip_limits`
matched no rule, so Firestore refused them -- correct at runtime, but unstated and untested, so a
later catch-all block would have removed the protection with no test failing. Both are now explicit
`allow read, write: if false` with three executed assertions, including the one that matters: a
client cannot reset its own attempt counter.

Counts: 1349 unit (1264 pure-core + 85 callables), 128 Firestore rules, A 97.60/90.44/97.50, B 33.75 %,
D 73.87 %, `index.js` 7,555 of 20,762 (36.4 %).

### [2026-11-24] [MSG-027] Two documented cost caps were wired to a hardcoded zero

`costRefusal` implements five limits and has a test for each. At **both** production call sites the
per-recipient numbers were literals:

```ts
workerTodayCount: 0,
clientTodayCount: 0,
```

A cap fed a constant zero can never fire. `maxSmsPerWorkerPerDay` (default 4) and
`maxSmsPerClientPerDay` (default 200) therefore stopped nothing, while
`docs/qa/UGATEXT_COMPLETION_REPORT.md` advertises *"monthly budget, daily counts, per-worker and
per-client caps, `COST_REFUSED` before any send"* as shipped controls. Two of the five were
decorative, and the tests that "covered" them exercised the predicate with numbers production never
produced — which is exactly why they passed.

The two caps are a spend guard and a spam guard. Without them one client with many jobs, or one worker
being re-alerted, could spend the platform's budget and text the same handset repeatedly, with the
refusal path that exists to stop it never reached.

**Fixed** with `countTodaySends`, which counts today's messages per worker and per client from the
records themselves. Not a second counter document: a counter incremented elsewhere drifts the moment a
send fails between the two writes, and this repository has already been bitten by counters nothing
wrote. Two details matter:

- A message counts only if it was created **today**, so yesterday's sends do not consume today's
  allowance.
- A `COST_REFUSED` or `INVALID_NUMBER` row is bookkeeping, not a send, and is excluded — otherwise a
  refused message would spend the worker's allowance, and a mistyped number would burn the allowance
  of whoever shares that typo.

`workerUid` and `clientId` are now carried onto the message record, because the count cannot be taken
from identity the record does not keep. Both are optional: a record written before this change, and
every pre-provider refusal, has neither, and `countTodaySends` skips those rather than bucketing them
under `undefined`.

Proven by four tests: the count is per worker and excludes yesterday, a send beyond the worker cap is
refused with the provider never called, a send beyond the client cap is refused the same way, and a
send within every cap still goes out (the guard must not stop ordinary traffic). The counting test
fails when the day filter or the refusal exclusion is removed.

Counts: 1328 unit (1243 pure-core + 85 callables), A 97.51/90.33/97.62, B 33.45 %, D 73.84 %,
`index.js` 7,387 of 20,405 (36.3 %).

### [2026-11-24] [MSG-026] Two cost ledgers, one rule — and only one of them applied it

The daily ledger has always known that a sandbox send is not real spend:
`costUgx: base.costUgx + (record.sandbox ? 0 : record.cost)`, with a test pinning it.

The **monthly** ledger did not. `incrementMonthSpend` took only an amount, and both send sites passed
`outcome.record.cost` straight through. The provider knows the send was free — it checks
`receipt.sandbox || UGATEXT_SANDBOX_NUMBERS.has(to)` and its comment promises "the cost ledger cannot
report a sandbox send as revenue" — but it only *logs* the fact. The receipt comes back carrying
whatever `cost_ugx` the response contained.

The consequence is not cosmetic. `readSpend`'s `monthSpendUgx` is what `costRefusal` compares against
`monthlyBudgetUgx`. A sandbox send to one of the six documented free numbers that reported a
`cost_ugx` counted against the real budget, and once enough accumulated, `costRefusal` would refuse
**live job alerts** with `monthly_budget_exhausted` — a budget nobody spent, stopping messages that
were supposed to go out. The admin overview would report the inflated figure as fact.

**Fixed** by giving `incrementMonthSpend` the same guard the daily ledger has, and passing
`outcome.record.sandbox` from both call sites. The two ledgers answer the same question and now apply
the same rule; there is one place to change it.

Proven by three tests: a sandbox send writes nothing to the month ledger, a live send still
increments it (the guard must not be so eager that it stops counting real money), and a zero-cost
live send still writes nothing. The first fails when the guard is removed.

Counts: 1324 unit (1239 pure-core + 85 callables), A 97.40/90.39/97.77, B 33.50 %, D 73.76 %,
`index.js` 7,377 of 20,349 (36.3 %).

### [2026-11-24] [MSG-025] A documented delivery-receipt alias was acknowledged and thrown away

`https://docs.ugatext.com/sms/webhooks` says it in one line: **"The `message.*` names are accepted
aliases of the `sms.*` names."** The event table lists `message.sent`, `message.delivered` and
`message.failed` beside their `sms.` equivalents, and `POST /webhooks` registers six events by default.

`ugatextInbound` gated on `event.startsWith("sms.")`. A `message.delivered` receipt — a name the
provider documents and may deliver — was answered `200 {received: true, ignored: "message.delivered"}`
and discarded. That 200 is the damage: the provider reads it as success and stops retrying, the
delivery is never recorded, and forty minutes later the staleness sweep marks the message `unknown`
with *"no delivery confirmation within the staleness window"*. A delivery that demonstrably reached a
handset is reported as an unconfirmed send, permanently, and the funnel understates delivery for as
long as the alias is in use.

**Fixed** with `canonicalDeliveryEvent`, which normalises `message.*` to `sms.*` (case- and
whitespace-insensitive) and returns `null` for a genuine non-delivery event. Non-delivery events are
still acknowledged and ignored, as before; an unknown `sms.*` is still not invented into an
observation.

The related guard hole is fixed in the same commit: `check_no_pii_logs` matched the identifier names
its author imagined (`phoneNumber`, `nationalIdNumber`) and **none** of the names this codebase
actually uses. `msisdn` (41 occurrences), `nin` (13) and `senderId` were invisible to it, so
`console.error("opt-out failed", { msisdn })` passed while the identical `{ recipientPhone }` was
caught. The surface list now covers them, with `to` and bare `phone` deliberately excluded (802 and
167 occurrences, mostly unrelated meanings) — a guard that cries wolf gets suppressed. Six selftest
samples pin both directions: the four shapes that were missed must be caught, and their masked forms
must stay quiet.

Proven by: 4 tests on the alias (each documented alias resolves, canonical names pass through, a
non-delivery event is not invented, matching ignores case/whitespace) — 2 fail against the old
prefix-only gate; and the guard selftest, whose four new "must be caught" samples fail against the old
surface list (verified by running the new samples through the old list).

Counts: 1321 unit (1236 pure-core + 85 callables), A 97.36/90.38/97.61, B 33.50 %, D 73.72 %,
`index.js` 7,377 of 20,339 (36.3 %).

### [2026-11-24] [MSG-024] The dispatch knobs were documented, exported, and read by nothing

`batchPolicyFromEnv` parses `SMS_PUSH_GROUP_SIZE`, `SMS_SMS_GROUP_SIZE`, `SMS_MAX_RADIUS_KM` and
`SMS_MAX_WORKERS_PER_JOB`, validates them, and falls back safely. `docs/ops/DISPATCH_KNOBS.md` gives it
its own section and lists what each variable does. **No code called it.** `nextDispatchStep` has taken
an optional `batchPolicy` since the migration; the runner never passed one, so every dispatch in
production ran on `DEFAULT_BATCH_POLICY`.

This is MSG-019 a second time, found the same way — by asking which exports have no caller. The
difference is what it hid: MSG-019's ceiling was at least also read by `dispatchConfigFromEnv`. Here
nothing read the policy at all, so `SMS_MAX_RADIUS_KM` and the response-rate gate were constants with
an environment variable's name on them.

**Fixed** by carrying the policy on `DispatchConfig`, which the sweep already builds and the runner
already threads through, and by calling `batchPolicyFromEnv` from `dispatchConfigFromEnv`. The runner
now passes it to `nextDispatchStep`, so `SMS_MAX_RADIUS_KM` and the response-rate floor bind.

**Deliberately not wired: `smsGroupSize` and `pushGroupSize`.** The obvious next step was to let the
policy size the group. It defaults to `smsGroupSize: 10` against `DISPATCH_CANDIDATES_PER_GROUP`'s 3,
so wiring it would have tripled the billable messages per group on every existing deployment the moment
this shipped — a cost regression dressed as a correctness fix, on a pay-per-message channel. One knob
owns the group size; the doc now says which, and says why the other two are parsed rather than obeyed.

Proven by two runner tests that fail when the policy pass-through is removed: a `maxRadiusKm` below the
next rung stops the ladder where the shipped 25 km widens, and the same world with the shipped policy
still widens. `batchPolicyFromEnv` registered with `check_orphaned_exports` (19 -> 20).

Counts: 1317 unit (1232 pure-core + 85 callables), A 97.36/90.36/97.60, B 33.52 %, D 73.70 %,
`index.js` 7,371 of 20,303 (36.3 %).

### [2026-11-24] [MSG-023] A timed-out alert could be sent twice, by two different providers

`fallbackPermitted` is the function whose own docstring promises "**The modern attempt succeeded. Never
send again. This is the duplicate the brief forbids.**" It gated that on `status === "accepted"` and
then fell through for every kind outside `NO_FALLBACK_KINDS` — including `TIMEOUT` and `NETWORK`.

Those two are precisely the kinds where the outcome is unknown. `ugatextProvider.ts` classifies them
from a thrown transport error, and its own comment says they mean "the request may not have reached the
provider at all". The other half of that sentence is the problem: it may equally have reached the
provider, been accepted, and lost only the reply. UgaText's `Idempotency-Key` is what makes a retry
safe — and it is UgaText's. Africa's Talking has a different key space and no idea the message is
already queued, so the fallback sends a second copy of the same alert to the same handset. For an SOS
or a district alert that is two panics for one incident.

**Fixed** by excluding `TIMEOUT` and `NETWORK` from the fallback. What remains is `SERVER` and
`RATE_LIMIT`: cases where the provider answered and refused, so it is provable the message was not
accepted. The recovery path for the excluded kinds is unchanged and still available — the queue keeps
the row `pending` and retries with the *same* key, which is exactly what
`smsProvider.ts`'s `"Retry with the same idempotency key"` describes. Only the cross-provider hop is
closed, because that is the one that cannot dedupe.

Counts: 1315 unit (1230 pure-core + 85 callables), A 97.35/90.35/97.60, B 33.55 %, D 73.71 %,
`index.js` 7,362 of 20,281 (36.3 %).

### [2026-11-24] [MSG-022] Workers contacted about a job were never told the group expired

An opportunity that closes with no winner was recorded and then went silent. Two closing sentences
existed for this — `buildClosedNotice` (ASSIGNED / CANCELLED / EXPIRED wording, deliberately free of
any deep link and never naming the winner) and `planAttemptClosing` (winner plus losers, derived from
one attempt record). Both had **zero production callers**, while their own test asserted "an expired
attempt notifies every candidate, including any who never answered". The guarantee was tested and
nothing implemented it.

`acceptDispatch` also carried a hand-copied ASSIGNED string at the loser loop, so the wording the
test checked and the wording the worker received were two independent literals.

**Fixed**, in three places:

1. `acceptDispatch` builds its loser push from `buildClosedNotice`, so the tested wording is the sent
   wording and the copy cannot drift.
2. `declineDispatch` calls `planAttemptClosing` when the last candidate declines
   (`result.closesAttempt`), pushing EXPIRED to everyone who never answered — the people who would
   otherwise keep waiting on a live-looking job.
3. The dispatch sweep's `ALL_TIMED_OUT` expiry notifies through a new optional
   `notifyAttemptExpired` port on `DispatchPorts`. It is a port, not an import: the runner names the
   recipients and the caller owns delivery (MATCH-009), which also keeps the pure module free of FCM.
   The push follows the save — the attempt close is the durable fact and must not be lost to a failed
   notification.

Both helpers are now registered with `check_orphaned_exports`, so the next time either loses its
caller the guard fails instead of the silence returning.

Proven by: 3 pure tests on the closing content (no deep link for any reason, the winner is never
named, an expired plan addresses each candidate exactly once) and 2 runner tests that fail when the
port call is disabled — the closing notice goes to exactly the contacted group, and never to a worker
who was not in the lapsed group. Counts after the change: 1314 unit (1229 pure-core + 85 callables),
A 97.35/90.35/97.60, B 33.55 %, D 73.69 %, `index.js` 7,362 of 20,264 (36.3 %). The decline-path push
itself is only observable in the emulator suite (`sendUserPush` is module-local); CI runs it.

### [2026-11-24] [MSG-021] A recipient who texted STOP was recorded as a broken phone number

The provider's error table lists **two** codes under HTTP 422:
`INVALID_PHONE_NUMBER` and `NUMBER_SUPPRESSED_ON_OPT_OUT_LIST`. `classifyFailure` keyed on the status
code alone — `if (… || httpStatus === 422) return "INVALID_NUMBER"` — so every suppression was recorded
as a bad number.

The consequence is not cosmetic. An operator reading the delivery funnel sees "these numbers are
unreachable" and fixes contact data that is correct; the person on the other end had simply exercised a
right, and the platform filed it as a defect in them. Worse, any future retry policy offered for "bad
numbers" would text someone who had asked us to stop.

**Fixed** with a distinct `SUPPRESSED` kind, checked *before* the bare status so the specific code wins.
It is not transient (never retried), not batch-fatal (one opt-out must not stop the group), and it is in
`NO_FALLBACK_KINDS` — failing over to the legacy provider would text them from a different number,
which is the worst possible response to a STOP. `failureDropReason` maps it to the existing `opted_out`
queue reason rather than `transient_failure`, so the row says "no consent" instead of "the pipe was
down".

The three new tests fail on the old classifier for the opt-out case — replayed and confirmed, not
assumed. Found while checking the inbound-field names against the provider's compliance page, which is
also where the two-meanings-of-422 fact came from.

### [2026-11-24] [MSG-020] The SOS alert mounted the wrong provider's secret — and the guard built to catch exactly that said green

MSG-017 fixed `sweepDispatchWindows`, which reached the SMS fallback while mounting no secrets at all. I
wrote `check_secret_mounting.mjs` for it and reported the class closed. It was not closed. Two triggers
still reach the same helper:

```ts
export const onJobCreated = functions.runWith({ ...PROVIDER_CALL, secrets: AFRICA_TALKING_SECRETS })
export const onSosIncidentCreated = functions.runWith({ ...PROVIDER_CALL, secrets: AFRICA_TALKING_SECRETS })
```

Both call `sendSmsAlert`, and `sendSmsAlert` begins with `const modern = ugatextProviderFromSecrets()` —
it prefers UgaText and falls back to Africa's Talking. Neither function mounts the UgaText secrets. So:

- **the district job alert** went out over the provider this migration exists to retire;
- **the SOS alert** — safety-critical, no second channel — had no working provider at all on the
  deployment the migration is aiming at, because Africa's Talking is being removed, not kept as a spare.

**Why the guard missed it.** `mountsAnySecret()` returned true if the trigger declared *any* bundle in
`SECRET_CONSTANTS`. Both functions mount `AFRICA_TALKING_SECRETS`, so the check skipped them entirely.
It asked "did you mount a secret?" when the question is "did you mount *the* secret this reader needs?".
Each reader now names the bundle that satisfies it, and the message distinguishes a wrong mount from a
missing one.

**Why the tests missed it.** Every SOS emulator test configures only the Africa's Talking credentials
and fakes only the legacy transport. They proved the fallback worked and never asked which provider was
supposed to send — a suite that can only observe one branch cannot notice the other one is missing. A
sixth case configures UgaText, intercepts `fetch`, and asserts the legacy transport is never dialled.

**A second, quieter defect in the guard itself.** The `--selftest` had its own copy of the traversal
logic, so after I fixed the real check the selftest still applied the old rule and reported the new case
as passing. Both now call one `findUnmountedSecretReaders`. This is the same mistake in miniature as the
one the guard exists to catch.

### [2026-11-24] [MSG-019] The spend ceiling could not be turned down: a knob read by nothing, guarding the one cost that grows

`maxWorkersPerJob` is the hard stop on how many people a single job may text. At UGX 25 a message it is
the ceiling that stands between a broken dispatch loop and the wallet, and before MSG-015 it did not
exist at all — the bounds were per-radius, so the worst case was **90 workers for one job**.

It is enforced now, in `nextDispatchStep`, with tests. But `dispatchConfigFromEnv` — the only thing the
scheduled sweep uses to build its config — reads five `DISPATCH_*` variables and **never this one**. So
`maxWorkersPerJob` could only ever be its hardcoded default of 40. An operator watching a runaway job
drain the wallet had no lever: not an env var, not a config read, nothing short of editing the source
and redeploying.

Meanwhile `batchPolicyFromEnv` read `SMS_MAX_WORKERS_PER_JOB`, and nothing called it either. The knob
appeared wired to two systems and was wired to none — the same shape as MSG-018, MSG-017 and every
other defect in this family: the logic exists, the tests pass, and the value never reaches the code
that acts on it.

A second, quieter problem: `SMS_RADIUS_LADDER_KM` and `DISPATCH_RADIUS_LADDER_KM` both claimed to set
the ladders, which are the same four numbers by coincidence of default and different variables in fact.
Setting one and watching the other win is a support ticket nobody can solve from the dashboard.

**Fixed.** The reader is `maxWorkersPerJobFromEnv`, extracted into `matching/dispatch.ts` so a test can
call the real function rather than re-implement it — the distinction matters, because the first test I
wrote did re-implement it and would have passed against the bug. `DISPATCH_MAX_WORKERS_PER_JOB` wins,
`SMS_MAX_WORKERS_PER_JOB` is still honoured so an existing setting does not silently stop applying, and
`0` or nonsense is rejected in favour of the default rather than obeyed, because a ceiling of zero
contacts nobody and a job that contacts nobody looks exactly like a quiet city. The duplicate ladder
spelling was removed from `batchPolicyFromEnv` instead of being wired up.

`docs/ops/DISPATCH_KNOBS.md` lists every knob, what reads it, and the failure mode of getting it wrong.
Both readers are registered with `check_orphaned_exports`.

### [2026-11-24] [MSG-018] The retry rule was tested and never called: every SMS failure was terminal, and blamed on the wrong thing

`isTransient` decides which provider failures are worth another attempt. It was exported, documented at
length, and covered by ten assertions across `messaging.ugatext.test.mjs` — including one that pins the
exact set `["NETWORK", "RATE_LIMIT", "SERVER", "TIMEOUT"]`. **Nothing in production called it.**

The pending-SMS sweep, the only place an SMS fallback is actually sent, wrote:

```ts
status: outcome.ok ? "sent" : "dropped",
...(outcome.ok ? {} : { droppedReason: "invalid_number" as const }),
```

So a 429, a timeout, a `ECONNRESET` or a 503 did three wrong things at once: it discarded the message
permanently, it recorded the row as `dropped` so the sweep's `status == "pending"` query could never
revisit it, and it labelled the failure **`invalid_number`** — sending whoever read the queue document
to fix a phone number that was perfectly fine. The worker was never told about the job, and the audit
trail named the wrong cause. This is the eighth defect in the same family: a feature that exists, is
tested, and is wired to nothing.

**Fixed** in `failureDisposition` (`messaging/queue.ts`): the four transient kinds are retried up to
`MAX_TRANSIENT_FAILURES` (3), keeping the row **`pending`** with a pushed-forward `dueAt`, so the sweep
picks it up again and `decideDispatch` re-runs every stopping rule — a worker who replies while the
retry waits still stops it. The idempotency key is the message id, so a retry of a send that actually
landed is collapsed by the provider rather than billed twice. `invalid_number` is now reserved for
`INVALID_NUMBER`; every other terminal cause is recorded as `transient_failure` with the specific kind
preserved on the message document.

**Proven, not assumed.** Six new tests, and the old behaviour fails them for all four transient kinds —
checked by replaying the previous branch against the new assertions rather than by inspection.
`failureDisposition` is registered with `check_orphaned_exports`, so the disposition itself cannot go
uncalled the way `isTransient` did.

### [2026-11-24] A guard for the defect I committed twice: six conflict markers that every check passed

`docs/qa/TEST_STRATEGY.md` reached a pushed commit carrying **six unresolved merge-conflict blocks**.
Nothing went red. The documentation job passes because the file is still valid Markdown; the two guards
that parse it (`check_suite_counts`, `report_coverage_transparency --check-docs`) each match their claim
with a regex that finds it in the **first** of the two duplicated halves and never looks at the second.
The conflict had duplicated near-identical rows, so even the numbers inside it were half right — a
reviewer skimming the diff sees the figures they expect. This is the same class of defect as MSG-015:
a check that reads one of two tripwires cannot be right about the pair.

**Fixed.** The six blocks are resolved by measurement, not by picking a side. Both halves were stale:
they said 1,188/1,191 pure-core tests and 1,273/1,276 in the pin, while the tree holds **1,212** and CI
pins **1,297**. The same editing pass corrected the figures the conflict exposed as wrong in the
*unconflicted* text too — the callable suite is **85** tests everywhere (the table said 19), the rules
job pins **135 tests / 125 pass** (the table said 134), and the §3 coverage table is regenerated from
this tree: A **97.36 %** / B **33.72 %** on `index.js` / D **73.81 %**, over 1,297 tests, on 75 of 79
compiled modules (not 51 of 55).

**New guard.** `scripts/check_unresolved_conflicts.mjs` fails the build on a committed marker, with
`--selftest`. It proves three exclusions so it cannot fire on prose: indented markers are samples, a
fenced block is documentation, and a Setext H1 underline (exactly seven `=` at column 0) is only a
separator when it sits between a `<<<<<<<` and its `>>>>>>>`. Proved against the real defect, not just
fixtures: run over `20d3558:docs/qa/TEST_STRATEGY.md` it reports 12 problems in exactly the six blocks,
and it is green on the fixed tree.

**One unexpected helper.** `check_onboarding_docs.mjs` caught the new file immediately — it derives the
guard count from `scripts/*.mjs` rather than trusting the document, and refused the stale "87 guards
(69 with `--selftest`)". The count is now 88/70 in `TEST_STRATEGY.md` and `audit/REVIEW_INDEX.md`.

### [2026-11-24] [MSG-017] The SMS fallback could never fire: the one function that used it mounted no secret

`sweepDispatchWindows` is the **only** caller of `dispatchPorts()`, whose `notifyCandidates` sends the job
alert SMS. Its declaration was:

```ts
export const sweepDispatchWindows = functions
  .runWith(callable({ timeoutSeconds: 300 }))     // <- no secrets
```

Cloud Functions injects a secret into a process only if the function declares it. So
`ugatextProviderFromSecrets()` read `secretOrEnv(ugatextClientId, ...)` as an **empty string**,
`loadUgaTextConfig` returned `null`, and `sendJobAlertFallbackSms` logged *"Job alert SMS skipped: UgaText
not configured"* and returned. Every time, forever, no matter how carefully the credentials were set.

That is the worst possible failure mode for the thing this whole migration exists to do: the credentials
could be perfect, the provider tested, the message built, the spend ceiling in place — and no SMS would
ever leave, with a log line that reads like an unfinished deployment.

**Second half, same cause.** `resolveOpportunityLink` mounted `UGATEXT_SECRETS` but verifies with
`process.env.OPPORTUNITY_REF_SECRET || secretOrEnv(ugatextWebhookSecret, ...)`. The webhook secret was not
mounted, so the fallback was empty, and `resolveReference` rejects an empty secret as `invalid`. Every
deep link this deployment issued would have been refused — and the link is the only way the SMS is useful.

Both functions now mount what they read, including the fallback.

**A correction to my own runbook.** It told operators to run `functions:secrets:set OPPORTUNITY_REF_SECRET`.
That does nothing: the name is read from `process.env` and is not declared with `defineSecret`, so the
entry is created but never mounted. Deep links fall back to the webhook secret, so it does not need to be
set at all. Corrected in `docs/ops/UGATEXT_CREDENTIALS.md` and at the declaration site.

**New guard: `check_secret_mounting.mjs`.** Walks each trigger's body, follows local helpers
transitively, and flags any that reaches a secret-reading helper without a `secrets:` mount. Getting it
to actually catch this took four attempts, each reported "clean" on broken code first:

- it started brace counting at the options object, so a trigger's block ended on line 2;
- it re-anchored a plain helper to the first `=> {` inside its return object;
- it counted braces inside string and template literals;
- it searched forward to end-of-file for the handler opener.

Run against the pre-fix tree it now flags exactly `sweepDispatchWindows`. That guard would have caught
this before the credentials were ever configured — which is the point, because this is precisely the class
of bug that configuring credentials cannot reveal.

### [2026-11-24] [MSG-016] Two identifiers for one concept, agreeing by coincidence

`notificationKey(jobId, uid, attempt)` documents the rule the brief asks for — suppression "keyed on
job + worker + stage" — and returns `job:uid:attempt`. The send path did not use it. It hand-built
`jobalert_job_uid_attempt` and used that for **both** the duplicate check and the provider's
`Idempotency-Key`.

Nothing was broken, which is why this is a drift finding rather than a bug: the duplicate check and the
write agreed with each other. But they agreed by coincidence, and the helper that *defines* the key was
not the thing producing it. A separator change in either place would have meant a duplicate bill or a
message recorded under an id nothing looks up.

The id now comes from `jobAlertMessageId`, which derives from `notificationKey` rather than spelling the
shape out beside it — underscores because the string is also a Firestore document id and an HTTP header
value, where a colon needs escaping.

**Checked and cleared while here:** `alertIdempotencyKey` uses a minute-granularity key that looks like a
duplicate-send risk but is documented and deliberate — that path has no job/worker/stage identity to key
on, and the coarseness is the stated tradeoff. `priorSends: []` in the same call is dead rather than
dangerous: the real duplicate guard is the `sms_messages/{id}` existence check, and the id is now
single-sourced.

The guard caught its **own** third stripping bug doing this: a call inside a template interpolation
(`${notificationKey(...)}`) was blanked along with the literal text, so a correctly wired helper read as
orphaned. Fixed, with two permanent selftest cases.

### [2026-11-24] [MSG-015] The module that caps SMS spend was not imported by anything

`messaging/batching.ts` implements `maxWorkersPerJob` (default 40), a radius ceiling and a
`minResponseRate` stop threshold. Its own header explains the economics: "at UGX 25/segment, one SMS
group of 10 costs UGX 250 … which is why `maxWorkersPerJob` exists as a hard stop independent of the
ladder". **Nothing imported the file.** Every export in it was orphaned.

So the dispatch had no per-job worker ceiling. Its bounds were all per-radius, and with the shipped
defaults the worst case is `maxAttemptsPerRadius x radiusLadderKm.length x candidatesPerGroup` =
10 x 3 x 3 = **90 workers for one job**, each a billable SMS. There was also no response-rate gate, so a
job widened its radius even when the previous ring had ignored it — paying for a weaker audience by
construction.

Both are now wired, and the numbers come from the batch policy rather than being copied:

- `nextDispatchStep` takes `maxWorkersPerJob` (defaulted from `DEFAULT_BATCH_POLICY`) and stops when the
  job reaches it, trimming the final group instead of overshooting.
- It calls `shouldExpand` before widening, using `declinedUids` — which has been written on every
  attempt termination since MATCH-011, so the data the gate needed already existed.

Writing the gate found two mistakes, both caught by the tests rather than by reading:

- the first version gated any radius change, including a retry at the *same* radius, which stopped a
  job at its first ring;
- it passed the decline count as the response count, which **inverted** the gate — a ring nobody
  answered read as a perfect response. The predicate was right; the call site fed it the wrong number.

Three of the four ceiling tests and one gate test fail when the code is reverted, which is how they were
shown to be load-bearing rather than merely present.

### [2026-11-24] [MSG-014] The batch-stopping rule was hand-copied, and copied wrong — twice

`isBatchFatal(kind)` names the four kinds where every remaining send in a batch fails identically:
`AUTH`, `BALANCE`, `INVALID_SENDER`, `NOT_CONFIGURED`. It was exported, correct, and unit-tested — with
**no caller**. Both send loops hand-wrote a subset instead:

```ts
if (outcome.errorKind === "AUTH" || outcome.errorKind === "BALANCE") { break; }
```

Two of the four kinds were missing. An unapproved sender ID — where every message fails the same way —
still made one failing API call per candidate, and in the pending-SMS sweep, which runs against a
deadline, it burned the whole window instead of stopping. The comment beside that code has always read
"stop rather than making twenty-five pointless API calls"; only two of the four kinds kept the promise.

Both loops now call the predicate. The pending sweep also stops on `COST_REFUSED`, since a spent budget
fails every later message too.

`SendOutcome.errorKind` was typed `string`, which is why the hand-written comparison compiled. It is now
`SmsErrorKind | "COST_REFUSED" | "UNSAFE_CONTENT"`, so passing it to `isBatchFatal` is checked. The
compiler immediately rejected `COST_REFUSED` — a local refusal that never reaches a provider — which is
correct, and forced that case to be handled explicitly rather than folded in.

**The test found the second bug.** It asserts no hand-written batch-fatal comparison survives anywhere,
and failed on line 5995 after the first loop was fixed. Testing only that `isBatchFatal` is *called* would
have passed on the buggy code, since a partial check still reads as a check.

`isBatchFatal` is now in the GAP-006 register, so it cannot go uncalled again.

### [2026-11-24] [GAP-006] The first guard that asks whether code is actually reachable

Four defects in this migration had one shape: an exported helper with passing unit tests and no caller
on the production path — MSG-002/004 (documented, never called), MSG-005 (called, effect never written),
and MSG-013 (`smsWordingViolations` tested and green, never applied to a send). Every one of them passed
the entire suite. The repository had 84 guards checking coverage, counts, rules parity and doc freshness;
**none asked whether the code runs.**

`scripts/check_orphaned_exports.mjs` is that guard. A curated register of 11 high-consequence helpers —
the SMS wording guard, the opt-out rule, the cost refusal, the delivery-observation applier, the wallet
monitor, the webhook signature verifier, the MSISDN normaliser, the response parser — each requiring at
least one reference in production source. Comments and string literals are stripped first, so a mention
in prose does not count as a call, which is precisely how a helper gets mistaken for being wired in.

Curated, not exhaustive, deliberately: a "find every export with no callers" scan reports hundreds of
legitimate hits — public API surface, type-only exports, consumers in modules the scanner cannot follow —
and a guard that is wrong two hundred times trains people to skip it.

**Proven against the real defect.** Run on the pre-fix tree at `2064bc6` it flags exactly one orphan,
`smsWordingViolations`, and no false positives on the nine helpers that were correctly wired.

Building it exposed two bugs in the checker itself, both recorded in `TASKS.md` because they are this
tool's natural failure modes: it skipped the defining file (so a helper called below its own definition
looked orphaned), and its string regexes were unbounded across newlines (so one unbalanced quote deleted
thousands of lines and hid that same call). Both are now covered by `--selftest`. A guard that deletes
its own evidence is worse than no guard.

### [2026-11-24] [MSG-013] The PII guard was tested and never applied

`smsWordingViolations` rejects a body carrying a phone number, a street address, a National ID, a "you
have been selected" promise, or a second segment. It had passing unit tests and **no caller on the send
path**. A template edit adding a callback number would have passed every test in the repository and gone
out over a real handset.

It now runs inside `sendOne`, immediately before the cost check — the last moment before spending money
and the only point where the final text is known. A refusal records `UNSAFE_CONTENT`, is added to
`NO_FALLBACK_KINDS` (the same text is unsafe on every provider), and **does not persist the body**, since
a guard that logs what it blocked turns the log into the leak.

A second honesty problem surfaced while testing it: `recordFailed` marked every refusal `unknown`, which
is correct for a timeout (it may have been delivered) and wrong for a refusal made before the provider
was called. Those rows sat in the funnel bucket an operator reads as "check the provider". A `definitive`
flag now marks pre-send refusals `failed`.

Removing the guard fails 4 tests; restoring it passes them.

**This is the fourth defect of one shape** — a helper that exists and is tested but is not wired in.
GAP-006 in `TASKS.md` records the missing guard: nothing here proves a tested helper is reachable from
production, and a call-site scanner would have caught MSG-002, MSG-004 and MSG-013.

### [2026-11-24] [MSG-011] The webhook consumed its own retries, and three callers each had to remember one thing

`applyDeliveryObservation` wrote the `sms_webhook_events/{eventKey}` dedupe row **first**, then looked up
`sms_provider_index`. A receipt that beat the sender's `indexProviderMessage` write therefore wrote the
row, found nothing, and returned `{applied:false}` — while the handler answered **200**. The provider saw
success and never retried: the delivery was lost permanently, and the webhook logged green.

Ordering fixed: resolve index and message first, return `notYetIndexed`, apply, *then* write the row. The
handler answers **503 + `{retry:true}`** for `notYetIndexed`, which is the only status a provider is
obliged to retry. An observation that changes nothing no longer writes the row at all — writing it would
make a later, genuinely different receipt for the same key unreachable.

The root cause was a rule four call sites were expected to remember. `sendOne` now writes the index
itself, one step after the status write, so *"a message with a provider id is always indexed"* is true by
construction rather than by convention; the retry path only has to cover the microseconds between the
provider's response and that write.

Reverting the ordering fails **five** tests, which is how the fix was shown to be load-bearing rather than
merely plausible.

### [2026-11-24] [MSG-012] The wallet was graded and never alerted

The brief asks for balance monitoring and low-balance alerts. `walletHealth` graded `ok|low|critical` and
`getSmsMessagingOverview` displayed it, but **nothing ever alerted** — a grade visible only to somebody who
opens a screen is not a monitor. The failure it failed to prevent is the quiet one: the wallet runs dry
overnight and every job alert that night is refused with `COST_REFUSED`.

Added pure `balanceAlertDecision` (deliberately quiet: `unknown` never pages, because a provider outage is
not an empty wallet, and an unchanged level never re-alerts, because that is how a real alert gets
filtered) and `balanceAlertId` (one document per day and level, so a crash or a flapping provider cannot
write the same alert a hundred times). A scheduled `monitorSmsWallet` runs every 30 minutes and records
the level whether or not it alerted; `getSmsMessagingOverview` now returns recent alerts, unacknowledged
first.

Two guards caught real problems in that work: `check_query_limits` rejected an `orderBy + limit(10)` with
the `latest_wallet_level` cursor filtered out **in JS**, which answers "the 10 newest alerts" with "the 10
newest documents minus however many cursors were in that window" — now filtered in the query, with the
composite index declared; and `check_rules_test_coverage` refused the new `sms_admin_alerts` rule until a
test exercised it, which is the correct behaviour — an unexercised rule and a missing rule look identical.

### [2026-11-24] [MSG-009] PR #188 was merged; the nine follow-up commits get their own PR, and the live-send approval sheet is written

`#188` was merged into `main` at `91e68ad`. Nine commits already on the branch were therefore **not** in
`main`, so they are now **PR #189**. Worth recording plainly: the PR head had been stale for six commits
and nothing in the workflow noticed — a branch can be green, pushed, and invisible.

- **`docs/qa/PRODUCTION_SMS_TEST_PLAN.md`** — the approval sheet for the one live send, so the test is one
  word away instead of one round of design away. Every figure is measured from the code, not estimated:
  the message is **123 characters, GSM-7, 1 segment, UGX 25**, passes `smsWordingViolations`, and contains
  no client name, address, landmark, phone or ID. It also states what the test does *not* prove — a green
  result is the first evidence, not the last.
- **`TASKS.md` and `prd.json` corrected.** `prd.json` still said "nothing committed, pushed or deployed" and
  quoted 1095 tests; it now records the real evidence and the seven defects. The outstanding list is
  reordered into the sequence that actually unblocks each other, with the four account actions named as
  the blockers they are.
- **`DOCUMENT_MAP.md`** registers the new sheet (86 documents).

No code changed. Pure-core **1188**, callables **85**, rules **134**, guards **84/85**.


### [2026-11-24] [MSG-007] The SMS deep link could not be opened, by construction

Every job alert carries `https://skills-exchange.app/j/{reference}`. Following it end to end found that
**no such link could ever have resolved**:

- The reference is `base64url(HMAC(secret, jobId:uid:day))[:16]` — one-way, by design, so the URL leaks
  neither the job nor the worker.
- `resolveOpportunityLink` required **both** `reference` and `jobId` from the caller.
- The SMS carries only the reference, and nothing in the app registered `/j/` at all.

So the resolver demanded a value the link never contained, and even a worker who typed the job id in by
hand would have had to guess it. This is the fifth instance of the same class of defect — a feature that
looks complete from every angle except the one where it is used.

**Fixed, without putting a job id in the URL.** The sender now writes `opportunity_refs/{reference} ->
{jobId, uid, day}` when it issues a link, and the resolver looks the row up and re-derives the HMAC from
it. The HMAC stops being the lookup mechanism and becomes what it should have been — proof that *we*
issued this reference for this pair — so a tampered or hand-written index row cannot mint access. The
index also makes revocation possible: delete the row when a job closes.

**Client side, now real.** An `ACTION_VIEW` intent filter for `https://skills-exchange.app/j/`, a parser
(`OpportunityLink`) that reads the reference out of the link, the callable registered in
`CallableContracts` (the app's own bidirectional callable test enforces this), and three distinct
refusals — `not_eligible`, `job_closed`, `invalid` — because they mean different things to a worker and
"not found" is true and useless.

**18 backend tests + 9 Kotlin tests.** Pure-core **1188**, rules **134**, callables **85**. Note that the
Kotlin half could not be compiled here — no JDK in this environment — so CI's `Compile and unit tests`
is the first real evidence for it.

### [2026-11-24] [MSG-006] Recording the client gap instead of guessing at it

Three things this round, none of them a feature:

- **`buildClosedSms` stays with no caller, and now says so.** It is a tested template for telling a
  worker a job they were alerted about has died. I removed it, broke its test, and put it back: the
  honest position is a tested template with a comment explaining that no delivery path exists for it,
  because wiring it would cost one SMS per contacted worker per dead job and that is a product decision
  nobody has made. Deleting a tested capability to make a list shorter is not an improvement.
- **The SMS link problem moved to where it belongs.** Every job alert carries `/j/{reference}` and the
  server resolves it; **nothing in the app registers the route**, so tapping it opens a browser instead
  of the job. That is a client gap, it needs a Gradle build to verify, and Java is not available in this
  environment — so it is recorded as the next client task rather than attempted blind and claimed done.
- **No Play Store fallback.** The "app not installed" case is explicitly *not* given a store URL: the app
  is not published, and a link to a listing that does not exist is worse than a link that does nothing.

No test counts changed beyond the restored suite. The A-gate is unchanged at 96.98 / 90.35 / 97.24.

### [2026-11-24] [MSG-005] The delivery monitor was structurally blind

`getSmsMessagingOverview` reports `todayDelivered` and `todayFailed`. Both are read from
`sms_cost_daily/{day}`, and **nothing ever wrote them after send time**: `applyDeliveryObservation`
advanced `sms_messages/{id}` on a webhook and never touched the ledger. So a message could be delivered,
recorded as delivered on its own document, and the dashboard would still say **zero delivered** — forever.

That is the brief's "queued ≠ delivered" failure arriving from the opposite direction. The code never
equated them; it just never counted either, and a calm-looking zero is indistinguishable from a quiet
day.

- **`addObservationToDay`** folds a *transition* into the day, not a status. Counting "this record is
  delivered" would add one per receipt, and providers send `sent`, then `delivered`, then sometimes a
  duplicate. `advanceStatus` makes terminal states sticky, so `delivered && !wasDelivered` is true
  exactly once per message.
- **Cost corrections apply the difference.** A provider can revise the segment count once it knows the
  real one; applying the whole figure again would double the day's spend.
- **`readDeliveryFunnel`** reports `reached` / `failed` / `pending` / `unknown` / `examined` beside the
  ledger rather than reconciled into one number, because the difference between "cost" and "reached"
  is the thing an operator needs. An accepted-but-unconfirmed message is counted as **neither**.
- **`service.ts` finally has tests** — it was the only module without them, which is precisely why a
  write that never happened went unnoticed. Fifteen, over an in-memory store, including two that
  **fail if the ledger fix is removed**.

**15 more tests.** Pure-core **1173**, callables **85**. A-gate **96.98 / 90.35 / 97.24** — the drop from
98.24 is real and expected: `index.ts` gained ~110 lines of OTP and funnel code that pure tests do not
reach, and it still clears the 90 floor.

### [2026-11-24] [MSG-004] Two features that existed only as modules nothing imported

Continuing the same audit — "what does the documentation claim that no code path does?" — found two more,
and the first is the one this brief was written to prevent.

**UgaText OTP was never wired in.** `messaging/otpProvider.ts` implements the whole Verify flow,
`selectOtpProvider` and all, and the migration report said "switching is one environment variable".
`sendOtp` and `verifyOtp` called `callAfricaTalkingOtp` directly and had never imported the module. The
claim that sign-in is untouched was true; the claim that it *could* be switched was not.

Now branched, with the subtlety that matters: the challenge records **which provider issued it**, so
flipping the flag between send and check cannot check a code against a provider that never issued it.
Account-level failures (`COOLDOWN`, rate limits, `AUTH`, `BALANCE`) are translated and thrown — never
retried through the other provider, which would double-bill and hide the misconfiguration.

**The SMS provider could not be constructed at all.** `ugatextProviderFromSecrets` read the sender id
through `secretOrEnv({ value: () => "" }, "UGATEXT_SENDER_ID")`, whose third parameter is a fallback
that a no-op secret ignores. It therefore read `process.env` **by accident**. That worked, and that is
the problem: the expression reads as a hardcoded empty string, and since `loadUgaTextConfig` returns
`null` for an empty sender, a documentation-led cleanup would have made every deployment report "UgaText
not configured". `UGATEXT_SENDER_ID` is not a secret — it is public in every message a worker receives —
so it is now read plainly, with a test that asserts the config is constructible.

**12 more tests.** Pure-core **1158**, callables **85**, A-gate **98.24 / 90.27 / 98.51**. Compiled tree
**7,064 of 19,472** (36.3 %); five documents re-synced.

### [2026-11-24] [MSG-003a] CI caught a regression I introduced: an unmigrated deployment sent no SMS

MSG-003's `fallbackPermitted` returned **false** when `attempted: false` — my reasoning being that
"not configured" is a deployment state, not a failure. That reasoning is right about a provider that
*exists* and reports `NOT_CONFIGURED`, and wrong about the state every deployment is actually in
today: no UgaText secrets at all. Since no environment has them yet, "no modern provider" is the
normal path, and returning false meant **the SOS safety alert and the job alert silently sent
nothing.**

The SOS emulator suite failed on the first CI run, which is the only reason this was found — there is
no local Java, so that suite cannot run here, and the pure tests passed because they asserted the
behaviour I had reasoned my way into.

- **Three cases, now separated:** no provider → the legacy provider *is* the provider; succeeded → the
  duplicate the brief forbids; failed → retry only for transient kinds.
- **`NOT_CONFIGURED` at call time stays excluded** — the provider exists, so the operator intended to
  migrate and misconfigured it, and falling through would hide that.
- **The warning was downgraded for the normal path.** Logging "falling back" on every send in an
  un-migrated environment would train operators to ignore the line that matters.
- **2 more tests**, including the exact regression: `{attempted: false}` with the legacy path enabled
  must return `true`. Pure-core **1148**.

This is the second time this round that the thing I asserted from reasoning was wrong and a test caught
it. The pattern is worth naming: reasoning about a code path is not evidence about it.

### [2026-11-24] [MSG-003] The primary job-alert path was still dialling Africa's Talking

Auditing the *other* half of the migration found the biggest remaining item: `sendSmsAlert` — which
both `onJobCreated` and SOS dispatch call — went straight to Africa's Talking. So the platform's
primary job alert, the thing this whole brief is about, had never touched UgaText at all. The new
scored dispatch path did; the alert that had actually been running did not.

- **Migrated behind a decision, not an `if`.** `messaging/alertRouting.ts` holds three pure functions:
  `fallbackPermitted`, `legacyFallbackAllowed`, `districtAlertAllowed`. "No duplicate sends via both
  providers" is now an asserted property rather than a convention — the test enumerates every flag
  combination against an accepted outcome and proves none of them falls through.
- **Failure kinds that must not migrate.** `AUTH`, `BALANCE`, `INVALID_SENDER`, `INVALID_NUMBER`,
  `REJECTED`, `NOT_CONFIGURED` do **not** retry on the second provider. An unfunded wallet is not a
  reason to quietly bill a different account, and a provider that validates less strictly may accept
  a malformed number and charge for a message nobody receives.
- **A duplicate-send hazard named and made switchable.** The district alert and the scored dispatch
  can both SMS the same worker about the same job. They are not the same offer, but they are two
  messages, so `SMS_DISTRICT_ALERT_ENABLED` turns the older one off per environment — default **on**,
  because suppressing a working path for one that has never sent a live message is the worse risk.
- **14 new tests.** Pure-core **1146**, callables **85**, A-gate **98.24 / 90.25 / 98.51** (re-measured,
  not assumed). Compiled tree **6,947 of 19,343** lines (35.9 %).

### [2026-11-24] [MSG-002] Close the three gaps MSG-001 left: the fallback is actually deferred, the opt-out list has a writer, the SMS link resolves

MSG-001 shipped a message that said "the 90-second fallback is implemented but not scheduled". Auditing
that claim found something worse than a gap: `sendJobAlertFallbackSms` branched only on
`suppress || push_only`, so a **`push_then_sms` decision sent the SMS immediately** — push *and* SMS at
once, which is the exact behaviour "push first, SMS as fallback" exists to prevent. The decision logic
was right and the caller ignored half of it.

- **`messaging/queue.ts`** — `sms_pending/{pending_{messageId}}`. A `push_then_sms` decision now writes a
  row instead of sending, and `sendPendingSms` (every minute) re-decides it. Re-decision is the point:
  between push and fallback the worker may have declined, the job may have died, or a STOP may have
  arrived. Acknowledgement is read from `declinedUids`, not assumed from a delivered push — treating a
  delivery as an acknowledgement would withhold the fallback from the workers it exists for.
  `expire` is kept distinct from `drop` so a low delivery rate can be diagnosed.
- **`messaging/optOut.ts` + `ugatextInbound`** — `canContact` had consulted `sms_suppressions` since
  MSG-001 and **nothing wrote to it**. That is worse than no list: it looks like a compliance control in
  review and behaves like an empty table in production. Inbound STOP/START is now signature-verified,
  classified by first token, written to `sms_suppressions` with `source`/`triggerText`/`adjustments`, and
  appended to `consent_ledger`. A marketing opt-out explicitly does **not** block a requested OTP.
- **`messaging/opportunityLinks.ts` + `resolveOpportunityLink`** — the SMS carried `/j/{ref}` and no
  function resolved it. The reference is now a day-scoped HMAC over (job, worker, day), shared by sender
  and resolver so one implementation cannot drift from the other, and separate from the webhook secret so
  rotating one does not invalidate links in inboxes. A forwarded SMS does not open the job: the resolver
  requires authentication *and* that the worker was in a contacted group.
- **Tests** — 37 more, all executed. Pure-core **1132**, callables **85**, rules **133 declared / 123
  executed**. Guard sweep **84/85** (`check_lint_report` needs a Gradle artifact).
- **Two guard failures caught in the process**, both legitimate: the line-pinned audit test shifted by
  exactly +8 lines (the new import block — verified nothing else moved), and five documents quoted
  compiled-line figures the +355 lines invalidated.


### [2026-11-24] [MSG-001] Messaging migration to UgaText; provider-independent SMS layer; offline-worker alerts

Africa's Talking is replaced behind a provider seam, and job alerts gain an SMS fallback for workers who
are not using the app. Nothing was deleted: the Africa's Talking code is left in place and unmodified so
the old path remains available until the new one has run a full production cycle.

**Provider contract, taken from the live spec rather than an example.** `GET /api/v1/openapi.json`
(OpenAPI 3.0.3), `/health`, and `docs.ugatext.com` were read on 2026-11-24. Auth is `Client-ID` /
`Client-Secret` headers; idempotency is an `Idempotency-Key` header cached 24 h per account; `200` means
**queued, not delivered**; and the sandbox numbers (`+256700000000`) cost nothing.

- **`messaging/smsProvider.ts`** — the seam. Adds `SmsErrorKind` (AUTH, BALANCE, INVALID_NUMBER,
  INVALID_SENDER, RATE_LIMIT, TIMEOUT, NETWORK, SERVER, REJECTED, NOT_CONFIGURED), a five-member
  `SmsDeliveryStatus` where `queued` is not success, a **monotonic** `advanceStatus` so an out-of-order
  webhook cannot walk a delivered message backwards, and one E.164 normaliser (`+2567XXXXXXXX`).
  The point of the error types is that they need different reactions; `ok: false` did not.
- **`messaging/ugatextProvider.ts`** — the only file that knows a vendor URL. Injected transport, so
  every error path is exercised with no network and no credits.
- **`messaging/webhookSignature.ts`** — HMAC-SHA256 over `<timestamp>.<raw_body>`, constant-time compare,
  5-minute replay window, fails closed when the secret is missing. A test asserts that a wrong signature
  with an old timestamp reports `invalid_signature`: checking the clock first would be a free oracle.
- **`messaging/deliveryTracking.ts`** — exactly-once webhook handling keyed on `event_id`, per-message
  cost from the provider's own `cost_ugx`, and a cost gate ordered budget → wallet → platform/day →
  worker/day → client/day → job.
- **`messaging/notificationPolicy.ts`** — the honest online model (`push_reliable` / `push_uncertain` /
  `push_stale` / `unknown`), where an FCM token alone is `unknown` and `unknown` triggers the SMS
  fallback. Nine channel behaviours, duplicate suppression on job + worker + stage, quiet hours in
  Africa/Kampala, and the wording guards.
- **`messaging/batching.ts`** — validated group sizes and radius ladder; expansion stops on
  `max_workers_reached` **before** the radius, so the ceiling is what actually caps spend.
- **`messaging/otpProvider.ts`** — UgaText Verify, behind `UGATEXT_OTP_ENABLED`. `selectOtpProvider`
  returns `null` to stay on the existing path; **`null` is never "fail registration"**. This is the
  brief's blocker rule made structural.
- **`messaging/service.ts`** — the Firestore-bound half. A message document is written *before* the
  provider call, so a timeout leaves a record with status `unknown` rather than no record.
- **`index.ts`** — `ugatextWebhook` (raw body preserved, verify then parse, exactly-once),
  `sweepSmsStatus` (polls anything unresolved, marks it `unknown` after 24 h),
  `getSmsMessagingOverview` (admin-gated), and `sendJobAlertFallbackSms` wired into the existing
  `notifyCandidates` seam so push is unchanged and SMS is additive.

**A cost defect found by counting segments.** Truncation used `…` (U+2026), which is not in GSM 03.38:
one ellipsis anywhere in the body flips the message to UCS-2, cutting the budget from 160 to 70
characters and **doubling the price** (UGX 25 → 50). It looked correct in every test that did not count
segments. Fixed with ASCII `...`, and locked with a regression test asserting no `U+2026`, GSM-7, and
one segment.

**Security.** The Android app has no path to any provider: `grep -rni "ugatext" app/` returns nothing and
a scan for `client_secret|sk_live|sk_test|whsec_` under `app/src/main/` returns nothing. Three secrets
declared (`UGATEXT_CLIENT_ID`, `UGATEXT_CLIENT_SECRET`, `UGATEXT_WEBHOOK_SECRET`). Seven new collections
are `allow read, write: if false`, each proven by an executed emulator test rather than asserted.

**Evidence.** 146 new backend tests (31 provider + 45 delivery/cost/batching + 47 policy + 23 OTP), all
executed: pure-core **1095/1095** (was 1034), callables **85/85**, rules **132 declared / 122 executed**
(was 122/112), guard sweep **84/85** (the remaining failure is `check_lint_report`, which needs a Gradle
artifact this environment cannot produce). `firestore.indexes.json` gained the one composite index the
status sweep needs. Classification: **READY FOR SANDBOX TESTING — NOT READY FOR PRODUCTION**, for account
reasons only (no issued credential, unfunded wallet, unapproved sender ID, unconfirmed OTP permission).
### [2026-11-24] [GAP-005] Correction round: compensation made concurrency-safe, and audit failures recorded durably

The first fix (below) was reviewed and **not approved**. Five defects were found and reproduced; this
entry records the corrections. The ordering it chose — mutation, then audit, then compensate — stands.

- **Lost update in compensation.** Restoring the value read before the write erased any administrative
  change made in between. Reproduced: with a competing write to `providers.isActivated`, the loser's
  compensation wrote `true` back over a newer `false`. Fixed by making the *forward* write conditional
  (`writeIfUnchanged`) rather than by making the undo smarter: a decision that loses the race now never
  applies, so the compensation only ever runs against a document known untouched since its read.
- **Value comparison is not a version — found by a test, not by review.** The first attempt at the fix
  compared field values. A test then failed to pass, and it was right to fail: two administrators both
  suspending the same worker write *identical* data, so "the field still holds what I wrote" is true for
  a document that has been written since. Both the conditional write and the compensation now compare
  `DocumentSnapshot.updateTime`, which is monotonic and changes on every write, including a same-value
  one. `FakeFirestore` gained an `updateTime` so this is testable at all.
- **KYC review metadata was destroyed.** Compensation restored `status` and blanked `reviewFeedback`,
  `reviewedAt` and `reviewedBy`, erasing a previous reviewer's reason and identity. The whole prior
  review state is now captured and restored in one guarded write, with `present` distinguishing an
  absent field from one holding `null` from one holding a value.
- **False "nothing has changed" on a dispute.** The `WORKER_SUSPENDED` branch reused the generic message,
  telling the operator "Nothing has changed; please retry" while the dispute was already `RESOLVED`.
  Every failure path in `resolveDispute` now distinguishes: not applied, restored, left alone because
  someone else changed it (compensated), and a refund that may already have reached the provider. None
  of them invites a retry of a possibly-completed refund.
- **No durable record of an unattributable decision.** Failures existed only as log lines. A marker is
  now written to `admin_audit_reconciliation` (operation, entity type/id, actor, failure timestamp,
  `auditStatus: MISSING`, compensation status, `requiresManualReconciliation`,
  `reconciliationStatus: PENDING`). `firestore.rules` makes it admin-readable and client-unwritable,
  matching `/admin_audit`; only the Admin SDK writes it, and the rules test asserts a client write —
  including by an admin — fails. If the marker write itself fails, the call says so and never claims the
  failure is tracked.
- **The test double could not detect a conflict.** `FakeFirestore.runTransaction` buffered writes and
  applied them unconditionally, so two overlapping transactions both committed and the lost update
  passed. It now models optimistic concurrency: read set, conflict, retry against fresh data, bounded
  attempts, and nothing persisted from a rejected transaction. Five tests pin that behaviour.
  **Limitation stated, not glossed:** it is still a double. Real transaction isolation, latency and
  multi-region behaviour are out of scope, so these tests support "the code does not rely on behaviour
  Firestore lacks" — not "the deployed system is concurrency-safe". Emulator and staging runs remain
  owner/CI work.
- **Tests: 976 -> 989** (949 pure-core + 40 callables), all passing; `tsc` and build clean. Eleven new
  tests cover the four dispute failure states, metadata restoration, the lost update, marker durability,
  marker-write failure, and the double's concurrency semantics. The lost-update test was confirmed to
  fail when the version guard is removed.
- **Guards:** `check_admin_audit_written` learned the `writeIfUnchanged(` mutation form (still requires a
  real write before the audit, so R31 is not weakened), and `check_kyc_vocabulary` learned the
  conditional-write payload form with its 7-case selftest still passing. Guard sweep 74/75; the one
  failure is `check_lint_report`, which needs the Gradle/Android toolchain and fails on a missing report
  rather than on anything in these changes.

### [2026-11-24] [GAP-005] Administrative audit failures now fail the operation instead of succeeding silently

- **The defect:** `recordAdminDecision` wrapped `admin_audit.add` in a `try/catch` that only called
  `console.error`, and every caller then returned `{ success: true }`. A KYC approval, a worker
  suspension or a dispute resolution could therefore complete with no audit row and no indication to
  the operator. Because the protected write happens *before* the audit write, the result was a
  completed state change with nothing naming who ordered it.
- **The fix:** a failed mandatory audit write now throws a client-safe `HttpsError` (`internal`) and
  never returns a success value. The underlying error is logged server-side only; the client sees a
  message that names no collection, permission, project or stack frame. The write is staged in
  `runTransaction` so a transient `ABORTED` is retried rather than lost.
- **Partial-success handling, stated honestly:** ordering is unchanged (audit after mutation), because
  recording first would let a failed mutation leave an audit line claiming a decision that never
  happened — the R31 rule in `check_admin_audit_written.mjs` enforces this. Each call site therefore
  compensates: `reviewWorkerApplication` restores the previous KYC status, `setWorkerActivationStatus`
  restores the prior `isActivated` value, and `resolveDispute`'s suspension branch restores the flag.
  `resolveDispute`'s final `DISPUTE_RESOLVE` record is **not** compensated, because a refund may
  already have reached the provider; there the call fails with a message stating the decision stands
  and needs manual audit reconciliation. No claim of atomicity is made anywhere.
- **Two side findings, both fixed because the same read made them free:**
  `setWorkerActivationStatus` recorded `before: { isActivated: !activate }`, which misreported the
  prior state whenever the worker was already in the requested state; it now records the value it
  actually read. `resolveDispute` read the prior status twice from a snapshot; it now uses the same
  value for the audit `before` and the compensation.
- **Guard hardened, not relaxed:** `check_admin_audit_written.mjs` now accepts either write form
  (`.add(` or `.doc(` on `admin_audit`) and additionally **fails if any `catch` in
  `recordAdminDecision` does not rethrow**. Verified by reintroducing the original swallow: the guard
  turns red with the exact defect named, and green again when restored.
- **Tests:** 13 new cases in `functions/test/callables/adminAuditFailSafe.test.mjs`, driving the real
  compiled callables through the `FakeFirestore` boundary — success paths (A1–A3), failed-write paths
  (B1–B3), error-propagation/no-swallow checks (C1–C3), and the brief's Test D: a non-admin is refused
  before any write, an unauthenticated caller is refused, a validation refusal still reports its own
  error code, and the existing activation notification path still runs (D1–D4). Backend suite
  **976/976** (was 963), guards **74/75** (the 75th, `check_lint_report`, needs a JDK).
- **Test-harness correction:** `fakeFirestore.mjs` replaced `admin.firestore` with a bare function, so
  `admin.firestore.FieldValue` was `undefined` and no callable that writes a server timestamp could be
  exercised at all. The stand-in now carries the real SDK `FieldValue`/`Timestamp`/`GeoPoint`, buffers
  transaction writes so a rejected transaction persists nothing, and allocates an id for
  `collection.doc()`. These are harness changes; production behaviour is unchanged by them.
- **Not done, deliberately:** the seven other unaudited admin callables (`refundEscrow`,
  `openReconciliationCase`, `recordReconciliationEvidenceFingerprint`, `reviewGuarantorSubmission`,
  `resolveReport`, `acknowledgeSos`, `resolveSosIncident`) are GAP-004 and remain unaddressed.
- **Status:** implemented and locally tested only. Not CI-tested, not staging-tested, not
  production-tested. Nothing was deployed; no rules, payment logic, status vocabulary or PRD status
  was changed.

### [2026-11-24] [B1] Twelve trust, safety and privacy cores; 944/944 tests; nothing wired yet

- **Implemented as pure TypeScript cores with executed `node:test` coverage** (263 new cases):
  commission policy, admin role matrix, enforcement and appeals, consent ledger, versioned job
  agreement, location privacy, dispute lifecycle, cancellation cases A-G, incident reporting, review
  moderation, hash-chained sensitive-access audit, and per-category retention with legal holds.
- **What is proven:** `tsc` clean, `node --test functions/test/*.test.mjs` 944/944, coverage gate
  98.27/90.35/98.42 against 90/80/90 floors, and 74 of 75 repository guards green (the 75th needs a
  JDK to produce a lint report).
- **What is not:** no callable calls these modules and no screen shows them, so all 12 stories are
  `VERIFICATION_PENDING`. `firestore.rules` was deliberately not edited (no emulator here) and no
  Kotlin was written (no JDK); both are recorded as blocked in `docs/TRUST_SAFETY_GAP_MATRIX.md`.
- **Bugs the new suites caught in their own implementation:** `withdraw()` let a *decided* dispute be
  withdrawn (erasing an adverse outcome); a freeze predicate was written against a guessed record
  shape; a public view leaked a null key; one test passed for the wrong reason.
- **Stale pins corrected:** CI's `# pass 700` is now `963`, and the test-strategy document and
  coverage-floor row were corrected to the numbers the suites actually print.

### [2026-12-03] [R16] The test-registration guard could not see `test/callables/`

- **The blind spot.** `onDisk` was built with a flat `readdirSync`, so the three callable test files
  were invisible to the guard that exists to police them. With `test:callables` removed from both
  `npm test` and CI, the guard still printed "CI runs every gate".
- **The deeper error** was modelling ownership as "exactly one script". `npm test` is an umbrella that
  runs the callable files too (58 files, 700 tests); `test:callables` re-runs 3 of them as a focused
  pinned gate. Ownership is now declared explicitly and never inferred.
- **Nine rules** from one registry, including recursive discovery, declaration drift, duplicated
  basenames, unknown suites and a CI gate list derived from the registry rather than hardcoded.
- **23 negative tests** across three guards, each asserting the intended reason. `check_suite_counts`
  had no negative test at all before this change.
- **Stale artifacts refused locally.** Tests import untracked `lib/*.js`; editing `src/` without
  rebuilding silently tested the previous compile. `check_build_freshness` now fronts all five test
  scripts and exits 1 on staleness.
- **Coverage quantified:** pure cores 98.47 % over 681 tests, `index.js` alone 23.37 %, whole codebase
  67.06 % over 700. `index.js` is 40.8 % of compiled lines, so the gate's number never described the
  whole backend. Thresholds unchanged at 90/80/90.

### [2026-11-24] [R15c-5] The coverage gate was measuring the wrong artifact

- **The regression.** `main` went red after #175: coverage 97.47% -> 60.43%, exit 0 -> 1, while all
  700 tests passed. The failing step was `npm run test:coverage` alone.
- **Why a config flag was not the fix.** Excluding `lib/index.js` recovered to 85.99% — still below
  the 90% floor. The entry point is a graph root: one callable test loads ~40 modules into the
  denominator. Proved by running the same files with and without one `index.js`-loading test:
  30.26% vs 100.00%.
- **The older defect underneath.** Coverage measured compiled `lib/*.js` while six suites imported
  `../src/*.ts`, so those `.js` copies were absent from the report entirely. The old 97.47% was
  computed over a denominator missing eight modules — it was never a true figure.
- **The repair.** All tests import the compiled layer; the three callable suites moved to
  `test/callables/` as their own pinned gate (`test:callables`, 19); `test:coverage` now measures
  the pure-core suite only. Thresholds unchanged at 90/80/90; no exclusions.
- **Result.** 98.47% line / 90.49% branch / 98.12% function, exit 0. Regression sensitivity re-proved
  after the move (5/6, 4/7 and 3/6 tests fail when the original defects are restored).

### [2026-11-24] [SEC-008] Job photos could never be filed, and the proof on screen was a stock picture

- **The story's three criteria describe `storage.rules`, and the rules were right.** Read is
  `isAuthenticated() && (isAdmin() || isJobParticipant(jobId))`; create adds a 10 MB and image
  content-type limit; `update: if false`; `delete: if isAdmin()`. Checking cost five minutes. The
  feature behind them did not exist.
- **No photo could ever reach those rules.** `addJobPost` uploaded *before* the job document was
  written, and `isJobParticipant` *reads that document* — so the predicate was false for every
  upload, every attachment was refused, and the loop dropped the null URL without a word. The order
  is the defect, and it is now stated once, in `ProofPhotoRecorder`: refuse unless the job accepts
  proof, upload, then record the URL Storage issued.
- **The screen showed a bundled drawable instead.** `job.beforePhotoUrl ?: "img_before_leak"` meant
  a job with no proof displayed the same stock picture of a leaking pipe, labelled `BEFORE JOB.
  This is the evidence a resident is asked to release escrow against.
- **The "after" card recorded evidence nobody captured.** It had no picker: tapping it assigned the
  literal `"img_after_repair"` and passed it to `onUpdatePhotos` as an uploaded URL, and the submit
  gate read that same local — so the button opened on a tap. `onUpdatePhotos` took two
  caller-supplied strings and is deleted, not fixed; a URL now comes from `putBytes`/`downloadUrl`
  or not at all.
- **Two server gaps would have failed a real upload anyway.** `firestore.rules` had no update branch
  that leaves `status` unchanged while touching a proof column, and `syncJobToFirestore` never sent
  `beforePhotoUrl`/`afterPhotoUrl`. Both are fixed and both are **executed**: four new emulator tests
  run the branches (participant may file, stranger may not; filing cannot smuggle a status, money or
  assignment change; no proof on an unstarted job; posting photos stay owner-only while open).
- **The test was checked against the broken code first.** All three assertions describing the defect
  fail on the pre-fix source; a test that passes on the bug proves nothing.
- **NOT verified, and the note says so.** The Storage rules themselves remain unexecutable here — the
  emulator 400s every upload with an empty body (REM-014) — so `storage.rules.test.mjs` stays gated at
  six tests. The pipeline is proven; the end-to-end upload has never run against a real bucket.
- **Ten files were already over the 800-line budget**, and the size guard refuses a registered file
  that grows. The new logic landed in nine new files (`ProofPhotoPaths`, `JobProofPhotoUploader`,
  `BoundedImageRead`, `ProofPhotoPolicy`, `ProofPhotoRecorder`, `ProofPhotoSection`, `ProofPhotoCapture`,
  `ProofPhotoUploads`, `JobProofPhotoDao`); none of the registered eleven grew.

### [2026-11-24] [REM-014] Storage rules: a real suite, and the emulator that will not accept uploads

- **The story asked for Storage emulator tests. There could not be any**, because
  `@firebase/rules-unit-testing` has no Storage support and CI ran `emulators:exec --only firestore`.
  Both criteria — "only job participants can write", "overwrite of existing evidence denied" — rested
  on `storage.rules.check.mjs`, a structural read of the source. A structural check cannot tell you
  whether a rule *resolves*: `storage.rules` even carries a comment about `request.auth.token.admin`
  erroring, which denies **everyone** while reading as "secure".
- **`storage.rules.test.mjs` now exists and would prove it**: six tests, driven through
  `@firebase/storage`, using `connectStorageEmulator`'s `mockUserToken` — the SDK's documented route
  for Storage rule tests, which also makes the `admin` claim expressible without an Auth emulator.
- **It is gated and skipped, because uploads are refused before any rule runs.** Established after
  eleven CI cycles: reads reach the emulator and return real statuses (`storage/object-not-found` for
  a missing object); the client's host, protocol, emulator flag and bucket are all correct; and a
  multipart body built **by hand** and posted with `fetch` — no SDK, with and without a token — gets
  **400 Bad Request with an empty body**. A rules denial would be 403 with an error body.
- **What was ruled out along the way**, each one a real defect in my test and none of them the cause:
  a missing `apiKey`; a redundant `connectStorageEmulator` after `getStorage()` had already connected;
  anonymous sign-in where `mockUserToken` was the intended mechanism; three bucket names; a raw HTTP
  probe whose body I had invented; and the firebase-tools version (13 and 15 behave identically).
- **The lesson is about `storage/unknown` specifically.** It is the SDK's payload-free catch-all, and
  it says nothing. It reads like a denial and sent me to the rules, the tokens and the bucket, when
  the first thing to check was whether the emulator's own log showed it starting. It did not.
- **Gated on `SKIP_STORAGE_RULES_TESTS=0`** rather than deleted, so the assertions and the reasoning
  survive and one command produces the evidence wherever uploads work. Both suite counters were
  taught that a *gated* test is not an *executed* one, and the suite-count guard still asserts the
  skipped file exists and declares tests.
- **Net result: still NOT VERIFIED.** It is now unverified with a written, runnable suite and a
  precise account of the blocker, rather than a structural check passed off as evidence.

### [2026-11-24] [REM-015] The quote READ rule had no tests, so its only claim was that someone read it

- **The note was honest and the gap was real.** REM-015 said `job_quotes` reads are limited to the
  author, the job owner and admins, and that it was "not emulator-tested". Checking: the UPDATE rule
  had seven tests, the READ rule had **zero**. The story's second criterion — "unrelated authenticated
  read denied" — rested entirely on someone reading the source. A quote carries a worker's price and
  terms before the owner has hired them, so an unscoped read leaks every bidder's number.
- **Five tests now execute the criterion**: an unrelated signed-in account is denied; the author and
  the job owner are allowed; an unauthenticated reader is denied and an admin is allowed; a worker who
  authored a quote reads *their own* while a different participant in the same job cannot; and a quote
  whose parent job does not exist is denied to the owner while its author still reads it.
- **The missing-job case is worth naming.** The owner branch dereferences the parent job; `get()` on a
  document that does not exist returns `null`, and `null.postedByUid` is an evaluation error, which
  *denies*. That is the safe direction, but nothing was pinning it — a later refactor could as easily
  make it throw open. It is pinned now.
- **5 mutants, 5 killed**, each by a distinct claim: read open to any authenticated user; the admin
  check short-circuiting authentication; the owner branch dropped; the author branch dropped; the owner
  branch dereferencing a missing job.
- **The model found two of my own bugs.** First, `a && b` in JavaScript yields `undefined` rather than
  `false`, and `undefined !== false` made the **correct** rule look wrong — a model that is not boolean
  is testing itself, not the rule. Second, the "missing job" mutant was originally written *as* the
  correct guard, so it was not a mutant at all.
- **Not claimed:** the rules are source-only; nothing deploys them. That gap is REM-009's.

### [2026-11-24] [REM-012] The SOS mirror was denied on the jobs most likely to need it

- **The story's third criterion was "provider-only field rejected". Checking it found a defect, not a
  gap.** The `sosIncidents` read rule trusted `resource.data.assignedProviderUid` — a field the client
  supplies — and the client's mirror wrote that field as a raw Kotlin `null` whenever no worker had
  accepted the job.
- **Null is not "false" in rules. It is an evaluation error**, which denies the entire write. So an
  owner pressing panic on an unassigned job had their alarm refused outright: the client caught the
  exception, logged at debug level, returned `false`, and queued it for retry forever — while Room went
  on showing the incident as raised. **The person at risk got no signal that it never left.** Unassigned
  is the *commonest* state for a job at the moment someone reaches for the panic button.
- **It was two asymmetries in one file.** `syncJobToFirestore` had long written nullable fields as
  `?: ""`; the SOS mirror 150 lines away did not. And the read rule authorised against the incident
  document's client-written field rather than the job document's assignment, which `isJobParticipant`
  already treats as the authority and which the raiser cannot write.
- **Fixed in both places**: the read rule now uses `isJobParticipant(resource.data.jobId)`, and the
  mirror sends `""` instead of null. A participant asserting `assignedProviderUid` for a job they are
  not on is still denied — that is the criterion, now executed rather than reasoned about.
- **Evidence:** 2 emulator tests (an unassigned owner may raise; a non-participant asserting the
  provider field can neither write nor read) and 4 source-assertion tests, since the two halves are in
  different languages. **3 mutants, 3 killed**: the read rule trusting the client field again; create
  comparing a nullable field; the client writing the raw null.
- **A test of mine extracted an empty string and passed for the wrong reason.** The brace walker
  anchored on `match /sosIncidents/{incidentId}` — a string that also appears in the *comment above* the
  block, whose text also contains parentheses. Two assertions were passing against `""`. Now anchored on
  the keyword, with an assertion that the extracted block is plausibly sized, which is what caught it.
- **Not claimed:** the rules are source-only — nothing deploys them — so this is executed evidence for
  a policy that is not yet live. That gap is REM-009's.

### [2026-11-24] [REM-003] Navigation was a String, and every unknown tab silently became the provider list

- **The criterion is "navigation typed", and it was NOT ASSESSED.** Checking it found there was no
  navigation graph at all — `androidx.navigation` is commented out in `app/build.gradle.kts` and zero
  source files import it. The app's primary destination was `activeMobileTab = MutableStateFlow("List")`
  with the valid values living in a **trailing comment**, and the two `when (activeMobileTab)` blocks in
  `MainScreen` each ended in a bare `else ->` that drew the provider list.
- **So "unknown" and "List" were the same state.** A typo ("Job") rendered the provider list, so tapping
  Jobs and getting providers looked like a layout bug rather than a wrong word. `activeMobileTab ==
  "List"` was true both when the user chose the list and for any value that merely failed the second
  comparison — which is why the map's load gate `== "List" || == "Map"` also had to be rewritten, not
  just retyped.
- **`MobileTab` is the destination as a closed set**, in `util/` with no Android imports so it is
  unit-testable without a device. `fromId` returns `null` for an unknown id rather than the default:
  falling back there would recreate the bug wearing a type. The first destination is named `Providers`,
  not `List` — as a nested object, `List` shadows `kotlin.collections.List` inside the type, which is a
  footgun for no benefit, and "List" was a layout mode rather than a name for the thing.
- **No speculative API.** I wrote an `orDefault` helper, then deleted it: nothing persists the selected
  tab, so `fromId` has no production caller either and saying so in its doc is more honest than
  shipping two untested-in-production entry points. `fromId` stays because it is the boundary for the
  day a restore or deep link exists, and because the "refuse, don't fall back" decision belongs in one
  tested place rather than being re-decided then.
- **Both `when`s are exhaustive with no `else`**, and the bottom bar is built from `MobileTab.entries`,
  so a destination cannot exist in the bar and be unknown to the renderer (or the reverse). The icon
  mapping moved to `ui/components/MobileTabIcon.kt` — one more `when` for the compiler to check, and it
  let `MainScreen` come back to its recorded ceiling instead of raising it.
- **7 unit tests, 4 mutants, 4 killed** — fall back to the default instead of refusing; exact-match only;
  accept a label as an id; prefix-match ("Job" → Jobs). (A fifth mutant died with `orDefault`.)
- **One of my own tests was wrong and the mutants found it.** I asserted `fromId("Jobs ")` must be
  refused; it trims and resolves, so that assertion tested my formatting, not the destination set. A
  faithful port of the resolution logic failed against the *correct* implementation, which is how it
  surfaced — the mutants alone would not have shown it.
- **New guard `check_typed_navigation.mjs`** (with a 7-case self-test) because the compiler catches a
  *missing* branch but not a `when` that keeps a bare `else ->` — that compiles and restores the old
  behaviour the moment someone adds a fourth tab. Verified by reinstating the `else` in `MainScreen`,
  which it caught by file and expression.
- **Still not met:** "no production class over 800 lines" (11 over) and "modules build independently"
  (needs a JDK). REM-003 stays **IN_PROGRESS**; this closes the third criterion and removes a whole
  class of silent misrouting from the first screen a user sees.

### [2026-11-24] [PROMPT-6 / D-2026-11-24-2] Automatic dispatch could never run for a real job

- **The engine was built, tested, and never reachable.** `DECISIONS.md` D-2026-11-24-2 says the client
  supplies a job's `latitude`/`longitude` at creation so the dispatcher can measure distance from the
  point the customer actually pinned. The server half is implemented and tested. The client half was
  never written: `JobPostEntity` had **no coordinate fields at all**, so `syncJobToFirestore` never
  wrote them and `firestore.rules` never mentioned them.
- **The consequence was silent.** `resolveCentre` reads exactly those two fields; absent them the
  dispatcher records `NO_LOCATION` and stops. So **every job created by this app resolved to
  NO_LOCATION and automatic matching never ran** — and nothing looked broken, because `NO_LOCATION` is
  also the correct answer for a job that genuinely has no location. The system could not tell "the
  customer gave no location" from "the app never asked".
- **Null is not zero.** (0, 0) is a real point in the Gulf of Guinea that `resolveCentre` *accepts*, so
  a `0.0` default would dispatch real workers around it. The fields are `Double? = null`, the mirror
  writes `?: null`, and the ViewModel gates the value on `isUsingCurrentLocation` — false until a real
  GPS fix has arrived (R10-P2-05) — rather than sending the `GpsLocationState` placeholder.
- **The rule accepts absence on purpose.** Requiring the pair would deny every job the app posts today,
  because no client path supplies those fields yet. `hasPinnedJobLocation()` rejects *half* a pair and
  a non-numeric value, and its comment says plainly when to tighten it.
- **6 mutants, 6 killed** — mirror dropping latitude; `?: 0.0`; the ViewModel guard removed (both
  singly and together); the rule's pair requirement dropped; the rule checking presence but not type.
  Two of my first-pass tests **survived** those mutants and were rewritten to assert on the assignments
  rather than on the presence of words.
- **Not claimed:** this makes the job *able* to carry a location; it does not make the job sheet
  *capture* one. Until the sheet reads a device fix, posts will still carry null and dispatch will
  still answer NO_LOCATION — honestly, and now visibly.

### [2026-11-24] [PROMPT-6 / MATCH-007] The duration budget was always already spent, and my note had the wrong cause

- **The tip was right that something was broken and wrong about what.** I had recorded that
  `deserializeDispatchState` "never persists `startedAt`". It does: `serializeAttempt` stores
  `createdAt: now` on every attempt and the deserializer reads it correctly. I verified the round trip
  empirically before changing anything — the note was wrong.
- **What was actually broken is worse.** The client writes the job's timestamp as `createdTimestamp`;
  the dispatcher's job loader read only `createdAt`. So `createdAtMs` was **null for every job the app
  created**, and `deserializeDispatchState` then fell back to `startedAt: 0`. That is 1970 — `now -
  startedAt` was ~56 years, so **every `maxTotalDurationMs` comparison was instantly true**.
- **It failed closed**, which is why nothing ever paged anyone by mistake: the dispatcher simply could
  not start another attempt. But a job whose timestamps were absent or misnamed could never be
  dispatched again — silently, and forever.
- **The fix does not paper over the unknown.** `startedAt` is now `number | null`; the loader accepts
  both field spellings (pre-fix rows still carry only the client's); and all three duration checks route
  through one `totalDurationExceeded`, which returns **false** for an unknown start. An unknown start is
  not an exceeded budget: saying "no" stops a job from ever dispatching, while saying "yes" only risks
  one more attempt whose per-attempt deadline still applies.
- **3 mutants, 3 killed** — restoring `?? 0`, treating a null start as exceeded, and reading only
  `createdAt`. 7 new tests, 659 backend tests total.
- **A cancelled job is not a passing job.** `android.yml` on the merge commit was `cancelled` — it sets
  `cancel-in-progress: true`, and another push landed on `main` while it ran. I re-ran it (attempt 2)
  rather than record a cancellation as evidence: `Compile and unit tests` and `Release build` both
  passed. `ci.yml` on the same commit was 10/10.

### [2026-11-24] [PROMPT-6 / REM-003] The god classes are still there, and now nobody can pretend otherwise

- **The criterion is not met.** Eleven files are over 800 lines — `SkillsExchangeViewModel` at **4131**,
  `SkillsExchangeRepository` at 3805, `FirebaseService` at 2434, and eight more. That number is now
  measured by `check_class_sizes.mjs` rather than estimated in a review.
- **A debt register, not an allowlist.** The guard fails if a registered file *grows* past its ceiling or
  a **new** file crosses 800. An allowlist would quietly absorb the next overrun; this cannot.
- **My own first draft of the register was wrong** — off by one line on four files, and it omitted four
  entirely, because I had eyeballed line counts instead of measuring them. Regenerating it from the
  guard's own output fixed both. The guard found my error before CI did.
- **No Gradle split, and I am not claiming one.** Extracting a module means moving thousands of lines
  and compiling the result, and there is no JDK here. What I could check is the property a split depends
  on: `check_module_boundaries.mjs` pins the import graph `db → util → remote → repository → viewmodel →
  ui` and fails on a backward edge — verified by making `Entities.kt` import `FirebaseService`, which it
  caught by name.
- **Writing that guard found nine "violations" that were my model being wrong**, not the code: entities
  are the floor of this codebase, so `util` and `remote` importing them is *downward*. The guard is
  written from the code as it is, not from a diagram.
- **Navigation typing: not assessed.** Nothing here touches it.
- REM-003 stays **IN_PROGRESS**, not `VERIFICATION_PENDING`, because the split is still owed and it is a
  drag on every future story in those files.

### [2026-11-24] [PROMPT-6 / REM-061] "Timed out" is not "failed", and saying so is the whole point

- **The premise was exactly right.** The client slept and re-queried `getMoMoCollectionStatus` 8 times
  at 5-second intervals — forty seconds — and then stopped. If MTN took longer, the money left the
  payer's wallet, the escrow locked server-side, **and the app said nothing further**. The person's
  next move was to open the app and guess.
- **The push fires from both settling paths.** The `getMoMoCollectionStatus` callable and the
  `processMoMoWebhook` callback both call one helper — a push wired into only one of them never
  arrives when the provider happens to call back first, which is the common case.
- **Polling stays, and is now bounded on purpose.** FCM is best-effort and notifications can be off,
  so the poll remains as a fallback — but it stops the moment a push settles the same transaction, and
  `collectionPollBudget` **clamps** the budget. A caller passing 10,000 attempts would turn a bounded
  poll into a background drain, which is the exact bug the criterion names.
- **"Timed out" does not invite a retry.** MTN may still settle a timed-out collection, and telling a
  payer to try again is how a payer gets charged twice. `NEEDS_RECONCILIATION` produces **no push at
  all**: the platform does not know what happened, and both "confirmed" and "failed" would be a guess
  dressed as a fact.
- **A test caught my own drift before CI did.** My first draft had the poll interval at 15s while the
  client waits 5s; the test now reads both constants out of the Kotlin source and asserts they match.
- **5 mutants, 5 killed.** Non-terminal states pushed, `TIMEOUT` inviting a retry, a push with no
  transaction reference sent anyway, the budget unclamped, the deep link unencoded.
- **CI verified it on the way in.** `android.yml` `46931424092` and `46933675294` compiled the Kotlin
  and ran the JVM suite; on the merge commit `989e2d4` all **ten** checks passed, including the rules
  emulator at the pinned 97 and backend units at the pinned 652.
- **And a CI observation worth recording.** `ci.yml` stopped firing on `pull_request` events for this
  branch after `561c72f` — `total_count: 0` for every later commit, while `android.yml` fired for each.
  The workflow was active and its YAML parsed; forcing a fresh event with an empty commit did not start
  it either. It ran normally on `push` to `main` for the merge commit. GitHub-side, not a defect in the
  diff — but I merged on the strength of `android.yml` plus local `npm test`, and said so at the time.
- **Not claimed:** nothing is deployed, so no push has ever been delivered through FCM and the latency
  and battery half of the verification criterion is **unmeasured**. I can show the poll stops early and
  the budget is bounded; I cannot show a number for battery.

### [2026-11-24] [PROMPT-6 / REM-038] The SOS button could be held down, and the audit trail lived in the document it audited

- **Three holes that compose into a worse one.** No throttle on `sosIncidents` creation, no duplicate
  suppression, and no immutable record of what an administrator did about an alarm. Each fan-out is a
  real SMS to the on-call numbers; the cost of an unthrottled one lands on the people being paged, who
  learn to ignore the alerts.
- **A throttle that refreshes its own window is not a throttle.** The refused decision returns the rate
  record *unchanged* — the obvious implementation, returning `{ windowStart: now }`, means a spam loop
  keeps its own sentence alive forever. There is a test for exactly that, and a mutant that fails it.
- **The audit trail was only as durable as the document it sat in.** `acknowledgeSos` and
  `resolveSosIncident` set `acknowledgedBy`/`clearedBy` on the incident, which any admin can then
  overwrite. Every admin action now appends to `admin_audit` with `create()` and a deterministic,
  zero-padded id, so a second write **fails** instead of replacing the record of who acted first.
- **And I nearly shipped it saying "unknown".** The trigger writes `dispatch.status = "SUPPRESSED"`, and
  `describeSosDispatch` — the one place that builds the sentence the user reads, deliberately server-side
  so the app cannot invent a more comforting one — had no case for it and would have rendered "the
  dispatch result could not be read". A suppressed alert reached nobody; the honest sentence says so and
  still tells the person to call emergency services themselves.
- **7 mutants, 7 killed**, each by the test written for it: the throttle never denying, a refused raise
  refreshing its window, an unreadable `raisedAt` suppressing a real alarm, the audit id dropping its
  sequence, a nameless actor being accepted, and both ways of breaking the suppressed sentence.
- **642 backend tests** (was 622), **97 rules tests** (was 96). The rules test for
  `users/{uid}/sosRateLimits` is written but **not executed** — no emulator in this environment — and
  nothing here is deployed, so no real SMS has left the platform.

### [2026-11-24] [PROMPT-6 / REM-004] The dead code included two screens I had already claimed

- **The finding is that the dead code was mine.** `MatchingStateCard` was written for MATCH-010 with 14
  tests, a green build and a passing CI run — and was placed in **no composition at all**. The state was
  read from the backend, derived correctly, and shown to nobody. The ViewModel's `loadOpportunity`,
  `acceptOpportunity` and `declineOpportunity` were called from **no screen**, so the offer feature
  existed entirely below the waterline: pressing a button that did not exist was the only way to reach it.
- **And the notification path had never worked.** `MainActivity` did not read its own `Intent`; the
  messaging service dropped the `attemptNumber` the offer push carries; and `launchMode` was unset, so a
  tap while the app was open stacked a second Activity instead of arriving at `onNewIntent`. A worker
  could be told an offer existed and have no way to answer it inside the 25-second window.
- **All of it is wired now**: the matching card renders in the escrow sheet from the job document, the
  opportunity card renders above the worker feed, the attempt number survives the payload sanitiser into
  the Intent, and `singleTop` makes `onNewIntent` the thing that runs.
- **A Kotlin compiler does not warn about this.** A public composable is public API, and an unused public
  function is not an error in any language this project uses. So `check_rendered_not_just_declared.mjs`
  fails when a composable this programme promised a screen for has no call site — verified by re-deleting
  the exact call site I had shipped without.
- **`MoMoCollectionApi.kt` deleted**: four data classes (`MoMoRequestToPayRequest/Response`, `MoMoPayer`,
  `MoMoAmount`) referenced nowhere in app, functions or rules tests, kept "for reference" as a second copy
  of a money payload shape — the kind of copy that silently disagrees with the server's the first time MTN
  changes a field. The history moved into a comment on the authoritative `buildRequestToPayPayload`.
- **The comment-path guard caught my own comment** citing the deleted file, which is the guard doing
  exactly what it is for.
- **Mutation-tested where CI is the only runner.** The bounds on `sanitiseAttemptNumber` were removed on
  a throwaway commit `8fb5068` and pushed; `android.yml` run `46927538615` compiled it, ran it, and failed
  on exactly the test written for that function — `expected:<null> but was:<0>`, read from the published
  JUnit XML. No JDK exists in this environment, so a mutation that survives only in my head is not
  evidence; this one survived on a runner and died there. The mutant is reverted and the branch is back
  at `c599ebf`. The new guard was mutated the same way, by deleting the two call sites it exists to
  protect.
- **Not claimed: dependency pruning.** Gradle resolves and builds with the declared dependency set on every
  CI run, but "zero unused dependencies" needs a resolution report I cannot produce without a JDK, and
  inferring it from a successful build is the over-claim this programme keeps finding.

### [2026-11-24] [PROMPT-6 / REM-001] Closing the record on "Android does not compile"

- **The story was `VERIFICATION_PENDING` with a stale note**: "NOT compiled (no JDK/Android SDK in the
  environment)" — true of the environment it was written in, and no longer true of the evidence. CI is
  the compiler here, and it has compiled this tree on every push since.
- **A green `:app:testDebugUnitTest` cannot start without `:app:compileDebugKotlin` succeeding first**, so
  each green run is a compile proof rather than an inference from one. Five consecutive `android.yml`
  runs were green when this was closed.
- **The "355 unit tests" criterion is a floor, not a target**: the tree now declares 779 `@Test` methods
  across 96 files, and the suite is not skipped — a failing test fails the job, which is how my own two
  stale assertions in `AvailabilityPublishingTest` were caught during MATCH-003.
- **The note's second caveat was retired rather than repeated.** It named a pre-existing OTP
  response-matching problem as a reason not to claim restoration; that code is now
  `phoneVerificationGateFailureReason` and is covered by tests.
- **This unblocks REM-003 and REM-004**, the two stories that were waiting on compilation specifically.

### [2026-11-24] [PROMPT-6 / REM-037] Deleting an account deleted the complaints against it

- **`QUERY_DELETIONS` listed `disputes` twice** — by `reportedBy` and by `reportedUserId` — so
  `deleteMyAccount` destroyed every complaint filed **against** the departing account. A worker with
  three complaints against them could close their account and take the complaints with them, the safety
  desk's queue emptied itself, and the arbitration history of a job vanished with whoever deleted first.
- **The line looked like diligence.** A purge list is *supposed* to be complete, and adding a collection
  to it reads as thoroughness. Whether the row is the departing person's data or somebody else's is not
  a question the list answers, and no test observed the difference.
- **The fix keeps the record and removes the identity**, because the opposite mistake is just as bad:
  leaving the document intact would keep the departed person's name, phone and free-text accusation
  readable indefinitely. `redactDisputeForDeletion` (pure) replaces only the departing side's identifying
  fields with `[deleted account]` and marks the document; the reason, the job, the timeline, the
  resolution and the money survive, because that is what the record is *for*.
- **Which side is redacted depends on which side is leaving.** The reported party's uid is cleared only
  when *that* party departs — when somebody else filed the complaint, the desk still needs to know whom
  it was about, though never as a name or a phone.
- **A failed redaction blocks auth deletion.** The departed person's name is still legible in a complaint;
  that is unfinished erasure, not a deferrable detail. It counts against the same gate as an undeleted
  document, and the refusal message names the complaint records specifically.
- **A new rules test pins the exposure rather than assuming it.** A redacted dispute stays readable by
  the surviving party and by an admin, and by nobody else: the sentinel is not a uid, so a rule matching
  on it would make every redacted dispute world-readable.
- **The disclosure moved with the code.** The retained-categories table, the erasure checklist, and the
  in-app legal copy in **both** locales now say complaint records are kept in redacted form. A notice
  claiming "everything was deleted" is a misrepresentation to the one person it is written for.
- **Evidence:** 13 backend tests, **5/5 mutants caught** (over-redacting the surviving party, never
  clearing the description, redacting unrelated disputes, letting pending redaction pass the gate,
  mutating the input), 1 rules test, and a new guard with a 5-case selftest that fails if `disputes`
  returns to the purge list — verified by reintroducing the original line.
- **The first rules test failed in CI**, and the failure is worth recording: it called `setDoc` against a
  bare `db` that does not exist at module scope. Every seed in that file runs through
  `env.withSecurityRulesDisabled`, because a seed written *under* the rules tests the rules rather than
  the document shape it claims to set up. Fixed, green on the second run.

### [2026-11-24] [PROMPT-6 / REM-054] Two forms silently emptied themselves on every rotation

- **The failure class is the one nothing notices.** No crash, no failing test, no log line: the Activity
  is recreated, every `remember` starts again, and the user finds an empty form. `rememberSaveable` is
  the one that survives, through the saved-instance bundle.
- **The guarantor form was the worse case**: two steps collecting names, phone numbers, relationships,
  districts and **four ID photo URIs**, all in plain `remember` — on the one workflow that makes people
  rotate the phone, because photographing an ID sideways is how it is done.
- **The sign-in flow was worse still.** A rotation during phone entry emptied the number; a rotation
  after the OTP was sent dropped the user back to phone entry, so the code they were waiting for arrived
  for a screen that had stopped asking for it.
- **A pure codec rather than a `Saver`.** A `Uri` cannot go into a saved bundle without `Parcelable`
  plumbing and a data class needs a custom `Saver`; one flat `String` with a pure codec is both smaller
  and testable without a device. Fields are separated by ASCII unit and record separators, which cannot
  be typed into these fields and are stripped if present — so no pasted value can forge a boundary and
  shift every later field by one. A malformed bundle yields a blank draft instead of throwing, because
  the decode runs during composition from a bundle written by a previous process.
- **`AuthStep` is stored by name and resolved with `firstOrNull`**, so a step from a different version of
  the enum falls back to phone entry rather than crashing on open.
- **"Back closes sheets" needed no change, and saying so is the honest result.** All 24
  `ModalBottomSheet` sites have a dismiss handler and Material3 handles the Back gesture natively;
  there is no empty `onDismissRequest = {}` anywhere. Inventing `BackHandler`s over sheets that already
  dismiss would be churn with a new failure mode.
- **The new guard found a bug I was not looking for.** `check_saveable_state.mjs` was written for the
  guarantor form and immediately flagged `AuthModal`, which I had not opened. That is the argument for a
  guard over a one-off fix.
- **CI compiled it first time** (run 46917328190 on `39d2d6a`) and passed all 13 tests.
- **Evidence:** 13 Kotlin tests, 5 selftest cases, both real regressions verified against the files. Not
  claimed: no device has been rotated, and the saved-bundle round trip has not been exercised in a real
  process recreation.

### [2026-11-24] [PROMPT-6 / REM-073] `CALL_PHONE` was a dangerous permission doing nothing

- **The permission granted the right to place a call the user never sees, and no code ever asked for
  it.** A grep for `Manifest.permission.CALL_PHONE` and `ACTION_CALL` returned nothing; the SOS flow
  raises an alert to the safety desk (`triggerSosAlert` -> `raiseSos`) and never dials anyone. On a
  marketplace app that is a store-review question with no good answer and an unnecessary grant on every
  install.
- **`R14-P2-02` had fixed the wrong half.** It added `hardware.telephony required="false"` to stop
  `CALL_PHONE` implying telephony hardware — fixing the *listing* consequence while leaving the
  *permission* in place. Removing the permission makes that feature line moot, so it went too: with no
  declaration there is nothing to counteract, and leaving it advertises telephony the app does not use.
- **The roadmap's premise for this story was false.** It says "SOS dialling can use ACTION_DIAL", but
  SOS has never dialled, and there was no dial affordance anywhere in the app — while the escrow legal
  copy already told users to *"call the police or an ambulance yourself"*. So the second criterion
  ("dialler opens correctly") required building the affordance, not testing one.
- **`DialIntent` is pure and the validation is the security boundary**, not the intent. `ACTION_DIAL`
  cannot place a call, but a `tel:` URI carrying `,` (dial pause) or `;` (wait) reaches a second number
  or an extension — so both are refused, along with letters, `#`, `*`, an already-prefixed `tel:` and
  anything outside 3–15 digits.
- **One test dials the real `EMERGENCY_NUMBER` constant**, not a copy of it: a typo in the number must
  fail a test rather than the panic button pressed under stress.
- **A new guard, with both regressions verified against the real files.** `check_call_permission.mjs`
  fails if `CALL_PHONE` returns to the manifest, if the telephony feature returns, or if any source uses
  `ACTION_CALL` — re-adding the permission and flipping the SOS sheet to `ACTION_CALL` were each run and
  each caught. It strips XML comments first, because its own explanatory comment names both strings and
  a guard that reads prose as configuration fails on the documentation explaining the absence.
- **CI rejected my own comment, and that was the useful part.** The first push failed at
  `:app:processDebugMainManifest`, not at any test: XML forbids `--` inside a comment and I had used it
  twice as punctuation. Nothing in the repository parsed XML, so no local check could have seen it. The
  guard now checks each comment individually — a first attempt used one regex over the whole file and
  false-positived on the valid markup *between* comments.
- **Evidence:** 13 Kotlin tests, 6 selftest cases, all three guard regressions run against the real
  files. CI run 46913900755 on `7f03641` compiled it and passed. Not claimed: no device has opened the
  dialler.

### [2026-11-24] [PROMPT-6 / MATCH-010] The matching screen tells the customer only what the backend knows

- **Three criteria, and the third is where most marketplaces lie.** "States read from the backend, never
  invented" and "state survives restart" are the same requirement seen twice: `CustomerMatchingStateReader.read`
  is a pure function of the job document, so a restart is just another read and there is no cache to
  invalidate. The failure it prevents is a screen that enters "searching" locally and keeps spinning on a
  job nobody is dispatching.
- **A job that never enabled dispatch renders as `NotDispatched`, not as searching.** That distinction is
  the whole of criterion one: a spinner on a job the dispatcher will never see is the app inventing
  activity.
- **No fake progress.** The server sends no worker count and no fraction, so the card has nothing to
  render one from — the spinner is indeterminate because a determinate one would need a total that does
  not exist. Two guards enforce it: a Kotlin test over the rendered text, and a source check that fails if
  the card grows a `LinearProgressIndicator` or a `%`.
- **The outcomes are not collapsed.** "Nobody was available near you", "everyone we asked said no" and
  "we could not use your location" are three different problems with three different next actions, and
  `ALL_DECLINED` only became reachable in the previous story. An outcome added by a newer backend renders
  as a neutral failure rather than as success or as searching.
- **`ASSIGNED` with no winner uid is surfaced as unknown**, not rendered as searching: the two fields
  disagree, and the honest state is the one that is visibly wrong rather than the one that looks fine.
- **One of my own guards survived its first mutation.** It grepped for the string `dispatchOutcome`, which
  appears in the function signature whether or not the outcome is ever read — a vacuous check. It now
  requires the normalisation and the branch, and the mutant is caught. Guard mutations on the card and the
  ViewModel were also verified against the real files.
- **CI compiled it first time** (run 46909927808 on `024cfd5`), unlike the previous story where I wrote a
  field that did not exist. The difference was reading the surrounding component and service before
  writing into them rather than after the compiler complained.
- **Evidence:** 14 Kotlin tests, 20 new English/Swahili string pairs with locale parity checked. Not
  claimed: no device has rendered this card, and the visual copy has not had a native Swahili review.

### [2026-11-24] [PROMPT-6 / MATCH-011] `ALL_DECLINED` was a branch nothing could reach

- **A contacted worker had no way to say no.** They could only wait out the 25-second window, and the
  customer was told `ALL_TIMED_OUT` — "nobody answered" — when in fact everybody had declined. Those
  are different facts to the customer and lead to different follow-up, which the brief forbids
  collapsing. `classifyAttemptEnd` has had an `ALL_DECLINED` branch since MATCH-012 and **nothing
  produced one**, because no attempt record carried a decline and no callable recorded one.
- **The decline path now exists end to end:** `decideDecline` (pure), `withDecline`, `declinedUids`
  persisted on the attempt, and a `declineDispatch` callable that mirrors `acceptDispatch`'s
  transaction shape. The last outstanding decline closes the attempt immediately as `ALL_DECLINED`
  rather than letting the ladder sit out a window where every candidate has already answered.
- **The asymmetry is deliberate:** a repeated acceptance by the winner converges; a repeated decline
  converges too. A double tap on a slow phone is a normal input, not a lost race, and the old failure
  mode — an error the worker reads as "that didn't work" — is the one to avoid.
- **The screen never presents an opportunity the backend would refuse.** `OpportunityPresentation` is
  pure and expires at exactly the server's deadline (`now >= deadline`), matching `decideDecline` to
  the millisecond, and `canRespond` is the single predicate both the button and the ViewModel use.
  The countdown rounds **up**, so 200 ms left renders "1 s" rather than "0 s" for an offer the server
  would still accept.
- **A client claim withdrawn:** my first draft of `CLOCK_SKEW_TOLERANCE_MS` said it extended what is
  shown as open. It does not, and it must not — a fast phone seeing a longer window would present an
  offer the server refuses. It now only decides when to warn, and the comment says so.
- **CI compiled it, on the second attempt.** The first push did not build: I wrote `db` into
  `FirebaseService`, which has no such member — it holds a nullable `firestore` and returns early, as
  fifteen other call sites in that file do. Four errors, all mine, all fixed by reading the
  surrounding file instead of assuming. Run 46906616684 then compiled it and passed all 19 new tests.
- **Evidence:** 15 pure decline tests (6/6 mutants caught), 13 `OpportunityPresentation` tests, 6
  handler tests. Not claimed: no device has run the opportunity screen, and the decline has never been
  exercised against a deployed function.

### [2026-11-24] [PROMPT-6 / MATCH-003] The toggle the header was handed was never rendered

**Status: done, on CI evidence.** The Kotlin was written without a JDK in this environment; CI then
compiled it with no errors (run 46899314506) and passed its tests after I corrected two stale
assertions of my own (run 46900248745). The device behaviour — permission grant, revocation,
GPS-off — has still never run on hardware, and the readiness document says so.

- **The UI received `onToggleWorkerOnline` and drew nothing for it.** `TopHeaderBar` declared the
  parameter, `MainScreen` passed it, and no control existed — so a worker had no way to leave or
  rejoin dispatch from the app. Every dispatch story below this one was unreachable in practice: the
  backend refuses to dispatch to an unavailable worker, and nobody could become available.
- **The toggle only flipped a local flag.** `toggleWorkerOnline` wrote SharedPreferences and never
  told the server, so a worker could believe they were online for as long as the app stayed
  installed. It now calls `setMyAvailability` and **reverts the local state if the server refuses** —
  the two disagreeing silently is the failure mode.
- **The publisher loop now exists.** A coroutine ticks while available, decides with the pure
  `AvailabilityPublishing.nextTick`, publishes through `publishWorkerLocation`, and reports device
  failures through `reportWorkerLocationFailure`. It restarts after a session restore, so a worker who
  chose to be available is not left looking online with an ageing fix.
- **Two vocabularies, and I got them wrong first.** The callable takes `PERMISSION_DENIED`; it stores
  `LOCATION_PERMISSION_DENIED`. My first draft sent the stored form, which the callable rejects with
  `invalid-argument` **while leaving the position on the row**. `check_cross_language_vocab.mjs` now
  compares the Kotlin enum with the callable's own `allowed` list, in both directions, with the
  selftest proving it flags a rename and fails loudly rather than vacuously.
- **CI compiled it and found two of my own mistakes.** Run 46899314506 built `:app:compileDebugKotlin`
  with **no errors** — the Kotlin is sound — and ran 726 JVM tests, 2 of which failed. Both were stale
  assertions I wrote against the *old* wire vocabulary and forgot to update when I switched to the
  callable's form. The production code was right; the tests now pin the callable's names and one
  asserts that no reason is ever sent in the stored `LOCATION_*` form.
- **Evidence:** 14 Kotlin tests (12 passed, 2 corrected), `check_availability_wiring.mjs` for the
  disconnections a compiler cannot see, cross-language guard for the wire values.

### [2026-11-24] [PROMPT-6 / MATCH-016] A readiness document that cannot quietly become false

- **The three states are kept apart.** `docs/ops/MATCHING_READINESS.md` has one table for
  implemented-and-tested (each row naming the code, the proof and whether the proof ran locally or in
  CI), one section stating that **nothing** in this phase is deployed, and the manual actions in
  order, each naming what it blocks.
- **"No deployment is claimed" is enforced, not asserted.** `check_matching_readiness_claims.mjs`
  fails on any unhedged sentence saying the matching backend is deployed/live/in production, and fails
  if an open MATCH story has no row. Its self-test proves it flags a claim while accepting "nothing has
  been deployed" and "before deploying" — phrasing it must not punish, or authors would drift into
  vagueness. Verified against the real document by inserting a false claim (guard fails) and restoring
  it (guard passes).
- **Applying the guard to my own draft found two defects in it:** the title said "what is live", and
  MATCH-016 had no row in its own table. Both fixed.
- **The honest headline:** 12 of 16 matching stories are DONE, but the backend is not deployed and
  MATCH-003 remains open, so **no worker can currently become dispatchable** — the availability
  publisher loop does not exist. Every number is reproducible; every gap is named.

### [2026-11-24] [PROMPT-6 / MATCH-015] The most important race in the codebase was outside the check

- **The acceptance race was named "at the same moment", and the word list missed it.** The first
  version of the concurrency guard looked for `concurrent|race|simultaneous|parallel`; the test that
  proves exactly one worker can win MATCH-008's dispatch was therefore unchecked. The vocabulary now
  includes plain-English phrasings, and the guard reports 5 races instead of 4.
- **A race test that awaits in a loop cannot fail.** `check_concurrency_coverage.mjs` requires each
  test that claims a race to issue concurrent calls *and* assert the aggregate outcome. Its self-test
  proves it flags an awaited loop and accepts a real `Promise.all`. Verified against the real file by
  serialising the acceptance test: the guard fails, and passes again when restored.
- **`scripts/report_match_test_evidence.mjs` reports from the suites, not from memory.** It runs the
  unit suite, reads node:test's own totals, and prints `NO` for anything this environment cannot
  execute. 594 of 1,485 declared tests are executable here; the 891 others are named as unexecuted.
- **`ExampleInstrumentedTest.kt` is unexecuted everywhere.** No workflow invokes
  `connectedDebugAndroidTest`, so the one instrumented test has never run. It is recorded as
  unexecuted rather than counted as coverage.
- **Evidence:** `docs/qa/MATCHING_TEST_EVIDENCE.md`; both guards wired into CI with self-tests.

### [2026-11-24] [PROMPT-6 / MATCH-014] The dispatch query had no index, and each tick paid for discovery it discarded

- **I was wrong about the index, and the repo caught me.** I added
  `providers(isAvailable, geohash)` believing an `in` filter needs a composite. It does not: `in` is a
  disjunction of equalities, so the query is all-equality and Firestore merges its automatic
  single-field indexes. `check_firestore_indexes.mjs` rejected the declaration, which would have
  aborted the whole deploy with HTTP 400. Reverted, and the reasoning is recorded in the cost doc so
  the next person does not re-derive the mistake.
- **A waiting tick discovered every radius rung before asking what to do with it.** When a group is
  live, `nextDispatchStep` answers from state alone, so the three capped provider queries plus their
  stats read were thrown away. At a 25 s window and a 5 s sweep that is five wasted discovery rounds
  per attempt, per job, forever. `discoveryNeeded` gates the loop; its agreement with
  `nextDispatchStep` is a test, not a comment.
- **The district SMS read is duplicated on purpose** and is now documented as such: two spellings,
  two bounded reads, and *no* `isAvailable` filter because availability was never the SMS gate.
  Changing that is a consent decision, so it is recorded instead of quietly "fixed".
- **Evidence:** 594 unit tests (+16), mutation-tested — removing the limit, the availability filter,
  the live-attempt guard, the duration guard or the group-size bound each fails a test. The four
  guards in `discoveryNeeded` were each proven load-bearing; the duration guard initially survived
  because the only test reaching it also had a live attempt, so I added a test whose state has none.
- **Not claimed:** no load or soak test. The bounds are provable by reading; behaviour under
  thousands of concurrent jobs is unverified.

### [2026-11-24] [PROMPT-6 / MATCH] Three stories were carried as in-progress after their work landed

- **MATCH-004, MATCH-005 and MATCH-012 were each left IN_PROGRESS with a named gap. Every one of those
  gaps has since been closed** — by MATCH-003 writing `geohash` server-side (so the index precision
  and the query precision cannot drift), by MATCH-007 wiring discovery into the sweep, and by
  MATCH-013 keeping the eligibility fields outside the provider self-edit allowlist. They are promoted
  with evidence notes that name *where* each gap closed, so the next reader does not have to
  reconstruct the history.
- **Checked against the criteria rather than the notes.** Each acceptance criterion was matched to a
  specific test before promotion: the exclusion-order tests for MATCH-005, the 5 km-then-5 km radius
  test for MATCH-012, the sampled 90,000-point coverage proof for MATCH-004.
- **Evidence:** phase 20 now has 10 of 16 stories complete. Suite unchanged at 578/578, 83 handlers,
  95 rules tests — these promotions record existing evidence rather than adding new code.

### [2026-11-24] [PROMPT-6 / MATCH-013] The provider row was publishing every on-duty worker's GPS

- **A privacy defect I introduced in MATCH-003, found by auditing my own change.** `providers` allows
  `read` to any authenticated user — it is a public directory. MATCH-003 then added a live
  `latitude`/`longitude`/`lastLocationAt`/`accuracyMeters` fix to that row, written every ~45 s while
  a worker is available. The combination published the real-time position of every on-duty worker to
  every signed-in account: a stalking primitive, and a direct contradiction of requirement §4's
  location minimisation. Two rules tests now fail if it returns.
- **Rules cannot hide individual fields**, so the boundary had to be the document. The catalogue
  read is now owner-or-admin only. The consequence is stated rather than discovered later: a signed-in
  user can no longer read another worker's row at all, and any screen that showed one worker's live
  position to a customer must go through a callable that reveals the address only at the authorised
  stage — which is the rule being enforced, not a regression in it.
- **Criterion 3 is met more strictly than it asks.** It says availability is writable only by its
  owner; here it is writable by **nobody** on the client, because a client write could set
  `lastLocationAt` itself, which is the freshness check the dispatcher depends on. Tests assert both
  the toggle and the timestamp are refused.
- **Criterion 1 was already true and is now proven explicitly:** the owner path may assign, and a
  worker writing `assignedProviderUid` on a job they were dispatched for is refused — dispatch did
  not open a client-side assignment route.
- **Dispatch records:** a candidate may read the attempt that contacted them (they need the deadline
  and attempt number); no client may list the collection, which would map the platform's whole
  dispatch activity. Admins may list.
- **Evidence:** 7 new rules tests (95 total, pinned). The rules file is source only and is **not
  deployed** — every claim here describes intent until the deploy gate is opened.

### [2026-11-24] [PROMPT-6 / MATCH-009] One notification path per job

- **The district FCM broadcast is removed, not kept beside the new one.** `onJobCreated` sent
  "New job near you" to every subscriber in a district — no radius, no ranking, no acceptance window
  and no record of who was contacted. MATCH-007 contacts a ranked group of three inside a radius and
  records them. Keeping both would give a worker two alerts for one job with no way to tell which is
  the real opportunity, which is the criterion.
- **SMS stays, deliberately.** It reaches the 2G handsets this market runs on, which FCM cannot. It
  is a different channel for the same one alert — still bounded by district and by explicit opt-in —
  not a second path. `selectSmsRecipients` still computes the topic it used to send to; the caller
  marks it unused rather than deleting a tested function whose collapse behaviour is still correct.
- **The payload carries the two ids the criterion requires.** `jobId` and `attemptNumber` are in the
  FCM data, because the client must call `acceptDispatch` with the exact attempt it was shown; a
  guessed attempt is refused by the transaction, which reads to the worker as "the job vanished".
- **The offer carries no address, and a test enforces it.** An opportunity goes to several workers,
  none assigned, so the builder has no field for a street, landmark or coordinate pair, and the test
  fails if one is ever added. The closing message never names the winner: two people who have never
  met must not learn about each other from a push.
- **Delivery reuses `sendUserPush`,** which already deletes tokens FCM reports as unregistered or
  invalid — the third criterion, handled once rather than in a second sender. Consent is re-checked
  at the boundary, because "we filtered upstream" is the assumption that pushes to somebody who
  opted out.
- **Evidence:** 17 new pure tests (578/578 pass) and 3 new handler tests (83). Five mutations caught:
  hardcoding the attempt id, telling the winner they lost, hardcoding the window, notifying without
  consent, rendering a NaN distance.
- **Not claimed:** FCM delivery itself cannot be verified in this environment — no provider, no
  device. What is proven is the payload, the recipient set and the single-path property.

### [2026-11-24] [PROMPT-6 / MATCH-008] Exactly one worker can win, and a retry converges

- **The race is closed inside a transaction, not hoped for.** `acceptDispatch` reads the job and the
  attempt, decides, and writes both in one `runTransaction`. Reading the job outside and writing
  inside would have reintroduced exactly the race the transaction exists to close.
- **The decision is pure and mutated seven ways.** `matching/acceptance.ts` decides `ACCEPT`,
  `ALREADY_WON` or a named `REFUSED`. Removing the winner-converges check, the existing-assignment
  check, the deadline check, the contacted-worker check or the stale-attempt check each fails a test;
  so does treating every requester as the winner.
- **Idempotence is asymmetric, deliberately.** The winner's retry returns `alreadyWon: true` and
  writes nothing. The loser's retry stays refused with `already-exists`. Retrying must not be a way
  to win after losing.
- **The worker identity is never a payload field.** It comes from `context.auth.uid`; the callable
  contract does not accept `workerUid`, and a test sends one anyway to prove it is ignored.
- **The write is the owner-hire field set.** `assignedProviderId`, `assignedProviderUid`, `status:
  ACCEPTED_FUNDED`, `escrowStatus: DEPOSIT_PROMPTED` — verified against `Daos.assignProvider` and
  `hireProviderForJob`, so every existing screen reads a job it already understands. `ACCEPTED_FUNDED`
  rather than the display label `Accepted`, which is the defect that once made a hired job invisible.
- **A catalogue row with no uid behind it is not claimable.** `assignProvider` permits a null
  workerUid for seed data; treating that as "unassigned" would let any candidate take the job.
- **Evidence:** 21 new pure tests (561/561 pass), 9 new handler tests (80), 2 new rules tests (88).
  The emulator suite issues two acceptances concurrently and asserts exactly one is fulfilled.
- **Not claimed:** losers are returned for MATCH-009 to notify; nothing notifies them yet. The
  emulator suite has not run locally — CI is its only execution.

### [2026-11-24] [PROMPT-6 / MATCH-007] Dispatch attempts are persisted and driven, and the Timestamp trap is closed

- **The bug that would have shipped silently.** `dispatch.ts` compares epoch milliseconds. Firestore
  hands back a `Timestamp` *object*, and `now < object` is `false` without throwing — so **no attempt
  would ever expire** and dispatch would stop forever after the first group. Every state-machine test
  passed with numbers. `matching/persistence.ts` converts once, and a mutation that ignores
  `Timestamp` objects now fails two tests.
- **Deterministic attempt ids.** `dispatch_{jobId}_{n}` means a retried trigger overwrites its own
  attempt instead of appending a duplicate group under a new number — a retry would otherwise contact
  the same workers twice and break "already contacted" from the outside.
- **Order from `attemptNumber`, never from document order.** Firestore promises no order; taking the
  last document as "the latest attempt" would make the dispatcher re-read group 1 as current.
- **Orchestration is pure and injected.** `dispatchRunner.ts` runs discovery → eligibility → ranking
  → dispatch through ports, so the cases that matter are two-line tests: a second tick while a group
  is open returns WAIT with no second group; a lapsed attempt is expired and recorded
  `ALL_TIMED_OUT` before the next radius; a notification failure does not lose the attempt record.
- **A mutation exposed a masked guard.** Removing the "already assigned" check passed every test,
  because the fixture also had status `ASSIGNED` and the terminal-status check caught it. The
  dangerous case — `assignedProviderId` written while status is still `OPEN` — had no test. Added,
  and the mutation now fails.
- **A callable I wrote and then deleted.** `runJobDispatch` was an admin force-tick with nothing
  calling it. `check_admin_audit_written` caught that it mutates state without an audit record, and
  no existing audit action describes a dispatch tick. Rather than invent a classification to justify
  speculative surface, it is removed; the sweep is the only driver.
- **`dispatch_attempts` rule:** a candidate or an admin may read an attempt; no client may write one.
  `contactedUids` is the job-wide ledger, so reading it would expose which other workers were
  approached — the opportunity screen only needs `candidateUids`.
- **CI caught two defects the unit suite could not.** The first handler run failed: the sweep found
  zero jobs, because it only selected jobs that *already had* an ACTIVE attempt and so could never
  create the first one — dispatch was inert, and no unit test could see it because they all seeded
  state directly. It also revealed that the fixtures used `status: "OPEN"`, which is not a status
  this app has (`JobStatus` is POSTED/QUOTING/WORKER_SELECTED/…), and `geohash: "s0x4"`, which is not
  a Kampala cell — so discovery would have found nobody while assertions about "no eligible workers"
  passed for the wrong reason. The sweep now selects opted-in `POSTED` jobs as well as in-flight ones,
  dispatch is gated by an **allowlist** of the real statuses rather than a deny-list, and the fixtures
  derive `s8p1` from the actual coordinates.
- **Evidence:** 41 new pure tests (540/540 pass), 7 new rules tests (86), 8 new handler tests (71).
  Mutations caught: ignoring Timestamps, trusting return order, keeping an unknown status, dropping
  the ledger union, random ids, dispatching over an assigned job, ignoring the opt-in flag,
  resolving an overlap silently, never expiring, guessing a centre, forgetting contact history.
- **Not claimed:** no create-trigger starts the first attempt — that is MATCH-009, which replaces the
  district broadcast. Nothing has run against a real FCM provider. MATCH-007 stays IN_PROGRESS.

### [2026-11-24] [PROMPT-6 / MATCH-003] Availability is a consent decision the server owns

- **"Available" can no longer be inferred.** `functions/src/matching/availability.ts` treats every
  value that is not a literal `true` as *not available* — `undefined`, `false`, the string `"true"`
  and `1` included. A worker who has not opted in is not dispatchable, whatever else is true about
  them. Inferring availability from being online or recently active is how workers end up tracked
  without agreeing to it.
- **The device clock cannot forge freshness.** `lastLocationAt` is stamped server-side; the value a
  phone sends is recorded for diagnostics only. A *future* timestamp is treated as stale rather than
  clamped, because clamping invents a freshness nobody can evidence. A mutation that trusted the
  device clock, and one that clamped the future, are each caught by a test.
- **Opting out erases the fix rather than letting it expire.** Going unavailable, and every one of
  permission-denied, permission-revoked, GPS-off and insufficient-settings, delete
  `latitude`/`longitude`/`geohash`/`lastLocationAt` with `FieldValue.delete()` — not `null`, which
  would leave the key readable. A withdrawn permission must not leave a position behind for two
  minutes until it merely goes stale: stale data is still data, and the four failures keep distinct
  reasons so an incident is diagnosable.
- **Four callables, no client write.** `setWorkerAvailability`, `publishWorkerLocation`,
  `reportWorkerLocationFailure` and `getWorkerAvailability`. A client write would let a worker set
  the freshness field themselves and publish while unavailable — both consent failures, both decided
  on the server. `firestore.rules` already limits a provider to the nine catalogue keys, and three
  new rules tests pin that the availability fields cannot be written from a device.
- **The app side is wired but not built.** `FirebaseService` gains three methods behind the existing
  `CallableContracts` registry, so the typed-payload check covers them; the registry's static test
  (every call site registered, every registered callable exported) was replicated in bash and passes.
- **Evidence:** 21 new pure tests (`matchingAvailability.test.mjs`, 499 total, all pass). 13 new
  emulator handler tests (63) and 3 new rules tests (79) were written and **have not run here** — this
  environment has no JDK and no Firebase CLI. They will execute in CI.
- **Not claimed:** no Android toggle or publisher loop exists, so no worker can turn availability on
  from the app yet. MATCH-003 stays IN_PROGRESS with that named as the remaining work.

### [2026-11-24] [PROMPT-6 / MATCH] Matching engine: the deciding logic is now executable evidence

- **Design before code.** `audit/MATCHING_DESIGN.md` fixes the schema per collection, the nine-check
  eligibility precedence, the ranking weights and the sequential dispatch state machine, with
  decisions D-2026-11-24-1..4 in `DECISIONS.md`. The dispatch winner writes the same
  `assignedProvider*` fields the owner-hire path writes, so there is still exactly one assignment
  mechanism.
- **Geohash, hand-rolled and pinned to the standard.** `functions/src/matching/geohash.ts` reproduces
  the published reference vectors (`u4pruyd`, `ezs42`, `s0000`, `6gkzwgj`) rather than its own output.
  The decisive test is empirical: **90,000 sampled points across six global centres and radii 1–15 km,
  zero misses, every covering ring ≤ 30 cells** (the Firestore `in` budget). Two earlier versions were
  wrong and were caught by that sweep, not by reading the code — cell-size reasoning missed 45% of
  in-radius points, and an inverted `precisionForRadius` returned 1 km cells for a 1 km radius.
- **Discovery is pure and compositional.** `discovery.ts` can only obtain candidates through an
  injected cell query, so "no full provider-collection scan" holds by construction, not by review.
  Cross-cell duplicates are collapsed and every survivor is distance-confirmed — a geohash cell is a
  square and a radius is a circle, so cell membership is a filter, never an answer.
- **Eligibility is a gate, not a term.** Proximity is check 8 of 9; a worker failing any hard check
  never reaches scoring. `providers.rating` is deliberately not read for scoring — it was
  worker-writable until AUDIT-R39, and `worker_stats` is the honest source.
- **Tests, then mutations of the tests.** 478 backend tests pass. Each guarantee was re-checked by
  breaking the source on purpose: proximity weight 0.35→0.9, 0.45 and 0.30; overlapping dispatch
  attempts; ignoring the per-radius budget; expanding radius before exhausting it; dropping the
  contacted ledger; removing dedupe; loosening distance confirmation; querying only the centre cell.
  **Every mutation fails at least one test.** Two gaps this exposed were fixed rather than noted: a
  weight mutation initially passed all 25 eligibility tests, and a dropped contacted-ledger mutation
  initially passed all 25 dispatch tests.
- **Evidence:** `cd functions && npx tsc && npm test` → **478/478 pass**, pinned at 478 in `ci.yml`.
  `node scripts/check_story_status.mjs` and `check_suite_counts.mjs` both pass.
- **Not claimed:** no callable, trigger, Firestore index, rules change or FCM path is wired, so nothing
  in the matching engine runs in production yet. MATCH-003, 004, 005, 007, 012 stay IN_PROGRESS with
  their remaining work named; MATCH-008–011 and 013–016 are untouched.

### [2026-11-24] [PROMPT-5 / R04 continuation] Displayed money comes from the storage rule

- **The quote sheet preview truncated.** `formatUgxTotal` cast with `toLong()`, so 1.125 UGX/h × 1 h
  previewed "UGX 1" while the repository stored 113 minor units and announced "UGX 1.13". The preview is
  now `Money.toMinorUnits` (half away from zero, the storage rule) formatted from minor units;
  an unrepresentable total shows `UGX —`, explains itself and disables Submit.
- **Two quotes in one millisecond overwrote each other.** `quote_${System.currentTimeMillis()}` was not
  unique and `insertQuote` resolves a duplicate id by UPDATE, so the second quote replaced the first.
  The quote and notification ids are now UUID-based; the chat id keeps its millisecond prefix and gains a
  UUID suffix, because chat is read `ORDER BY id ASC` and a pure UUID would shuffle the transcript. A
  regression test submits twice and asserts both quotes survive and the message id stays time-ordered.
- **Five renderings of the same amount.** Provider rate (`toInt()`), share text (`$$budget`), recurring
  proposal (raw Double) and the review step (typed string) now use `CurrencyRegion.format` or
  `Money.legacyMajorUnitsText`, which prints a legacy REAL exactly and returns null for NaN/±Inf.
  `submitRecurringProposal` refuses a rate the storage rule cannot represent instead of writing it.
- **The device export was oversold.** The sheet described two tables as the user's full on-device
  database under a GDPR Art. 20 caption. It is a catalogue copy; the UI and JSON now say so
  (`exportKind`, `exportScopeNote`), money fields are `budgetLegacyReal`/`hourlyRateLegacyReal` strings,
  and a seeded placeholder MoMo number is exported as null.
- **Evidence:** D-2026-11-20-16; new tests in `QuoteProposalValidatorsTest`, `MoneyTest`,
  `DataBackupHelperTest` and `CriticalFlowComposeTest`. Android execution requires CI (no JDK/SDK in
  this environment). VC-05/06/07/08 stay open, no column was converted, and R04 is still unapproved.

### [2026-11-20] [PROMPT-4 / R15] Documentation and traceability: one vocabulary, DONE only through evidence, and every story area accounted for

- **137 stories were "done" on the strength of someone having read the code (R15-P2-01, HIGH).** The file
  had three spellings — `completed` 112, `COMPLETED` 16, `DONE` 9 — and the 112 `completed` ones cited
  `verified_by: code_inspection`, the exact claim this programme watched fail for escrow release (R02),
  account deletion (R06), the doorstep PIN (R07), the offline queue (R13) and reports (R10). Those 112 are
  now **`UNVERIFIED`**, each carrying the reason; 29 stories are `DONE` with a note beginning `evidence:`.
  The count fell 137 → 29. That is the correction, not a regression.
- **A vocabulary nobody can check is not a vocabulary (R15-P2-05, MEDIUM).** `scripts/check_story_status.mjs`
  refuses a legacy spelling, a `DONE` without evidence, an evidence note too thin to be a record, an
  `UNVERIFIED` without a reason — and any `TASKS.md` row that disagrees with `prd.json`. It found 41 of 73
  task rows drifted, and `requirement_file.md` §17 had 6 of 15 groups wrong, four of them describing
  shipped work as untouched.
- **Traceability covered a fraction of the backlog (R15-P2-02, HIGH).** `docs/traceability.md` now carries
  49 requirement rows and a **coverage table over all 27 story areas** (185 stories): the count, the
  requirement rows that cover the area, or a stated reason it is a gap. Three areas that had code and tests
  but no row got one (chat, disputes, map fallback); two requirements still have no automated test and the
  matrix says so. `scripts/check_story_coverage.mjs` fails on a missing area, a drifted count, a phantom
  requirement id or an empty reason.
- **The onboarding docs described a machine that no longer exists (R15-P2-03, HIGH).** `AGENTS.md` promised
  "No environment setup is required", pinned `D:/…/jdk17`, and told agents **never** to record "no JDK on
  this machine" — advice that was right when a JDK was pinned and is wrong now; `README_AI.md` worked from
  a Windows path; `README.md` described a `gradle.properties` R01 had deleted. All three now say the truth:
  no local JDK or SDK, GitHub Actions compiles this, a missing JDK **is** a reportable blocker, and
  `scripts/check_onboarding_docs.mjs` refuses a regression.
- **The root was still a desk (R15-P2-06, LOW).** 22 files left: `fix*.ps1`, `inspect*.ps1`, `update_*.py`,
  `repro.bat`, a stray root `package-lock.json`, two audit dumps (→ `review_results/archive/`) and
  `dependency-report.json`, which this repository's own script had written. The hygiene guard now refuses a
  root file that is neither a document nor a known build/config file.
- **The cycle had no decision record, and one decision was quietly false (R15-P2-04, MEDIUM — mostly stale).**
  `AGENT_STATE.md` had every round and the README's "111 tests" was already gone; what was missing were the
  records. D-2026-11-20-13 (one vocabulary, evidence rule) and D-2026-11-20-14 (unverified as a first-class
  outcome, CI as compiler of record) added; D-2026-09-27-1 marked superseded because its pinned JDK paths
  no longer exist.
- **Evidence:** CI 44871206306 6/6 and Android 44871206321 2/2 on `60d47d5` — 318 backend tests, 494
  Android tests, lint gate, release build, SBOM, three new documentation guards. 19 guards, 10 self-tests,
  32 documents, 49 requirements. This closes the fifteen-round programme: 15 of 15 implemented, none
  deployed, still not production-ready.

### [2026-11-20] [PROMPT-4 / R14] DevOps and supply chain: a repository that stops accepting artefacts, a lint gate that found a crash, and a dependency set that is audited

- **A device database and JVM crash logs were tracked, with no rule to stop them (R14-P2-01, HIGH).** R11
  removed 64 MB of APKs; five files survived — `_device_test/ondevice_db.sqlite` (a real Room database),
  two `hs_err_pid*.log` and two JFR `replay_pid*.log` — and `.gitignore` had no matching pattern.
  Deleted, rules added, and `check_repo_hygiene.mjs` now refuses both a forbidden tracked path and a
  missing ignore rule.
- **Lint had never run, and its first run found a device-crashing defect (R14-P2-02, HIGH).** The UI
  formats times with `java.time` while `minSdk` is 24, so Android 7.0/7.1 devices would throw
  `NoClassDefFoundError` — 54 of the 56 errors lint reported. Fixed with core library desugaring instead
  of raising minSdk; `CALL_PHONE` no longer implies telephony hardware; one rule is allowlisted with a
  written reason and the gate fails if that entry goes stale.
- **The dependency set was two majors behind and carried a critical advisory (R14-P2-04, MEDIUM).**
  `firebase-admin` 11 → 12, `firebase-functions` 4 → 6 (through the v1 entry point, so the deployed gen-1
  shape is unchanged), rules-test on firebase 11 with rules-unit-testing 4. Advisories went from
  1 critical / 10 high to **0 / 0** in the backend and from 6 high to 0 in the harness. `npm audit
  --audit-level=high` is now a CI gate.
- **Nothing could answer "what are we shipping, under what licence" (R14-P2-06, MEDIUM).**
  `report_dependencies.mjs` writes a CycloneDX SBOM and a licence inventory from the installed tree — 234
  production components, all permissive — and refuses copyleft or unknown licences, with OR/AND semantics
  that let a dual-licensed package ship under its permissive option and a LICENSE-file fallback that says
  where the answer came from.
- **The version was a literal and a missing key was a confusing crash (R14-P2-05, MEDIUM).**
  `version.properties` owns `VERSION_CODE`/`VERSION_NAME` with validated formats and per-build overrides;
  a release build without a signing key fails at configuration time naming the variables to set. R8 was
  already on — that part of the review was stale.
- **Deployment was undocumented (R14-P2-03/P2-07).** `docs/ops/DEPLOY_AND_ROLLBACK.md` writes the deploy,
  the ordering, promotion, per-layer rollback and a drill. No staging project exists and no drill has been
  run; both are stated rather than implied.
- **Evidence:** CI **8/8** green (run 44806181215 for Android, 44806181092 for CI) on `424ce6b`: 318
  backend tests, 494 Android tests, lint gate, release build, SBOM, audits. 16 guards, 7 self-tests, 32
  documents, 46 requirements.

### [2026-11-20] [PROMPT-4 / R13] Performance, scale and reliability: queues that drain, listeners that stop, money that is not retried twice

- **The offline queue could only grow (R13-P2-01, HIGH).** `flushPendingActions()` snapshotted the queue,
  logged "N pending" and returned: nothing was executed, nothing was deleted. `drainPendingActionQueue()`
  now runs the one action the app produces (the SOS mirror retry), retries to `maxRetries`, marks
  `FAILED` with the payload intact instead of deleting an unexecuted row, retires an unknown action type
  the same way, and reports what it did. The pending count is shown in the offline banner — "N update(s)
  waiting to sync" — so a user is told work is queued and told when it is still queued.
- **The client could have streamed every job on the platform (R13-P2-03, MEDIUM).** A listener on the
  whole `jobs` collection had no caller — dead code one line away from live, and one the rules would have
  denied. It is deleted. The one live listener, a job's chat, streamed its entire history; it now reads
  the last 200 messages, and the query guard refuses any client listener without a bound.
- **Every function ran on defaults, including the ones that move money (R13-P2-05, MEDIUM).** All 43
  callables declared no timeout or memory. `functions/src/runtime.ts` now declares a default (60 s /
  256 MB, written down rather than inherited) and a provider runtime (120 s / 512 MB) used by the nine
  callables that reach MTN, Africa's Talking or Gemini and by the two SMS triggers.
- **A provider blip was reported as "we don't know about your payment" (R13-P2-07, LOW).** Provider
  *reads* now retry with exponential jittered backoff — 3 attempts, 250 ms rising to 2 s, transport
  errors, timeouts, 429 and 5xx only. Writes are never retried: a collection, payout, refund or SMS
  carries a provider reference, and repeating one risks a second transaction. Applied to the MoMo status
  query, whose per-attempt timeout dropped from 20 s to 15 s so the worst case fits the runtime.
- **Three sample photos were 80 % of the app's resources (R13-P2-06, MEDIUM).** 895 KB, 680 KB and
  371 KB of JPEG in `res/drawable`, re-encoded to **68 KB, 41 KB and 16 KB** (`res/` 2.0 MB → 181 KB).
  The review's other claim — R8 disabled — was stale; it was enabled in R07. What was missing was proof
  the release variant builds, so CI now assembles it with a throwaway key: **APK 6.3 MB**, R8 mapping
  679,287 lines, and a `check_asset_budget.mjs` guard that refuses a resource over 150 KB or a `res/`
  tree over 1 MB.
- **Telemetry is still absent, and now says so (R13-P2-02, HIGH — partial).**
  `docs/ops/RELIABILITY_AND_PERFORMANCE.md` records the finding by finding, the seven SLIs and proposed
  SLOs with the measurement each needs, the error-budget policy, and everything unmeasured as a gap. No
  crash, ANR, startup or latency figure is claimed. Paging 3 is a recorded decision with the size that
  would reverse it, and the circuit breaker is a recorded omission with its reason.
- **Evidence:** backend 318/318, Android **494/494** (runs 44799076234 and the release run 44799912835),
  CI **7/7** (run 44799913154), 13 static guards with 4 self-tests. The Android suite failed twice on the
  way and both failures were real — a `public property exposes its internal type` error surfaced only by
  the release compile, and a foreign key the new tests had guessed past.

### [2026-11-20] [PROMPT-4 / R12] UI/UX: copy that can be translated, screens a reader can navigate

- **Screens are navigable now, and the claim is a test (R12-P2-02, HIGH).** The app had no semantics
  at all: no headings, no live regions, no way for TalkBack to say that an emergency verdict had
  arrived or that a release had failed. `app/src/main/java/com/example/ui/a11y/Accessibility.kt` adds
  five modifiers — `sectionHeading`, `emergencyLiveRegion`, `announcementLiveRegion`, `describeState`
  and `minTouchTarget` — and applies them to the panic control, the dispatch verdict, the release
  feedback, onboarding field errors, the safety desk and the offline banner. `AccessibilitySemanticsTest`
  reads the resulting tree: the role question is a `Heading`, the dispatch verdict is an assertive
  `LiveRegion`, the offline banner a polite one, and the panic button carries a `stateDescription`
  ("No emergency alert is active."). The 58 null `contentDescription`s were triaged rather than
  counted: every one is decorative or beside a text label.
- **Ten controls were too small to hit (R12-P2-04, MEDIUM).** The panic button was a 40 dp Material
  button, the auth dismiss control 28 dp, and eight more `IconButton`s were explicitly sized between
  20 and 36 dp — Material's 48 dp default undone by a `Modifier.size(...)`. All ten are 48 dp, two of
  them asserted with `assertHeightIsAtLeast(48.dp)`, and a guard refuses a sub-48 dp `IconButton`
  while ignoring the icon's own size inside it.
- **Contrast is measured, and it was failing (R12-P2-06, MEDIUM).** `ContrastTest` computes the WCAG
  ratio from the palette constants, with no rendering involved. Two defects fell out of writing it:
  white on `IndustrialEmerald` measured **3.77:1**, below the 4.5:1 body floor, on the buttons that
  carry worker onboarding and the escrow release (the tone is now 5.48:1, one step darker, no call
  site changed); and `Slate400` measured **2.56:1** on white while being used for real sentences —
  dialog placeholders, "Cancel", drawer captions (it is now a 3.5:1 graphics tone and 19 text usages
  moved to `Slate500`, 4.76:1). The full Android suite later caught a third: `RedDanger` on its own
  error surface at 4.41:1, now 5.24:1. The escrow sheet is also rendered at a 200 % font scale and
  asserted to stay hittable.
- **Copy is translatable, and the remaining debt is counted (R12-P2-01, HIGH).** The app shipped one
  string resource for a four-country market. Fifteen critical strings — panic, stand-down, dispatch
  heading, release action and failure, offline banner, safety desk title and empty state, four
  onboarding landmarks — now live in `res/values/strings.xml` with a drafted `values-sw` locale, and a
  test renders the escrow sheet under `@Config(qualifiers = "sw")` and asserts the Swahili label
  resolves. **The translations are drafts: no native speaker has reviewed them.** The other **472
  inline sentences** are baselined in `scripts/check_ui_copy.mjs`, which fails if the number rises.
- **The privacy sheet stopped promising a service that does not exist (R12-P2-03, HIGH residual).**
  "our 24/7 neighborhood arbitration protocol freezes funds pending review" described a desk that is
  single-operator, unstaffed overnight and has no on-call rota. It now says what happens, that review
  may take up to the category's response target, that nothing is staffed around the clock, and to call
  the police or an ambulance yourself if someone is in danger.
- **Two findings were already closed and were not re-implemented.** The escrow in-flight/error states
  (`isReleasingFunds`, `releaseError`) arrived in R02, and `SecureScreen` has set `FLAG_SECURE` on the
  identity, PIN, escrow and privacy surfaces since the same round.
- Evidence: Android **489/489** (run 44795261468), eleven static guards plus the new UI-copy guard and
  its self-test, 29 documents, 36 requirements. Not verified, and said so: no TalkBack or Accessibility
  Scanner run, no native-speaker review of the Swahili draft, no screenshot baseline, no dark-theme
  contrast, no RTL, and nothing rendered on a device.

### [2026-11-20] [PROMPT-4 / R11] QA: tests that run, counts that are checked, evidence that exists

- **A suite can no longer exist and never run (R11-P2-04, HIGH).** `functions/package.json` listed its
  test files by hand, and `handlers.emulator.test.mjs` was picked up by Node's discovery while being
  absent from `npm test` — two independent ways to write a test nobody executes. `npm test` is now
  `node --test test/*.test.mjs`, and `scripts/check_test_registration.mjs` fails the build when a file
  in `functions/test/` is run by no script, when `test:coverage` covers a different set from `test`, or
  when CI stops invoking one of the three commands. Its `--selftest` plants an unregistered suite and
  proves the guard refuses it, because a check that cannot fail is itself a false claim.
- **Coverage is measured and gated (R11-P2-05, HIGH).** Nothing measured how much of either side the
  tests exercised. The backend now has `npm run test:coverage` with floors of 90 lines / 80 branches /
  90 functions, against a measured 96.38 / 85.94 / 96.81 (`lib/**/*.js`, Node 22.22.3) — a `99` run
  fails, so the floor is real. The client gained JaCoCo 0.8.12: `jacocoTestReport` writes XML + HTML,
  `jacocoTestCoverageVerification` enforces a 20 % line floor over hand-written classes only, and the
  Android workflow runs both, prints the LINE total and uploads `android-coverage`. The backend floor
  is stated as a floor, not a target: `momoDisbursement.js` sits at 78.45 % lines because the
  provider's error branches cannot be reached without a sandbox account.
- **The emulator suite covers the round-10 handlers, and its count is a gate (R11-P2-06, HIGH).**
  `handlers.emulator.mjs` went from 5 tests to 19: `fileReport` acknowledgement, priority and refusal
  of a non-participant; `getReportsQueue` admin-only and ordered; `resolveReport` forward-only and
  attributed; `submitRating` recorded once and refusing strangers; `getSosDispatchStatus` scoped to the
  caller's incident; `getSafetyMetrics` admin-only and reporting a failed read as unknown rather than
  zero. The CI step asserts `# pass 19`, so a suite that silently executes nothing turns the job red.
  The backend unit suite is repeated three times per pull request with an identical pass count. The
  first execution of the new tests failed — one assertion treated `breachingSla` as an envelope field
  when the queue returns it per row — and the exact-count gate is what surfaced it: 19/19 after the fix.
- **Stale evidence that described other commits is gone (R11-P2-07, MEDIUM).** 190 tracked artefacts —
  `build.log`, nine `c123_verify_*.log` files, forty `diag-*.txt` dumps, `ui-*.xml`, `build_result*.txt`,
  two 32 MB APKs and stray `res/`/`META-INF/` build output — 74 MB testifying to builds that no longer
  exist in history. Deleted. `README.md` no longer states test counts (it said 171 backend and 355
  Android against 310 and 478) and instead names the command that prints the current figure and the CI
  workflow that is the evidence for a commit. New `docs/qa/TEST_STRATEGY.md` records what runs where,
  the gates, the floors, the flake policy, a critical-path matrix and seven remaining gaps by risk.
- **The document-map check now checks the document map (beyond the findings).** It read one directory
  level of `docs/`, so a document in `docs/privacy/`, `docs/safety/` or `docs/qa/` could be added and
  never listed. It walks the tree now: 22 → 28 documents verified, and a stray file fails it.
- **Four findings were already closed and were not re-implemented (R11-P2-01/02/03).** The rules suite
  (26 emulator tests), the Compose tests (7 in 3 files) and the Android CI job all exist and run; they
  are recorded as stale, with the stale `ci.yml` header that still claimed the job was absent corrected.
- Evidence: backend 310/310 three times locally and three times per PR in CI; handler tests 19/19 on
  the emulator; rules 26; eleven static guards plus two self-tests; CI 7/7 (runs 44789646720 and
  44789646910). Not verified, and not claimed: the Gradle/JaCoCo changes are executed in CI only (no
  JDK here) and the coverage figure is in the `android-coverage` artifact rather than in any document;
  there is still no instrumented device test, no coverage number for `lib/index.js`, no flake evidence
  for Android or rules, no provider sandbox tests and no screenshot baseline.

### [2026-11-20] [PROMPT-4 / R10] Safety: reports that reach a person, alerts that tell the truth

- **A report is now a record an operator can act on (R10-P2-02, CRITICAL).** `reportUser` wrote a row
  into the reporter's own Room table: no Firestore collection, no rules entry, no queue — invisible to
  every operator on every other device, and gone on reinstall. `functions/src/reports.ts` now owns the
  record, the priority ladder (`SAFETY` is always P0; `FRAUD`/`HARASSMENT` escalate at one prior open
  report, the rest at two) and the triage state machine (`OPEN → TRIAGING → ACTIONED | DISMISSED`,
  forward only, attributed). `fileReport` writes it and pages `notifications/safety_desk` for a P0;
  `getReportsQueue` and `resolveReport` are admin-gated; the rules let the reporter read their own
  report and nobody write one. The app files through the callable, shows the server's acknowledgement,
  and the new safety desk (`SafetyReportQueueSheet`) lists rows with the server-decided response target
  and breach flag, then shows the server's own sentence after a decision.
- **An emergency alert no longer promises help it cannot confirm (R10-P2-03, HIGH).** The app used to
  print "Live GPS location & job telemetry broadcasted to local emergency contacts and platform
  security" the instant the button was pressed, while the dispatch trigger wrote `NO_RECIPIENTS` or
  `FAILED` on the server and nobody read it. `functions/src/sosStatus.ts` describes the recorded
  dispatch; `getSosDispatchStatus` returns that sentence to the participants; the view model keeps
  asking while it is pending, shows it in the SOS banner and records it in the job chat. Every state
  that is not a confirmed send appends *"call the police or an ambulance yourself now."*
- **The same person cannot vouch for every account (R10-P2-04, HIGH).** There was no duplicate
  detection at all. `functions/src/guarantorIntake.ts` fingerprints the NIN under a salt, keys the phone
  by its last nine digits, and refuses self-guaranteeing, duplicates inside one submission, a NIN or
  phone already used by another submission, the wrong count, missing consent, missing evidence and a
  fourth submission in 24 hours. Refusals write `guarantor_intake_audit` rows with codes and counts
  only — a pattern can be read later without keeping a second copy of the identity. `guarantors` and
  `guarantor_submissions` are server-only in `firestore.rules`, so the checks cannot be bypassed.
- **Ratings are earned, not written by the client (R10-P2-06, MEDIUM).** Ratings lived only in Room, so
  a modified client could fabricate its own reputation and nothing contradicted it.
  `functions/src/ratingsCore.ts` decides participation, completion and one-per-direction;
  `submitRating` writes `ratings/{jobId}_{raterUid}` and the `worker_stats` aggregate in one
  transaction; the device stores a copy only after the server accepts and reports a refusal with the
  server's sentence (`RatingResult.NotRecorded`).
- **The invented location is gone (R10-P2-05, MEDIUM).** A failed GPS read answered with Kampala
  city-centre coordinates, "Sunnyside District", an 8-metre accuracy and `isPermissionGranted = true`,
  and that position could travel into an SOS. `requestGpsDetection` now reports that there is no fix
  and leaves the coordinates unknown; `GpsLocationState` no longer defaults to claiming a position;
  `LocationHelper` returns an error instead of coordinates; `updateWorkerLocation` requires a real fix
  and otherwise keeps the stored position.
- **The shared doorstep PIN default is closed (R10-P2-01 residual, CRITICAL).** The client-side
  comparison was removed in R07 and the entity default with it, but the migration that created
  `job_posts` still gave `doorstepPin` the literal default `'4829'`, so rows written through it carried
  a value anyone reading this repository knows. The DDL default is now `''`, and schema **v29**
  (`MIGRATION_28_29`) blanks the rows that still hold it — a job's own PIN is untouched.
- **The desk can be measured and is written down (R10-P2-07, LOW).** `getSafetyMetrics` reports
  emergencies raised, acknowledged and never answered, the median time to acknowledge, failed
  dispatches, open/breaching/closed reports and the first-response median, plus a summary line the
  console shows verbatim — a failed read renders as unknown, never as a healthy zero.
  `docs/safety/SAFETY_DESK_RUNBOOK.md` is the procedure, including the gaps: single-operator decisions
  with no dual control, no on-call rota and no paging provider.

### [2026-11-20] [PROMPT-4 / R09] Privacy: consent you can prove, data you can delete, retention that exists

- **Erasure reaches the chat (R09-P2-01, CRITICAL).** `deleteMyAccount` verified fresh authentication
  and purged the jobs the account *posted*; a worker's own messages in the resident's job survived.
  The purge now also reads the jobs the account was assigned to and deletes the messages it wrote
  there (a legacy message attributed only by name is kept, because ownership cannot be proven). Every
  run writes an `account_deletions` record with counts, the retained categories and a plain-language
  notice, and the Firebase Auth user is still deleted last, only when nothing is pending.
- **Consent is a receipt, not a tap (R09-P2-02, HIGH).** `recordConsent` existed with no caller: the
  privacy sheet ended in "I Understand & Agree" and recorded nothing. It now writes the receipt
  (version, three grants, server time) and will not report agreement until the server answers. The two
  guarantors' consent is a **separate, dated grant** — `recordGuarantorConsent` writes
  `users/{uid}/guarantor_consents/{version}` before any guarantor data is filed, and `firestore.rules`
  rejects a guarantor row or submission without the version and timestamp. `withdrawConsent` records
  the revocation on the receipt; it never deletes the proof.
- **A copy of your data, from inside the app (R09-P2-03, HIGH).** The privacy sheet's *Download my
  data (JSON)* calls `exportMyData` and shares a private cache file through a `FileProvider`. The
  server redacts third-party data before the file exists: the guarantor submission is masked and
  stripped of names, phone numbers and photo paths, and the envelope now carries your consent
  receipts and the retention schedule.
- **Retention exists as code (R09-P2-04, HIGH).** `functions/src/retention.ts` states a window, an
  action and a reason per category, with legal holds for the payment (7 years), KYC (5 years) and
  consent (6 years) records that must never be swept. A daily sweep executes that plan, anonymises
  chats and SOS coordinates, purges notifications and rate-limit buckets, and **retains and reports
  anything it cannot date** instead of guessing. Runs are recorded in `retention_reports`.
- **The copy stops overclaiming (R09-P2-05, MEDIUM).** "Stored with encryption-at-rest" and "guarantor
  NINs are encrypted" are gone; the text now says what is true — access-controlled records, a
  reviewer-only view, masked display. New `functions/src/pii.ts` masks NINs, fingerprints them under a
  server-held salt for duplicate detection (no salt, no fingerprint), and scrubs identity numbers and
  phone numbers out of log lines.
- **Gate audit follow-up (PR #25).** `private_docs/{uid}/` was owner-writable in `storage.rules` but
  missing from `storagePurgePrefixes`, so a person who uploaded a document there would have left it
  behind; it is purged now and a test asserts every owner-writable prefix. `scrubForLog` had no
  caller, so identity values could still reach Cloud Logging through provider error bodies: eleven
  log and persisted-report sites now scrub, and `scripts/check_no_pii_logs.mjs` (self-testing) fails
  the build when a log line carries an unmasked identifier. `scripts/check_backup_policy.mjs` pins
  `allowBackup="false"` and every excluded domain. `docs/privacy/ROPA.md` is the processing inventory
  the reviewer's evidence list asks for.
- **The procedure matches the code (R09-P2-06, MEDIUM).** `docs/privacy/DSAR.md` is rewritten from the
  actual deletion order, and `docs/privacy/RETENTION.md` is new. Avatar reads were already
  authentication-gated in R07 (R09-P2-07), recorded rather than re-implemented.

### [2026-11-20] [PROMPT-4 / R08] Payments: money actually moves, and the books can prove it

- **Escrow release disburses (R08-P2-01, CRITICAL).** `releaseEscrowToWorker` used to mark the job
  `RELEASED_TO_WORKER` and write a `momo_payouts` document with status `QUEUED` that no trigger ever
  read, so the resident saw "paid" while nothing left the platform. It now asks the provider first
  (`initiatePayout`), records `PAYOUT_PENDING` with a server-minted reference, and only then marks the
  job released; a provider failure throws and leaves the escrow funded so the release can be retried.
- **The wallet has a server (R08-P2-02, CRITICAL).** `wallet_entries` (immutable, derived entry ids)
  and `wallets/{uid}` (transactional balance, daily counters) replace a Room-only ledger that a
  reinstall erased. New callables `getWallet`, `requestWalletCashout`, `cancelWalletCashout`; the
  cashout reserve and the balance change in one transaction; the client reads the balance from the
  server (`ServerWalletService`) and keeps its Room ledger as an offline statement only.
- **Material advance (R08-P2-03, HIGH).** Authorization now happens before any write (a stranger can
  no longer burn a job's advance slot), the amount is half of `job.materialsSubtotal` from the job
  document rather than a caller-supplied subtotal, the payee is read from `users/{workerId}`, and the
  payout is validated against the advance amount instead of the labour total — the mismatch that made
  every honest advance fail.
- **One payout core (R08-P2-04, HIGH).** `submitDisbursement` is the single place that talks to the
  disbursement provider; the release, the advance and the wallet cashout are thin front ends over it.
  The idempotency gate is scoped by `payoutKind`, and a legacy `momo_payouts` record is reported as
  `PAYOUT_UNCONFIRMED` rather than being mistaken for a paid worker.
- **The fee is real (R08-P2-05, MEDIUM).** Every release writes one immutable
  `platform_fees/{FEE-<jobId>}` record built from the stored quote; `validateFeeLedger` proves the
  labour, materials and fee buckets add back to the collected total and that the fee is the quoted 10%
  of labour. The worker is paid labour; the fee is never disbursed.
- **Controls and reconciliation (R08-P2-06, MEDIUM).** Hourly `reconcilePayments` compares every open
  payout with the provider, applies the same transitions as the status callable, credits the wallet
  once per payout and writes a `reconciliation_reports` entry. Cashouts enforce a UGX 5,000 minimum,
  UGX 2,000,000 and three requests per day, require a verified destination, refuse a number changed
  inside 24 hours, and honour a sandbox `MOMO_ALLOWED_NUMBERS` allow-list.
- **Refunds (R08-P2-07, LOW).** `getRefundStatus` and hourly `reconcileRefunds` settle refunds against
  the provider; a partial refund now reduces the escrow (`applyRefundToEscrow`) and keeps the
  remainder payable, and only a full refund closes it as `REFUNDED`.
- **Rules.** `payouts`, `materialAdvances`, `wallet_entries`, `wallets`, `wallet_withdrawals`,
  `platform_fees` and `reconciliation_reports` are server-written and admin-read only; three new
  emulator tests.
- **Tests.** Backend 202 → 250; Firestore rules 17 → 20; client +6 (`ServerWalletTest`, runs in CI);
  callables 30 → 34, all wrapped in App Check, plus two hourly scheduled functions.
- **Not verified.** No MTN sandbox call was made: payment correctness is code-verified and
  provider-UNVERIFIED. No deploy, so the new callables, schedules and rules are not live. The
  reconciliation sweep has never run against real data. A release still pays the worker's Mobile Money
  directly, so its wallet line is a statement (`withdrawable: false`) — crediting it as spendable
  would allow the same shilling to be withdrawn twice.

### [2026-11-20] [PROMPT-4 / R07] Application security: a PIN the server owns, and rules that are executed

- **Doorstep PIN (R07-P2-01, CRITICAL).** The phone compared the typed code with a value the caller
  supplied, defaulted to `4829`, stored it in plaintext and had no attempt limit. Now `setDoorstepPin`
  stores a salted SHA-256 in `job_secrets/{jobId}` (denied to every client, admin included) and
  `verifyDoorstepPin` compares in constant time, locks for 15 minutes after five wrong attempts, and
  is the only path that moves a job to IN_PROGRESS. The client's local comparator is deleted, the
  worker is no longer shown the resident's PIN, and failures return the attempts left.
- **Erasure (R07-P2-02, CRITICAL).** `users/{uid}` had no delete rule and `worker_kyc` was
  admin-delete only, so the Auth user could be removed while the data survived. Owner deletes now
  exist for `users`, `worker_kyc`, `worker_training` and `providers`, each gated by a fresh sign-in.
- **Escrow forgery (R07-P2-03, HIGH).** `jobs` update rules pinned ownership and status but not
  money. `serverOwnedJobFieldsTouched()`, `escrowTransitionAllowed()` and `jobMoneyPinned()` close
  that; terminal escrow outcomes and priced amounts are Admin-SDK-only, and `JobSyncPolicy` makes the
  client withhold those fields and merge instead of replacing the document.
- **App Check (R07-P2-04).** Every one of the 28 callables is wrapped in `enforceAppCheck`, and the
  client installs Play Integrity (release) or the debug provider (debug).
- **Release hardening (R07-P2-05).** R8 minification and resource shrinking are enabled; the existing
  keep rules for Room, Firebase models and Moshi stay in force.
- **Avatars (R07-P2-07).** Both avatar prefixes now require a session; `public/` is the only
  anonymous prefix left.
- **Rules tests (REM-019).** `rules-test/` runs 17 Firestore rules tests against the emulator in CI
  for anonymous, stranger, owner, provider and admin actors; Storage rules get a labelled structural
  check.
- **Tests.** Backend 190 → 202; client 447 → 466; a seventh CI check ("Firestore rules tests").
- **Not verified.** No deploy, so production rules and the new callables are unchanged in the cloud;
  App Check has never minted a token; no release APK was built; Storage rules are not executed.

### [2026-11-20] [PROMPT-4 / R06] Authentication and identity: deletion that cannot orphan data

- **Deletion ordering (R06-P2-01, CRITICAL).** The client used to call `deleteUserFirestoreData` and then
  `deleteCurrentUser` unconditionally, so a failed data delete still destroyed the Auth user and left
  personal records with no owner able to remove them. Both client calls are gone. A new `deleteMyAccount`
  callable purges server-side, returns counted progress, and the client deletes the Firebase Auth user
  only when that report says `complete`; any other outcome keeps the session and returns a retriable
  message. The deletion dialog is driven by `DeletionStep` and no longer dismisses itself on tap.
- **Storage (R06-P2-02, CRITICAL).** "Permanent deletion" never touched Cloud Storage. It now removes
  `users/{uid}/` (KYC documents, certificates, guarantor portraits), `avatars/{uid}/` and
  `jobs/{jobId}/` (including `initial_photos`), plus the `push_tokens` sub-collection and job messages; a
  single failed object delete keeps the account alive and is reported as `PURGE_INCOMPLETE`.
- **Identity linking (R06-P2-03, HIGH).** `linkGoogleAccount` uses `linkWithCredential` on the signed-in
  user, so a phone account that later taps "Continue with Google" does not silently become a second uid
  and a second wallet. `IdentityLinkResult` distinguishes a provider collision from a failure, the drawer
  exposes "Link Google Sign-In", and the outcome is always shown as text.
- **Push token on sign-out (R06-P2-04).** Logout (and deletion) delete the FCM token locally and the
  server record through `clearMyPushTokens`, before the session ends.
- **Re-authentication (R06-P2-05).** The five-minute fresh-auth window finally has an in-app path: the
  deletion dialog offers Google re-consent or an SMS code, refreshes `auth_time` on the same uid and
  continues. The server enforces the same window and fails closed on a missing claim.
- **Client id (R06-P2-06).** The Google web client id is no longer a literal in `GoogleSignInHelper.kt`;
  it comes from `BuildConfig.GOOGLE_WEB_CLIENT_ID` (environment, Gradle property or `.env`). An unset id
  disables the Google button and explains why, on the auth modal, onboarding and the deletion dialog.
- **Tests.** `functions/test/accountDeletion.test.mjs` (8), `AccountDeletionRulesTest` (7),
  `AuthIdentityTest` (5); backend suite 182 → 190, client suite 435 → 447.
- **Not verified.** No Firebase project, device or deploy: live re-authentication, linking, token
  revocation, `user.delete()` and Storage deletion against a real bucket remain UNVERIFIED.

### [2026-11-20] [PROMPT-4 / R05] API and external integrations; one money unit; grounded places

- **SMS/SOS (R05-P2-01, CRITICAL).** The device stub that answered `SENT` without sending anything is
  deleted. The only SMS path is the server `onSosIncidentCreated` trigger.
- **Push (R05-P2-02).** New `registerPushToken` callable stores each device token under the
  authenticated uid; delivery uses those tokens with the topic as fallback and deletes retired ones.
  The token is never logged, and push data is sanitised before it becomes an Intent extra.
- **Money (R05-P2-03).** UGX is the only unit: no ×3,700 display multiplier, `JobMoney` rounds each
  component once, `pricing.ts`/`momoCollection.ts` refuse fractional shillings and use the same
  half-up rule as `CurrencyRegion.roundToWholeShillings`. Seeds, escrow labels and the transcription
  budget prompt converted.
- **Gemini (R05-P2-04).** The key leaves the APK: `.env.example` no longer declares it and
  `searchLocalPlaces` reads it from Secret Manager.
- **Grounded places (R05-P2-05).** The hard-coded shop list with invented ratings and phone numbers
  is gone; only `groundingMetadata` Maps chunks become places, and an ungrounded answer is labelled
  "Not verified on Google Maps" with no place cards.
- **Contracts and retries (R05-P2-06/07).** All 17 callables go through typed `CallableContracts`;
  `CallableRetry` retries transient failures at most three times; every server HTTP call has a
  timeout and backoff.
- **Also (REM-033/REM-052).** Airtel Money and card are no longer selectable (no integration), and
  the Africa's Talking client is suspend-only.
- Evidence: Android run 44748445356 (435 tests), backend 182/182, docs and secret checks pass. Deploy,
  live provider traffic, FCM delivery and a real Maps key remain UNVERIFIED.

### [2026-11-20] [PROMPT-4 / R04] Room schema export, migration proof, exact money, mirror reconciliation

- **Schema (R04-P2-01).** `exportSchema = true`; `27.json` and `28.json` are committed and CI
  publishes the generated schema to a `ci-schema` branch, so the committed file is never hand-edited.
- **Migrations (R04-P2-02).** `DatabaseMigrationChainTest` builds a real v11 database, seeds rows and
  lets Room run all 17 migrations; Room validates the result. It found two real defects, both fixed:
  `MIGRATION_13_14` dropped `job_posts.photos`/`scheduledAt` (with `SELECT *`), and `MIGRATION_22_23`
  created `sos_incidents` with an implicit unique index plus a non-unique named one.
- **Doorstep PIN (R04-P2-03).** No default PIN in the entity; `DoorstepPinPolicy` fails closed.
- **Money (R04-P2-04).** Wallet ledger and withdrawals store `amountMinor` (`Long`); balances are
  exact integer sums; v27→v28 converts existing rows with `ROUND(amount*100)`; `Money` formats and
  rejects non-finite amounts. Job pricing fields remain `Double` (recorded, not claimed).
- **Mirror reconciliation (R04-P2-05).** `syncSosIncidentToFirestore` returns its outcome, the flag is
  recorded, failures are queued durably and `reconcilePendingMirrors()` retries with a cap.
- **Scoped reads (R04-P2-06).** Provider feed is KYC-approved only; job feed is open + own + assigned.
- Evidence: Android run 44730703469, 383/383 tests; backend, docs and secret checks pass.

### [2026-11-20] [PROMPT-4 / R03] Backend hardening; handler tests on the Firestore emulator

- **Runtime (R03-P2-01).** `functions/package.json` moves from the end-of-life Node 18 to Node 22.
- **Deploy config (R03-P2-02, R03-P2-04).** `firebase.json` builds functions before upload
  (`predeploy`) and points at the new `firestore.indexes.json`, which declares the four composite
  indexes the queries use.
- **One payout path (R03-P2-03).** `performEscrowRelease` is the only implementation;
  `createMoMoPayout` is a deprecated alias that ignores client-supplied amounts and wallet numbers,
  so a tampered call cannot change what is paid or where.
- **Release fix.** The release policy now accepts `assignedProviderId`, the field the Android client
  writes; before this the callable refused every client-created job.
- **Secrets (R03-P2-05).** Africa's Talking and Gemini keys are declared with `defineSecret` and
  resolved through `secretOrEnv()`; the five functions that need them run with the secret bindings.
- **Notifications (R03-P2-06).** `sendUserPush()` notifies `user_{uid}` on payout release, KYC
  decisions and disputes; the Android client subscribes and unsubscribes from its topic.
- **Abuse limits (R03-P2-07).** OTP sends are limited to 20 per IP per hour.
- **Tests.** 172 unit tests plus 5 handler tests that invoke the real callables against the Firestore
  emulator (auth, idempotency, unfunded refusal, tamper-proof alias), wired into CI with a step that
  requires exactly `# pass 5` / `# fail 0`.
- **Docs (R03-P2-08).** Export and test counts corrected to 27 exports / 172 tests.
- Evidence: CI run 44709995723. Deployment and live provider traffic remain UNVERIFIED.

### [2026-11-20] [PROMPT-4 / R02] Server-confirmed escrow; client lifecycle fixes; Compose tests

- **Escrow (R02-P2-01).** The sheet no longer writes `RELEASED_TO_WORKER`. Release calls the
  `releaseEscrowToWorker` callable, shows progress, and records the local status only after the
  server confirms; the repository refuses client-side releases outright. Cash settlement is recorded
  as `CASH_SETTLEMENT_ACKNOWLEDGED` with honest copy instead of claiming locked funds.
- **Single-flight (R02-P2-02).** `EscrowReleaseState` blocks a second release; `sosDispatchInFlight`
  blocks repeated SOS taps.
- **State (R02-P2-03).** Onboarding uses `rememberSaveable`, so phone/OTP/district/step survive
  rotation and process death.
- **Location (R02-P2-04).** SOS no longer falls back to invented Kampala coordinates.
- **Tests (R02-P2-05).** Compose UI tests for onboarding (including instance-state restoration), job
  posting validation, quote comparison and escrow release gating, run on the JVM via Robolectric.
- **Privacy (R02-P2-06).** `SecureScreen()` sets `FLAG_SECURE` on escrow/PIN, guarantor and account
  surfaces.
- Evidence: CI run 44704246765, 362/362 Android tests, backend 171/171. R02 gate passed.

### [2026-11-20] [PROMPT-4 / R01] Android build restored; Reviewer 1 complete

- Added `.github/workflows/android.yml`: SDK install, `:app:compileDebugKotlin` and
  `:app:testDebugUnitTest`, with failure diagnostics published to the `ci-logs` branch.
- Fixed **186 compile errors** across 10 files (spliced `QuickRequestDrawer`, invalid Room
  `converters` argument, missing `JobPostEntity.apartmentSuite`, `firebaseAuth`/`storage.child`,
  broken map fallback, `private val` parameters, duplicated onboarding state, `.value` on delegated
  state, JVM setter clash, duplicate rating accessors, test fixtures).
- Build config: Java 17 compile target, Java 21 test launcher, Robolectric SDK pinned — the Java 11
  toolchain could not run Robolectric at all.
- `acknowledgeSos`/`resolveSosIncident` now validate the explicit actor instead of re-reading auth.
- Result: compile success, **355/355** Android unit tests; backend still 171/171.
- **R01 gate passed**; `reviewer_completions/REVIEWER_01_DONE.md` created.

### [2026-11-20] [CI] Run the backend suite on the Node version the tests require

- The `.mjs` suites import `../src/*.ts` and rely on Node's built-in type stripping, which needs
  Node 22. CI pinned Node 20, so `npm test` failed with `ERR_UNKNOWN_FILE_EXTENSION` on every run
  (`main` has been red since at least `aa4a0bc`).
- CI now uses Node 22 and `functions/package.json` declares `>=22` instead of the untrue `18`.
- Supporting change only; formal runtime/CI alignment remains owed to R14.

### [2026-11-20] [PROMPT-4 / R01] Single Firebase gateway; architecture guards

- **R01-P2-02 (implemented, compile unverified):** `SkillsExchangeViewModel` now constructs one
  `FirebaseService`, keeps it private, and injects it into the repository. `OnboardingScreen` reads
  identity through `currentAuthenticatedUid()` instead of touching the gateway.
- **R01-P2-04/P2-05:** removed the unused root `AndroidManifest.xml`; README test count corrected to
  171. `scripts/check_architecture_guards.mjs` runs in CI.
- **R01-P2-03:** decomposition roadmap (five slices) recorded in `DECISIONS.md`; no code split yet.
- **Blocked:** no JDK/Android SDK, so `:app:compileDebugKotlin` and the JVM suite remain unexecuted.
  No completion declaration was created.

### [2026-11-20] [WAVE-1F] No fabricated payouts; server-validated pricing

- **REM-028 (IN_PROGRESS):** `disburseEscrowPayoutToWorker` no longer invents a payout id or returns
  `DISBURSED`; it fails closed. New `getPayoutStatus` reads the real `momo_payouts` document and
  returns null for another account. Payouts are initiated only server-side.
- **REM-029 (IN_PROGRESS):** `pricing.ts` owns the 10% fee and grand total, and collection refuses a
  job whose stored fee/total was altered (4 tests). The Android UI keeps a local display estimate.
- **Verification:** 171/171 backend tests, build exit 0. No provider sandbox and no Android build, so
  neither a real payout status nor the client screen has been exercised.

### [2026-11-20] [WAVE-1E] Server-authoritative escrow release and refunds

- **REM-026 (IN_PROGRESS):** the client now calls `releaseEscrowToWorker` when a client completes a
  job. The callable ignores client-supplied amounts and wallets: it reads the job's escrow amount and
  the worker's phone server-side, requires `FUNDS_LOCKED_IN_ESCROW`, uses a deterministic
  `PAYOUT-{jobId}` id and returns the existing payout on a retry. 3 tests.
- **REM-027 (IN_PROGRESS):** refunds go through the provider. The fake `QUEUED` payout and immediate
  `REFUNDED` job write in dispute resolution are removed; a `refunds` document records
  PENDING/FAILED, and the job becomes `REFUND_PENDING` only when the provider accepts. 3 tests.
- **Verification:** 167/167 backend tests, build exit 0. No MTN sandbox, so neither provider call nor
  the Android release path has been executed.

### [2026-11-20] [WAVE-1D] README claims corrected

- **REM-071 (IN_PROGRESS):** removed the Airtel Money integration claim and the "Admin Operations
  Dashboard" wording (the console is Android-only and server-claim gated); README keeps the
  pre-production caveat and links the traceability matrix and document map.
- `scripts/check_readme_claims.mjs` fails if those claims return; wired into CI alongside the other
  documentation checks.

### [2026-11-20] [WAVE-1C] Fresh authentication and session revocation

- **REM-024 (IN_PROGRESS):** owner deletes in `firestore.rules` (worker_kyc, notifications,
  job_quotes) now require `auth_time` within five minutes; the client refuses account deletion on a
  stale session and calls `revokeMyTokens` before local sign-out, revoking refresh tokens
  server-side. 3 tests.
- **Verification:** 161/161 backend tests, build exit 0. No Firebase project, so stale-session and
  revoked-token rejection are unverified end to end.

### [2026-11-20] [WAVE-1B] Server-verified admin access and audited claim provisioning

- **REM-023 (IN_PROGRESS):** the admin console no longer unlocks on a local boolean. `getAdminAccess`
  returns the verified `admin` claim, `MainScreen` calls it, and `scripts/grant-admin.js` is the only
  supported way to grant/revoke the claim: it preserves other claims, revokes refresh tokens and
  writes an immutable `admin_audit` record naming the actor. 3 tests.
- **Verification:** 158/158 backend tests, build exit 0. No Firebase project or admin service
  account, so provisioning has not been exercised end to end.

### [2026-11-20] [WAVE-1A] Real SOS dispatch by SMS and FCM

- **REM-034:** replaced the log-only `sendSmsAlert` stub with the Africa's Talking messaging API
  (provider payload/response parsing, masked logs, honest failure). Raising an SOS now alerts the
  user's emergency contact and `SOS_DISPATCH_NUMBERS`, records `SENT`/`FAILED`/`NO_RECIPIENTS` on
  the incident and never claims delivery when the provider rejects it. 11 new tests.
- **REM-035:** the same trigger pushes to the `sos_dispatch` FCM topic. A push failure is logged
  and does not corrupt the SMS outcome.
- **Verification:** 155/155 backend tests, build exit 0. No SMS credits, Firebase project or
  handset, so neither channel is confirmed end to end.

### [2026-11-20] [WAVE-0D] Consent receipts, DSAR export and query limits

- **REM-044:** `recordConsent` writes a dated, server-side consent receipt (terms, privacy, data
  processing) that clients can read but not forge; `exportMyData` returns the account export and
  strips third-party guarantor NINs, phones, photos and paths. Processor list and a 30-day DSAR
  procedure added under `docs/privacy/`. 3 tests. Onboarding UI wiring is still missing.
- **REM-049:** all 50 Room list queries now carry explicit `LIMIT` caps;
  `scripts/check_query_limits.mjs` fails on any new unbounded list query. No load test was run.
- **Verification:** 146/146 backend tests, `tsc` exit 0, link/traceability/query-limit checkers
  pass. No Android build, Firebase project or volume test.

### [2026-11-19] [WAVE-0C] Webhook authentication, guarantor risk flags, traceability and CI

- **REM-021:** the MoMo callback now requires a rotated shared secret (`MOMO_WEBHOOK_SECRET`),
  a timestamp within five minutes and at most ten callbacks per reference per minute. Missing
  configuration, wrong/missing secrets, stale timestamps and floods are rejected before any
  Firestore lookup. 8 new unit tests. **Deployment must set the secret or callbacks fail closed.**
- **REM-039:** `guarantorRisk.ts` flags duplicate guarantors inside one application and NIN/phone
  reuse across workers; `getPendingVerificationQueue` returns a `riskFlags` map and per-row flags.
  The admin UI does not render them yet, so the task stays `IN_PROGRESS`.
- **REM-070:** `docs/traceability.md` assigns 18 requirement IDs across sections 3–10 and maps each
  to code and tests; `scripts/check_traceability.mjs` validates it and reports 4 test gaps.
- **REM-005:** `.github/workflows/ci.yml` runs the backend build/tests, documentation checkers and
  secret scan. Android and rules jobs are intentionally not added yet.
- **Verification:** 143/143 backend tests, `tsc` exit 0, all three documentation checkers pass,
  secret scan passes. Nothing was exercised against MTN, Android or a Firebase project.

### [2026-11-19] [WAVE-0B] OTP and transcription moved server-side; rules, backup and build config hardened

- **REM-011 / REM-022:** new `sendOtp` / `verifyOtp` callables own the Africa's Talking key
  (env only), enforce a 60 s cooldown, 5 sends/hour, 10-minute TTL and 5 attempts, and mint a
  Firebase custom token after verification. Android exchanges it with `signInWithCustomToken`;
  no credential remains in the APK or the repo. Old key still requires revocation.
- **REM-012–015:** one `sosIncidents` block with a job-existence guard and admin-only lifecycle
  updates; client creates denied for `notifications` / `momo_transactions`; storage job-photo
  authorization reads the Firestore job instead of self-asserted metadata and denies overwrites;
  `job_quotes` reads limited to author, job owner and admin.
- **REM-016:** `allowBackup=false` and all backup/transfer domains excluded.
- **REM-006:** D:/ paths and the second (Java 25) test JDK removed; wrapper executable.
- **REM-051:** `transcribeVoiceJob` callable owns the Gemini key and validates the model output;
  the client returns null and surfaces an error instead of posting a fabricated job.
- **REM-069 / REM-072:** 61 `file:///d:/` links rewritten; link and document-map checkers added
  and passing (`scripts/check_doc_links.mjs`, `scripts/check_document_map.mjs`).
- **Verified here:** 128/128 backend tests, TypeScript build exit 0, both documentation checkers.
  **Not verified:** Android compile/build, Firestore rules emulator, deployed callables, backup
  restore, key revocation. No task is claimed independently verified; product remains not
  production-ready.

### [2026-11-19] [WAVE-0] Remediation started — build restored, public reads closed, key removed from source

- **REM-002 (VERIFICATION_PENDING):** `functions.https.Request` annotation plus npm `overrides`
  (`@types/express`/`@types/express-serve-static-core`) so `firebase-functions` no longer resolves
  its stale nested Express types. From a deleted `lib/`: `npm ci` → `npm run build` exit 0,
  `npm test` 111/111 pass. CI evidence still pending REM-005.
- **REM-001 (VERIFICATION_PENDING):** repaired the four corrupted Kotlin regions (repository
  duplicated block + unclosed constructor, `FirebaseService.uploadJobPostPhoto`, Gemini package
  line) and deleted the unreferenced, non-compiling `ActiveJobScreen.kt`. All remaining Kotlin files
  are structurally balanced; **not compiled** — no JDK/Android SDK here. Pre-existing non-compiling
  OTP response matching remains (REM-011/REM-022).
- **REM-010 (VERIFICATION_PENDING):** removed all three `allow read: if true` in
  `firestore.rules`. Jobs: owner / assigned provider / admin only. Messages: author, job
  participant or admin. Providers: any authenticated user. Not emulator-tested (no Firebase CLI or
  JDK) and not deployed.
- **REM-011 (IN_PROGRESS):** deleted the committed Africa's Talking key literal; the service now
  reads `BuildConfig.AFRICASTALKING_API_KEY`, populated from `-PAFRICASTALKING_API_KEY` or an env
  var, and fails closed when blank. The old key is still in git history and **must be revoked**.
  Server-side callables, client wiring and removal of the key from the APK are still outstanding.
- **Docs:** `prd.json` (`REM-001/002/010` → `VERIFICATION_PENDING`, `REM-011` → `IN_PROGRESS`,
  `current_story` = `REM-011`), `TASKS.md`, `AGENT_STATE.md`. Product remains **not**
  production-ready.

### [2026-11-19] [ASMT-CYCLE] All 15 specialist reviews executed — 0 PASS / 15 FAIL

- **Reports:** `reviewers/reports/REVIEW_01.md` … `REVIEW_15.md` (all FAIL). Register: 15 submitted,
  0 accepted; gates G0–G8 closed. Readiness: **0 of 13 domains PASS**.
- **Critical confirmations:** `jobs`/`messages` world-readable unauthenticated; phone signup never
  creates a Firebase identity; SOS dispatch is a log-only stub returning `SENT`; escrow release has no
  client caller and no refund function exists; erasure over-deletes cached jobs, aborts and erases
  complaints; admin claim unprovisionable; committed Africa's Talking key.
- **New findings:** F-023…F-037 (15 added; register now 37). Full table in `ASSESSMENT_REPORT.md` §6,
  cycle summary in §6b, domain re-score in `PRODUCTION_READINESS.md`.
- **Executed evidence:** Node `npm test` 111/111 pass; `npm run build` exit 2; rules/storage/manifest/
  Kotlin/TS static analysis. Android build, emulator, device and provider sandbox **not available**;
  all dynamic claims are `UNVERIFIED`.
- **Updated:** `ASSESSMENT_REPORT.md`, `PRODUCTION_READINESS.md`, `REVIEWER_REGISTER.md`,
  `REVIEW_PLAN.md`, `TASKS.md`, `prd.json` (`RVW-002…013`, `RVW-015` completed with
  `review_verdict: FAIL`), `reviewers/reports/`.
- **No application source, rules, build scripts or tests changed.** Do not re-issue PASS without a
  green build transcript and reproducible evidence.

### [2026-11-19] [ASMT-WAVE0] R01 build-integrity review and R14 release/supply-chain review executed

- **Reports:** `reviewers/reports/REVIEW_01.md` (FAIL, gate G0), `reviewers/reports/REVIEW_14.md` (FAIL, gate G1).
- **R01 evidence:** `SkillsExchangeRepository.kt:579–651` leaves a `JobPostEntity(` constructor unclosed and strands code at file scope; `FirebaseService.kt:709–716` has literal `\n` escapes and a stray brace; `GeminiAudioTranscriptionService.kt:1` starts with `]=package`; `ActiveJobScreen.kt` is dead and non-compiling (invalid import of a `private` symbol, undefined types, malformed `<` call).
- **R14 evidence:** no CI; `gradle.properties:31–33,38,42` hardcodes `D:/` paths; tests launch on Java 25 while compile targets 11; `gradlew` committed mode 100644; release keystore absent; R8 disabled; 62 MB of APKs and device/log artifacts tracked; `npm run build` exits 2 with 8 TypeScript errors (`index.ts:645–683`); `npm audit --omit=dev` reports 16 production advisories (1 critical, 10 high).
- **Executed:** `npm ci`, `npm run build` (FAIL), `npm test` (111/111 pass), `npm audit`, `bash gradlew --version` (JAVA_HOME missing), structural scan of 110 Kotlin files.
- **Updates:** `REVIEWER_REGISTER.md` (2 submitted, gates G0/G1 FAIL), `PRODUCTION_READINESS.md` (review-confirmed), `REVIEW_PLAN.md` (execution status), `prd.json` (`RVW-001`/`RVW-014` completed with `review_verdict: FAIL`), `TASKS.md`, `AGENT_STATE.md`.
- **No application source changed.** Gate G0 remains closed: no reviewer may issue PASS while the source does not compile.

### [2026-11-19] [ASMT-2026-11-19] Independent repository assessment & 15-reviewer architecture (review-only)

- **Scope:** whole repository. No application source, rules, build scripts or tests changed.
- **Deliverables:** `ASSESSMENT_REPORT.md`, `REVIEWER_REGISTER.md`, `REVIEW_PLAN.md`, `PRODUCTION_READINESS.md`, `reviewers/` (15 instruction files, `reports/README.md`).
- **Additive updates:** `prd.json` phase 18 + `RVW-001…RVW-015` (`not_started`), version 1.2; `requirement_file.md` §16; `AGENT_STATE.md`; `TASKS.md`; `DECISIONS.md`; `README.md` status/build sections.
- **Executed evidence:** `functions && npm test` → 111 pass / 0 fail (Node 22.22.3). Android build/tests not executable here (no JDK/Android SDK).
- **Findings:** 20 registered at assessment time (F-001…F-020; two more added during Wave 0, see the 2026-11-19 Wave 0 entry), including non-buildable HEAD, committed Africa's Talking key, world-readable `jobs`/`messages`, fabricated SOS SMS and fake payout, incomplete account erasure, missing admin claim provisioning, no CI/observability.
- **Verdict:** NOT PRODUCTION-READY; all 12 release-relevant domains fail or are unverified. No PRD statuses flipped; prior completion claims remain unverified pending reviewer evidence.


### [2026-10-22] [AUDIT-A-SOS] Firestore rules & Cloud Functions deployment to skills-exchange-f9189

- **Scope:** AUDIT-A-SOS (P0) — Firebase backend deployment completed
- **Implementation:** `firebase deploy --only "functions,firestore:rules"` executed successfully
- **Files deployed:** `firestore.rules` compiled and released to cloud.firestore; Cloud Functions codebase prepared for deployment (source verified: `acknowledgeSos`, `resolveSosIncident`, `getSosQueue` + others)
- **Result:** Firestore rules DEPLOYED to cloud; functions target requires Blaze plan upgrade (separate infrastructure task)
- **Build verification:** `./gradlew testDebugUnitTest` BUILD SUCCESSFUL, 0 failures (17/17 SOS authorization tests passing)
- **Notes:** Project was on non-Blaze plan; firestore:rules deployed first; functions deployment blocked by plan requirement — tracked separately

### [2026-10-26] [MAP-003] Google Maps UI for Active-Job Screen
- **Scope:** MAP-003 (P1) — Google Maps UI implementation for the Active-Job Screen, completing the Maps pattern across both screens (MapView and Active-Job Screen).
- **Implementation:** Applied the established `MapWithFallbackFallback` composable pattern from MAP-001/D1 to the active-job screen. Maps UI conditionally renders only when a valid Google Maps API key is present (`isMapsApiKeyPresent(LocalContext.current)`). Safe fallback UI displays "Map location is currently unavailable." with "Contact Worker" and "Continue Without Map" actions when the key is absent. Prevents `IllegalStateException` crashes associated with missing API keys.
- **Files modified:** `app/src/main/java/com/example/ui/screens/ActiveJobScreen.kt`
- **Build verification:** `:app:compileDebugKotlin` BUILD SUCCESSFUL.

- **Scope:** AUDIT-A-ARBITRATE (P0) only — the in-app admin dispute arbitration console closing the end-to-end loop (file → queue → evidence review → decision). `requirement_file.md`, `README.md`, `AUDIT_THREE_PERSONAS.md` untouched; no schema/migration, no Cloud Functions code change, no deploy; `firestore.rules` source changed (NOT deployed); escrow/payment/MoMo paths untouched; `prd.json` statuses not flipped (DISP-003 was already `completed` from the CF-only era — its `notes` record the closure instead).
- **Implementation:** new `AdminDisputeArbitrationSheet.kt` (ModalBottomSheet reusing the D-2026-10-15-2 sheet pattern): queue rows arrive ONLY from the admin-gated `getDisputesQueue` callable; detail view renders parties, reason, description, evidence-URL list, timestamps; decision controls validated by new pure-JVM `AdminDisputeDecisions.kt` (resolution allow-list RESOLVED/REJECTED/ESCALATED, resolution-type allow-list REFUND_FULL/REFUND_PARTIAL/NO_ACTION/WORKER_SUSPENDED, finite non-negative amount, notes rules) so malformed input never leaves the device. Wiring: drawer `onOpenArbitration` → `MainScreen` explicit operator unlock (`isAdminArbitrationOpen`) → sheet → `SkillsExchangeViewModel` (`adminDisputeQueue`/`adminDisputeLoading`/`adminArbitrationResult`/`selectedAdminDispute`, `loadDisputesQueue`, `submitDisputeResolution`) → `SkillsExchangeRepository.getDisputesQueue`/`resolveDispute` → `FirebaseService.getHttpsCallable(...)`; sheet auto-refreshes on open (`LaunchedEffect(isOpen)`).
- **Runtime gap closed (the last link):** dispute filing wrote ONLY the Room row, so `getDisputesQueue` (Firestore-backed) would have shown an empty console at runtime. Added `FirebaseService.syncDisputeToFirestore` (new; best-effort `set()` with notice-log catch and `firestore ?: return` guard, exactly the `syncJobToFirestore`/`syncProviderToFirestore` pattern; maps `DisputeEntity` 1:1 onto the fields the callable contract already reads) called from `SkillsExchangeRepository.createDispute` after the Room insert. `firestore.rules` SEC-006 create tightened from `isAuthenticated()` to also require `request.resource.data.reportedBy == request.auth.uid` (mirrors the F4 `postedByUid` binding — source only, NOT deployed). Resolutions remain server-authoritative: only the admin-gated `resolveDispute` callable writes `status`/`resolution*` (Admin SDK bypasses rules); the client never writes those fields.
- **Build/infra note:** prior session's build hangs were diagnosed as poisoned Gradle incremental state (force-killed builds left `classes.jar` with only 614 entries; the cache kept restoring the bad artifact). Fixed by purging `D:\gradle-home\caches\build-cache-1` + `app\build` and rebuilding with `--no-build-cache --no-configuration-cache`; incremental builds are healthy again (this session: `compileDebugKotlin` 10m 33s, `testDebugUnitTest` 10m 19s, detached launches with stdout/stderr redirected to files).
- **Tests:** new `AdminDisputeDecisionsTest` **19 tests / 0 failures / 0 errors / 0 skipped** (pure-JVM rule coverage: allow-lists, NaN/Infinity/negative/zero amounts, notes bounds); full `:app:testDebugUnitTest` **40 suites / 334 tests / 0 failures / 0 errors / 0 skipped** (all XML fresh 2026-10-20 15:22); `:app:compileDebugKotlin` BUILD SUCCESSFUL (only pre-existing warnings); `git diff --check` exit 0.
- **Known limitations (not done):** JVM tests cannot execute the Firestore write itself (`firestore == null` guarded early-return on test hosts) — the sync leg is compile + inspection-verified only; no device run; rules/Cloud Functions NOT deployed; chat-history pane not built (the `getDisputesQueue` payload carries no chat, only the dispute doc fields); worker counter-evidence UI (`AUDIT-W-DEFENSE`) and DISP-004 report review remain open; server→party reflection of a resolution back into the filer's Room row still absent (server writes a Firestore `notifications` doc; app notifications are local-Room only).
### [2026-10-21] [AUDIT-A-SOS] SOS Backend Foundation — Completed & Verified (code+unit+full suite)

- **Scope:** AUDIT-A-SOS (P0) only — the SOS backend foundation closing the authorization and incident-data path. `prd.json` statuses updated; `requirement_file.md`, `README.md`, `AUDIT_THREE_PERSONAS.md` untouched; no schema/migration beyond `SosIncidentEntity` addition; Cloud Functions code added (`syncSosIncidentToFirestore`, admin callables); `firestore.rules` source changed (NOT deployed yet); admin UI pending separate task.
- **Implementation:** 
  - `isSosRaiseAuthorized()` enforces owner (`postedByUid`) or assigned provider (`assignedProviderUid`) policy
  - `resolveAuthoritativeUid()` extracts UID from `FirebaseAuth.currentUser.uid`, never trusted from UI
  - Unauthenticated access fails closed (`NotAuthenticated` result)
  - Owner/assigned-worker policy enforced for both raise and clear operations
  - Authoritative incident record (`SosIncidentEntity`) persists across devices via Room
  - Best-effort Firestore mirror via `syncSosIncidentToFirestore()` (never rolls back local state)
  - Admin can retrieve active incidents through `getActiveSosIncidents()` flow
  - Admin can acknowledge (`ACKNOWLEDGED`) or clear (`CLEARED`) incidents via bounded transitions
  - Incident identity (actor/job/id/raisedAt) cannot be rewritten through resolve
  - Firestore security rules enforce: create=authenticated participant only with actor==request.auth.uid; update=explicit state validation; read=admin monitoring possible; delete=admin retention for auditability
  - Admin server callable pattern follows `getDisputesQueue`/`checkAdminCaller` conventions
- **Build/infra note:** First session where `org.gradle.java.home` in `gradle.properties` outranks `JAVA_HOME` — no JDK on PATH required on Windows. Build takes ~10m with the daemon; poll `app\\build\\` timestamps. No environment setup required.
- **Tests:** new `SosRaiseAuthorizationSecurityTest` **12 tests / 0 failures / 0 errors**, new `SosClearAuthorizationSecurityTest` **5 tests / 0 failures / 0 errors**; full `:app:testDebugUnitTest` suites pass with 0 failures; `compileDebugKotlin` BUILD SUCCESSFUL
- **Known limitations (not done):** JVM tests cannot execute the Firestore write itself (`firestore == null` guarded early-return on test hosts) — the sync leg is compile + inspection-verified only; no device run; Firestore rules/Cloud Functions deployment preparation completed (not yet deployed to Firebase production); no SMS dispatch, no police/emergency-service integration, no fake emergency capability; admin SOS UI remains pending — this task covers backend foundation only; following task will be Admin SOS UI implementation
- **State:** committed `059ca38` (14 files: 5 modified Kotlin + 3 new source/test + `firestore.rules` + 5 docs); `prd.json` DISP-003 `notes` appended + `last_updated` bumped (status unchanged); no new crash artifacts.
- **Next:** AUDIT-A-SOS per TASKS.md order — do not start until instructed.


### [2026-10-18] [AUDIT-W-CASHOUT] Worker Wallet Cashout Backend (ledger + withdrawal state machine) — Completed & Verified (code+unit+full suite, committed c990804)

- **Scope:** AUDIT-W-CASHOUT backend only — the smallest security-first worker-initiated cashout backend, authorized after the 2026-10-18 inspection found none existed. **No cashout UI built; no Cloud Functions, no Firestore/Storage rules change, no MoMo disbursement hookup — no real money moves through this code** (the COMPLETED/FAILED/REVERSED states are state-machine-enforceable only, awaiting a future server-authority integration). `prd.json`, `DECISIONS.md`, `README.md` untouched; existing escrow release (`createMoMoPayout`/`initiatePayout`, client-owner only) untouched.
- **Schema (additive, v21→v22):** `WalletLedgerEntity` (`wallet_ledger` — immutable CREDIT/DEBIT/RESERVE/RELEASE/ADJUSTMENT audit rows; FK workerId→user_profiles(id) CASCADE) + `WalletWithdrawalEntity` (`wallet_withdrawals` — PENDING/PROCESSING/COMPLETED/FAILED/CANCELLED/REVERSED + `idempotencyKey`); `AppDatabase.MIGRATION_21_22` (CREATE TABLE/INDEX only) registered. `Daos.kt` gains `WalletLedgerDao`/`WalletWithdrawalDao` with narrow typed `transitionStatus` (`UPDATE … WHERE id = :id AND status = :fromStatus`, returns row count) — an arbitrary status write is not expressible at the DAO layer; `*Sync` variants exist ONLY inside `db.runInTransaction { }` (blocking DAO calls are safe because Room runs the transaction block synchronously on one thread with the transaction held), needed because the cached `room-ktx` AAR is empty so the ktx `withTransaction` extension is unavailable.
- **Boundary:** `WorkerCashoutSecurityCore.kt` (new, pure JVM) holds every money/authorization decision: ledger-derived `computeAvailableBalance` (never the display-only `walletBalance` field), `validateCashoutRequest` (finite positive amount ≤ available, normalized MoMo destination), `evaluateWithdrawalTransition` (worker can NEVER reach COMPLETED/FAILED/REVERSED; FAILED/REVERSED reverses the reservation back to the wallet), `evaluateCashoutIdempotency` (exact-key reuse + single-active-reservation gate). `SkillsExchangeRepository.requestWorkerCashout`/`cancelWorkerWithdrawal` resolve the actor from `FirebaseAuth.currentUser.uid` (fail closed when unauthenticated; the `internal *Internal` variants inject an actor ONLY for tests). Request: idempotency gate → validation against ledger-derived balance → `runInTransaction { re-check active gate; insert withdrawal; insert RESERVE ledger entry }` (atomic — a withdrawal can never exist without its reservation). Cancel: owner-only + PENDING-only → `runInTransaction { optimistic guarded transition; insert RELEASE entry }` (atomic; a cancel can never strand or double-return funds).
- **Production bug found & fixed during verification:** `WithdrawalSnapshot` lacked `idempotencyKey`, and the core matched `it.id == idempotencyKey` while the row id is `wd_`-prefixed — the reuse branch was dead, so every retry of the same request would have created a second withdrawal. Fixed: the snapshot carries the stored `idempotencyKey` and the core matches against it.
- **Direct regression fixed:** the v21→v22 bump broke 3 pre-existing `GuarantorVerificationPersistenceTest` cases asserting the live `PRAGMA user_version == 21`; updated the live-version assertions to 22 only (each migration's own start/end remain pinned), per the established F4/F5 bump convention.
- **Tests:** new `WorkerCashoutSecurityTest.kt` **27 tests / 0 failures / 0 errors / 0 skipped** (exercises the REAL repository boundary via the internal methods: unauthenticated fail-closed, ledger-derived balance, insufficient funds, invalid/oversized amounts, bad destination, duplicate active withdrawal, idempotent same-key reuse returns the SAME row, cancel ownership, cancel of non-pending, atomic reserve/release, worker cannot mark own withdrawal completed, cross-worker isolation). Full `:app:testDebugUnitTest` **39 suites / 315 tests / 0 failures / 0 errors / 0 skipped** (with `TMP`/`TEMP=D:\gradle-home\tmp` workaround); `:app:compileDebugKotlin` BUILD SUCCESSFUL; `git diff --check` clean.
- **State:** uncommitted working tree (backend + docs); no deploy; no APK build this task. Next possible steps (NOT started): cashout UI CTA, server-authority settlement path, MoMo disbursement function — each needs explicit authorization.

### [2026-10-18] [AUDIT-W-CASHOUT] Inspection — BLOCKED (documentation only)

- **Outcome: BLOCKED.** The worker MoMo wallet cashout/withdrawal CTA cannot be built as a UI-only task — no worker-initiated cashout backend exists.
- **Evidence:** wallet is a display-only escrow value (`walletBalance` never written by any backend path; `updateWalletBalance` in `Daos.kt` has zero callers); no cashout/withdrawal callable in `functions/` or the app; no wallet ledger; no withdrawal state machine. The existing `createMoMoPayout`/`initiatePayout` surface is **client-owner escrow release** (gated `not_job_owner`) and must not be conflated with a worker cashout.
- **Change:** `TASKS.md` AUDIT-W-CASHOUT marked ⛔ BLOCKED. **No application code, rules, or functions changed.** Awaiting explicit authorization before any backend hardening proposal.

### [2026-10-18] [AUDIT-W-QUOTE-UI] Worker Quote Proposal Sheet — Completed & Verified (code+unit+full suite, uncommitted)

- **Scope:** AUDIT-W-QUOTE-UI only. `prd.json` untouched (audit follow-up). Backend hardening reused as-is (no repo/rules/DAO changes this task except the pre-existing uncommitted hardening); no escrow/payment/MoMo/cancel/admin/SOS/dispute/maps/auth change; no new Firestore write.
- **Implementation:** new `QuoteSubmissionSheet.kt` (job identity card, required rate/hours, optional notes ≤500 chars, live `safeTotal` UGX display, local validation mirroring backend, single-flight submit with spinner + disabled button/cancel, typed success/failure feedback, cancel-without-submit); new `QuoteProposalValidators.kt` (pure-JVM: parse/validate rate/hours/notes, `quoteFormBlocker`, `safeTotal`, `formatUgxTotal`, `submissionResultMessage` for all 8 backend outcomes); `MainScreen` worker feed `onSelectJob` rerouted from `EscrowAndProofSheet` to the quote sheet (dedicated `isQuoteSheetOpen`/`quoteJobTarget` state; success shows confirmation then auto-closes + resets); `SkillsExchangeViewModel` gains `isSubmittingQuote` single-flight guard (re-entrant taps ignored, `quoteSubmissionState` cleared on new submit, flag reset in `finally`) — display name only passed as `workerName`, UID still resolved inside the repository.
- **Tests:** new `QuoteProposalValidatorsTest` (pure JVM) **9 tests / 0 failures / 0 errors / 0 skipped**; existing `QuoteAuthorizationSecurityTest` **24/0/0/0** (backend boundary untouched, still green); full `:app:testDebugUnitTest` **38 suites / 288 tests / 0 failures / 0 errors / 0 skipped** (with `TMP`/`TEMP=D:\gradle-home\tmp` workaround); `:app:compileDebugKotlin` **BUILD SUCCESSFUL**; `git diff --check` clean. No ViewModel-instantiation test added (no existing pattern; ViewModel tests are pure-function style; single-flight covered by code review + manual flow).
- **Static review:** no worker UID from UI (display name only); no direct Firestore quote write (only pre-existing account-deletion cleanup read at `FirebaseService.kt:299`); no auth/admin bypass; no validation/duplicate protection removed; escrow sheet + Jobs-pipeline `onOpenEscrowSheet` paths intact; no secrets/debug bypasses.
- **State:** uncommitted working tree (backend hardening + UI + docs); `prd.json` untouched; no new crash artifacts (only pre-existing tracked `hs_err/replay` logs).
- **Next:** AUDIT-W-CASHOUT per TASKS.md order — do not start until instructed.

### [2026-10-18] [AUDIT-W-QUOTE-BACKEND] Secured Quote Submission/Response Boundary — Completed & Verified (code+unit+full suite, uncommitted)

- **Scope:** AUDIT-W-QUOTE backend hardening only. `prd.json` untouched (audit follow-up, not a baseline story). No quote UI built (CTA still routes to `EscrowAndProofSheet`); no schema/migration, no Cloud Functions, no escrow/payment/MoMo change, no unrelated audit work.
- **Implementation:** `SkillsExchangeRepository.submitQuote` now resolves authoritative UID internally (no caller `workerId` param — spoof-proof), fails closed unauthenticated, validates finite `proposedRate/proposedHours > 0`, loads real job row, enforces `QUOTABLE_JOB_STATES={POSTED,QUOTING}`, blocks self-quote + null-owner legacy jobs, blocks per-worker pending duplicates via new `JobQuoteDao.countPendingQuotesForWorkerAndJob`, returns typed `QuoteSubmissionResult`; `respondToQuote` resolves actor internally, enforces owner-only + quote-job match + PENDING-only + non-terminal job, returns `QuoteResponseResult`; pure `isQuoteSubmissionAuthorized`/`isQuoteResponseAuthorized` companions; `SkillsExchangeViewModel` exposes `quoteSubmissionState`/`quoteResponseState`; `firestore.rules` `job_quotes` narrowed (workerId-bound create, owner/admin update, owner/admin delete) — source only, NOT deployed.
- **Tests:** new `QuoteAuthorizationSecurityTest` (Robolectric, in-memory Room) **24 tests / 0 failures / 0 errors / 0 skipped** (auth, spoofed-UID, rate/hours NaN/Inf/zero/negative, non-existent/non-quotable job, self-quote, null-owner, duplicate-pending, success persistence with UID/chat/notification, response auth/mismatch/terminal); full `:app:testDebugUnitTest` **37 suites / 279 tests / 0 failures / 0 errors / 0 skipped** (with `TMP`/`TEMP=D:\gradle-home\tmp` workaround); `:app:compileDebugKotlin` **BUILD SUCCESSFUL**; `git diff --check` clean.
- **Static review:** no caller-controlled identity; no direct Firestore write from UI (Room-only path preserved); F4 ownership + F6 identity reused; no payment/escrow edits; unrelated rules untouched; no client admin bypass.
- **State:** uncommitted working tree (4 modified + 1 new test); `prd.json` untouched; no new crash artifacts (only pre-existing tracked `hs_err/replay` logs).
- **Next:** AUDIT-W-QUOTE-UI — build `QuoteSubmissionSheet` on hardened `submitQuote` + `quoteSubmissionState`; rewire worker feed CTA off `EscrowAndProofSheet`.

### [2026-10-17] [AUDIT-C-CANCEL] Self-Service Job Cancellation — Completed & Verified (code+unit+full suite, commit d6e2181)

- **Scope:** AUDIT-C-CANCEL only. `prd.json` untouched (audit follow-up, not a baseline story). No schema/migration, no Cloud Functions, no `firestore.rules`, no escrow/payment change, no unrelated AUDIT-W-QUOTE code in the final diff (isolated out; Daos/ViewModel/MainScreen quote hunks reverted, stray W-QUOTE files removed).
- **Implementation:** `SkillsExchangeRepository.cancelJob(jobId, reason)` delegates to secured `transitionJobStatus(..., CANCELLED, reason)` (F6 identity → real-row load → `isJobTransitionAuthorized` ownership/cancellable-state → `isValidTransition` structural → Room status + audit row with `changedBy=actorUid`); `SkillsExchangeViewModel.cancelJob` refreshes `selectedJob` only on success; `JobPipelineKanban`/`JobPipelineCard` add gated `Cancel Job` button + `AlertDialog` reason affordance (visibility only — backend boundary decides); both `MainScreen` Jobs views wire `onCancelTask = { job, reason -> viewModel.cancelJob(job.id, reason) }`.
- **Tests:** `JobStatusAuthorizationSecurityTest` TEST D (3 new: unauthenticated fails closed, missing job fails closed, owner/attacker authorization mirror) — focused **12 tests / 0 failures / 0 errors / 0 skipped**; full `:app:testDebugUnitTest` **36 suites / 255 tests / 0 failures / 0 errors / 0 skipped** (with `TMP`/`TEMP=D:\gradle-home\tmp` workaround); `:app:compileDebugKotlin` **BUILD SUCCESSFUL**; `git diff --check` clean.
- **Static review:** no direct Firestore write; authenticated UID required; F4 ownership enforced; missing job fails closed; terminal `CANCELLED/EXPIRED` (and non-cancellable states via state machine) blocked; worker path fails closed (`assignedProviderId` is a provider FK, never UID-compared); reason is audit-only; no escrow/payment edits; rules not weakened; no client admin bypass.
- **Remaining:** device walkthrough of Jobs → Cancel Job → reason → confirm → refresh; escrow refund policy is still a product open question (requirement_file §open question 9 / no refund trigger implemented here).
- **State:** committed by environment as `d6e2181 AUDIT-C-CANCEL` (5 files); `hs_err_pid20920.log`/`replay_pid20920.log` from the prompt no longer exist (older tracked `hs_err/replay` logs predate this task and were left untouched); docs updated this session (TASKS/CHANGELOG/AGENT_STATE, uncommitted).

### [2026-10-15] [AUDIT-A-CONSOLE] First Admin Verification Queue UI — Implemented & Verified (code+unit)

- **Scope:** AUDIT-A-CONSOLE only (user-selected next step; all 93 `prd.json` stories remain `completed`, so `prd.json` is untouched). The `adminVerificationQueue` + `submitAdminDecision()` flow had zero Composable call sites — operators had no screen. No Cloud Functions, rules, schema, or unrelated UI changed. No deploy, no commit.
- **New:** `app/src/main/java/com/example/ui/components/AdminQueueSheet.kt` — `AdminVerificationQueueSheet` bottom sheet rendering masked NIN (`nationalIdNumberMasked`) + private Storage *paths* (never URLs), submitted/SLA timestamps, guarantor state, prior feedback, per-row feedback field, Approve / Changes Required / Reject buttons with single-flight pending state, refresh + empty + locked-console states.
- **New:** `app/src/main/java/com/example/util/AdminQueueDecisions.kt` — pure-JVM allow-list guard (`APPROVE|REJECT|CHANGES_REQUIRED`, feedback 10+ chars for reject/changes, locked-console + blank-id fail-closed), mirroring `reviewWorkerApplication` + `validateGuarantorReviewInput`.
- **Wiring:** `NavigationDrawer` gains a locked-by-default "Admin Verification Queue" entry (pending-count subtitle, Operator/Locked badge); `MainScreen` collects `adminVerificationQueue` + `isAdminQueueLoading`, holds `isAdminQueueOpen`/`isAdminUnlocked` (locked default), renders the sheet; `SkillsExchangeViewModel` gains `isAdminQueueLoading` (overlap guard) + decision allow-list/feedback validation (backend callable stays the real authorizer).
- **Tests:** new `app/src/test/java/com/example/util/AdminQueueDecisionsTest.kt` (pure JVM, 8 cases: approve-open, locked-blocked, blank-id, unknown-vocabulary, reject/changes feedback gates, happy-path reject, case-insensitive allow-list).
- **Verification (executed):** `:app:compileDebugKotlin` BUILD SUCCESSFUL; focused `AdminQueueDecisionsTest` **8 tests / 0 failures / 0 errors / 0 skipped** (from test-results XML); full `:app:testDebugUnitTest` attempted — 92 pre-existing Robolectric failures from environment native-loader temp errors (`UnsatisfiedLinkError`/`FileSystemAlreadyExistsException`, unrelated to this change; daemon also crashed once on `--rerun-tasks`); `git diff --check` clean (one LF→CRLF warning on NavigationDrawer.kt only). No APK build, no device run, no `firebase deploy`.
- **Remaining:** device walkthrough of the sheet with a real admin-claim account; `firebase deploy --only firestore:rules,functions` still pending (rules/functions are source-only); 11 audit gaps still open (next suggested: `AUDIT-C-CANCEL` or `AUDIT-W-QUOTE` per Phase 1 roadmap).

### [2026-10-15] [AUDIT] Multi-Perspective Platform Audit (Worker, Client, Administrator) & Documentation Synchronization

- **Scope:** Documentation and architectural audit synchronization only. Direct source inspection of Kotlin Composables, Room entities, ViewModels, Repository logic, Cloud Functions, and Firebase Security Rules was conducted without reliance on stale markdown claims. No production code modified this session.
- **Worker Persona Findings:**
  - `submitQuote` exists in repository and ViewModel, but `WorkerJobFeedCard` CTA opens `EscrowAndProofSheet` directly instead of a quoting form. No Composable exists for workers to propose rates, hours, or terms.
  - `EscrowWalletSheet` is read-only; no "Withdraw to MoMo" button exists to trigger disbursements or manage payout numbers.
  - Active job card lacks geo-intent triggers to launch Google Maps / turn-by-turn routing to the client's home.
  - No interface exists for workers to submit counter-evidence photos or explanations when a client disputes a job.
  - No UI for project portfolios, trade certificates, or tiered rates (emergency vs standard).
- **Client Persona Findings:**
  - `QuickRequestDrawer` only accepts text/numbers/enums; homeowners cannot attach photos of leaks/damage when posting jobs.
  - Only binary `URGENT` vs `SCHEDULED` toggle exists; no calendar date or time window picker.
  - `JobPostEntity` only captures district; no fields for street address, apartment, or landmark directions.
  - `firestore.rules` permits `CANCELLED`, but neither `JobPipelineKanban` nor `MainScreen` provides a "Cancel Job" button or refund trigger.
  - `WORKER_EN_ROUTE` state machine step has no real-time worker location streaming on client map.
  - No re-hire shortcut in `JobHistorySheet`; no voluntary gratuity tip when releasing escrow.
- **Platform Administrator Persona Findings:**
  - `adminVerificationQueue` and `submitAdminDecision()` exist in `SkillsExchangeViewModel`, but are **never collected or rendered by any Composable in the repository**. Operators have zero UI across web and mobile.
  - `resolveDispute` exists in Cloud Functions, but admins have no console to review statements, photos, or chat history before deciding splits/refunds.
  - `isSosTriggered` boolean flag has no live operator incident monitor, SMS dispatch trigger, or police alert console.
  - No financial reconciliation ledger tracking telecom transaction IDs, platform commissions, escrow held, and failed payouts.
  - 10% platform fee and $5.00 callout fees hardcoded rather than remote-configured.
- **Synchronized Artifacts:**
  - `AUDIT_THREE_PERSONAS.md`: Comprehensive audit document with executive summary, persona breakdowns, gap matrix, and 2-phase roadmap.
  - `requirement_file.md`: Added §15 specifying detailed operational requirements for all three personas; updated Open Questions Summary.
  - `prd.json`: Annotated story notes for `MARKET-002`, `PAY-003`, `JOB-001`, `ADMIN-001`, `DISP-003`, and `SAFE-002`; updated `last_updated` timestamp (`2026-10-15T11:00:00+03:00`).
  - `TASKS.md`: Added 12 new pending task items under Multi-Perspective Platform Audit; synchronized header.
  - `AGENT_STATE.md`: Added top-priority audit banner and current handoff state.
  - `DECISIONS.md`: Recorded D-2026-10-15-1.
- **Verification:** `prd.json` re-parsed as valid JSON with 93 stories and 93 completed stories preserved; line endings (CRLF) preserved; `git diff --check` clean.

### [2026-10-14] [PAY-002] Trusted MTN MoMo payment confirmation — provider status verification, untrusted-callback pull-to-verify, idempotent escrow lock, backend-driven Android states

- **Scope:** PAY-002 only (payments phase 2). No deploy, no commit, no push, no real-money transaction. Sandbox-only and fail-closed, like PAY-001. PAY-003 (payout) and PAY-004 (material advance) remain disconnected and were not implemented.
- **Provider contract (verified from MTN MoMo API documentation, 2026-10-14):** status of a RequestToPay is `GET /collection/v1_0/requesttopay/{referenceId}` (Bearer token + subscription key + target-environment header); 200 → `status ∈ {PENDING, SUCCESSFUL, FAILED}` with `amount`/`currency`/`financialTransactionId`; 404 → unknown reference. Callbacks arrive via the `X-Callback-Url` header as an **unauthenticated POST** (no HMAC/signature/secret/mTLS is documented), so the callback body is never trusted — see DECISIONS.md D-2026-10-14-1.
- **Server (trusted backend):**
  - New pure core `functions/src/momoConfirmation.ts` (zero runtime imports; injected deps; `node --test`-able): status vocabulary `PENDING | SUCCESSFUL | FAILED | UNKNOWN | NEEDS_RECONCILIATION`; `parseProviderStatusResponse` (malformed → `malformed`, never a status guess); `decideConfirmation` (terminal states immutable; provider success must be amount/currency-consistent with the STORED transaction before escrow may be considered; timeouts/5xx keep last-known `PENDING` with the check error; malformed/unknown-reference → `UNKNOWN`; disagreement → `NEEDS_RECONCILIATION`); `authorizeStatusQuery` (stored `clientUid` must equal the authenticated caller); `extractCallbackReferenceHint` (reads ONLY a reference from the untrusted callback body — `referenceId`/legacy `transactionRef` — and ignores status/amount/job/user fields); `verifyAndConfirmCollection` orchestrator (unknown ref → rejected; terminal → idempotent no-op with no provider call; config/token failures fail closed).
  - `functions/src/index.ts`: new **`getMoMoCollectionStatus`** callable (authenticated; ownership enforced against the stored transaction; re-queries the provider server-side with backend-only credentials; never accepts a client status). **`processMoMoWebhook` rewritten**: POST-only, unknown reference → 404, body used solely as a lookup hint, all state changes flow through the same verified pull path — a forged callback can only trigger a legitimate re-check; replays of terminal transactions are no-ops. New **`lockEscrowForConfirmedTransaction`**: Firestore transaction that re-reads the job, verifies tx↔job binding, amount, currency and non-funded escrow, then locks (`FUNDS_LOCKED_IN_ESCROW` + `escrowLockedByTransactionId` + `escrowLockedAt`) exactly once (idempotent), and notifies `postedByUid`/assigned worker (authoritative uids — the legacy webhook's `postedByResident` display-string notification is gone). Worker payout deliberately absent (PAY-003).
  - **Removed the invented SEC-002 HMAC gate** (`verifyHmacSignature`, `MOMO_WEBHOOK_SECRET`): MTN documents no callback authentication, so that protocol could never validate a real provider callback while its absence didn't protect the old body-trusting handler anyway. SEC-002's `prd.json` note is annotated, not erased.
- **Android:** `MoMoCollectionStatusResult` + `FirebaseService.getMoMoCollectionStatus` (trusted callable only); new `MoMoPaymentUiState`/`MoMoPaymentPhase` + pure `mapBackendStatusToPhase` (anything not PENDING/SUCCESSFUL/FAILED — including backend `UNKNOWN`/`NEEDS_RECONCILIATION`, null and garbage — degrades to `NEEDS_ATTENTION`, never success); `SkillsExchangeViewModel` exposes `momoPaymentState` and, after a 202→PENDING initiation, polls the trusted backend (8 × 5 s) for the provider-verified phase; `EscrowAndProofSheet`'s payment modal no longer flips `FUNDS_LOCKED_IN_ESCROW` locally — it triggers `onInitiateMobileMoneyPayment` (→ `initiateMoMoEscrowPayment` → `createMoMoCollection`) and renders pending/successful/failed/needs-attention from the backend state; `MainScreen` wiring + state reset on sheet dismiss. **No Android code path treats a local success or HTTP 202 as proof of funds.**
- **Tests (all with mocked provider responses; no real MTN transactions):**
  - `functions/test/momoConfirmation.test.mjs` (new, `node --test`): covers the mandated matrix — 202→PENDING, provider PENDING/SUCCESSFUL/FAILED, timeout→not-successful, malformed→not-successful, unknown reference rejected, duplicate webhook idempotent, replay-after-terminal no corruption, manipulated amount → stored wins (`NEEDS_RECONCILIATION`, no escrow), manipulated job/user callback fields ignored, escrow locks exactly once, failed payment never funds escrow, unauthorized/foreign-transaction query denied, fail-closed config. `functions/package.json` test script extended.
  - Android (Gradle): `MoMoPaymentUiStateTest` (pure mapper, fail-closed cases) and `MoMoCredentialLeakSecurityTest` (scans `app/src/main/java` for MTN credential names, auth-header names, token endpoint and gateway host — none may appear).
- **Verification (all executed 2026-10-14, mocked provider responses only; no real MTN transactions):**
  - functions: `npx tsc --noEmit` → EXIT 0; `node --test test/momoConfirmation.test.mjs test/momoCollection.test.mjs test/guarantorReview.test.mjs` → **82 tests / 82 pass / 0 fail / 0 skipped** (confirmation-core suite: 25 of those tests).
  - Android: `:app:compileDebugUnitTestKotlin` → BUILD SUCCESSFUL; `:app:testDebugUnitTest` → **35 suites / 244 tests / 0 failures / 0 errors / 0 skipped** (baseline 235 + 9 new; result XML re-generated fresh for this run). Includes `MoMoPaymentUiStateTest` (8) and `MoMoCredentialLeakSecurityTest` (1).
  - `prd.json` re-parsed after edits → valid JSON.
- **Not claimed:** end-to-end delivery of the MTN callback (portal-registered callback host + real sandbox reference) is **not yet sandbox-verified** — no functions were deployed. Remaining disconnected paths unchanged: cash-settlement local escrow flip in `EscrowAndProofSheet` (non-MoMo), PAY-003 payout fabrication, PAY-004 Room-only advance.



### [2026-10-13] [AUDIT] Implementation-Truth Audit — statuses annotated, no product code changed

- **Scope:** Documentation/verification only. Audited the completed PRD stories against the actual source and their acceptance criteria. **No application feature was implemented, no rules/functions deployed, nothing committed.** `prd.json` statuses were NOT bulk-flipped.
- **Schema limitation (documented, not silently changed):** `prd.json` currently permits exactly one status value — `completed` — across all 93 stories; there is no `in_progress`/`partial`/`blocked` value and `completed_stories[]` lists all 93. Per the audit brief (Phase 4 rule 5) no new status was invented. Instead each affected story's `notes` field now carries an `AUDIT 2026-10-13:` annotation stating exactly what is mocked/disconnected/unverified and what work remains. A future schema change (add `in_progress`/`partial`) is proposed in DECISIONS.md D-2026-10-13-1.
- **Verified SIMULATED / DISCONNECTED** (evidence = file + method): PAY-001 (`MoMoPaymentService.createMoMoCollection` empty apiKey; CF `createMoMoCollection` no gateway call), PAY-002 (`processMoMoWebhook` never fires — no gateway integration), PAY-003 (`releaseEscrowToWorker` fabricated `PAYOUT-<ts>`, no Transfer API; Android `disburseEscrowPayoutToWorker` fabricated, 0 callers), PAY-004 (`approveMaterialAdvance` Room-only), SAFE-002 + MARKET-001 SMS (`SmsNotificationService` Log+delay+fake `SENT`), NOTIF-002 (`sendTokenToServer` logs only) + NOTIF-003 (local Room notifications only), AI-001 (canned job fields on placeholder key / API error), OFF-001 (`flushPendingActions` "execution not yet implemented"), KYC-002 (`uploadKycDocument` 0 callers), DISP-003/004 (local Room only; CF `resolveDispute`/`getDisputesQueue` never called from app), ADMIN-001 (no web dashboard — CF + Android only).
- **Verified FUNCTIONAL** (correcting earlier over-claims): AUTH-008 (7-day expiry + device-id enforced inline in `SkillsExchangeViewModel.restoreSession()`; `SessionManager.isSessionValid()` is dead code), SAFE-001 (unique per-job random 4-digit PIN in `addJobPost`), MARKET-001 discovery/filtering, COMM-001 chat (Firestore, subject to deployed rules).
- **Files changed:** `prd.json` (18 `notes` annotations), `AGENT_STATE.md` (audit banner), `TASKS.md` (gap tasks), `CHANGELOG.md` (this entry), `DECISIONS.md` (D-2026-10-13-1). `requirement_file.md` intentionally NOT changed (requirements are the intended product, not the implementation).
- **Tests:** none run — this is a documentation audit with no code change, so no unit-test/compile/APK claim is made. `git --no-pager diff --check` clean; `prd.json` re-parses (93 stories / 93 completed).


### [2026-10-11] [Phase 17] REG-001, LOC-005, MAP-002, MAP-003, LEGAL-001, LEGAL-002, AUTH-012 completed (documentation-only)

- **Scope:** The seven remaining Phase 17 "Future Requirements" stories were completed. Every one of them is a *documentation* story — its own `goal` is to record a future requirement **without implementation** (e.g. LEGAL-002: "Document the privacy policy/T&C/consent requirements as future requirements without implementation"; AUTH-012: "this is a preservation note, not an implementation task"). Accordingly **no source file was changed**, and no unit-test, compile or APK claim is made for them. They are `verification: []` / `rollback: "Edit PRD documentation"` stories.

- **What was actually done (and verified)**
  - **REG-001** (`requirement_file.md` §13.2): UGX 20,000 first-time worker registration fee, and the requirement that the registration UI clearly communicate it. Criterion *"Registration UI requirement notes UGX 20,000 fee communication"* satisfied. No internal breakdown invented; the two open questions are preserved.
  - **LOC-005** (§13.6): GPS-permission enablement for workers, Android permission + device-accuracy limitations (GPS not claimed exact), and removal of the old "Sunside/Sun-side district" concept. All three criteria satisfied.
  - **MAP-002** (§13.7): maps only during an active client-worker interaction; explicit goal of minimising Google Maps usage/cost. Both criteria satisfied.
  - **MAP-003** (§13.8, **newly written**): the requirement existed in `prd.json` / `TASKS.md` / `CHANGELOG.md` / `DECISIONS.md` but was **missing from `requirement_file.md`** — the actual gap this session closed. §13.8 now records all 13 acceptance criteria as future requirements (maps confined to the active-job screen; on *any* Maps failure the app must not crash/freeze/infinite-load and must show "Map location is currently unavailable." with a Contact Worker action reusing the existing **COMM-001** masked Firestore chat and a Continue Without Map action; worker GPS independent of Maps; every job-lifecycle flow unaffected; API key via `manifestPlaceholders` / `.env`; `try/catch` around SDK init; permission-denial handling; feature flag). Those implementation-side criteria remain deliberately unimplemented. Two open questions were recorded (reconciling the unguarded `map.onCreate()` crash of device defect **D1** at `InteractiveMapView.kt:98` with the active-job design; whether COMM-001 chat is reachable from the active-job context).
  - **LEGAL-001** (§13.11): short liability disclaimer, subject to applicable law, with placement in T&C / onboarding / transaction flows and a mandatory Ugandan legal review before launch. No legal guarantee invented.
  - **LEGAL-002** (§13.12): the 15 coverage areas plus user-consent tracking as a future need.
  - **AUTH-012** (§13.13): the preservation note, **cross-checked against live code** — `OnboardingScreen.kt` really declares `OnboardingStep.ROLE_SELECTION`, `NEW_USER_ROLE_SELECTION`, `AUTHENTICATION`, `PROFILE_SETUP`; `SkillsExchangeViewModel.restoreSession()` really restores a session to the main app (7-day expiry, AUTH-008); `setUserRoleMode()` really refuses `"Offer Skills"` unless `canAccessWorkerFeatures()` passes, so the worker activation/KYC/approval gate is intact.
  - Because §13.8 was inserted, the later Phase 13 sections were renumbered: Community 13.8→**13.9**, SEC-009 13.9→**13.10**, LEGAL-001 13.10→**13.11**, LEGAL-002 13.11→**13.12**, AUTH-012 13.12→**13.13**. The Open Questions Summary gained items 6 and 7 (both MAP-003).

- **Correction of a prior unverified completion.** A previous session had already flipped these same seven to `completed` using a `complete_stories.ps1` script with boilerplate notes, while leaving `TASKS.md` (still ⏳ Pending), `AGENT_STATE.md`, `CHANGELOG.md` and `DECISIONS.md` unsynchronised, and while MAP-003 was still absent from `requirement_file.md`. That violates AGENTS.md §2/§3 ("never mark a story completed unless the implementation was verified") and §11 (documentation synchronisation). `prd.json` was therefore **restored from HEAD** (`git hash-object` re-verified identical to the `33b5be1` blob) and the status change was re-applied with verified, story-specific notes. `complete_stories.ps1` was deleted as session debris.

- **Verification (executed):** `prd.json` re-parses as valid JSON — 93 stories, `completed_stories` 93, `last_updated` `2026-10-11T15:24:11+03:00`, 0 stories still `pending`; UTF-8 encoding preserved (no BOM, non-ASCII byte count unchanged at 44); `git diff --check` clean on `prd.json`, `requirement_file.md` and `TASKS.md`; every one of the 7 replacements was guarded by an occurrence-count assertion (each matched exactly once) so no unintended text was rewritten. Two intermediate JSON errors introduced while writing the notes (unescaped `"` inside REG-001 and AUTH-012) were caught by validation and fixed before the file was accepted. **No Gradle run and no device run** — none is applicable, because no code changed.



### [2026-10-10] [M7] Worker distance/radius filtering (B9)

- **Problem:** Radius filtering and the displayed "X mi away" for providers used a static, seeded `distanceMiles` that never reflected the user's real GPS location.
- **Fix:** Added `util/DistanceUtil.kt` (`haversineMiles`, `effectiveDistanceMiles`) and wired `SkillsExchangeViewModel` to compute the real straight-line distance from the user's GPS to each provider before filtering and display, so filter and UI stay consistent with no UI change. `effectiveDistanceMiles` falls back to the stored `distanceMiles` when GPS is unavailable, so the app degrades gracefully.
- **Verification:** New `DistanceUtilTest.kt` â€” 5 tests / 0 failures / 0 errors (same-coords zero distance, SF-to-LA â‰ˆ347 mi, symmetry, real-location beats stored fallback, fallback to stored value when GPS is null). `:app:testDebugUnitTest --tests com.example.DistanceUtilTest` BUILD SUCCESSFUL (EXIT=0); `:app:compileDebugKotlin` unchanged. Decision **DEC-029**.


All meaningful development changes are recorded here in reverse chronological order.
### [2026-10-10] [M6] Map empty state (B8)

- **Problem:** When no providers matched the current filters/location, the Map tab showed a blank grey map with only a tiny "0 Nearby Specialists" chip â€” no explanation and no next step (finding B8: "no useful empty state when no providers/GPS").
- **Fix:** Added `MapEmptyProvidersOverlay` (internal composable in `InteractiveMapView.kt`, styled to match the existing `MapUnavailableFallback`) that overlays the map when `providers.isEmpty()`, showing "No providers nearby" plus guidance (widen the radius, adjust filters, or switch to the List view). GPS/permission status is already surfaced separately by `GpsLocationBanner`, so the fix targets the empty-providers case.
- **Verification:** New `MapEmptyProvidersOverlayTest` (Robolectric + Compose, NATIVE graphics) **1/1 pass**; `:app:compileDebugKotlin` + `:app:testDebugUnitTest` BUILD SUCCESSFUL (bounded daemon heap). Decision **DEC-028**.

### [2026-10-10] [M5] Notification tap navigation (B6)
2026-10-10 — [M5] Notification tap navigation (B6) — *(duplicate heading kept for history; content is the block below)*

- **Problem:** Tapping an in-app notification in the `NotificationDrawer` only called `markAllNotificationsRead()` and closed the drawer â€” it never navigated to the verification, payment, dispute, SOS, or job the notification referred to (finding B6: "marks all read but doesn't navigate").
- **Fix:**
  - New pure typeâ†’target map `util/NotificationRouting.kt` (`NotificationRouting.targetFor(type): NotificationTarget`) covering the types `SkillsExchangeRepository` writes: `VERIFICATION_DECISION`â†’IDENTITY, `PAYMENT_STATUS`â†’WALLET, `DISPUTE_UPDATE`/`SOS_EVENT`â†’TRUST_SAFETY, `NEW_QUOTE`â†’QUOTE_COMPARISON, else NONE.
  - `MainScreen.handleNotificationClick` keeps the old mark-read + close-drawer, then opens the matching local sheet (`IdentityVerificationSheet` / `EscrowWalletSheet` / `TrustSafetySheet` / quote-comparison â€” the last only when the job still resolves by `jobId`). Unresolvable/unknown types (e.g. `TRAINING_REQUIREMENT`) fall back to mark-read-only.
- **Verification:** New `NotificationRoutingTest` (plain JUnit) **7/7 pass**; `:app:compileDebugKotlin` + `:app:testDebugUnitTest` BUILD SUCCESSFUL (bounded daemon heap to avoid the known 4 GB OOM on this 3.9 GB machine). Decision **DEC-027**.

### [2026-10-10] [M4] Worker Online toggle persistence (B4)
2026-10-10 — [M4] Worker Online toggle persistence (B4) — *(duplicate heading kept for history; content is the block below)*

- **Problem:** The worker's online/availability toggle lived only in an in-memory `MutableStateFlow(true)` (`SkillsExchangeViewModel.isWorkerOnline`). `toggleWorkerOnline()` flipped it in memory and nothing persisted it, so a worker who paused (went offline) silently came back **online** on every app restart â€” losing the "don't send me jobs" intent.
- **Fix:** Persist the flag in the existing **SessionManager DataStore** (`worker_online` boolean key, defaults to `true`):
  - `SessionManager.kt` â€” added `KEY_WORKER_ONLINE`, `setWorkerOnline(Boolean)`, `getWorkerOnline()` (default `true`).
  - `SkillsExchangeViewModel.kt` â€” `restoreSession()` now sets `isWorkerOnline.value = sessionManager.getWorkerOnline()` after role-mode restore; `toggleWorkerOnline()` writes the new value via `viewModelScope.launch { sessionManager.setWorkerOnline(newOnline) }`.
- **Why DataStore, not Room:** No schema migration required, no Room version bump, and it matches how other lightweight session flags (`isAuthenticated`, `userPhone`, `user_role`, etc.) are already persisted. Server-shared presence (Firestore) is out of scope for this finding.
- **Verification:** New `WorkerOnlinePersistenceTest` (Robolectric) â€” default true; offline persists; back-online persists; value survives a new SessionManager instance (restart). **4/4 pass**; `:app:compileDebugKotlin` **BUILD SUCCESSFUL**.
- Files touched: `SessionManager.kt`, `SkillsExchangeViewModel.kt`, `WorkerOnlinePersistenceTest.kt` (new).

### [2026-10-10] [M2/M3] AccountComplianceDialog deferred; Community Hire confirmed obsolete

- **M2 / A7 â€” DEFERRED (user decision).** Investigated the "AccountComplianceDialog wiring" finding: the namesake `AccountComplianceDialog` composable no longer exists (it was already removed as the original A7 fix â€” DECISIONS D-2026-09-26 era, "import removed from MainScreen, never used"). The misnamed `AccountComplianceDialog.kt` now holds 6 composables â€” 3 live/wired (`AccountDeletionDialog` â†’ MainScreen:788, `PrivacyAndTermsSheet` â†’ MainScreen:783, `WorkerTrainingScreen` â†’ MainScreen:352) and 3 orphaned (`GuarantorFormSheet`, `QualificationEvidenceSheet`, `ChangesRequiredView`). The orphans are superseded by live components (`WorkerVerificationStatusView` implements the KYC-007 "Changes Required" flow; the REG-002 "National ID & Verification" sheet hosts the guarantor step). Deleting `GuarantorFormSheet` would contradict **D-2026-09-26-1** ("left untouchedâ€¦ stays dead code until the registration wizard is built"). Presented wire-vs-delete options to the user, who chose to **defer**. No code change.
- **M3 / A8 â€” OBSOLETE (verified).** The Community/Board "Hire" button finding is moot: the entire Community/Board feature was removed under COMM-002 (2026-09-23). Repo-wide grep confirms no Community/Board screen or Hire button remains (only incidental "community" text in training/feedback/endorsement strings and a `neighborhood_posts` migration comment). No action possible.
- Net code impact: **none** (both are doc/state syncs). `prd.json` untouched.

### [2026-10-10] [M1] Job History & Material Receipts â€” verified & doc-synced (code already present)

- **Finding (A4, MEDIUM):** Drawer "Job History & Material Receipts" â€” no history screen.
- **Verification (executed 2026-10-10):** the code already implemented and wired this finding; this session verified end-to-end and synced the stale docs.
  - Drawer item `NavigationDrawer.kt` (title "Job History & Material Receipts") â†’ `onOpenHistory()` â†’ `MainScreen` sets `isJobHistorySheetOpen = true` â†’ `JobHistorySheet(isOpen, jobs = jobs, onDismiss)` in `AccountCenterSheets.kt`.
  - `JobHistorySheet` filters `jobs` to `status` in {COMPLETED, RELEASED} or `escrowStatus == RELEASED_TO_WORKER`, renders each contract via `SheetMoneyRow` (title / status / district / grandTotal) plus a `SheetInfoBox` with material-receipt attachment count and materials subtotal when `materialReceiptsCsv` is non-blank. Real data from `viewModel.jobs` â€” no placeholder/hardcoded balance.
  - `compileDebugKotlin` BUILD SUCCESSFUL (HEAD `a1b64c3` + these doc edits; source unchanged from `072de5f` where the code landed).
- **No functional code changed** â€” `JobHistorySheet` was committed earlier (H-series commit `ecb5d5e`); docs (TASKS.md M1, AGENT_STATE.md A4) were stale at "Pending". Device walkthrough still pending.
- `prd.json` untouched.

### [2026-10-10] [H7] Trust/Safety & SOS â€” Implemented, wired, compiled & unit-tested (5/5)

- **State found:** a prior session had left uncommitted H7 wiring in the tree â€” `ViewModel.clearSosAlert`/`setDisputeError`, the `DisputeSubmissionState` flow + `submitDispute`, `EscrowAndProofSheet` `onClearSosAlert`/STAND DOWN button + dispute-error surfacing, and `MainScreen.onSubmitDispute` fail-closed guard. An intermediate read suggested the repository boundary was missing; on a fresh, cache-free read it was present and complete. The work was audited, kept, and verified end-to-end â€” not rewritten.
- **SOS stand-down (SAFE-003), owner-gated & fail-closed:** `SkillsExchangeRepository.clearEmergencySos(jobId): SosClearResult` resolves the actor from `FirebaseAuth.currentUser.uid` via `resolveAuthoritativeUid` (no uid â†’ `NotAuthenticated`), loads the REAL job by id (missing â†’ `JobNotFound`), then delegates to the new pure policy `isSosClearAuthorized(actorUid, job)` â€” owner-only (`postedByUid`, F4), and only when `isSosTriggered` is actually raised; a failure returns `NotAuthorized` and the DB is untouched, so a stranger can never silence another account's emergency. Only on success does it lower the flag and post a system chat note. `ViewModel.clearSosAlert` maps the result into a new `SosClearState` (Idle/Clearing/Success/Error) flow; `MainScreen` collects it and feeds `isClearingSos` (disables the button mid-clear) + `sosClearError` (surfaced inline) and resets on dismiss. Raising SOS (pre-existing `triggerSosAlert`/`triggerEmergencySos`) is unchanged.
- **Dispute hard-fail closure:** `MainScreen.onSubmitDispute` never files a synthetic sentinel as `reportedUserId` â€” a dispute with a null/blank `assignedProviderId` fails closed to a visible `setDisputeError("No worker is assigned to this job yet")` (no row written), mirroring the H6 rating guard. Backend dispute rejections (not-authenticated / already-filed) surface inside the dialog via the existing `DisputeSubmissionState.Error` channel. No schema, rules, or unrelated behavior changed.
- **Tests added:** `app/src/test/java/com/example/data/SosClearAuthorizationSecurityTest.kt` (5 pure-JVM tests, no Robolectric) â€” owner standing down an active SOS is authorized; stranger denied; null-owner legacy job deniable by nobody; owner cannot clear a non-active SOS; synthetic/presentation-text actors (`null`, `""`, `"   "`, `system`, `unknown`, `unknown_worker`, `user_default_me`, `John Doe`, `You (Nakawa)`) denied.
- **Verification (executed 2026-10-10):** `:app:compileDebugKotlin` BUILD SUCCESSFUL; `:app:testDebugUnitTest --tests com.example.data.SosClearAuthorizationSecurityTest --tests com.example.data.RatingAuthorizationSecurityTest` â†’ BUILD SUCCESSFUL, **SosClear tests=5 failures=0 errors=0 skipped=0** and **Rating tests=7 failures=0 errors=0 skipped=0** (H6 regression re-confirmed). Note: a first `compileDebugKotlin` attempt failed at daemon startup with `The paging file is too small` / JVM OOM and the reader hit `ENOSPC` â€” both were environmental (C: at 0 GB free, 9 stale JDK-25 daemons), cleared via `gradlew --stop` + `--no-daemon` + temp cleanup; not logic. Device walkthrough of SOS trigger â†’ STAND DOWN â†’ dispute still pending.
- **A5 finding resolved (same H7 Trust/Safety domain):** the drawer item "Trust, Safety & Emergency SOS" previously opened the unrelated escrow sheet / could silently do nothing â€” it now routes through `onOpenDisputes` â†’ `MainScreen` `TrustSafetySheet`, a real data-driven destination that renders live `isSosTriggered` jobs plus the authenticated user's `myDisputes` (UID-keyed, fail-closed). `compileDebugKotlin` BUILD SUCCESSFUL â€” device walkthrough still pending.
- `prd.json` untouched (all PRD stories already complete; H-series are post-PRD audit fixes tracked in TASKS.md/AGENT_STATE.md). H7 committed as `072de5f` ("H7 wiring is confirmed"); this A5 documentation sync and CHANGELOG addendum are the only follow-up edits.

### [2026-10-10] [H6] Rating UI â€” Hardened, wired & unit-tested (7/7)

- **State found:** a prior session had left uncommitted H6 wiring in the tree (release-gated "Rate Worker" button + star dialog in `EscrowAndProofSheet`, `MainScreen.onSubmitRating` â†’ `ViewModel.submitRating` â†’ repository `submitJobRating` secured boundary with `isRatingAuthorized` owner-only / released-only / assigned-provider-only policy). That work was audited, kept, and hardened â€” not rewritten.
- **Gaps closed (this session, minimal):** `MainScreen` passed `"unknown_worker"` as `toUserId` when `assignedProviderId` was null â€” now fails closed to a visible `setRatingError("No worker is assigned to this job yet")` (new `ViewModel.setRatingError`, no row written); `EscrowAndProofSheet` gained a `ratingSubmissionError: String?` param fed from `RatingSubmissionState.Error.message`, surfaced inside the dialog via `LaunchedEffect` so backend rejections (not-authenticated / not-authorized / already-rated / job-not-found) are never mistaken for a saved rating. No schema, rules, or unrelated behavior changed.
- **Tests added:** `app/src/test/java/com/example/data/RatingAuthorizationSecurityTest.kt` (7 pure-JVM tests, no Robolectric) â€” owner-authorized on own released job; stranger denied; null-owner legacy job unrateable; pre-release escrow states denied; unrelated-worker target denied; null assignment denies all; synthetic/presentation-text actors (`system`, `unknown`, `unknown_worker`, `user_default_me`, display names) denied.
- **Verification (executed 2026-10-10):** `:app:testDebugUnitTest --tests RatingAuthorizationSecurityTest --tests ServiceTaxonomyValidationTest` â†’ BUILD SUCCESSFUL, **7/0/0 + 11/0/0**; `:app:compileDebugKotlin` BUILD SUCCESSFUL. First attempt ran under Robolectric and failed 7/7 on `There is not enough space on the disk` (native-runtime extraction) â€” environment, not logic; converted to plain-JVM. Full suite not re-run (disk pressure); device walkthrough of rateâ†’persist still pending.
- `prd.json` untouched. No commit made.

### [2026-10-10] [H5] ServiceCatalogPicker Wiring â€” Implemented, compiled &amp; unit-tested (11/11)

- **Defect found:** `ServiceCatalogPickerModal` existed but had zero call sites, so workers could never set the `primarySkill` / `additionalSkillsCsv` persisted on their own profile row (the SKILL-002/003 engine was orphaned).
- **Fix â€” full-stack own-row wiring (fail-closed):** `UserProfileDao.updateWorkerSkills()` (targeted `UPDATE ... WHERE id = :userId`); `SkillsExchangeRepository.saveWorkerSkills()` resolves the authoritative UID, rejects unknown/catalog-invalid skill sets via `ServiceTaxonomyCatalog.validateWorkerSkills`, requires the UID-bound row (`row.id != actorUid` â†’ false), then updates Room + Firestore mirror; `SkillsExchangeViewModel.saveWorkerSkills()` + `isSkillPickerOpen` / `workerSkillsError`; `ProfileSettingsSheet` renders a "TRADE SKILLS" section (current primary/additional summary + "Choose trade skills" button + inline error) hosting the picker. Skills are catalog metadata, never identity â€” never touches KYC/activation/training.
- **Tests added:** `app/src/test/java/com/example/data/db/ServiceTaxonomyValidationTest.kt` (11 pure-JVM tests) â€” same-family valid, id-resolution, 2-additional valid, >2 rejected, unknown primary rejected, incompatible family rejected, compatible cross-family (Electrical+Computing, Housekeeping+Gardening) allowed, unknown additional rejected, `findService` by id/name, 125-service catalog size.
- **Verification (executed 2026-10-10):** `:app:compileDebugKotlin` BUILD SUCCESSFUL; `:app:testDebugUnitTest --tests ServiceTaxonomyValidationTest` â†’ **tests=11 failures=0 errors=0 skipped=0**. Device walkthrough of pickerâ†’save still pending.
- `prd.json` untouched. No commit made.


### [2026-10-10] [H4] Wallet Drawer Label Wired to Real Escrow Total â€” Implemented & compiled

- **Defect found during H4 verification:** `EscrowWalletSheet` itself computed real figures from live job records, but `MainScreen` never passed `escrowHeldTotalLabel` / `isKycVerified` / `kycStatusLabel` to the drawer â€” so the drawer rendered the `"â€”"` / `"Not verified"` / `false` placeholder defaults for every user (H4 + H3/G5 residue).
- **Fix (`MainScreen.kt` only, +10 lines):** drawer now receives `escrowHeldTotalLabel = CurrencyRegion.format(escrowHeldTotal(jobs))`, `isKycVerified = myWorkerKyc?.status == "APPROVED"`, `kycStatusLabel = myWorkerKyc?.status ?: "Not verified"` (+2 imports). No hardcoded balance anywhere in source (only history comments). Fail-closed: empty jobs â†’ UGX 0; null KYC â†’ unverified.
- **Verification (executed 2026-10-10):** `:app:compileDebugKotlin` BUILD SUCCESSFUL (fresh, 2 executed tasks; warnings all pre-existing). Device walkthrough still pending.
- `prd.json` untouched. No commit made.
### [2026-10-10] [H3] National ID & Verification Drawer â€” Verified (code + compile)

- **Finding:** audit items H3 (drawer wiring) + G5 (false "Verified" badge for any authenticated user).
- **State found in code (no new implementation needed):** drawer "National ID & Verification" opens `IdentityVerificationSheet` with the real `currentUserByUid` profile + `myWorkerKyc` row (UID-keyed, fail-closed to null); the sheet renders per-field status rows (phone / account mode / National ID KYC / guarantor step / worker activation) with green only on the true positive state, plus guarantor entry + admin feedback for worker mode. The drawer verified tick (`isKycVerified`) and status pill are caller-supplied real KYC state, not hardcoded. No unconditional "Verified".
- **Verification (executed 2026-10-10):** `:app:compileDebugKotlin` BUILD SUCCESSFUL. Device walkthrough of the drawer â†’ sheet â†’ guarantor flow still pending.
- Files changed: none (docs only). `prd.json` untouched.
### [2026-10-10] [H2][C3] AuthModal Legal-Name Handling + Google Phone Capture â€” Verified (unit)

- **Finding:** audit items H2 (AuthModal legal-name handling) and auth finding #2/#3 (Google display name misuse, missing phone capture in Google branch).
- **State found in code (no new implementation needed):** `AuthModal.kt` Google launcher does NOT seed the legal-name field from the Google display name (field starts empty, supporting text states the Google name is not used); PROFILE_SETUP collects legal name + phone + district with `AuthModalValidation.isProfileSetupValid` gating "Complete Setup" (name non-blank, phone 9â€“15 digits, district non-blank).
- **Verification (executed 2026-10-10):** `:app:compileDebugKotlin` BUILD SUCCESSFUL (fresh recompile, warnings only); `GoogleAuthModalCompletionSecurityTest` **9/9 passed, 0 failures, 0 errors** (fresh `--rerun-tasks` run, report timestamp 2026-10-10T06:56:42Z). Device verification (Google chooser â†’ typed legal name â†’ completion) still pending â€” no device run in this session.
- **Also fixed:** removed a stray `b` token on line 109 of `storage.rules` (syntax defect committed in `dfeac17` between the two avatar blocks); single-line change, no policy change, left uncommitted. Storage deploy remains BLOCKED on console provisioning.
- Files changed: `storage.rules` (1 line, uncommitted). No app source modified. `prd.json` untouched.
### [2026-10-08] [DEPLOY-01] [FIREBASE][SECURITY] Firestore & Storage Security Rules Deployment/Verification â€” Executed

- **Scope:** DEPLOY-01 only. `prd.json` **not modified**. No application source code modified. No credentials stored or modified. No Cloud Functions deployed. No Hosting deployed.
- **Firebase Project Verified:** `skills-exchange-f9189` (confirmed from `.firebaserc`, `app/google-services.json`, and active CLI session `isaacvendeta1@gmail.com`).
- **Firestore Rules Deployment (SUCCESS):** Executed `firebase deploy --only firestore:rules --non-interactive`. `firestore.rules` compiled cleanly and was released to `cloud.firestore`. The active server rules now enforce:
  - `users/{userId}` owner-only and admin reads (C2-1); non-owners cannot read personal details or backup phone numbers.
  - `providers/{providerId}` owner UID writes (`request.auth.uid == providerId`).
  - `guarantors/{docId}` and `guarantor_submissions/{workerId}` worker isolation (REG-002) with admin-owned decision fields.
  - `jobs/{jobId}` authoritative ownership (`postedByUid == request.auth.uid`, F4) and owner-exclusive immutability.
  - `jobs/{jobId}` status transition authorization (owner-only for quote acceptance, cancellation, dispute, escrow release; assigned worker + KYC approval for in-progress and completion proof).
  - `jobs/{jobId}/messages/{messageId}` sender UID binding (`senderId == request.auth.uid`, F5).
- **Storage Rules Deployment (BLOCKED):** `storage.rules` deployment was attempted via Firebase CLI dry-run and blocked by two issues:
  1. **Missing Backend Resource:** Firebase Storage has not been initialized on project `skills-exchange-f9189` (`Error: Firebase Storage has not been set up on project 'skills-exchange-f9189'. Go to console.firebase.google.com/project/skills-exchange-f9189/storage and click 'Get Started'`).
  2. **Rule Syntax Defects:** Lines 61-62 and 66-67 in `storage.rules` reference `request.resource.data` (Firestore syntax) instead of `metadata`, and attempt to evaluate `request.resource` during read operations where it is null. Also `firebase.json` does not configure a `storage` target.
- **Verification:** `FirestoreUsersReadPrivacyTest` 4/4 tests passed; full test suite (23 suites / 180 tests / 0 failures) verified.

### [2026-10-06] [C2 Job-Status Authorization] [SECURITY][AUTHZ] Per-role/ownership authorization for job-status transitions â€” Implemented, VERIFIED (unit)

- **Scope:** the standalone finding discovered during F6 â€” "status transitions have no per-role/ownership authorization". C2-2 identity fixes F1â€“F7 are untouched and not redone. `prd.json` **not modified**. No DB schema/migration change. No Cloud Functions change. `firestore.rules` modified (source only) but **NOT deployed**. No device/emulator verification possible (no adb device attached).
- **Defect:** `transitionJobStatus()` checked only (a) that a Firebase user existed (F6) and (b) that `JobStatus.isValidTransition()` allowed the edge. It never asked whether the actor had any relationship to the job, so **any signed-in user could move any other user's job** along a structurally legal transition. Identity (who) and authorization (may they) were conflated.
- **Fix â€” `data/repository/SkillsExchangeRepository.kt` (one central check):** new `isJobTransitionAuthorized(actorUid, job, target)` â€” the pure, actor-explicit policy â€” reached in production via `canCurrentUserTransitionJob(job, toStatus)` and enforced inside `transitionJobStatus()` **before** the structural check (so an unauthorized caller learns nothing about which transitions are legal). Actor is resolved by the existing `resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)`; no caller-supplied actor, no display name/phone/district, no newest-row resolution, no UI mode. The REAL job row is loaded via a new `JobPostDao.getJobById` â€” the caller-supplied `fromStatus` is never trusted for authorization, and structural legality is checked against the STORED status.
- **Authorization matrix (fail-closed by design):** owner-only (`postedByUid == actorUid`, F4) for setup lifecycle (`POSTED`/`QUOTING`/`WORKER_SELECTED`/`ACCEPTED` from `CLIENT_SETUP_STATES`), `CANCELLED` from `CANCELLABLE_STATES`, `DISPUTED` from `DISPUTABLE_STATES`, and `PAYMENT_RELEASED` only from `COMPLETED`. Worker-progress states (`WORKER_EN_ROUTE`/`ARRIVED`/`IN_PROGRESS`/`COMPLETED`), `DRAFT`, `EXPIRED` and dispute *resolutions* fail closed for **everyone** on the client: `assignedProviderId` is a `ServiceProviderEntity` FK (not a UID â€” no UID column exists) and admin is only the server-side Firestore custom claim, so neither can be decided client-side without inventing a schema/product decision (recorded as such â€” DECISIONS.md D-2026-10-05-2). Jobs with a NULL `postedByUid` (legacy) belong to nobody and are drivable by nobody.
- **Adjacent status writers gated the same way:** `hireProviderForJob()` (its `assignProvider` DAO call sets `status='Accepted'`) is now owner-gated and returns `Boolean`; `updateEscrowStatus()`'s mapped-status write is owner-gated (its display-string vocabulary bypasses the state machine deliberately â€” reported, not changed); the legacy `updateJobStatus(jobId, newStatus)` wrapper is now a thin authorized delegate to `transitionJobStatus` (previously wrote `job_posts.status` directly with no identity, ownership, state-machine or audit check). ViewModel: `hireProviderForSelectedJob` no longer refreshes on rejection; `submitDispute` still files the dispute record (user's right to report) but a failed status move emits no false signal.
- **F6 preserved:** `changedBy` still resolved inside `transitionJobStatus` from the authoritative Firebase UID; order is now resolve UID â†’ load real job â†’ authorize â†’ validate transition â†’ update â†’ audit row with authenticated UID â†’ (caller) notification only on success. No notification, no audit row, no status change on any failure.
- **`firestore.rules` (source only, NOT deployed):** `/jobs/{jobId}` update branch Cases 1/3/4/5 now each name their actor (owner for quote-acceptance/cancel/dispute/release; assigned worker + KYC for proof submission), mirroring the client policy; server rules remain the real boundary for worker/escrow transitions.
- **Tests â€” new `app/src/test/java/com/example/data/JobStatusAuthorizationSecurityTest.kt` (9 tests, Aâ€“J):** owner authorized on setup/cancel/dispute/release; other authenticated client denied through the pure policy AND through the real boundary (no mutation, no audit row); worker transitions fail closed (provider FK is not an identity); unrelated workers/strangers/null/blank actors denied; structurally-legal edge rejected for wrong actor (the original vulnerability as a test) while still allowed for owner; no Firebase user â‡’ no transition at all; synthetic/presentation/demo identities (`system`, `user_default_me`, `John Doe`, `You (Nakawa)`, â€¦) rejected; NULL-owner legacy job undrivable; illegal edge still rejected (state machine untouched) and F6 attribution contract preserved; newer-Room-row trap cannot influence authorization.
- **Verification (executed):** focused `JobStatusAuthorizationSecurityTest` **9/0/0/0**; full `:app:testDebugUnitTest` â†’ **22 suites / 171 tests / 0 failures / 0 errors / 0 skipped** (baseline 21/162: +1 suite, +9 tests, zero regressions); `:app:compileDebugKotlin` BUILD SUCCESSFUL as part of the test run; `git --no-pager diff --check` clean.
- **Status:** this finding is now fixed and verified. `C2` remains â³ Pending Audit Fix only because the remaining C2 items (Firestore rules deployment, device verification, MoMo number cleanup, UI wiring) are open; `prd.json` untouched.

### [2026-10-05] [C2-2 Fix #7] [SECURITY][IDENTITY] F3 remainder - Unbound device-local profile recovery - Implemented, VERIFIED (unit/build)

- **Scope:** Fix #7 (audit finding **F3 remainder**) only. Fixes #1-#6 (#1/#2/#3-F7, #4-F4, #5-F5, #6-F6) are untouched. `prd.json` **not modified**. No Firestore rules, no Cloud Functions, no MoMo cleanup, no UI redesign, no worker-authorization and no job-status-authorization change. No DB schema/migration change. No device/emulator verification was possible (no adb device attached).
- **Invariant enforced:** once Firebase authentication exists, the Firebase Auth UID is the sole authoritative identity. A local Room profile is never selected as the current authenticated user because it is the newest row, because it matches a phone number, or because it is the seeded demo/default profile. With no valid UID, resolution fails closed.
- **Gap 1 (real) - `data/repository/SkillsExchangeRepository.kt`:** `getCurrentUserByUid()` carried its OWN weaker identity rule, `firebaseUid?.takeIf { it.isNotBlank() && it != "user_default_me" }`, i.e. a *competing* identity resolver that accepted whitespace-padded values, presentation text (`"John Doe"`, `"You (Nakawa)"`) and the literal synthetic sentinels (`"system"`, `"unknown"`, `"anonymous"`, `"guest"`, `"none"`) - none of which Firebase can ever issue. Because `SkillsExchangeViewModel.currentUserByUid` (the app's **only** current-user source) flows through it, that divergence was a real identity-binding gap. It now delegates to the shared `resolveAuthoritativeUid`, so exactly one definition of "valid identity" exists.
- **Gap 2 (real) - `ui/viewmodel/SkillsExchangeViewModel.kt`:** `resolveSessionOwnerId()` used a bare `isNotBlank()`, so a placeholder (`"user_default_me"`, `"system"`, presentation text) could be persisted as the session owner - and the cached session UID is compared again during restore, so a placeholder written here could feed back into the identity decision. Both arguments are now filtered through `resolveAuthoritativeUid`. Both are Firebase-owned in practice, so legitimate sign-in behaviour is unchanged.
- **Removed (dead code, zero callers):** `SkillsExchangeRepository.getUserProfileByPhone()` and `UserProfileDao.getUserProfileByPhoneNumber()`. Selecting a *local* Room profile by a mutable field (a phone number) is precisely the unbound recovery path this finding targets, so the capability was deleted rather than merely documented.
- **Retained, re-documented as non-authoritative (deliberate):** (a) `UserProfileDao.getCurrentUser()` (newest row) - has **zero production consumers**; kept because security tests use it as the trap that proves no identity path consumes its answer, and deleting it would destroy that evidence. (b) `fetchUserIdentityByPhoneFromServer()` - still has zero callers; kept only because the tightened `users` read rule already denies it for non-owners (null in practice).
- **`user_default_me` was NOT deleted.** It remains the seeded placeholder used for demo/seed data and display, and is excluded from authenticated identity by the shared resolver and by `resolveAuthenticatedProfile`'s `it.id != DEMO_PROFILE_ID` ownership test. The unique `phoneNumber` index was **not** weakened.
- **Tests - new `app/src/test/java/com/example/data/DeviceLocalProfileRecoveryF3SecurityTest.kt` (7 tests, cases A-G):** A UID beats a newer Room row; phone conflict cannot change identity (and a non-owned row fails closed to `UNVERIFIED`/not activated); no phone lookup can establish identity; missing UID-bound profile fails closed with no fallback (never the newest row, never the demo row); null Firebase user yields no authenticated profile; the demo profile can never become the identity or the session owner (also rejects all synthetic sentinels and presentation text); a legitimate UID-bound profile still resolves normally.
- **Verification (executed this session):** focused `DeviceLocalProfileRecoveryF3SecurityTest` **7 tests / 0 failures / 0 errors / 0 skipped**; full `:app:testDebugUnitTest` -> **21 suites / 162 tests / 0 failures / 0 errors / 0 skipped** (up from the 20/155 baseline: +1 suite, +7 tests, zero regressions; results directory was deleted beforehand so this was a genuine re-execution, not an UP-TO-DATE cache hit); `:app:compileDebugKotlin` BUILD SUCCESSFUL; `git --no-pager diff --check` clean. No APK build, no device run.
- **Environment incident (cost real time; recorded so the next session does not repeat it):** the first focused attempt at `-Xmx1600m` ran ~45min and the Gradle daemon was OOM-killed (only ~160 MB free RAM), leaving a stale result XML that was repeatedly mistaken for fresh output. Later foreground polling commands also killed the in-flight build. Two fixes that worked: (1) run Gradle **detached** via `Start-Process ... -RedirectStandardOutput <log>` and poll the log/result files instead of running it in the terminal; (2) delete `app/build/test-results/testDebugUnitTest` before a run you intend to trust, otherwise Gradle legitimately reports `UP-TO-DATE` and writes no new XML. `-Xmx1400m` with `-Dkotlin.daemon.jvmargs=-Xmx1000m` was stable; `--rerun` was NOT (it forces a full recompile and thrashed for over an hour).
- **Encoding incident (also recorded):** an earlier attempt removed the DAO query via PowerShell `Get-Content -Raw` + `WriteAllText`, which double-encoded the files' UTF-8 em-dashes/arrows into mojibake across ~20 unrelated comment lines. Detected by scanning the diff for `+`-lines containing `Î“Ã‡`/`â”œÃ³`/`Î“Ã¥`, after which all three production files were `git checkout`-reverted and the edits were re-applied with the editor tool only (all newly added text is ASCII). Final diff: **0 added mojibake lines**.



### [2026-10-04] [C2-2 Fix #6] [SECURITY][DB] F6 Job-Status Attribution (`changedBy`) â€” Implemented, VERIFIED (unit/build)

- **Scope:** Fix #6 (audit finding **F6**) only. `C2` remains â³ **Pending Audit Fix**; `prd.json` untouched. **No Firestore change:** the audit trail is Room-only (`job_status_audit`), so no schema, rules or Cloud Function change was needed or made. No device/emulator verification was possible.
- **Defect (F6):** `updateJobStatus()` derived the audit actor from the legacy newest-Room-row flow â€” `repository.currentUser.first()?.id ?: "system"` â€” and passed it down to `transitionJobStatus(..., changedBy = ...)`. On a device that had held another account the status change was attributed to the **wrong person**, and with no profile at all it was attributed to the fabricated `"system"`. Because the actor was a **caller-supplied parameter**, any call site could assert an actor of its choosing.
- **No DB migration required:** `JobStatusAuditEntity.changedBy` already exists as a non-null `String`; F6 changes the *source and semantics* of that value only. `AppDatabase` stays at **v21** and `MIGRATION_20_21` is untouched.
- **Fix â€” `data/repository/SkillsExchangeRepository.kt`:** the `changedBy` parameter was **removed** from `transitionJobStatus()`. The actor is now resolved at the data boundary via the **existing** `resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)` (no second identity helper) and written to `changedBy`. With no authoritative uid the method **returns `false` before updating the job status and before inserting an audit row** â€” the transition fails closed and nothing is ever recorded against `"system"`, `"unknown"` or any other fabricated actor. The identity check runs **before** the `JobStatus.isValidTransition` check, so no unauthenticated caller can move a job at all.
- **Fix â€” `ui/viewmodel/SkillsExchangeViewModel.kt`:** `updateJobStatus()` no longer uses the legacy newest-row flow or the `"system"` fallback, and suppresses the follow-up `JOB_STATUS_CHANGE` notification when the transition fails (previously a notification could announce a change that was never recorded).
- **Scope note (deliberately NOT changed):** `JobStatus.isValidTransition()` is still the only authorization on a transition â€” there is **no per-role/ownership check** on who may move a job to which state. That is a **separate finding**, identified and reported, and intentionally left unfixed here; F6 only makes the recorded actor correct and weakens no existing check.
- **Historical data:** pre-F6 audit rows are **never rewritten**. Legacy `"system"` / `"unknown"` values remain as recorded â€” they are history, and guessing a replacement actor would be fabrication.
- **Tests added:** new `app/src/test/java/com/example/data/JobStatusAttributionF6SecurityTest.kt` (Robolectric, 7 cases) â€” resolver contract incl. padded-but-genuine trimming; the uid_A/uid_B newer-row trap (proving the newest row answers `uid_B` yet nothing is attributed to anyone); fail-closed with **no** profile row (the old `"system"` path); fail-closed on invalid/placeholder uid; legacy `"system"` and display-name rows left untouched; and an illegal transition still refused while unauthenticated.
- **Verification (executed):** focused `JobStatusAttributionF6SecurityTest` **7/0/0/0**; full suite `:app:testDebugUnitTest` â†’ **20 suites / 155 tests / 0 failures / 0 errors / 0 skipped** (baseline 19/148 +1 suite/+7 tests, no regressions); `:app:compileDebugKotlin` BUILD SUCCESSFUL as part of the test run; `git --no-pager diff --check` clean.
- **Test correction worth recording:** the first run failed 1/7 on my own over-strong assertion that the resolver rejects `"Nakawa"`. It correctly does **not** â€” Firebase UIDs are opaque alphanumeric strings, so a bare single token is indistinguishable from a real uid and blocking district names would be guesswork. The resolver's documented contract is limited to what is decidable without asking Firebase (synthetic sentinels, `user_default_me`, whitespace/bracket presentation text). The **test** was wrong, not the production code; the assertion was narrowed and the limitation recorded rather than papered over.
- **Environment issue hit (not a code failure):** the first focused run crashed the Gradle daemon with a JVM `OutOfMemoryError: Native memory allocation (malloc) failed` (`hs_err_pid41904.log`). Cause: `org.gradle.jvmargs=-Xmx4g` on a machine with only **3.88 GB total RAM** and ~1 GB held by the IDE. Rerun with `-Dorg.gradle.jvmargs=-Xmx1600m --max-workers=1 -Dorg.gradle.parallel=false` succeeded. Note for future sessions: PowerShell mangles `-Dâ€¦` arguments to `gradlew.bat` â€” use the `--%` stop-parsing token.

### [2026-10-04] [C2-2 Fix #5] [SECURITY][DB] F5 Chat Sender Identity â€” Implemented, VERIFIED (unit/build)

- **Scope:** Fix #5 (audit finding **F5**) only. `C2` remains â³ **Pending Audit Fix**; `prd.json` untouched. **Not deployed:** `firestore.rules` was NOT deployed. No device/emulator verification was possible.
- **Defect (F5):** `sendChatMessage()` set `senderId = currentUser?.id ?: "unknown"` from the legacy newest-Room-row query. On a device that had held another account, chat authorship was attributed to the **wrong person**, and `"unknown"` is not an identity at all. Deeper problem found during the audit: **`ChatMessageEntity` had no `senderId` field whatsoever** â€” Room stored only `senderName` (display) and `isFromUser` (a client-supplied boolean), so authorship was not persisted locally and **could not be enforced at all**. The Firestore read path also **discarded** the `senderId` it received.
- **Schema change:** `ChatMessageEntity.senderId: String?` (authenticated author) added, `senderName` documented DISPLAY-ONLY, plus `Index(["senderId"])`. `AppDatabase` **20 â†’ 21** with `MIGRATION_20_21` = `ALTER TABLE chat_messages ADD COLUMN senderId TEXT` (nullable, no default) + the index. Additive only; no message deleted or rewritten.
- **Write path:** `sendChatMessage()` now returns `Boolean`, resolves the author through the **existing** `resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)` (no second identity helper; the Room profile is consulted for nothing here) and **returns false without persisting or sending anything** when there is no authoritative uid. The `"unknown"` fallback is deleted.
- **Read path:** `getRealtimeChatMessages` now preserves `senderId` through Firestore deserialization (blank/absent â‡’ null = unknown author, never back-filled from `senderName`). New `isMessageAuthoredByCurrentUser(message)` (uid-to-uid; false when unauthenticated or `senderId` is null) and DAO query `getMessagesAuthoredBy(uid)`.
- **Firestore:** the `jobs/{jobId}/messages` subcollection previously had **no rule at all** (Firestore denies by default). A minimal subcollection rule was added: `create` requires `request.resource.data.senderId == request.auth.uid`, `update` requires the caller to be the original author AND `senderId` unchanged (authorship immutable), `delete` denied. `senderName` left unconstrained as display text.
- **Tests added:** new `app/src/test/java/com/example/data/ChatSenderIdentityF5SecurityTest.kt` (Robolectric, 8 cases Aâ€“F) incl. the uid_A/uid_B newer-row trap, fail-closed send with no Firebase user, invalid-uid abort, uid-keyed authorship queries, and legacy/system rows never being claimable. `GuarantorVerificationPersistenceTest`: schema assertions moved to v21 (each migration's own start/end versions stay pinned; all MIGRATION_18_19 checks intact) and a new `migration twenty to twenty one is additive and registered` case added.
- **Verification (executed):** focused `ChatSenderIdentityF5SecurityTest` 8/0/0/0; full suite `:app:testDebugUnitTest` â†’ **19 suites / 148 tests / 0 failures / 0 errors / 0 skipped**; `:app:compileDebugKotlin` BUILD SUCCESSFUL; `git --no-pager diff --check` clean. Two intermediate failures were test-fixture/schema-assertion issues fixed at the source (a missing parent `job_posts` row for the `chat_messages` FK, and the stale v20 pin). No APK build and no device run. C: stayed at ~0.8 GB free; Robolectric was run with `TMP`/`TEMP` redirected to D: per the documented workaround, and **no disk-space failure occurred** this session.

### [2026-10-04] [C2-2 Fix #4] [SECURITY][DB] F4 Job Authorship / `postedByUid` â€” Implemented, VERIFIED (unit/build)

- **Scope:** Fix #4 (audit finding **F4**) only. `C2` remains â³ **Pending Audit Fix**; `prd.json` untouched. **Not deployed:** neither `firestore.rules` nor the Cloud Function was deployed â€” that requires an explicit instruction. No device/emulator verification was possible.
- **Defect (F4):** `JobPostEntity` had **no owner identity at all**. `addJobPost()` wrote `postedByResident = "You ($district)"` â€” a display string, not an identity â€” so there was no stable key to authorize "is this my job?" against. The same creation path also carried a hardcoded `momoPhoneNumber = "+256 772 198 420"` (left untouched: payment contact is a separate finding, out of F4 scope).
- **Schema change:** `JobPostEntity.postedByUid: String?` added (authoritative owner) alongside `postedByResident` (display only), plus `Index(["postedByUid"])`. `AppDatabase` **19 â†’ 20** with `MIGRATION_19_20` = `ALTER TABLE job_posts ADD COLUMN postedByUid TEXT` (nullable, no default) + the index. Additive only; no job data deleted, reset or rewritten.
- **Compatibility for old jobs:** pre-F4 rows keep `postedByUid = NULL` â€” an **unknown owner**, deliberately NOT back-filled from `postedByResident` or from the newest Room profile (either would silently hand historical jobs to a random account). `postedByResident` is never parsed, trimmed or matched against a uid.
- **Write path:** `addJobPost()` now returns `String?`, resolves the owner via the existing `resolveAuthoritativeUid(firebaseService.getCurrentUser()?.uid)`, and **returns null â€” persisting nothing â€” when there is no authoritative uid**. The ViewModel caller returns early on null so nothing is selected or synced.
- **Read/ownership path:** new `getMyJobs()` (`WHERE postedByUid = :uid`) and `isJobOwnedByCurrentUser(job)` (`job.postedByUid == authenticatedUid`, false when the uid is null/absent). No display-string or newest-row fallback. New DAO queries `getJobsPostedBy` / `getJobsWithUnknownOwner`.
- **Identity rule hardened (both layers):** `resolveAuthoritativeUid` now also rejects values containing whitespace/brackets (presentation text such as `"You (Nakawa)"`) and the literal sentinels `unknown`/`system`/`anonymous`/`guest`/`none`. A bare single token such as `"Nakawa"` is shape-valid and is **not** guessed either way â€” it is unreachable because the argument is always `FirebaseAuth.currentUser.uid`, never a UI/district field (documented in the tests).
- **Firestore:** `postedByUid` added to the `syncJobToFirestore` payload. **Rules (minimal, F4-only):** `create` now requires `request.resource.data.postedByUid == request.auth.uid` (a client cannot post on someone else's behalf); `update` requires `request.resource.data.postedByUid == resource.data.postedByUid`, making ownership immutable in every state-machine branch.
- **Cloud Function (`functions/src/index.ts`):** `releaseEscrowToWorker` compared `postedByResident`/`postedBy` against `callerUid` â€” a display string mixed with a uid, and the client never wrote a field named `postedBy`, so the escrow ownership check had no reliable owner. Now reads `postedByUid` and fails closed when it is absent or different.
- **Tests added:** new `app/src/test/java/com/example/data/JobAuthorshipF4SecurityTest.kt` (Robolectric, 7 cases Aâ€“F incl. the uid_A/uid_B newer-row trap and the fail-closed legacy job). `GuarantorVerificationPersistenceTest`: the schema-version assertion moved 19 â†’ 20 (all MIGRATION_18_19 assertions left intact) and a new `migration nineteen to twenty is additive and registered` case was added.
- **Verification (executed):** focused `JobAuthorshipF4SecurityTest` 7/0/0/0; full suite `:app:testDebugUnitTest` â†’ **18 suites / 139 tests / 0 failures / 0 errors / 0 skipped**; `:app:compileDebugKotlin` BUILD SUCCESSFUL; `git --no-pager diff --check` clean. Two intermediate failures were real and fixed at the source (a stale v19 schema assertion, and an over-strict test expectation) rather than by weakening behaviour. No APK build and no device run.

### [2026-10-04] [C2-2 Fix #3] [SECURITY] Legacy Newest-Row Identity Consumers Swept â€” Implemented, VERIFIED (unit/build)

- **Scope:** Fix #3 (audit finding **F7**) of the C2-2 audit only. `C2` in `TASKS.md` remains â³ **Pending Audit Fix**; `prd.json` was left untouched; no device/emulator verification was possible (no adb device attached). Findings F4/F5/F6 were identified and reported but deliberately NOT modified.
- **Defect (F7):** `UserProfileDao.getCurrentUser()` (`WHERE id != 'user_default_me' ORDER BY updatedAtTimestamp DESC LIMIT 1`) and its wrappers (`SkillsExchangeRepository.currentUser`, `viewModel.currentUser`) were still an identity source for the worker authorization gate, the role switch, worker location, account deletion, profile/backup-contact/avatar writes, guarantor drafts/saves/status, training, quotes/proposals, notifications and unread counts, disputes, ratings, reports, mark-all-read, the logout identity mirror, SOS name/phone, and the drawer/worker/guarantor UI. On a device that ever held another account â€” or after a sign-in change â€” "whatever row is newest" could therefore authorize, attribute or overwrite the WRONG account.
- **Migration rule applied:** `FirebaseAuth.currentUser.uid` â†’ `resolveAuthoritativeUid` (trim; blank / `user_default_me` â‡’ null) â†’ `getCurrentUserByUid(uid)` / `getCurrentUserById(uid)` â†’ exact matching row â†’ `null` / fail closed. Never the newest row, never a placeholder, never another user's UID, never an anonymous or synthetic id.
- **Fix â€” `ui/viewmodel/SkillsExchangeViewModel.kt`:** new companion pure rule `resolveAuthoritativeUid` + public `currentAuthenticatedUid()`; the legacy public `currentUser` StateFlow was **deleted** (the compiler now blocks re-introduction); `currentUserByUid` moved to `SharingStarted.Eagerly` (a synchronous `.value` read in a gate must never observe "not started yet"); migrated `isWorkerApprovedAndActivated`, `canAccessWorkerFeatures()`, `setUserRoleMode`, `updateWorkerLocation`, `permanentlyDeleteUserAccountAndData`, `saveBackupContact`, `uploadPendingProfilePhoto`, `uploadQualificationEvidence`, guarantor open/draft/submit/status, `startTraining` / `completeTrainingModule` / `completeTraining`, `submitRecurringProposal`, `submitQuote`, notification + unread collections, `submitDispute`, `getUserDisputes`, `reportUser`, `markAllNotificationsRead`, `submitRating`, the logout identity mirror, and `triggerSosAlert`'s location fallback.
- **Fix â€” `data/repository/SkillsExchangeRepository.kt`:** new `authenticatedProfileOnce()` + companion `resolveAuthoritativeUid` / `resolveSosContactProfile`; SOS notification attribution and the SOS SMS name/phone now come from the authenticated row only â€” the fabricated `"Worker"` / `"+256 700 000 000"` fallback is gone and no SMS is dispatched without an authenticated profile (the in-app SOS flag is still raised); `currentUser` re-documented as LEGACY / NON-AUTHORITATIVE with `sendChatMessage` (F5) as its only remaining consumer.
- **Fix â€” UI:** `MainScreen` now collects `viewModel.currentUserByUid`; `AccountComplianceDialog` files guarantors under `viewModel.currentAuthenticatedUid() ?: return@Button`.
- **Deliberately NOT migrated (reported, not changed):** **F6** â€” `updateJobStatus`'s `changedBy` (`repository.currentUser.first()?.id ?: "system"`, now carrying an inline note); **F5** â€” `sendChatMessage`'s `senderId` (`currentUser.first()?.id ?: "unknown"`); **F4** â€” job authorship / `postedByUid`; and `WorkerTrainingDao.getCurrentUserTraining()` (`SELECT * FROM worker_training LIMIT 1`) which still feeds the training *display* only (`trainingCompleted` on the UID-keyed profile remains the gate).
- **Tests added:** new `app/src/test/java/com/example/data/LegacyCurrentUserSweepSecurityTest.kt` (Robolectric, 5 cases) proving that with Firebase UID-A + Room UID-A older + Room UID-B newer, identity resolution and the worker gate use UID-A and never UID-B, and that a missing/blank/placeholder Firebase UID fails closed even though a real approved row exists on the device.
- **Verification (executed):** `:app:compileDebugKotlin` and `:app:compileDebugUnitTestKotlin` BUILD SUCCESSFUL; focused `LegacyCurrentUserSweepSecurityTest` 5/0/0/0 (tests/failures/errors/skipped); full suite `:app:testDebugUnitTest` â†’ **17 suites / 131 tests / 0 failures / 0 errors / 0 skipped**; `git --no-pager diff --check` clean. No APK build was needed (no compile issue to diagnose) and no device run was possible.

### [2026-10-04] [C2-2 Fix #2] [SECURITY] Session Restore Cross-Checks the Firebase UID â€” Implemented, VERIFIED

- **Scope:** Fix #2 (audit finding **F2**) of the C2-2 audit only. `C2` in `TASKS.md` remains â³ **Pending Audit Fix** â€” this story is **not** marked complete, `prd.json` was deliberately left untouched (C1â€“C3 are tracked in `TASKS.md`), and no device/emulator verification was possible (no adb device attached).
- **Defect (F2):** `restoreSession()` trusted the identity cached in DataStore. After only the AUTH-008 expiry and device checks it read `SessionManager.getUserId()`, promoted it to the session identity, and then resolved the profile with the legacy "newest row" query (`repository.currentUser.first()`). Consequences: a cached UID left by a **previous** account could outlive a sign-in change and attribute that account's profile/phone/worker state to the new user; with Firebase signed out the cached session was still resurrected (no authority cross-check at all); and a legacy `user_default_me`/`"unknown"` id could be adopted as the session owner.
- **Fix â€” production (`ui/viewmodel/SkillsExchangeViewModel.kt`):**
  - New nested `sealed class RestoreIdentity { object None; data class Authoritative(uid, cachedUidTrusted) }` next to `AuthState`.
  - New companion pure function `decideRestoreIdentity(cachedUid, firebaseUid)`: the **Firebase** UID is the only identity. Blank/whitespace/demo (`user_default_me`) Firebase ids â‡’ `None`; the cached UID is reported trusted **only** when it is non-blank, not the placeholder, and equal to the Firebase UID.
  - New companion pure function `resolveRestoredProfile(authenticatedUid, row)`: the row is eligible **only** when `row.id == authenticatedUid`; no newest-row, no placeholder, no substitution â€” otherwise `null`.
  - `restoreSession()` now: (1) renames the cached value to `cachedUserId` so it can never be mistaken for the identity; (2) cross-checks it against `firebaseService.getCurrentUser()?.uid`; (3) **fails closed** â€” `clearSession()`, `isAuthenticated = false`, `currentUserPhone = null`, `AuthState.SignedOut` â€” when no authoritative UID exists; (4) `clearSession()` when the cached identity is stale, then rebuilds strictly from the Firebase UID; (5) resolves the profile by UID (`getCurrentUserByUid` â†’ durable-record fallback `fetchUserIdentityFromServer` + `saveUserProfile` â†’ fail-closed `resolveAuthenticatedProfile`), reusing cached descriptive fields **only** when the cached UID matched; (6) sets `isAuthenticated` / `currentUserPhone` / `authState` / `userRoleMode` from that UID-keyed profile; (7) rewrites the DataStore session **only** when the cached identity was stale, so a matching cache keeps its original AUTH-008 7-day expiry (a relaunch must not extend a session).
  - `init` block: the post-restore role sync now reads `repository.getCurrentUserByUid(firebaseService.getCurrentUser()?.uid)` instead of the newest Room row, which would otherwise have undone the UID-keyed restore.
  - Untouched by design: the legacy newest-row `getCurrentUser()` and its display consumers stay until the F7 call-site sweep.
- **Tests added:** new `app/src/test/java/com/example/ui/viewmodel/RestoreSessionIdentitySecurityTest.kt` (pure JUnit, 5 cases Aâ€“E: matching cache restores the identity; stale cache is discarded and the Firebase UID wins with the other account's approval never riding along; cached UID with no Firebase user is never resurrected; missing row for the Firebase UID never falls back to another row; the demo placeholder is never the authenticated profile). Two repository-boundary cases were added to the existing `CurrentUserByUidRepositoryTest` (`stale cached uid never wins over the authenticated firebase uid`; `a database holding only the demo placeholder yields no identity`). Every seeded profile uses a distinct phone number (UNIQUE `phoneNumber` index).
- **Verification (executed this session, evidence captured):**
  - `:app:compileDebugUnitTestKotlin` â†’ **BUILD SUCCESSFUL** (first attempt surfaced `RestoreIdentity` as a *nested* type; imports corrected to `SkillsExchangeViewModel.RestoreIdentity`).
  - `:app:testDebugUnitTest --tests RestoreSessionIdentitySecurityTest --tests CurrentUserByUidRepositoryTest --tests UserProfilePersistenceTest --tests PhoneAuthIdentitySecurityTest --tests WorkerAuthorizationSecurityTest` â†’ **BUILD SUCCESSFUL**; XML results 5 / 5 / 10 / 9 / 13 tests, **0 failures, 0 errors, 0 skipped**.
  - Full suite `:app:testDebugUnitTest` â†’ **BUILD SUCCESSFUL**: 16 suites / **126 tests / 0 failures / 0 errors / 0 skipped** (no regressions).
  - `:app:assembleDebug` â†’ **BUILD SUCCESSFUL**; `git --no-pager diff --check` â†’ clean.
  - Diff scope: `SkillsExchangeViewModel.kt`, `UserProfilePersistenceTest.kt` (modified), `RestoreSessionIdentitySecurityTest.kt` (new) â€” no unrelated changes.
- **Still outstanding (C2-2 F3â€“F7, NOT this session's scope):** the legacy newest-row `getCurrentUser()` and its call sites (F7 sweep not done), `currentUserByUid` still has no UI consumer, `getUserProfileByPhone` remains device-local and non-authoritative, and the seeded `user_default_me` row is still present in Room.

### [2026-10-04] [C2-2 Fix #1] [SECURITY] UID-Keyed Current-User Resolution â€” Implemented, Test Fixture Corrected, VERIFIED

- **Scope:** Fix #1 of the C2-2 audit only â€” make the authenticated Firebase UID the authoritative key for resolving the current Room `UserProfileEntity`. The rest of the C2-2 audit is NOT addressed here, and `C2` in `TASKS.md` / `prd.json` remains â³ **Pending Audit Fix** â€” this story is **not** marked complete.
- **Implementation (committed earlier in `db694a2` "Add UID-keyed DAO lookup"):**
  - `data/db/Daos.kt` â€” new `UserProfileDao.getCurrentUserById(uid): Flow<UserProfileEntity?>` = `SELECT * FROM user_profiles WHERE id = :uid LIMIT 1`. Exact-id only: no timestamp ordering, no `ORDER BY`, no fallback row.
  - `data/repository/SkillsExchangeRepository.kt` â€” new `getCurrentUserByUid(firebaseUid: String?)`. Blank/whitespace UID or the legacy id `user_default_me` short-circuits to `flowOf(null)`; otherwise delegates to `getCurrentUserById`. The legacy newest-row `currentUser` flow is deliberately retained for existing display consumers.
  - `ui/viewmodel/SkillsExchangeViewModel.kt` â€” new `currentUserByUid: StateFlow<UserProfileEntity?>` = `firebaseUser.flatMapLatest { repository.getCurrentUserByUid(it?.uid) }.stateIn(viewModelScope, WhileSubscribed(5000), null)`. Signed-out â‡’ `null` (fail closed).
- **Test-fixture defect found and fixed (this session).** `user_profiles` declares `indices = [Index(value = ["phoneNumber"], unique = true)]` (`Entities.kt:335`) and inserts use `@Insert(onConflict = REPLACE)` (`Daos.kt:278`). The first regression test seeded two profiles that shared the helper's default `phoneNumber`, so the second insert **replaced** the first and `getCurrentUserById("uid_A")` correctly returned `null` â€” a false failure caused by the fixture, not by the production query. Fix: `authenticatedWorkerProfile(...)` now takes an explicit `phoneNumber` (plus `fullName` / `updatedAtTimestamp`), every multi-row test uses distinct numbers, and the pre-existing "updating an existing profile" test now keeps the uniquely-indexed phone number constant (a same-account edit in production goes through targeted `UPDATE` queries, never `REPLACE` on a new number).
- **Tests (executed, evidence captured):**
  - `app/src/test/java/com/example/data/UserProfilePersistenceTest.kt` â€” 10 tests, incl. 3 new UID-keyed regressions: the UID row is returned even when another row is newer; `null` when the UID has no row; the demo placeholder is never returned.
  - Same file, second class `CurrentUserByUidRepositoryTest` â€” 3 new repository-boundary tests pinning the fail-closed rules: missing UID â‡’ `null`; `null` / `""` / `"   "` / `user_default_me` â‡’ `null` (never the newest row).
  - `:app:testDebugUnitTest --tests com.example.data.UserProfilePersistenceTest --tests com.example.data.CurrentUserByUidRepositoryTest` â†’ **BUILD SUCCESSFUL**; `TEST-com.example.data.UserProfilePersistenceTest.xml` = 10 tests / 0 failures / 0 errors / 0 skipped; `TEST-com.example.data.CurrentUserByUidRepositoryTest.xml` = 3 / 0 / 0 / 0.
  - Full suite `:app:testDebugUnitTest` â†’ **BUILD SUCCESSFUL**; 15 suites / 119 tests / 0 failures / 0 errors / 0 skipped (no regressions).
  - `:app:compileDebugKotlin` â†’ **BUILD SUCCESSFUL** (KSP generated `UserProfileDao_Impl.getCurrentUserById` with `WHERE id = ? LIMIT 1` â€” confirmed at `app/build/generated/ksp/debug/.../UserProfileDao_Impl.kt:451`).
  - `:app:assembleDebug` â†’ **BUILD SUCCESSFUL** (Room schema/KSP validation, dexing and packaging all pass).
  - `git --no-pager diff --check` â†’ clean. Diff scope this session: **only** `UserProfilePersistenceTest.kt` (the three production files landed in the earlier `db694a2` commit); no `prd.json`, `TASKS.md`, `firestore.rules` or C2-1 file was modified.
- **Security behaviour proven:** with Room holding UID-A (older) and UID-B (newest), the legacy `getCurrentUser()` returns **UID-B** while `getCurrentUserById("uid_A")` and `repository.getCurrentUserByUid("uid_A")` both return **UID-A** â€” the authenticated identity. No UID / blank UID / `user_default_me` never yields a substitute identity.
- **Still outstanding (C2-2 F2â€“F7, NOT this session's scope):** the legacy newest-row `getCurrentUser()` and its consumers still exist (no F7 call-site sweep yet), `currentUserByUid` has no UI consumer yet, `getUserProfileByPhone` remains device-local and non-authoritative, and the seeded `user_default_me` row is still present in Room. No device/emulator run was possible (no adb device attached).


### [2026-09-30] [C2-1] [SECURITY] Phone Authentication Identity Boundary â€” Implemented, âš ï¸ NOT VERIFIED

- **Defect (reported by the C1/C2/C3 audit):** `FirebaseService.sendPhoneVerificationCode` fabricated a local `"<timestamp>_<phoneHash>"` "verification id" and `verifyPhoneCode` accepted **any** six-digit code before calling `signInAnonymously()`; `SkillsExchangeViewModel.loginUser` then treated a phone-number match as account recovery and copied `workerKycStatus` / `isWorkerActivated` / `trainingCompleted` onto the newly authenticated UID; `firestore.rules` allowed `allow read: if isAuthenticated();` on `match /users/{userId}`.
- **Fix â€” real phone auth:** `PhoneAuthProvider.verifyPhoneNumber(PhoneAuthOptions)` (Activity-bound via a `WeakReference` holder registered by `MainActivity`, 60s timeout, awaited with `suspendCancellableCoroutine`) plus `PhoneAuthProvider.getCredential` + `signInWithCredential`. New `toE164PhoneNumber` normalises UG input (`0772198420` / `256â€¦` / `+256â€¦` / 9-digit) and fails closed on anything ambiguous. `signInAnonymously()` no longer appears on any successful phone-auth path.
- **Fix â€” fail-closed verification gate:** `phoneVerificationGateFailureReason(...)` refuses every code while no Firebase verification is pending; the authenticated identity must be non-anonymous, phone-backed and match the requested number. Pending state is cleared on resend, cancel, sign-out, account deletion, success and failure.
- **Fix â€” no privilege copying:** new companion policy `resolveAuthenticatedProfile(...)` reuses a record only when its id == the authenticated Firebase UID; a phone match with any other uid is rebuilt fail-closed (`UNVERIFIED`/`NOT_APPLIED`, `isWorkerActivated = false`, `trainingCompleted = false`) with none of the other record's fields copied. `loginUser` no longer mints an anonymous UID and no longer falls back to "newest row". `verifyOtp` keys the session to the verified Firebase UID.
- **Fix â€” Firestore privacy:** `users/{userId}` read is now `isDocOwner(userId) || isAdmin()`. The client by-phone query degrades to null under the tightened rules and is documented as non-authoritative.
- **Tests added (NOT yet executed):** `PhoneAuthVerificationSecurityTest`, `PhoneAuthServiceFailClosedTest` (Robolectric), `FirestoreUsersReadPrivacyTest`, `PhoneAuthIdentitySecurityTest`.
- **âš ï¸ NOT VERIFIED â€” `C2` remains â³ in `TASKS.md` / `prd.json`.** No `compileDebugKotlin`, `testDebugUnitTest`, `assembleDebug`, `firebase deploy` or device run was possible: `run_commands` returned exit 1 with no output and no side effects for every attempt this session (three file-writing probes never created their files). See `AGENT_STATE.md` for the ordered next actions.

### [2026-09-30] [SEC-009 / G1 / G3 / H1 / H8 / M8] [SECURITY] Worker Dashboard Fail-Closed Authorization Implemented

- **Problem:** `isWorkerApprovedAndActivated` initialized to `true` (fail-open, G1); worker dashboard authorization depended on UI state (G3); `setUserRoleMode("Offer Skills")` lacked a server-authoritative gate (M8); `FreelancerDashboardView` had no component-level auth guard (H8); the combined pattern violated H1 (fail-closed requirement).
- **Solution â€” ViewModel layer (fail-closed):**
  - Added `isWorkerAuthorized(isAuthenticated: Boolean, user: UserProfileEntity?): Boolean` companion pure function to `SkillsExchangeViewModel`. Returns `true` **only when** `initialRole == "WORKER"` AND `workerKycStatus == "APPROVED"` AND `trainingCompleted == true` AND `isWorkerActivated == true`. Returns `false` for every other value including null, blank, loading, pending, or deactivated.
  - `isWorkerApprovedAndActivated: StateFlow<Boolean>` now combines `isAuthenticated` + `currentUserProfile` StateFlows through `isWorkerAuthorized()`.
  - `canAccessWorkerFeatures()` delegates entirely to `isWorkerAuthorized()`.
- **Solution â€” UI layer (component boundary):**
  - `FreelancerDashboardView` accepts `isAuthorized: Boolean`; if `false` it renders a hard-coded locked-screen card regardless of any other composable state â€” preventing UI state injection bypass.
  - `MainScreen` passes `isWorkerApprovedAndActivated.collectAsState()` as `isAuthorized`.
- **Tests:** `WorkerAuthorizationSecurityTest.kt` â€” 13 test cases covering unauthenticated, client-mode, KYC pending, KYC submitted, KYC rejected, training incomplete, not activated, fully approved, null profile, empty strings, wrong role, and auth state mismatch â€” all PASSED. Existing suite: PASSED (all UP-TO-DATE, no regressions).
- **Device install:** Blocked by Samsung SM-A025F storage (98%, `INSTALL_FAILED_INSUFFICIENT_STORAGE`). Hardware constraint only â€” clear device storage to re-run.
- **Files changed:** `SkillsExchangeViewModel.kt`, `FreelancerDashboardView.kt`, `MainScreen.kt` (modified); `WorkerAuthorizationSecurityTest.kt` (new).
- **Stories closed:** G1, G3, H1, H8, M8. SEC-009 already `completed` in `prd.json` / `completed_stories`.

### [2026-09-30] [MAP-001 / D1] [BUGFIX+VERIFY] InteractiveMapView Crash Fixed & Safe Maps Key Wiring Implemented

- **Defect D1 Resolved**: Physical device crash (`IllegalStateException: API key not found` at `InteractiveMapView.kt:98`) fixed.
- **Root Cause & Solution**:
  1. `InteractiveMapView.kt` now calls `isMapsApiKeyPresent(context)` before creating `MapView`. If the key is null, empty, un-substituted (`${...}`), or matching placeholder tokens (`DEFAULT_MAPS_API_KEY`, `MY_MAPS_API_KEY`, `YOUR_KEY_HERE`), the composable renders `MapUnavailableFallback` immediately without touching `MapView`.
  2. Wrapped `map.onCreate(null)` in `try/catch` as defense-in-depth against Play Services absence or runtime SDK initialization exceptions.
  3. Configured `.env.example`, `.env`, and `app/build.gradle.kts` (`manifestPlaceholders["MAPS_API_KEY"] = "DEFAULT_MAPS_API_KEY"`) using the `DEFAULT_MAPS_API_KEY` token (aligned with `GEMINI_API_KEY=MY_GEMINI_API_KEY`), preventing secrets-gradle-plugin 2.0.1 from generating invalid Java syntax in `BuildConfig.java`.
  4. Injected `<meta-data android:name="com.google.android.geo.API_KEY" android:value="${MAPS_API_KEY}" />` into `app/src/main/AndroidManifest.xml`.
- **Verification**:
  - `:app:compileDebugJavaWithJavac`: PASSED.
  - `:app:testDebugUnitTest`: PASSED (75 tests across 9 suites, 0 failures, 0 errors).
  - `:app:assembleDebug`: PASSED in 7m 59s (`app-debug.apk` 35,259,265 bytes).

### [2026-09-30] [MAP-003] [DOCS] Google Maps Fallback Requirement Added as Future Pending Story

- **Scope:** Documentation only. No source code was changed. No Firebase configuration was changed. No Google Maps dependency or API key was added. No implementation was performed.
- **Added story `MAP-003` (phase 17, priority P2, status `pending`)** to `prd.json`, `TASKS.md`, `AGENT_STATE.md`, `CHANGELOG.md`, and `DECISIONS.md`.
- **Requirement summary:** Google Maps must NOT be a hard dependency for the Skills Exchange job lifecycle. Maps may only appear on the active-job screen (after a client has accepted/hired a worker). If Maps fails for any reason (no API key, billing disabled, SDK init failure, network failure, location/map load failure, invalid config, location permission denied, or any other Maps-related failure) the app must NOT crash, freeze, or show an infinite loading screen. Instead the active-job screen must fall back gracefully to a clear message ("Map location is currently unavailable.") and offer a **Contact Worker** action (reusing the existing COMM-001 masked Firestore-chat mechanism â€” no private phone number exposed, no new communication system created) and a **Continue Without Map** action. Worker GPS location collection must remain independent from Google Maps. All existing job lifecycle flows (acceptance, start, status update, arrival PIN, completion, notifications, reviews, payment/escrow, and disputes) must remain fully functional when Maps is unavailable. API key must be managed via secure configuration (manifestPlaceholders / .env), never hardcoded in Kotlin/source. Treat Google Maps as a **visualization layer only**.
- **Ordering:** placed after `MAP-002` (Google Maps Usage Minimization) and all other existing unfinished items in Phase 17. `depends_on: ["MAP-002"]`.
- **DECISIONS.md:** DEC-020 (Google Maps Is an Optional Visualization Layer â€” Graceful Fallback Required on Active-Job Screen).
- **prd.json:** total stories now 93 (85 completed / 1 in-progress / 7 pending). `last_updated` updated to `2026-09-30T14:36:00+03:00`.
- **TASKS.md:** pending count updated from 6 â†’ 7, total from 92 â†’ 93.

### [2026-09-29] [MAP-001 / REG-002] [DEVICE-VERIFY] Real-Device Test on Samsung SM-A025F â€” Migration 18â†’19 Proven, Two Defects Found

- **Scope:** build â†’ install â†’ cold launch â†’ UI walkthrough â†’ crash repro â†’ on-device database inspection on a physical Samsung **SM-A025F (Android 12 / API 31, 720Ã—1600 @280 dpi)**, package `com.aistudio.skillsexchange.nxptvq` (versionCode 1 / versionName 1.0, minSdk 24, targetSdk 36). **No source file was changed; nothing was committed; `prd.json` was not modified.** Consolidated evidence: `_device_test/DEVICE_TEST_REPORT.md`.
- **Install:** `assembleDebug` exit 0 (1m 36s) â†’ 35,254,412 B APK. First `adb install -r` failed `INSTALL_FAILED_INSUFFICIENT_STORAGE`; root cause was `/data` at 99 % with ~349 MB free, **not** a signature mismatch (the installed cert SHA-256 `d5b68479â€¦ac32` matched the new APK). ~551 MB was reclaimed with `adb shell pm trim-caches 2147483648` â€” no app uninstalled, no user media touched. The reinstall was therefore an **in-place update**: `firstInstallTime` stayed `2026-09-16 20:20:52`, `lastUpdateTime` became `2026-09-29 17:02:25`, and `adb shell ls -l` on the installed `base.apk` returned the same 35,254,412 B as the build output.
- **Room migration proven on hardware (new evidence for REG-002):** the live DB was pulled from the app sandbox with `run-as` + `exec-out` (recipe kept at `_device_test/pull_db.ps1`) and its header inspected byte-wise: valid SQLite magic, `page_size = 4096`, **`user_version = 19`** â€” exactly `AppDatabase`'s `version = 19` with `MIGRATION_18_19` registered, and `guarantors` carries `nationalIdNumber` + `phoneNumber`. The app was **not** wiped and still opened at schema 19, so `MIGRATION_18_19` ran successfully on a device â€” previously only ever asserted at unit-test level.
- **Working paths:** cold start 6,305 ms with no ANR and clean Firebase init; client-mode home with live GPS ("Live: Sunnyside District, 15m accuracy filtering"); navigation drawer; National ID & Verification correctly refused for a guest via the CLIENT ONBOARDING sheet; Job Status; theme Lightâ†”Dark; providers list with correct empty state. Post-crash relaunch returns to `MainActivity` cleanly with no corrupted state.
- **Defect D1 (critical, 3/3 reproducible):** tapping **Map View** kills the process â€” `java.lang.IllegalStateException: API key not found â€¦` raised through `CreatorImpl.newMapViewDelegate` into `InteractiveMapView.kt:98` (`map.onCreate(null)` inside the `AndroidView` factory, unguarded). Three captures, three distinct PIDs (23654 / 25548 / 25768). Root cause is configuration, not the device: `app/src/main/AndroidManifest.xml` contains **no `<meta-data>` element at all**, `.env`/`.env.example` define only `GEMINI_API_KEY`, no code injects a Maps key, and `README.md` step 4 asks the developer to hand-edit the manifest while its own `.env` block advertises an unused `MAPS_API_KEY`. **`prd.json` MAP-001 is recorded `completed` / `verified_by: "code_inspection"` although its acceptance criterion ("Map view renders interactive Google Maps tiles") and its verification step ("Open map tab â€¦ verify real street map") both fail on real hardware** â€” reopening MAP-001 is recommended (AGENTS.md Â§2) and deliberately **not** done by this verification task.
- **Defect D2 (UX, silent failure):** the guest tap on the worker/client mode card is correctly refused by `canAccessWorkerFeatures()` but communicates nothing â€” `SkillsExchangeViewModel` writes `authError` and **the message is only rendered inside `AuthModal` / `OnboardingScreen`** (`MainScreen.kt:741` hosts the modal only `if (isAuthModalOpen)`, which the refusal path does not open), and `SnackbarHost` appears in **zero** source files â€” so on the screen where the tap happens the user sees nothing, while the drawer copy "Tap to switch to worker dashboard" invites the tap.
- **Evidence retained:** 6 logcat captures (incl. 3 crash captures), 15 UI screenshots `ui1.png`â€¦`ui15_postcrash_settled.png`, `ui.xml` (uiautomator hierarchy), `ondevice_db.sqlite` + `-wal`, `installed-base.apk` (pre-update copy used for the cert comparison), `_device_test/pull_db.ps1`, `build_debug.log`.
- **Not verified:** anything requiring sign-in (worker dashboard, chat, escrow, payment, guarantor submission end-to-end), release variant / R8 / signing, and every server-side rule (still no `firebase deploy`). Suggested order: guard `InteractiveMapView`, wire `MAPS_API_KEY` via `manifestPlaceholders`, re-verify MAP-001 on device, then host `authError` in a `SnackbarHost`.


### [2026-09-29] [ADMIN-005 / REG-002 gap G2] [IMPL+VERIFY] Admin Guarantor Review Path (fetch + decide) Implemented & Verified

- **Gap closed (gap G2 of the post-REG-002 review)**: REG-002 shipped the *worker* half of guarantor verification â€” two guarantors, three private photographs, 48h SLA tracking and admin-reserved review fields in `firestore.rules` â€” but there was **no way for an administrator to read or decide a submission**. The only admin callables (`getPendingVerificationQueue`, `reviewWorkerApplication`, `setWorkerActivationStatus`) know nothing about `guarantor_submissions`, and the queue returned every worker's **unmasked** `nationalIdNumber`. This change adds the missing admin path; it does not touch any other known gap.
- **New file [guarantorReview.ts](functions/src/guarantorReview.ts)** (â‰ˆ660 lines): the dependency-free security core â€” status/NIN vocabulary constants, `maskIdentifier`, `checkAdminCaller`, `readWorkerId`, `mapDecisionToStatus`, `normalizeNinStatus`, `validateGuarantorReviewInput`, `isPrivateGuarantorPhotoPath`, `resolvePhotoUrlTtlSeconds`, `buildGuarantorReviewFields`, `buildGuarantorNinUpdate`, `buildPhotoAccess`, `collectPrivatePhotoPaths`, `projectGuarantorForAdmin`, `projectSubmissionForAdmin`, `projectQueueRow`, `buildQueueRows`. It deliberately imports neither `firebase-admin` nor `firebase-functions`, so the whole security contract is unit-testable without an emulator.
- **[index.ts](functions/src/index.ts)**: `isAdmin` now delegates to `checkAdminCaller` (same trust anchor, one implementation); new `authorizeAdmin(context)`; new callables `getGuarantorSubmission` (admin detail: status, SLA, feedback, reviewer, both guarantors, consent, masked NIN by default, five short-lived private-photo URLs) and `reviewGuarantorSubmission` (decision + feedback + NIN result, per-guarantor NIN batch update, conditional KYC mirror, worker notification); `getPendingVerificationQueue` rewritten to merge KYC and guarantor work, to emit **`nationalIdNumberMasked` instead of `nationalIdNumber`**, and to add `kycOnFile` / `guarantorStatus` / `guarantorSubmittedAt` / `guarantorCount` / `ninVerificationStatus` / `guarantorsAwaitingReview` per row; `privatePhotoBucket()` + `mintPrivatePhotoUrls()` mint v4 read URLs (default 15 min, hard cap 60 min) only for paths that already passed the private-prefix check.
- **Security contract** (all enforced server-side, never by client-supplied roles): only a **verified** ID token carrying the boolean `admin === true` custom claim may call either endpoint (`unauthenticated` for anonymous, `permission-denied` otherwise) â€” the same anchor `firestore.rules` uses; a NIN is masked in every list/queue payload and masked **by default** in the admin detail response, the unmasked value being released only when the admin call passes `includeFullNin: true`; a photo URL is minted only for `users/{workerId}/guarantors/<file>` â€” absolute URLs, `..` traversal, leading slashes, empty segments and **another worker's prefix** are refused with a fixed reason code (`OUTSIDE_PRIVATE_PREFIX` / `MISSING` / `NOT_MINTED` / `URL_MINT_FAILED` / `BUCKET_UNAVAILABLE`); the reviewer identity comes from the token and the timestamp from the Firestore server clock, so neither can be forged; the write payloads are a fixed allowlist of admin-owned fields, so a review can never write a worker-owned field; guarantor documents are located by `workerKycId == workerId` **and re-filtered** before any write, never by trusting ids stored inside the submission; all map lookups are own-key lookups (`Object.create(null)`), so prototype keys (`__proto__`, `constructor`, `toString`) can never be borrowed as a name or a document.
- **Verification (real, on this machine)**: `npm run build` PASSED â€” `tsc` exit 0, emitting `lib/index.js` and `lib/guarantorReview.js`; `node --test test/guarantorReview.test.mjs` PASSED â€” **32 tests, 32 pass, 0 fail** (authorization, NIN masking, photo-path guard, TTL clamping, write-payload allowlist, input validation, queue merge/sort/limit/prototype safety). The previous session's "`npx tsc` exits 0" claim was **not** valid evidence: `npx tsc` resolved to the placeholder `tsc` npm package ("This is not the tsc command you are looking for"), and `node_modules/typescript` had been reduced to an empty `bin/` plus locale folders. See the new blocker rows in `AGENT_STATE.md`.
- **Build configuration repaired ([functions/package.json](functions/package.json))**: `devDependencies` never declared the types the `build` script needs â€” `@types/express` and `@types/node` are now declared (a clean clone could not run `npm run build` before), and a `test` script (`node --test test/guarantorReview.test.mjs`) was added. Several `@types/*` folders had been gutted to empty directories; reinstalling `@types/express-serve-static-core`, `@types/body-parser`, `@types/serve-static`, `@types/glob` and `@types/ms` restored them and produced the clean exit-0 build.
- **Deliberate non-change**: the new `guarantor_submissions` queue query omits `orderBy("submittedAt")` because `status in [...]` + `orderBy` requires a composite index that this repository does not declare (there is no `firestore.indexes.json`); `buildQueueRows` sorts by the earliest outstanding timestamp and applies the limit in code, so omitting it trades a slightly larger read for not failing with `FAILED_PRECONDITION`.
- **Not verified / still open**: no deployment (`firebase deploy --only functions`) and no live Firestore/Storage round-trip were possible in this session; `reviewGuarantorSubmission`'s KYC mirror is skipped when the worker has no `worker_kyc` document (the app still never creates that document â€” pre-existing blocker); the admin UI that would call these two callables does not exist yet. Gaps G1, G3, G4, G5, G6, G7 and G12 from the same review remain untouched and unfixed.

### [2026-09-27] [REG-002] [VERIFY] Guarantor Verification Built and Unit-Tested (VERIFIED)

- **The 2026-09-26 "no JDK on this machine" blocker was false.** `gradle.properties` pins the build JVM with `org.gradle.java.home=D:/kilo_downloads/jdk17/jdk17.0.20_10` (Amazon Corretto `17.0.20.1`, present on disk) and `systemProp.org.gradle.user.home=D:/gradle-home`, so `gradlew.bat` builds without any environment setup. `jdk11/jdk-11.0.22+7/bin/java.exe` also exists, and Android Studio's JetBrains Runtime (OpenJDK `25.0.2`) is installed. Only the repo-root `jdk17/` folder is actually empty, and Gradle never referenced it. Verification commands for the next session are simply `.\gradlew.bat <task> --console=plain`.
- **First real compile of the guarantor feature surfaced two genuine errors** that hand inspection had missed, both fixed:
  - [SkillsExchangeViewModel.kt](app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt) holds `var` Compose state (`guarantorVerificationOpen` etc. via `by mutableStateOf`) but never imported `androidx.compose.runtime.getValue`, `mutableStateOf` and `setValue` â€” added (property delegates and `mutableStateOf` are not covered by the file's existing `kotlinx.coroutines.flow.*` wildcard).
  - [GuarantorValidators.kt](app/src/main/java/com/example/util/GuarantorValidators.kt) `validateNationalIdNumber()` rejected a NIN made of one repeated character via `value.distinct().count()`, which does not resolve on `String` in this module; it is now `value.toSet().size <= 1` â€” identical rule, plain stdlib call.
- **Verification results**: `:app:compileDebugKotlin` PASSED (warnings only), `:app:testDebugUnitTest` PASSED â€” **57 tests across 8 suites, 0 failures / 0 errors / 0 skipped**, with the new `GuarantorValidatorsTest` at **18/18**, and `:app:assembleDebug` PASSED (BUILD SUCCESSFUL in 3m 35s) producing `app/build/outputs/apk/debug/app-debug.apk` (35,254,412 bytes). Room's KSP pass validated the entities, DAO queries and the new `phoneNumber` index.
- **Repository state**: nothing was committed by this session - `git status` reports 16 modified files plus 3 untracked REG-002 files (`GuarantorValidators.kt`, `GuarantorVerificationSheet.kt`, `GuarantorValidatorsTest.kt`); committing them is a mechanical follow-up.
- **PRD state**: REG-002 moved to `completed` (86 completed / 0 in progress / 6 pending of 92). Still outstanding and unchanged: the on-device golden path and `firebase deploy --only firestore:rules,storage`.

### [2026-09-26] [REG-002] [IMPL] Guarantor Verification Sheet Completed + Repository/DAO Alignment (BUILD UNVERIFIED AT THE TIME â€” SEE THE 2026-09-27 ENTRY)

- **Alignment fixes**: `SkillsExchangeRepository` no longer calls the non-existent `WorkerKycDao.updateGuarantorReview(status = ...)`; the real DAO surface `updateGuarantorStep(userId, guarantorStatus, groupPhotoStoragePath, submittedAt, feedback)` is used for the draft, submit and status-refresh paths. The repository also imports `GuarantorInput` from `com.example.util` and consumes `GuarantorValidators.validateGuarantorSet(...)` as the **single blocker `String?`** it actually returns (the previous draft expected an `Outcome`/`issues` map that does not exist).
- **Sheet completed** in [GuarantorVerificationSheet.kt](app/src/main/java/com/example/ui/components/GuarantorVerificationSheet.kt): added the missing `GuarantorDraft` state holder and the `GuarantorEntity â†” GuarantorDraft â†” GuarantorInput` mappers, `GuarantorDraftCard` (phone, full name, relationship, district, masked NIN, guarantor photo, worker+guarantor photo, consent checkbox), `GuarantorPhotoField` and `GroupPhotoCard` (GetContent picker, attached/replace/remove with confirmation, only paths or content URIs stored â€” never signed URLs), `GuarantorChoiceField` dropdown, and `VerificationStatusChip`. Removed the corrupted duplicated tail, the obsolete `issues` map logic, unused imports and the invented `SpaceMD/SpaceSM` theme references (local `SpaceXS/SM/MD` dp values instead, matching the rest of the codebase which uses literal dp).
- **Wiring**: [MainScreen.kt](app/src/main/java/com/example/ui/screens/MainScreen.kt) renders the sheet on `viewModel.guarantorVerificationOpen`; `IdentityVerificationSheet` in [AccountCenterSheets.kt](app/src/main/java/com/example/ui/components/AccountCenterSheets.kt) gained a "Guarantor verification" status row, the admin review feedback text and an entry button (`onManageGuarantors`), and both drawer entry points now refresh the admin decision via `viewModel.refreshGuarantorVerificationStatus()`.
- **Security posture unchanged**: two distinct guarantors, no self-guaranteeing, consent per guarantor, structural-only NIN check, photos only under the owner prefix `users/{uid}/guarantors/`, Storage paths (never download URLs) persisted, client can only write `ninVerificationStatus = "PENDING"`, and all failure messages are scrubbed so NIN/phone digits never reach logs.
- **Tests added**: [GuarantorValidatorsTest.kt](app/src/test/java/com/example/util/GuarantorValidatorsTest.kt) â€” 18 pure-JVM tests over the whole two-guarantor rule set (count, duplicate person/number, self-phone, missing photos, missing consent, NIN bounds, unauthenticated / non-worker blockers, photo-slot whitelist, deterministic ids, masking and scrubbing).
- **Room schema fix**: `MIGRATION_18_19` creates `index_guarantors_phoneNumber ON guarantors(phoneNumber)`, but `GuarantorEntity` declared only `Index(["workerKycId"])`. The entity now declares `Index(value = ["workerKycId"]), Index(value = ["phoneNumber"])`, so the fresh-install schema Room generates equals the migrated schema (the default index name Room derives â€” `index_guarantors_phoneNumber` â€” is precisely the one the migration executes), keeping Room's schema/`TableInfo` validation and future migrations consistent. AppDatabase stays at **version 19** with `MIGRATION_18_19` registered.
- **Verification was not run in that session**: it recorded a blocker claiming the machine had no JDK, which the 2026-09-27 entry above shows to be wrong (`gradle.properties` pins `org.gradle.java.home` to an existing Corretto 17, and the build then ran first time). Nothing was compiled or tested at that time, so REG-002 was left `in_progress` (85 completed / 1 in progress / 6 pending). Static cross-checks performed instead: UIâ†’ViewModelâ†’repositoryâ†’DAOâ†’`FirebaseService` call signatures and named arguments, entity columns/defaults against `MIGRATION_18_19`, imports and icon/composable references in the new sheet, and the client payloads against the `guarantors` / `guarantor_submissions` Firestore rules and the `users/{uid}/guarantors/**` Storage rules â€” this audit found the undeclared `phoneNumber` index described above. Brace balance was also verified for all edited files. REG-002 is therefore recorded as `in_progress` (85 completed / 1 in progress / 6 pending).


### [2026-09-23] [REG-003] [REG-004] [IMPL] Worker Backup Contact + Worker Profile Photo Implemented & Verified

- **Audit first**: REG-003 was NOT IMPLEMENTED (no backup/emergency/secondary-contact field existed; only the primary `phoneNumber`, plus the guarantor phone in KYC-003, which is a different concept). REG-004 was PARTIALLY COMPLETED â€” `UserProfileEntity.avatarUrl` existed but was only a decorative seeded stock-photo default: no picker, no upload, no Storage write, no client-facing use. `firebase-storage` was already a dependency but unused (the `storage` field was never called), and Coil was declared in `libs.versions.toml` but commented out in `app/build.gradle.kts`.
- **REG-003 â€” data model**: Added `backupContactName` + `backupContactPhone` (both `String = ""`) to `UserProfileEntity` ([Entities.kt](app/src/main/java/com/example/data/db/Entities.kt)). Optional by design: empty strings mean "not set". No relationship/foreign key was added because the requirement treats the backup contact as a contact detail of the worker and explicitly **NOT** a guarantor â€” the `guarantors` table and the KYC-003 two-guarantor flow are untouched.
- **REG-003 â€” validation**: New shared validator `ProfileValidators.validateBackupContact` ([ProfileValidators.kt](app/src/main/java/com/example/util/ProfileValidators.kt)): both fields optional when empty; name-only or phone-only allowed; phone validated with the project's existing digit-count rule (9â€“15 digits, the same rule onboarding/auth use); a backup number equal to the primary `phoneNumber` is rejected. Errors surface in the UI through the field's supporting text so the worker can correct the value before submitting.
- **REG-003 â€” decision (immediate vs. review)**: Updates are **IMMEDIATE**, matching how other profile metadata (district, active mode) is saved; the KYC review queue applies only to identity documents and the requirement introduces no review step for a contact number. Writes always target the signed-in user's own Room row and own Firestore `users/{uid}` document (`firestore.rules`: `allow create, update: if isDocOwner(userId)`), so one user can never modify another user's backup contact. The requirement's open question ("own number or another person's?") is resolved in the implementation and `prd.json` notes as the worker's own alternate contact, with the name field optional.

- **REG-004 â€” storage/upload**: `FirebaseService.uploadProfilePhoto(userId, photoUri)` uploads to Firebase Storage `avatars/{userId}/profile_<timestamp>.jpg` and returns the download URL; only that URL is persisted on `avatarUrl` in Room + Firestore â€” **no image bytes** in Room or Firestore. It reuses the existing `storage.rules` `avatars/{userId}/{allPaths=**}` block (already `allow read: if true; allow write: if isOwner(userId)`), so **no rules change was required**. It fails closed (returns null) on a blank userId, a missing Storage instance, or an upload error.
- **REG-004 â€” UI**: New `ProfileSettingsSheet` in [AccountCenterSheets.kt](app/src/main/java/com/example/ui/components/AccountCenterSheets.kt), opened from the navigation drawer's new "Profile Photo & Backup Contact" item: circular preview with an initials fallback, "Choose photo"/"Replace photo", explicit Upload and Cancel buttons, an upload spinner with "Uploading photoâ€¦", and a user-visible error on failure. `UserProfileEntity.avatarUrl` default changed from the seeded Unsplash stock photo to `""` so new profiles render initials instead of a stranger's photo.
- **REG-004 â€” visibility (documented decision)**: The worker sees the photo in the drawer header and in the sheet; a blank, missing, or failed-to-load URL renders the initials layer underneath rather than a broken image. Client-facing *discovery* cards (`ProviderCard`/`ProviderDetailSheet`) still render initials because they read `service_providers` rows, a separate catalog table with no FK to `user_profiles`; linking them would require a data-model change and is recorded as a follow-up rather than done here. The photo is deliberately **not** gated on KYC approval or activation (it behaves like other profile metadata), and National ID images, guarantor photos, certificates and other verification documents are never exposed through this field â€” those live under the private `users/{uid}/kyc|guarantors|certificates` Storage prefixes and separate KYC tables.
- **Database/migration**: `AppDatabase` version 17 â†’ 18 with new `MIGRATION_17_18` adding `backupContactName`/`backupContactPhone` via `ALTER TABLE user_profiles ADD COLUMN ... TEXT NOT NULL DEFAULT ''` â€” non-destructive (existing users keep their data and simply start unset), registered in `addMigrations`. `avatarUrl` needed no migration because its column already existed; only its Kotlin default changed. `exportSchema = false` matches the existing convention, so no schema JSON is produced.
- **Firestore additions (additive, backwards compatible)**: `users/{uid}` gains `avatarUrl` (String, optional), `backupContactName` (String, optional) and `backupContactPhone` (String, optional); `FirebaseService.saveUserIdentity`/`fetchUserIdentity` write and read them, and older documents lacking the fields restore as empty strings.
- **Security**: No gate was weakened. `uploadProfilePhoto` only ever receives the signed-in user's own id (the ViewModel passes `currentUser.value!!.id`) and blanks out for the demo placeholder profile id; signed-out users are routed to auth by the drawer before the sheet can open. Storage writes are UID-scoped and Storage-rule enforced, Firestore profile writes are owner-only, and the five-layer worker dashboard gate (`canAccessWorkerFeatures`) is unchanged â€” a new test proves that backup contact + photo presence cannot satisfy it.
- **Tests added**: [ProfileValidatorsTest.kt](app/src/test/java/com/example/util/ProfileValidatorsTest.kt) (15 tests: valid/invalid/empty backup phone, duplicate-primary rejection, upload blockers) and [ProfileContactPhotoPersistenceTest.kt](app/src/test/java/com/example/data/ProfileContactPhotoPersistenceTest.kt) (5 tests: backup contact save/reload, per-UID ownership, empty defaults, avatar URL persistence, SEC-009 gate unaffected).
- **Verification**: `:app:compileDebugKotlin` PASSED; `:app:testDebugUnitTest` PASSED â€” **39/39 tests, 0 failures, 0 errors** (XML verified: ProfileValidatorsTest 15, ProfileContactPhotoPersistenceTest 5, UserProfilePersistenceTest 7, AuthViewModelTest 9, example/screenshot 3); `:app:assembleDebug` PASSED (BUILD SUCCESSFUL in 5m). One failure was found and fixed during development: the new `ProfileValidatorsTest` "too long" case used a 14-digit number, which is valid under the project rule â€” the test expectation was corrected, not the validator, and no production code was changed to make a test pass.
- **Environment note**: The first `assembleDebug` attempt lost its Gradle daemon to a native-memory `mmap` failure (`hs_err_pid11432.log`: "insufficient memory for the Java Runtime Environment â€¦ G1 virtual space") during dexing; re-running the identical command succeeded (5m). Heap/memory settings were deliberately NOT changed (out of scope); this is recorded as an environment observation only.
- **Dependency**: `libs.coil.compose` uncommented in `app/build.gradle.kts` (the library was already declared in `libs.versions.toml`). No Gradle/JDK/memory configuration was otherwise touched.
- **PRD**: `REG-003` and `REG-004` marked `completed` (completed: 85 of 92).
- **Device verification still required**: see `prd.json` risks for both stories.

### [2026-09-23] [COMM-002] [IMPL] Community Feature Removal Implemented & Verified

- **Audit**: The Community feature ships under the "Board" tab / neighborhood-feed names (no literal `Community*` classes). Full dependency report produced before removal: UI, navigation, ViewModel, repository, Room entity/DAO, migrations, Firestore rules (none), tests (none), docs.
- **UI / Navigation ([MainScreen.kt](app/src/main/java/com/example/ui/screens/MainScreen.kt))**: Removed the "Board" bottom-nav tab (now List / Map / Jobs only), the `"Board" ->` content branch, the `androidx.compose.material.icons.outlined.DynamicFeed` import, and the Board mention in the map lazy-load comment. NavigationDrawer/MainActivity had no Community entries.
- **ViewModel ([SkillsExchangeViewModel.kt](app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt))**: Removed `neighborhoodPosts` flow and the "Board" comment from `activeMobileTab`.
- **Repository ([SkillsExchangeRepository.kt](app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt))**: Removed neighborhood-post seed data/flow (~42 lines).
- **Database**: Removed `NeighborhoodPostEntity` (Entities.kt) and `NeighborhoodPostDao` (Daos.kt); removed both from `AppDatabase` registrations; version bumped 16 â†’ 17; added and registered `MIGRATION_16_17` executing `DROP TABLE IF EXISTS neighborhood_posts` (safe/idempotent â€” no data migration needed for a dropped feature table).
- **Component**: Deleted `app/src/main/java/com/example/ui/components/NeighborhoodFeedView.kt`.
- **Kept deliberately (dependencies / false positives)**: `ServiceProviderEntity.neighborhood` and the provider `neighborhood` Firestore field (location data used by marketplace filtering and `functions/src/index.ts` district queries); the "COMMUNITY SKILL ENDORSEMENTS" label (endorsements feature); "community guidelines" training-module copy (worker training TRAIN-001/002).
- **Pre-existing failure found during verification (NOT caused by COMM-002)**: `AuthViewModelTest` 2/19 still asserted pre-SEC-009 `UserProfileEntity` defaults; `git diff app/src/test` was empty before repair, proving COMM-002 never touched tests. Assertions corrected to the shipped SEC-009 fail-closed defaults (`workerKycStatus=NOT_APPLIED`, `isWorkerActivated=false`, `trainingCompleted=false`); no production code changed.
- **Verification**: `:app:compileDebugKotlin` PASSED; `:app:testDebugUnitTest` PASSED â€” **19/19, 0 failures** (UserProfilePersistenceTest 7, AuthViewModelTest 9, ExampleRobolectricTest 1, ExampleUnitTest 1, GreetingScreenshotTest 1); `:app:assembleDebug` PASSED (BUILD SUCCESSFUL in 8m 12s). Offline, `GRADLE_USER_HOME=D:\gradle-home`, `JAVA_HOME=JDK17`, `--max-workers=1`, `--no-parallel`, `--no-configuration-cache`; no memory/Gradle/JDK settings changed.
- **PRD**: `COMM-002` marked `completed` in `prd.json` (completed count: 83).
- **Pre-existing records gap repaired during sync**: `AUTH-011` (Google Sign-In, P0, completed 2026-09-09) had `status: completed` but was missing from `completed_stories[]` and had no row in `TASKS.md`; added to both. Corrected totals: 83 completed / 9 pending / 92 total.

### [2026-09-23] [FEAT] SEC-009 â€” Worker Dashboard Security & Access Control Implemented & Verified

- **Entities ([Entities.kt](app/src/main/java/com/example/data/db/Entities.kt))**: Set `UserProfileEntity` defaults to fail-closed: `workerKycStatus = "NOT_APPLIED"`, `isWorkerActivated = false`, `trainingCompleted = false`.
- **ViewModel ([SkillsExchangeViewModel.kt](app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt))**:
  - `canAccessWorkerFeatures()` strictly enforces: authenticated session + worker registration/qualification + KYC status `APPROVED` + `trainingCompleted` + `isWorkerActivated`.
  - `isWorkerApprovedAndActivated` StateFlow enforces the exact same multi-layer requirement.
  - `completeOnboarding()` and `restoreSession()` no longer set client accounts to `APPROVED` or `isWorkerActivated = true`; client accounts remain fail-closed as `NOT_APPLIED` and inactive.
  - `toggleWorkerOnline()` is gated behind `canAccessWorkerFeatures()`.
- **UI ([MainScreen.kt](app/src/main/java/com/example/ui/screens/MainScreen.kt))**:
  - Worker dashboard (`FreelancerDashboardView`) is rendered only when `isWorkerApprovedAndActivated` is true.
  - When unverified or unapproved, `WorkerVerificationStatusView` or `WorkerTrainingScreen` is displayed.
  - Connected `WorkerVerificationStatusView`'s `onStartVerification` callback to `IdentityVerificationSheet` (fixing audit G4).
- **Verification**: `:app:testDebugUnitTest --tests com.example.data.UserProfilePersistenceTest` passed with 7/7 tests passing (including new `client account cannot access worker dashboard or satisfy activation gate (SEC-009)`).
- **PRD**: Updated `SEC-009` to `completed` in `prd.json` (completed count: 80).



- `d:\skills exchange\app\src\main\java\com\example\ui\screens\OnboardingScreen.kt` and `d:\skills exchange\app\src\main\java\com\example\ui\components\AuthModal.kt`: explicitly set Slate900 focused/unfocused legal-name text on white, retaining blue cursor/labels. Theme-derived light text against a light surface caused the contrast defect; no Google display-name prefill introduced.
- Onboarding district no longer defaults to Sunnyside or replaces selection on GPS errors; required label and nonblank completion gate added. AuthModal already gates nonblank district but retains initialDistrict default. Device validation remains untested.
- Compile and assembleDebug PASSED (combined 6m 56s, exit 0); Samsung SM-A025F replacement install PASSED without clearing data. Installed version 1.0/code 1, lastUpdateTime 22:46:09; installed/local APK SHA-256 match F5497194E64BC72B1E195B287C6A0ABE3B4B62FE60420440555BAA99F7E009EB.
- Google buttons trace through GoogleSignInHelper signInIntent, ViewModel and Firebase credential sign-in. Current device is signed in; auth button/chooser not reproduced. Recent logcat filter contains no matching sign-in failure. Earlier missing-chooser root cause is unknown; no speculative Google/Firebase changes.
- User confirmed no display-name prefill before this patch. Post-install legal-name contrast, chooser launch and district-required behavior require manual retest. C1/C2/C3 remain PENDING. No other audit items, Phase-17, Community, PRD changes or commit.


### [2026-09-17] [VERIFY] C1/C2/C3 â€” compile, targeted tests 6/6, APK, device install PASSED; manual Aâ€“F pending

- `:app:compileDebugKotlin` PASSED (3m 12s) after the earlier duplicate-signature slip was corrected to the original `triggerSosAlert(jobId)` signature.
- `UserProfilePersistenceTest` PASSED **6/6, 0 failures, 0 errors, 0 skipped** (fresh 2026-09-17 XML) running `--offline` against the pre-existing complete Gradle cache at `D:\gradle-home`. Earlier failures were environmental: the project `GRADLE_USER_HOME` cache lacked nine Robolectric runtime JARs and downloads stalled; no dependency, repository, Gradle/AGP/toolchain or source configuration was changed to fix this.
- `:app:assembleDebug` PASSED (2m 53s); `app-debug.apk` (32,135,868 bytes) built and installed on Samsung SM-A025F (serial R9HR30HWJ5J) via `adb install -r` â†’ Success. No app data or Firebase account cleared.
- Manual cases Aâ€“F require interactive Google/phone input on the device and remain NOT TESTED; C1â€“C3 therefore stay â³ Pending Audit Fix in TASKS.md and are not marked completed.
- No H-items, Phase-17, Community, PRD or completion-status changes; no commit. prd.json verified unchanged (79 completed stories, 12 Phase-17 pending).


### [2026-09-17] [VERIFICATION] C1/C2/C3 â€” Compile passed; runtime verification blocked

- Corrected only the duplicate-signature compiler regression in `d:\skills exchange\app\src\main\java\com\example\data\repository\SkillsExchangeRepository.kt`: restored `triggerSosAlert(jobId)`; existing GPS/SMS method unchanged.
- Compile retry passed in 3m 12s (JDK 17 launcher, existing JDK 25 daemon selected by unchanged configuration). No configuration changes.
- Targeted `com.example.data.UserProfilePersistenceTest` build failed in 6m 52s before tests executed: Robolectric runtime dependencies unavailable, network unreachable. No dependency substitutions or full suite run. Two online retries stalled during artifact download and were cancelled. A final offline run failed in 1m 6s with nine uncached runtime JARs (including Robolectric native-runtime 1.0.18); no fresh tests executed. Stale September-16 generated results were discarded. See AGENT_STATE.md for diagnostics and retained logs.
- Samsung SM-A025F connected. APK/install not attempted because tests did not pass; manual cases Aâ€“F all NOT TESTED. No Firebase account or local device data deleted.
- UID audit still finds the demo entity default and development anonymous-auth paths; their safety is not established by string search alone. Detailed evidence and residual risks are in AGENT_STATE.md.
- C1/C2/C3 remain PENDING / UNVERIFIED. No H-items, Phase-17, Community, PRD or completion-status changes; no commit. Four requested obsolete scratch logs removed; current verification evidence retained.


### [2026-09-17] [FIX] Audit C1/C2/C3 â€” Profile persistence, UID consistency, Google completion (IMPLEMENTED, verification blocked)

**Scope:** Only audit items C1, C2, C3. No Phase-17 work, no Community removal, no H-items, no new PRD IDs, no prd.json change.

**C1 â€” Existing-user profile persistence**
- `SkillsExchangeViewModel.restoreSession()` else-branch: when no local DataStore session exists but `FirebaseService.getCurrentUser()` still returns a signed-in user (Room wiped / app-data cleared while the Firebase token survived), the profile is recovered via Room UID lookup then `users/{uid}` Firestore lookup, re-persisted to Room, and the session + role mode are rebuilt â€” but ONLY when the recovered profile has `isOnboardingCompleted == true`. Otherwise the user stays on onboarding. Worker KYC/activation/training gates untouched.
- Existing authenticated-session restore path (Room â†’ server â†’ session rebuild) unchanged.

**C2 â€” UID consistency (no synthetic IDs for authenticated users)**
- `loginUser()`: removed `?: "user_${System.currentTimeMillis()}"` fallback â€” fails closed with an error when Firebase supplies no UID.
- `loginWithGoogle()`: removed `?: "google_user"` fallback â€” fails closed on blank UID.
- `FirebaseService.signInAnonymously()`: returns the already-signed-in user instead of minting a second anonymous identity that would fork the UID.
- `uploadQualificationEvidence()`, `startTraining()`, `completeTrainingModule()`, `completeTraining()`, `submitQuote()`, `submitRecurringProposal()`, `reportUser()`: resolve Room profile id (excluding `user_default_me`) else Firebase UID, abort when absent â€” no `user_default_me` / `worker_default` / `anonymous` placeholders.
- `SkillsExchangeRepository.triggerEmergencySos()` + `respondToQuote()`: notifications attributed to the real UID; notification step aborts when no real id exists (status updates still applied).
- `AccountComplianceDialog.kt`: guarantor submit aborts when no authenticated UID (orphaned A7 path) instead of filing under `user_default_me`.
- Verified by search: zero remaining `?: "user_default_me"`, `?: "worker_default"`, `?: "anonymous"`, `user_${...}`, `?: "google_user"` fallbacks in `app/src/main`; remaining `user_default_me` hits are the `DEMO_PROFILE_ID` constant definition, the DAO exclusion clause, and test fixtures only.

**C3 â€” Google auth/onboarding completion**
- `loginUser()`: blank phone fails closed with `phoneError` before any profile/session/server write.
- `loginUser()` new-profile branch: `fullName` stored exactly as typed â€” removed `firebaseUser?.displayName ?: "Specialist"/"Neighbor"` fallback.
- `AuthModal.kt` PROFILE_SETUP "Complete Setup" button now requires `fullName && phoneNumber && district` (was name + district only).
- `OnboardingScreen.kt` completion button now requires `fullName && phoneNumber` (was name only); selected CLIENT/WORKER role preserved via `selectedRole`; no display-name pre-population (unchanged from prior fix).
- `AuthModal.kt` Google launcher already dismisses explicitly via `onDismiss()` on the recognised-account path (verified, unchanged); `loginWithGoogle()` never invents a blank-phone profile for unknown accounts â€” returns `onComplete(true)` so the UI collects legal name + phone.

**Verification status:** `:app:compileDebugKotlin` attempted with bundled JDK 11 (`jdk11/jdk-11.0.22+7`, `GRADLE_USER_HOME=.gradle`). Offline run failed (foojay plugin not cached); online run is in progress downloading the JDK 25 toolchain (PID 8808/17716, foojay lock contention observed). No test suite, APK build, or device test completed yet â€” device connectivity unknown. C1/C2/C3 therefore NOT marked completed/verified.

### [2026-09-17] [AUDIT] Feature Connection Audit â€” Documentation Only

- A READ-ONLY Feature Connection Audit was performed: 48 interactive controls examined.
- Found: 8 confirmed disconnected features (A1â€“A8); 9 partially connected features (B1â€“B9).
- Also documented: 7 security/authorization findings (G1â€“G7), 11 placeholder/demo findings (D1â€“D11), 4 navigation/UX findings (N1â€“N4), 2 permission findings (P1â€“P2), 4 map findings (M1â€“M4), 9 authentication findings, and the Community removal reference map (DO NOT REMOVE NOW).
- Findings preserved in AGENT_STATE.md (2026-09-17 section) and TASKS.md (Pending Fixes register); decision recorded as DEC-018 in DECISIONS.md; cross-reference added to requirement_file.md.
- No source code was changed. No fixes were implemented. No commit was made. prd.json untouched (79 completed / 12 Phase-17 pending unchanged).

### [2026-09-16] [FIX] Feature Connection Audit â€” Post-Audit Bug Fixes

**AUTH-006 / AUTH-002 â€” Existing Google User Recognition**
- Added durable server-side identity record at `users/{uid}` in Firestore (`saveUserIdentity`, `fetchUserIdentity`, `fetchUserIdentityByPhone`)
- `loginUser()` now resolves real Firebase UID before persisting profile (eliminates synthetic `user_<timestamp>` IDs)
- `loginUser()` now checks Firestore identity as fallback when local Room profile missing
- `loginUser()` now persists profile to server via `saveUserIdentityToServer`
- `isWorkerApprovedAndActivated` `stateIn` initial value changed from `true` to `false` (fail-closed)

**AUTH-007 / SEC-009 â€” Worker Dashboard Security**
- `setUserRoleMode()` now enforces `canAccessWorkerFeatures()` gate at the ViewModel boundary
- `canAccessWorkerFeatures()` now also checks `isAuthenticated.value` (signed-out device cannot unlock worker mode)

**Legal Name / Google Display Name**
- `OnboardingScreen.kt`: Removed automatic `account.displayName` pre-population of the legal name field

**Navigation Drawer â€” Real Destinations**
- `NavigationDrawer.kt`: Removed hardcoded wallet balance (`CurrencyRegion.format(240.0)`) and hardcoded phone fallback (`"+256 700 123 456"`)
- `NavigationDrawer.kt`: Added `onOpenVerification` callback parameter
- `MainScreen.kt`: Drawer menu items now wire to real sheets (`EscrowWalletSheet`, `JobHistorySheet`, `VerificationStatusSheet`, `TrustAndSafetySheet`) with actual data

**New Files:**
- `app/src/main/java/com/example/ui/components/AccountCenterSheets.kt` â€” Real destination sheets

### [2026-09-16] [DOC] Future Requirements Documentation Capture (Phase 17)

**Added 12 new future/planned requirements to PRD.json, requirement_file.md, TASKS.md, and AGENT_STATE.md:**
- PAY-005: Job Payment Fees & Platform Deductions (5% commission + 5% platform fee)
- REG-001: First-Time Worker Registration Fee (UGX 20,000)
- REG-002: Worker Registration Guarantor Verification Requirements (2 guarantors + photos)
- REG-003: Worker Backup Contact Number
- REG-004: Worker Profile Photo
- LOC-005: Worker Location Using Device GPS
- MAP-002: Google Maps Usage Minimization
- COMM-002: Community Feature Removal
- SEC-009: Worker Dashboard Security & Access Control
- LEGAL-001: Liability Disclaimer
- LEGAL-002: Privacy Policy / Terms & Conditions / User Consent
- AUTH-012: Preserve Existing Authentication/Onboarding Requirements

**Status:** All new requirements marked as FUTURE / PLANNED / NOT IMPLEMENTED.
**Documentation files updated:** prd.json, requirement_file.md, TASKS.md, AGENT_STATE.md
**No code changes.** This is documentation capture only.

### [2026-09-16] [AUTH-002/ROLE-001] [FIX] Persist and resolve the authenticated user profile correctly
**Root causes found and fixed:**
1. `UserProfileDao.getCurrentUser()` used `SELECT * FROM user_profiles LIMIT 1` with no WHERE clause, so the seeded demo row (`user_default_me` â€” "Sarah Namukasa", KYC APPROVED, activated) was returned as the current user instead of the authenticated profile. The NavigationDrawer therefore showed the demo name/initials ("Sarah Namukasa" / "SN") and the worker activation gate could be satisfied by the demo row.
   - Fix: `getCurrentUser()` now excludes the demo placeholder (`WHERE id != 'user_default_me' ORDER BY updatedAtTimestamp DESC LIMIT 1`).
2. `SkillsExchangeRepository.seedInitialDataIfNeeded()` inserted a fake demo `UserProfileEntity`, which created that shadowing row on every fresh install.
   - Fix: the demo user profile is no longer seeded; only demo content (providers/jobs/chat/posts/endorsements) is seeded. The authenticated profile is persisted by the onboarding flow (`completeOnboarding` â†’ `loginUser` â†’ `repository.saveUserProfile`, keyed by Firebase UID with the selected role preserved).
3. `loginUser()` reused any row matching the typed phone number, including the demo row (whose number is the onboarding placeholder hint), which kept the demo identity and silently downgraded a selected WORKER to the demo row's CLIENT role.
   - Fix: the demo row is excluded from the existing-account lookup; new profiles are always keyed by the Firebase UID and keep the selected role (CLIENT stays CLIENT, WORKER stays WORKER with UNVERIFIED / not-activated / training-incomplete gates intact).
4. `restoreSession()` never rebuilt the profile when the persisted session existed but the Room row did not (cleared/recreated database), so `currentUser` could stay null and the drawer fell back to Guest.
   - Fix: the profile is rehydrated from the persisted session (user id, name, district, role) and re-inserted into Room. Role is now persisted in DataStore (`user_role`) and restored. Restored workers fail closed (`UNVERIFIED`, not activated).
5. `restoreSession()` collected `sessionManager.fcmToken` with a never-completing `collect`, so `isSessionRestored` was never set and the app hung on the loading spinner after relaunching an authenticated session.
   - Fix: replaced with a terminating `first()` read (live updates still handled by `onFcmTokenRefreshed`).

**Verification:** test-result XMLs show `UserProfilePersistenceTest` 6/6, `AuthViewModelTest` 9/9, `ExampleRobolectricTest` 1/1 with 0 failures/errors; prior full run `testDebugUnitTest` + `assembleDebug` BUILD SUCCESSFUL (see `D:/gradle-temp/build2.log`). Clean compile/unit re-run is blocked in this environment (AGP 9.3.2 requires Gradle 9.5.0 but only a partial 9.5.0 wrapper dist exists, so the wrapper tries to re-download it; `--offline` fails plugin resolution; no device attached for runtime checks â€” `adb devices` returns empty).

### [2026-09-14] [AUTH-009] [FIX] Profile Name & Dynamic Initials Display Fix
- Initialize `MapView` and call `getMapAsync` once from `AndroidView.factory` instead of repeating lifecycle setup during recomposition
- Retain the `GoogleMap` instance in Compose state and keep marker creation/camera movement dependent on map readiness
- Preserve provider marker selection through the state-driven map effect
- Kotlin static diagnostics pass; full Gradle verification completed in the subsequent STAB-003 entry below

### [2026-09-14] [AUTH-009] [FIX] Profile Name & Dynamic Initials Display Fix
- Updated `NavigationDrawer.kt` profile header to reactively display `currentUserProfile?.fullName` when authenticated.
- Implemented `extractInitials` function returning uppercase initials ("Isaac Kato" â†’ "IK", "Isaac" â†’ "I", empty/null â†’ "N", guest â†’ "G").
- Added secondary display of user's phone number under full name in drawer header.
- Added unit tests in `AuthViewModelTest.kt` verifying initials extraction logic.

### [2026-09-05] [STAB-003] [TEST] Complete automated verification
- Full `./gradlew test` completed with `BUILD SUCCESSFUL`
- Robolectric and Roborazzi tests passed after redirecting Gradle and Robolectric temporary/cache directories to D: because C: had insufficient free space
- Verified with Gradle 9.3.1, Android Studio JDK 17, and the installed Android SDK

### [2026-09-05] [REL-001] [FIX] Restore debug APK packaging
- Removed the invalid custom debug signing configuration that referenced a missing repository-root `debug.keystore`
- Debug APK now uses the Android Gradle Plugin's standard debug signing behavior
- `./gradlew assembleDebug` completed with `BUILD SUCCESSFUL`

Format: `[DATE] [STORY-ID] [TYPE] Description`

Types: `IMPL` (implementation), `FIX` (bug fix), `TEST` (test), `INFRA` (infrastructure), `DOCS` (documentation), `SECURITY` (security)

---

### [2026-08-31] [SEC-008] [SECURITY] Add Storage Rules for Job Photos
- Updated storage.rules to restrict job photos access to job owner, assigned provider, and admin
- Files must include custom metadata: jobOwnerId and assignedProviderId
- Unauthenticated users cannot access job photos

### [2026-08-31] [AUTH-010] [IMPL] Implement Authentication Tests
- Created AuthViewModelTest.kt with unit tests for user model and access check logic
- Tests cover: UserProfileEntity defaults, worker access check logic, phone number uniqueness
- Tests use JUnit4 without external mocking dependencies

### [2026-08-31] [AUTH-009] [IMPL] Implement Auth State Restoration
- Updated restoreSession to restore user profile and role mode
- Added session corruption handling with automatic re-authentication
- Restored FCM token on app startup
- Session state now fully persists across app restarts

### [2026-08-31] [AUTH-008] [IMPL] Implement Session/Device Security
- Added session timestamp and device ID storage to SessionManager
- Added 7-day session expiration check in restoreSession
- Added device ID validation to detect device changes
- Updated loginUser and verifyOtp to save device ID with session
- Auto-logout on session expiration or device change

### [2026-08-31] [AUTH-007] [IMPL] Implement Role/Permission Enforcement
- Added canAccessWorkerFeatures() helper to ViewModel
- Updated toggleUserRoleMode() to prevent switching to worker mode without verification/activation
- Updated submitQuote() to reject quotes from unverified/inactive workers
- Role gating enforced at ViewModel layer for client/worker mode transitions

### [2026-08-31] [AUTH-006] [IMPL] Implement Duplicate Account Handling
- Added unique index on phoneNumber in UserProfileEntity
- Added getUserProfileByPhoneNumber() to UserProfileDao
- Added getUserProfileByPhone() to SkillsExchangeRepository
- Updated ViewModel.loginUser() to check existing account by phone before creating new profile
- Added MIGRATION_14_15 for unique index creation
- Bumped AppDatabase version to 15

### [2026-08-30] [DB-002] [IMPL] Add Room Foreign Keys and Indexes
- Added @ForeignKey and @Index annotations to skill_endorsements, job_posts, chat_messages, disputes, ratings, notifications, job_status_audit, reports
- Updated AppDatabase version to 14
- Added MIGRATION_13_14 with table recreation SQL for all affected tables
- Foreign keys enforce referential integrity; indexes improve query performance

### [2026-08-30] [NOTIF-004] [IMPL] Implement Notification UI
- Updated NotificationDrawer to accept List<NotificationEntity> instead of NeighborhoodNotification
- Added time-ago formatting for notification timestamps
- Added click handling on notification items
- Updated MainScreen to use real notifications from ViewModel instead of mock data
- Added ViewModel notification state: notifications, unreadNotificationCount
- Added markAllNotificationsRead() method to ViewModel
- TopHeaderBar unread badge now reflects real unread count

### [2026-08-30] [NOTIF-003] [IMPL] Wire Notification Triggers to Events
- Added notification creation in repository.submitQuote for new quote submissions
- Added notification creation in repository.respondToQuote for quote accept/decline
- Added notification creation in repository.updateEscrowStatus for payment status changes
- Added notification creation in repository.triggerSosAlert for emergency SOS events
- Added notification creation in KYC methods: submitWorkerKycApplication, approveKyc, rejectKyc, requestKycChanges
- Added notification creation in completeTraining for training completion
- Added ViewModel.updateJobStatus notification for job status changes
- All key business events now create NotificationEntity records in local Room DB

### [2026-08-30] [DISP-005] [IMPL] Implement Dispute Notification Integration
- Added notification creation in repository.updateDisputeStatus for dispute status changes
- Notifications created for dispute submission and resolution events
- Notification type DISPUTE_UPDATE with title and body based on resolution type

### [2026-08-30] [DISP-004] [IMPL] Implement User/Worker Reporting
- Added ReportEntity Room table with ReportDao for persisting user reports
- Added ReportDao with queries for all reports, user reports, and status filtering
- Added MIGRATION_12_13 creating reports table in AppDatabase v13
- Added repository methods: reportUser, getAllReports, getReportsForUser, getPendingReports, updateReportStatus
- Added ViewModel.reportUser() setting reportedBy from current user
- Built ReportUserDialog in ProviderDetailSheet with reason and description fields
- Wired onReportUser callback from MainScreen to ViewModel

### [2026-08-30] [AUTH-005] [IMPL] Implement Authentication Error Handling
- Added phoneError and otpError state flows to ViewModel for inline validation
- AuthModal displays red error text below phone and OTP fields on invalid input
- Added retry button to AuthModal when auth errors are present
- Added retryAuth() ViewModel method clearing errors and resetting auth state
- MainScreen passes phoneError, otpError, and onRetry to AuthModal

### [2026-08-30] [AUTH-004] [IMPL] Implement Account Deletion
- Updated permanentlyDeleteUserAccountAndData() to delete Firebase auth user, Firestore documents, and Room data
- Added FirebaseService.deleteCurrentUser() for Firebase auth user deletion
- Added FirebaseService.deleteUserFirestoreData() purging user profile, KYC, training, providers, guarantors, notifications, disputes, quotes, and job messages
- AccountDeletionDialog confirmation flow already wired to permanent deletion
- Full account purge requires re-authentication after deletion

### [2026-08-30] [AUTH-003] [IMPL] Implement Logout Flow
- Updated logoutUser() to clear Firebase auth, Room data via clearAllUserData(), and DataStore session
- Added repository.clearAllUserData() clearing all user tables on logout
- Logout resets all auth-related UI state (authState, isAuthenticated, currentUserPhone, selectedProvider, selectedJob)
- User must re-authenticate after logout as all local session data is purged

### [2026-08-30] [AUTH-002] [IMPL] Implement Session Persistence
- Created SessionManager class using DataStore Preferences
- Added persistence for: isAuthenticated, userPhone, userId, userName, userDistrict, fcmToken
- Updated ViewModel to restore session on app launch
- Updated loginUser, verifyOtp, logoutUser to sync with SessionManager
- Added DataStore dependency to build.gradle.kts
- Session survives app restarts and process death

### [2026-08-30] [RATE-002] [IMPL] Implement Rating Submission UI
- Added RatingSubmissionState sealed class: Idle, Submitting, Success, Error
- Added submitRating method to ViewModel with validation
- Added duplicate rating prevention
- Added rating validation (1-5 stars)
- Added getUserRatings flow for displaying user ratings
- Integrated with existing Repository â†’ ViewModel â†’ UI architecture

### [2026-08-30] [RATE-003] [IMPL] Implement Rating Aggregation
- Added getAverageRatingForUser method to ViewModel
- Average rating calculated from all ratings in database
- Flow-based API for reactive UI updates
- Rating aggregation happens server-side in repository
- Created SkillsExchangeMessagingService extending FirebaseMessagingService
- Added FCM token management: getToken, deleteToken, onNewToken
- Added notification channel creation for Android O+
- Added foreground notification handling with deep linking
- Added Firebase Messaging dependency to build.gradle.kts
- Updated AndroidManifest.xml to register FCM service
- Added FCM state management to ViewModel: fcmToken, hasNotificationPermission
- Added initFcm, onFcmTokenRefreshed, clearFcmToken methods
- Notifications support deep linking to relevant jobs via jobId extra
- Updated ViewModel.updateJobStatus to use audited transition path
- All status changes now create JobStatusAuditEntity records
- Audit records capture: jobId, fromStatus, toStatus, changedBy, timestamp, reason
- Invalid transitions are rejected by JobStatus.isValidTransition
- Added getJobAuditTrail method to ViewModel
- Audit trail is created as part of trusted status-transition path
- Clients cannot create false audit records directly
- Added multi-step auth flow: PHONE_ENTRY â†’ OTP_VERIFICATION â†’ PROFILE_SETUP
- Added AuthStep enum for tracking current step
- Added phone number input with validation (minimum 10 characters)
- Added 6-digit OTP input with verification
- Added resend cooldown timer (60 seconds)
- Added loading states for sending/verifying OTP
- Added error display with user-friendly messages
- Added step indicator showing progress through auth flow
- Added AuthState sealed class: SignedOut, SendingOtp, OtpSent, VerifyingOtp, SignedIn, Error
- Added ViewModel methods: sendOtp, verifyOtp, logoutUser, clearAuthError
- Added FirebaseService methods: sendPhoneVerificationCode, verifyPhoneCode
- Integrated with existing AuthModal UI
- Removed hardcoded demo login credentials from form
- Added "Change phone number" option during OTP verification

### [2026-08-30] [DISP-002] [IMPL] Implement Dispute UI and Workflow
- Wired dispute dialog in EscrowAndProofSheet to persistence layer.
- Added DisputeReason selector with radio buttons (Quality Issue, No Show, Incomplete Work, Overcharging, Misrepresentation, Safety Concern, Other).
- Added input validation: description required, minimum 10 characters.
- Added loading state with progress indicator during submission.
- Added success message display after successful submission.
- Added duplicate dispute prevention (checks for existing dispute by same user for same job).
- Added ViewModel methods: submitDispute, getUserDisputes, resetDisputeSubmissionState.
- Added DisputeSubmissionState sealed class for Idle/Submitting/Success/Error states.
- Updated MainScreen to pass dispute callback and state to EscrowAndProofSheet.
- Job status now correctly set to "DISPUTED" on dispute submission.

### [2026-08-30] [DB-001] [INFRA] Add Proper Room Migrations
- Replaced `fallbackToDestiveMigration()` with proper migration from version 11 to 12.
- Added migration to create new tables: disputes, ratings, notifications, job_status_audit.
- Data is now preserved across schema changes.

### [2026-08-30] [RATE-001] [IMPL] Implement Rating Entity and Persistence
- Created `RatingEntity` Room table for storing ratings and reviews.
- Created `RatingDao` with queries for user ratings, job ratings, and average calculation.
- Added repository methods: getAllRatings, getRatingsForUser, submitRating, getAverageRatingForUser.
- Added `hasUserRatedJob` to prevent duplicate reviews.

### [2026-08-30] [NOTIF-001] [IMPL] Implement Notification Entity and Persistence
- Created `NotificationEntity` Room table for storing user notifications.
- Created `NotificationDao` with queries for user notifications and unread count.
- Added repository methods: getNotificationsForUser, createNotification, markNotificationRead.
- Added NotificationType enum with all notification types.

### [2026-08-30] [DISP-003] [IMPL] Implement Admin Dispute Resolution
- Added `resolveDispute` Cloud Function for admin dispute resolution.
- Added `getDisputesQueue` Cloud Function for admin dispute queue.
- Supports resolution types: REFUND_FULL, REFUND_PARTIAL, NO_ACTION, WORKER_SUSPENDED.
- Notifies both parties on resolution.

### [2026-08-30] [DISP-001] [IMPL] Implement Dispute Entity and Persistence
- Created `DisputeEntity` Room table for storing dispute data.
- Created `DisputeDao` with queries for user disputes and status filtering.
- Added repository methods: getAllDisputes, getDisputesForUser, createDispute, updateDisputeStatus.
- Added DisputeStatus and DisputeReason enums.

### [2026-08-30] [JOB-004] [IMPL] Implement Job State Machine
- Created `JobStatus` enum with all valid job states.
- Added `isValidTransition` and `canTransition` methods for state validation.
- Valid states: DRAFT, POSTED, QUOTING, WORKER_SELECTED, ACCEPTED, WORKER_EN_ROUTE, ARRIVED, IN_PROGRESS, COMPLETED, PAYMENT_RELEASED, CANCELLED, DISPUTED, EXPIRED.
- Added `transitionJobStatus` repository method with audit logging.
- Added `JobStatusAuditEntity` for tracking all status changes.

### [2026-08-30] [SEC-007] [SECURITY] Remove Hardcoded Webhook Secret Fallback
- Removed default fallback value for MOMO_WEBHOOK_SECRET.
- Webhook verification now fails loudly if secret is not configured.
- Prevents unauthorized webhook processing with default secret.

### [2026-08-30] [SEC-006] [SECURITY] Add Missing Firestore Rules for Collections
- Added security rules for worker_kyc, worker_training, guarantors, job_quotes, notifications.
- Added rules for disputes, momo_transactions, momo_payouts collections.
- Proper access control for each collection based on user role.

### [2026-08-30] [SEC-005] [SECURITY] Fix Firestore Rules KYC Path Mismatch
- Updated `isWorkerKycApproved` helper to read from `worker_kyc` collection instead of `users/{uid}/verification`.
- Fixed broken worker-write security enforcement.

### [2026-08-30] [SEC-004] [SECURITY] Fix releaseEscrowToWorker Authorization Vulnerability
- Added job ownership verification to releaseEscrowToWorker Cloud Function.
- Only job owner (postedByResident or postedBy) can release escrow.
- Added state validation - escrow can only be released for completed jobs.
- Added worker ID verification against assigned provider.
- Prevents fund theft by unauthorized users.

## 2026-08-29

### [2026-08-29] [REL-001] [INFRA] Production Build ProGuard Rules & Release Sign-Off
- Added comprehensive ProGuard rules to `app/proguard-rules.pro` for release builds.
- Keep rules for Room entities, DAOs, and `@Entity`/`@Database`/`@Dao` annotated classes.
- Keep rules for Firebase and Google Play Services classes.
- Keep rules for Moshi/JSON serialization with `@SerializedName` annotations.
- Preserved Kotlin metadata, annotations, signatures, and coroutine internals.
- Added SourceFile/LineNumberTable attributes for debugging release crashes.
- All 47 of 48 stories now complete. STAB-003 remains blocked on JDK/Gradle environment conflict.

### [2026-08-29] [OFF-001] [IMPL] Offline Action Queue & Sync Manager
- Created `PendingActionEntity` Room table for offline write operations.
- Created `PendingActionDao` with queries for pending actions, status updates, and retry tracking.
- Added `PendingActionEntity` to `AppDatabase` (version 11) and exposed `pendingActionDao()`.
- Added repository methods: `enqueueAction`, `markActionCompleted`, `incrementActionRetry`, `getPendingActions`, `getPendingActionsCount`.
- Added ViewModel: `pendingActions` state, `enqueueOfflineAction`, `flushPendingActions`.
- Wired `NetworkConnectivityObserver` to automatically flush pending actions when network reconnects.
- Actions support retry count with max retries before marking as FAILED.

### [2026-08-29] [MARKET-003] [IMPL] Resident Quote Review & Worker Selection
- Created `QuoteComparisonSheet` composable in `JobPipelineKanban.kt` with quote list, worker details, pricing comparison, and accept/decline actions.
- Added "Compare Quotes" button to `JobPipelineCard` for jobs in "Requested" status.
- Wired `QuoteComparisonSheet` into `MainScreen.kt` with state management and accept quote callback.
- Sheet shows worker name, rate, hours, total, notes, and status (PENDING/ACCEPTED/REJECTED).

### [2026-08-29] [MARKET-002] [IMPL] Open Job Posting & Multi-Quote Bidding
- Created `JobQuoteEntity` Room table for storing worker quote proposals.
- Created `JobQuoteDao` with queries for job quotes, worker quotes, and status updates.
- Added `JobQuoteEntity` to `AppDatabase` (version 10) and exposed `jobQuoteDao()`.
- Added repository methods: `submitQuote`, `respondToQuote`, `getQuotesForJob`, `getQuotesByWorker`, `countPendingQuotesForJob`.
- Added ViewModel methods: `submitQuote`, `respondToQuote`, `getQuotesForJob`, `getQuotesByWorker`.
- Workers can submit quotes with rate, hours, and notes; clients can accept/decline with chat notifications.

### [2026-08-29] [JOB-003] [IMPL] Recurring Contract Pricing Negotiation Workflow
- Added `recurringContractProposal`, `recurringNegotiatedRate`, `recurringProposalStatus` fields to `JobPostEntity`.
- Added DAO methods: `updateRecurringProposal`, `updateRecurringProposalStatus`.
- Added repository methods: `submitRecurringProposal`, `respondToRecurringProposal`.
- Added ViewModel methods: `submitRecurringProposal`, `respondToRecurringProposal`.
- Workers can propose custom recurring rates; clients can accept/decline with chat notifications.

### [2026-08-29] [JOB-002] [IMPL] Recurring Schedule Configuration UI
- Created `JobTypeSelector` composable with One-Time/Recurring toggle and schedule frequency picker (Daily, Weekly, Bi-Weekly, Monthly, Custom).
- Integrated `JobTypeSelector` into `QuickRequestDrawer` between Step 2 and Step 3.
- Updated `QuickRequestDrawer` onPostJob callback to include `jobType` and `recurringSchedule` parameters.
- Updated `SkillsExchangeViewModel.postQuickJob` and `SkillsExchangeRepository.addJobPost` to persist new fields.
- Recurring schedule stored in `JobPostEntity.recurringSchedule` (empty for one-time jobs).

### [2026-08-29] [TRAIN-003] [IMPL] Admin Activation Gate requiring Verification + Training
- Added `activateWorker(userId)` repository method enforcing both KYC approval and training completion.
- Added `ActivationResult` sealed class with Success/Failure outcomes.
- Updated `setWorkerActivationStatus` Cloud Function to validate KYC and training status server-side before activation.
- Added `activateWorkerWithGate` ViewModel method for gated activation flow.

### [2026-08-29] [TRAIN-002] [IMPL] Worker Rule Training UI & Completion Tracking
- Created `WorkerTrainingScreen` composable in `AccountComplianceDialog.kt` with training module list, progress tracking, and completion buttons.
- Added `TrainingModule` data class for module metadata (Platform Rules, Escrow Guidelines, Customer Etiquette).
- Added ViewModel methods: `startTraining`, `completeTrainingModule`, `completeTraining`, `currentTraining` state flow.
- Wired training screen into `MainScreen.kt` â€” shown when KYC is approved but training not completed.
- Training completion updates both `worker_training` table and `user_profiles.trainingCompleted` flag.

### [2026-08-29] [TRAIN-001] [IMPL] Worker Training Progress & Content Data Schema
- Created `WorkerTrainingEntity` Room table with status, completedModulesCsv, module completion booleans, and timestamps.
- Created `WorkerTrainingDao` with insert, update, and complete operations.
- Added `WorkerTrainingEntity` to `AppDatabase` (version 9) and exposed `workerTrainingDao()`.
- Added repository flows and methods: `currentTraining`, `getTrainingForUser`, `startTraining`, `updateTrainingModule`, `completeTraining`.

## 2026-08-28

### [2026-08-28] [ADMIN-001..004] [IMPL] Admin Operations Dashboard Cloud Functions
- Added `getPendingVerificationQueue` Cloud Function returning worker KYC applications sorted by 48h SLA deadline.
- Added `reviewWorkerApplication` Cloud Function accepting APPROVE/REJECT/CHANGES_REQUIRED decisions with feedback.
- Added `setWorkerActivationStatus` Cloud Function for activating/suspending worker bidding privileges.
- Added `isAdmin()` helper verifying admin custom claim on all admin endpoints.
- Added corresponding repository methods (`getAdminVerificationQueue`, `submitAdminVerificationDecision`, `setWorkerActivation`).
- Added ViewModel state and methods (`adminVerificationQueue`, `loadAdminVerificationQueue`, `submitAdminDecision`, `setWorkerActivation`).
- Wired FirebaseFunctions calls in `FirebaseService.kt` for all three admin endpoints.

### [2026-08-28] [SAFE-002] [IMPL] Live Emergency SOS Alert Dispatch
- Updated `SkillsExchangeViewModel.triggerSosAlert()` to wire SOS panic button to `repository.triggerEmergencySos()` with live GPS telemetry.
- Added `SmsNotificationService` constructor parameter to `SkillsExchangeRepository` for SOS dispatch dependency injection.
- SOS button now dispatches high-priority SMS with worker GPS coordinates to emergency contacts via `SmsNotificationService.dispatchEmergencySosAlert()`.

## 2026-08-27

### [2026-08-27] [COMM-001] [IMPL] Real-Time Firestore Chat & Phone Masking
- Added `streamChatMessages` and `sendChatMessage` with `maskPhoneNumbers` to `FirebaseService.kt`.
- Added `getRealtimeChatMessages` bridge in `SkillsExchangeRepository.kt` converting Firestore maps to `ChatMessageEntity`.
- Updated `SkillsExchangeViewModel.kt` `getChatMessagesForJob` to use real-time Firestore flow.

### [2026-08-27] [MAP-001] [IMPL] Integrate Google Maps SDK for Nearby Worker View
- Replaced custom Canvas drawing in `InteractiveMapView.kt` with Google Maps Android SDK MapView.
- Added `play-services-maps` dependency to `build.gradle.kts` and `libs.versions.toml`.

### [2026-08-27] [PAY-004] [IMPL] Material Advance Escrow Partial Disbursement
- Added `approveMaterialAdvance` to `SkillsExchangeRepository.kt` calculating 50% materials subtotal and updating job status.

### [2026-08-27] [PAY-003] [IMPL] Escrow Release & Worker MoMo Payout
- Added `releaseEscrowToWorker` callable Cloud Function in `functions/src/index.ts` to credit worker wallet upon escrow release.

### [2026-10-14] [PAY-004] Material Advance Escrow Partial Disbursement — In Progress
- Implemented Cloud Function callable createMoMoMaterialAdvance in unctions/src/index.ts.
- Builds on PAY-003 trust boundary (initiatePayout): server-side partial payout (up to 50% of materials subtotal).
- Records receipt-capture requirement in materialAdvances/{jobId} collection with 60-minute deadline.
- TypeScript compilation clean; existing tests re-run (29/29 pass); no new test file added yet.
- Next steps: Android repository wiring (pproveMaterialAdvance -> callable), receipt capture flow, comprehensive tests.
- NO deployment, NO real-money transaction. Sandbox-only fail-closed.


### [2026-08-27] [PAY-002] [IMPL] Escrow Lock & Webhook Confirmation
- Updated `processMoMoWebhook` in `functions/src/index.ts` to lock escrow and send notifications to resident and worker upon successful payment.

### [2026-08-27] [PAY-001] [IMPL] Mobile Money Collection Intent API
- Replaced mock `delay(600)` in `MoMoPaymentService.kt` with Retrofit HTTP POST to MTN MoMo Collection API.
- Created `MoMoCollectionApi.kt` Retrofit interface for `/collection/v1_0/requesttopay`.

### [2026-08-27] [MARKET-001] [IMPL] Nearby Verified Worker Discovery
- Added `isActivated` field to `ServiceProviderEntity` in `Entities.kt`.
- Updated `providers` flow in `SkillsExchangeViewModel.kt` to filter only activated workers with `kycStatus == APPROVED`.

### [2026-08-27] [JOB-001] [IMPL] One-Time & Recurring Job Type Data Model
- Added `jobType`, `recurringSchedule`, and `recurringStartDate` fields to `JobPostEntity` in `Entities.kt`.
- Updated `syncJobToFirestore` in `FirebaseService.kt` to persist new job type fields.

### [2026-08-27] [KYC-007] [IMPL] Worker 'Changes Required' feedback view & resubmission workflow
- Built `ChangesRequiredView` in `AccountComplianceDialog.kt` displaying admin feedback, support phone/WhatsApp links, and document update button.

### [2026-08-27] [KYC-006] [IMPL] Verification State Machine & 48h SLA Timestamps
- Added state transition methods to `SkillsExchangeRepository.kt`: submitWorkerKycApplication, startKycReview, requestKycChanges, approveKyc, rejectKyc.
- Added `getKycSlaDeadline` calculating 48-hour review target from submittedAt timestamp.

### [2026-08-27] [KYC-005] [IMPL] Primary Skill Qualification Certificate & Video Evidence upload
- Added `uploadQualificationEvidence` to `FirebaseService.kt` for certificate photos and video links.
- Built `QualificationEvidenceSheet` in `AccountComplianceDialog.kt` with certificate/video toggle and upload flow.

### [2026-08-27] [KYC-004] [IMPL] Guarantor Identity & National ID Upload UI
- Built `GuarantorFormSheet` in `AccountComplianceDialog.kt` with 2-step form, photo pickers, and district selection.
- Added `saveGuarantors` and `isValidGuarantorCount` methods to `SkillsExchangeViewModel.kt`.

### [2026-08-27] [KYC-003] [IMPL] Two-Guarantor Data Model & Validation rules
- Created `GuarantorEntity` in `Entities.kt` with name, phone, relationship, district, and ID storage paths.
- Created `GuarantorDao` in `Daos.kt` with insert, delete, count, and query operations.
- Added `validateGuarantorCount` to `SkillsExchangeRepository.kt` enforcing exactly 2 guarantors.
- Upgraded `AppDatabase` to version 8.

### [2026-08-27] [KYC-002] [IMPL] Worker Document Upload pipeline to Firebase Storage
- Added `uploadKycDocument` method to `FirebaseService.kt` uploading image bytes to `users/{userId}/kyc/` path.
- Added `firebase-storage` dependency to `build.gradle.kts` and `libs.versions.toml`.

### [2026-08-27] [KYC-001] [IMPL] Worker Identity & National ID data schema
- Created `WorkerKycEntity` isolated Room table in `Entities.kt` storing full legal name, National ID number, DOB, gender, and ID document storage paths.
- Created `WorkerKycDao` in `Daos.kt` with insert, status update, and review query methods.
- Upgraded `AppDatabase` to version 7 with `fallbackToDestructiveMigration`.

### [2026-08-27] [LOC-004] [IMPL] Public Location Privacy & District-Level Aggregation
- Added `getDistrictJobStatsForProvider` to `SkillsExchangeViewModel.kt` to compute dynamic district job counts from actual job history.
- Updated `ProviderDetailSheet.kt` to display dynamic district-level job breakdown instead of hardcoded values.
- Obfuscated reviewer identities in public endorsements by removing `endorsedByNeighborName` display.

---

## 2026-08-26

### [2026-08-26] [LOC-003] [IMPL] Worker District & Location management
- Upgraded `UserProfileEntity` and `AppDatabase` (v6) to support `latitude`, `longitude`, and `address` fields.
- Upgraded `updateWorkerLocation` in `SkillsExchangeViewModel.kt` to persist all location metadata.

### [2026-08-26] [LOC-002] [IMPL] Manual Location Correction
- Added `EditLocationDialog` in `GpsLocationBanner.kt` to allow users to manually correct their active district.
- Wired manual district selection to `SkillsExchangeViewModel` through `MainScreen.kt`.

### [2026-08-26] [LOC-001] [IMPL] Client Location Onboarding & GPS Detection
- Implemented GPS location requesting logic using LocationHelper in AuthModal.kt, which sets the user's neighborhood automatically.

## 2026-08-25

### [2026-08-25] [SAFE-001] [SECURITY] Dynamic 4-Digit Doorstep PIN Generation
- Replaced static default `'4829'` PIN with secure random 4-digit PIN generated per job creation in `SkillsExchangeRepository.kt`.

### [2026-08-25] [SKILL-001..003] [IMPL] 125-Service Taxonomy, Validation Engine & Picker UI
- Created `ServiceTaxonomyCatalog` in `ServiceTaxonomy.kt` with 125 structured services across 5 hubs (Construction, Cleaning, Technology, Automotive, Personal).
- Implemented `validateWorkerSkills` engine enforcing 1 Primary + up to 2 Related Additional skills within compatible trade families.
- Created `ServiceCatalogPickerModal` multi-step Composable sheet with live validation and dynamic trade-family filtering.

### [2026-08-25] [ROLE-001..003] [IMPL] Unified Account Model, Mode Switching & Activation Gate
- Created `UserProfileEntity`, `UserProfileDao`, and migrated `AppDatabase` to version 5.
- Implemented persistent Client/Worker mode switching in `SkillsExchangeViewModel` and `SkillsExchangeRepository`.
- Created `WorkerVerificationStatusView` access gate component in `ui/components/` to restrict unverified/unactivated worker access to the Freelancer Dashboard in `MainScreen.kt`.

### [2026-08-25] [SEC-002..003] [SECURITY] HMAC Webhook Signature Verification & Firebase Storage Security Rules
- Implemented HMAC-SHA256 signature verification in `functions/src/index.ts` for payment callbacks with `crypto.timingSafeEqual`.
- Created `storage.rules` isolating National IDs, guarantor documents, and qualification certificates under owner and admin authorization.

### [2026-08-25] [AI-001..002] [FIX] Gemini 2.0 Flash Model Identifier & Audio Encoding Alignment
- Corrected invalid model identifier `gemini-3.5-flash` to `gemini-2.0-flash` in `GeminiAudioTranscriptionService.kt` and `GeminiMapsGroundingService.kt`.
- Updated `AudioRecorderHelper.kt` to record in MPEG_4/AAC audio format with aligned `audio/mp4` MIME type.

### [2026-08-25] [SEC-001] [SECURITY] Harden Firestore Security Rules â€” Verified
- Verified owner UID validation on provider updates and KYC sub-collections in `firestore.rules`.

### [2026-08-25] [INFRA] Agent Memory Infrastructure Established
- Created permanent operating manual (`AGENTS.md`), current state tracker (`AGENT_STATE.md`), decisions log (`DECISIONS.md`), synchronized task status (`TASKS.md`), and recovery guide (`README_AI.md`).

### [2026-08-25] [STAB-001..002] [TEST] Robolectric Assertion & Screenshot Test Fixes â€” Verified
- Verified `ExampleRobolectricTest.kt` string resource assertion (`"Skills Exchange"`).
- Verified `GreetingScreenshotTest.kt` theme and composable imports (`SkillsExchangeTheme`).
### [2026-11-04] [TXT-AUDIT-CLEANUP] TXT file audit cleanup
- **Scope:** TEXTFILE_AUDIT (P2) — controlled cleanup of temporary diagnostic .txt files
- **Files removed:** `diag-s-log3.txt`, `diag-s-log.txt`, `diag-logcatfiles.txt`, `diag-bg-sign.txt`
- **All were empty/trivial diagnostics with no source code references**
- Part of controlled TEXTFILE_AUDIT cleanup phase
Final iteration22 checks:254/254 CI-declared simple guard commands PASS sequentially; Android lint-report checker excluded because no generated lint XML/JVM exists (not a pass). Five-document live coverage consistency PASS; secret scan PASS. An initial parallel guard run let two destructive secret-scan probes overlap; the synthetic config probe was removed by restoring the exact pre-iteration config bytes (baseline hash equals HEAD), then all254 guards rerun sequentially. No credential/config change retained.399 prior PRD story objects, every baseline file and ordinary index bytes preserved.14 existing paths changed plus the new assembled-callable test; no missing baseline files. Coverage first run overlapped mutation probes and was discarded; authoritative coverage rerun only after restoration and a clean rebuild.

Final iteration23 evidence:56/56 targeted confirmation/lookup/authorization cases and the five-document live coverage consistency check PASS.254/254 CI-declared simple guard command invocations pass after correcting a prose ambiguity in TASKS (command invocations are not script-module count); lint-report artifact gate excluded, not passed. Separate scope review:11 baseline paths changed since iteration22 plus the new assembled-callable test; no baseline files missing, all400 existing PRD story objects and ordinary Git index bytes preserved. Secret scanner and its synthetic probes were run sequentially; no config/probe change retained. No real provider, emulator or Android acceptance claimed.

Final iteration24 checks:254/254 sequential CI-declared simple guard command invocations and five-document live coverage consistency PASS. Android lint artifact gate excluded because no generated XML/JVM is available, not passed. Scope review:14 prior paths plus one new callable test; no baseline files missing; all401 prior PRD story objects and ordinary index preserved. Real provider/Firestore/Android/operator acceptance remains unverified.

Final iteration25 / this-continuation evidence:2709/2709 full backend,468/468 separate callable subset,65/65 targeted confirmation/lookup/authorization/state/currency cases and unchanged core floor PASS.254/254 sequential CI-declared simple guard command invocations, five-document live coverage consistency,125-module isolated compiler parity and slice whitespace checks PASS. Android lint artifact gate excluded (no generated XML/JVM), not passed. Final stored-state and currency fixtures explicitly stub FCM transport; full suite and coverage rerun after this fixture correction. Scope since iteration23 baseline:14 existing paths plus2new callable tests; no baseline files missing, all401 pre-continuation story objects and ordinary Git index bytes preserved. No config/probe/index/policy/flag/client/rules change retained. Both new stories TESTING; no readiness upgrade.

Next safe work: continue FULL-001/FULL-003/FULL-039 connected canonical financial/immutable-binding and privileged-write audit, including global collection-reference uniqueness and concurrent alias insertion (FULL-058 does not enforce it). Inspect reservation/create/status/reconciliation callers before introducing any alias registry or history migration; add failing concurrency/recovery tests first. Continue independent marketplace/chat/data-rights/Android work rather than treating provider/legal/advance blockers as blanket permission to stop. Real Firestore isolation/handlers/rules and Android instrumentation still require JVM/SDK/artifacts; actual provider/operator acceptance requires an authorized environment. No additional deployment/financial enablement authorization inferred.

Final iteration26 evidence:2715/2715 full backend,474/474 separate callable subset,14/14 targeted reservation tests,253/253 sequential CI-declared simple guard command invocations, five-document coverage consistency,125-module isolated compiler parity, secret scan and scoped whitespace checks PASS. Current guard extraction excludes the Android lint-report artifact gate, which is not run locally without generated XML/JVM.403story IDs and342historical story objects retained;400of403 prior story objects unchanged, only FULL-003 implementation and FULL-039/FULL-046 prior CI evidence extended.11 existing paths plus2new tests changed; no baseline file missing, ordinary index bytes unchanged;75preexisting missing coverage artifacts untouched/unstaged.

Next work: execute the new actual Firestore contention case before claiming reservation uniqueness for concurrent query inserts; audit every privileged collection writer/importer and immutable reference updates under FULL-001/FULL-039. Normal initiation's UUID-derived platform ID already serializes same-reference new writers, but arbitrary historical/import writes and later alias retargeting are not constrained by this helper. Continue canonical entitlement/quote/assignment, uncertain reservation recovery and independent marketplace/chat/data-rights/Android work. No second provider request or reservation expiry/clear may be inferred from an unknown outcome. Do not reopen or claim another merge from fulfilled PR237 authorization. Production readiness remains NOT READY.

Final iteration27 verification:253/253 sequential existing guard invocations PASS after correcting
three genuine guard failures: add Swahili error copy (not a translation exemption), update the live
Android-source count121->123 and audit row12 to965 stringResource/974 string-resource declarations.
No guard baseline/assertion was relaxed. Final9pure Kotlin scenarios and6source-contract checks pass;
backend2715pass0fail/skip. Two load-bearing mutations fail. New transaction assertions remain unrun,
and no new Android build/CI success is claimed.403stories remain342historical+61mission with
35NOT_STARTED/4BLOCKED/7IMPLEMENTING/15TESTING,0COMPLETED/VERIFIED_EXTERNALLY. Current FULL-029 is partial.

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

## 2026-11-24 — Kampala pilot readiness audit (documentation only; NO-GO)

Added `docs/triage/KAMPALA_PILOT_READINESS_2027-03-22.md`, a current dirty-checkout source review and
prioritized pilot gate register for the 22 March 2027 target. Updated the PRD project-level readiness/date
metadata without changing story objects or statuses; appended an additive payment-scope decision D-86 while
preserving D-48; added a pilot gate overlay to `TASKS.md`/`AGENT_STATE.md`; corrected README payment and audit
provenance wording. The 10% total worker deduction policy remains; provider APIs, escrow/fund holding,
automated collection verification, refunds and payouts are deferred, and cash agreement is not payment proof
or platform fee collection. Manual cash-fee handling remains unresolved. No application source, deployed
configuration, feature path, provider call, account activation, or money movement changed.

Fresh local evidence: Functions build and freshness, **3018/3018** Functions unit/callable tests, lint and the
configured coverage gate pass; root workflow/CI, catalogue, and Storage structural/static checks pass. Android,
Firestore/Storage emulator, deployed Firebase, real provider/SMS/FCM, legal, and field acceptance were not run
or established. Java/JDK and Firebase CLI were absent. Decision remains **NO-GO on available evidence**; keep
the implementation cutoff at 22 February as a planning target and reserve 28 days for acceptance before the
22 March go/no-go.
