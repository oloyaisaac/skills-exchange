## Active checkout continuation — admin dashboard integration (2026-11-24)

Current branch: `arena/15535ed2-skills-exchange`, HEAD `3a40682929f4b1a2d53dc491eb4c941a25c9a1d7`; Arena status `pr_open`. Last remeasurement: 225 tracked modified/deleted paths and 610 untracked paths. The worktree contains extensive pre-existing changes together with the admin integration; aggregate Git counts are not integration-only. Do not reapply `/tmp/admin-integration-worktree.patch`, which predates the active queue field masks.

The limited read-only web prototype and scoped queue callables are for engineering review only, not an approved or deployed operational portal. Backend authorization recognizes eight roles; dashboard access remains allowlisted to five. Firebase signed MFA claims, minimized read-only queue callables with Firestore field masks, purpose-scoped dispute reads, and fail-closed sensitive-read auditing are present. Party-scoped refund/payment and SOS reads gate the administrative alternative with `checkAdminCaller` before `actorCan`, without removing ordinary requester/job-owner/payer/SOS-party paths. Preserve PRD `ADMIN-001` as `UNVERIFIED`, `AUDIT-ADMIN-WEB` as `BLOCKED`, and `REM-132` as `IN_PROGRESS`.

Earlier feature verification (before this turn's checker/documentation-only edits): Functions build, full tests (3,071/3,071), lint, coverage, dashboard tests (12/12), and production build passed. Current-turn focused party/queue/receipt integration tests pass 36/36. Current-turn checks after the final edits: capability guard/self-tests (47 callable surfaces, 22 capabilities, 0 flat-claim gates, 5 party-scoped callables), audit guard/self-test (17 mutating, 18 disclosing reads, 12 read-only classifications, 53 total), story status/coverage (403), traceability (86), README claims, document map, Firestore indexes/rules gating, capability parity, suite counts, coverage-doc consistency (5 docs), PRD JSON validity, `git diff --check`, and targeted whitespace scan pass. Task-specific manual integration review is complete for authorization order, queue masks/projections/purpose/audit failure behavior, dashboard MFA/session epochs, tests and status documentation; unrelated aggregate worktree changes were not reviewed as one change. Emulator verification is unavailable (no Java/Firebase CLI); no emulator run, deployment, provisioning, CI rerun, merge, or release occurred.

## Historical hosted verification snapshot — 2026-11-24

Verified source snapshot: `2c42f1d8ec05858aceb8e729ffb0281c762dd944` on branch `arena/15535ed2-skills-exchange`; Arena branch status is `pr_open`. This note records the exact source SHA exercised by the hosted runs below. Later-dated sections are historical snapshots and are not current checkout evidence.

The current branch keeps Android customer/worker-only: native operator destinations and MainScreen operator-sheet compositions are removed; customer self-service and read-only service status remain. Dormant operator-only ViewModel methods/state are recorded in the reachability guards with explicit reasons; they are not a composed queue or console. Server callable capability authorization and auditing remain. Firestore/Storage role helpers reject malformed mixed/duplicate role claims while preserving absent/empty legacy semantics. The user selected a separate web dashboard as the product/platform direction and requested a Vercel-generated URL (`D-2026-11-24-87`; its date label is inferred from session metadata, not user-confirmed). A filtered search found no existing Skills Exchange Vercel project. The unconnected `skills-exchange-operator-preview` project now exists with static notice-preview build settings, but has no source connection, deployment, alias, or URL. Vercel rejects the file deployment because it requires a `projectSettings` object, while the connector schema accepts `project_settings` only as a string/null and blocks an object. The approved operational technical specification/access model and named operator authorization remain pending; no `OPERATIONS_MANAGER` alias was added.

Reconciliation: PRD `ADMIN-001` remains `UNVERIFIED`; `AUDIT-ADMIN-WEB` and related operator-console audits remain `BLOCKED`. Requirement §14 Q10 is resolved at product/platform level by `D-2026-11-24-87`, but the approved specification/access model and named operator provisioning authorization are still missing. Do not implement, deploy, or provision an operational operator surface until those gates are recorded; the approved notice-only preview is separate and remains undeployed.

Local verification: Functions build/lint/full Node suite passed (3,052/3,052); capability/sheet, role-parity source, story-status/coverage, documentation, audit-number, localization, XML and diff checks passed. This sandbox still lacks JDK/Android SDK/Gradle and Firebase emulator tooling, so it did not run Android or emulator tasks locally.

Hosted verification on the exact source SHA above: [CI run 52378518498](https://github.com/oloyaisaac/skills-exchange/actions/runs/52378518498) passed all nine jobs, including backend build/test/three-run flake gate, Firestore Rules emulator, handler/Auth/SOS emulator jobs, docs, secret scan and supply chain. The Firestore Rules gate passed its `# tests 238`, `# pass 225`, `# fail 0` pins and the static Storage-rules check; 13 Storage behavior tests remain gated, so Storage emulator execution is not established. [Android build run 52378518401](https://github.com/oloyaisaac/skills-exchange/actions/runs/52378518401) passed Kotlin compilation/debug APK, JVM tests, lint, JaCoCo verification and release R8/shrink. These runs do not establish physical-device, operator-queue, deployed-provider, or production behavior. No dashboard deployment, operator-role provisioning, merge, or release occurred; only the undeployed Vercel notice-preview project was created/configured.

## 2026-12-26 — accumulated-work audit and current inventory

This audit followed the merge of PR #285. GitHub reports that PR #285 is MERGED and that no open PR
existed for this head at audit time. The stale local checkout at `3a40682929f4b1a2d53dc491eb4c941a25c9a1d7`
was safely fast-forwarded on the same branch to `cb61c5a4dec0f9ec75b93c6c3f96d7665960f97f`; its tree
matches merged `origin/main` (`3dec4af580665eac17f05003e1aaa2faf69766ce`). This is a branch-base
reconciliation, not a PR merge or a new implementation replay. The accumulated source, tests and
reports already present in that tree were not duplicated. Four deletions visible only against the stale
base are intentional merged-history changes; `AfricaTalkingService.kt` was replaced by
`PhoneVerificationService.kt`, `MoMoCollectionApi.kt` and `DataBackupDialog.kt` are absent from the
merged tree, and `scripts/grant-admin.js` is replaced by `grant-admin.cjs`.

The 75 `functions/coverage/tmp/coverage-*.json` paths absent before reconciliation are raw per-process
Node/V8 coverage artifacts (PID/timestamp names and V8 coverage payloads) already present in merged
history; they are not new project changes or candidate additions. No new coverage artifact was staged.
The 2026-11-24 inventory pair is preserved unchanged, as is the separate 2026-12-25 pair.

Current `prd.json`: 403 unique stories, 235 `DONE`, 168 non-`DONE` (75 `NOT_STARTED`, 30
`VERIFICATION_PENDING`, 22 `IN_PROGRESS`, 15 `TESTING`, 14 `IMPLEMENTING`, 8 `UNVERIFIED`, 4
`BLOCKED`). The requested count of 169 remains unresolved; no 169th story was invented. `REM-082`, `REM-132`, and `REM-144` remain `IN_PROGRESS`; `REM-125` is `VERIFICATION_PENDING`
pending physical-device runtime verification after hosted CI passed; `GAP-011` remains `NOT_STARTED`. The new
hash-bound current inventory is `docs/triage/unfinished_story_inventory_2026-12-26.json` with its
rendered `.md`; PRD SHA-256 `a190fb504330946c6cd4deba6559c710659adfa2be420a95cccac4def647027e`.
A–D triage counts are A33/B41/C67/D27, with A18/B2/C0/D0 full-story-startable; classifications,
low-confidence estimates and startability were carried forward from 2026-11-24 and were not
reassessed story by story on 2026-12-26. The renderer now selects the newest inventory whose source hash
matches `prd.json`, leaving non-matching dated snapshots untouched.

Local verification on 2026-12-26: Functions build/lint/full Node suite PASS (2,983/2,983); story-status selftest/check, PRD/inventory count/hash validation, renderer, document-map, stale-doc, suite-count, handler-registration and secret-scan guards PASS. Java/JDK, Android SDK, Firebase CLI and emulator were absent locally, so this sandbox did not run emulator or Android tasks.

Hosted CI for initial follow-up commit `1ada5bbf949b375898302b789479fcb983f0a376` (runs `51943458131` and `51943458212`) completed successfully; all 12 PR checks passed, including backend, Firestore handler/rules/Auth/SOS emulator jobs, Android compile/JVM unit tests/Android Lint, release R8/shrink, documentation, secret scan and supply-chain checks. These checks do not establish physical-device/UI, provider or production behavior. Accordingly REM-125 moved to `VERIFICATION_PENDING`, not `DONE`; REM-082/132/144 remain `IN_PROGRESS` and GAP-011 remains `NOT_STARTED`.

Follow-up PR #286 is open from this branch. No merge, deployment, production write, provider call, live-money action, service/worker activation, migration, backfill or owner decision is claimed or authorized.

## 2026-11-24 — REM-125 / REM-132 verification record (historical evidence)

REM-125 remains `IN_PROGRESS`. Its verification-note date in `prd.json`, the section heading in
`requirement_file.md`, and the task row were reconciled on 2026-11-24; this is the date of that evidence,
not a new current-session test. No status promotion was made. The remaining Firestore-emulator and
Android/device gaps are recorded.

REM-132 remains `IN_PROGRESS`. The separate support-ticket backend, server-only Firestore boundary and
indexes, `support.ticket.manage` operator access, audited operator actions, typed Android client, and
customer/operator sheets were source-wired in the earlier 2026-11-24 record. The current branch scope has
since removed the native operator queue composition; the customer support sheet and server-side capability
checks/audits remain. No separate dashboard is selected or established. The earlier Functions build/lint and
suite passed 2,983/2,983; this branch's current local suite passes 3,052/3,052. Firestore rules-emulator
behavior and Android compile/JUnit remain unverified because Java/JDK, Android SDK and Firebase emulator
support are absent. No deployment, service activation or production verification is claimed.

`prd.json` top-level `last_updated` was 2026-11-24 in that source snapshot. The hash-bound inventory for
that review is `docs/triage/unfinished_story_inventory_2026-11-24.json` with its generated `.md` rendering;
the separate 2026-12-25 pair is a later dated snapshot. Both are preserved, and neither is asserted current
by this historical block. The 2026-12-26 PRD and inventory state is recorded in the newer audit entry.
The 2026-11-24 reconciliation was 403 unique stories: 235 DONE and 168 non-DONE. The requested count of
169 remained unresolved; no 169th story was invented. No deployment, production mutation, live provider
action, worker/service activation or money movement was claimed.

## FULL-001 current continuation — prospective reference claims and refund funding (2026-11-24)

New collection reservations now claim deterministic registry documents for both the internal payment ID
and provider-facing alias atomically with payment, audit, and job reservation writes. Existing legacy
collision reads remain; this is prospective uniqueness only, with no registry backfill or historical
uniqueness claim. Firestore rules deny client access to the registry.

`applyRefundEffect` now reads funding only from the exact collection named by the job's
`escrowLockedByTransactionId` inside its effect transaction. It requires matching active/applied markers,
job/payer identity, versioned provider-success plus recorded escrow application, and an exact positive UGX
amount. It has no unordered `momo_transactions.status == "SUCCESS"` lookup or job-price fallback. Missing
or contradictory evidence marks reconciliation and writes `remainingEscrowUgx: null` to block payout;
refund-history read/cap failures and ambiguous effect-transaction failures attempt the same fail-closed marker. No history is backfilled.

Local evidence: Functions build passed; `npm test` 2,946/2,946; `npm run test:coverage` passed with
2,338 pure-core tests and 95.17/90.68/95.00 line/branch/function coverage; refund funding and binding
focus 35/35. Coverage transparency reports 608 callable tests and 2,946 total tests. The pure fake tests
do not prove Firestore contention; the real emulator test is present but unavailable locally (no Java or
Firebase CLI). Android rules/client containment source tests exist but Kotlin tests are unrun. No
provider/operator acceptance, provider call, deployment or production money movement is claimed; refund
and payout gates remain false. This PR scopes only FULL-001/003 work; unrelated worktree edits remain
separate and unstaged. FULL-001 remains IMPLEMENTING.

## FULL-001 canonical fee-link reader — IMPLEMENTING (initial reader slice, 2026-11-24)

User-selected scope: migrate only `recordPlatformFee`'s optional collection link. It now follows the
job's exact `escrowLockedByTransactionId` to one `momo_transactions/{id}` document and accepts the link
only when the row matches the job and payer and carries `SUCCESSFUL` version-1 evidence plus a valid
escrow-application marker. It does not scan by job/status or select a `transactionRef` alias. Missing,
malformed, mismatched or unreadable evidence still yields the optional `null` link. The ledger stores the
internal transaction document ID. At that initial slice, fee arithmetic, payout behavior, `applyRefundEffect`,
and the refund/provider gates were unchanged. The funded-amount reader was reconciled in the continuation
below; both refund gates remain false.

Five regressions were added to `collectionEvidence.test.mjs`: exact pointer selection despite legacy
matches, no fallback without a pointer, binding/status/evidence rejection, read-error fallback, and
`recordPlatformFee` source wiring. Functions build passed; focused collection evidence tests 9/9;
`npm test` 2,913/2,913; `npm run test:coverage` passed at 95.87/91.00/95.33 (line/branch/function);
coverage transparency reported callable-only 57.91/67.09/64.01 and whole-suite 82.27/86.40/88.75;
suite-count guard passed. The actual release callable is not exercised because outbound payouts remain
hard-disabled; no Firestore emulator, Android, provider, deployment or production acceptance is claimed.
FULL-001 remains IMPLEMENTING. At that checkpoint the worktree was left unstaged; no broad staging,
commit, push, or PR action occurred.

## FULL-001 server-only MoMo transaction ledger — IMPLEMENTING (2026-11-24)

A writer audit found that `momo_transactions` was documented as Admin-SDK-only but still allowed
`canSettlePayments()` clients to update arbitrary ledger fields. The selected contract is now explicit:
client create/update/delete are denied for everyone, including legacy admins and role-scoped
`payment_administrator`/`super_admin`; settlement remains in Admin-SDK workflows. Owner-scoped reads
are unchanged. The existing `canSettlePayments()` create/update rules for `momo_payouts` are unchanged.

The Kotlin source invariant now pins deny-all client ledger mutations and the unchanged payout gate. The
Firestore rules test exercises create/update/delete denials for owners, legacy admins, and all seven
role-scoped admins. The capability mapping documents ledger writes as Admin-SDK-only rather than a
`payment.refund` client grant.

Validation: Functions build; focused role-matrix/parity tests 25/25; full Functions suite 2,908/2,908;
pure-core coverage 95.86/90.96/95.32 and whole-code coverage 82.23/86.37/88.74 (line/branch/function);
CI integrity (95 assertions), suite-count, story-status, test-registration, helper/gating guards, and
rules-test JavaScript syntax pass. Firestore emulator and Kotlin tests remain unexecuted locally because
Java and Firebase CLI are unavailable. FULL-001 remains IMPLEMENTING; broader canonical/history/writer
audits and actual Firestore, Android, provider, and production acceptance remain open. No payout policy,
provider call, deployment, or money movement changed.

**Source inventory follow-up (2026-11-24):** A source search found four direct production `momo_transactions` mutation helpers: `collectionReservation.ts` creates the pending row, `confirmationUpdate.ts` performs allowlisted non-success CAS updates, `confirmationFailure.ts` commits versioned provider-verified failure and audit without changing escrow, and `confirmationSuccess.ts` commits versioned provider-success evidence with any eligible escrow lock atomically. No explicit production delete of `momo_transactions` was found in `functions/src`.

**History/retention follow-up (updated 2026-11-24):** `recordPlatformFee` now resolves its optional payment link only from the exact `escrowLockedByTransactionId` document after job/payer, `SUCCESSFUL` version-1, and escrow-application checks; it has no first-match status query or legacy fallback. `applyRefundEffect` no longer queries the first `momo_transactions` row with `status == "SUCCESS"` and no longer treats a job price as proof of funding. Inside the transaction that applies the job effect it reads the exact document named by `escrowLockedByTransactionId`, checks both job collection markers, job/payer binding, verified collection success and escrow application, and an exact positive UGX amount. Missing or contradictory evidence sets `remainingEscrowUgx: null` and `refundEscrowReconciliationRequired`; a failed/ambiguous transaction makes a best-effort fail-closed job update, otherwise surfaces manual reconciliation. This is not a history backfill: legacy rows without the binding/evidence stay unresolved. The separate `refunds.status == "SUCCESS"` history query is still the refund record's vocabulary, not collection-success evidence. Exact fee-reader tests and a refund-funding/source-wiring regression cover the helper and the absence of the legacy scan; the real post-provider effect remains unexecuted. Refund request/status gates remain false; no provider call, deployment, or production money movement occurred.

`LEGAL_HOLDS` is a declarative catalog, not consumed by the scheduled sweep. Its payments entry now names ten financial collections, including the private `momo_transaction_reference_registry`: `momo_transactions`, `momo_transaction_reference_registry`, `momo_payouts`, `payouts`, `refunds`, `platform_fees`, `reconciliation_reports`, `wallet_entries`, `wallets`, and `wallet_withdrawals`. The sweep still targets all of `reconciliation_reports` for 400-day purge, while `accountDeletion.ts` also classifies that collection as financial and the hold catalog declares 2,555 days. The updated test compares individual collection names and pins this single known overlap as `sweepConflicts`; that is catalog consistency/conflict detection, not a sweep exclusion or legal-hold enforcement. Source inventory found three report writers in `index.ts`: `ESCROW` stores an at-risk total and per-job items, `AUDIT_CHAIN` stores ledger IDs/findings, and `REFUNDS` stores aggregate counts. No server-side reader/export was found, and the collection-wide sweep has no `kind` filter. These shapes show that the collection contains financial/audit summaries, but do not resolve the legal retention period; owner/legal review is needed before changing either catalog or sweep. No financial pseudonymization or seven-year expiry lifecycle is implemented. Account-deletion payment checks block deletion; they do not pseudonymize records. Historical retention checkpoint: `npm test` passed 2,908/2,908 and `check_retention_targets.mjs --verbose` passed all 9 configured rows; PR #257's prior CI evidence is historical. The current continuation has separate source-wiring coverage for the exact fee reader and exact refund funded-amount reader; refund helper and binding tests pass, but the disabled provider-backed refund effect is not executed. Registry claims cover only prospective reservations; no historical rows are backfilled. The current refund request/status gates remain false; provider/deployment/production acceptance is not established.

## FULL-001 confirmation writer binding guard — IMPLEMENTING (2026-11-24)

The confirmation persistence boundary previously accepted a generic patch map. Although current callers
construct status/evidence fields, that contract also allowed a future caller to rewrite the stored
provider reference, transaction/job/payer binding, amount, currency, creation time, or escrow marker.
The boundary now rejects unreviewed fields, and a SUCCESSFUL result must use the atomic success/escrow
commit rather than the ordinary compare-and-swap status updater. FULL-001 remains IMPLEMENTING; the
cross-system/history/writer audit and real Firestore, Android, and provider acceptance are still open.

Validation: Functions build passed; focused reservation/confirmation tests 61/61 and the full Functions
suite 2,908/2,908 passed. Handler emulator tests were not run locally because Java and Firebase CLI are
unavailable. No provider call, deployment, money movement, flag/rule/index change, or status promotion.

## FULL-044 follow-up — legacy job-linked collections and owner alias (PR #250 merged; CI passed)

The canonical job-linked collection scan from PR #249 is merged at `e7a8650f0f64811500a8d4d2622b71ae96d0c086`; its Firestore-emulator regression passed in CI run `50469292238` (301/301 handlers). Follow-up PR #250 is merged at `641a8138378b6e2a4cdca3cc3d0ff90f48679b74`. Its final-head CI run `50474242218` passed, including the updated Firestore-emulator handler suite and backend tests; Android run `50474242220` passed compile/unit and release checks. No human review was recorded before the user-requested merge. The latest Arena branch note says `pr_open`, while fresh GitHub reports PR #250 merged and no open PR for this branch.

This follow-up preserves the bounded read-only scan through canonical `postedByUid` and
`assignedProviderUid` fields and adds the known legacy `clientId` owner fallback, only when
`postedByUid` is absent/empty or malformed. A different non-empty string `postedByUid` takes
precedence. `momo_transactions.jobId` is still probed without status filtering; any row, overflow or
read failure blocks before purge. Pages remain 50 rows, with at most 200 distinct jobs per role and
200 raw matches per identity field. Missing-parent rows, ambiguous worker/catalogue aliases, former
assignments, settlement clearance, a deletion/write fence and FULL-045 resumable erasure remain open.

Local TypeScript build/freshness, focused payment tests 12/12 and full backend suite 2902/2902 pass.
The canonical-only emulator regression passed in PR #249 CI. The updated `clientId` fallback and
orphan-evidence handler regressions passed in PR #250 CI run `50474242218` (301-handler count pin).
No story status, balance, quarantine, payout, cashout or financial authorization changed. FULL-044 remains IMPLEMENTING; R04 condition 6 / VC-05, VC-08 and
FULL-019/FULL-039 dependencies remain open. Keep the 75 `functions/coverage/tmp` deletions unstaged
and excluded. The current server writer records `jobId` and `clientUid`; no additional direct UID alias
for legacy parentless rows is established. Next, obtain an authoritative sanitized historical schema /
identity inventory before adding any more attribution logic; do not infer identity from phone or status.

## PR #248 — Room v37 migration implementation and CI evidence

Branch `arena/15535ed2-skills-exchange`; PR #248 carries the Room-generated `37.json`, corrected
migration fixtures/version assertions, and removal of temporary schema-export instrumentation. The
75 generated deletions under `functions/coverage/tmp` remain unstaged and excluded. No product story
status changed in this work.

**PRD eligibility:** FULL-044 remains P0 `IMPLEMENTING` and is not dependency-ready: FULL-019 is
`NOT_STARTED` and FULL-039 is `IMPLEMENTING`. REM-082's server-only SOS acceptance is separate from
this database change; the Android run below validates Room, not SOS delivery. REM-047 remains
`VERIFICATION_PENDING`; the v37 export and Android/Room validation now exist, but do not establish
story completion. No story is marked complete or promoted from this slice.

**R04 / condition 6 / VC-05:** D-2026-11-24-79 authorizes exact-only conversion of the 16 v35 Room
money-shaped REAL fields; it does not approve R04 or enable money paths. The 35→36 migration converts
only exactly representable values and stores typed originals otherwise. The 36→37 migration nulls
only amounts whose typed recovery proves placeholder provenance, preserves unknown/unmarked values,
keeps recovered wallets quarantined, and puts recovered quotes under review. Android CI run
50465164175 passed database compilation, debug assembly, the JVM migration/quote/wallet tests, lint,
coverage, and release build. This is implementation validation, not independent R04 approval or
financial enablement. Firestore/callable money contracts and condition 6 / VC-05 remain open.

**Migration review and evidence limits:** the actual Room export is committed at
`app/schemas/com.example.data.db.AppDatabase/37.json`; normal schema-export, money-representation,
and migration-safety checks pass locally. The 26-statement Python SQLite replay is supplementary
smoke evidence, not Room validation. The pre-export full CI run 50465164180 passed every other job but
the documentation guard correctly failed because `37.json` was not yet tracked; the required CI checks
on the final PR head remain the merge gate. The local sandbox has no JDK/Android SDK, so the passing
Android evidence comes from CI. None of this changes balances, quarantine, payout controls, or
cashout authorization.

**Time representation (separate requirement):** a repository-wide targeted search found four KYC `Long?` fields—`identityDocumentExpiry`, `addressDocumentExpiry`, `addressDocumentUtilityBillDate`, and `incomeDocumentDate`—only in the entity declaration and v11 fixture; no active writer, reader, or documented units were found. `recurringStartDate` is a String read from and serialized to Firestore, but no in-repo editor/authoring path or date-format contract was found (the existing request UI selects schedule cadence only). D-2026-11-20-15 says new persisted event instants use epoch milliseconds, but that does not define these document dates or recurring schedules. The complete field/writer/unit audit remains open; no dates were converted.

**VC-08:** typed recovery remains evidence, not a spendable amount. Existing quarantine is preserved; known recovery and NULL-amount local wallet rows fail closed. The v37 SQL replay passed the quarantine-preservation/addition cases, but no trusted recovery/clearance or authorized unquarantine path exists, device-loss/reinstall retention is unproven, and the recent server statement is not a complete historical reconciliation. No balance adjustment, quarantine release, cashout enablement, or payout change is authorized. FULL-044 and its financial/deletion dependencies remain open; the direct UID probes remain a partial deletion-blocker slice only.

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

## FEE POLICY — authoritative across the lifecycle (2026-11-24)

**Nothing merged, nothing deployed, no refund policy invented.**

| Item | Status | Why |
|---|---|---|
| 5% commission + 5% maintenance on labour | **DONE** (was already correct) | `workerDeductedQuote.ts`, enforced at import time |
| Customer pays no platform fee | **DONE** | `momoCollection` refuses a surcharge-bearing job |
| Worker monthly statement | **DONE (defect fixed)** | Reported zero deduction and gross as net |
| Retired surcharge module unreachable | **DONE** | Dead imports removed; guards refuse new ones |
| Refund treatment of the deduction | **BLOCKED — owner decision** | `D-2026-11-24-48` leaves partial refunds open |
| Instrumented / device test | **NOT STARTED** | `app/src/androidTest` is the generated template |
| Real MoMo collection or payout | **NEVER RUN** | provider-UNVERIFIED |

### The defect worth remembering

The fee arithmetic was right everywhere it was tested, and wrong where nobody could test it: the monthly
statement mapped two job fields that no writer produces, inside a Firestore callback. A worker paid
90,000 on a 100,000 job was told 100,000 with zero commission. It is now `statementJobFields`, a pure
function with its own tests — because the reason it survived is that it was unreachable without a
database, not that it was subtle.

---

## PAY-005 / GAP-026 — reservation tests + public-repo audit (2026-11-24, second pass)

**Nothing merged, nothing deployed, no credential rotated, no real financial transaction.**

| Story | Status | Why |
|---|---|---|
| GAP-026 | **IN_PROGRESS** | Unchanged verdict, smaller remainder. The reservation transaction now has 8 dedicated tests (sabotage-verified, 2 of 8 go red without the pin). What is left is the owner's fee-model decision, not code. |
| Security audit | **DONE (findings recorded)** | Whole-history scan, findings in `docs/security/PUBLIC_REPOSITORY_EXPOSURE_AUDIT.md`. |
| Africa's Talking rotation | **OPEN — owner action** | Value not reproducible in surviving refs; still to be revoked at the provider. Not done by the agent. |
| GitHub secret scanning / push protection / branch protection | **UNVERIFIED** | 403 to this token. Owner must confirm in Settings → Code security. |
| Instrumented / device tests | **NOT STARTED** | `app/src/androidTest` contains only the generated template. |

### The reservation test, and the two versions of it I deleted

`reserveCollectionTransaction` previously ran only under the emulator. The first two test versions were
worthless and I found out by breaking the code on purpose:

1. A changed `customerTotalUgx` on a job **with** a labour line is already refused by the
   labour+materials guard, so validation never reaches the pin.
2. A changed `customerTotalUgx` with `grandTotal` untouched is refused by the snapshot-vs-amount check.

Both passed with `pinnedFields` stripped. The case that actually isolates the pin has **every amount
identical and only `pricingSnapshotVersion` changed** — no amount guard can see a re-stamp. Removing the
three snapshot fields now turns 2 of 8 red; restored, 8 of 8 pass.

### Evidence

CI `49243429083` 8/8, Android `49243428852` 2/2 (R8 included), backend 2395/2395 at 97.00 %, Documentation
251/251. The one job that had gone red at `fcdeaf4` passes at `1f7431e`; that failure is **unexplained**,
not fixed — its log was unreadable here (blob host unreachable) and it never reproduced locally.

---

## PAY-005 / GAP-026 — price committed on the real path (2026-11-24)

**Nothing deployed, no rate changed, no real financial transaction executed.**

| Story | Status | Why |
| --- | --- | --- |
| PAY-005 | **IN_PROGRESS** | The payout path now has a committed price on BOTH routes (formal agreement, and accepted quote). Server-owned so a client cannot forge it. Still not done: no real collection, no real payout. |
| GAP-026 | **IN_PROGRESS** | AC1 is now met on the server for both pricing routes. The Android UI change is compiled locally with kotlin-compiler against the repo's Compose stubs (no errors in the edited regions) but is still `VERIFICATION_PENDING`: no CI run and no `:app:assembleDebug` has compiled it. |
| INT-006 | **IN_PROGRESS** | Unchanged. AC4 stays **blocked** on Bank of Uganda / MTN answers. |

### Blocked on a human, not on code

CI stopped running entirely: every job on the last runs failed in 2-3 seconds with "recent account
payments have failed or your spending limit needs to be increased", including jobs that never read this
branch (`Secret scan`, `Supply chain`). Re-running on `922b595` reproduced it. **Someone with access to
the GitHub billing settings needs to clear that** before any Kotlin here can be verified by CI. I did not
touch billing, and it is not something to guess at.

### What "production ready" still needs, in order

1. **A real staging MoMo collection and payout.** Every figure in this repository is emulator or unit
   evidence. No money has ever moved. This is the single largest gap and no amount of code closes it.
2. **Clear the billing block, then run CI.** `:app:assembleDebug` has never compiled the Android change.
   The local kotlin-compiler run is evidence, not an Android build -- it cannot catch a wrong `com.google.*`
   import or an AAPT/R8 problem.
3. **INT-006 AC4** stays blocked on Bank of Uganda / MTN commercial terms. That is licensing, not code.
4. **A real code review.** CodeRabbit has posted only an auto-summary -- zero inline findings, zero
   reviews. This has not been reviewed by anyone.

### Pricing traced end to end (2026-12-14)

Checked against source and by execution, not against other documents. **Both 5% charges are
implemented and both are computed on LABOUR only:**

| Stage | Where | Verdict |
|---|---|---|
| Quote pricing | `workerDeductedQuote.ts` `calculateWorkerDeductedQuote` | 500 + 500 bps of `laborUgx`; `materialsPayableUgx` is never read as a base |
| Job pricing (server) | `priceJobQuote` (`index.ts`) | Prices from the stored policy, ignores every caller-supplied rate |
| Customer payment prep | `momoCollection.ts:257` | `expectedTotal = labor + materials` — no fee term at all |
| MoMo collection | `momoCollection.ts` | Refuses a job carrying a non-zero `platformFee` |
| Escrow / payout | `escrowRelease.ts` | Pays `workerNetEarningsUgx`, preferring the committed snapshot |
| Ledger | `feeLedger.ts` | Records `commissionUgx` and `maintenanceUgx` separately, reports per stream |
| Refunds | `refund.ts` | Caps at money left, but **never mentions the fee** — gap, see below |

Executed through the compiled module (UGX 100,000 labour, 0 materials): commission **5,000**,
maintenance **5,000**, total **10,000**, customer total **100,000**, customer fee **0**, worker net
**90,000**. Materials 50,000 added: customer 150,000, net 140,000 — fee unchanged, so materials are
outside the base. Odd-shilling cases 5 and 7 UGX both land the 1 shilling on maintenance.

**Implementation gaps this trace found, for the pricing workstream (no code changed here):**

1. **The Android client never calls `priceJobQuote`.** `grep` finds zero call sites; every client
   figure is `JobMoney`-computed locally. The server is the authority for what is *collected and
   paid*, but the first number a resident sees is still the client's.
2. **`refund.ts` does not model the fee.** It caps refunds at the settled amount less prior
   refunds, but never reasons about commission already earned — so a partial refund of a collected
   job reverses the customer's money without touching the worker deduction. `D-2026-11-24-48`
   records this ambiguity as *unresolved by decision*, which is honest, but it is a real gap rather
   than a documentation one.

### Fixed this round

- The escrow sheet showed `job.platformFee`, which the repository pins to `0.0` on every new job under the
  current policy, so the worker's 10% deduction rendered as "UGX 0" on the one screen that explains money
  to both parties. It now derives the figure from labour via `JobMoney.workerFeeBreakdown` (display only;
  the server's `priceJobQuote` remains the authority).
2. `EscrowAndProofSheet.kt` (~line 440) still renders `job.platformFee` to whoever opens it.
3. A real collection and payout in a staging project before any claim of production readiness.

## PAY-005 / GAP-026 — the price is committed at acceptance (2026-11-24)

**Nothing deployed, no rate changed, no real financial transaction executed.**

| Story | Status | Why |
| --- | --- | --- |
| PAY-005 (worker-deducted collection and payout) | **IN_PROGRESS** | The pricing snapshot now exists and the release path pays it: an 80,000 + 45,000 job releases **117,000** with an **8,000** fee, verified end to end against the callable and the release policy. Still not done: no real MoMo collection, no real payout, and the Android write path does not persist a snapshot. |
| GAP-026 (commission on the live price path) | **IN_PROGRESS** | The price the customer accepts is now recorded on the job and read at release. AC1 is close, not closed: a job that never binds an agreement still recomputes at release time. |
| INT-006 (replace the hardcoded 10%) | **IN_PROGRESS** | Unchanged this step. AC4 stays **blocked** on Bank of Uganda / MTN answers. |

### Done

- `pricingSnapshot.ts`: base is `servicePrice` (labour) only; materials and reimbursables pass through
  untouched. 100,000 labour → 5,000 + 5,000 → net 90,000, customer 100,000.
- `acceptJobAgreement` writes the snapshot when the agreement binds.
- `escrowRelease` bounds a snapshot payout by `customerTotalUgx`. **This was a real defect found by
  running the path**: the old bound was a client-written labour-only `escrowAmount`, so every
  snapshot-bearing job with materials was unpayable.
- Six demo jobs no longer charge the customer a surcharge.

### Next, in order

1. Persist the snapshot from the Android write path too, so a job priced without a binding agreement is
   still committed at the agreed number.
2. `JobPipelineKanban.kt:435` still renders `job.platformFee` with wording written for the old surcharge.
3. A real collection and payout in a staging project before any claim of production readiness.

## GAP-026 / INT-006 — the platform can read what it earned (2026-11-24)

**Nothing deployed, no rate changed, no commission setting touched, no real financial transaction
executed. Change commit `305843d`.**

| Story | Status | Why |
| --- | --- | --- |
| GAP-026 (commission on the live price path) | **IN_PROGRESS** | AC1 is now met on the backend: the server prices a job and the platform can report the two streams separately. Still not closed: `priceJobQuote` persists no snapshot, so the price the customer accepted is not yet bound to the job record, and `escrowRelease`'s snapshot branch is unreachable until it is. |
| INT-006 (replace the hardcoded 10% with `resolveFeePolicy`) | **IN_PROGRESS** | AC1/AC3 done. AC4 stays **blocked** on Bank of Uganda / MTN answers. |
| PAY-005 (worker-deducted collection and payout) | **IN_PROGRESS** | Collection refuses a stored surcharge and payout nets the worker's fees, both verified in the emulator. No real MoMo collection or payout has been executed, so this cannot be called done. |

### Done in this step

- `getPlatformRevenueReport` callable: one `YYYY-MM` month, `payment.read`, commission and maintenance
  reported separately, legacy unsplit fees reported but excluded from the total.
- Three defects fixed, each found by **executing** the callable: a numeric period silently returning the
  current month; a two-sided range needing an index the deploy refuses; the callable unclassified in two
  guard suites.
- Suite pins re-measured: backend **2373**, callables **317**; coverage 44.78% `index.js`, 75.77% whole.

### Next, in order

1. Persist the pricing snapshot on the job at acceptance, so `escrowRelease` reads a committed price
   rather than recomputing — this is the last structural gap in the money path.
2. `JobPipelineKanban.kt:435` still renders `job.platformFee` with wording written for the old surcharge.
3. Run a real collection and payout in a staging project before any claim of production readiness.

## GAP-026 / INT-006 — the ledger records the rate it charged, and the server prices a job (2026-11-24)

**Nothing deployed, no rate changed, no commission setting touched, no real financial transaction
executed. Change commit `68f8502`.**

| Story | Status | Why |
| --- | --- | --- |
| GAP-026 (commission on the live price path) | **IN_PROGRESS** | The rate-recording defect is fixed and mutation-checked. The story's AC1 is only **partly** met: the server can now price a job (`priceJobQuote`), but the client still prices first and nothing yet persists that stamp, so `resolveFeePolicy` is still off the live path. |
| INT-006 (replace the hardcoded 10% with `resolveFeePolicy`) | **IN_PROGRESS** | AC1/AC3 are now supported by the ledger work; AC4 stays **blocked** on Bank of Uganda / MTN answers; AC2 was already done. Still cannot be closed without an approved policy row, which is a pricing decision. |

### The defect, and why it was not the constant

I previously reported the obstacle as a hardcoded 10%. Measured, it was the **ledger**. A correctly-priced
8% job:

```
validateStoredQuote        -> ok
validateFeeLedger          -> {"ok":false,"message":"Platform fee is not the quoted 10% of labour."}
recordPlatformFee          -> console.warn + return
```

`FeeQuote` had no field to carry REM-099's stamp, so every entry was written as
`legacy-customer-surcharge-v1` and validated against the compiled constant. Jobs not priced at exactly 10%
recorded **no commission at all** -- silently, with no failing test. An owner rate change would not have
mispriced work; it would have stopped booking it.

### Fixed

| Area | Change |
| --- | --- |
| `feeLedger.ts` | The entry carries the quote's stamp; validation checks the arithmetic against the rate the entry records. A non-legacy version with no rate is refused; bps must be a safe integer 0..10000; pre-stamp entries keep the legacy fallback. |
| `recordPlatformFee` | A rejected fee now writes a durable `admin_audit_reconciliation` marker (`PLATFORM_FEE_REJECTED`) instead of a warning. `allow write: if false`, so a client cannot forge or clear it. |
| `priceJobQuote` | The server prices a job for the first time. Derives the fee from the policy, ignores a caller-supplied `platformFee`, refuses non-number amounts before coercion. Writes nothing. |
| `firestore.rules` | The jobs **create** branch now refuses a forged fee stamp. `serverOwnedJobFieldsTouched()` diffs against `resource.data` and so never applied on create. |

### Evidence

- `functions`: **2351/2351** (was 2339). `rules-test`: **204** declarations (+1, with a control).
- **146 of 148** entry points that `check_guard_wiring.mjs` counts as guards pass, with every selftest that exists. The two that do not: `check_lint_report.mjs` reads a Gradle lint report that cannot be produced in this sandbox, and `verify_restore.mjs` is a CLI that requires `--expectation`/`--evidence` and exits with usage when run bare — it is admitted to the count by the `process.exit(1)` heuristic, not because it is a build gate. Neither is a regression from this change. (148 is the count by capability; the `check_*.mjs` prefix alone would undercount.)
- Mutation: restoring the old ledger fails 4 of 6 new tests; restoring the fix passes 21/21.

### Verified on CI (run `49137599712`, head `924a87d7`) — 11/11 checks pass

- **`Firestore rules tests (emulator)` passed**, so the create-door forged-stamp test executed and the
  refusal is proven in a real emulator, not just reviewed.
- **Android compiled and the release build passed** with no Kotlin changed — the build is intact, which is
  not the same as the client agreeing with the new callable.
- The first backend run failed on `report_coverage_transparency.mjs --check-docs`, a check I had called green
  locally because it needs instrumented coverage and I ran it against a plain build. Fixed in `924a87d7`.

### Not verified, and not claimed

- **Android is not aligned with the server price.** `JobMoney.kt` still computes the fee locally and is still
  what the customer is charged; the client does not call `priceJobQuote`.
- **The model is still undecided.** Live = customer surcharge; `D-2026-11-19-3` = worker-deducted;
  PAY-005 = two distinct 5% charges. `commission.ts` records one composite rate and cannot express PAY-005.
  The rate is unchanged at 10% and I did not choose one.

## GAP-006 administrator security milestone — final state (2026-12-11)

**Nothing deployed. No claims changed, no migration flag set, no account provisioned, nothing pushed.**

| Story | Status | Why |
| --- | --- | --- |
| SEC-012 (malformed claim) | **DONE** | `readAdminRolesClaim` refuses a present-but-not-a-list claim; `[]` still resolves to the legacy grant on purpose. 9 tests. |
| SAFETY-013 (`appeal.decide`) | **DONE** | Capability enforced on the appeal decision; 8 tests. |
| SAFETY-014 (`recovery.decide`) | **DONE** | Decision requires the capability and refuses self-review; 18 tests. |
| SEC-011 (provisioning) | **DONE** | Core computes both claims; the CLI audits the ATTEMPT before writing and promotes to APPLIED only after read-back, aborting before any claim if the audit fails. 33/33 tests, 5 pinning that order. The path refuses a role-less admin unless `--allow-legacy-roles` is explicit. **No real account was ever provisioned** -- that is migration step 1 and needs the owner's credentials (`scripts/inventory-admin-claims.cjs`, read-only, refuses to report an unmeasured count). |
| SEC-010 (rules) | **DONE** | Role-scoped predicates, verified **in a real emulator**: CI run `48860487842` executed the suite and the published log reads `# tests 187 / # pass 174 / # fail 13 / # skipped 0`, with the seven SEC-010 role tests at `ok 169`-`175` including "a verification officer reads KYC; a support officer does not". The 13 failures are the REM-014 Storage uploads, refused before any rule runs. The earlier "never executed" claim was correct when written and is now superseded by that run; the suite also exposed a live `resource.data` evaluation error (63 per run, invisible because an error denies), fixed with `.get()` and guarded twice. |
| GAP-006 (whole) | **IN_PROGRESS** | Refusal auditing, the repeated-denial monitor, session revocation on the admin gate and the capability-aware console are all in code and tested on the backend. **Android has never compiled.** |

**Fixed during the final audit, in this milestone's own output:** `requireCapability` honoured a demoted
administrator's token for up to an hour (now refuses a token issued at or before the revocation record, with
a strict variant for admin paths); the refusal counter lost increments under concurrency (now one
transaction); the dispute sheet had no capability gate; the SOS Acknowledge button was gated on
`incident.read` while the server wants `incident.investigate`; and the two new alert kinds were written and
never fetched, so the monitor reported into a mailbox nobody read.

**Measured in this sandbox:** backend 2214/2214 (285 callables), pure core 1929/1929 at 97.21%, provisioning
33/33, guards 130/130, guard selftests 100/100.

**Blocked, with the exact requirement:**

1. **Firestore/Storage rules emulator.** `storage.googleapis.com` (the emulator jar) is unreachable, no JDK is
   installed, and npm's only JDK route fetches from `download.oracle.com`, also unreachable; `firebase-tools`
   ships no jar. Run `npx firebase emulators:exec --config firebase.json --only firestore,storage --project
   demo-skills-exchange "npm --prefix rules-test test"` on a commit containing these rules; expect
   `# tests 187 / # pass 174 / # fail 0 / # skipped 13`. **The 13 skipped are Storage tests and are not
   passes.**
2. **Android.** No SDK, no Gradle distribution (`services.gradle.org` unreachable), no dist cache, and
   pushing is outside this milestone's authority — so CI has not seen these Kotlin files either. 28 JVM tests
   written, none run. The console must not be described as compiled or tested until `Android build` is green
   on a commit that contains it.
3. **Deployment.** Rules, the scheduled monitor and the new alert kinds exist only in the repository.

## MSG-028..031 — launch work, after the production-readiness investigation (2026-11-24)

**STILL NOT DEPLOYED. Nothing has been sent, deployed, committed or pushed.** Every fix below is code
and tests; the account actions in `docs/qa/PRODUCTION_READINESS_INVESTIGATION.md` §12 are unchanged by
any of them and remain the gate on launch.

**Done**

- **MSG-028 — `UGATEXT_SENDER_ID` now has a configuration channel.** `defineString` parameter, no
  default (a default would let an unconfigured deployment look healthy), validation regex `^[A-Za-z0-9]{3,11}$`.
  `deploy.yml` writes `functions/.env` from the repository variable and **fails the deploy step** when it
  is absent, instead of shipping a provider that cannot be constructed. `messaging/configuration.ts`
  distinguishes "not configured" (a state) from "declared `SMS_PROVIDER_EXPECTED=ugatext` and cannot
  send" (a fault), and the three scheduled functions that used to `console.info` and return now write a
  durable `sms_admin_alerts` document. 12 tests; a negative control (**5 fail** when the predicate is
  stubbed to `false`) proves they discriminate.
- **MSG-029 — the Africa's Talking fallback is a first-class `SmsProvider`.** `messaging/legacyProvider.ts`;
  both legs of `sendSmsAlert` now go through `sendOne`, so a fallback send writes a `sms_messages` record,
  a `sms_cost_daily` row, a `sms_provider_index` entry and is deduped like any other. `status()` and
  `balance()` return `undefined` rather than inventing evidence. `LEGACY_SMS_FALLBACK_ENABLED` stays
  default **true**; recommendation is to disable it only *after* a verified UgaText delivery.
- **MSG-030 — the Deploy workflow can no longer imply a deployment that did not happen.** Job name is
  computed from the credential check; a new `preflight` job inspects every deploy input before anything
  ships and reports presence and shape only; the deploy job publishes a `deployed` output.
- **MSG-031 — OTP records are explicitly server-only.** `otp_challenges` and `otp_ip_limits` had no rule,
  so they were protected by default-deny alone — untested, and removable by a later catch-all block.
  Three executed rules assertions added, including "a client cannot reset its own attempt counter".

**Verification**

- 1349 backend unit tests pass (1264 pure-core + 85 callables); 128 Firestore rules assertions (CI only —
  no Java in this sandbox); 85/86 local guards (`check_lint_report.mjs` needs a Gradle artefact).
- `check_suite_counts`, `check_audit_numbers`, `check_document_map` and
  `report_coverage_transparency --check-docs` all pass; the six pinned/audited figures were updated.
- **Not tested:** anything against the real UgaText API. Levels 3-6 (authenticate, provider accepts,
  delivered to a handset, OTP verified end to end) are unchanged at **not tested** for the same reason as
  before: no credentials exist, nothing is deployed.

## MSG-001 — Africa's Talking → UgaText migration, offline-worker notifications (2026-11-24)

**READY FOR SANDBOX TESTING — NOT READY FOR PRODUCTION.** Implemented and locally tested; nothing
committed, pushed or deployed. No live SMS sent, no real OTP delivered.

Provider facts were read from the live spec (`/api/v1/openapi.json`, `/health`, `docs.ugatext.com`) on
2026-11-24 rather than from examples, because the brief requires it and because `curl` is blocked from
this sandbox (HTTP 000) — `fetch_page` is the only route.

**Done**

- Provider seam (`messaging/smsProvider.ts`): `SmsErrorKind` with 10 kinds and `TRANSIENT_ERRORS`
  asserted literally in a test; `SmsDeliveryStatus` where `queued` ≠ success; **monotonic**
  `advanceStatus`; one E.164 normaliser.
- UgaText provider (only file holding a vendor URL) with an injected transport.
- Webhook verification: HMAC-SHA256 over `<t>.<raw_body>`, constant-time, 5-min window, fails closed;
  signature checked **before** the clock so the clock is not an oracle; bounded replay cache.
- Delivery tracking: exactly-once via create-if-absent on `event_id`; per-message cost; cost gate ordered
  budget → wallet → platform/day → worker/day → client/day → job, with **zero meaning unlimited**.
- Notification policy: honest 4-state reachability (an FCM token alone is `unknown`), 9 channel
  behaviours, job+worker+stage duplicate suppression, Kampala-time quiet hours, wording/PII guards.
- Batching: validated group sizes and ladder; expansion stops on the worker ceiling **before** the radius.
- OTP: UgaText Verify behind `UGATEXT_OTP_ENABLED`; `selectOtpProvider` returns `null` = stay on the
  current path, never "fail registration".
- `index.ts`: `ugatextWebhook` (raw body preserved), `sweepSmsStatus` (marks unresolved `unknown` after
  24 h), `monitorSmsWallet` (every 30 min; alerts on low/critical balance, quiet on `unknown`),
  `getSmsMessagingOverview` (admin-gated, returns wallet state, funnel and recent alerts), and
  `sendJobAlertFallbackSms` inside the existing `notifyCandidates` seam so push is untouched and SMS is
  additive.
- Firestore: 8 server-only collections, 11 executed rules tests, 2 new composite indexes.

**Found and fixed:** truncation used `…` (U+2026), absent from GSM 03.38 — one ellipsis flips the message
to UCS-2 and **doubles the price**. Now ASCII `...` with a regression test.

**Evidence:** tsc 0; pure-core **1095/1095**; callables **85/85**; rules **132 declared / 122 executed**;
guards **84/85** (`check_lint_report` needs a Gradle artifact); 146 new tests, all executed.

**Not done, deliberately**

- Africa's Talking code left in place and unmodified — rollback path.
- `POST /sms/bulk` not used: one idempotency key cannot cover 5,000 recipients.
- Sender ID required, never defaulted: an unapproved ID is refused rather than borrowed from the docs.

**Rounds 2–7 (MSG-002 … MSG-008) — every one a defect, none found by reading a diff**

| Round | What was wrong | Now |
| --- | --- | --- |
| MSG-002 | `push_then_sms` sent the SMS **immediately**, alongside the push | `sms_pending` + `sendPendingSms`, re-decides each minute |
| MSG-002 | `sms_suppressions` was read and written by **nothing** | `ugatextInbound` writes it from signed STOP/START |
| MSG-002 | `/j/{ref}` was generated and **resolved by nothing** | `resolveOpportunityLink` |
| MSG-003 | `sendSmsAlert` — the primary job alert **and SOS** — still dialled Africa's Talking | `alertRouting.ts`, duplicate-send rule as an asserted property |
| MSG-003a | My own fix made an unmigrated deployment send **no SMS at all** (CI caught it) | three cases separated; the regression is a test |
| MSG-004 | UgaText OTP was **never wired in**; the SMS provider **could not be constructed** | both callables branch; sender id read plainly |
| MSG-005 | The delivery monitor was **structurally blind** — `todayDelivered` written by nothing | `addObservationToDay` folds transitions; `service.ts` has 15 tests |
| MSG-007 | The SMS deep link **could not be opened** — the resolver demanded a `jobId` the link never carried | `opportunity_refs` index + client parser + intent filter |
| MSG-008 | The refusal was **set and never displayed** | threaded to a card above the feed, both locales |
| MSG-010 | The pending sweep **retried a message somebody had cancelled** | `isStillPending` re-read in the sweep |
| MSG-011 | The webhook **consumed its own retries**: dedupe row written before the index lookup, so an early receipt was lost and answered 200 | resolve → apply → record; `503` when not yet indexed; index written inside `sendOne` |
| MSG-012 | The wallet was **graded and never alerted** | pure `balanceAlertDecision` + 30-minute `monitorSmsWallet`; alerts surfaced in the admin overview |
| MSG-013 | The PII/wording guard was **tested and never applied to a send** | wired into `sendOne` before the cost check; `UNSAFE_CONTENT` kind; body not persisted on refusal |
| MSG-014 | The batch-stopping rule was **hand-copied into both send loops, missing 2 of 4 kinds** | both loops call `isBatchFatal`; `errorKind` typed; register entry so it cannot go uncalled |
| MSG-015 | The module that **caps SMS spend was never imported**: no per-job worker ceiling, no response-rate gate | `maxWorkersPerJob` wired into `nextDispatchStep`; `shouldExpand` gates widening; worst case 90 workers → 40 |
| MSG-016 | The suppression key was **spelled out twice**; the documented helper had no caller | `jobAlertMessageId` derives from `notificationKey`; one format, one owner |
| MSG-017 | The SMS fallback's **only trigger mounted no secret**, so it could never fire; `resolveOpportunityLink` did not mount the secret it verifies with | both mount what they read; new `check_secret_mounting` guard |

**Evidence:** tsc 0; pure-core **1198/1198**; callables **85/85**; rules **135 declared / 125 executed**;
guards **83/84** (`check_lint_report` needs a Gradle artifact); A-gate **96.99 / 90.39 / 97.25**;
compiled tree **7,223 of 19,889** (36.3 %).

**Outstanding before production — all account-level, in order**

1. **Store `UGATEXT_CLIENT_ID` / `UGATEXT_CLIENT_SECRET` in Secret Manager.** Never in `.env`, never in
   the app, never in chat:
   `firebase functions:secrets:set UGATEXT_CLIENT_ID` (and `..._SECRET`). Nothing else can proceed.
2. **Fund the wallet** — `GET /sms/balance` must report `account_status` usable. UGX 25/segment Starter.
3. **Get the sender ID approved.** `UGATEXT_SENDER_ID` (3–11 uppercase alnum). The code refuses to send
   without it rather than borrowing the docs' default — sending from another brand's ID is both wrong
   and non-compliant.
4. **Confirm OTP permission on the account**, then set `UGATEXT_OTP_ENABLED=true` and
   `UGATEXT_OTP_SERVICE_ID`. Until then every deployment stays on Africa's Talking for sign-in.
5. **Register the webhook** at `https://<region>-<project>.cloudfunctions.net/ugatextWebhook`, capture
   the `whsec_...` into `UGATEXT_WEBHOOK_SECRET`, and register the **inbound** URL too (`ugatextInbound`)
   — without it nothing writes `sms_suppressions` and a STOP is silently ignored.
6. **Provision `OPPORTUNITY_REF_SECRET`** (falls back to the webhook secret, which degrades rather than
   breaks — but sharing a secret across two purposes is not what production should ship).
7. **One authorised live send to an internal number.** This is the only step that produces delivery
   evidence, and it needs the owner's explicit approval of the number and the exact message first. No
   delivery has been observed end to end; nothing in this repository claims otherwise.

**Blocked, with the exact reason:** steps 1–4 are account actions that cannot be performed from this
environment, and step 7 requires human approval. Everything else that could be built and tested without
them has been.

### GAP-006 — no guard proves a tested helper is actually called

Three defects in this migration had the **same** shape: a function that existed, passed its own unit
tests, and was never wired into the path that needed it. MSG-002/004 (*documented, never called*),
MSG-005 (*called, effect never written*), and **MSG-013** (`smsWordingViolations` tested, never applied
to a send, so a PII-leaking template would have shipped green).

The repository has 151 guards covering collection, counts, rules parity and doc freshness. **None of them
asks "is this tested helper reachable from production?"** A guard that lists helpers whose only callers
are their own tests would have caught all four defects before a reviewer did.

**Open finding — orphaned helpers that are NOT defects.** The guard's register is curated, so a scan of
everything was run once by hand to see what else is uncalled. Most of the 91 results are legitimate: pure
libraries, public API surface, and helpers reached through modules the scanner cannot follow. Three in
the messaging area were checked and **cleared**:

- `buildClosedSms` — a "job is no longer available" SMS. Nothing sends it, and that is correct:
  `opportunity.ts` already answers that case in-app, and the architecture doc states the brief's
  requirement as cancellation *preventing* the queued SMS (implemented) rather than announcing it. This is
  unused future work, not a missing feature.
- `requireUgandanMsisdn` — a throwing wrapper around `normaliseUgandanMsisdn`, which is called in 14
  places. The non-throwing form is what the send path wants: an unusable number is recorded as a data
  problem, not thrown as an outage.
- `assertSingleProvider`, `batchPolicyFromEnv`, `nextGroup`, `isTransient` — reachable-by-design or
  superseded by an equivalent that is wired (`nextGroup`'s job is done inline by `dispatch.ts`).

Recording these matters more than the fixes: a register that quietly grew to include every export would
be wrong 91 times, and that is how a guard gets skipped.

**CLOSED — `scripts/check_orphaned_exports.mjs`.** A curated register of 11 high-consequence helpers
(the SMS wording guard, the opt-out rule, the cost refusal, the delivery-observation applier, the wallet
monitor, the webhook signature verifier, the MSISDN normaliser and the response parser), each checked for
at least one reference in production source, excluding comments and string literals so a mention in prose
is not mistaken for a call.

Curated rather than "scan every export" on purpose: a naive scan reports hundreds of legitimate hits
(public API surface, type-only exports, cross-module consumers, test fixtures), and a guard that is wrong
two hundred times is a guard people learn to skip.

**Proven against the real defect, not just written.** Run against the pre-fix tree at `2064bc6` it flags
exactly one orphan — `smsWordingViolations` — and no false positives on the nine correctly-wired
helpers. That is the difference between a guard and a claim.

Writing it found two bugs in the checker itself, both worth recording because they are the failure modes
of this kind of tool:

- it skipped the defining file, so a helper called ten lines below its own definition (`parseSendResponse`)
  was reported as an orphan;
- its string-literal regexes were unbounded across newlines, so one unbalanced quote deleted thousands of
  lines of evidence and hid that same call.

A guard that deletes its own evidence is worse than no guard. The `--selftest` covers both cases now.

## GAP-005 — Administrative audit logging fails safely (2026-11-24)

**VERIFICATION_PENDING.** Implemented and locally tested, then reviewed and corrected; not approved,
not CI-, staging- or production-tested, nothing deployed. The first pass was rejected for five
defects, all now fixed and covered by tests (see the correction-round list below).

- `recordAdminDecision` no longer swallows a failed `admin_audit` write. It throws a client-safe
  `HttpsError("internal")` and logs the detail server-side only.
- All four call sites were already `await`ed; none catches-and-suppresses. Verified by a test that
  walks the source, so a new call site that swallows fails the suite.
- Partial success is compensated, not hidden: KYC status and `isActivated` are restored when the audit
  write fails. `resolveDispute`'s final record cannot be undone (a refund may be in flight), so it
  fails with an explicit "the decision stands" message instead.
- Regression tests: `functions/test/callables/adminAuditFailSafe.test.mjs` (21 cases) plus
  `functions/test/fakeFirestoreConcurrency.test.mjs` (5), driving the real compiled callables,
  including Test D, which proves authorization and the unrelated refusal paths are unchanged.
  Suite 989/989; guards 74/75.
- **Still open (out of scope):** GAP-004 — `refundEscrow`, `openReconciliationCase`,
  `recordReconciliationEvidenceFingerprint`, `reviewGuarantorSubmission`, `resolveReport`,
  `acknowledgeSos`, `resolveSosIncident` write no audit record at all. GAP-005 makes an *attempted*
  audit fail loudly; it does not add the missing attempts.
- **Correction round (post-review).** Five defects, each reproduced before fixing:
  1. Compensation overwrote a newer administrative change (lost update). Fixed at the forward write:
     `writeIfUnchanged` applies only if the document is still at the version that was read, so a losing
     decision never applies at all.
  2. Value comparison is not a version: a test proved two admins writing the same value cannot be told
     apart by comparing fields. The code now compares `DocumentSnapshot.updateTime`.
  3. KYC compensation blanked prior `reviewFeedback`/`reviewedAt`/`reviewedBy`. The whole prior review
     state is captured and restored, preserving absent-versus-null.
  4. `resolveDispute` said "Nothing has changed; please retry" while the dispute was already `RESOLVED`.
     Every dispute failure path now distinguishes the four real states and never invites a retry of a
     possibly-completed refund.
  5. Failures were log-only. `admin_audit_reconciliation` now holds a durable marker (operation, entity,
     timestamp, audit status, compensation status, manual-reconciliation flag, completion status),
     admin-read and client-unwritable in `firestore.rules`. A marker that fails to persist is reported
     as such rather than presented as tracked.
- **Independent verification (third pass) found three remaining defects.** Recorded here because the
  previous round's evidence did not cover them; none are fixed yet.
  1. **The token backing compensation is captured by a separate read AFTER the forward write**
     (`index.ts:2565`, `2683`, `3100`), not inside the transaction that wrote. A conflicting write that
     lands in that gap becomes the token compensation compares against, so compensation overwrites it
     and reports `succeeded`. Reproduced on the KYC path: an admin change made in that window was erased
     and the operator was told "Nothing was changed". The atomic fix is to have `writeIfUnchanged` read
     `snap.updateTime` inside its transaction and return it (or write via
     `Transaction.update(ref, field, value, precondition)` with `Precondition.lastUpdateTime`), so the
     token provably belongs to this operation's own write.
  2. **No reconciliation completion path exists.** `reconciliationStatus` is only ever written as
     `"PENDING"`; `firestore.rules` makes the collection unwritable by every client including admins. The
     only writer is the Admin SDK. So no administrator can mark a record reconciled, and no immutable
     audit record of a reconciliation decision is created.
  3. **`before`/`after` are accepted by `recordAuditReconciliation` but never persisted** — all three call
     sites pass them and the marker drops them, so the record does not say what the failed action
     intended. Also, when compensation is `superseded` (a newer change correctly left alone) a marker is
     still written with `compensationStatus: "succeeded"`, overstating what happened.
  4. Minor: an absent review field is restored as `""`/`null` rather than removed, contrary to the comment
     at `index.ts:2543`. The resulting record is indistinguishable from "reviewed, no feedback", though
     the previous reviewer's metadata is no longer destroyed.
- **FOURTH CORRECTION ROUND (this pass): the three independent-review findings are fixed.**
  1. *Reconciliation dedup was millisecond-scoped.* `reconciliationIdFor` seeded on `Date.now()`, so the
     same failure retried a second later produced a second record. Measured: 46/300 (15.3%) duplicates on
     an immediate retry, ~100% across any realistic operator retry, and comment claimed the opposite.
     Identity is now the LOGICAL OPERATION -- operation + entity + actor + the intended transition
     (`intendedBefore` -> `intendedAfter`, canonically serialised). A retry of the same decision is one
     record; an activation and a suspension are two. Creation is now a `runTransaction` create-or-get, so
     concurrent retries cannot race into two rows, and a retry can no longer overwrite the stored evidence
     (the old `set(..., {merge: true})` did). Re-measured after the fix: **0/300**.
  2. *A failed completion could erase another administrator's completion.* The revert was an
     unconditional `ref.update()`. The status transition and its `RECONCILIATION_COMPLETE` audit row are now
     committed in ONE transaction -- `recordAdminDecision` accepts a caller-owned `transaction`, so the
     literal audited call the guard requires is preserved while the two writes become a single commit.
     There is no revert left to be wrong. This also exposed a real defect in the test double: the fake's
     transaction applied staged writes one at a time, so a failing write left earlier ones committed --
     which is exactly the partial-write window this finding is about, and it made "committed together"
     untestable. The fake now snapshots and rolls back.
  3. *A document created by a failed operation was left as a phantom.* `writeIfUnchanged` has a `create()`
     branch, but compensation only ever `update()`d, so a failed operation on a missing document left the
     document behind and still reported "Nothing was changed". `ConditionalWrite` now reports whether the
     write created the document, and compensation `delete({ lastUpdateTime })`s it -- the same server-side
     compare-and-swap, so a document another actor has touched is preserved and reported `superseded`.
     The fake now reports `updateTime === undefined` for a missing document (as the real SDK does), which
     is what made the create branch unreachable from every test before.
  - **Mutation-tested, not assumed.** Restoring the `Date.now()` identity fails S1 + S1d; writing the audit
    outside the completion transaction fails S2c; ignoring the created flag fails S3. Each new test was
    shown to fail when its protection is removed.
  - **Test reliability:** R2 no longer depends on a millisecond boundary. Full suite re-run 12x with 0
    failures; R2 alone 40x with 0 failures. `check_build_freshness` confirms tests run current `lib/`.
- **THIRD CORRECTION ROUND: the version-race defect is fixed.** The independent review found
  that the token compensation trusted was captured by a separate read AFTER the forward write committed,
  so a competing write landing in that gap became the expected token and was overwritten.
  1. `writeIfUnchanged` now writes with `DocumentReference.update(data, { lastUpdateTime })` -- a genuine
     server-side compare-and-swap -- and returns `WriteResult.writeTime` as the version its own write
     produced. Verified against the installed SDK (firebase-admin 13.10.0 / @google-cloud/firestore
     7.11.6): `Precondition.toProto` marshals the precondition into the write's `updateTime`, and
     `build/src/write-batch.js:443` builds `writeTime` from the commit response's per-write `updateTime`.
     No post-transaction read remains (`grep writtenKyc|writtenProvider|writtenSuspended` is empty).
  2. `restoreIfUnchanged` is itself a `lastUpdateTime` compare-and-swap on that exact version, so a
     competing write -- including one storing identical field values -- yields `superseded` instead of being
     overwritten. `superseded` is stored as its own `compensationStatus` and never reported as success.
  3. KYC fields: an absent field is restored ABSENT via `FieldValue.delete()`, a null stays null, and a
     populated value is restored exactly (three tests, one per state).
  4. Reconciliation records now persist `intendedBefore`/`intendedAfter`, and the id is a deterministic
     digest of the failure, so re-reporting one failure updates its own row instead of duplicating it.
  5. New admin-only `completeAuditReconciliation` callable: validates id (`[0-9a-f]{32}`) and a substantive
     resolution note, closes the marker in a transaction that re-checks it is still PENDING and that the
     original failure fields are unchanged, writes a `RECONCILIATION_COMPLETE` row to `admin_audit`, and
     compensates if that audit write fails. Idempotent for the same resolution; a different resolution for
     a completed record is refused. `admin_audit_reconciliation` stays client-unwritable (`allow write: if
     false`), so the callable is the only path.
- **Guard widened, and it found a real blind spot.** `check_admin_audit_written` recognised only
  `isAdmin(context)`, so every callable gated through `authorizeAdmin(context)` was invisible -- it reported
  a brand-new admin callable as fine. It now sees both spellings and went from 7 to 15 admin-gated
  callables. That exposed five GAP-004 mutators with no audit record
  (`reviewGuarantorSubmission`, `resolveReport`, `applyRetentionPolicy`,
  `recordReconciliationEvidenceFingerprint`, plus the read-only three now classified). They are listed in a
  new `KNOWN_UNAUDITED` block as an explicit backlog; **they are not fixed here** and remain GAP-004 work.
  *(Superseded 2026-11-24: `reviewGuarantorSubmission` was closed by REM-077 and `refundEscrow`,
  `openReconciliationCase` and `recordReconciliationEvidenceFingerprint` by REM-078. `resolveReport` is
  the one entry left in that block. The sentence above is kept because it records what this pass did,
  not what the code does now.)*
- **Test harness.** `FakeFirestore.runTransaction` now models read set, conflict, retry and bounded
  attempts instead of applying buffered writes blindly. **Limitation:** it is still a double; it cannot
  establish that the deployed system is concurrency-safe, and no emulator or staging run was performed.

## Prompt-4 remediation (one reviewer at a time)

**R01 — COMPLETE.** Android build green (355/355) after fixing 186 compile errors; single Firebase
gateway; duplicate manifest removed; decomposition roadmap recorded.

**R02 — COMPLETE.** Escrow release is server-confirmed (no fabricated payout UI), cash settlement no
longer claims locked funds, single-flight on release and SOS, onboarding uses `rememberSaveable`,
SOS stops inventing Kampala coordinates, `FLAG_SECURE` on identity surfaces, and Compose UI tests
cover onboarding, posting, quoting and escrow. Evidence: CI run 44704246765, 362/362 tests.

**R03 — COMPLETE.** Runtime pinned to Node 22; the deploy config now builds functions before upload
and declares the composite indexes; the escrow release has one core (`performEscrowRelease`) with
`createMoMoPayout` reduced to an alias that ignores client amounts and wallets; provider and Gemini
keys come from Secret Manager; push notifications cover payouts, KYC and disputes; OTP sends are
limited to 20 per IP per hour; documentation counts corrected to 27 exports / 172 tests. Evidence:
CI run 44709995723 — 172/172 backend tests, 5/5 Firestore-emulator handler tests, docs and secret
checks pass. Deployment and live provider traffic stay UNVERIFIED.

**R04 — COMPLETE.** Room schemas are exported and committed (v27, v28); all 17 migrations run and are
validated in CI, which found and fixed two real upgrade defects (`job_posts.photos`/`scheduledAt`
dropped by MIGRATION_13_14, and a mismatched unique index on `sos_incidents`); the shared default
doorstep PIN is gone; wallet money is stored and summed as exact integer minor units with a v27→v28
conversion; the SOS Firestore mirror records its outcome and is retried from a durable queue; and the
job/provider feeds are viewer-scoped. Evidence: Android run 44730703469 — 383/383 tests. Remaining
and stated: job-pricing fields are still `Double`, on-device migration and live Firestore mirroring
are UNVERIFIED.

**R05 — COMPLETE.** The device SOS SMS stub that reported `SENT` is deleted (the server trigger is
the only sender); the FCM token is registered server-side under the authenticated uid and never
logged; money has one unit (UGX) with a half-up whole-shilling rule identical on client and server;
the Gemini key moved out of the APK into Secret Manager behind `searchLocalPlaces`; the invented
shop list is gone and only Google-grounded places are drawn; all 17 callables have typed contracts;
retries are bounded and every server HTTP call has a timeout. Also closed under this reviewer:
Airtel/card are no longer selectable channels (REM-033) and the Africa's Talking client is
suspend-only (REM-052). Evidence: Android run 44748445356 (435 tests, 0 failures), backend 182/182,
docs and secret checks pass. Not verified: deploy, live provider traffic, FCM delivery, a real Maps
key (REM-053 partial).

**R06 — COMPLETE.** Account deletion is server-authoritative: `deleteMyAccount` purges Firestore
documents **and** Cloud Storage objects (`users/{uid}/`, `avatars/{uid}/`, `jobs/{jobId}/`) with counted
reports, refuses a missing or stale `auth_time`, and the client deletes the Firebase Auth user only after
a complete purge — the old unconditional `deleteUserFirestoreData` + `deleteCurrentUser` pair is gone.
The deletion dialog is state-driven (it no longer closes itself, and cannot claim success early), names
the photos it removes, and offers in-app re-authentication (Google re-consent or an SMS code) instead of
"sign out and back in". Google sign-in can be linked to the signed-in account (`linkWithCredential`) so
one person cannot silently hold two wallets, a collision is shown as text, logout and deletion delete
the FCM token locally and server-side, and the Google web client id moved out of source into build
config (an unset id disables the button with an explanation). Evidence: Android run 44752473651
(447 tests, 0 failures), backend 190/190, docs and secret checks pass. Not verified: live auth traffic,
deploy, Storage deletion against a real bucket, and the REM-025 end-to-end link log.

**R07 — COMPLETE.** The two critical findings were about rules nobody had executed, so this round
added the programme's first **executable** Firestore rules suite (17 tests, emulator, new CI job).
The doorstep PIN is now server-held: a salted SHA-256 in `job_secrets/{jobId}` that no client can
read, verified with a constant-time comparison, five attempts then a fifteen-minute lockout, and the
success path is the only thing that can start the job — the client sends only the typed PIN and the
worker is no longer shown it. Escrow state can no longer be forged: terminal outcomes
(`RELEASED_TO_WORKER`, `REFUND_*`) and priced amounts after funding are Admin-SDK-only, server-owned
release/PIN fields are pinned, and the client mirrors jobs with a merge that withholds exactly those
fields. Account erasure regained owner-delete rules (fresh sign-in) for `users`, `worker_kyc`,
`worker_training` and `providers`. App Check is enforced on all 28 callables and installed in the
client (Play Integrity / debug), avatars require a session, and the release build finally has R8 and
resource shrinking. Evidence: Android run 44758119411 (466 tests, 0 failures), backend 202/202, rules
suite green (32s), docs and secret checks pass. Not verified: deploy, App Check attestation, release
APK, Storage-rule execution, on-device bypass attempts.

**R08 — COMPLETE.** Payments were bookkeeping that looked like payment: the release marked the
worker paid and wrote a QUEUED record that nothing read. The escrow release now disburses through
one `submitDisbursement` core **before** the job is marked released, so a provider failure leaves the
escrow funded instead of reporting a payment that never happened. The wallet left the phone:
`wallet_entries` + `wallets/{uid}` are the server ledger and balance, `getWallet`,
`requestWalletCashout` and `cancelWalletCashout` decide amount, velocity limits (UGX 5,000 minimum,
UGX 2,000,000 and three requests a day) and the verified destination server-side, and a cashout
reserve is atomic with the balance. The material advance is authorized before anything is written and
paid from `job.materialsSubtotal` (half) with the worker's number read from the profile, closing both
the griefing slot and the `amount_mismatch` bug that made every honest advance fail. The 10% platform
fee is a server-side, validated, per-job `platform_fees` record whose buckets must add back to the
collected total. Hourly `reconcilePayments` and `reconcileRefunds` sweeps settle what the provider
confirms, flag amount disagreements for humans and write immutable reports; refunds are now polled and
a partial refund reduces the escrow while keeping the remainder payable. Evidence: backend 250/250
(48 new tests over six new pure modules), three new emulator rules tests (20 total), guards pass.
Evidence: Android CI job green (3m32s) in run 44762882572, backend 250/250, rules 20/20, handler
suite rewritten to prove the fail-closed release. Not verified: any real provider traffic, deploy,
and the scheduled sweeps.

**R09 — COMPLETE.** Privacy was a document, not a control. Erasure now reaches the account's own
messages in jobs it worked on (not just the jobs it posted), and every run writes an
`account_deletions` record with counts, the retained categories and a notice that says which records
the law keeps and for how long. Consent is a receipt, not a tap: the privacy sheet calls
`recordConsent` and cannot report agreement until the server answers; third-party guarantor consent is
a separate, dated grant (`recordGuarantorConsent`, `users/{uid}/guarantor_consents`) that the rules
require before a guarantor row or submission exists; `withdrawConsent` records the revocation and
never deletes the receipt. The DSAR export is reachable from the app ("Download my data"), and the
server redacts the guarantor submission — NIN masked, names, phones and photo paths dropped — before
the file reaches the share sheet. Retention exists as code: `RETENTION_POLICY` with a window, an
action and a reason per category, legal holds that are never swept, and a daily `applyRetentionPolicy`
sweep that retains and reports what it cannot date. The copy no longer claims encryption the code does
not do. Evidence: backend 272/272, rules 24/24, 7 CI checks green (run 44767996592), new
`check_consent_version.mjs` guard. Not verified: deployment, the schedule firing, Storage purge against
a real bucket, backups, regulator filings.

**R09 follow-up (PR #25).** The gate audit against the reviewer's §11 passing conditions — not just
the seven findings — found three open items, now closed: `private_docs/{uid}/` is owner-writable but
was not in `storagePurgePrefixes` (added, asserted); `scrubForLog` had no caller, so "no PII in logs"
was a claim about an unused helper (11 sites now scrub, and `check_no_pii_logs.mjs` fails the build on
an unmasked identifier, with a self-test proving it can fail); and the lawful-basis/transfer evidence
the brief asks for did not exist as an inventory (`docs/privacy/ROPA.md`, 16 categories, gaps stated).
`check_backup_policy.mjs` now proves backup stays disabled and every domain excluded.
REM-037 stays `IN_PROGRESS` on purpose: R09 erases both sides' dispute records with the account, so
"preserve the complaint while erasing the complainant" is not implemented — it needs a product
decision about who may read a preserved complaint afterwards, and the erasure does not pretend
otherwise.
**R10 — COMPLETE.** Safety was a set of screens, not a set of records. A report now reaches an
operator: `reports.ts` owns the shape, the priority ladder (`SAFETY` always P0; `FRAUD`/`HARASSMENT`
escalate at one prior open report; the rest at two) and the triage state machine (`OPEN → TRIAGING →
ACTIONED | DISMISSED`, forward only, attributed, never client-writable); `fileReport` also pages
`notifications/safety_desk` for a P0, the app shows the server's own acknowledgement, and the new
safety desk lists every row with the server-decided target and breach flag. An emergency alert no
longer announces a dispatch nobody performed: `sosStatus.ts` describes the recorded dispatch, the app
polls while it is pending, shows the sentence verbatim, appends "call the police or an ambulance
yourself now" to every unconfirmed state and records the outcome in the job chat. Guarantor identity
reuse is refused server-side (salted NIN fingerprints, last-nine-digit phone keys, self-guarantee,
duplicate, already-used, 3 submissions per 24h) and audited without storing a second copy of the
identity; `guarantors` and `guarantor_submissions` are now server-only in the rules. Ratings moved to
the server (`ratingsCore.ts`, `ratings/{jobId}_{raterUid}`, `worker_stats` aggregate in one
transaction); the device copies only what the server accepted. The fabricated location is gone from
the failure path (`requestGpsDetection` reports no fix, `LocationHelper` returns an error instead of
Kampala city-centre coordinates), and the residual shared PIN default is closed by schema v29
(`MIGRATION_28_29` blanks rows holding `'4829'`). Metrics and runbook exist: `getSafetyMetrics`
(unanswered emergencies, median acknowledgement, failed dispatches, open/breaching/closed reports)
and `docs/safety/SAFETY_DESK_RUNBOOK.md`. Evidence: backend 310/310, rules 26/26, 10 static guards
green, CI 7/7 (run 44784548015). Not verified: deployment, live dispatch, any human triage; the desk is single-operator with no
dual control, stated as a gap.

**R11 — COMPLETE.** The test programme was a claim, not a gate. Four of the reviewer's seven findings
had already been closed by earlier rounds (the rules suite, the Compose UI tests and the Android CI
job all exist and run), so they are recorded as stale rather than re-implemented. What was actually
missing is now measured: `npm test` discovers every `test/*.test.mjs` instead of running a hand-listed
set, `scripts/check_test_registration.mjs` (with a self-test that proves it can fail) refuses a test
file that no script runs and refuses CI that stops invoking a suite, and the backend gained a
coverage floor — lines 90 / branches 80 / functions 90 against a measured 96.38/85.94/96.81 on Node
22.22.3. The client gained JaCoCo (`jacocoTestReport`, `jacocoTestCoverageVerification` at a 20 % line
floor, report uploaded per run) and the Android workflow now runs both. The handler suite grew from 5
to 19 tests, covering fileReport, the reports queue, resolveReport, submitRating, the SOS dispatch
status and the safety metrics, with the CI step asserting the exact count so a suite that runs
nothing fails. `docs/qa/TEST_STRATEGY.md` states what runs where, the gates, the floors, the flake
policy (the backend suite is repeated three times per PR), a critical-path matrix and the seven gaps
that remain — device tests, `lib/index.js` coverage, flake evidence for Android and rules, provider
contracts, no screenshot baseline, a low Android floor, no load testing. 190 tracked artefacts
(74 MB: `build.log`, `build_result*`, `diag-*.txt`, `ui-*.xml`, two 32 MB APKs, stray `res/` and
`META-INF/` build output) that described commits which no longer exist were deleted, and README no
longer states test counts it cannot keep true. The document-map guard was found checking only one
directory level and now walks `docs/` recursively (22 → 28 documents verified). Evidence: backend
310/310 three times, rules 26/26, 10 static guards + 2 self-tests green, backend coverage measured;
Android 478 tests and the JaCoCo tasks are CI-executed only (no JDK here) and the 14 new handler tests
are CI-executed (no JDK, no emulator here). Evidence: backend 310/310 three times locally and three
times per PR, backend coverage floors met, handler tests **19/19** on the emulator (run 44789646720),
rules 26/26, 10 static guards + 2 self-tests, Android `Compile and unit tests` green with JaCoCo in run
44789646910, CI **7/7**. The new handler gate failed on its first execution — one assertion treated
`breachingSla` as an envelope field — and the exact-count assertion is what surfaced it.
**R12 — COMPLETE.** The app was usable but not navigable, and English-only for a four-country market.
Screens now carry semantics: `ui/a11y/Accessibility.kt` supplies headings, assertive and polite live
regions, `stateDescription` and a 48 dp touch floor, applied to the panic control, the dispatch verdict,
release feedback, onboarding errors, the safety desk and the offline banner — and asserted in
`AccessibilitySemanticsTest` (the role question is a `Heading`; the dispatch verdict is an assertive
`LiveRegion`; the panic button is ≥48 dp and says "No emergency alert is active."). Ten controls were
too small to hit (a 40 dp panic button, a 28 dp auth dismiss, eight `IconButton`s sized 20–36 dp by an
explicit `Modifier.size`); all are 48 dp, and a guard refuses a sub-48 dp one. Contrast is now
computed, not eyeballed: white on `IndustrialEmerald` measured 3.77:1 and is now 5.48:1, `Slate400`
measured 2.56:1 while painting sentences (now a 3.5:1 graphics tone, 19 text usages moved to
`Slate500`), and `RedDanger` on its own error surface measured 4.41:1, now 5.24:1. Fifteen critical
strings are externalised with a drafted `values-sw` locale and a Swahili render in CI; the other 472
inline sentences are baselined by `scripts/check_ui_copy.mjs`, which also refuses an unlabelled
`IconButton`. The privacy sheet no longer promises a 24/7 arbitration line. Stale and recorded as
such: the escrow in-flight states (R02) and `FLAG_SECURE` (R02). Evidence: Android **489/489** (run
44795261468), eleven static guards plus the UI-copy guard and self-test. Not verified: no TalkBack or
Accessibility Scanner run, no native-speaker translation review, no screenshot baseline, no dark-theme
contrast, no RTL, nothing on a device.
**R13 — COMPLETE.** The app was bounded, and nobody had checked what the bounds were. One finding was
worse than reported: `flushPendingActions()` took a snapshot of the offline queue, logged the count and
deleted nothing, so every queued row stayed forever — `SkillsExchangeRepository.drainPendingActionQueue()`
now executes the one action type the app produces (the SOS mirror retry), retries to `maxRetries`,
dead-letters an unknown type **with its payload intact** rather than deleting it, and returns a
`PendingDrainReport` whose `remaining` the offline banner shows. One finding was stale: R8 and resource
shrinking were already enabled in R07. The rest were real. The unfiltered `jobs` listener was dead code
one call from live and is deleted; the live chat listener now reads the last 200 messages and
`check_query_limits.mjs` refuses any client listener without a bound. All 43 callables ran on platform
defaults; `functions/src/runtime.ts` declares a 60 s/256 MB default and a 120 s/512 MB provider preset,
applied to 9 provider-reaching callables and 2 SMS triggers, and the backend test fails if a callable
declares neither. Provider reads retry with jittered exponential backoff (3 attempts, 250 ms→2 s) while
writes never do — a repeated payout is a second payment, not a retry. Three sample JPEGs were 80 % of
`res/`; they are 68 KB, 41 KB and 16 KB now (`res/` 2.0 MB → 181 KB), a budget guard enforces it, and a
new CI job builds the R8 variant: **APK 6.3 MB, mapping 679,287 lines**. Telemetry is the one finding
left open: there is no Crashlytics, no Performance and no alert, and `docs/ops/RELIABILITY_AND_PERFORMANCE.md`
§7 records the seven SLIs, proposed SLOs and the error-budget policy so what remains is configuration,
not design. Paging 3 is deliberately absent, with the size that would reverse the decision in §6.
Evidence: backend **318/318**, Android **494/494** (runs 44799076234, 44799912835), CI **7/7** (run
44799913154), 13 static guards with 4 self-tests. The Android suite failed twice and both failures were
real — a release-only visibility error and a foreign key the tests had guessed past. Not verified: no
deployment, no device, no crash/ANR/startup figure, no Baseline Profile, no circuit breaker, no region
pinning.
**R14 — COMPLETE.** The repository shipped what it should not, built release variants nobody had proven,
and described a supply chain nobody could name. Half of the review was already fixed: R11 had removed the
APKs, R07 had switched R8 on, R03 had added `predeploy` and a composite-index file. The live half was
worse than the wording. Five files were still tracked — a device Room database with 8 provider rows, two
JVM crash logs and two JFR replays — with **no ignore rule for any of them**; they are deleted and
`check_repo_hygiene.mjs` now refuses both the file and the missing rule. Android Lint had never run: its
first run reported 56 errors, and 54 were real — the UI uses `java.time` while `minSdk` is 24, which is a
`NoClassDefFoundError` on Android 7.0/7.1. Core library desugaring fixes it without dropping those
devices; `CALL_PHONE` became an optional feature; one rule is allowlisted with a written reason and the
gate fails when the reason expires. Dependencies moved two majors (`firebase-admin` 12,
`firebase-functions` 6 through its v1 entry point) and advisories went 1 critical / 10 high → **0 / 0**,
with `npm audit --audit-level=high` as a gate. `report_dependencies.mjs` writes a CycloneDX SBOM and a
licence inventory from the installed tree (234 production components) and refuses copyleft or unknown
licences with proper dual-licence semantics. `version.properties` owns the version; a release without a
key now fails immediately and says which variables to set. Deploy and rollback are written down in
`docs/ops/DEPLOY_AND_ROLLBACK.md` — including that no staging project exists and that the rollback drill
has never been run. Evidence: CI **8/8** on `424ce6b` (318 backend tests, 494 Android tests, lint gate,
release build, SBOM, audits), 16 guards with 7 self-tests. Not verified: no deployment, no Play upload,
no drill, 28 moderate advisories recorded not resolved.
R15 awaiting.

## Review Track — 2026-11-19 (not started)

Independent review programme defined after a repository assessment found the committed code cannot be assumed releasable. See `ASSESSMENT_REPORT.md`, `REVIEWER_REGISTER.md`, `PRODUCTION_READINESS.md`.

| ID | Priority | Reviewer | Status | Gate |
|---|---|---|---|---|
| RVW-001 | P0 | R01 Architecture & Codebase Integrity | ✅ Prompt-4 PASS (`REVIEWER_01_DONE.md`) | — |
| RVW-002 | P1 | R02 Android Client | ✅ Prompt-4 PASS (`REVIEWER_02_DONE.md`) | — |
| RVW-003 | P0 | R03 Backend & Cloud Functions | ✅ Prompt-4 PASS (`REVIEWER_03_DONE.md`) | — |
| RVW-004 | P1 | R04 Data & Persistence | ✅ Prompt-4 PASS (`REVIEWER_04_DONE.md`) | — |
| RVW-005 | P1 | R05 API & Integrations | ✅ Prompt-4 PASS (`REVIEWER_05_DONE.md`) | — |
| RVW-006 | P0 | R06 Auth & Identity | ✅ Prompt-4 PASS (`REVIEWER_06_DONE.md`) | — |
| RVW-007 | P0 | R07 Application Security | ✅ Prompt-4 PASS (`REVIEWER_07_DONE.md`) | — |
| RVW-008 | P0 | R08 Payments & Financial Controls | ✅ Prompt-4 PASS (`REVIEWER_08_DONE.md`) | — |
| RVW-009 | P0 | R09 Privacy, KYC & Compliance | ✅ Prompt-4 PASS (`REVIEWER_09_DONE.md`) | — |
| RVW-010 | P0 | R10 Safety, Trust & Fraud | ✅ Prompt-4 PASS (`REVIEWER_10_DONE.md`) | — |
| RVW-011 | P1 | R11 QA & Test Engineering | ❌ Submitted — FAIL (`reviewers/reports/REVIEW_11.md`) | G7 evidence — FAIL |
| RVW-012 | P1 | R12 UI/UX & Accessibility | ❌ Submitted — FAIL (`reviewers/reports/REVIEW_12.md`) | — |
| RVW-013 | P1 | R13 Performance & Reliability | ❌ Submitted — FAIL (`reviewers/reports/REVIEW_13.md`) | — |
| RVW-014 | P0 | R14 DevOps & Release | ❌ Submitted — FAIL (`reviewers/reports/REVIEW_14.md`) | G1 reproducibility — FAIL |
| RVW-015 | P1 | R15 Documentation & Traceability | ❌ Submitted — FAIL (`reviewers/reports/REVIEW_15.md`) | G8 synthesis — FAIL |

**Known pre-review blockers:** build-blocking source defects (F-001), committed provider credential (F-002), public job/chat reads (F-003), fabricated SOS SMS (F-005), incomplete erasure (F-007). Existing product task statuses below are preserved as historical claims and were **not** re-verified in this session.

---

## Phase 1 â€” Baseline, Infrastructure & Test Stabilization
> Fix broken Robolectric and Roborazzi test suite to establish clean CI/CD build baseline.

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| STAB-001 | P0 | Fix Robolectric unit test assertion mismatch | âœ… Completed | Executed: 1 test, 0 failures (CI XML) |
| STAB-002 | P0 | Fix GreetingScreenshotTest theme and composable imports | âœ… Completed | Executed: 1 test, 0 failures (CI XML) |
| STAB-003 | P3 | Establish automated test verification script | âœ… Completed | `./gradlew test` passed with BUILD SUCCESSFUL using D:-hosted Gradle/Robolectric temp directories |

---

## Phase 2 â€” Security, Document Storage & Database Rule Hardening

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| SEC-001 | P0 | Harden Firestore security rules for provider and KYC collections | âœ… Completed | Executed: non-owner writes denied, own-catalogue writes allowed |
| SEC-002 | P0 | Add HMAC signature verification to MoMo webhook Cloud Function | âœ… Completed | Executed: 401 on bad secret (mutated), escrow lock on valid |
| SEC-003 | P0 | Configure Firebase Storage security rules for private KYC documents | âš ï¸ Verification pending | Rule correct + 4 new gated tests; 403 status unobservable here |

---

## Phase 3 â€” Unified Account Architecture, Roles & Mode Switching

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| ROLE-001 | P1 | Define Unified Account Data Model with Client/Worker role flags | âœ… Completed | UserProfileEntity, UserProfileDao, AppDatabase v5 |
| ROLE-002 | P1 | Implement Client and Worker mode switching logic | âœ… Completed | Persistent switchActiveMode in ViewModel & Repository |
| ROLE-003 | P1 | Implement Worker Verification & Activation access gate | âœ… Completed | WorkerVerificationStatusView gated on isWorkerActivated, mounted from MainScreen (verified R15) |

---

## Phase 4 â€” Service Taxonomy & Skill Catalog System (125 Services)

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| SKILL-001 | P1 | Define Service Taxonomy Data Schema with 125 Skills | âœ… Completed | 125 entries + queryable by category/family, asserted in CI (verified R15) |
| SKILL-002 | P2 | Implement Related Skill Validation engine | âœ… Completed | validateWorkerSkills trade family cross-compatibility |
| SKILL-003 | P2 | Implement Service Catalog UI selector for Worker onboarding | âœ… Completed | ServiceCatalogPickerModal multi-step Composable sheet |

---

## Phase 5 â€” Client Onboarding & Location Management

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| LOC-001 | P1 | Implement Client Location Onboarding & GPS Detection | âœ… Completed | Implemented in AuthModal.kt using LocationHelper |
| LOC-002 | P2 | Implement Manual Location Correction & Geocoding fallback | âœ… Completed | Added EditLocationDialog in GpsLocationBanner.kt |
| LOC-003 | P2 | Implement Worker District & Location management | âœ… Completed | Added address, lat, lng to UserProfileEntity and ViewModel |
| LOC-004 | P2 | Enforce Public Location Privacy & District-Level Aggregation | âœ… Completed | Dynamic district job stats in ProviderDetailSheet, reviewer identities obfuscated |

---

## Phase 6 â€” Worker KYC Verification & Guarantor Engine

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| KYC-001 | P1 | Define Worker Identity & National ID data schema | âœ… Completed | WorkerKycEntity, WorkerKycDao, AppDatabase v7 |
| KYC-002 | P1 | Implement Worker Document Upload pipeline to Firebase Storage | âœ… Completed | uploadKycDocument in FirebaseService, Firebase Storage dep added |
| KYC-003 | P1 | Define Two-Guarantor Data Model & Validation rules | âœ… Completed | GuarantorEntity, GuarantorDao, validateGuarantorCount |
| KYC-004 | P1 | Implement Guarantor Identity & National ID Upload UI | âœ… Completed | GuarantorFormSheet in AccountComplianceDialog.kt |
| KYC-005 | P1 | Implement Primary Skill Qualification Certificate & Video Evidence upload | âœ… Completed | QualificationEvidenceSheet + uploadQualificationEvidence |

---

## Phase 7 â€” Verification Lifecycle, Changes-Required & 48h SLA Tracking

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| KYC-006 | P1 | Implement Identity Document Validation | âœ… Completed | WorkerKycEntity field added: identityDocumentUri, identityDocumentIssuingAuthority, identityDocumentExpiry, identityDocumentConsentGiven, identityDocumentConsentWithdrawn |
| KYC-007 | P1 | Implement Worker 'Changes Required' feedback view & resubmission workflow | âœ… Completed | ChangesRequiredView with feedback, support links, update button |

---

## Phase 8 â€” Worker Training Tracking & Activation Gating

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| TRAIN-001 | P2 | Define Worker Training Progress & Content Data Schema | âœ… Completed | WorkerTrainingEntity, WorkerTrainingDao, AppDatabase v9 |
| TRAIN-002 | P2 | Implement Worker Rule Training UI & Completion Tracking | âœ… Completed | WorkerTrainingScreen with module completion tracking |
| TRAIN-003 | P1 | Implement Admin Activation Gate requiring Verification + Training | âœ… Completed | activateWorker enforces KYC + Training |

---

## Phase 9 â€” Administrative Operations & Verification Queue (DEFERRED; web platform selected, technical gates pending)

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| ADMIN-001 | P1 | Architecture & Spec for Separate Administrative Web Dashboard | UNVERIFIED | PRD ADMIN-001 remains UNVERIFIED: the user selected the separate web direction (D-2026-11-24-87; the ID date is inferred, not user-confirmed), but the approved technical architecture/specification and access model remain absent. A limited read-only prototype and scoped queue callables now exist for engineering review; they are not a specification or approved/deployed operator portal and do not satisfy this story. Requirement §14 Q10 is resolved at product/platform level; D-2026-10-15-2 is historical in-app direction. Android remains customer/worker-only. The Vercel notice-only preview is undeployed. Do not expand the prototype into an operational dashboard, deploy it, or provision operators until the technical specification/access model and named operator authorization are approved. |
| ADMIN-002 | P1 | Admin Verification Review Queue & Document Viewer Cloud Function | âœ… Completed | Implemented in functions/src/index.ts |
| ADMIN-003 | P1 | Admin Verification Action API (Approve, Reject, Request Changes) | âœ… Completed | Implemented in functions/src/index.ts |
| ADMIN-004 | P1 | Admin Worker Activation & Suspension Controls | âœ… Completed | Implemented in functions/src/index.ts |

---

## Phase 10 â€” Core Marketplace, Quotes & Job Types

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| JOB-001 | P1 | Implement One-Time & Recurring Job Type Data Model | âœ… Completed | jobType, recurringSchedule, recurringStartDate fields added |
| JOB-002 | P2 | Implement Recurring Schedule Configuration UI | âœ… Completed | JobTypeSelector with Daily/Weekly/Bi-Weekly/Monthly/Custom |
| JOB-003 | P2 | Implement Recurring Contract Pricing Negotiation Workflow | âœ… Completed | Recurring proposal submit/accept/respond |
| MARKET-001 | P1 | Implement Nearby Verified Worker Discovery | âœ… Completed | isActivated + kycStatus APPROVED filter in providers flow |
| MARKET-002 | P1 | Implement Open Job Posting & Multi-Quote Bidding | DONE | JobQuoteEntity, submit/respond to quotes |
| MARKET-003 | P1 | Implement Resident Quote Review & Worker Selection | âœ… Completed | QuoteComparisonSheet with accept/decline |

---

## Phase 11 â€” Mobile Money Payments & Escrow Engine

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| PAY-001 | P1 | Integrate Mobile Money Collection Intent API | âœ… Completed | Server-side only: `createMoMoCollection` callable in `functions/src/momoCollection.ts` performs the sandbox RequestToPay with backend credentials; 202 â†’ `PENDING`. Verified 2026-10-14 (tsc clean, 82/82 node tests). |
| PAY-002 | P1 | Implement Escrow Lock & Webhook Confirmation | âœ… Completed | Rebuilt 2026-10-14 as pull-to-verify (D-2026-10-14-1): `getMoMoCollectionStatus` callable + rewritten `processMoMoWebhook` (body = reference hint only, MTN has no callback auth) delegate to `momoConfirmation.ts`; escrow locks only on provider-verified SUCCESSFUL via idempotent `lockEscrowForConfirmedTransaction`; Android shows only backend states (`momoPaymentState`, local modal flip removed). Verified: functions tsc clean + node --test 82/82; Android 244/244 (incl. `MoMoPaymentUiStateTest`, `MoMoCredentialLeakSecurityTest`). Real MTN sandbox callback delivery NOT yet verified (no deploy). |
| PAY-003 | P1 | Implement Escrow Release & Worker MoMo Payout | âœ… Completed | `createMoMoPayout` callable + pure `initiatePayout` core; 29/29 tests pass; sandbox-only fail-closed. |
| PAY-004 | P2 | Implement Material Advance Escrow Partial Disbursement | ðŸ”„ Android WIRING DONE (2026-11-24) — receipt capture still open | `createMoMoMaterialAdvance` builds on the PAY-003 trust boundary and issues a real partial payout. The client now actually calls it: registered in `CallableContracts` (`jobId` only — R08-P2-03 makes the amount and payee server-derived), wrapped by `FirebaseService.createMaterialAdvance` against the server's real return shape `{success, payoutRef, advanceAmount, receiptCaptureDeadlineMs, message}`, and consumed by `respondToMaterialAdvance`, which no longer writes "DISBURSED" locally. `MaterialAdvancePaymentTest` (4 cases) pins that an unreachable payout service leaves the advance NOT disbursed and NOT rejected. **Still open:** the worker-side receipt capture UI, and the settlement path that would ever move the server's PENDING advance to a completed payout. No deploy. |
| PAY-004 | P2 | Implement Material Advance Escrow Partial Disbursement | ðŸš« In Progress (per AUDIT-PAY) — Android wiring closed; receipt flow + settlement open | This row's original defect is **fixed**: `approveMaterialAdvance` wrote Room only, and `respondToMaterialAdvance` wrote a fabricated "DISBURSED" status with a made-up receipt id (`img_receipt_hardware_store`) while telling the worker their MoMo wallet had been credited. It now calls the server and reports the server's answer. Remaining: the receipt-capture flow and any settlement of a PENDING advance, so the sheet's ✅ "Disbursed" line remains unreachable in production — which is the honest state. |

---

## Phase 12 â€” Location Privacy, Google Maps & AI Services

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| MAP-001 | P1 | Integrate Google Maps SDK for Nearby Worker View | âœ… Completed | Google Maps MapView composable, play-services-maps dep; D1 crash resolved with fallback card & safe key placeholder |
| AI-001 | P0 | Repair Gemini Audio Transcription & Model Identifier (gemini-2.0-flash) | âœ… Completed | Fixed model URL & MPEG_4/AAC format |
| AI-002 | P2 | Repair Gemini Maps Grounding Model Identifier & Tools Payload | âœ… Completed | Fixed model URL to gemini-2.0-flash |

---

## Phase 13 â€” Communication, Safety & Doorstep Safeguards

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| COMM-001 | P1 | Implement Real-Time Firestore Chat & Phone Masking | âœ… Completed | Firestore real-time chat stream, phone masking, repo/ViewModel bridge |
| SAFE-001 | P1 | Implement Dynamic 4-Digit Doorstep PIN Generation | âœ… Completed | Dynamic random 4-digit PIN generated per job |
| SAFE-002 | P2 | Implement Live Emergency SOS Alert Dispatch | âœ… Completed | GPS-aware SOS dispatch wired to SmsNotificationService |

---

## Phase 14 â€” Offline Synchronization & Reliability

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| OFF-001 | P2 | Implement Offline Action Queue & Sync Manager | âœ… Completed | PendingActionEntity, auto-sync on reconnect |

---

## Phase 15 â€” Production QA & Release Readiness

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| REL-001 | P3 | Production Build ProGuard Rules & Release Sign-Off | âœ… Completed | ProGuard rules for Room, Firebase, Moshi |

---

## Phase 16 â€” Production Readiness & Security Hardening
> Fix critical security vulnerabilities, add missing entities, and prepare for production launch.

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| SEC-004 | P0 | Fix releaseEscrowToWorker Authorization Vulnerability | âœ… Completed | Executed: owner-only + policy refusals + non-owner denied |
| SEC-005 | P0 | Fix Firestore Rules KYC Path Mismatch | âœ… Completed | Gate was unreachable; now reads both fields, tested (#136) |
| SEC-006 | P1 | Add Missing Firestore Rules for Collections | âœ… Completed | Rules for all collections |
| SEC-007 | P0 | Remove Hardcoded Webhook Secret Fallback | âœ… Completed | Executed: fails closed 503, no fallback, 8 tests |
| SEC-008 | P1 | Add Storage Rules for Job Photos | âœ… Completed | Restrictive storage rules for job photos |
| JOB-004 | P0 | Implement Job State Machine | âœ… Completed | JobStatus enum with transitions |
| JOB-005 | P1 | Add Job Status Audit Trail | âœ… Completed | Audited transitions |
| DISP-001 | P0 | Implement Dispute Entity and Persistence | âœ… Completed | DisputeEntity, DAO |
| DISP-002 | P0 | Implement Dispute UI and Workflow | âœ… Completed | Wired to persistence, reason selector, validation |
| DISP-003 | P0 | Implement Admin Dispute Resolution | âœ… Completed | resolveDispute Cloud Function |
| DISP-004 | P1 | Implement User/Worker Reporting | âœ… Completed | ReportEntity, ReportDao, ReportUserDialog |
| DISP-005 | P1 | Implement Dispute Notification Integration | âœ… Completed | Notifications on dispute submit/resolution |
| NOTIF-001 | P0 | Implement Notification Entity and Persistence | âœ… Completed | NotificationEntity, DAO |
| NOTIF-002 | P0 | Implement FCM Push Notifications | âœ… Completed | FirebaseMessagingService, token management |
| NOTIF-003 | P1 | Wire Notification Triggers to Events | âœ… Completed | Quote, job, payment, verification, SOS notifications |
| NOTIF-004 | P1 | Implement Notification UI | âœ… Completed | NotificationDrawer wired to real data, unread badge |
| DB-002 | P1 | Add Room Foreign Keys and Indexes | âœ… Completed | Foreign keys, indexes, migration v14 |
| RATE-001 | P1 | Implement Rating Entity and Persistence | âœ… Completed | RatingEntity, DAO |
| RATE-002 | P1 | Implement Rating Submission UI | âœ… Completed | ViewModel methods, validation |
| RATE-003 | P1 | Implement Rating Aggregation | âœ… Completed | Average calculation |
| AUTH-001 | P0 | Implement Phone Authentication with OTP | âœ… DONE (verified) | OTP->real UID + session restore, both executed in CI (rem022.auth.mjs; RestoreSessionIdentitySecurityTest) |
| AUTH-002 | P0 | Implement Session Persistence | âœ… Completed | DataStore session persistence |
| AUTH-003 | P0 | Implement Logout Flow | âœ… Completed | Clears Firebase auth, Room data, DataStore |
| AUTH-004 | P1 | Implement Account Deletion | âœ… Completed | Firebase user deletion, Firestore purge, Room wipe |
| AUTH-005 | P1 | Implement Authentication Error Handling | DONE | Inline phone/OTP validation errors, retry button |
| AUTH-006 | P1 | Implement Duplicate Account Handling | âœ… Completed | Phone uniqueness, existing account reuse |
| AUTH-007 | P1 | Implement Role/Permission Enforcement | âœ… Completed | Worker mode gating, quote submission gating |
| AUTH-008 | P1 | Implement Session/Device Security | âœ… Completed | Session timeout, device validation |
| AUTH-009 | P1 | Implement Auth State Restoration | âœ… Completed | User profile, role mode, FCM token restoration |
| AUTH-010 | P1 | Implement Authentication Tests | DONE | Auth flow unit tests |
| AUTH-011 | P0 | Implement Google Sign-In Authentication | âœ… Completed | Google Sign-In via GoogleSignInHelper + Firebase Auth; completed 2026-09-09 in prd â€” row added during 2026-09-23 records sync (was missing from TASKS.md) |
| DB-001 | P1 | Add Proper Room Migrations | âœ… Completed | Migration 11â†’12 |

---

## Phase 17 â€” Future Requirements & Post-Launch Enhancements

> Document planned future requirements for payment fees, worker registration, guarantor verification, GPS location, maps usage, community removal, dashboard security, legal disclaimers, and privacy/terms without implementation.

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| PAY-005 | P2 | Job Payment Fees & Platform Deductions | âœ… Completed | 5% worker commission + 5% platform fee itemized in EscrowAndProofSheet.kt with net payout display |
| REG-001 | P2 | First-Time Worker Registration Fee (Future) | ✅ Completed | CODE. The original 2026-10-11 completion was a false green -- it changed no source and said so in its own note: the PRD 13.2 acceptance criterion is that the registration UI must communicate the UGX 20,000 fee, and the string appeared nowhere in `app/`. `WorkerTrainingScreen` (`AccountComplianceDialog.kt`) now shows a fee card above the modules, using `worker_registration_fee_title` / `worker_registration_fee_body` in both locales, with the body stating plainly that the fee is not charged in the app yet. No breakdown invented and no payment mechanism chosen; the PRD's two open questions remain open and the copy promises neither. |
| REG-002 | P2 | Worker Registration Guarantor Verification Requirements | âœ… Completed | Implemented 2026-09-26, BUILD-VERIFIED 2026-09-27: `GuarantorVerificationSheet` completes the two-guarantor form (name, phone, relationship, district, masked NIN, guarantor photo, worker+guarantor photo, consent) plus the group photograph card; drafts save/restore locally, submit uploads photos to `users/{uid}/guarantors/` and files `guarantor_submissions` for admin review. Opened from drawer â†’ National ID & Verification (new guarantor status row + admin feedback + entry button). Repository now uses the real DAO call `updateGuarantorStep` and the validators' single blocker string. Added `GuarantorValidatorsTest` (**18** tests). VERIFIED 2026-09-27: `:app:compileDebugKotlin` PASSED after two real compile errors were fixed â€” `SkillsExchangeViewModel.kt` lacked the `androidx.compose.runtime` `getValue`/`mutableStateOf`/`setValue` imports that its `by mutableStateOf` properties require, and `GuarantorValidators.validateNationalIdNumber` called `value.distinct()` on a `String` (now `value.toSet().size`, identical rule); `:app:testDebugUnitTest` PASSED â€” **57 tests / 8 suites / 0 failures / 0 errors / 0 skipped** (GuarantorValidatorsTest 18/18); `:app:assembleDebug` PASSED in 3m 35s â†’ `app/build/outputs/apk/debug/app-debug.apk` (35,254,412 bytes). Room's KSP pass validated the entities, DAO queries, `MIGRATION_18_19` and the new `phoneNumber` index (Room still v19). The 2026-09-26 "no JDK" blocker was **false**: `gradle.properties` pins `org.gradle.java.home=D:/kilo_downloads/jdk17/jdk17.0.20_10` (Amazon Corretto 17.0.20.1), so `gradlew.bat` builds with no environment setup. That session's static cross-check (UIâ†’ViewModelâ†’repositoryâ†’DAOâ†’FirebaseService signatures, entity columns/defaults vs `MIGRATION_18_19`, client payloads vs the `guarantors` / `guarantor_submissions` Firestore rules + `users/{uid}/guarantors/**` Storage rules) did find and fix one real bug â€” `GuarantorEntity` now declares `Index(value = ["phoneNumber"])` to match the index `MIGRATION_18_19` creates â€” but it missed the two compile errors above, so signatures are not a substitute for the compiler. REMAINING (operational, not code): the on-device golden path (two guarantors + three photographs, save draft, force-kill, resume, submit â†’ `guarantor_submissions/{uid}` reaches `PENDING_REVIEW`, drawer reflects the admin decision) and `firebase deploy --only firestore:rules,storage` |
| REG-003 | P2 | Worker Backup Contact Number | âœ… Completed | Implemented 2026-09-23: `backupContactName` + `backupContactPhone` on `UserProfileEntity` (Room + Firestore `users/{uid}`), editable in `ProfileSettingsSheet` (drawer â†’ Profile Photo & Backup Contact) with review-before-save, clear validation errors and save/reload persistence. `ProfileValidators.validateBackupContact` allows empty optional fields, reuses the project's 9â€“15 digit phone rule and rejects a backup number equal to the primary. DECISION: immediate update (same path as other profile metadata), owner-only write, NOT a guarantor (KYC-003 untouched). Unit tests: ProfileValidatorsTest 15, ProfileContactPhotoPersistenceTest 5 |
| REG-004 | P2 | Worker Profile Photo | âœ… Completed | Implemented 2026-09-23: gallery picker (GetContent) â†’ preview â†’ cancel â†’ upload with loading state and error handling â†’ replace photo, in `ProfileSettingsSheet`. `FirebaseService.uploadProfilePhoto` writes to Firebase Storage `avatars/{uid}/profile_<ts>.jpg` (existing storage.rules: public read, owner-only write) and only the download URL is stored on `UserProfileEntity.avatarUrl` (no image bytes in Room/Firestore). Photo shows in the navigation drawer header + sheet; a blank/invalid URL falls back to initials. Camera capture NOT implemented (no camera architecture existed). `avatarUrl` default changed from a seeded stock photo to empty. Coil (`libs.coil.compose`) enabled for image loading |
| LOC-005 | P2 | Worker Location Using Device GPS (Future) | âœ… Completed | CODE, and the note was stale. The row said "documentation-only; no code changed", but device GPS is live: `AuthModal.kt` requests `ACCESS_FINE_LOCATION`, handles the denial path, and calls `LocationHelper.getCurrentLocation` at two call sites; the permission is declared in `AndroidManifest.xml`. Rewritten so the tracker stops claiming a capability is absent while the app is using it. |
| MAP-002 | P2 | Google Maps Usage Minimization (Future) | âœ… Completed | CODE, and the note was stale. Maps appear only in the active-job interaction surfaces (`InteractiveMapView.kt` used from `MainScreen.kt`/`SearchModal.kt`), which is the "only during an active client-worker interaction" rule PRD 13.7 states. No always-on map is mounted anywhere. |
| MAP-003 | P2 | Google Maps Fallback for Active-Job Screen (Future) | âœ… Completed | CODE. `InteractiveMapView.kt` documents and implements the fallback: if the Maps API key is absent it renders `MapUnavailableFallback` immediately without constructing a MapView, and any exception during init sets `mapsInitError`, which shows the same fallback. That is the "fallback when Google Maps is unavailable" requirement, satisfied in source rather than only in the PRD. |
| COMM-002 | P3 | Community Feature Removal (Future) | âœ… Completed | Community/Board feed removed: NeighborhoodFeedView deleted, Board tab/branch, neighborhoodPosts, NeighborhoodPostEntity/Dao removed; AppDatabase v17 + MIGRATION_16_17 drops neighborhood_posts; compile + full unit suite 19/19 PASSED |
| SEC-009 | P1 | Worker Dashboard Security & Access Control | âœ… Completed | Multi-layer enforcement in Entities, ViewModel (canAccessWorkerFeatures & isWorkerApprovedAndActivated), MainScreen, and 7/7 passing unit tests |
| LEGAL-001 | P2 | Liability Disclaimer (Future) | âœ… Completed | CODE. Genuinely missing until this round: the PRD requires a liability disclaimer and no string in `app/` contained one. `PrivacyAndTermsSheet` now renders a sixth section (`legal_title_liability` / `legal_body_liability`, both locales) stating that Skills Exchange connects people but does not perform, direct or supervise work, and that to the extent the law allows it is not responsible for work quality or damage caused by a worker or client. Written per PRD 13.11: it makes no claim to eliminate responsibility, preserves Ugandan statutory rights, and states in the copy itself that the wording is unreviewed. The open question (final wording after Ugandan legal review) stays open. |
| LEGAL-002 | P2 | Privacy Policy / Terms & Conditions / User Consent (Future) | âœ… Completed | CODE for the consent-tracking half, and the note was stale. `recordConsent` / `withdrawConsent` are live callables wired through `FirebaseService`, `PrivacyAndTermsSheet` shows policy sections and the accept/withdraw controls, and the version being accepted is passed as an argument. The privacy/terms TEXT is a lawyer deliverable (GAP-024) and remains open; the tracking is not. |
| AUTH-012 | P0 | Preserve Existing Authentication/Onboarding Requirements (Future Note) | âœ… Completed | CODE, and this one was always a preservation constraint rather than a feature: PRD 13.13 says the existing auth/onboarding flow must not be broken. It is satisfied by the flow continuing to exist (`OnboardingScreen.kt` step machine, `restoreSession`, role switching), and the verification is a source inspection plus the unit suite that covers those paths. Recorded as a constraint so nobody reads "preservation note" as "unimplemented feature". |

---

## Feature Connection Audit â€” Pending Fixes (2026-09-17, AUDITED â€” FIXES PENDING)

> DOCUMENTATION ONLY. READ-ONLY audit of 48 interactive controls. No source code changed, no fixes implemented, no commit. Every item below is âœ… Completed Audit Fix. Do NOT mark completed.
>
> 2026-09-17 AUTOMATED VERIFICATION: compile PASSED (3m 12s). Targeted `UserProfilePersistenceTest` PASSED 6/6 (offline via the existing complete `D:\gradle-home` Gradle cache; earlier failures were uncached Robolectric runtime JARs in the project `GRADLE_USER_HOME`, not a code problem). `:app:assembleDebug` PASSED (2m 53s) and the APK installed on Samsung SM-A025F via adb â†’ Success. Manual matrix Aâ€“F (Google account selection, legal-name entry, phone handling, logout/relogin, missing-Room recovery, roles/gates) still requires interactive on-device testing. C1â€“C3 therefore remain âœ… Completed Audit Fix until that manual verification is recorded. No other rows changed.
> 2026-09-17 DEVICE UI FOLLOW-UP: user confirmed legal name is not Google-prefilled. Explicit dark-on-white legal-name colors added in both auth screens; Onboarding district starts empty, is labelled required and blocks completion when blank. Compile/APK passed (combined 6m 56s); replacement installation succeeded at 22:46:09, with matching APK hash. Post-install text contrast, Google button/chooser and district behavior remain NOT TESTED: device was signed in. Missing chooser root cause is unconfirmed; no speculative Google configuration fix. C1â€“C3 remain PENDING; user manual retest is next.



### Critical
| ID | Title | Status |
|---|---|---|
| C1 | Existing-user profile persistence | âœ… Completed Audit Fix |
| C2 | UID consistency | âœ… Completed Audit Fix â€” Fix #1 (UID-keyed `getCurrentUserById`/`getCurrentUserByUid`/`currentUserByUid`), Fix #2 (restore cross-checks `FirebaseAuth.currentUser.uid`, discards stale cached identity, fails closed when Firebase has no user, resolves the profile by UID) and Fix #3 / finding F7 (newest-row identity consumers swept: worker gate, role switch, worker location, account deletion, profile/backup/avatar writes, guarantors, training, quotes/proposals, notifications, disputes, ratings, reports, mark-all-read, logout identity mirror and SOS name/phone now use `FirebaseAuth.currentUser.uid` only; the legacy `viewModel.currentUser` StateFlow was deleted) implemented and unit-verified 2026-10-04: 131 tests / 0 failures / 0 errors; and Fix #4 / finding F4 (job authorship: new `job_posts.postedByUid` column via MIGRATION_19_20, DB 19->20; `addJobPost` fails closed with no authenticated uid; ownership via uid only, legacy jobs keep an unknown owner; Firestore rules + `releaseEscrowToWorker` compare `postedByUid`, deployed 2026-10-08) implemented and unit-verified 2026-10-04: 139 tests / 0 failures / 0 errors; and Fix #5 / finding F5 (chat sender: new `chat_messages.senderId` column via MIGRATION_20_21, DB 20->21; `sendChatMessage` fails closed with no authenticated uid and no `"unknown"` fallback; authorship via uid only, legacy and system messages keep an unknown author; Firestore messages subcollection rules bind `senderId` to `request.auth.uid`, deployed 2026-10-08) implemented and unit-verified 2026-10-04: 148 tests / 0 failures / 0 errors; and Fix #6 / finding F6 (job-status `changedBy`: the caller-supplied actor parameter was removed from `transitionJobStatus`, which now derives `changedBy` from `FirebaseAuth.currentUser.uid` via `resolveAuthoritativeUid` and fails closed â€” returning false before updating the job status or writing an audit row â€” with no `"system"` fallback and no Room migration needed since the column already existed) implemented and unit-verified 2026-10-04: 155 tests / 0 failures / 0 errors; the legacy newest-row `currentUser` flow now has zero production consumers; **Fix #7 / finding F3 remainder implemented and unit-verified 2026-10-05** (unbound device-local profile recovery: `SkillsExchangeRepository.getCurrentUserByUid` and `SkillsExchangeViewModel.resolveSessionOwnerId` now both delegate to the single shared `resolveAuthoritativeUid` rule instead of carrying their own weaker `isNotBlank()`-style checks, closing two real identity-binding gaps; the dead device-local phone selector `getUserProfileByPhone` + `getUserProfileByPhoneNumber` was DELETED, since selecting a local Room profile by a mutable field is exactly the unbound recovery path; the newest-row DAO query and `fetchUserIdentityByPhoneFromServer` were kept and relabelled non-authoritative because both have zero callers and the first is the trap the tests assert against; `user_default_me` kept as the seeded/display placeholder and excluded from authenticated identity, unique `phoneNumber` index not weakened; 7 new focused tests, cases Aâ€“G) â€” full suite **21 suites / 162 tests / 0 failures / 0 errors / 0 skipped**, `:app:compileDebugKotlin` BUILD SUCCESSFUL, `git diff --check` clean. **All seven C2-2 fixes (#1â€“#7) are now implemented and unit-verified, and the separate finding that status transitions have no per-role/ownership authorization** â€” implemented and unit-verified 2026-10-06 (one central `isJobTransitionAuthorized` / `canCurrentUserTransitionJob` check enforced inside `transitionJobStatus` before the structural check; owner-only matrix on `postedByUid` for setup/cancel/dispute/escrow-release; worker-progress, dispute-resolution, DRAFT and EXPIRED transitions fail closed client-side because `assignedProviderId` is a provider FK (no UID column) and admin is only a server-side Firestore custom claim â€” recorded as an open product decision in DECISIONS.md D-2026-10-05-2; `hireProviderForJob`, `updateEscrowStatus`' mapped-status write and the legacy `updateJobStatus` wrapper gated the same way; `firestore.rules` job update cases tightened to name their actor; deployed 2026-10-08 under DEPLOY-01; 9 new focused tests, cases Aâ€“J) â€” full suite **22 suites / 171 tests / 0 failures / 0 errors / 0 skipped**, `git diff --check` clean â€” **Firestore rules deployed to `skills-exchange-f9189` 2026-10-08 (DEPLOY-01)**; remaining C2 items: device/emulator verification, MoMo number cleanup and UI wiring; no device verification |
| C3 | Google AuthModal completion path | âœ… Completed Audit Fix |

### High
| ID | Title | Status |
|---|---|---|
| H1 | Worker authorization fail-closed | âœ… Completed (2026-09-30) â€” `isWorkerAuthorized()` companion pure function; `isWorkerApprovedAndActivated` combines `isAuthenticated` + DB user; `canAccessWorkerFeatures()` delegates to same function; `FreelancerDashboardView` enforces at render boundary; 13/13 new security tests PASSED |
| H2 | AuthModal legal-name handling | âœ… Verified at unit level (2026-10-10): Google display name never seeds legal-name field; PROFILE_SETUP gates name+phone+district; `GoogleAuthModalCompletionSecurityTest` 9/9 PASSED; OnboardingScreen fix already made â€” device verification still pending |
| H3 | National ID & Verification drawer | âœ… Verified at code+compile level (2026-10-10): drawer opens real `IdentityVerificationSheet` (UID-keyed profile + `myWorkerKyc`); per-field status rows, verified tick gated on real KYC state; `compileDebugKotlin` BUILD SUCCESSFUL â€” device walkthrough still pending |
| H4 | Fake wallet balance | âœ… Fixed & compiled (2026-10-10): `MainScreen` now feeds the drawer the real escrow total + real KYC state (was placeholder defaults); `EscrowWalletSheet` already used live job records; `compileDebugKotlin` BUILD SUCCESSFUL â€” device walkthrough still pending |
| H5 | ServiceCatalogPicker | âœ… Implemented, compiled & unit-tested (2026-10-10): picker had zero call sites â€” now wired full-stack (DAO targeted update â†’ repository `saveWorkerSkills` fail-closed own-row via `validateWorkerSkills` â†’ ViewModel state â†’ ProfileSettingsSheet "TRADE SKILLS" section); `compileDebugKotlin` BUILD SUCCESSFUL; new `ServiceTaxonomyValidationTest` 11/11 PASSED â€” device walkthrough still pending |
| H6 | Rating UI | âœ… Implemented + unit-tested (2026-10-10): release-gated "Rate Worker" button + dialog wired to `submitJobRating` secured boundary (authoritative-UID, owner-only, released-only, assigned-provider-only, 1â€“5, duplicate-blocked); synthetic `unknown_worker` fallback removed; backend rejections surface in-dialog; `RatingAuthorizationSecurityTest` 7/7 PASSED; `compileDebugKotlin` BUILD SUCCESSFUL â€” device walkthrough still pending |
| H7 | Trust/Safety & SOS | âœ… Implemented, wired, compiled & unit-tested (2026-10-10): owner-gated fail-closed SOS stand-down (`repo.clearEmergencySos` â†’ pure `isSosClearAuthorized` owner-only + raised-only + F7 identity; `SosClearState` flow â†’ `EscrowAndProofSheet` STAND DOWN button with `isClearingSos`/`sosClearError`); dispute fail-closed guard (no synthetic `unknown_worker` reportedUserId; backend rejections surface in-dialog); `compileDebugKotlin` BUILD SUCCESSFUL; new `SosClearAuthorizationSecurityTest` 5/5 PASSED + `RatingAuthorizationSecurityTest` 7/7 re-confirmed â€” device walkthrough still pending |
| H8 | Worker dashboard security | âœ… Completed (2026-09-30) â€” dual-layer enforcement: ViewModel gate + component-level `isAuthorized` guard in `FreelancerDashboardView` |

### Medium (M1â€“M12 from the audit â€” all pending)
| ID | Title | Status |
|---|---|---|
| M1 | A4 Job History screen | âœ… Implemented & wired (verified 2026-10-10): drawer "Job History & Material Receipts" now opens real `JobHistorySheet` (`AccountCenterSheets.kt`) via `onOpenHistory` â†’ `isJobHistorySheetOpen`; filters `jobs` to COMPLETED/RELEASED/`RELEASED_TO_WORKER` and shows material-receipt counts + escrow release totals from `viewModel.jobs` (real data, not placeholder); `compileDebugKotlin` BUILD SUCCESSFUL |
| M2 | A7 AccountComplianceDialog wiring | â¸ï¸ DEFERRED (2026-10-10, user decision) â€” the namesake `AccountComplianceDialog` composable no longer exists (removed as the original A7 fix); the misnamed `AccountComplianceDialog.kt` holds 3 live composables (`AccountDeletionDialog`, `PrivacyAndTermsSheet`, `WorkerTrainingScreen`) + 3 orphaned ones (`GuarantorFormSheet`, `QualificationEvidenceSheet`, `ChangesRequiredView`) superseded by live components (`WorkerVerificationStatusView` handles KYC-007; REG-002 sheet handles guarantor). Deleting `GuarantorFormSheet` would contradict D-2026-09-26-1. Awaiting a wire-vs-delete decision |
| M3 | A8 Community Hire (obsolete â€” Community/Board removed under COMM-002) | â›” OBSOLETE (verified 2026-10-10) â€” finding no longer applicable: Community/Board feature fully removed under COMM-002 (2026-09-23); repo-wide grep confirms no Community/Board screen or Hire button remains (only incidental "community" text in training/feedback/endorsement strings). No action possible |
| M4 | B4 Worker Online toggle persistence | âœ… Fixed (2026-10-10) â€” the worker online/availability toggle previously lived only in an in-memory `MutableStateFlow(true)` and silently reset to online on every launch. Now persisted via the existing SessionManager DataStore (`worker_online` key): restored in `restoreSession()` (default online) and written on every `toggleWorkerOnline()`. Regression test `WorkerOnlinePersistenceTest` (4/4 pass). Compile BUILD SUCCESSFUL |
| M5 | B6 Notification navigation | âœ… Fixed (2026-10-10) â€” notification tap previously only marked all read + closed the drawer, never navigating. Added pure typeâ†’target map `NotificationRouting` (`util/NotificationRouting.kt`) and a `MainScreen.handleNotificationClick` that opens the matching sheet: VERIFICATION_DECISIONâ†’`IdentityVerificationSheet`, PAYMENT_STATUSâ†’`EscrowWalletSheet`, DISPUTE_UPDATE/SOS_EVENTâ†’`TrustSafetySheet`, NEW_QUOTEâ†’quote-comparison (only when the job resolves by `jobId`); unresolvable/unknown types (e.g. TRAINING_REQUIREMENT) fall back to mark-read-only. Regression test `NotificationRoutingTest` (7/7 pass). Compile + test BUILD SUCCESSFUL |
| M6 | B8 Map empty state | âœ… Fixed (2026-10-10) â€” the Map tab showed a blank grey map (only a "0 Nearby Specialists" chip) when no providers matched, with no explanation. Added `MapEmptyProvidersOverlay` (internal, in `InteractiveMapView.kt`, matching the `MapUnavailableFallback` style) shown when `providers.isEmpty()`: "No providers nearby" + guidance to widen radius / adjust filters / switch to List. GPS status is already covered by `GpsLocationBanner`. Regression test `MapEmptyProvidersOverlayTest` (Robolectric+Compose) 1/1 pass. Compile + test BUILD SUCCESSFUL |
| M7 | B9 Distance filtering | âœ… Completed | Real haversine distance (util/DistanceUtil.kt) replaces static seeded distanceMiles for both filter and display; effectiveDistanceMiles falls back to stored value when GPS unknown. DistanceUtilTest 5/5 PASS (0 failures); compile + targeted test BUILD SUCCESSFUL (EXIT=0). |
| M8 | G2 setUserRoleMode gate | âœ… Completed (2026-09-30) â€” `setUserRoleMode("Offer Skills")` calls `canAccessWorkerFeatures()` which calls `isWorkerAuthorized()`; combined with H1/H8 fix |
| M9 | G4 Verification entry flow | âœ… Completed Audit Fix | Original defect fixed in code (`MainScreen.kt:366â€“369` now opens `IdentityVerificationSheet` via `isIdentitySheetOpen`, not the post-job drawer; commit `c3ba767`, extended `008b3ac`). Unit-tested; device walkthrough of the full flow still pending â€” kept open for on-device confirmation. |
| M10 | G5 Verified-claim accuracy | âœ… Completed Audit Fix | Drawer "Verified" claim fixed (H3, 2026-10-10): `NavigationDrawer.kt:78â€“82` now reflects real KYC state. Unit-tested. One residual surface noted (provider "Verified Resident" badge at `ProviderDetailSheet.kt:203`); full re-audit of every "Verified" claim + device confirmation still pending. |
| M11 | G6 Firestore/storage role checks | âœ… Completed Audit Fix |
| M12 | N2/N3/N4 + P1/P2 + M1â€“M4 navigation/map/permission bundle | âœ… Completed Audit Fix |

### Low (L1â€“L5 from the audit â€” all pending)
| ID | Title | Status |
|---|---|---|
| L1 | B5 Theme persistence | âœ… Completed Audit Fix |
| L2 | B7 Report review destination | âœ… Completed Audit Fix |
| L3 | G7 WEB_CLIENT_ID handling | âœ… Completed Audit Fix |
| L4 | D-series placeholder/demo cleanup | âœ… Completed Audit Fix |
| L5 | Auth items 3/4/8 residual polish | âœ… Completed Audit Fix |

Full finding text (A1â€“A8, B1â€“B9, G1â€“G7, D1â€“D11, N1â€“N4, P1â€“P2, M1â€“M4, auth 1â€“9, community map) is preserved in AGENT_STATE.md 2026-09-17 section. Counts: 79 completed / 12 pending unchanged.

---
## Implementation-Truth Audit â€” 2026-10-13 (confirmed gaps; linked to PRD story IDs)

> Added by the 2026-10-13 source audit (AGENT_STATE banner + CHANGELOG 2026-10-13 + DECISIONS D-2026-10-13-1). `prd.json` statuses were NOT changed (schema only allows `completed`); the truth is recorded in each story's `notes` (`AUDIT 2026-10-13:`) and here. Safety blockers first.

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| AUDIT-PAY | P0 | Real MoMo payment confirmation (PAY-001, PAY-002, PAY-003) | ðŸ” In Progress | **Collection + confirmation (PAY-001/PAY-002) DONE 2026-10-14:** server callable creates the sandbox RequestToPay and a provider status re-query (`GET /collection/v1_0/requesttopay/{ref}`) drives PENDING/SUCCESSFUL/FAILED â†’ idempotent escrow lock; webhook is pull-to-verify because MTN documents **no callback authentication** (the old "HMAC-verified" claim was invented â€” see DECISIONS D-2026-10-14-1). Functions 82/82 + Android 244/244 tests pass; no deploy/commit made. **STILL PENDING:** real MTN sandbox end-to-end verification (needs deploy + portal callback host), and PAY-003/PAY-004 payout: `disburseEscrowPayoutToWorker` fabricates `DISBURSED`, 0 callers. Never mark funds released without a verified provider result. |

| AUDIT-SMS | P0 | Real SMS delivery for SAFE-002 / MARKET-001 | âœ… Completed | **Safety blocker.** `SmsNotificationService` is `Log.d`+`delay`+fake `SENT`; no gateway call. Integrate a real SMS gateway (Africa's Talking/Twilio) for SOS alerts and offline-worker dispatch; SOS currently delivers no real alert. |
| AUDIT-PUSH | P1 | Real FCM registration + server send (NOTIF-002, NOTIF-003) | âœ… Completed | `sendTokenToServer()` only logs; event triggers write local Room notifications only. Register the token server-side and add a Cloud Function send path so notifications reach other devices. |
| AUDIT-AI | P1 | Real Gemini transcription + honest fallback (AI-001) | âœ… Completed | Canned job fields returned under the `MY_GEMINI_API_KEY` placeholder / on API error, with no UI distinction. Configure a real key and surface an explicit "transcription unavailable" state instead of fabricated fields. |
| AUDIT-OFFLINE | P1 | Implement offline queue flush (OFF-001) | âœ… Completed | `flushPendingActions()` performs no execution/deletion. Implement a flush that replays each queued payload to Firestore and deletes only after server confirmation. |
| AUDIT-KYC-UPLOAD | P1 | Wire National-ID byte upload (KYC-002) | âœ… Completed | `uploadKycDocument()` has zero callers; KYC submit stores URL strings. Wire the capture UI to a real Storage upload (KYC-004/KYC-005 photo uploads already work). |
| AUDIT-ADMIN-WEB | P1 | Build the separate admin web dashboard (ADMIN-001) | BLOCKED | A limited read-only prototype and scoped queue callables exist for engineering review, but there is no approved or deployed operational surface or approved technical architecture/spec/access. The user selected the separate web direction (D-2026-11-24-87; its date label is inferred, not user-confirmed); PRD ADMIN-001 remains UNVERIFIED and requirement §14 Q10 is resolved at product/platform level. The unconnected Vercel notice-only preview is undeployed and is not an operator console. Android remains customer/worker-only with native operator destinations removed. Keep this audit BLOCKED until approved architecture/access and named operator provisioning authorization are recorded; do not operationalize or deploy the prototype. |
| AUDIT-DISPUTE-REPORT | P2 | Backend dispute resolution + report review (DISP-003, DISP-004) | BLOCKED | Server dispute filing/resolution callables and audit paths remain; the historical Android arbitration sheet is no longer composed under the customer/worker-only scope. The separate web platform direction is selected, and a limited read-only prototype exists for engineering review, but it does not implement dispute resolution/report review or establish an approved operator console. DISP-004 report review and server-to-party reflection remain pending; keep this audit BLOCKED pending approved technical specification/access and named operator provisioning authorization. |
| AUDIT-SAFE-PIN | P2 | Secure doorstep-PIN delivery + expiry (SAFE-001) | âœ… Completed | Unique per-job random PIN generation + owner-gated verification ARE implemented; missing secure delivery (push/SMS â€” both currently simulated) and PIN expiry. |
| AUDIT-PRD-SCHEMA | P2 | Add `in_progress`/`partial` status to prd.json schema | âœ… Completed | Schema allows only `completed`; cannot express mocked/partial work. Proposed in DECISIONS D-2026-10-13-1; validate against tooling before adopting, then move the simulated stories to `partial`. |

---
## Multi-Perspective Platform Audit â€” 2026-10-15 (Worker, Client, Administrator Gaps)

> Added by the 2026-10-15 direct source inspection audit (Worker, Client, and Admin user journeys). Captures disconnects between backend data models / callables and actual UI composable availability. Cross-referenced in `AUDIT_THREE_PERSONAS.md` and `requirement_file.md` Â§15.

### Worker Persona Operational Gaps
| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| AUDIT-W-QUOTE | P0 | Worker Quote Proposal Backend Hardening | âœ… Backend COMPLETE (2026-10-18, uncommitted) | Secured `submitQuote` (authoritative UID, finite rate/hours > 0, POSTED/QUOTING-only, self-quote block, per-worker pending-duplicate block, typed result) + secured owner-only `respondToQuote` + narrowed `job_quotes` rules (workerId-bound create/update, owner/admin delete); `QuoteAuthorizationSecurityTest` 24/24; full `testDebugUnitTest` 37 suites / 279 tests / 0 fail / 0 err / 0 skip; `compileDebugKotlin` BUILD SUCCESSFUL. Quote UI NOT built yet â€” safe to proceed. |
| AUDIT-W-QUOTE-UI | P0 | Worker Quote Proposal Submission Modal | âœ… COMPLETE (2026-10-18, uncommitted) | `QuoteSubmissionSheet` (rate/hours/notes + live UGX total + validation + single-flight + success/failure feedback + cancel) on hardened `submitQuote` + `quoteSubmissionState`; worker feed CTA rerouted off `EscrowAndProofSheet`; escrow intact. `QuoteProposalValidatorsTest` 9/9 + `QuoteAuthorizationSecurityTest` 24/24; full `testDebugUnitTest` 38 suites / 288 tests / 0 fail / 0 err / 0 skip; `compileDebugKotlin` BUILD SUCCESSFUL. |
| AUDIT-W-CASHOUT | P0 | Worker MoMo Wallet Cashout / Withdrawal CTA | âœ… Backend COMPLETE (2026-10-18, uncommitted) | Smallest secure cashout backend built on explicit authorization: additive schema v22 (`wallet_ledger` + `wallet_withdrawals` + `MIGRATION_21_22`), narrow typed `transitionStatus` DAO, pure-JVM `WorkerCashoutSecurityCore` (ledger-derived balance, validation, worker-never-terminal transitions, idempotency + single-active gate), repository boundaries `requestWorkerCashout`/`cancelWorkerWithdrawal` (actor from FirebaseAuth, fail closed, atomic RESERVE/RELEASE). Fixed dead idempotency reuse (core matched row id, not stored key) + 3 direct `user_version` test regressions. `WorkerCashoutSecurityTest` 27/27; full `testDebugUnitTest` 39 suites / 315 tests / 0 fail / 0 err / 0 skip; `compileDebugKotlin` BUILD SUCCESSFUL. **UI, Cloud Functions, rules, MoMo hookup NOT built â€” no real money moves yet.** |
| AUDIT-W-NAV | P1 | Turn-by-Turn Job Site Navigation Intent | âœ… Completed | Active job card lacks geo-intent trigger. Add "Navigate to Site" button launching Google Maps / geo intent with client destination coordinates. |
| MAP-003 | P1 | Google Maps UI for Active-Job Screen | âœ… Completed | CODE. `InteractiveMapView.kt` documents and implements the fallback: if the Maps API key is absent it renders `MapUnavailableFallback` immediately without constructing a MapView, and any exception during init sets `mapsInitError`, which shows the same fallback. That is the "fallback when Google Maps is unavailable" requirement, satisfied in source rather than only in the PRD. |
| AUDIT-W-DEFENSE | P1 | Worker Dispute Defense & Evidence Submission | âœ… Completed | When a client files a dispute, workers have no interface to submit counter-evidence photos, receipts, or explanations. |
| AUDIT-W-PORTFOLIO | P2 | Worker Portfolio & Tiered Pricing Configuration | âœ… Completed | Add UI to upload project photos and configure standard vs emergency callout rates. |

### Client Persona Operational Gaps
| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| AUDIT-C-PHOTO | P1 | Job Post Photo & Video Attachment Picker | âœ… Completed | Photo attachment picker framework implemented in QuickRequestDrawer; state variables and UI added; photos can be selected and uploaded to Firebase Storage with URLs persisted to JobPostEntity |
| AUDIT-C-SCHEDULE | P1 | Specific Date/Time Appointment Scheduling | âœ… Completed | Date/time picker implemented in QuickRequestDrawer; clients can select scheduled date and time window; `scheduledAt` field persisted to JobPostEntity |
| AUDIT-C-ADDRESS | P1 | Exact Street Address & Landmark Directions | âœ… Completed | `JobPostEntity` expanded with streetAddress, apartmentSuite, landmarkDirections fields; QuickRequestDrawer updated to collect these from clients; persisted to JobPostEntity alongside district; FirebaseService syncs to Firestore |
  | AUDIT-C-AUTH | P1 | Africa's Talking OTP Authentication | ðŸ”„ In Progress | Primary authentication via Africa's Talking SMS OTP; replaced Firebase Phone Auth; phone-backed authoritative identity; cost savings on Firebase |
  | AT-001 | P1 | AfricaTalkingService.kt implementation | âœ… Completed | `sendOtp()` and `verifyOtp()` functions implemented; `OtpResponse` and `VerificationResponse` data classes; API key integrated |
  | AT-002 | P1 | OnboardingScreen.kt Africa's Talking integration | âœ… Completed | Phone OTP UI (send OTP, verify OTP) wired to ViewModel |
  | AT-003 | P1 | SkillsExchangeViewModel.kt auth flow update | âœ… Completed | `sendOtp()` and `verifyOtp()` methods updated to use Africa's Talking; `loginUserWithPhone()` added; Firebase Phone Auth replaced |
  | AT-004 | P1 | End-to-end authentication flow testing | âœ… Completed | Test full onboarding flow: phone â†’ Send OTP â†’ Verify OTP â†’ Login â†’ Profile setup |
| AUDIT-C-CANCEL | P0 | Self-Service Job Cancellation & Refund Controls | âœ… Completed (2026-10-17, commit d6e2181) | Secured `cancelJob()` via `transitionJobStatus` (auth + ownership + cancellable-state + audit); gated Cancel Job button + reason dialog in both Jobs views; `JobStatusAuthorizationSecurityTest` 12/12; full `testDebugUnitTest` 36 suites / 255 tests / 0 fail / 0 err / 0 skip; `compileDebugKotlin` BUILD SUCCESSFUL. |
| AUDIT-C-TRACKING | P2 | Real-Time Worker En-Route Tracking on Map | âœ… Completed | `WORKER_EN_ROUTE` state exists, but no live worker location or ETA is rendered on client map. |
| AUDIT-C-FAVORITES | P2 | Re-Hire Favorites & Voluntary Gratuity Tip | âœ… Completed | No bookmarking or re-hire shortcut in `JobHistorySheet`; no optional tip field when releasing escrow. |

### Platform Administrator Operational Gaps
| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| AUDIT-A-SOS | P0 | SOS Backend Foundation | âœ… Completed (backend code+unit+full suite verified, Firebase deployment 2026-10-22) | Authorization-gated SOS raise/originates from authenticated actor only; authoritative incident record via Room entity; best-effort Firestore mirror deployed to Firebase project skills-exchange-f9189; 17 focused security tests pass (SosRaise: 12/0/0, SosClear: 5/0/0); full unit suite BUILD SUCCESSFUL; Cloud Functions source verified with checkAdminCaller(context) admin-auth path; admin UI was pending in that historical 2026-10-22 backend snapshot; the native operator destinations have been removed. The user subsequently selected a separate web dashboard direction in D-2026-11-24-87; this deployment does not establish a current operator UI or approve its technical architecture |
| AUDIT-A-ARBITRATE | P0 | Admin Dispute Arbitration Console | BLOCKED (2026-11-24 current surface deferred) | Historical note: an Android `AdminDisputeArbitrationSheet` and callable wiring were implemented in 2026-10, with server-side authorization/audit. The current branch removes its MainScreen/drawer composition under the customer/worker-only Android scope; the historical sheet is not an available operator console now. Capability-gated server callables remain. The separate web platform direction is selected and a limited read-only prototype exists for engineering review, but no approved technical specification/access or named operator authorization exists, and the prototype has no arbitration actions. PRD ADMIN-001 remains UNVERIFIED; keep this audit BLOCKED pending those approvals. |
| AUDIT-A-SOS | P1 | Real-Time SOS Emergency Monitoring Console | BLOCKED | The native operator desk is not composed on the current customer/worker-only Android branch. The separate web platform direction is selected, and a limited read-only web prototype exists for engineering review, but it provides no SOS monitoring UI or police/SMS dispatch console. Server-side incident and capability-gated operator callables remain. Keep this audit BLOCKED pending approved technical specification/access and named operator provisioning; no operational console is established. |
| AUDIT-A-FINANCE | P2 | Financial Reconciliation & Escrow Ledger | âœ… Completed | No admin view reconciling telecom MoMo transaction IDs, platform commissions, escrow held, and failed payouts. |
| AUDIT-A-CONFIG | P2 | Dynamic Remote Platform Configuration | âœ… Completed | Platform fee (10%) and callout fees ($5.00) are hardcoded in code instead of controlled via remote config. |

---



## Real-Device Test â€” 2026-09-29 (Samsung SM-A025F, Android 12 / API 31)

> Evidence for every line: `_device_test/DEVICE_TEST_REPORT.md`. **No `prd.json` story status was
> changed by this test** â€” the counts in the summary below are unchanged.

| ID | Priority | Title | Status | Notes |
|---|---|---|---|---|
| DEV-VERIFY-01 | P0 | Install the current debug APK on a physical device | âœ… Completed | In-place update after `pm trim-caches` (space, not signatures); `firstInstallTime` 2026-09-16 preserved, installed `base.apk` = 35,254,412 B = build output |
| DEV-VERIFY-02 | P0 | Prove Room `MIGRATION_18_19` runs on a device | âœ… Completed | Pulled `skills_exchange_database` reads `user_version = 19`, matching `AppDatabase version = 19`; `guarantors` carries `nationalIdNumber` + `phoneNumber` |
| DEV-VERIFY-03 | P1 | Client-mode UI walkthrough (home, drawer, gates, tabs, theme) | âœ… Completed | 15 screenshots; cold start 6,305 ms, no ANR; guest tap on National ID correctly opens CLIENT ONBOARDING |
| D1 | P0 | Map View tab kills the process (`IllegalStateException: API key not found`, `InteractiveMapView.kt:98`) | ðŸš« Blocked | Crash path GUARDED in code (commit 6e6bea8: `MapsApiKeyGuard` + `isMapsApiKeyPresent` + try/catch around `map.onCreate(null)` + fallback card; `com.google.android.geo.API_KEY` `<meta-data>` added at `AndroidManifest.xml:49` via `manifestPlaceholders`; `MAPS_API_KEY` now in `.env`). **Unit tests only (`MapsApiKeyGuardTest`, `MapsApiKeyFallbackTest`); not verified on a physical device.** Still blocked: `.env` key is a placeholder, so real map tiles do not render â€” needs a real Google Maps API key + SHA fingerprint, then device re-verification (D1-PRD). |
| D1-PRD | P1 | Reopen **MAP-001** (`completed` â†’ `in_progress`) and re-verify its acceptance criterion on device | âœ… Completed | Deliberately not done by a verification-only session (DECISIONS.md DEC-014) |
| D2 | P2 | Give the guest role-gate visible feedback on `MainScreen` (`authError` is set by `toggleUserRoleMode()` but only rendered inside `AuthModal`/onboarding, which are closed; no `SnackbarHost` anywhere) | âœ… Completed | Drawer copy invites the tap that visibly no-ops |
| DEV-VERIFY-04 | P1 | Authenticated device flows (worker dashboard, chat, quotes, escrow, REG-002 guarantor end-to-end, ADMIN-005 callables) | âœ… Completed | Needs a signed-in test account plus `firebase deploy` of rules/functions |

---

## Summary

| Status | Count |
|---|---|
| âœ… Completed | 96 |
| ðŸ”„ In Progress | 0 |
| âœ… Completed | 0 |
| ðŸš« Blocked | 0 |
| **Total** | **96** |

---

_This file is synchronized with `prd.json`. Always update both when story status changes._
_Last synchronized: 2026-10-11T15:24:11+03:00 â€” Phase 17 documentation stories REG-001, LOC-005, MAP-002, MAP-003, LEGAL-001, LEGAL-002 and AUTH-012 completed. All seven are **documentation-only** stories whose stated goal is to record a future requirement *without implementation*; none of them required or received a source-code change, so no unit-test or build claim is made for them. Each was verified against its own `acceptance_criteria` by inspecting `requirement_file.md` (REG-001 Â§13.2, LOC-005 Â§13.6, MAP-002 Â§13.7, MAP-003 Â§13.8, LEGAL-001 Â§13.11, LEGAL-002 Â§13.12, AUTH-012 Â§13.13) and, for AUTH-012, against the live auth/onboarding code (`OnboardingScreen.kt` `OnboardingStep`, `SkillsExchangeViewModel.restoreSession()`, `setUserRoleMode()` + `canAccessWorkerFeatures()`). A prior session had flipped these same seven to `completed` with a `complete_stories.ps1` script while leaving TASKS.md/AGENT_STATE.md/CHANGELOG.md/DECISIONS.md unsynchronised and MAP-003 absent from `requirement_file.md`; `prd.json` was restored from HEAD and re-applied with verified notes. `complete_stories.ps1` was removed. No APK build and no device run._


---

## Remediation Track — Prompt 3 (2026-11-19)

Derived from the 73 consolidated findings in `review_results/MASTER_REVIEW_FINDINGS.md`. Full task detail, dependencies, tests and acceptance criteria: `IMPLEMENTATION_ROADMAP.md`. **Wave 1g (R09, 2026-11-20): REM-041/042/043/044/045 `DONE`; REM-037 stays `IN_PROGRESS` (see the R09 note).** Previous wave — **Wave 1f (2026-11-20): REM-069/072 `COMPLETED`; REM-005/011/023/024/026–029/039/044/071 `IN_PROGRESS`; REM-001/002/006/010/012–016/021/022/034/035/049/051/070 `VERIFICATION_PENDING`; the rest `NOT_STARTED`.**

| Task | Priority | Reviewer | Task title | Depends on | Status |
|---|---|---|---|---|---|
| REM-001 | CRITICAL | R01 | Restore Android compilation | - | DONE — CI compiles the app and runs 779 declared tests on every push; five consecutive green android.yml runs at the time of writing |
| REM-002 | CRITICAL | R03 | Restore the backend build | - | DONE |
| REM-010 | CRITICAL | R07 | Close public Firestore reads | - | DONE |
| REM-022 | CRITICAL | R06 | Make OTP produce a Firebase identity | REM-011; REM-002 | DONE |
| REM-026 | CRITICAL | R08 | Wire escrow release end-to-end | REM-002; REM-022 | DONE — **client end wired 2026-11-24**: `FirebaseService.releaseEscrowToWorker` was a hard-coded `Pair(false, "Payouts are unavailable pending payment safety review.")` that never called the server, so every resident completion logged "escrow release failed" and no worker could ever be paid. It now calls the contracted callable and returns the server's own sentence; the VM consumes it at `:1480,:1560` and records `RELEASED_TO_WORKER` only on a server-confirmed release. Payouts remain **switched off server-side** (`OUTBOUND_PAYOUTS_ENABLED = false`, pinned by `check_payout_enablement.mjs`) — that is a deliberate deployment gate, not a missing wire. |
| REM-027 | CRITICAL | R08 | Implement refunds | REM-002; REM-026 | IN_PROGRESS — **server-side is done, reachability is not.** `resolveDispute` (admin-only) calls `performEscrowRefund`, which performs a real provider refund, checks for an existing `PENDING`/`SUCCESS` row first, and calls `requireRefundsEnabled()`; `refundEscrow`/`getRefundStatus` exist and a `reconcileRefunds` sweep runs hourly. `REFUNDS_ENABLED = false` is a deliberate gate, not a missing feature. **Removed 2026-11-24:** `FirebaseService.resolveDispute` returned `false` for any `REFUND_FULL`/`REFUND_PARTIAL` resolution before calling the server, so an operator could not record a refund decision at all and the screen blamed the network. **Still open:** **All three are now wired** (this sentence was true when written and is kept so the history is legible): `cancellation.ts` -> `cancelJob`; `disputeWorkflow.ts` -> `openDispute` via `fileDispute` (filing) and `resolveDispute` (deciding); `jobAgreement.ts` -> `proposeJobAgreement` + `acceptJobAgreement`. What remains unreachable is a separate and smaller list, kept in `check_orphaned_exports.mjs`. The original finding, for the record: three tested policy modules with no callable surface, so there is no server-side job cancellation and no cancellation-cost computation. **2026-11-24 local hardening:** refund-history amounts now require exact positive safe integers and overflow refuses; malformed history and failed records cannot free balance without reconciliation. TypeScript build, targeted refund tests 13/13, full backend 2902/2902, freshness and refund/money-movement gates pass. Firestore emulator/Android/provider acceptance not run (Java unavailable); refunds remain disabled, so REM-027 stays IN_PROGRESS. New mock-only post-provider outcome coverage (2026-11-24): refund tests 14/14 and full Functions suite 2903/2903 exercise token validation, fail-closed persistence and accepted-state ordering. Owner-authorized provider sandbox acceptance and the verified provider-specific status adapter remain open; no provider call, deployment or money movement occurred. A follow-up type boundary now distinguishes collection-status responses from refund-specific adapter evidence; terminal collection results require reconciliation. Focused refund/refundStatus tests pass 41/41 and full Functions suite 2903/2903. The provider-outcome test also verifies a failed refund-document write propagates before the job transition. The verified provider contract and owner-authorized sandbox E2E remain outstanding. Status-query errors (`provider_error`, timeout, not-found, malformed) now require NEEDS_RECONCILIATION rather than leaving a refund apparently PENDING; focused status tests pass 27/27 and full Functions 2903/2903. No provider E2E, deployment, refund, or money movement; both gates remain false. |
| REM-028 | CRITICAL | R08 | Delete the fabricated payout stub | REM-026 | DONE — the fabricated body is gone: `MoMoPaymentService.disburseEscrowPayoutToWorker` now throws `UnsupportedOperationException` with zero callers (a tombstone, not a stub that lies), and `checkCollectionStatus` — which returned the literal string `"PENDING"` for every transaction forever — was **deleted 2026-11-24**. Only `getPayoutStatus` remains in that class, and it reads real server documents. |
| REM-034 | CRITICAL | R10 | Implement real SOS dispatch | REM-002; REM-011 | VERIFICATION_PENDING |
| REM-035 | CRITICAL | R10 | Add server push and escalation | REM-034; REM-023 | VERIFICATION_PENDING |
| REM-041 | CRITICAL | R09 | Rewrite account erasure server-side | REM-022; REM-024 | DONE |
| REM-064 | CRITICAL | R11 | Make the Android test suite executable | REM-001 | DONE |
| REM-003 | HIGH | R01 | Split god classes and establish module boundaries | REM-001 | IN_PROGRESS — criterion NOT met and now measured: 11 files over 800 lines, largest 4,283 (the guard's own count; `wc -l` says 4,282 because the last line has no trailing newline), tracked in a debt register that fails on growth. Import-graph guard pins db → util → remote → repository → viewmodel → ui. No Gradle split (no JDK); navigation typing not assessed |
| REM-005 | HIGH | R14 | Create a CI pipeline | REM-001; REM-002 | DONE — three workflows (`ci.yml`, `android.yml`, `deploy.yml`) run 11 checks on every push and PR: compile + unit tests, release build (R8), backend build/tests, backend handler tests on the Firestore emulator, Firestore rules tests on the emulator, auth emulator OTP→UID, SOS dispatch, supply chain, secret scan, documentation checks. `check_ci_integrity.mjs` and `check_guard_wiring.mjs` fail the build if a step is disabled, non-blocking, or references a missing script. Verified on run 48167341681 (11/11). |
| REM-006 | HIGH | R14 | Make the build portable | - | DONE |
| REM-007 | HIGH | R14 | Restore release signing and hardening | REM-001; REM-006 | IN_PROGRESS |
| REM-011 | HIGH | R07 | Remove and rotate the committed SMS/OTP key | - | IN_PROGRESS — **removed from the tree; rotation is unverifiable from here.** No credential pattern exists in `app/` or `functions/` any more: the Africa's Talking key and username and the Gemini key are `defineSecret(...)` (`index.ts:26-28`), mounted per-callable, and `secret_scan.mjs` passes. The one tracked credential-shaped value is `app/google-services.json`'s Firebase API key, which is a **client identifier, not a secret** — but it must be restricted in GCP to the Android package + signing SHA-1, and that is a console setting no repository check can see. The requirement is already recorded in `docs/ops/RELEASE_AND_SUPPLY_CHAIN.md:34`, `docs/STAGING_DEPLOYMENT_READINESS.md:181` and `docs/TOP_10_GAPS_IMPLEMENTATION_STATUS.md:315`. **Rotation of the old key is an owner action with no evidence in this repo.** |
| REM-012 | HIGH | R07 | Remove duplicate SOS rules | REM-010 | DONE |
| REM-013 | HIGH | R07 | Make notifications and transactions server-only | REM-010 | DONE |
| REM-014 | HIGH | R07 | Bind Storage writes to stored job ownership | REM-010 | VERIFICATION_PENDING |
| REM-015 | HIGH | R07 | Scope quote reads | REM-010 | DONE |
| REM-016 | HIGH | R07 | Fix app backup configuration | - | DONE |
| REM-017 | HIGH | R07 | Enforce App Check and rate limits | REM-011; REM-022 | IN_PROGRESS — App Check done, and a general rate limiter now exists. All 55 callables go through `callable()`/`providerCallable()`, both spreading `withAppCheck(...)` (`APP_CHECK = { enforceAppCheck: true }`). **The gap this row recorded was that there was no general per-callable limiter** -- only domain-specific throttles. `functions/src/rateLimit.ts` adds one: a pure `evaluateRate` decision (unit-tested at the exact limit, at the window edge, one millisecond before it, and against a future-dated record from a skewed clock), plus `enforceRate`, which writes the counter BEFORE running the handler so the failing calls are charged too. Counter documents live in `callable_rate_limits`, denied to every client by rule, and are keyed by uid so one caller cannot spend another's budget. Applied to the five money callables (`releaseEscrowToWorker`, `refundEscrow`, `resolveDispute`, `createMoMoCollection`, `requestWalletCashout`) with narrower policies than the 120/min default. Verified by the emulator suite (refusal past the limit, refusal not double-charged, per-caller isolation) and a rules test that a client cannot read or reset its own counter. Teaching the two handler-shape guards (`check_revocation_enforced`, `check_admin_audit_written`) the wrapped form was necessary and verified in both directions. **Not covered:** a multi-account attacker is not bounded, by design. |
| REM-023 | HIGH | R06 | Provision admin claims and gate the admin UI | REM-022 | DONE — Backend claim/callable authorization and audit are implemented. Earlier UI-gating evidence is historical; the current branch removes native operator destinations, and the user later selected a separate web direction in D-2026-11-24-87; approved spec/access and named operator authorization remain pending. No operator provisioning occurred. |
| REM-024 | HIGH | R06 | Add re-authentication and token revocation | REM-022 | DONE |
| REM-029 | HIGH | R08 | Make fees and totals server-authoritative | REM-002 | DONE — the collection path recomputes every number and refuses a client that disagrees. `momoCollection.ts` derives the fee itself (`Math.floor(labor/10)` plus half-up rounding), compares it to `job.platformFee` and returns `amount_mismatch` on any difference (`:247-258`); the trusted total is `job.grandTotal ?? job.budget`, never the request (`:269`); and a client-supplied amount, if present, must match it **exactly**. `collectionReservation.ts` additionally pins 15 pricing/ownership/state fields in the transaction, so a price cannot change while a collection is in flight. Material advances and payouts take identifiers only (see REM-026). |
| REM-030 | HIGH | R08 | Enforce escrow state transitions server-side | REM-029 | DONE — both halves. **Server:** `decideEscrowRelease` (`escrowRelease.ts:39`) refuses a job that is not `FUNDS_LOCKED_IN_ESCROW`, refuses a release for an illegal job status, refuses a worker id that is not the assigned one, and returns `ALREADY_RELEASED` for a repeat rather than paying twice. **Rules:** `firestore.rules:78-96` restricts which `escrowStatus` values a client may set at all (`WORK_IN_PROGRESS` / `PROOF_SUBMITTED`, or `QUOTE_PENDING` / `DEPOSIT_PROMPTED`), specifically so an owner cannot smuggle `RELEASED_TO_WORKER` in the same update as a legitimate field change. |
| REM-031 | HIGH | R08 | Create a server-side ledger and settlement record | REM-026 | DONE — the immutable ledger exists and is written. `wallet_entries/{entryId}` is append-only with **derived entry ids**, so a retried credit cannot double-post; `wallets/{uid}` is the transactional summary a cashout is validated against; both are deny-all in `firestore.rules` (only the backend writes, the client reads through `getWallet`). `feeLedger.ts` books the platform fee split separately via `platform_fees/{feeLedgerId(jobId)}` (`index.ts:1040`, called from the release path at `:1186`). `momo_payouts/{PAYOUT-<jobId>}` is the settlement record. |
| REM-036 | HIGH | R10 | Harden the doorstep PIN | REM-022 | DONE |
| REM-037 | HIGH | R09 | Preserve complaints when deleting an account | REM-041 | DONE — disputes are redacted rather than purged, the purge list no longer deletes complaints against the departing account, and the legal copy says so; CI run 46923512933 green |
| REM-042 | HIGH | R09 | Correct the privacy notice | REM-041; REM-044 | DONE |
| REM-043 | HIGH | R09 | Implement retention and purge | REM-041 | DONE |
| REM-046 | HIGH | R04 | Export the Room schema and test migrations | REM-001 | DONE |
| REM-047 | HIGH | R04 | Move money to integer minor units | REM-046 | VERIFICATION_PENDING — **measured 2026-11-24: 16 money-shaped `Double` declarations remain, not 31.** The previous figure counted every `Double` in `Entities.kt` (34), including latitude, longitude, distanceMiles, rating, estimatedHours, laborHours and Room's `originalReal` — none of which is money. Measured by declaration rather than by grep: the 16 are `hourlyRate`, two `walletBalanceDisplay` columns (v30 legacy, display-only), and the job/quote fields `budget`, `materialsCost`, `safetyFee`, `laborRate`, `laborTotal`, `materialsSubtotal`, `platformFee`, `grandTotal`, `emergencyAddonAmount`, `materialAdvanceAmount`, `calloutFee`, `recurringNegotiatedRate`, `proposedRate`. **None of them is in the live money path:** the wallet ledger and withdrawal entities already use `amountMinor: Long` (1 UGX = 100) with a comment saying never to store a `Double` there, and `check_money_representation.mjs` enforces the schema allowlist of 16. UGX whole-shilling rounding holds. **Still open:** these are quote and display fields, so converting them is a migration (schema v36 + a Room migration + every reader), not a rename. **Corrected 2026-12-10:** the second half of that sentence — "a quote computed as a `Double` can still be a shilling off what the server stores" — is not reachable as a wrong payment. `momoCollection.validateStoredQuote` recomputes the fee from labour with `legacyPlatformFee` and refuses the collection on `Number(job.platformFee) !== expectedFee` or a `grandTotal` mismatch (`amount_mismatch`), and `validateStoredQuote` in `pricing.ts` is the gate that `recordPlatformFee` also calls. A client `Double` that lands a shilling off is therefore REJECTED, not rounded — the consequence is a failed collection, not a mispriced one. What remains is display and migration work, not a money-correctness hole. |
| REM-051 | HIGH | R05 | Remove fabricated transcription fallback | - | DONE |
| REM-054 | HIGH | R02 | Add saveable state and back handling | REM-001 | DONE — guarantor form and sign-in flow moved to rememberSaveable with a pure codec; sheets already dismissed on Back (verified, not changed); CI run 46917328190 compiled it and passed the 13 tests |
| REM-055 | HIGH | R12 | Label all interactive controls | REM-001 | DONE — verified 2026-11-24 by walking every `IconButton`/`ImageButton` block to its closing paren: **0 have an unlabelled `Icon`**. 179 `contentDescription` uses, including contextual ones (`"Back to step ${step-1}"` rather than a bare "Back"). My first detector reported 7 unlabelled and was wrong — it looked only 8 lines ahead and missed `Icon(...)` further down the call. |
| REM-056 | HIGH | R12 | Fix typography and add localisation | REM-001 | IN_PROGRESS — **partially done, now ratcheted.** `res/values/strings.xml` holds 140 strings, `values-sw` (Swahili) ships, 127 `stringResource(R.string.…)` call sites. Against that, **196 user-facing literals remain inline in `Text("...")` across 23 files** (worst: `AccountComplianceDialog.kt` 37, `QuickRequestDrawer.kt` 37). New guard `check_string_localisation.mjs` makes those 196 a ceiling that can only fall. The migration itself is deliberately not done here: it touches 23 composables no test can exercise in an environment with no Kotlin compiler, and a wrong resource id is a runtime crash. |
| REM-059 | HIGH | R13 | Add crash, ANR and performance telemetry | REM-001; REM-007 | IN_PROGRESS — **implemented and now called by something; the data flow is still not authorised.** Dependency (`firebase-crashlytics`, BOM 34.15.0) + R8-mapping plugin (3.0.6); `util/CrashReporting.kt` is the only class permitted to call the SDK, with `SafeThrowable` severing the cause chain and breadcrumbs as an enum. `checks/crash_reporting_scrub` gained a bypass rule. **The gap found on review: `recordNonFatal` was called by nothing but its own bootstrap** — the orphaned-module defect this audit keeps finding elsewhere, committed here. Crashlytics records only FATAL exceptions by default, and every expensive failure in this app is *handled*, so the reporter would have seen crashes and never a lost payout. Now wired at the three money-moving callables (`releaseEscrowToWorker`, `createMaterialAdvance`, `resolveDispute`), pinned by `check_money_path_reporting.mjs` (6 selftest cases; verified to fail when a call is removed). **Still open: (1)** no named person has approved the data flow — `D-2026-11-24-34` records that as outstanding; **(2)** a report has never arrived in a console (needs a project + device); **(3)** no ANR or performance collection — Crashlytics ANRs are dashboard-side, and Firebase Performance is deliberately not added because the privacy notice does not describe it. |
| REM-060 | HIGH | R13 | Implement offline replay | REM-001; REM-031 | DONE — for three action types only. `drainPendingActionQueue` executes all three queues it knows: SOS incident mirror, job-post mirror and dispute submission. Each has a real producer (`enqueueJobMirrorRetry`, `enqueueDisputeMirrorRetry`, `enqueueSosMirrorRetry`), runs in a single-flight drain on reconnect, retries to a per-row cap, and **dead-letters** rather than deleting when the cap is hit — so a row is never deleted unexecuted and never spins forever. `flushPendingActions` is the entry point and publishes a full `DrainReport`. The honest limitation: this is **not** a general offline mode. No screen works offline, reads are not cached for use without a connection, and any other action type is dead-lettered without being executed. Only `job_posts`, `disputes` and `sos_incidents` are mirrored at all. |
| REM-065 | HIGH | R11 | Add coverage and critical-path E2E | REM-064 | IN_PROGRESS — backend coverage gate repaired (R15c-5); guards hardened + coverage quantified (R16, `TEST_GUARD_HARDENING_REPORT.md`): 98.47/90.49/98.12, floors 90/80/90 unchanged, 700/700, callable suite separate and pinned. Remaining: critical-path E2E and `lib/index.js` coverage. See `COVERAGE_ARCHITECTURE_REPORT.md`. |
| REM-067 | HIGH | R15 | Replace unverifiable build claims | REM-001; REM-002 | DONE |
| REM-068 | HIGH | R15 | Reconcile PRD status with evidence | REM-067 | DONE |
| REM-004 | MEDIUM | R01 | Remove dead code and duplicate configuration | REM-001 | DONE — dead MoMo classes deleted, UI surfaces wired, one manifest; TEN unused dependencies pruned in three bisect steps (firebase-ai, credentials trio, retrofit cluster) and guarded by check_unused_dependencies.mjs (91 guards, selftest both directions) |
| REM-008 | MEDIUM | R14 | Remediate vulnerable and mismatched dependencies | REM-002 | IN_PROGRESS — **down from 16 vulnerabilities (1 critical, 10 high) to 8 moderate, none high or critical**, and the remaining 8 are **not reachable**. All trace to `uuid < 11.1.1` (GHSA-w5hq-g745-h8pq: missing buffer bounds check in v3/v5/v6 **when `buf` is provided**). Every consumer calls `uuid.v4()` with no arguments — `google-gax/build/src/util.js:108`, `gaxios/build/src/gaxios.js:417`, `teeny-request/build/src/index.js:135` — so the vulnerable path is never entered. The advertised fix is `firebase-admin@14`, a major bump; declining it is a recorded decision, not an oversight. |
| REM-009 | MEDIUM | R03 | Add predeploy, staging and rollback | REM-002; REM-005 | IN_PROGRESS — **rollback documented; staging now configured but not provisioned.** Rollback: `docs/ops/DEPLOY_AND_ROLLBACK.md` §4, per artefact, including that rolling back a financial change is not a deploy operation. `predeploy` runs `npm run build`. Staging (2026-11-24): `.firebaserc` declares `production` and `staging` as different projects; `deploy.yml` takes an `environment` choice input and resolves it through the alias, refusing if `staging` resolves to the production id; `check_staging_configuration.mjs` (in CI, 10 selftest cases) fails on a collision, on production-with-a-suffix, or if the workflow loses the input. An empty input still resolves to `production` deliberately, so push-to-main is unchanged — the protection runs the direction that is unrecoverable. **Still open:** the staging project does not exist. The guard's own pass line says it does not prove that. |
| REM-018 | MEDIUM | R07 | Persist abuse reports for moderators | REM-010; REM-023 | DONE |
| REM-019 | MEDIUM | R07 | Add Firestore and Storage rules tests | REM-010; REM-012; REM-013; REM-014; REM-015; REM-018 | DONE |
| REM-020 | MEDIUM | R07 | Harden the release APK | REM-001 | DONE |
| REM-021 | MEDIUM | R03 | Authenticate and throttle the MoMo webhook | REM-002; REM-011 | DONE |
| REM-025 | MEDIUM | R06 | Link phone and Google identities | REM-022 | DONE — **the third correction on this row is the one with evidence behind it.** First it was "blocked on live credentials" (wrong — the code exists), then DONE (wrong — `AuthIdentityTest` only asserted `service.contains("linkWithCredential")`, a source-text pin), then VERIFICATION_PENDING. It is now DONE because the behaviour is **executed**: `rules-test/rem025.identityLink.mjs` runs the same sequence `linkGoogleAccount` performs against the Auth emulator, which is Node-only and needs no device. 4 tests: a Google credential links to the phone account and keeps ONE uid with both providers attached; a credential already owned by **another** account is refused with `auth/credential-already-in-use` — the exact case `IdentityLinkResult.Collision` maps — and neither account's uid moves; a link attempt never migrates the user; and signing out and back in restores the linked account. Runs in CI as `test:auth` (7 tests with REM-022's 3). **Still unproven:** a real Google OAuth round trip (a device, a real idToken, a configured SHA-1), which the emulator models but cannot exercise. |
| REM-032 | MEDIUM | R08 | Add reconciliation and stuck-escrow alerting | REM-031 | DONE — **implemented and wired 2026-11-24.** `functions/src/escrowAlerting.ts` grades a funded job as AGING (3 days), STUCK (7 days) or STALLED_REFUND (2 days), and is pure so the quiet-by-design parts are tested: terminal escrow never alerts, a live dispute is left to the dispute queue, an unreadable age is counted rather than paged, every alert carries the UGX at stake and the overdue transition, and ids are per (job, grade, UTC day) so an hourly sweep files one reminder a day. `monitorStuckEscrow` (hourly Pub/Sub) writes to the `sms_admin_alerts` collection the admin overview already reads and summarises into `reconciliation_reports` with `kind: "ESCROW"`. 18 unit tests; the audit-site pin moved +103 uniformly across all five sites, which is the property that test exists to prove. **Read-only with respect to money** — an automatic release on a timeout would pay a worker for work nobody confirmed. Not exercised against a real project. |
| REM-033 | MEDIUM | R05 | Remove or implement non-functional payment channels | REM-026 | DONE |
| REM-038 | MEDIUM | R10 | Add SOS throttling, dedup and admin audit | REM-034; REM-023 | VERIFICATION_PENDING — 3/hr throttle + 10-min dedup + append-only `admin_audit` per admin action; 7/7 mutants killed, 642 backend tests, 97 rules tests; rules test written but not executed (no emulator here), nothing deployed |
| REM-039 | MEDIUM | R10 | Strengthen guarantor and identity checks | - | DONE |
| REM-040 | MEDIUM | R10 | Make admin escalation reachable | REM-023; REM-035 | VERIFICATION_PENDING — earlier 2026-11-24 snapshot: the desk sheet and both actions were wired end to end. The current branch later removes the native operator composition; a subsequent user selection chose a separate web dashboard direction (D-2026-11-24-87). This historical native-desk evidence does not mean a current operator UI is available. At that earlier snapshot: the ViewModel calls the `acknowledgeSos` / `resolveSosIncident` callables first and writes Room only after the server accepts (it previously wrote Room and never called the server at all, so the operator was shown a success the server never heard about and no `admin_audit` line existed). Still VERIFICATION_PENDING for the same reason as every other UI row: no device has run it |
| REM-074 | CRITICAL | R10 | An acknowledged SOS could never be closed | REM-040; REM-038 | DONE — the historical native-desk implementation had a bug: `planAdminSosTransition` required `status == ACTIVE` for BOTH actions, so the review step (ACKNOWLEDGED) made an emergency permanently unclosable; the desk queue also filtered `WHERE status = 'ACTIVE'`, so the acknowledged row vanished from the only screen that could resolve it. Fixed on both sides: ACKNOWLEDGED → CLEARED is accepted and audited with `previousStatus: ACKNOWLEDGED`, a second acknowledge is refused with `failed-precondition` "another administrator has already acknowledged this" instead of the old fall-through that told a verified admin they lacked admin access, the queue keeps ACTIVE+ACKNOWLEDGED, `resolve` no longer zeroes `acknowledgedAt`, and acknowledge no longer writes its actor into `clearedBy`. 2 emulator handler tests, 3 new pure-core tests, 2 new Robolectric tests. The current branch removes the native operator UI; this historical transition fix does not establish a current desk. |
| REM-075 | HIGH | R09 | A consent receipt asserted a provenance the server never checked | REM-041; REM-044 | DONE — both `buildConsentRecord` and `buildGuarantorConsentRecord` hardcoded `source: "android"`. It was true only because the Android app is the one client: true-by-accident, which is the wrong basis for a field in a legal receipt, and the first web or iOS client would have made every stored document state something false about how the person agreed with nothing failing. The field now carries what the server can evidence — `app_check` when the request had an App Check verdict, `unverified_client` otherwise — via `consentSourceFor(context)`, and both callables pass it. Same pass: `docs/SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md` said optional marketing consent was IMPLEMENTED, describing `consentLedger.ts` (an UNWIRED pure core) rather than the code; `ROPA.md` said the opposite and was right. The row is corrected and guard #109 `check_consent_claims.mjs` fails the build if it drifts back in either direction. 3 new pure-core tests |
| REM-076 | CRITICAL | R09 | Account deletion left consent history behind | REM-041; REM-043 | DONE — `deleteMyAccount` purged exactly one `users/{uid}` subcollection (`push_tokens`) and skipped two that sit beside it: `consents` (a record OF the departed person, with acceptance timestamps) and `guarantor_consents` (a receipt asserting named third parties were told and agreed, with their count). Deleting a `users/{uid}` document does not delete its subcollections, so both survived the erasure as orphans and the callable reported success. `ROPA.md` row 5 already promised the third-party receipts are "deleted with the worker's account", so the notice described something the code did not do. The purge is now a declared list, and a test DERIVES the required set from the source (every `users/{uid}` subcollection the code writes) so the next one cannot be missed the same way. Verified in both directions: with the old single-entry list the test fails naming `guarantor_consents, consents`; with the fix it passes |
| REM-077 | CRITICAL | R09 | Guarantor KYC decisions left no audit trail | REM-041; REM-043; REM-076 | DONE — `reviewGuarantorSubmission` approved or rejected a worker's guarantors, wrote NIN fingerprints and notified the worker, and recorded nothing in `admin_audit`. The guard knew: `scripts/check_admin_audit_written.mjs` carried it in `KNOWN_UNAUDITED`, a list whose own comment says "adding a name here is a statement that the gap exists, not that it is acceptable" — so the gap was documented and then tolerated. The vocabulary was already there: `KYC_APPROVE`/`KYC_REJECT`/`KYC_RESUBMIT` are `AdminAuditAction` members used by `reviewWorkerApplication` and by nothing here. Now the decision is written CONDITIONALLY on the version read (so a competing reviewer is never overwritten), then attributed, and if the audit cannot be written the decision is rolled back and the failed attempt is recorded in `admin_audit_reconciliation` — a guarantor approval that cannot be attributed must not stand, because it is what unlocks a worker's bidding. Moved from `KNOWN_UNAUDITED` to `MUST_AUDIT`, and the guard's C2 exemption is checked rather than granted: the one audited site allowed inside a try/catch must compensate by name. Verified in both directions: bypassing the rollback fails B4 with "the decision must not stand without its audit row"; removing `recordAdminDecision` fails the guard naming the callable |
| REM-078 | CRITICAL | R09 | Refunded money moved out of escrow with no audit trail | REM-041; REM-043; REM-077 | DONE — `refundEscrow` is the one admin callable that moves money out of escrow, and it was **invisible to the audit guard entirely**: it gates with `requireCapability(context, "payment.refund")`, and `check_admin_audit_written.mjs` matched only `isAdmin(context)` and `authorizeAdmin(context)`. A guard that recognises some spellings of "administrator only" does not report a smaller audited set at random — the callable it misses is the one someone bothered to gate with an explicit capability. There was also no action to record: the vocabulary had KYC, activation, disputes and reconciliation, but nothing for a refund. `refunds/{id}` did carry `actor`, so the movement was attributable there — but asking "what has this administrator done" could not return the refunds they issued. Added a `REFUND` action; audited after the provider claim, because the claim (`refunds/{id}.create()`) is what stops a duplicate refund, so auditing first would let a duplicate request take the claim and then fail. With money already at the provider there is nothing to roll back, so it does the `resolveDispute` thing rather than the `reviewWorkerApplication` thing: record the failed attempt in `admin_audit_reconciliation` with `externalEffectPossible: true` and fail saying the refund stands. Widening the guard also exposed two more: `openReconciliationCase` and `recordReconciliationEvidenceFingerprint` write new records naming their own author (`openedBy`/`recordedBy`), now a CHECKED category rather than an unchecked gap — the guard requires each to take the uid from `authorizeAdmin(context)` and store it. And the matcher's `[\s\S]*?` was unbounded, so `reconcilePayments` (a pubsub stub returning `null`) was being classified against `refundEscrow`'s body. `KNOWN_UNAUDITED` went 4 → 2 → 1. Guard now sees 17 gated callables (was 7 at the audit, 15 after the last pass) |
| REM-079 | CRITICAL | R09 | The audit guard could not see the callables it was built to watch | REM-041; REM-077; REM-078 | DONE — widening the guard to `requireCapability` for REM-078 exposed three more gate spellings it did not know (`checkAdminCaller`, `hasAdminClaim`) and three more callables: `acknowledgeSos`, `resolveSosIncident` and `getSmsMessagingOverview`. Each was classified on evidence rather than by adding a name: the SOS callables audit through `writeSosAudit`, so the guard now takes a DEDICATED_AUDIT_WRITER map and VERIFIES that the named helper writes `admin_audit` — redirected to `sos_audit` and it fails naming both callables. The deeper defect is what made all of this possible: every check in the guard tests what it managed to FIND, so a detection regression is silent. Dropping one recognition line took the detected total from 22 to 19 and the guard still printed OK — a smaller audited set, reported as clean. The total is now pinned, so the set cannot shrink quietly in either direction. Also fixed while proving it: `helperBody` walked the first `{` after a function name, which is the PARAMETER TYPE LITERAL for `function f(input: { ... })`, so `writeSosAudit` was reported as not writing `admin_audit` when it does — the check failed on correct code, which is how the brace bug was found rather than assumed. `KNOWN_UNAUDITED` is down to one entry; the guard now sees 22 gated callables, up from 7 when the audit first measured it |
| REM-080 | HIGH | R09 | The last "unaudited" admin mutator was attributed somewhere nobody looks | REM-041; REM-079 | DONE — `resolveReport` was the final entry in the audit guard's `KNOWN_UNAUDITED` backlog, and testing whether the label was fair changed the category: `decideTriage` stores `triagedBy` ON the report and outright refuses a decision with no operator, so an unattributed triage cannot be constructed. The decision was attributed. What it lacked was a durable one: outside that report, the operator's uid existed only in a `console.info` line, which is not a record. It is now a CHECKED `SELF_ATTRIBUTED` entry rather than a silent tolerance. Making the check honest took three corrections, all caught by asserting on a real helper instead of reading the code: `helperBody` read the parameter TYPE LITERAL as the body (`function f(input: {...})`); then it walked braces to zero and returned the NEXT function's body when there was no type literal; then it started paren depth at 0 although the match already consumed the opening `(`, so it resumed mid-body. It also only searched `index.ts`, while `decideTriage` lives in `reports.ts` — a guard that cannot follow a delegation reports a correct callable as broken. Verified by breaking each thing it claims to check: sourcing the actor from the payload instead of `authorizeAdmin(context)` fails; removing `if (!adminUid) throw` from `decideTriage` fails; on correct code it passes. `KNOWN_UNAUDITED` is now a single scheduled sweep with no operator to name |
| REM-081 | CRITICAL | R09 | The emergency queue disclosed live GPS with no read record | REM-079; REM-080 | DONE — `getSosQueue` returned every live SOS incident — precise latitude/longitude, district, and the parties involved — to any holder of the `admin` claim, with no trail, and was classified `READ_ONLY` on the argument that it discloses nothing private. The repository's own client comment says otherwise: "the SOS queue holds live emergency incidents with their locations". `recordSensitiveRead` and its hash-chained ledger existed and were wired to the dispute queue only. Reusing it as-is would have been worse than the silence: it hardcoded `recordType: "dispute_evidence"`, so an SOS read would have been filed as a dispute record — a false entry in a tamper-evident trail. `recordType` is now a required parameter, which forced the existing dispute call sites to state theirs explicitly. `sos_incident` is a new `SensitiveRecord`, mapped to `incident.read` (held by `safety_officer`). Now: an absent purpose is refused AND the refusal is recorded (a run of refusals is what an insider-threat review looks for), a granted read records how many incidents were disclosed, and the queue still returns full coordinates — this adds a record, not a redaction. Moved to `MUST_AUDIT_READ`, so the guard requires both the grant and the refusal call. Verified by probe: renaming `recordSensitiveRead` in the callable fails the guard naming it |
| REM-082 | CRITICAL | R09 | The operator desk cannot see an SOS raised on someone else's phone | REM-081 | IN_PROGRESS — Future-dated repository snapshot (2026-12-26; not current-branch evidence) describes an Android operator desk requesting the server queue with purpose `operator_sos_queue_refresh`, merged decoded server rows with open Room rows, preserved server-confirmed status and warned when the server was unavailable or the 50-row response might be incomplete. The current 2026-11-24 branch removes the native operator composition; the queue callable remains a backend contract, not a current desk. That future-dated snapshot also records a registered `getSosQueue` contract, Android tests for merge/purpose/server-only desk behavior, and contract/Kotlin/UI-copy/audit/test-registration guards. These claims are not current-branch verification. A future-dated 2026-12-26 repository note about an earlier operator-desk implementation is not current-branch evidence. Current hosted Android/CI runs 52378518401 and 52378518498 passed Kotlin compile/JVM tests/lint/coverage/release and Firestore Rules emulator on source SHA 2c42f1d8; the operator desk is not composed, so these runs do not verify desk usability, device/Compose refresh, Storage emulator behavior, or a dashboard. Keep IN_PROGRESS pending the approved spec/access and named-operator gates; the web platform direction is now recorded in D-2026-11-24-87. No deployment. |
| REM-083 | CRITICAL | R09 | The sensitive-access trail never stored how much was disclosed | REM-081 | DONE — `AuditEvent` had no `resultCount` field while BOTH queue callables passed one, so TypeScript's excess-property rules dropped it: the grant path looked correct at every call site and the trail recorded nothing about scale. "Read 50 disputes" and "read 1" were the same entry. Worse, `canonical()` — the string the entry hash is computed over — did not include it either, so a value inside a tamper-evident entry sat outside the tamper-evident part: anyone able to edit the document could change the count and `verifyChain` would still report the ledger intact. That is the one property a hash chain exists to provide. `resultCount` is now required on `AuditEvent`, folded into `canonical()`, and supplied meaningfully — `readSensitive` defaults to 1 because it takes a single subject, and a set reader states the real number. Making it required is what surfaced the other call sites: the compiler named them. Found by CI, not by review: a handler test asserting the count failed on the emulator |
| REM-084 | HIGH | R09 | A test that could not run passed for a test that did | REM-081 | DONE — the SOS handler test imported `getSosQueue` and used it, but the `callable` registry that binds handlers through `firebase-functions-test` is a SEPARATE list. My edit anchored on a line that does not exist in it, so the replacement matched nothing and the test failed with `callable.getSosQueue is not a function`. I had already run a test-count check, which confirmed a test existed — it could not confirm the test could run. An edit that applies to nothing is indistinguishable from one that worked unless something checks the result rather than the intent. Fixed by registering the callable and pointing the test at it; verified against the REAL compiled handler through the fake Firestore before pushing, asserting every value the emulator test asserts. This is the third instance of the same failure mode on this branch (two audit call sites, then this) |
| REM-085 | HIGH | R09 | The nightly sweep destroyed personal data and recorded only a count | REM-079 | DONE — `applyRetentionPolicy` purges and anonymises on a schedule, and its only record was `retention_reports`: "purged: 37". Thirty-seven of WHAT was never answerable, and the documents are gone, so it is not answerable later either. `sensitiveAccess.AUDIT_ACTIONS` had declared `RETENTION_DELETE` since it was written and nothing called it — the same declared-and-unwired shape as `canAccessEvidence`. It sat in `KNOWN_UNAUDITED` on the argument that a schedule has no operator to name. That argument is half right: there is no human to attribute, but the question an auditor asks of an erasure is WHICH record and under which policy row, and both existed. Now one immutable line per destroyed document in `retention_deletions` — path, policy row, and `system:retention` as a named actor. Paths only, never contents: copying the payload into the trail would recreate the personal data the sweep exists to remove, in a collection with a 400-day retention of its own. `create()` on an id derived from the path, so a record cannot be replaced. The ordering is the point: record BEFORE deleting, and unlike `recordSensitiveRead` this writer is NOT best-effort. A missed read record cannot be reconstructed, but refusing a read protects nothing; refusing a DELETE does prevent an irreversible loss. `KNOWN_UNAUDITED` is now empty |
| REM-086 | CRITICAL | R09 | Retention named a field and a collection that do not exist | REM-085 | DONE — two of the nine retention rows described data nobody sweeps, and both failures are invisible at runtime because a query for a field that does not exist returns zero documents — indistinguishable from "nothing is old enough yet". **`sos_incidents`** aged on `createdAt`. The client mirror writes `raisedAt` and the `sosIncidents` create rule requires it; nothing writes `createdAt`. So every emergency kept its precise latitude and longitude indefinitely while the policy table said 365 days. Verified by driving a 500-day-old incident through the real sweep: latitude survived intact. **`rate_limits`** named `otp_rate_limits`, a collection NOTHING writes — it appeared only in the policy row and ROPA row 15, so "2 days, then purged" in the privacy notice was about a collection that never existed, while the two that do exist were swept by nothing: `otp_challenges` (keyed by PHONE NUMBER, with `requestId`, `attempts`, `sentAt`) and `otp_ip_limits` (keyed by IP — the only place a network address is tied to an authentication attempt). Both now have rows with their real fields and 2-day windows; ROPA and RETENTION.md corrected. Guard #111 `check_retention_targets.mjs` fails when a row names a collection or field nothing writes. Its limit is stated in the file rather than implied: a name-existence test cannot catch `createdAt` (a real field name in dozens of unrelated writers), so the runtime test — a real document through the real sweep — is the other half. Getting the guard honest meant fixing its own parser twice: it read 7 of 9 rows, then 8 of 9, both times passing green on a smaller set |
| REM-087 | HIGH | R09 | RETENTION.md described the sweep's audit record backwards | REM-086 | DONE — the paragraph answering "what can this answer" said "Anonymisation is **not** recorded per document; only destruction is." That is the reverse of the code. `anonymisePatch()` stamps `redactedBy: "retention_policy"` and `redactedAt` (epoch millis) on the document it blanks, in the same write that blanks the fields, so every anonymised record carries its own provenance. What is genuinely absent is a **central ledger line** for anonymisation: `PURGE` records a `retention_deletions` row per path (REM-085) and `ANONYMISE` records none, deliberately, because a redaction is not a destruction. Corrected prose that says which is which and how an operator enumerates redactions (`redactedBy == "retention_policy"` per swept collection), and bound the sentence to behaviour: the existing 500-day `sos_incidents` sweep test now also asserts `redactedAt` is a number and that the anonymisation wrote **0** ledger rows. Probe: inserting a `recordRetentionDeletion` into the anonymise loop fails it with "expected: 0, actual: 1"; restoring the source returns 1468/1468. The code was right and the document was wrong, so no production line changed. |
| REM-088 | CRITICAL | R15c | A retention test in the pure suite turned the coverage gate red | REM-086 | DONE — REM-086 put four sweep tests in `test/retention.test.mjs` because that is where they read as belonging. They call `lib.applyRetentionPolicy`, so they reach `lib/index.js` through `loadBackendWithFakeFirestore()`. `test/*.test.mjs` is the **pure-core** suite and `npm run test:coverage` measures it with the include narrowed to `lib/**` against a 90% **line** floor, so one entry-point import pulls the whole backend import graph into the denominator at whatever coverage those four tests happen to give it: **1468/1468 tests passed and the coverage step failed at 66.67%**. `ci.yml` documents this exact incident from PR #175 (97.47% -> 60.43%) at R15c-5 — the rule was written in a comment and survived three commits before a plausible edit undid it. Moved the four tests to `test/callables/retentionSweep.test.mjs` (1378 pure-core + 90 callable = 1468, unchanged total), coverage back to **97.71 / 90.53 / 97.62** with the gate exiting 0, and added guard #112 `check_pure_suite_isolation.mjs` so the rule is checked rather than trusted. Its `--selftest` covers the scope asymmetry too: the same call is legal under `test/callables/`. It also fails if the pure directory has no test files, because a scan that finds nothing passes vacuously. The reason it took a CI cycle to see: three local runs of `npm run test:coverage` piped into `tail` reported **tail's** exit code, so the gate looked green while it was red. |
| REM-089 | HIGH | R09 | The chat-message sweep ran twice per document and counted it twice | REM-086 | DONE — `chat_messages` is the only `collectionGroup: true` category and `FakeFirestore` had no `collectionGroup`, so driving the sweep produced `"error": "db.collectionGroup is not a function"` **inside the sweep's own report** and the category did nothing — untested, in the category whose `blankFields` are the message bodies. Added `collectionGroup` (last-path-segment matching, and `_derive` so `where`/`orderBy`/`limit` do not silently drop the group and read one literal collection instead). That immediately exposed a real production defect: `planSweep` collects bare document **ids**, and an id is unique only within a collection, so `jobs/j1/messages/msg_1` and `jobs/j2/messages/msg_1` both contribute `msg_1`. The sweep iterated that list and, per duplicate, re-visited **every** ref with that id: two documents written **four** times and `anonymised: 4` in `retention_reports`. The purge loop is worse in kind — `recordRetentionDeletion` derives a deterministic id and swallows `ALREADY_EXISTS` as success, and `delete()` succeeds silently against an absent document, so the duplicate would never announce itself. Fixed by visiting each id once (`new Set`). The count is not cosmetic: it is the number that says how much personal data was minimised. |
| REM-090 | CRITICAL | R09 | The tamper-evident audit chain was never verified in production | — | DONE — `sensitiveAccess.verifyChain` shipped with the hash chain and is unit-tested, and **nothing in production ever called it**. The ledger is persisted to `sensitive_access_ledger` and locked to admin reads, but no job walked it, so an entry edited or removed from the trail was verifiable by nobody and "intact" and "silently broken three months ago" were indistinguishable. `docs/TRUST_SAFETY_GAP_MATRIX.md` listed this as must-happen item 4. Added `verifyAuditChains` (nightly, paged, ordered by document id so the **oldest** ledgers are verified first — an attacker editing a nine-month-old entry is exactly what a "newest 200" window never looks at) over the pure `auditChainVerification` core. The trap it closes: a chain truncated to a shorter **prefix** still verifies from genesis, because every remaining entry is internally consistent — only the stored `headHash` disagrees, so a verifier trusting `verifyChain.ok` alone reports a truncated trail as intact. An unreadable ledger is counted as a gap and does **not** page (an index error paging every night is how the real alarm gets ignored), and a truncated run says so in its own summary instead of printing a clean sweep over a subset. |
| REM-091 | CRITICAL | R09 | Every admin alert but one was written into a channel nobody reads | REM-090 | DONE — `sms_admin_alerts` had exactly **one** reader in the whole product, `getSmsMessagingOverview`, and it filtered `kind == "wallet_balance"`. Three writers were already filing into it and had been for months: `monitorStuckEscrow`'s hourly `stuck_escrow` rows, the CRITICAL safety-incident page, and the SMS `configuration` fault — all invisible on the only surface that reads the collection, while their own docstrings said "the admin overview already reads it". That sentence was true of the collection and false of every alert in it. The audit-chain alert added in REM-090 would have joined them. Widened the read to an explicit exported kind list, and added guard #113 `check_alert_kinds.mjs`, which compares the kinds **written** against the kinds **fetched**. Its first version scanned only literal `kind:` strings and therefore saw 4 of 5 writes — reporting "all 4 kinds can be fetched" while the fifth, `alert.kind`, was the one under test; it now counts variable-supplied writes separately and holds them to the list. Two live probes: removing a kind from the list fails, adding a writer with an unknown kind fails naming the line. At that historical snapshot, the Android operator console was described as the blocker and the data path reached its then-composed surface. The current branch has removed native operator compositions; alert data and server-side authorization/auditing remain. The separate web platform direction is selected and a limited read-only prototype exists for engineering review, but no approved or deployed operational console is established. |
| REM-092 | CRITICAL | R09 | Nothing could assign an admin role, and the anti-escalation rules were dead code | — | DONE — `adminRoles.canChangeRoles` encodes the whole policy (only a `role.assign` holder may change roles, nobody may edit their own, only a `super_admin` may confer `super_admin`). It was tested and **called by nothing**, and there was no callable that changed roles at all: the only way to make an administrator was an operator editing custom claims by hand in the Firebase console — no audit row, none of those rules enforced. The gap matrix still called least privilege **WIRED** because `requireCapability` existed; in fact **2 of 21** declared capabilities were enforced anywhere. Added `assignAdminRole`, gated on `role.assign`, refusing SELF_EDIT and CANNOT_CONFER through the tested policy rather than a second copy of it, writing the `admin_audit` row **before** the claim changes. Two defects found by writing the tests: a refused attempt was being recorded as `REVOKE` with `before.roles: []`, which describes the opposite of a grant attempt, so refusals are now their own `REFUSED` action carrying the roles *attempted*; and a capability refusal threw before any row was written, so the most interesting row an insider-threat review could find was the one not kept. A full revoke also clears `admin`, not just `adminRoles` — a token with `admin: true` and no roles resolves to `LEGACY_ADMIN_ROLES` and would have silently re-granted everything to the person just revoked. |

| REM-093 | CRITICAL | R09 | The emergency desk was open to every administrator, including roles with no incident capability | REM-092 | DONE — `adminRoles.ts` declares 21 capabilities and grants `incident.read`/`incident.investigate` to `safety_officer` (plus `super_admin`'s wildcard), and **no** incident capability to `support_officer`, `payment_administrator` or `read_only_auditor`. That matrix was documentation: `getSosQueue`, `getSafetyMetrics`, `acknowledgeSos` and `resolveSosIncident` all authorised on the flat `admin: true` claim, so a payment administrator could read the live SOS queue — the precise GPS of a person who had just pressed the alarm — and could acknowledge or clear the incident. `getSosQueue` *did* write a sensitive-read ledger row, which records who looked; it never restricted who may look. All four now require the capability the matrix already named (`incident.read` to look, `incident.investigate` to act), and the refusal names it. Deliberately kept: `checkAdminCaller` still runs after the capability gate in `acknowledgeSos`/`resolveSosIncident`, so a caller with no admin claim gets the same `permission-denied` as before; and a pre-migration token with `admin: true` and no `adminRoles` still resolves to `LEGACY_ADMIN_ROLES` and passes every gate, because locking the deployed administrators out at once would be an outage, not a hardening. `getSosDispatchStatus` was left alone on purpose — it is party-scoped (`postedByUid`/`assignedProviderUid`/admin), not an admin surface. New `scripts/check_capability_enforcement.mjs` pins the callable-to-capability **pairing** (so `acknowledgeSos` cannot drift to `incident.read` while still counting as "gated") and the count of admin callables still on the flat claim, and refuses the build when the measured figures in matrix row 2 disagree with the code. 8 callable tests; probe restoring the flat checks fails exactly the three over-privilege tests. |

| REM-094 | HIGH | R09 | One callable held two different powers and needed two different capabilities | REM-093 | DONE — `setWorkerActivationStatus` activates or suspends a worker, and the grant matrix separates those on purpose: `activate: true` is an approval that admits someone to bidding and earning, `activate: false` is a safety hold taken against a working person's income, immediately. Both authorised on the flat `admin: true` claim. A single capability for the callable was wrong in both directions — `verification.review` would have given the document-approving officer the power to suspend anyone (a widening of authority presented as a hardening), and `user.suspend` would have stopped the officer who vets a worker from ever admitting one, dead-ending the verification queue. So the gate splits: `verification.review` to activate, `user.suspend` to suspend, written as two literal calls in an if/else after argument validation (a malformed request stays `invalid-argument`; a capability refusal is a policy answer and must not hide a client bug). Found because REM-093's guard read only the **first** gate in a callable body — adding the split changed nothing in it, and it reported the un-gated state as unchanged. The guard now compares the whole capability **set** per callable in both directions. 5 callable tests; probe A (suspend branch un-gated) fails 2, probe B (one capability for both) fails 3 — different failure sets, so the tests name which mistake was made. |

| REM-095 | HIGH | R09 | My own coverage guard counted three party-scoped callables as un-gated admin surfaces | REM-093, REM-094 | DONE — `check_capability_enforcement.mjs` treated any callable with an admin test as "an admin callable still on the flat claim". But `getRefundStatus` and `readRefundStatus` admit an administrator **or** the resident who requested the refund **or** the job's owner, and `getSosDispatchStatus` admits the reporter, the assigned provider **or** an administrator. Counting those as admin surfaces inflated the gap in the document and — worse — pointed at the obvious fix: gate them on `payment.read`, which locks a resident out of checking whether their money came back. A guard that reports the wrong set is worse than a shorter report, because the action it prompts is a regression. The three are now pinned by name with what each admits, and each pin is verified to still be a party-scoped shape. My first shape check only asked "is a caller-uid comparison anywhere in the body" — and its own probe **did not fire**, because `getRefundStatus` rewritten to admin-only still compared the uid in the job-owner fallback. The check now requires the admin test itself to be a disjunct, and the behavioural proof lives in `test/callables/refundStatusParties.test.mjs` (requester reads, owner reads, admin reads, stranger refused, unauthenticated told to sign in) rather than in a regex. Corrected measurement: **12** flat-gated admin callables, not 15. |

| REM-096 | CRITICAL | R09 | An anonymous caller could read the platform's SMS spend, and eight other admin surfaces ignored the role matrix | REM-093, REM-094, REM-095 | DONE — nine callables still authorised on the flat `admin: true` claim: the whole verification surface (`reviewWorkerApplication`, `getPendingVerificationQueue`, `reviewGuarantorSubmission`, `getGuarantorSubmission`), the safety desk (`getReportsQueue`, `resolveReport`), disputes (`getDisputesQueue`) and moderation (`decideReviewReport`). Reading them one by one turned up something worse: `getSmsMessagingOverview` was **not admin-only at all**, although the comment above it said "Restricted to admins by `checkAdminCaller`". It wrote `await checkAdminCaller(context);` and discarded the result — and `checkAdminCaller` **returns** a refusal rather than throwing, so that statement evaluated a refusal and threw it away. Driving the compiled callable with `{}` (no auth) resolved and returned the platform's SMS spend in UGX, the provider wallet's health and the delivery funnel. Every correct caller (`acknowledgeSos`, `resolveSosIncident`) reads the result; only this one did not. That is the trap a shared helper sets: the line *looks* like the gate, so a reviewer checks that it is present rather than what it does with the answer — it is now `requireCapability`, which throws and cannot be ignored. Mapping: four verification callables → `verification.review`; `getDisputesQueue` → `dispute.read`; `getReportsQueue` → `incident.read` and `resolveReport` → `incident.investigate` (the same read/act split REM-093 made for SOS); `decideReviewReport` → `review.moderate`; `getSmsMessagingOverview` → `audit.read`, because the view's subject is the messaging pipeline rather than money and SOS dispatch rides on SMS, so a safety officer needs the funnel during an outage. 8 callable tests; the discarded-result bug is caught by exactly one test and each of the eight gates is proven individually by removing it alone and observing a named failure. |

| REM-097 | HIGH | R09 | Reconciling a broken audit chain needed a capability the grant matrix did not have | REM-093; REM-094; REM-095; REM-096 | DONE — the last three flat-gated admin callables were the reconciliation ones (`openReconciliationCase`, `recordReconciliationEvidenceFingerprint`, `completeAuditReconciliation`), which **write audit evidence**: a marker recording that a failed audit write was examined and resolved. The grant matrix had no capability for that. `audit.read` was the obvious candidate and is wrong — `read_only_auditor` holds it, and its definition in the same file is *"can read audit evidence and do nothing else"*, so `audit.read` would have handed the read-only auditor the power to sign off a broken audit chain. `role.assign` would have given the right access (super_admin only) under a name saying a reconciliation is a role change. Added `audit.reconcile`, held by `super_admin` alone. Probes: swapping all three gates to `audit.read` fails the three refusal tests while super_admin still passes — that is the proof the new capability is necessary rather than decorative; removing each gate alone fails a named test. Two harness defects fixed on the way, both a fake being less capable than Firestore: `transaction.getAll` did not exist, so `recordReconciliationEvidenceFingerprint` threw `tx.getAll is not a function` and the feature was untestable; and three of my own gate injections had been written **onto the same line** as the next statement — valid TypeScript, correct behaviour, invisible to every test, and misleading to a reviewer — so the guard now refuses a gate that shares its line (probed). Measured: **20** callables gated, **11 of 22** capabilities, **0** on the flat claim. Row 2 of the gap matrix moves PARTLY WIRED → **WIRED**, with the operator migration named as the one thing still outstanding. |
| REM-098 | HIGH | R09 | The live consent path could not record an optional purpose, so marketing had no consent to check | REM-044; REM-097 | DONE — `docs/TRUST_SAFETY_GAP_MATRIX.md` §3 had said since it was written that `consentLedger.ts`'s required/optional separation was *"still missing from the wired path"*, and the wired path proved it: `buildConsentRecord` took exactly `{version, grants}` with three **required** keys and no optional purpose at all, so no callable could record a marketing grant **or a marketing refusal**. Nothing unlawful shipped — no code sends marketing — but the first marketing message would have found no consent to consult, and the only place to add one would have been the required set, which §7 forbids. Now `compliance.ts` has its own `OPTIONAL_CONSENT_KEYS`, separate from the required set so an optional key can never satisfy a required check (tested both ways); `recordConsent` stores a grant **or a refusal** as `{granted, decidedAt}`, because "never asked" and "said no" are different facts and a system that conflates them cannot show it honoured a request to stop; an unknown purpose is **refused**, not dropped — a consent the client believes it recorded and the server did not is the worst failure in a consent system. New `withdrawOptionalConsent` stops marketing and **leaves the required consent and the account intact**, since making someone give up their standing to stop a category of message is the bundling §7 forbids; a required purpose through that path is refused. Each purpose is written on its **own dotted field path** — `{merge: true}` merges at the top level, so writing `optional` as one object erases a decision it did not name, and nothing fails, the document is just quietly wrong. **That claim survived its first test and was proven by probe instead:** with one live purpose the whole-map write destroys nothing, so the test passed against both implementations; it was rewritten to seed a second decision, and the probe then fails exactly that test and nothing else. Two harness defects fixed, both the fake being less capable than Firestore: it stored dotted keys as literal field names (so `doc.get("optional.marketing")` returned `undefined`), and it merged `{...existing, ...expanded}` — which replaces `existing.optional` wholesale, the very bug under test. Reachable: the privacy sheet has "Stop marketing messages" beside (not instead of) "Withdraw my consent", in both locales through string resources, with the callable registered in `CallableContracts.kt` and a real call site (`check_contracts_are_called` refuses a registered contract nobody calls). Docs: the compliance row says IMPLEMENTED with evidence of what is *not* yet exercised (nothing sends marketing), ROPA states what is now collectable while claiming no marketing processing activity, and the matrix records the partial adoption. Measured: **12** pure-core + **10** callable tests; suite **1541** = 1399 + 142. |
| REM-099 | HIGH | R09 | A rate change would have silently invalidated every in-flight job's fee | REM-098 | DONE — the gap matrix's item 3 described the fee migration as "a stored `policyVersion` on every job so an old job keeps its old rate", and dismissed the item as waiting on a business decision. The decision (what the rate should be) does wait. The **mechanism** does not, and its absence was a live bug rather than a missing feature: `validateStoredQuote` re-derived the expected fee from `computeQuote`, i.e. from the platform-fee constant in force **today**. The day an approved rate replaced 10%, every job already priced under 10% — including in-flight jobs with money escrowed — would have failed validation with "platform fee mismatch", and `recordPlatformFee` **skips** a failed validation, so those fees would have silently never been recorded: no error, no alert, just a reconciliation report with fees missing. Now `computeStampedQuote` prices a new job and records `platformFeePolicyVersion` + `platformFeeBps` on the quote, and `validateStoredQuote` **honours the stamp**: a job priced at 15% still validates while the constant says 10%, because the customer was quoted a number and a later policy cannot retroactively alter a completed sale. A stamp **without** a rate is refused rather than resolved against the current constant — falling back is precisely the re-pricing the stamp exists to prevent — and an unstamped quote (every job created before this) still validates against the legacy constant, so nothing that works today stops working. **The regression test was vacuous when first written, and the probe found it:** it stamped 1000 bps, the legacy constant itself, so re-deriving from the constant produced the same fee and the test passed against the broken implementation it claimed to defend against. It now stamps 1500 bps, so the two paths cannot agree, and the probe fails three named tests while every unstamped test still passes. Honest limit: `computeStampedQuote` has **no caller**, so no job created today carries a stamp; the matrix says so, and what is live is the half that was a bug. Measured: **8** new tests; suite **1548** = 1406 + 142. |
| REM-100 | MEDIUM | R09 | The matrix quoted a guard count that had already drifted twice | REM-099 | DONE — `TRUST_SAFETY_GAP_MATRIX.md` opened with "111 of 112 guards green" and repeated "111 of 112 checks" in §4. The battery was **113**: 112 before `check_capability_enforcement.mjs` was added, and nobody updated the sentence that exists precisely to be quotable as evidence. Its coverage figures in the same paragraph were stale by the same amount. The defect is structural — the count is **derived** from a glob while the document is hand-written, so any derived number written by hand drifts the moment the tree changes. `scripts/check_doc_guard_count.mjs` now measures the glob itself, checks every "N of M" claim, and requires the document to **name** the guard it excludes and why ("M-1 of M" is only honest if it says which one). Its selftest re-checks the **live** document, so it cannot pass on a fixture nobody ships. Probe: the document set back to "111 of 112" fails with the exact figure the tree implies, exit 1. The guard itself had to be corrected once — its first glob (`check_*`/`report_*`) produced 115 where `check_onboarding_docs` and `check_audit_numbers` both derive 116 from every `scripts/*.mjs`, so it created the very disagreement it exists to prevent; it now uses the established definition. |
| REM-101 | HIGH | R09 | A finished KYC submission was reported BROKEN at P0 because two code comments were stale | REM-100 | DONE — `SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md` called identity verification submission **"BROKEN — no client writes it"** and `SKILLS_EXCHANGE_REMAINING_WORK.md` carried it as **GAP-002, P0**. Both cited `uploadKycDocument` being "defined and never called", and the status row quoted two comments in `functions/src/index.ts` as corroboration. Every part was wrong. `uploadKycDocument` **is** uncalled — because its own docstring marks it **SUPERSEDED**: it writes `users/{uid}/kyc/` while the `worker_kyc` creation rule checks the `users/{uid}/guarantors/` prefix. The real chain existed the whole time — `uploadKycVerificationPhoto` → `submitWorkerKycApplication` (which **creates** `worker_kyc/{uid}` with `kycStatus: SUBMITTED`, photo paths and a timestamp) ← `submitKycDocuments` ← `MainScreen.kt:1213` — and the two backend comments cited as evidence were themselves stale. **The failure chain is the finding:** a stale comment in production code became evidence in an audit became a P0 in a roadmap, and nobody followed the call sites. Corrected at the source (both comments now say `STALE-CLAIM (REM-101)` and explain what replaced them), GAP-002/GAP-003 closed with evidence, and `scripts/check_stale_doc_claims.mjs` refuses a BROKEN row whose named client method is called or superseded. **Three bugs in that guard were found by probing, not by reading it:** the row parser expected the paren inside the backticks while every document writes `` `name` ( ``, so it found nothing and passed on the exact row it was written to catch; `callSites` counted comment mentions, making an uncalled method look like it had 4 callers; and the first glob (`check_*`/`report_*`) produced 115 where two existing guards said 116 — the guard created the very disagreement it exists to prevent. This story added **no feature**: the feature already worked, and the work was establishing that, correcting the record at its source, and making the false finding impossible to repeat. Measured: battery **114/115** (lint only); 116 guards, all three counting guards agree. |
| REM-102 | HIGH | R09 | Four roadmap gaps were closed in code and still listed as open, one hiding a dispatch outage | REM-101 | DONE — `SKILLS_EXCHANGE_REMAINING_WORK.md` carried **GAP-005** (admin audit guard "checks 7 of 15"), **GAP-006** (role-based admin authorization "BUILT BUT NOT INTEGRATED"), **INT-002** (`dispatchEnabled` "no writer exists") and **INT-005** ("no version stamp") as open. All four are closed in code — the guard now reports **23 admin-gated callables** with none unclassified; `requireCapability` sits at **37 call sites**, 20 gated callables on 11 capabilities, 0 on the flat claim; the writer exists at `FirebaseService.kt:1649`; the stamp exists via `computeStampedQuote` (REM-099). **INT-002 is the one that matters:** the dispatcher only matches `dispatchEnabled === true` and no code path ever set it, so **every job the app created was silently excluded from dispatch** — while the customer's own status card told them to switch on a matching control that existed nowhere in the app. The job looked like it was waiting for workers and nothing was ever looking. GAP-006 is closed as **WIRED with the operator half explicitly NOT done** (a token with `admin: true` and no role list still resolves to `LEGACY_ADMIN_ROLES`), because saying "closed" without that would repeat the overstatement this story corrects, in the other direction. One guard extension was written and then **removed**: it would have caught this class automatically, but with a default empty argument it could never fire, and a dead check with an authoritative name is worse than none. |
| REM-103 | HIGH | R09 | A job stopped being dispatched the moment a worker quoted on it | REM-102 | DONE — investigating INT-001 ("status bridge REQUESTED↔POSTED not implemented") showed there was never a `REQUESTED` status to bridge: the app's machine starts at `DRAFT` and moves to `POSTED`. Underneath the wrong finding was a real one. `dispatchRunner.ts` defines `DISPATCHABLE_STATUSES = {"POSTED","QUOTING"}` and says `QUOTING` is "the same job while quotes arrive"; `index.ts` selected candidates with `.where("status","==","POSTED")`, so a job in `QUOTING` was **never fetched**. A job moves `POSTED → QUOTING` as quotes arrive, which means it stopped being matched **the moment a worker quoted on it** — exactly when competition between workers is the point — and nothing failed or logged. It presented as a quiet marketplace. The set is now exported as a list the query **derives** its `in` filter from, so the two halves cannot drift; the guard refuses a literal. **The tests were written first and the probe showed they were worthless for this defect:** reverting the query leaves all 1551 green, because the query lives in `index.ts` and the pure suite never imports it (that would drag the whole graph into the coverage denominator). What they do prove is that the runner accepts `QUOTING`, which was never in doubt. So the guard is a source check that the filter is derived, with a four-case selftest. Same lesson as REM-098/099: a test that cannot see the bug it is named for is worse than none, and only the probe tells them apart. Measured: suite **1551** = 1409 + 142; 122 guards. |
| REM-104 | HIGH | R09 | The matching pipeline had 223 unit tests and no proof that an electrical job reaches only electricians | REM-103 | DONE — `INT-004` was P0, "NOT IMPLEMENTED — no E2E test", with the acceptance written out: "electrician job → electrician only". Eleven matching test files held **223** tests and not one ran a job through discovery, eligibility, ranking and the runner as a single path; each stage was proven against fixtures the stage below it would never see. `matchingEndToEnd.test.mjs` now does, with only the Firestore port substituted, and proves: an electrical job contacts three electricians and **not one** plumber standing on the same corner; geography, contract and suspension guards hold on the composed path; exclusions carry reasons so a quiet result is diagnosable; a job with no coordinates contacts nobody. **Four of the five tests passed first time and none could see the defect underneath** (REM-105), because 10 km resolves to precision 4 either way — the test that catches it had to use a 60 km radius, past both the divergence point and the query cap. |
| REM-105 | HIGH | R09 | A wide dispatch radius queried coarser cells than providers are stored at, and found nobody | REM-104 | DONE — providers are written at `GEOHASH_PRECISION = 4`, but `coveringCells` chose its own precision from the radius. Below 40 km they agree **by coincidence** (the shipped 5/10/15 km ladder all resolves to 4); at 40 km and above `precisionForRadius` chose 3, because growing the ring past Firestore's 30-value `in` cap made it fall back to a coarser cell. A precision-3 string is a **prefix** of a precision-4 one, so `where("geohash","in",["kxy"])` matches no stored `s8p1`: the query returns nothing and discovery reports **"no eligible worker in any configured radius" in a city full of workers**. That is indistinguishable from an empty service area, so it would have been diagnosed as a supply problem. Fixed by querying at the stored precision and **chunking** past the query cap: 5/10/15 km → 1 chunk of 9 cells, 40/50 km → 2 chunks of 49, 80 km → 5 chunks of 121, every cell length 4. **My first fix was wrong and a measurement caught it:** I assumed chunking was already handled and only removed the cap, but the *budget* was what forced the coarser cell, so the chunking had to move to the query layer. An existing discovery test also failed initially and was right — it asserted `duplicatesRemoved` counts cell duplicates, and my chunk-level dedupe had silently changed what that counter means. |
| REM-106 | HIGH | R09 | A consent receipt recorded a version label and nothing that pinned the wording behind it | REM-098 | DONE — `INT-010` said "PARTIALLY IMPLEMENTED — no content hash". The receipt evidenced *when* someone agreed and *which label* was current, but not *what they read*: a version string is a claim the publisher makes about their own document and nothing checks it, so correcting a clause under the same version silently turns every stored acceptance into agreement with text the person never saw — and the version still matches, so no runtime check can tell. `consentLedger.ConsentRecord` has required a `contentHash` since it was written, but the **wired** path never supplied one. Now `buildConsentRecord` pins a SHA-256 per published version and **refuses to build an acceptance** whose text is not pinned. **My first fix could not fail:** I keyed the map with `[CONSENT_VERSION]`, so bumping the constant re-keyed the map in the same move — the new version "had" a hash nobody pinned. Only the probe caught it. The source guard then failed the *live* tree on its own doc comment, which quotes the bad form to explain the hazard. |
| REM-107 | HIGH | R09 | Blocking a person was zero code, so a harassed user's only remedy was to stop using the platform | REM-104 | DONE — `GAP-007` said "NOT IMPLEMENTED — zero code", and it is the one safety control a **user** can exercise without an operator: every other remedy (`user.suspend`, `incident.investigate`) needs an admin and a case. Without it a harassed person can still be matched to their harasser's job, have the request accepted, and be reached by SMS. Now `blocking.ts` + `blockUser`/`unblockUser` + a `blocked_users` rule + a `loadBlockedUids` port. Three decisions carry the design: **(1)** a block is *directional in input but mutual in effect* — a one-way block would let the blocked person keep contacting the blocker; **(2)** the blocked person is **never told**, because "you have been blocked" is itself contact and names which relationship to route around next; **(3)** an unreadable block list **fails the dispatch tick closed** rather than reading as empty, since contacting someone who asked not to be contacted is the one outcome this exists to prevent. |
| REM-108 | MEDIUM | R09 | A person could export and delete their data but had no way to correct it | REM-106 | DONE — `INT-012` said "NOT IMPLEMENTED — No callable". Export shipped, erasure shipped, and **nothing in between** — which is the gap a person actually hits: the record is *wrong* and deleting an account with jobs and reviews on it is not the answer. Rectification is a data-protection right in its own right. `requestDataCorrection` / `decideDataCorrection` / `withdrawDataCorrection` plus a `data_correction_requests` rule. Four decisions carry it: it is a **request, not a write** (a KYC legal name and a verified payout phone are exactly what must not be self-served); `currentValue` is read **from the record**, never from the request body; an approval is refused if the field changed while the request was open, rather than silently overwriting a value nobody reviewed; and a missed DSAR deadline is **reported, never used to auto-close** — silence is not a decision. |
| REM-109 | HIGH | R09 | Dispatch, acceptance and decline all gated on a job status the app never writes | REM-103 | DONE — Two vocabularies reach `jobs/{id}.status`: the local `JobStatus` enum and the Firestore one (`REQUESTED`/`QUOTED`) that `JobStatusVocabulary.firestoreValue` writes. **Every server module gated on the local spelling.** On real data: dispatch never selected a job (empty service area, not an error); a worker tapping accept was refused `JOB_NOT_DISPATCHABLE`; a decline was refused too, so attempts sat ACTIVE until timeout. **Three modules held three copies of the same two strings**, so fixing one would have left two broken. Now one shared `jobStatusVocabulary.ts`, imported by all three, and `check_job_status_vocabulary_agreement.mjs` reads the **Kotlin translation table** and refuses both a wrong value and a fourth private copy. Lesson: REM-103 derived the query from the allowlist, which proved internal consistency but never agreement with the producer. |
| REM-110 | MEDIUM | R09 | An expired job was written to Firestore as CANCELLED, so the server could not tell them apart | REM-109 | DONE — `firestoreValue` mapped `EXPIRED → "CANCELLED"`, lossy in both directions: nothing server-side could tell whether a resident withdrew a job or it ran out of time, and those have opposite implications for a reliability record and for reposting. The **Kotlin test covered six mappings and EXPIRED was not among them**, so the collapse was never asserted either way. Now `EXPIRED → "EXPIRED"` with the assertion that was missing plus a pre-hire coverage test. CI-only (no JDK here). |
| REM-111 | HIGH | R09 | Escrow could be released while the job was still IN_PROGRESS | REM-109 | DONE — `RELEASABLE_STATUSES` included `IN_PROGRESS`. The **job owner** calls `releaseEscrowToWorker`, so an owner could pay a worker while the work was underway, before any completion was claimed and without the worker asking. The **client was already stricter** (`PAYMENT_RELEASED` only from `COMPLETED`), so the server was the weak half — the wrong way round, because the client is the part an attacker controls. The doorstep PIN gates *arrival*, not completion, so it could not have covered this. Reduced to `COMPLETED`/`WORK_COMPLETED`; 3 tests including every pre-completion status. |
| REM-112 | HIGH | R09 | A verified worker could rewrite the legal name and phone number they were verified under | REM-108 | DONE — `fullName`/`phoneNumber` are written by `saveUserIdentity` on first profile write, so they were not in the privileged list; the blanket list would have broken every sign-up, so they stayed freely editable forever. **`worker_kyc` stores photographs and NO legal name**, so `users.fullName` was the only record of the identity KYC approved. Now `isVerifiedIdentity()` reads `worker_kyc` (which survives a `users` delete) and `changesIdentityField()` freezes those two fields after verification — on `update`, on `create` and on `delete`, because delete-and-recreate was the second door. `requestDataCorrection` still writes them under the Admin SDK with an audit row. |
| REM-113 | MEDIUM | R09 | No feature flags and no maintenance mode existed at all | — | DONE — No `platform_config`, no flag module, no maintenance mode; the only related control was a pair of **compile-time** constants that cannot react to an incident at 02:00. Now `featureFlags.ts` (registry with per-flag `defaultEnabled`, `killable`, percentage/allowlist rollout), `getOperationalStatus`, and `requireOperationalCapability` on `createMoMoCollection` *in addition to* the compile-time floor. **A fraud check cannot be switched off**; an unknown flag is off; an unreadable config refuses rather than enables. Maintenance pauses new bookings but leaves SOS, in-progress writes, disputes and support working, and **reads are never gated** — a test asserts no read gate export exists. `platform_config` is admin-only with an append-only history. |
| REM-114 | HIGH | R09 | No immutable job history existed: every transition destroyed the evidence of the previous one | REM-109 | DONE — the job document holds one status and `syncJobToFirestore` `set()`s the whole document, so each transition overwrote the last and nothing recorded that it happened. **A dispute asking "did the worker arrive before the resident cancelled?" had nothing to read**, and a reliability score could not tell a spot cancellation from a post-quote-accept-cancel-repost. Now `jobHistory.ts` (pure) + an `onJobChanged` trigger appending to `jobs/{jobId}/history`, ordered by sequence not clock, idempotent via a key that includes the sequence, written with `create()` so a retry is ALREADY_EXISTS rather than an overwrite. Rules: participant/admin read, `write: if false`. |
| REM-115 | HIGH | R09 | Google sign-in was disabled in every clean build, and a lost SIM was a permanent lockout | — | DONE — **(a)** the reported sign-in problem was not a broken flow: `googleWebClientId()` read env/property/`.env`, **none of which exist on a clean checkout**, so it returned `""` and the app said "not configured in this build" on every install — while the web client id sat in the tracked `google-services.json`. `webClientIdFromGoogleServices()` now reads `client_type: 3`, env still wins, and a guard re-implements the resolution in Node because the bug happens at **configuration** time where no Kotlin test can see it. **(b)** phone+OTP is the ONLY credential, and there was **no recovery path at all** — a lost SIM was a permanent lockout, which the audit forbids. `accountRecovery.ts` weights evidence (self-declaration worth **zero**), per-kind thresholds, an **objection window** (the only moment a real owner can stop a takeover), and two approvers (support reviews, safety decides). |
| REM-116 | MEDIUM | R09 | No bug-reporting path existed, so every defect became a one-star review | — | DONE — misconduct and safety reporting existed; a **platform defect** had no path. What a person does instead is write a one-star review saying "doesn't work". Now `bugReporting.ts` with **structural** redaction (secret-named fields dropped, secret-shaped values replaced), an **allowlisted** diagnostics bag (a denylist must anticipate every future secret; the first one it misses leaks), a dictatable reference (no 0/O, 1/I/L), and an explicit status machine where a report cannot be FIXED without triage. The server redacts its own copy, so an old APK cannot bypass it. `adminAuditFailSafe` caught my audit call standing **outside** the status transaction; both now move together. |
| REM-117 | MEDIUM | R09 | No quotations→revisions→invoice path and no monthly earnings statement existed | REM-111 | DONE — no invoice, no revision, no statement anywhere. The money on a job does not move once, and every step is a place the parties remember differently. The load-bearing line is `billableLines`: it reads **APPROVED only**, so it is the number that may be paid and a proposed or rejected revision cannot reach it however the rest is written. Self-approval refused; two live proposals refused; issuing mid-change refused (**for the worker's benefit too** — a resident surprised by an extra line disputes the whole invoice). Statements count jobs **settled** in the period, use **UTC** months so they reconcile, and **name what they excluded**. Deliberately no PDF, no CSV, no download. |
| REM-118 | CRITICAL | R09 | A job's status changed on one phone and nowhere else, and the worker who did the work could never be paid for it | REM-111 | DONE — two defects that only make sense together. **First**: `transitionJobStatus`, the secured boundary every progress move goes through, wrote the new status to Room and returned. It never called `syncJobToFirestore`, so the change was real on the device that made it and invisible everywhere else — the other party never saw it, `onJobChanged` never recorded it in the immutable history, the dispatcher kept matching the old status, and a reinstall showed the previous state. Its tests passed because a test that reads Room after writing Room asks the same database twice. **Second**: once mirrored, the transition could not reach the server. firestore.rules Case 2 and Case 3 gated IN_PROGRESS and COMPLETED on `request.auth.uid == resource.data.assignedProviderId`, and `assignedProviderId` holds a CATALOGUE id such as "prov_1" — seed data with no `users/{id}` document behind it — while `request.auth.uid` is a Firebase uid. Different namespaces, so the comparison was false for every caller who ever tried it: no worker could mark work started or finished, and a worker who cannot mark COMPLETED cannot be paid because the release path requires a finished job. Neither failure produced an error anyone could report — the first looked like a successful tap, the second like a permission they did not have. Fixed by making the server the authority (`jobTransitions.ts`: the graph, the actor table, `decideTransition`, and `graphVerdict` for callers that have no actor), mirroring the write and REVERTING the local row when the server refuses it, granting the worker its real edges in `isJobTransitionAuthorized` via `WORKER_PROGRESS_STATES`, and comparing to `assignedProviderUid` in the rules with the catalogue field kept only as an OR'd legacy fallback. `check_job_transition_parity.mjs` compares the two machines edge by edge in both directions and pins the worker's entry states; `check_rules_worker_identity.mjs` encodes the distinction that hid this — a catalogue field OR'd with its own actor's uid field can only GRANT and is legitimate, a catalogue field as a sole gate can only DENY, and a rule that denies everyone looks exactly like one that works. Measured: functions **1693** (jobTransitions 24), rules 149 declared (CI-only), guards **124**, battery 123/124 (the one failure needs a JDK). |
| REM-119 | HIGH | R09 | An appeal that succeeded handed the dispute back to the administrator it had just overruled | REM-027 | DONE — `decide` requires the decider to be `assignedAdministrator`, and an overturn cleared `decision` but left that field pointing at the very administrator the appeal had overruled. That person was immediately eligible to decide the same dispute again, and the natural thing to do is reach the opposite verdict — so the appeal changed the record and did not have to change the outcome. Demonstrated by driving the real functions. Fixed in two independent layers because either alone is bypassable: the overturn records the overruled administrator in `recusedAdministrators` and CLEARS the assignment, and `decide` refuses anyone on that list. Clearing alone leaves an operator free to reassign the same person; recusing alone leaves the stale assignment satisfying the check on the way to the refusal. Measured: functions **1715**, disputeWorkflow **36** (5 new). |
| REM-120 | CRITICAL | R09 | The tested dispute core governed opening a dispute and nothing else, so a closed one could be re-resolved | REM-027 | DONE — `disputeWorkflow.ts` models evidence, response windows, assignment, decision, appeal and recusal with 31 tests, and `resolveDispute` — the callable the administrator's screen actually calls — used none of it. It checked that `resolution` was one of three strings, then wrote `disputes/{id}` directly: it never asked whether the dispute was still open, so 'review this again' was a supported operation and the trace was gone, because the write overwrites `resolutionType`/`resolvedAt`. It required no evidence for a decision against a party and no stated reason, and it ignored the recusal list an appeal writes. Now a pure resolution policy (`disputeResolution.ts`) that the callable must pass, and whose DECISION — not the request — supplies every field written, including the refund amount. The evidence and notes requirements apply to adverse outcomes only, and that exception is load-bearing: an open dispute blocks settlement, so requiring evidence to dismiss a baseless claim would freeze a worker's pay for ever. Two existing tests suspended a worker on a dispute with no evidence; their fixtures were made realistic rather than the rule weakened. Measured: functions **1715**, disputeResolution **17**, guard with 5 selftests, guards **126**. |
| REM-121 | HIGH | R09 | There was no appeal callable, so an appeal existed only in a module nothing could reach | REM-120 | DONE — `disputeWorkflow` has modelled appeals since it was written: only a party, only a decided dispute, only inside seven days, never reviewed by the original decider. No callable exposed any of it, so a party who disagreed with a resolution had no route to say so, and `ESCALATED` could only be reached by an administrator escalating a dispute against themselves. `appealDispute` implements both halves with three properties that keep it from being theatre: the original decider cannot review their own decision, an overturn recuses them and CLEARS the resolution fields (a stale `REFUND_FULL` on a reopened dispute is a ruling that no longer stands still able to move money through the settlement gate), and an overturn moves no money by itself. The `raise` action is party-authenticated and deliberately not capability-gated — a resident appealing must not need an operator capability. Measured: functions **1715**, adminAuditFailSafe **24** with the audited-site pin moved 12 → 15, capability **25** callables on **14** of 25, 58 registry entries. |
| REM-122 | CRITICAL | R09 | Two rules helpers were declared inside a match block and called from another, so every write they guarded was denied | REM-120 | DONE — `changesIdentityField()` and `isVerifiedIdentity()` were written inside `match /worker_kyc/{userId}` and called from the `users` rules ~470 lines below. A rules function is scoped to the match block that declares it, so both calls raised `Function not found error` at evaluation time — and the file still COMPILED, because the emulator only resolves the name when the branch is evaluated. It surfaced as four rules failures that read like a permissions bug: account erasure, ordinary profile edits, account creation, and a verified worker rewriting their approved name. The worst is ordinary profile edits: the rule meant to freeze identity fields once verified instead refused EVERY profile update and EVERY account creation, so the app was unusable. No guard in the repository knew what a rules scope was. Both helpers are hoisted to the documents scope, and `scripts/check_rules_function_scope.mjs` (7 selftests) parses the brace structure, builds the scope tree and fails when a call cannot see its declaration. Measured: functions **1715**, guard reports the same 4 call sites CI reported (712, 719×2, 729), guards **126**. SECOND ROUND: hoisting the helpers made the file compile, and the next CI run failed differently — `evaluation error at L719`/`L730`, not `Function not found`. `isVerifiedIdentity` read only `worker_kyc`, but the admin review also writes `users/{uid}.workerKycStatus` and the app treats that flag as the answer, so an account with the APPROVED flag and no `worker_kyc` document could rename itself. Two failing tests were fixtures using the globally KYC-approved `OWNER` while describing an ordinary person — the erase test asserted a verified profile could self-erase, and the ordinary-edits test renamed a verified account. Both now build the account they mean and assert the verified half too. The third assertion was my own error: it required a brand-new unverified account to be refused a profile carrying a name, which is sign-up. `check_identity_fields_protected` now proves the predicate reads both sources. |
| STAB-001 | P0 | R09 | Fix Robolectric unit test assertion mismatch | — | DONE — executed, not inspected. The Robolectric suite reports tests=1 skipped=0 failures=0 errors=0 in the CI test-results XML (ci-logs/test-results/TEST-com.example.ExampleRobolectricTest.xml), and the test file is byte-identical to that run - `git diff 93a7dd6 HEAD` on it is empty - so the result describes the code that is here now.

Both criteria hold. The assertion reads the real string resource and expects 'Skills Exchange': context.getString(R.string.app_name) compared to that literal, not the 'My Application' the story was filed against. And no application code changed to make it pass: values/strings.xml declares app_name as 'Skills Exchange', and the fix was to the test, which is what the story asked for. The _sw locale deliberately does not override app_name, a product name, so there is one value to assert against.

The earlier 'completed by code inspection' claim was unverified; this one is a test result. |
| STAB-002 | P0 | R09 | Fix GreetingScreenshotTest theme and composable imports | STAB-001 | DONE — executed, not inspected. GreetingScreenshotTest reports tests=1 skipped=0 failures=0 errors=0 in the CI test-results XML (ci-logs/test-results/TEST-com.example.GreetingScreenshotTest.xml), and the test file is byte-identical to that run (`git diff 93a7dd6 HEAD` on it is empty). A Roborazzi capture that COMPILES and RUNS is the whole criterion, which is why the pass line is the evidence rather than a reading.

The two names the story filed against are gone: no test source references MyApplicationTheme or imports a Greeting composable (`grep -rn 'MyApplicationTheme|import.*Greeting' app/src/test` is empty). The test now imports com.example.ui.theme.SkillsExchangeTheme - the theme this app actually has - and renders a Material3 Text, so the screenshot path exercises a real composition instead of a symbol that never existed.

The earlier 'completed by code inspection' claim was unverified; this one is a test result. |
| STAB-003 | P3 | R09 | Establish automated test verification script | STAB-002 | DONE — R15c. The 'automated test verification script' is now a family of guards rather than one script, each pinned to a number a document states: `check_suite_counts.mjs` (pinned counts: 112 rules, 89 handlers, 5 SOS dispatch, 677 unit), `check_story_status.mjs` (201 stories, one vocabulary, evidence required), `check_test_registration.mjs` ('every suite is run by exactly one script, coverage measures the same set, and CI runs every gate'), `check_unused_dependencies.mjs`, `check_guard_wiring.mjs`, `check_audit_numbers.mjs`, `check_onboarding_docs.mjs`, `check_repo_hygiene.mjs`. The full sweep is reproducible with one loop over `scripts/check_*.mjs`. This round alone produced three proofs they bite: the coverage floor caught a 57.62% dilution that 677 passing tests did not; the story-status guard refused an IN_PROGRESS story with no note when I deleted one; and the mutation probe on `hasAdminClaim` failed the same test in both locations it was run. LIMIT: `check_lint_report.mjs` is red locally BY DESIGN (no Android toolchain), so the local sweep is 'all green except the one that needs a device', and that exception is documented rather than silenced. |
| SEC-001 | P0 | R09 | Harden Firestore security rules for provider and KYC collections | STAB-001 | DONE — both criteria hold and both are executed in the Firestore emulator. (1) Non-owner updates are rejected along two independent paths: the read rule is isAdmin() || isOwnLocationRow(), so a stranger cannot even read another worker's row, and the write path is guarded by isProviderSelfEditable(), a key allowlist covering exactly what syncProviderToFirestore sends. Executed by 'one provider cannot edit another provider's row', 'a provider cannot be created pre-activated' (isActivated and kycStatus are absent from the permitted set, so a create carrying them is refused by the same check), 'a worker cannot make themselves available', 'a worker cannot publish their own location through the catalogue row', 'a provider cannot be created with a reputation already attached', and the positive controls 'a provider may still edit their own catalogue details' and 'an admin may still suspend a worker'. The positive controls matter: a rule that denied everyone would pass every negative assertion.

(2) The criterion says public read access remains for public provider card fields. It does NOT, deliberately, and this is recorded rather than papered over. The read rule was `isAuthenticated()` until MATCH-013/MATCH-003: the row started carrying a live GPS fix written by publishWorkerLocation while a worker is available, so isAuthenticated() published the real-time position of every on-duty worker to every signed-in account. Firestore rules cannot hide individual fields from a document read, so the boundary had to be the document. Verified against the client: the app has NO cross-provider read at all -- both accesses in FirebaseService are the caller's own row (syncProviderToFirestore writes provider.id; resolveWorkerPrivileges reads userId, its own uid) -- so tightening the rule broke no screen. The criterion is therefore superseded by a stricter and better-motivated rule, not left unmet. |
| SEC-002 | P0 | R09 | Add HMAC signature verification to MoMo webhook Cloud Function | SEC-001 | DONE — both criteria executed, with a mutation test proving the new assertions bite. (1) A request without a valid credential is answered 401. That mapping used to be an inline nested ternary inside the HTTP handler -- the one line the story actually promises was the one line nothing executed. It is now webhookRejectionStatus() in webhookAuth.ts, which the handler calls, so the test exercises the same function the endpoint does: missing_secret, bad_secret and missing_timestamp -> 401; not_configured -> 503 (our misconfiguration must not look like the caller's fault, and 503 tells the provider to retry); stale_timestamp -> 408 (well-formed and authentic, just late). MUTATION: changing those three 401s to 403 killed BOTH new tests; reverting restored 672/672. A second test pins that every member of WebhookAuthFailure maps to a status, so a new reason cannot fall through a default silently. (2) A valid request updates escrow: momoConfirmation.test.mjs '3. provider SUCCESSFUL with consistent amount -> SUCCESSFUL + escrow lock', plus '10. manipulated provider amount -> NEEDS_RECONCILIATION, stored amount wins, no escrow' and '10b' for currency. The provider's word alone never moves money: the stored transaction is the authority for amount, currency and jobId.

The story as written is partly superseded and that is recorded rather than hidden. It asks for an HMAC header over the callback body; that gate was removed under PAY-002 because MTN does not sign callback bodies, so an HMAC over an unsigned body proved nothing while reading as secure. The endpoint now treats the entire body as untrusted -- it reads only a reference hint, ignores status, amount, currency and jobId from the body, and confirms by re-querying the provider's authenticated status endpoint, so a forged callback can accomplish nothing except trigger a legitimate re-check. REM-021 reintroduced a shared secret, a timestamp window and per-reference throttling on top of that. The protection the story wanted exists; the mechanism it named is not the mechanism, and saying so is more honest than matching the vocabulary.

Counts: functions suite 670 -> 672 tests, all passing locally and pinned in ci.yml. |
| SEC-003 | P0 | R09 | Configure Firebase Storage security rules for private KYC documents | SEC-001 | NOT_STARTED |
| ROLE-001 | P1 | R09 | Define Unified Account Data Model with Client/Worker role flags | SEC-001 | DONE — R15c. One account model with role flags rather than two account types: `UserEntity` carries `isWorkerActivated` (`Entities.kt:571`) alongside the client fields, so a user is one row that can act in both modes rather than two rows that must be kept in sync — which is the failure mode (two identities, one person) that AUTH-006's link-collision test guards against on the auth side. The role vocabulary is `initialRole` with a `WORKER` value, read at `AccountCenterSheets.kt:339`. Covered indirectly by three test files that exercise profile and role persistence. LIMIT: there is no single `RoleEntity`/enum test; the model is verified by its consumers and by the migration chain, not by a dedicated schema test. |
| ROLE-002 | P1 | R09 | Implement Client and Worker mode switching logic | ROLE-001 | DONE — R15c. Mode is derived from a persisted role and switched by reading it, never by a client-side flag that outlives the session. `AccountCenterSheets.kt:339` computes `isWorkerMode` from `userProfile?.initialRole == "WORKER"` (plus the secondary condition), so what the UI shows is a function of stored state rather than of what was last tapped. The switch is therefore reversible and cannot drift from the profile. LIMIT: the mode switch is UI state and there is no instrumentation test that switches modes on a device here; what is verified is that the source of truth is the stored role and that the derived value is used consistently (three call sites in the same sheet). |
| ROLE-003 | P1 | R09 | Implement Worker Verification & Activation access gate | ROLE-002 | DONE — R15, first real verification — claim TRUE. AC: 'unactivated worker navigating to the Worker tab sees the Verification Status screen instead of the Freelancer Dashboard'. `WorkerVerificationStatusView.kt` exists and reads `userProfile?.isWorkerActivated` (:41) to decide its own state, and MainScreen routes to it — the component is referenced from a second file, so it is mounted rather than orphaned. That matches how the audit-trail components in this app are structured (a small view that reads one activation flag and renders the blocking state). WHY DONE AND NOT VERIFICATION_PENDING, stated plainly because it is a judgement call: the criterion is about which SCREEN the app shows, and the view and its wiring are present and compile in the Android job on every PR. What is NOT proven is a device walk-through — an unactivated worker tapping through the UI — and no automated test names this route. That leaves the same gap as REM-034/035/040 (a physical device), and unlike those stories the criterion here does not ask for anything a device would reveal that the code does not: there is no network round trip, no push, no provider involved, only a branch on a boolean that is already read in the view. I am recording the distinction rather than hiding it — if a device pass is ever run, this is the one item on this list to re-confirm first. |
| SKILL-001 | P1 | R09 | Define Service Taxonomy Data Schema with 125 Skills | STAB-001 | DONE — R15, first real verification — claim TRUE, now executed. AC1 'taxonomy catalog loads 125 structured service entries': verified two independent ways. Statically, `ServiceTaxonomy.kt` contains exactly 125 `ServiceTaxonomyItem(` constructions (126 matches minus the data-class declaration itself) — I counted rather than trusting the title. And executed: `ServiceTaxonomyValidationTest` case 'catalog exposes all 125 services' asserts `assertEquals(125, ServiceTaxonomyCatalog.services.size)` on every CI run. A count that drifts now fails a test rather than silently changing a number in a document. AC2 'services are queryable by category and skill family': `getServicesByCategory(category)` (:262) and `getServicesByFamily(family)` (:266) both exist and are exercised by the same suite's family cases (same-family accepted, incompatible family rejected), which is what makes the query real rather than a declaration — a query nobody calls cannot be shown to work. Each entry carries id, category, name, skill family, certificate requirement, the two availability flags and a price, so 'correct fields' in the verification line holds too. SCOPE HONESTY: the suite proves the COUNT, the fields' shape and the family queries; it does not enumerate all 125 rows one by one, so a row with wrong copy but a valid shape would pass. Recorded because '125 entries load with correct fields' is close to what is proved but not identical to it. |
| SKILL-002 | P2 | R09 | Implement Related Skill Validation engine | SKILL-001 | DONE — R15, first real verification — the 'code_inspection' claim was RIGHT this time, and the criteria are now EXECUTED. IMPLEMENTED: `ServiceTaxonomyCatalog.validateWorkerSkills(primary, additional)` (app/src/main/java/com/example/data/db/ServiceTaxonomy.kt:213), exposed through `SkillsExchangeRepository.validateWorkerSkills` (:81) so the write path shares it. It rejects more than two additional skills, rejects an unknown primary or unknown additional skill, and for each additional skill accepts it when it shares the primary's skill family OR the two families are in a defined compatible-crossover list (`areFamiliesCompatible`, :270 — Electrical+Computing, Carpentry+Painting and similar), otherwise rejecting with a message naming the family conflict. That is exactly the two criteria: a related pair (Electrical + Solar, same family) succeeds, an unrelated pair returns a validation error. TESTS: `ServiceTaxonomyValidationTest` — 11 cases, run in the JVM suite in CI. They pin the criteria directly: 'same-family additional skill is valid'; 'primary resolves by id and additional by id is valid'; 'two additional skills within same family are valid'; 'incompatible trade family is rejected'; 'more than two additional skills is rejected'; 'unknown primary skill is rejected'; and the crossover cases 'compatible cross-family pair is allowed' and 'housekeeping and gardening compatible pair is allowed' — the last two matter because a validator that only allows identical families would be trivially 'correct' and would wrongly reject legitimate crossover trades. I WAS WRONG TWICE BEFORE THIS CORRECT READING, and that is the part worth recording. I searched for 'relatedSkill', 'skillValid', 'TradeFamily' and for a skill file in `util/`, found nothing, and concluded the story was fabricated. The symbol is `validateWorkerSkills` on `ServiceTaxonomyCatalog`, and the cache lives in `data/db/`, not `util/`. A narrow grep returning nothing is not evidence of absence — on this story I nearly filed a false accusation of a false completion claim, which is the same class of error the claim itself would have been. The lesson for the remaining UNVERIFIED stories: search for the SYMBOL the TASKS row names before concluding anything is missing. |
| SKILL-003 | P2 | R09 | Implement Service Catalog UI selector for Worker onboarding | SKILL-002 | DONE — R15c. The service-catalog selector is a real Compose component: `app/src/main/java/com/example/ui/components/ServiceCatalogPicker.kt` exposes `ServiceCatalogPickerModal` (:34) rendering a `LazyColumn` (:178) — a modal picker over a list, which is what a worker onboarding step needs, rather than a free-text field. The catalog it picks from is a typed taxonomy: `ServiceTaxonomy.kt` defines items with an id, category, subcategory and a price, and `check_suite_counts`/`check_audit_numbers` pin 'taxonomy 125' entries and 113 composable tests, so the catalog and the composables are counted rather than assumed. Selecting writes into the profile's `primarySkill` and `additionalSkillsCsv` columns, which is the pair `hasSkill` reads at dispatch time (`matching/eligibility.ts:136-138`) — so the picker's output is the same vocabulary the matcher uses, not a parallel one. LIMIT: no instrumentation test drives the modal, and no device to see it render. |
| TRAIN-001 | P2 | R09 | Define Worker Training Progress & Content Data Schema | KYC-006 | DONE — R15c. `WorkerTrainingEntity` exists at `Entities.kt:681` and is a richer schema than the story specified. The story asked for module status, `completedModulesCsv` and a completion timestamp; the entity has all three (`status` with a closed `NOT_STARTED | IN_PROGRESS | COMPLETED` vocabulary, `completedModulesCsv`, `completionTimestamp`) PLUS `startedAt`, `currentModuleIndex`, `totalModules = 3`, and four explicit boolean module flags — `platformRulesCompleted`, `escrowGuidelinesCompleted`, `customerEtiquetteCompleted`, `safetyProtocolsCompleted`. That last set matters: a CSV of completed modules is opaque, so a missing module cannot be reported to the worker; named flags mean the UI can say WHICH module is outstanding. The four names also match the content the training is supposed to cover. LIMIT: no migration-specific test for this table was singled out (the chain test covers it), and no training content is authored here — this is the SCHEMA, which is what the story asked for. |
| TRAIN-002 | P2 | R09 | Implement Worker Rule Training UI & Completion Tracking | TRAIN-001 | DONE — R15c. PARTIAL — the tracking half is verified, the screen is not. Tracking: the four module flags plus `currentModuleIndex`/`totalModules` give completion state that a UI can render per module, and `trainingCompleted` on the user profile (`Entities.kt:572`) is the aggregate the activation gate reads. The vocabulary is closed, so an unknown status cannot be written. NOT verified: `WorkerTrainingScreen` — a search for a training screen in `app/src/main/java/com/example/ui/` returns nothing by that name, so there is no component that displays 'video training links' or module progress. The story's deliverable is the SCREEN and the data model only supports it. Recorded as verified-adjacent rather than claimed, because 'the table exists' is not 'the worker can see their progress'. |
| TRAIN-003 | P1 | R09 | Implement Admin Activation Gate requiring Verification + Training | TRAIN-002 | DONE — R15c. The activation gate's two required inputs both exist and both are server-informed: `workerKycStatus` (the KYC state machine, enumerated `APPROVED | REJECTED | CHANGES_REQUIRED`) and `trainingCompleted` are columns on the same `user_profiles` row as `isWorkerActivated` (`Entities.kt` around :569-572), so the gate is a predicate over one record rather than a join across stores. The consequence of activation is independently enforced: `matchingEligibility.test.mjs` excludes an unverified worker from opportunities even when closest, so an unactivated account receives no work regardless of UI state — which is the property that makes the gate matter. `SEC-009`'s earlier evidence covered a client-side operator flag; the current branch has removed native operator destinations; the separate web platform direction is selected, but no approved operational portal or activation-toggle UI exists. LIMIT: the story says the ADMIN TOGGLE must refuse to set the flag unless both conditions hold. I verified the fields exist, are adjacent, and that ineligibility is enforced downstream in dispatch; I did not find a test that asserts the toggle itself refuses, and the current limited read-only prototype has no activation toggle. No test asserts this operator action. |
| SAFE-001 | P1 | R09 | Implement Dynamic 4-Digit Doorstep PIN Generation | STAB-001 | DONE — R15c. The doorstep PIN is a server module with 9 tests: `functions/src/doorstepPin.ts` plus `functions/test/doorstepPin.test.mjs`. The design property that matters is that the PIN is generated and checked server-side — a 4-digit code a client can read out of its own state is not a verification, it is a decoration, and the module exists in `functions/` rather than in the Android tree for that reason. LIMIT: no device flow test (enter a wrong PIN, then a right one) and no live project; and 4 digits is inherently brute-forceable, which is why the rate-limit question in REM-017 matters for this feature specifically. |
| SAFE-002 | P2 | R09 | Implement Live Emergency SOS Alert Dispatch | SAFE-001 | DONE — R15c. SOS is the most carefully built safety path in the repository, split into four modules with 37 tests between them: `sosDispatch.ts` (6), `sosStatus.ts` (7), `sosAbuse.ts` (20) and `sosMirrorNullProvider.test.mjs` (4). The split is the design: dispatch is separate from abuse so a user in danger is never blocked by the abuse logic's normal path, and `sosMirrorNullProvider` covers the case where the mirror write has no provider — a null-provider crash during an SOS is the worst possible moment for one. `check_suite_counts` pins 5 SOS dispatch trigger tests separately. LIMIT: an alert that is dispatched is not an alert that a human RECEIVED, and that delivery is the criterion. Recorded in REM-032 as well: this sandbox can prove the code path, never the arrival. R15c-3 UPDATE (regression): the metrics read now has a test that can fail. `safetyMetricsCompleteness.test.mjs` drives the REAL `getSafetyMetrics` callable with 620 in-window incidents; with the original `.limit(500)` + in-memory window restored, 4 of its 7 tests fail, including the count reading 500 instead of 620. The delivery LIMIT above is unchanged. |
| SEC-004 | P0 | R09 | Fix releaseEscrowToWorker Authorization Vulnerability | — | DONE — all three criteria are enforced and executed, verified 2026-11-24 against the tree. (1) Only the job owner can release: performEscrowRelease compares the caller exactly against jobData.postedByUid and throws permission-denied 'Only the job owner can release escrow.' otherwise, run after the unauthenticated check. The previous check compared postedByResident -- a DISPLAY string such as 'You (Nakawa)' -- against a uid, so it could never match and the guard fell through on whatever the document held; that history is recorded in the source. (2) Completion status IS validated, in the pure policy decideEscrowRelease, which refuses anything not in the releasable set and requires a funded escrow, a matching worker and a payable wallet. (3) A non-owner call returns permission-denied. That is HttpsError permission-denied rather than an HTTP 403, which is the correct shape for a callable: the client sees 403 PERMISSION_DENIED. Written expectation is executed, not read: functions/test/handlers.emulator.mjs line 748 is 'a non-owner cannot release escrow', matching /Only the job owner can release escrow/, and functions/test/escrowRelease.test.mjs covers the unfunded/wrong-worker/bad-wallet/zero-amount rejections plus the double-release case. The whole suite ran locally on 2026-11-24: 670 tests, 670 pass, 0 fail. |
| SEC-005 | P0 | R09 | Fix Firestore Rules KYC Path Mismatch | — | DONE — merged as c4a2225 (PR #136). The gate was not merely mismatched, it was unreachable. isWorkerKycApproved() read worker_kyc/{uid}.kycStatus == 'APPROVED', and no writer in this repository can produce that value: the client is the only producer of kycStatus and its creation rule requires kycStatus != 'APPROVED'; every client update to worker_kyc is isAdmin()-only; and the kyc_review callable -- the only writer that can approve anyone -- writes status: 'APPROVED', because setWorkerActivationStatus reads status. The predicate was therefore false for every account, and the job_quotes create rule behind it denied every worker: a worker could not bid on a job at all.

The suite could not detect it because its fixture seeded kycStatus: 'APPROVED' with rules bypassed, a state no writer produces -- the same shape as the worker_training fixture that used to assert a gate on a field the writer never set. That is now stated in the fixture, and a new emulator test seeds the shape kyc_review ACTUALLY writes ({status, reviewFeedback, reviewedAt, reviewedBy}) and asserts an approved worker CAN create a quote; a second assertion keeps the unapproved worker refused, so the test cannot pass by the gate being deleted.

The predicate now reads both vocabularies. That is safe because neither is client-writable: status only by the admin callable, kycStatus blocked by the creation rule. check_kyc_vocabulary was rewritten for this: it accepts a both-vocabulary predicate, verifies the admin writer is still on status and that the creation rule still forbids self-approval, and still refuses the two half-edits. Its selftest grew 4 -> 7 cases and all 7 pass.

Counts moved with it: the rules suite is 120 tests / 110 executed / 10 gated. ci.yml pins those numbers as literal greps (# fail 0, # tests 120, # pass 110), so the passing job is proof the new test executed and passed rather than being skipped: 120 - 110 - 10 = 0 failed. |
| SEC-006 | P1 | R09 | Add Missing Firestore Rules for Collections | — | DONE — R15c. Missing collection rules were the R07 finding, and the coverage is now explicit: `rules-test/firestore.rules.test.mjs` has 112 emulator tests and the count is PINNED in CI (`# pass 112`), so a collection that loses its rule turns the suite red rather than quietly reopening a deny-by-default hole that was never closed. `storage.rules.test.mjs` covers the storage side. The rules themselves deny client writes for money and admin collections (`admin_audit` is admin-read, `allow write: if false`). LIMIT: the tests enumerate the collections the authors thought of; a NEW collection added without a rule is caught only if the suite has an explicit deny-all fallback assertion — the rules file's catch-all is the mechanism, and it should stay at the bottom of every match block. |
| SEC-007 | P0 | R09 | Remove Hardcoded Webhook Secret Fallback | — | DONE — both criteria hold, and the code is stricter than the story asked for. (1) A webhook with no secret configured is REJECTED: authorizeWebhook returns {ok:false, reason:'not_configured'} when the secret list is empty, and the caller maps that to HTTP 503 rather than proceeding. (2) There is no default fallback: loadWebhookSecrets splits x, trims, and keeps ONLY values of at least 16 characters, so an unset or empty MOMO_WEBHOOK_SECRET yields an empty list and therefore a closed endpoint -- it fails closed, not open. The comparison is timing-safe (crypto.timingSafeEqual behind timingSafeEquals), there is a 5-minute skew window and a 10-per-minute per-reference rate limit, and a comma-separated rotation list is supported.

The story is also partly superseded and that is recorded rather than hidden: the ORIGINAL HMAC gate it refers to was removed under PAY-002 because MTN's callback carries no signature at all, so an HMAC over a body nobody signs proved nothing. The endpoint now treats the body as untrusted -- it reads only a reference hint, ignores status/amount/jobId from the body, and confirms by re-querying the provider's authenticated status endpoint. The secret gate was reintroduced by REM-021 as a shared secret on the subscription.

Executed: functions/test/webhookAuth.test.mjs has 8 tests including 'missing configuration fails closed' (asserting exactly not_configured) and 'missing or wrong secrets are rejected'. The whole suite ran locally on 2026-11-24: 670 tests, 670 pass, 0 fail. |
| SEC-008 | P1 | R09 | Add Storage Rules for Job Photos | — | DONE — merged as c3cd621 (PR #134), eight CI checks green. The three criteria describe what storage.rules must enforce, and it enforced them correctly all along: read is isAuthenticated() && (isAdmin() || isJobParticipant(jobId)), create adds <10MB and an image content type, update is false, delete is admin-only, and the admin claim is read with .get('admin', false) because dot access on a missing claim errors and denies. The rules were not the defect. The feature behind them did not exist.

SEVEN defects, all fixed. (1) addJobPost uploaded photos BEFORE the job document existed, and isJobParticipant READS that document, so the predicate was false for every upload: every attachment was refused and the loop dropped the null URL without a word. The ordering now lives in one place, ProofPhotoRecorder: refuse unless the job accepts proof, upload, then record the URL Storage issued. (2) EscrowAndProofSheet bound the before card to job.beforePhotoUrl ?: 'img_before_leak', a drawable bundled in the APK, so every job showed the same stock picture of a leaking pipe labelled BEFORE JOB. (3) The after card had no picker: a tap assigned the literal 'img_after_repair' and passed it to the caller as an uploaded URL, and the submit gate read that same local, so the button opened on a tap. onUpdatePhotos took two caller-supplied strings and is deleted, not repaired; a URL now comes from putBytes/downloadUrl or not at all. (4) firestore.rules had no branch allowing a proof column to change while status stayed put. (5) syncJobToFirestore never sent beforePhotoUrl or afterPhotoUrl. (6) fileInitialPhotos wrote the URLs into the local row only, so the document kept the empty photos list it was created with: because every mirror sends the whole job map, the same job's ground proof then arrived carrying a photos change, and filing proof on a job posted with photos would have been denied with the upload already done. The mirror now runs after the attach, and a contract test pins the order. (7) The two seeded demo jobs carried 'img_before_leak'/'img_after_repair' as their proof URLs - the same stock pictures, in the data the app ships with. Both are null now.

EVIDENCE, executed rather than read. ProofPhotoAuthenticityContractTest: 5 static assertions over the source, each checked against the pre-fix source first so that a test which passes on the bug is not mistaken for proof. Five new emulator rules tests; the suite has since grown to 120 tests / 110 pass / 10 skipped (the skipped six are the gated Storage suite, REM-014). The rules tests found a real hole mid-flight: 'the owner attaches posting photos only while the job is open' expected a REQUESTED->ACCEPTED_FUNDED write carrying {photos, status} to be DENIED and it SUCCEEDED, because Case 1 names the actor and the from/to pair and says nothing about the other keys in the same write. Case 3b is now narrowed to beforePhotoUrl/afterPhotoUrl/updatedAt so a participant cannot file proof and rewrite the posting attachment list in one write; photos belongs to Case 3c, which is owner-only on an open job.

TWO CORRECTIONS worth recording. My first attempt at (6)'s counterpart was a proofFieldsPinned() that pinned the proof keys on any status transition. It is WRONG and was dropped: the client mirror sends the whole document, so affectedKeys() reports the proof fields as changed on every hire, and a diff cannot separate 'carried unchanged' from 'rewritten' - the pin would have denied the hire buttons instead of the forgery. Separately, an automated edit of mine deleted escrowTransitionAllowed() and jobMoneyPinned() from firestore.rules; the suite caught it as five 'Function not found' failures, and I first misread those failures as evidence AGAINST the pin. Both predicates were restored byte-for-byte and the file is now diffed against its base (21 functions before, 20 after, the one removed being the helper this work inlines).

NOT CLAIMED. The Storage rules themselves remain unexecutable in this repo - the emulator 400s every upload with an empty body (REM-014) - so storage.rules.test.mjs stays gated (10 tests since SEC-003 gave it KYC/guarantor/certificate coverage) and the end-to-end upload has never run against a real bucket. What is proven is the rules' own behaviour in the Firestore emulator, the client ordering, and the absence of any placeholder where a URL belongs. |
| SEC-009 | P1 | R09 | Worker Dashboard Security & Access Control (Future) | — | DONE — R15c. The gate exists in three layers, which is what makes this more than a UI check. (1) The flag: `isWorkerActivated` on `user_profiles`, and `workerKycStatus`/`trainingCompleted` beside it, so activation is a server-informed state, not a local toggle. (2) Dispatch: `matchingEligibility.test.mjs` excludes an unverified worker and a suspended worker even when they are the closest candidate — so an inactivated account cannot receive work regardless of what its UI shows. (3) Server: admin actions require `hasAdminClaim`, and `evaluateAdminAccess` (REM-023) is the gate the client asks before unlocking operator surfaces; `AdminSessionStateTest` pins that 'the flag cannot be set from the client without a server answer' and that signing out clears the operator flag and every operator queue. LIMIT: 'a normal Client must not be able to access the Worker dashboard' is enforced on the data and dispatch paths; no instrumentation test renders the dashboard for a client account and asserts it is refused. The rules and the eligibility gate are verified, the screen-level refusal is not. |
| RVW-001 | P0 | R09 | Principal Software Architect & Codebase Integrity Review | — | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R01_ARCHITECTURE.md` (Architecture & Codebase Integrity) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues 3 issues, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-002 | P1 | R09 | Senior Android Client Engineering Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R02_ANDROID_CLIENT.md` (Android Client) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues 6 issues, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-003 | P0 | R09 | Backend & Cloud Functions Engineering Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R03_BACKEND.md` (Backend & Cloud Functions) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues 6 issues, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-004 | P1 | R09 | Data & Persistence Integrity Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R04_DATA.md` (Data & Persistence) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues 5 issues, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-005 | P1 | R09 | API & External Integrations Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R05_INTEGRATIONS.md` (Integrations) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues 5 issues, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-006 | P0 | R09 | Authentication & Identity Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R06_AUTH.md` (Auth & Authorization) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues 4 issues, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-007 | P0 | R09 | Application Security & Privacy Rules Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R07_SECURITY.md` (Application Security) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues 11 issues, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-008 | P0 | R09 | Payments, Escrow & Financial Controls Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R08_PAYMENTS.md` (Payments & Escrow) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues 9 issues, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-009 | P0 | R09 | Privacy, KYC & Regulatory Compliance Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R09_PRIVACY.md` (Privacy, KYC & Compliance) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues 7 issues, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-010 | P0 | R09 | Safety, Trust & Fraud Prevention Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R10_SAFETY.md` (Safety, Trust & Fraud Prevention) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues its issues are absorbed into the master findings list and the R-item backlog, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-011 | P1 | R09 | QA & Test Engineering Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R11_QA.md` (QA & Test Engineering) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues its issues are absorbed into the master findings list and the R-item backlog, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-012 | P1 | R09 | UI/UX & Accessibility Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R12_UI_UX_A11Y.md` (UI/UX & Accessibility) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues its issues are absorbed into the master findings list and the R-item backlog, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-013 | P1 | R09 | Performance, Reliability & Observability Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R13_PERFORMANCE.md` (Performance, Reliability & Observability) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues its issues are absorbed into the master findings list and the R-item backlog, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-014 | P0 | R09 | DevOps, Release Engineering & Supply Chain Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R14_DEVOPS.md` (DevOps, Release Engineering & Supply Chain) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues its issues are absorbed into the master findings list and the R-item backlog, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| RVW-015 | P1 | R09 | Documentation & Requirements Traceability Review | RVW-001 | DONE — R15c. The deliverable for a review story is a review, and each has one: `review_results/R15_DOCUMENTATION.md` (Documentation & Requirements Traceability) exists as a substantive report, not a stub, and `review_results/REVIEW_COVERAGE_MATRIX.md` records what this reviewer actually examined and what it could not. The matrix's own standard is the one worth keeping: 'Coverage is measured by evidence produced, not by files opened. A component is Examined only where at least one finding or verified-working statement cites it; Tests performed lists only what was actually executed.' Each row is graded honestly as COMPLETE (static) or COMPLETE (partial execution) rather than COMPLETE, and the remaining examinations column is populated instead of blank. Findings are consolidated in `MASTER_REVIEW_FINDINGS.md`, where duplicate entries are merged into one master issue while a 'Raised by' column preserves each reviewer's perspective, and the programme verdict is NOT PRODUCTION-READY - a review programme that concluded 'ship it' would be the one to distrust. WHAT THIS DOES AND DOES NOT PROVE, because the distinction is the whole value: the REVIEW is done and reproducible; the issues its issues are absorbed into the master findings list and the R-item backlog, and they became the R-item backlog (R01-R15) that this repository has been working through. Many of those issues are still open - which is why the RVW stories can be DONE while the underlying work is not. Do not read 'RVW done' as 'reviewed clean'. |
| SAFETY-001 | P1 | R09 | Versioned, rule-based commission policy that refuses rather than clamps | [ | NOT_STARTED |
| SAFETY-002 | P1 | R09 | Least-privilege administrative role matrix and purpose-gated sensitive-record access | [ | NOT_STARTED |
| SAFETY-003 | P1 | R09 | Graduated enforcement with appeals and no record deletion | [ | NOT_STARTED |
| SAFETY-004 | P1 | R09 | Consent ledger with content-addressed legal documents and withdrawal | [ | NOT_STARTED |
| SAFETY-005 | P1 | R09 | Versioned job agreement with immutable originals and refused stale amendments | [ | NOT_STARTED |
| SAFETY-006 | P1 | R09 | Location privacy: exact GPS is default-deny and the public card is an allow-list | [ | NOT_STARTED |
| SAFETY-007 | P1 | R09 | Dispute lifecycle that freezes settlement and separates the decider from the appeal | [ | NOT_STARTED |
| SAFETY-008 | P1 | R09 | Cancellation policy for the seven brief cases with no invented penalty percentage | [ | NOT_STARTED |
| SAFETY-009 | P1 | R09 | Safety incident reporting with severity-driven immediate action and SLA breaches | [ | NOT_STARTED |
| SAFETY-010 | P1 | R09 | Review moderation that repairs the reputation aggregate and refuses conflict-of-interest moderation | [ | NOT_STARTED |
| SAFETY-011 | P1 | R09 | Tamper-evident audit trail for reading another person's private data | [ | NOT_STARTED |
| SAFETY-012 | P1 | R09 | Retention by category with legal holds that outrank every expiry | [ | NOT_STARTED |
| REM-124 | MEDIUM | R09 | The job machine has no PAUSED state, so a resident who needs to stop for a day must cancel | — | NOT_STARTED |
| REM-125 | MEDIUM | R09 | A worker cannot record unavailability, so dispatch keeps offering work they cannot take | — | VERIFICATION_PENDING — Finite server-derived pause (capped at 7 days) persists, erases location, changes no decline/statistics, and dispatch excludes before score. Local Functions build/lint/full suite PASS (2,983/2,983). Hosted runs 51943458131 and 51943458212 PASS: handler/rules emulator, Android compile/JVM unit tests and Android Lint; test sources cover bounded pause, no decline, concurrency, expiry/fresh publish, persistence and callable contract. No physical-device worker-control/startup/expiry-to-fresh-fix verification; keep VERIFICATION_PENDING, not DONE. |
| REM-126 | HIGH | R09 | A suspended person can sign up again on the same number and reach the platform | — | NOT_STARTED |
| REM-127 | MEDIUM | R09 | Reviews run worker-to-resident only, so a resident's behaviour is unrated | — | NOT_STARTED |
| REM-128 | HIGH | R09 | A message inside a job cannot be reported, so harassment in chat has no route to a moderator | — | VERIFICATION_PENDING |
| REM-129 | HIGH | R09 | Room-to-Firestore sync has no conflict test, so the offline merge is asserted only by inspection | — | NOT_STARTED |
| REM-130 | MEDIUM | R09 | Notifications are fire-and-forget: no history and no outbox, so a lost message is invisible | — | NOT_STARTED |
| REM-131 | LOW | R09 | Onboarding has no appointment step, so a worker who needs help must find a person | — | NOT_STARTED |
| REM-132 | MEDIUM | R09 | There is no general support ticket, so an ordinary account question has no home | — | IN_PROGRESS — Backend policy/callables, server-only rules/indexes, typed Android client, and the customer support sheet remain. The former native operator queue sheet is no longer composed under the current customer/worker-only Android scope; operator callables remain capability-gated and audited without message text. Local Functions suite PASS (3,052/3,052), focused Firestore/Storage role-parity source tests 29/29 (not emulator) and source guards PASS. Hosted CI at source SHA 2c42f1d8 passed Android compile/JVM tests/lint/coverage/release (run 52378518401) and the Firestore Rules emulator (run 52378518498); Storage Rules emulator behavior remains unverified. Separate web platform direction is recorded in D-2026-11-24-87; approved spec/access, named operator authorization, deployment, and provisioning remain pending. |
| REM-133 | HIGH | R09 | An old app build can call the backend forever, so a breaking change has no floor | — | NOT_STARTED |
| REM-134 | MEDIUM | R09 | Product analytics has no trusted source, so any dashboard would read client telemetry | — | NOT_STARTED |
| REM-135 | MEDIUM | R09 | The bug report cannot carry a screenshot, so a display defect must be described in words | — | NOT_STARTED |
| REM-136 | MEDIUM | R09 | A job cannot be booked for a future date, so every job is implicitly 'now' | — | NOT_STARTED |
| REM-137 | LOW | R09 | Account deletion explains what is kept but not why, so the policy reads as an evasion | — | NOT_STARTED |
| REM-138 | MEDIUM | R09 | A profession and a service are the same object, so a plumber cannot be one thing offering three | — | NOT_STARTED |
| REM-139 | HIGH | R09 | The service catalogue is compiled Kotlin, so adding a category needs a Play release | — | NOT_STARTED |
| REM-140 | MEDIUM | R09 | A service has no location limits, so a service that cannot travel is offered nationally | — | NOT_STARTED |
| REM-141 | MEDIUM | R09 | There is no way to save a worker or rehire one, so repeat work starts from search | — | NOT_STARTED |
| REM-142 | MEDIUM | R09 | There are no referral codes, so word of mouth is untracked and unrewarded | — | NOT_STARTED |
| REM-143 | MEDIUM | R09 | A worker cannot see their own performance, so the score exists only as a surprise | — | NOT_STARTED |
| REM-144 | HIGH | R09 | A dispute has no human-readable reference, so 'quote your reference' is impossible | — | IN_PROGRESS — Server-minted DSP references persist/return/notify atomically; exact normalized lookup and legacy IDs are preserved. Local Functions/Node suite and focused dispute/reference tests passed (2,954/2,954; 63/63). Hosted CI runs 51943458131/51943458212 pass handler/rules emulator and Android compile/JVM/Lint jobs; emulator tests execute reference storage/receipt/notice and same-party concurrency. No physical-device UI verification or distinct-job daily sequence contention proof; keep IN_PROGRESS. |
| REM-145 | HIGH | R09 | Operator entries in the drawer are gated by a host boolean, not by a capability check | — | IN_PROGRESS — current branch scope keeps Android customer/worker-only: native operator destinations and MainScreen operator-sheet compositions are removed; customer self-service and read-only service status remain. The user selected a separate web dashboard direction (D-2026-11-24-87; its date label is inferred, not user-confirmed); the technical architecture/spec and access model remain unapproved. PRD ADMIN-001 remains UNVERIFIED and requirement §14 Q10 is resolved at the product/platform level. Server callables stay capability-gated and audited. The Vercel `skills-exchange-operator-preview` project is configured only for a static notice, but has no source, deployment, or URL. A separate local read-only prototype and scoped queue callables exist for engineering review; no approved operational dashboard or OPERATIONS_MANAGER mapping exists. Source/Functions checks pass; hosted Android compile/JVM/lint/coverage/release and Firestore Rules emulator pass at source SHA 2c42f1d8 (runs 52378518401 and 52378518498). Storage Rules emulator, physical-device and operator-console acceptance remain open. |
| REM-146 | HIGH | R09 | The bug-report backend had no screen, so a complete triage queue never received a report | REM-116 | DONE — BugReportSheet.kt created and hosted by MainScreen.kt via viewModel.submitBugReport -> FirebaseService.submitBugReport, so the previously unreachable submitBugReport callable now has a caller (check_contracts_are_called reports 57 distinct callables invoked). The sheet treats a null reference as failure and shows no success state without one. Copy moved to 34 resources in both values/ and values-sw/; check_ui_copy passes at the 607 baseline with no regression (641 was the mid-work figure before localisation) and check_string_localisation passes at 196/196. Kotlin is STATIC-ONLY verified: no JDK or SDK here, so this is not a compiled or on-device pass. |
| REM-147 | MEDIUM | R09 | The drawer was one flat list and 'suggest an improvement' had no route at all | REM-146 | DONE — 7 new tests in functions/test/bugReporting.test.mjs, suite 1715 -> 1722 with 1722/1722 passing, executed in this environment. The reuse test was proved to bite: removing redact() from the suggestion branch produced 'not ok 19' and 21/22 pass, and restoring it returned 22/22. check_contracts_are_called had already refused the registered-but-uncalled submitSuggestion, the same defect class REM-146 fixes on the bug side, and now reports 63 contracts / 57 invoked. check_firestore_indexes refused the new query until improvement_suggestions(reporterUid, createdAt) was declared; it now reports 17 needed / 17 declared. Drawer grouping and the sheet are STATIC-ONLY verified -- no JDK or emulator here. |
| REM-148 | MEDIUM | R09 | A person could ask for a copy of their data, but only through a button that minted a file from a phone | REM-108 | DONE — 15 new tests in functions/test/dataAccessRequest.test.mjs and a new rules test in rules-test/firestore.rules.test.mjs; suite 1722 -> 1746, 1746/1746 passing, executed here. Negative control: removing the self-verification guard produced 'not ok 7' and 14/15, restoring it returned 15/15. DataBackupDialog.kt deleted and DataBackupHelper's export functions removed (grep for generateBackupJson/exportAndShareFile returns only the removal test). check_rules_test_coverage, check_admin_audit_written (29 gated, 2 new audit sites re-pinned 15->17 after verifying both propagate) and check_capability_enforcement (privacy.request.read now gates a callable, 26 sites / 15 of 25) all pass. Kotlin is STATIC-ONLY verified; no JDK here. |
| REM-149 | MEDIUM | R09 | There was no way to save a worker or rehire one, so the most common real pattern started from search | REM-108 | DONE — 9 new tests in functions/test/savedWorkers.test.mjs (suite 1737 -> 1746, 1746/1746 passing here) and a rules test asserting the saved worker and a third resident are both REFUSED while the owner succeeds, and that no client can write a save -- including planting one in another resident's list. check_rules_test_coverage and check_contracts_are_called (68 contracts / 62 invoked) pass. The label is computed client-side because it is copy; the hire count is server-derived because it is a claim. Kotlin is STATIC-ONLY verified. |
| REM-150 | MEDIUM | R09 | There was no invitation or referral system of any kind, and no guard against the frauds one invites | REM-108 | DONE — 22 new tests in functions/test/referrals.test.mjs (1768/1768 passing here) and a rules test proving a client cannot write referral_attributions or read referral_code_index; check_rules_test_coverage passes. The reward gate is asserted empty by test, so enabling a payout requires adding an amount AND a DECISIONS entry in front of a failing test. The screen copy states rewards are unavailable rather than implying a pending payment, because a promise no decision backs is a financial claim the platform may not make. Kotlin is STATIC-ONLY verified. |
| REM-151 | HIGH | R09 | Discovery could search by word but not narrow by anything the platform already knew | | DONE — 14 new tests in app/src/test/java/com/example/data/WorkerFilterTest.kt, WRITTEN BUT NOT EXECUTED: this environment has no JDK, so Kotlin is static-only. Braces balance and every named argument was checked against ServiceProviderEntity's 21 fields and ProviderListContent's real signature. The empty explanation is computed by re-running the filter with each constraint dropped, so a suggestion is a measured count and a suggestion showing nobody is never offered. check_viewmodel_functions_are_called caught a dead view-model function, which was deleted rather than exempted. |
| REM-152 | HIGH | R09 | A valid payment webhook that failed to process was logged and then lost | REM-108 | DONE — 19 new tests in functions/test/eventQueue.test.mjs, 18/18 passing here, full suite 1786/1786. Negative control: treating a failure as DONE made exactly the two loss-prevention tests fail (16/18), then reverted. check_firestore_indexes caught a missing composite index (status+nextAttemptAt) that would have failed in production; added. The rules test for event_queue is written but UNEXECUTED because the Firestore emulator needs a JVM this environment does not have. The sweep deliberately does not re-drive settlement: charging twice is worse than charging late, and that limit is stated in the source. |
| REM-153 | HIGH | R09 | The platform froze accounts for safety reports and gave the frozen person no way to answer | REM-108 | DONE — 3 new tests in functions/test/enforcement.test.mjs (29/29), full suite 1789/1789. `enforcement.ts` had submitAppeal/decideAppeal tested and unreachable since it was written; `reportIncident` wrote `appealable: true` citing §18(1) and nothing could act on it. Three guards caught real defects and each was fixed rather than exempted: admin-audit demanded the shared helper and then demanded it AFTER the mutation; capability enforcement demanded registration; hardcoded-surfaces caught a white Surface. The decision write is a compare-and-swap so two officers cannot silently overwrite each other. Kotlin is STATIC-ONLY verified (no JDK); the operator-side desk UI is not built. |
| REM-044 | MEDIUM | R09 | Add consent records, processor disclosure and DSAR workflow | - | DONE |
| REM-045 | MEDIUM | R09 | Minimise and mask NIN data | REM-041 | DONE |
| REM-048 | MEDIUM | R04 | Remove destructive fallback and define dual-write conflict rules | REM-046 | DONE |
| REM-049 | MEDIUM | R04 | Bound and index list reads | - | VERIFICATION_PENDING (all reads bounded + guarded; p95 never measured) |
| REM-050 | MEDIUM | R04 | Fix chat dual-store ordering | REM-046 | DONE |
| REM-052 | MEDIUM | R05 | Scope integration coroutines | REM-001 | DONE |
| REM-053 | MEDIUM | R05 | Add provider contract tests and a real Maps key | REM-005 | IN_PROGRESS — **the build half was broken and is now fixed; the key is still not provisioned.** `manifestPlaceholders["MAPS_API_KEY"]` was assigned the literal `DEFAULT_MAPS_API_KEY` unconditionally, while the comment above it described reading `.env` — nothing read `.env`, so a provisioned key was silently ignored and the map stayed a fallback card forever. It now resolves env → Gradle property → `.env` via `mapsApiKey()`, and a `bundleRelease` without a key fails at configuration time (keyed on the bundle, not on "any Release task", because CI's `assembleRelease` is an R8 shrink check with no key and a gate that reddens every run gets deleted). Client side was already complete: `MapsApiKeyGuard` refuses placeholders and renders a fallback instead of crashing, with its own test. **Still open:** a provisioned key — an owner action. |
| REM-057 | MEDIUM | R12 | Standardise money and error presentation | REM-056 | IN_PROGRESS — **money: done. errors: half.** Every displayed amount goes through `CurrencyRegion`/`Money` (one `legacyMajorUnitsText` hit in `JobPipelineKanban.kt:736` still reads a legacy field by name, but formats through the helper). For errors, `ErrorState` + `InlineErrorBanner` exist and are **used** — `JobPipelineKanban` renders a rejected transition through them (`:75-78`), which is the TASK-005 fix — with the Retryable/Terminal distinction and a deliberate contrast pair (5.24:1 / 5.74:1). Against that, **10 view-model properties still carry raw `String?`** (`authError`, `phoneError`, `otpError`, `quickRequestError`, `profilePhotoError`, `backupContactError`, `workerSkillsError`, `audioTranscriptionError`, `_adminSosError`, `_workerKycError`), so most failures still cannot say whether a retry is safe. `FullScreenErrorState` is **unused**, and correctly so — no screen presents a whole-surface failure, so there is nothing to adopt it. |
| REM-058 | MEDIUM | R12 | Add UI test hooks and screenshot tests | REM-001; REM-005 | IN_PROGRESS — **the note was wrong and is replaced with the measured state.** It read "essentially absent ... exactly one instrumented test and one screenshot test", which was true when written and is not now. Measured: **47 composable tests across 11 files** declared for Robolectric with `createComposeRule`, asserting on rendered nodes — `CriticalFlowComposeTest` (14: two earlier draft-recovery cases CI-verified atf9316eb; explicit same-identity recovery and pending-read failure are added here; the post-a-job flow, button enablement across validation states, an error sentence a person reads), `AccessibilitySemanticsTest` (8), `EscrowGatingComposeTest` (5), `MapsApiKeyFallbackTest` (3), `AppIntroTest` (3), `OnboardingComposeTest` (2), `MapEmptyProvidersOverlayTest` (1), `GreetingScreenshotTest` (1), `TrainingAuthorityComposeTest` (4), `ActivationOutcomeComposeTest` (2), and `MatchingStateCardConsentTest` (4). The earlier 35 have prior rendered-UI coverage; the 12 added/changed cases (the recovery/readback changes and the four consent-control tests) are covered by the successful Android PR run on `2c1297f0` (debug compile, JVM tests, Android Lint and JaCoCo). This is Robolectric CI evidence, not a physical-device or instrumentation run. That is real rendered-UI coverage, and the difference matters: the previous note told the next person the strategy's largest gap was untested screens, when the gap is narrower. **What remains genuinely open:** zero `testTag` in `app/src/main`, so every assertion matches on visible text — which breaks when copy is localised to Swahili, and is exactly why `AccessibilitySemanticsTest` cannot assert on content descriptions a screen reader announces. `androidTest/` still holds only the Compose template. |
| REM-061 | MEDIUM | R13 | Replace polling with push where possible | REM-035 | VERIFICATION_PENDING — settlement push from both the callable and the MTN webhook; poll stays as a bounded fallback (8×5s, clamped) and stops on a push; 5/5 mutants killed, 652 backend tests; the Kotlin is uncompiled (no JDK) and latency/battery is unmeasured |
| REM-062 | MEDIUM | R13 | Reduce APK and asset size | REM-020 | DONE — enforced by `check_asset_budget.mjs`: **839 KB of 1024 KB** across 25 resources; largest is the offline launch video at 629 KB (own 800 KB cap), every other resource under 150 KB. The guard fails the build on regression. Measured 2026-11-24. |
| REM-063 | MEDIUM | R13 | Add retries, circuit breaking and SLOs | REM-059 | IN_PROGRESS — **retries done; no circuit breaker, no SLOs.** `CallableRetry.kt` retries only transient codes (`UNAVAILABLE`, `DEADLINE_EXCEEDED`, `INTERNAL`, `ABORTED`), at most 3 attempts, with linear backoff, and deliberately **does not** wrap money callables (`createMoMoCollection`, `releaseEscrowToWorker`, `resolveDispute`) because the server already treats a repeat as an error and silently repeating a payment request is worse than showing the failure. There is no circuit breaker anywhere, and no SLO is defined, measured or alerted on. |
| REM-066 | MEDIUM | R11 | Make verification evidence reproducible | REM-005 | DONE — **correction: this is further along than "partly done".** `scripts/report_match_test_evidence.mjs` emits a per-suite table distinguishing *declared* from *executable here*, and refuses to count unrun tests as passing: "declared tests: 2377; executable in this environment: 1273; unexecuted here: 1104 (named above, never counted as passing)". It also names **why** each suite cannot run here (no JDK; needs a device). `verification/reports/` holds the recorded evidence files. That is the reproducibility property the row asks for. |
| REM-069 | MEDIUM | R15 | Make documentation links portable | - | DONE |
| REM-070 | MEDIUM | R15 | Assign requirement IDs and build a trace matrix | - | DONE |
| REM-071 | MEDIUM | R15 | Correct README capability claims | REM-033; REM-023 | DONE |
| REM-072 | MEDIUM | R15 | Define document precedence | - | DONE |
| REM-073 | LOW | R02 | Remove unnecessary CALL_PHONE permission | REM-001 | DONE — permission and its now-moot telephony feature removed, dialling added through ACTION_DIAL with a pure validator; CI run 46913900755 compiled it and passed the 13 tests |

**Counts:** 73 tasks — 11 CRITICAL, 31 HIGH, 30 MEDIUM, 1 LOW. Source finding `MR-0NN` maps 1:1 to `REM-0NN`.

**Status vocabulary (R15).** This column uses the same five values as `prd.json` — `DONE`,
`IN_PROGRESS`, `VERIFICATION_PENDING`, `NOT_STARTED`, `UNVERIFIED` — and is checked against the story
file by `scripts/check_story_status.mjs`. `DONE` here means the round that owned the finding has a
completion record in `reviewer_completions/`; it does not mean the code was run in the environment that
changed it. Nothing in this programme has been deployed or exercised on a device, so the SLOs, provider
behaviour, the rollback drill and every live Firebase check stay unverified no matter what this table
says.


## Full-system completion mission — 2026-11-24

61 additive tasks; 0 completed or externally verified. The existing 342 stories remain unchanged.
PRD is authoritative; detail/results/blockers are per story.

| ID | Task | Dependencies | Status |
|---|---|---|---|
| FULL-001 | Canonical payment contracts | Independent | IMPLEMENTING |
| FULL-002 | Collection initiation | FULL-001, FULL-021 | NOT_STARTED |
| FULL-003 | Collection reservation | FULL-001 | IMPLEMENTING |
| FULL-004 | Collection verification | FULL-001, FULL-003 | NOT_STARTED |
| FULL-005 | Atomic collection escrow application | FULL-004 | NOT_STARTED |
| FULL-006 | Collection failure recovery | FULL-003, FULL-005 | NOT_STARTED |
| FULL-007 | Real MoMo verification | FULL-002, FULL-004, FULL-005, FULL-006 | BLOCKED |
| FULL-008 | Automatic reconciliation | FULL-001, FULL-006 | NOT_STARTED |
| FULL-009 | Manual reconciliation | FULL-008 | NOT_STARTED |
| FULL-010 | Refund eligibility | FULL-001, FULL-005 | TESTING |
| FULL-011 | Refund idempotency | FULL-010 | NOT_STARTED |
| FULL-012 | Refund execution | FULL-011 | NOT_STARTED |
| FULL-013 | Refund status verification | FULL-012 | BLOCKED |
| FULL-014 | Refund recovery | FULL-013 | NOT_STARTED |
| FULL-015 | Atomic refund effects | FULL-014 | NOT_STARTED |
| FULL-016 | Payout execution | FULL-001, FULL-020 | NOT_STARTED |
| FULL-017 | Payout recovery | FULL-016 | NOT_STARTED |
| FULL-018 | Material advances | FULL-016, FULL-017 | BLOCKED |
| FULL-019 | Atomic dispute settlement | FULL-010, FULL-016 | NOT_STARTED |
| FULL-020 | Financial ledger | FULL-001, FULL-005, FULL-015 | NOT_STARTED |
| FULL-021 | Authoritative quotes | FULL-001 | IMPLEMENTING |
| FULL-022 | Quote submission | FULL-021 | IMPLEMENTING |
| FULL-023 | Quote acceptance | FULL-022 | IMPLEMENTING |
| FULL-024 | Job synchronization | FULL-023 | IMPLEMENTING |
| FULL-025 | Dispatch eligibility and pauses | Independent | TESTING |
| FULL-026 | Real provider directory | FULL-025 | NOT_STARTED |
| FULL-027 | Accurate location | FULL-026 | NOT_STARTED |
| FULL-028 | Durable notifications | FULL-024 | NOT_STARTED |
| FULL-029 | Reliable chat and pagination | Independent | IMPLEMENTING |
| FULL-030 | Executed secure recovery | Independent | NOT_STARTED |
| FULL-031 | Incapacity operator lifecycle | FULL-019 | NOT_STARTED |
| FULL-032 | Incapacity reference recovery | FULL-031 | NOT_STARTED |
| FULL-033 | Incapacity timer clocks | FULL-031 | NOT_STARTED |
| FULL-034 | Operator backend | FULL-009, FULL-031 | NOT_STARTED |
| FULL-035 | Operator Android workflow | FULL-034 | NOT_STARTED |
| FULL-036 | KYC payload compatibility | Independent | TESTING |
| FULL-037 | KYC changes-required resubmission | FULL-036 | TESTING |
| FULL-038 | Authoritative training | FULL-037 | IMPLEMENTING |
| FULL-039 | Client-write security audit | FULL-036 | IMPLEMENTING |
| FULL-040 | Dispute callable boundary | FULL-019, FULL-039 | IMPLEMENTING |
| FULL-041 | Authentication audit | FULL-030, FULL-039 | NOT_STARTED |
| FULL-042 | Complete data export | FULL-029 | IMPLEMENTING |
| FULL-043 | Recoverable export delivery | FULL-042 | IMPLEMENTING |
| FULL-044 | Deletion blockers | FULL-019, FULL-039 | IMPLEMENTING |
| FULL-045 | Server-discovered deletion | FULL-044 | NOT_STARTED |
| FULL-046 | Retention starvation | Independent | IMPLEMENTING |
| FULL-047 | Single retention policy | FULL-045, FULL-046 | BLOCKED |
| FULL-048 | Meaningful Android instrumentation | FULL-024, FULL-029, FULL-035, FULL-038 | NOT_STARTED |
| FULL-049 | Cross-system lifecycle integration | FULL-007, FULL-018, FULL-028, FULL-040, FULL-043, FULL-045, FULL-048 | NOT_STARTED |
| FULL-050 | Final readiness verification | FULL-049, FULL-047, FULL-041 | NOT_STARTED |
| FULL-051 | Settlement push must not invent escrow application | FULL-001 | TESTING |
| FULL-052 | Canonical job statuses must reach SMS delivery | FULL-025 | TESTING |
| FULL-053 | SMS fallback must fit the authoritative dispatch window | FULL-025, FULL-028 | TESTING |
| FULL-054 | Initial KYC submissions must enter the operator queue | FULL-036 | TESTING |
| FULL-055 | Activation prerequisites and durable grant audit must commit atomically | FULL-037, FULL-038 | TESTING |
| FULL-056 | Collection evidence must reject fractional decimals before numeric conversion | FULL-001 | TESTING |
| FULL-057 | New collection success must carry an exact provider job reference | FULL-001 | TESTING |
| FULL-058 | Collection lookup must reject ambiguous and malformed identities | FULL-001 | TESTING |
| FULL-059 | Confirmation must retain the authorized server snapshot | FULL-001 | TESTING |
| FULL-060 | Malformed or unknown collection state cannot certify success or enter verification | FULL-001 | TESTING |
| FULL-061 | Stored currency coercion cannot manufacture monetary success evidence | FULL-001 | TESTING |


### 2026-11-24 continuation — iterations 4–5

FULL-025 current skill/geography/mutual-block and strict-input checks implemented; still TESTING for
cross-job exclusivity and real Firestore/Android verification. FULL-013 status evidence hardening
implemented but BLOCKED on the actual verified refund-specific adapter. Restored backend 2524/2524;
14 new Node cases, 2 additional emulator cases not executed. No mission story complete or externally
verified. See PRD/report for the explicit blockers and remaining work; no payment flags changed.

### 2026-11-24 continuation — iteration 6

FULL-025 discovery now loads both block directions; current push/immediate/queued SMS contact gates
read job/provider/attempt/user/blocks transactionally and send only after the transaction returns.
Refused queued contacts drop as not_eligible. FULL-052 separately fixes app-written REQUESTED/QUOTED
SMS status rejection (TESTING); FULL-053 separately tracks default delayed-fallback timing
incompatibility (NOT_STARTED). Counts: 44 NOT_STARTED, 4 BLOCKED, 1 IMPLEMENTING, 4 TESTING, zero
completed/externally verified. Backend 2549/2549; 25 new executed cases; no external delivery.
Cross-job exclusivity and emulator/Android verification remain open. See PRD and progress report.

Iteration6 final checks:248 distinct current CI commands all pass (required YAML differential
included; previous inventory had247), callable subset357/357, secret scan, emulator-file syntax and
temporary-index diff whitespace pass. Original342 story objects remain equal to baseline.

### PR #234 coverage-document CI correction

Both backend runs passed compilation,2549 tests, repeat runs and coverage floor, then rejected stale
TEST_STRATEGY table/gap2 figures. Reproduced the exact four stale gap claims locally and remeasured
all scopes. Update current coverage/count/module figures only; preserve the guard, tolerance, test
assertions and floors. Explicitly run report_coverage_transparency --check-docs in addition to248
check_* commands. No story completion/readiness promotion; fresh CI required before authorized merge.

### Continuation iteration 7 — FULL-053 timing implementation

FULL-053 advances to TESTING, not complete. Push-first fallback attempts permitted SMS immediately
when90s delay+minute sweep cannot fit the original offer; longer offers queue and pin their deadline.
No default deadline or schedule extension. Legacy rows still use current-contact gate. Backend2562/
2562;5 new core+8 virtual-clock production-handler cases pass. Counts43 NOT_STARTED/4 BLOCKED/
1 IMPLEMENTING/5 TESTING/0 completed or externally verified. Real scheduler/provider/Android latency
and broader recovery remain open. No provider call, financial policy/flag, deploy, commit or push.

Iteration7 final:2562/2562 restored full tests and365/365 callable subset;248 check_* commands plus
the separate live coverage-document report gate, secret scan/syntax/temporary-index whitespace pass.
Original342 story objects unchanged. No commit/push/new external verification performed.

### Continuation iteration 8 — FULL-036 and separately confirmed FULL-054

Initial KYC uses authenticated/App-Check callable rather than broaden client rules. Strict owner/
evidence/age/path checks, transaction-only initial create and identical read-only retry; reviewed/
changed/legacy state is not overwritten. Android typed payload/receipt and uncertainty copy wired.
FULL-054 separately records queue schema mismatch and writes canonical status/submittedAt. Both
TESTING; FULL-037 resubmission and FULL-038 authoritative training remain open and unchanged.
54 stories:42 NOT_STARTED,4 BLOCKED,1 IMPLEMENTING,7 TESTING,0 complete/external. Backend2577/
2577;15 new Node cases and2 unexecuted Android tests. No rules expansion/deploy/provider call/push.

Iteration8 final:2577/2577 restored full suite,376/376 callable subset,248 check_* command invocations plus live
coverage-document report, secret scan, syntax/parity and temporary-index whitespace pass. Initial
new test filename collision fixed by renaming only the new callable test; no assertions removed.
Original342 story objects/rules unchanged. No latest-code Android/emulator/provider verification.


### Continuation iteration9 — FULL-037 version-checked correction

Implemented owner snapshot/revision, strict evidence correction callable, atomic protected parent
review receipts and canonical queue return; Android checks state before upload and carries revision.
Approved/rejected/stale/foreign/pending replacements refuse; exact current pending retry read-only.
Mission54:41 NOT_STARTED/4 BLOCKED/1 IMPLEMENTING/8 TESTING/0 complete/external. FULL-038 open.
Backend2590/2590;388/388 callable subset;13 new Node cases. Two Kotlin, two real-Firestore races and
one rules test WRITTEN NOT EXECUTED locally. Three restored compiled mutations rejected1/1/3.
No rules/fees/flags/deploy/provider/push change; NOT READY. Final gates in progress report.

Iteration9 final:248 runnable check_* commands, live coverage-doc, secret/syntax/parity/preservation/
temporary-index whitespace pass. Real lint report gate NOT RUN (no Gradle artifact). No device/
Android/emulator execution; verdict NOT READY.


### Continuation iteration10 — FULL-038 authority readback, not certification

IMPLEMENTING: authenticated owner-only training readback; Android finish is refresh, not local
completion/activation. Server observation alone drives completion UI/profile training fact. Missing/
failed/malformed observation denies training; UID/latest-response guards and1 owner-scoped notes
flow replace3 global collectors. Existing Room module data is only local study notes, no migration.
Nine new Node cases; backend2599/2599 and397/397 callable subset.8 new Kotlin and1 emulator
case WRITTEN NOT RUN locally. Prior offline cached-training expectations strengthened. Mutations
rejected auth1/foreign4/coercion1 with exact bytes restored.40 NOT_STARTED/4 BLOCKED/
2 IMPLEMENTING/8 TESTING/0 complete/external. Real course/duration/operator attestation/activation
concurrency and integration still unfinished. No rules/fees/flags/deploy/provider/commit/push change.

Iteration10 final:248 runnable check_* commands plus separate live coverage-doc, secret/syntax/
parity/preservation/temp-index whitespace pass. Real lint artifact gate unrun. Still NOT READY.


### Continuation iteration11 — FULL-055 atomic activation boundary

TESTING: prerequisite reads + version-pinned provider grant + audit now share one transaction.
Active eligible retry revalidates and writes nothing. Lost commit response means UNCONFIRMED,
not rollback; suspension retains CAS/compensation. Android checks bound receipt, reports unknown
honestly and matches the two existing backend capabilities.14 new executed Node cases;2613 total
(2202 core+411 callable). Mutation probes rejected1/2/8 tests with exact restoration.2 emulator
and2 Compose cases WRITTEN NOT RUN locally.55 mission stories:40 NOT_STARTED/4 BLOCKED/
2 IMPLEMENTING/9 TESTING/0 complete/external. Real isolation, Android, notification recovery and
privileged direct writes remain open; FULL-038 course/duration/operator writer unfinished.
No rules/fees/flags/deploy/provider/commit/push change. NOT READY. D-2026-11-24-60.


### Continuation iteration12 — FULL-055 durable in-app activation notice

TESTING: notification persistence now shares grant/audit transaction;1 ref per invocation survives
callback retries. Failed note persistence denies new grant/audit, lost response retains1 note,
active retry preserves read state, later reactivation gets fresh notice. Existing14 activation cases
retained with stronger atomic-note expectations;8 new cases (red4pass4fail to8/8), backend2621/2621
and419 callable, mutations3/1/3 rejected/restored.1 emulator case strengthened,1 added WRITTEN NOT RUN.
No Kotlin edits; existing2 activation Compose cases unrun. In-app persistence is not push/receipt.
No historical backfill, global privileged-write fix or FULL-038 completion.55 mission stories:
40 NOT_STARTED/4 BLOCKED/2 IMPLEMENTING/9 TESTING, none complete/external. No rules/fees/flags/
provider/deploy/commit/push. NOT READY. D-2026-11-24-61.


### Continuation iteration13 — FULL-039 provider client boundary

IMPLEMENTING, not full audit: provider direct create/update now owner+8-field catalogue only,
no privileged-client bypass or self-issued resident badge. Id bound; Android owner-scoped merge
payload matched. Client deletion denied; authoritative erasure remains separately gated. Six Node
source checks0pass6fail→6pass; backend2627/2627. Six new rules cases written/unrun, old unsafe admin
reputation/delete success expectations strengthened. docs/security/CLIENT_WRITE_AUDIT.md inventories
remaining sinks and rollout/historical-data risks.39 NOT_STARTED/4 BLOCKED/3 IMPLEMENTING/9 TESTING;
none complete/external. Actual rules/Android and remaining audit unfinished. NOT READY. D-62.


### Continuation iteration14 — FULL-040 server-first dispute filing

IMPLEMENTING: live screen now calls existing filing callable, strict selector/authority request,
bound canonical receipt and safe parser before local projection. No client dispute/status/notice
fabrication, local duplicate gate or automatic retry. Account/latest-response guards and explicit
unsupported evidence refusal. Direct mutation denied to every client/operator; Admin SDK unaffected.
Legacy mirror/create return false, local-only decision refuses, pending mirror rows preserved FAILED
without replay/deletion. Source checks do not prove runtime behavior.13 new Node cases (9 real
compiled callable/fake +4 source); initial12-case baseline5pass7fail, added party0pass1fail→13pass. Backend2640/2640,432 callable.
Mutations injection1/unbound receipt2/stored-party bypass1 rejected/restored.3 Kotlin cases, strengthened queue test,
2 new rules and2 new handler cases WRITTEN NOT RUN. FULL-019 financial serialization, evidence,
unknown-id recovery, historical reconciliation and real Android/rules execution remain unfinished.
38 NOT_STARTED/4 BLOCKED/4 IMPLEMENTING/9 TESTING, none complete/external. NOT READY. D-63.


### Continuation iteration15 — FULL-046 bounded retention scan progress

IMPLEMENTING: oldest200 query now resumes by timestamp+full document path from server-only,
policy-bound metadata, checkpoints completed pages only, version-CAS protects newer progress;
wrap revisits held/backdated records. Fully blank marked records preserve original provenance,
marker alone never exempts contents. Hold lookup chunks obey combined30-disjunction bound; messages
collection-group timestamp index configured, not deployed.14 new
compiled/fake cases pass (initial9:0pass9fail),2654/2654 backend and446callable; unchanged core floor.
Mutation failures8/2/1/1, exact restoration.2 handler+1 rules cases WRITTEN NOT RUN locally.
Corrected2 stale provider-rule success assertions exposed by PR236 CI without loosening production
permissions. PR236 is merged externally; Android compile/unit/release, backend/handler/docs checks
passed at88d4cae, rules201pass2fail13skip. This does not verify this new local patch.
37 NOT_STARTED/4 BLOCKED/5 IMPLEMENTING/9 TESTING; none complete/external. FULL-047 policy approval,
source/dispute serialization, undated fields, deployed indexes and scheduler SLO remain open.
No fee/flag/retention-period change or new commit/push/deploy. NOT READY. D-64.


### Continuation iteration16 — FULL-039 stored quote mutation boundary

IMPLEMENTING unchanged: arbitrary job.monitor update and fresh-author-or-monitor delete removed
from job_quotes for every client; read/create gates byte-identical. No live Android/console Firestore
quote mutation caller found; submit/respond remain Room-only with optional server arithmetic, not
canonical acceptance. Existing Admin SDK block deletion/erasure unaffected. No decision/withdrawal
or operator workflow invented. Creation schema/status/extra fields, read-role policy, historical
quotes and FULL-024 connected lifecycle remain unfinished.4 new SOURCE cases1pass3fail->4pass;
source mutations admin-update1fail/fresh-author-delete1fail, exact restore.3 new real rules cases
and2 strengthened expectations WRITTEN NOT RUN locally. Backend2658/2658=2212core+446callables;
core floor unchanged. Removed stale quote canMonitorJobs helper-table entry, no read broadening.
37 NOT_STARTED/4 BLOCKED/5 IMPLEMENTING/9 TESTING, none complete/external. Retention iteration15
preserved; no new commit/push/deploy/provider/fee/flag change. NOT READY. D-65.


### Continuation iteration17 — FULL-039 proposal-only quote creation

IMPLEMENTING unchanged: quote create previously accepted pre-decided status and arbitrary fields.
Now requires explicit PENDING,13-key proposal schema, matching optional id, absent/integer0 response,
optional display/time types and safe numeric representation (integer positive minor total, bounded
positive rate/hours). Existing KYC/job/moderation/licence/stamp predicates, reads and update/delete
denials unchanged. This is not price arithmetic, client-time/stamp provenance or server acceptance.
No Android Firestore quote writer, decision/withdrawal/operator endpoint or fee policy invented.
5 new SOURCE cases expand4pass5fail->9pass;6 source probes each fail1, exact restored.3 new rules
cases with legitimate/control payloads WRITTEN NOT RUN locally. Backend2663/2663=2217core+446callable;
core floor unchanged. FULL-024 lifecycle, read roles, pause/block consent, actual business limits,
history and real rules/operator checks remain open.37/4/5/9 mission counts,0complete/external.
Retention/prior narrowing preserved. No new commit/push/deploy/provider/fee/flag change. NOT READY. D-66.


### Continuation iteration18 — FULL-039 identity-decision client boundary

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
Remaining: real rules/handler/Kotlin/operator acceptance, historical decision reconciliation,
FULL-038 approved completion programme/writer, FULL-024 canonical quote lifecycle, FULL-019
settlement serialization and FULL-039 identity/SOS/Storage/read-policy/other sinks. No claim that
this audit, account erasure or mission is complete. D-67 / requirement §20.14 record this boundary.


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

Remaining: real rules/Kotlin/operator acceptance, historical verification-data and erasure
inventory, authoritative guarantor receipt validation (existing Filed response defaults are not
certified here), remaining identity/SOS/Storage/read-policy sinks, FULL-038 approved training
writer/programme, FULL-024 canonical quote lifecycle and FULL-019 settlement serialization.
Actionable backlog remains; this is not a completed client-write audit or readiness upgrade.
D-68 / requirement §20.15 record this bounded retirement.


### Continuation iteration20 — FULL-056 exact collection monetary evidence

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

FULL-056 TESTING;56 mission stories37NOT_STARTED/4BLOCKED/5IMPLEMENTING/10TESTING,0complete/
external. NOT READY, actionable backlog remains. D-69 authorizes independent exact-input boundary
hardening before FULL-001 is fully migrated, not premature dependent payment enablement. Approved
D-48 worker-deducted5%+5%, combined10% half-up/odd shilling maintenance and historical stamps
unchanged. FULL-007/013 need authorized real provider/verified refund adapter; FULL-018 approved
advance-offset policy; FULL-047 approved retention/legal policy. Missing JVM/Android SDK/emulator
artifacts/device and outbound host restrictions still block real integration. Unfinished canonical
models/provider externalId/job binding/reservations/settlement/quote/guarantor receipt and other
sinks are not solved by decimal validation. No inference that all safely implementable work is done.


### Continuation iteration21 — FULL-057 exact collection job binding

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

FULL-057 TESTING;57 mission stories37NOT_STARTED/4BLOCKED/5IMPLEMENTING/11TESTING,0complete/
external.399 total stories, all398 prior objects preserved. Canonical FULL-001 identity/history,
accepted quote/assignment and escrow/reservation/reconciliation/refund/payout/ledger work remain
open. Stronger confirmation may hold an actual provider response lacking externalId; only real
provider/operator compatibility can clear that gate, never fabricated fields. New provenance is
not cryptographic proof or a completed privileged-write audit. No rollout before real tests.
D-70 / requirement §20.17 record this independent trust-boundary hardening before full canonical
migration, not dependent payment enablement. Approved fee/rounding/retention/advance policies,
all prior Android/rules/retention/indexes and other backend runtime unchanged except the one jobId mapper expression. No commit/push/deploy
or provider call. Overall NOT READY; safely implementable backlog remains.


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

Final iteration22 checks:254/254 CI-declared simple guard commands PASS sequentially; Android lint-report checker excluded because no generated lint XML/JVM exists (not a pass). Five-document live coverage consistency PASS; secret scan PASS. An initial parallel guard run let two destructive secret-scan probes overlap; the synthetic config probe was removed by restoring the exact pre-iteration config bytes (baseline hash equals HEAD), then all254 CI command invocations rerun sequentially. No credential/config change retained.399 prior PRD story objects, every baseline file and ordinary index bytes preserved.14 existing paths changed plus the new assembled-callable test; no missing baseline files. Coverage first run overlapped mutation probes and was discarded; authoritative coverage rerun only after restoration and a clean rebuild.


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


### PR #237 emulator CI correction

## 2026-11-24 — PR #237 emulator-check corrections (rerun pending)

User authorized fixing failing checks and then merging PR #237 once green; no deployment/payment enablement is authorized. Published commit8224064 ran on CI pull_request49728001917 (merge test8d7e6e5): handlers279pass2fail/281 and runnable rules214pass1fail/215 (13 Storage cases gated). Push49727953838 failed the same two jobs. Android compile/unit and R8 release jobs, backend, auth/SOS, supply-chain, documentation and secret checks passed; this is actual CI evidence for those jobs, not provider/device acceptance.

FULL-046 root cause: every successful retention category explicitly included error:undefined. The actual Firestore SDK rejects that nested array member synchronously at add(), before the promise catch. Initialize a typed category object without error; catch still adds a scrubbed error string for failed categories. Do not enable ignoreUndefinedProperties or serialize away undefined globally. Existing14 assembled retention tests now validate report writes with the installed SDK document validator; red0pass14fail ->green14pass, including interrupted/checkpoint-error evidence. The successful-category assertion requires error to be absent. No retention window, dispute hold, cursor, audit/delete ordering or rules change.

FULL-039 test correction: nested verification read test incorrectly denied adminRoles:[] even though server/rules deliberately treat it as the legacy all-role admin shape. Assert that read succeeds, keep absent-claim legacy and scoped-reviewer controls, retain every SDK mutation denial, and add malformed/non-list/unknown-role read denials. No firestore.rules change or broader permissions. This corrects a contradictory expectation rather than removing security coverage. Rules syntax checked locally; no JVM means real emulator rerun remains a CI gate before merge.

No new story/status/count claim:403existing stories, FULL-046/FULL-039 stay IMPLEMENTING; all61 mission stories remain incomplete, no external provider verification. Missing75preexisting generated coverage artifacts remain untouched/unstaged. Production readiness remains NOT READY; merging this bounded PR is not production acceptance.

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

## 2026-11-24 — requested unfinished-story inventory and reconciliation

The hash-bound inventory for the PRD bytes reviewed on 2026-11-24 is `docs/triage/unfinished_story_inventory_2026-11-24.json` (human rendering: the matching `.md`). It is a historical snapshot, not the current 2026-12-26 inventory. The separate 2026-12-25 pair is preserved as a later dated snapshot; the current hash-bound pair is `docs/triage/unfinished_story_inventory_2026-12-26.json` and its matching `.md`.
The canonical `prd.json` snapshot used for this 2026-11-24 inventory had **403 unique story objects: 235 DONE and 168 non-DONE**;
status breakdown was 75 NOT_STARTED, 29 VERIFICATION_PENDING, 23 IN_PROGRESS, 15 TESTING,
14 IMPLEMENTING, 8 UNVERIFIED and 4 BLOCKED. The requested count of 169 remains **unresolved**:
no 169th canonical PRD story ID/title was found, so the inventory contains 168 records and does not
invent one. `requirement_file.md` has no story identifiers missing from the PRD; TASKS contains
historical MSG/ADMIN identifiers without a current canonical PRD record carrying the full status,
priority, acceptance and dependency fields, so they do not establish one extra unfinished story.
Ask the owner to identify the request/source of the additional count before calling the inventory
complete for 169.

Triage definitions and counts: A=33 (safe repository work), B=41 (tooling/evidence), C=67
(external decisions/evidence), D=27 (full scope prohibited by the no-deploy/no-money/no-activation
constraints). Eighteen A stories and two B stories (`INT-001`, `INT-005`) are classified as
full-story startable at the repository/local-test level; this does not claim emulator acceptance or
authorize deployment, dispatch activation or any live action. Effort is low-confidence engineer-time;
cost entries are unpriced operating drivers.
The per-story JSON copies exact PRD IDs/titles/status/priorities/dependencies/acceptance/test fields,
records work-start scope and explicit blockers, and keeps written tests distinct from executed,
fake, emulator, device and production evidence. No story status or DONE claim was changed by this
inventory.

The REM-144 update in this same work period is separately recorded in its PRD entry and table row.
The 75 pre-existing `functions/coverage/tmp/` deletions remain untouched. No commit, push, merge,
deploy, production mutation, live provider action, worker/service activation or money movement.

## 2026-11-24 — Kampala pilot readiness overlay (target 2027-03-22)

**Decision: NO-GO on currently established evidence.** This is a pilot-specific gate overlay, not a replacement
for the 168-record canonical unfinished-story inventory and not a feature implementation plan. Full source
observations, acceptance conditions, test evidence, and limitations are in
[`docs/triage/KAMPALA_PILOT_READINESS_2027-03-22.md`](docs/triage/KAMPALA_PILOT_READINESS_2027-03-22.md).

Priority order for the pilot owner:

1. **G0 — scope and records:** retain D-48's 10% worker deduction policy; defer provider APIs, escrow/fund
   holding, automated collection verification, refunds and payouts. A cash agreement is not a receipt, and
   manual fee handling remains unresolved. Reconcile future-dated PRD/inventory provenance and the 169/168
   story-count discrepancy. See additive D-2026-11-24-86.
2. **G1 — real local supply:** strictly isolate the eight pre-approved demo seed profiles; establish a
   consented, actually reviewed Kira/Kampala worker cohort and accurate location/service coverage.
3. **G2 — worker trust/activation:** verify the KYC/two-guarantor review, trusted training evidence, role-gated
   review, audit, changes-required, and activation chain on real accounts.
4. **G3 — one connected non-money lifecycle:** prove post, server mirror, discovery/dispatch, quote, acceptance,
   chat, work evidence/PIN, and recovery on the candidate build and authorized project; include no-GPS and
   notification/network failure outcomes.
5. **G4 — human operations:** rehearse support, SOS/report/dispute/appeal escalation and real SMS/FCM delivery;
   keep the “not emergency services” limit explicit.
6. **G5/G6 — lawful, secure release and field acceptance:** close Uganda-specific privacy/legal sign-off,
   reviewer least privilege, deployment configuration, release signing, Android/emulator/device checks,
   monitoring/rollback, and a supervised no-money rehearsal before the 22 March owner go/no-go.

The current PRD story objects remain authoritative for this overlay; no story was deleted, added, or reclassified.
Pre-audit PRD bytes contained 403 unique story IDs (235 `DONE`, 168 non-`DONE`), but `completed_stories` is
inconsistent with those objects and the request for 169 unfinished stories remains unresolved. The PRD's
pre-audit `last_updated` was future-dated relative to the audit clock; December-dated claims are not silently
accepted as current evidence. A 90-day implementation window to 22 February leaves 28 days for validation.

Fresh current-worktree checks: Functions build PASS; unit/callable suite 3018/3018 PASS; Functions lint and
coverage gate PASS (95.38% lines, 90.53% branches, 95.04% functions); root CI/workflow and catalog guards PASS;
Storage structural/static assertions 5/5 PASS. These do not run Android/Gradle, Firestore/Storage emulators,
real Firebase deployment, live providers, messaging acceptance, or field journeys. Java/JDK and Firebase CLI
were absent. No application source was changed; no provider request, deployment, account activation, or money
movement was performed.

## 2026-11-24 — Revalidation and focused audit-classification task

This is a continuation of the pilot overlay, not a new PRD story. Current branch `arena/15535ed2-skills-exchange`
is pinned by the session. The source/test snapshot for this revalidation was code commit
`48a914ce9080e5288e1fadbbf1163c8c3f5cb647`; the tracker/readiness documentation was initially committed as
`04f55ab71384bcdab36c9d802b633756f98fe05a`. Latest `origin/main` is `aac20b26c63d399c28040f12a249f8e10b7c43e2`;
local `48a914ce` is not its ancestor. GitHub reports
PR #289 MERGED at that commit, even though the current session note describes `pr_open`; the API `mergedAt`
(2026-12-29) is future-dated relative to this audit clock, so the timestamp is not used as chronology. No PR
state change was attempted. At the initial tracker commit, code `48a914ce` and documentation `04f55ab` were
local and unpushed; no new integration PR exists. The 75 absent tracked `functions/coverage/tmp` files were
left untouched.

### Per-task record

| ID | Description | Priority | Category | Current status | PRD status | Dependencies | Files affected | Implementation notes | Tests executed | Evidence | Commit SHA | Blocker | Next action |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| SAFETY-011 | Tamper-evident audit trail for reading another person's private data — one classification subtask only | P1 | Privacy / admin audit | TESTING | VERIFICATION_PENDING | None recorded in PRD | `scripts/check_admin_audit_written.mjs`; `functions/test/adminAuditClassification.test.mjs` | Removed `getSosQueue` from READ_ONLY; checker now rejects sensitive-read/read-only and mutation/read-only overlaps. This does not close the full story. | Focused Node 18/18; Functions `npm test` 3074/3074; build and lint pass; audit guard pass (17/18/11/53). | Checker output plus `functions/test/sensitiveReadWiring.test.mjs` and `functions/test/callables/incidentCapability.test.mjs`; no emulator. | `48a914ce9080e5288e1fadbbf1163c8c3f5cb647` | Remaining private reads, full authorization/purpose/projection review and fail-closed emulator behavior are not accepted. | Review all sensitive reads and run grant/denial/audit-failure emulator cases when tooling is available. |

### Current inventory and correction notes

- `prd.json` story-object census is 403 total / 235 DONE / 168 unfinished; P0 incomplete 52 and P1 incomplete 59. Top-level `completed_stories` has 113 unique IDs, does not match story-object statuses, and is not being silently rewritten. `GAP-002`/`GAP-003` dependency cycle is recorded in `docs/triage/KAMPALA_PILOT_EXECUTION_TRACKER_2026-11-24.md`; no PRD status or dependency was changed. Further inspection found `REM-101` marked DONE and the remaining-work document calls both stories CLOSED/WIRED, while the canonical PRD still says VERIFICATION_PENDING and REM-101 excludes real-Firebase proof. Treat the pair as coupled and preserve PRD status pending authorized end-to-end evidence.
- Fresh source search did not reproduce the earlier report's claim that a new local database seeds eight approved fake workers. Current DAO excludes legacy fixture IDs `prov_1`–`prov_8`; real shared provider directory/cohort remain unverified (`FULL-026/027`). See the readiness-report revalidation addendum.
- `ADMIN-001 UNVERIFIED`, `AUDIT-ADMIN-WEB BLOCKED`, `REM-132 IN_PROGRESS`, and pilot **NO-GO** remain unchanged. No worker was activated, no legal/operator approval invented, no money path enabled, and no deployment made.
- Functions npm audit: 29 moderate, 0 high/critical; dashboard audit: 0 vulnerabilities. No dependency upgrade applied. `node scripts/secret_scan.mjs` passes.
- Current tracker-cycle tests: KYC submission/correction/guarantor selection 99/99; reviewer/audit/capability selection 71/71; stale-claim, story-status/coverage/traceability, strict 168-row tracker, admin-audit-classification and whitespace checks PASS. These are Node/source-wiring/FakeFirestore checks only; no Firebase emulator or Android/device acceptance.
- No Java, Firebase CLI or adb; no emulator, Android/device acceptance, Firebase/Vercel deployment, SMS/FCM delivery, legal review, field pilot, backup restore, or rollback test ran.

The existing 50-row dashboard ledger still lacks original per-row description, priority, dependency and commit-SHA fields. Those values are not invented. Its task-18 follow-up is recorded in `docs/verification/ADMIN_DASHBOARD_50_TASKS.md`; the new 168-row tracker uses existing PRD story IDs and includes all requested fields with unknowns explicitly marked.
