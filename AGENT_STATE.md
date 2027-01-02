## Active checkout continuation — admin dashboard integration (2026-11-24)

Current checkout: `/home/user/skills-exchange`, branch `arena/15535ed2-skills-exchange`, HEAD `3a40682929f4b1a2d53dc491eb4c941a25c9a1d7`; Arena status `pr_open`. Last remeasurement: 225 tracked modified/deleted paths and 610 untracked paths. The worktree contains extensive pre-existing changes mixed with this integration; aggregate counts are not integration-only. Do not reapply `/tmp/admin-integration-worktree.patch` (its queue hunk predates the active Firestore field masks).

The integration remains an engineering prototype, not an approved/deployed operational portal. Backend authorization recognizes eight roles; the dashboard allowlist remains five. Dashboard sessions require Firebase's signed `firebase.sign_in_second_factor` claim, queue reads are minimized and read-only through callable APIs plus Firestore field masks, dispute reads require an approved purpose, and sensitive-read access fails closed if its audit write fails. Party-scoped refund/payment and SOS reads run `checkAdminCaller` before `actorCan` for the administrative alternative; ordinary requester/job-owner/payer/reporter/assigned-provider paths remain intact. Keep PRD `ADMIN-001` `UNVERIFIED`, `AUDIT-ADMIN-WEB` `BLOCKED`, and `REM-132` `IN_PROGRESS`.

Earlier feature verification (before this turn's checker/documentation-only edits): Functions build, full Functions tests (3,071/3,071), lint, coverage, dashboard tests (12/12), and dashboard production build passed. Current-turn focused party/queue/receipt integration tests pass 36/36. Current-turn validation after the final edits: capability guard and seven self-tests pass (47 callable surfaces, 22 capabilities, zero flat-claim gates, five party-scoped callables); admin-audit guard and self-test pass (17 mutating, 18 disclosing-read, 12 classified read-only, 53 total); story status/coverage (403), traceability (86), README claims, document map, indexes, rules admin gating, capability parity, suite counts, coverage-doc consistency (five docs), and `prd.json` validity pass. `git diff --check` and targeted whitespace checks for 11 integration docs/scripts pass. Task-specific manual review is complete for authorization order, queue masks/projections/purpose/audit failure behavior, dashboard MFA/session-epoch handling, relevant tests and current status docs; the unrelated aggregate worktree was not reviewed as a single change. Emulator verification remains unavailable (Java/Firebase CLI absent); no emulator run, deployment, provisioning, CI rerun, merge, or release occurred.

## Historical hosted verification snapshot — 2026-11-24

Verified source snapshot: `/home/user/skills-exchange`, branch `arena/15535ed2-skills-exchange`, SHA `2c42f1d8ec05858aceb8e729ffb0281c762dd944`; Arena branch status is `pr_open`. Later-dated entries in this file describe other snapshots and are not evidence for that source SHA.

Native operator destinations and MainScreen operator-sheet compositions are removed; Android remains customer/worker-only with self-service and read-only maintenance status. Dormant operator-only ViewModel methods/state are explicitly registered as unreachable and do not constitute an available queue or console. Server callable capability gates and auditing remain. Firestore/Storage role validation rejects malformed mixed/duplicate claims while preserving absent/empty legacy semantics; maintenance status parsing fails closed.

The user selected a separate web dashboard and requested a Vercel-generated URL (`D-2026-11-24-87`; its date label is inferred from session metadata, not user-confirmed); Android remains customer/worker-only. A filtered search found no existing Skills Exchange Vercel project. The unconnected `skills-exchange-operator-preview` project now exists with static notice-preview build settings, but has no source connection, deployment, alias, or URL. Vercel rejects the file deployment because it requires a `projectSettings` object, while the connector schema accepts `project_settings` only as a string/null and blocks an object. PRD `ADMIN-001` remains `UNVERIFIED`; `AUDIT-ADMIN-WEB` and related operator-console audits remain `BLOCKED`. The approved technical specification/access-protection model and named operator authorization remain pending; no `OPERATIONS_MANAGER` alias exists. `D-2026-10-15-2` is historical in-app direction; `D-2026-10-15-1` is a roadmap, not the current selection.

Local Functions build/lint and full Node suite passed (3,052/3,052), with capability/source/rules-structure, story, documentation, localization, XML and diff checks passing. Hosted [CI run 52378518498](https://github.com/oloyaisaac/skills-exchange/actions/runs/52378518498) and [Android build run 52378518401](https://github.com/oloyaisaac/skills-exchange/actions/runs/52378518401) passed on the verified SHA: all CI jobs, Android Kotlin compile/JVM tests/lint/coverage/release, and Firestore Rules emulator (`# tests 238`, `# pass 225`, `# fail 0`). Static Storage rules passed; Storage emulator behavior, physical-device/UI, operator-console, deployed-provider and production acceptance remain unverified. Local JDK/Android/Firebase tooling is still absent; no dashboard deployment or operator-role provisioning occurred. The Vercel notice-only project exists but remains undeployed.

## 2026-12-26 continuation — accumulated-work audit, current inventory and verification limits

At audit start, GitHub showed PR #285 as merged and no open PR for the branch. The stale local base was
fast-forwarded on the same branch from `3a40682929f4b1a2d53dc491eb4c941a25c9a1d7` to
`cb61c5a4dec0f9ec75b93c6c3f96d7665960f97f`, whose tree is identical to merged `origin/main`
`3dec4af580665eac17f05003e1aaa2faf69766ce`. Existing implementation, test and report files were
therefore already merged, not new candidate work. The four deletions against the stale base were
verified against the merged tree and prior commits; they are not unreviewed local deletions. The 75
`functions/coverage/tmp/coverage-*.json` paths are per-process V8 coverage artifacts already tracked in
the merged tree; they were absent only in the stale pre-fast-forward checkout and were not added to the
follow-up candidate. The prior 2026-11-24 and 2026-12-25 inventories remain unchanged as dated snapshots.

Current PRD reconciliation: 403 unique IDs, 235 `DONE`, 168 non-`DONE`; the requested 169 remains
unresolved and no story was invented. `REM-082`, `REM-132`, and `REM-144` remain `IN_PROGRESS`; `REM-125` is now
`VERIFICATION_PENDING` after hosted emulator/JVM checks passed, pending physical-device runtime verification;
`GAP-011` remains `NOT_STARTED`. Current hash-bound inventory is
`docs/triage/unfinished_story_inventory_2026-12-26.json` plus its rendered `.md`, sourced from PRD SHA-256
`a190fb504330946c6cd4deba6559c710659adfa2be420a95cccac4def647027e`. A–D counts are A33/B41/C67/D27;
full-story startability A18/B2/C0/D0 is carried forward from the 2026-11-24 triage, not freshly
reassessed. The GAP-011 read-surface note distinguishes owner-scoped `momo_transactions`/`momo_payouts`
reads and the bounded `getWallet` callable from the missing complete receipt-history UI; REM-125 moved to `VERIFICATION_PENDING`, and no story was
marked `DONE`.

Local sandbox verification on 2026-12-26: Functions build/lint/full Node unit+callable suite PASS (2,983/2,983); story-status selftest/check, inventory renderer and PRD hash/count invariants, document-map/stale-doc guards, suite-count, handler-registration and secret-scan checks PASS. Java/JDK, Android SDK, Firebase CLI and emulator were unavailable locally, so those tasks were not run in this sandbox.

Hosted CI for initial follow-up commit `1ada5bbf949b375898302b789479fcb983f0a376` passed all 12 PR checks in runs `51943458131` and `51943458212`, including backend build/tests, Firestore handler/rules/Auth/SOS emulator jobs, Android compile/JVM unit tests/Android Lint, release R8/shrink, docs, secret scan and supply-chain. Those checks do not establish physical-device/UI, provider or production behavior. Follow-up PR #286 is open; this update changes project records only. No deployment, production write, live money, service/worker activation, migration/backfill or owner decision is claimed.

## 2026-11-24 continuation — REM-082 server-backed SOS desk; Android verification blocked

Active checkout: `/home/user/skills-exchange`, branch `arena/15535ed2-skills-exchange`, HEAD
`51ab3b57ab115e627b3e4df1b34199fae3608579`; Arena branch status is `pr_open`. The full working-tree
status confirms 75 deletions under `functions/coverage/tmp/`; preserve them. No commit, push, merge,
deployment, production mutation, provider call, money movement, or live service/worker activation occurred.

REM-082 is `IN_PROGRESS` in `prd.json`, `TASKS.md`, and the refreshed triage inventory. Android now
registers and calls `getSosQueue` with `operator_sos_queue_refresh`, strictly decodes the server response,
merges it with open Room rows, lets server status supersede duplicate local state, and preserves local
rows when the server is unavailable. The desk read is gated by `incident.read`, investigation actions by
`incident.investigate`, and unavailable/full-page/empty states are not conflated. Tests cover merge,
purpose contract/forwarding, server-only repository queue output, malformed payloads, and unavailable/
50-row states. This is a data-path test, not a Compose rendering or device end-to-end test. `docs/safety/SAFETY_DESK_RUNBOOK.md` now records the source behavior and the remaining operational limits, and the read-only integrated audit has a scoped follow-up without changing its NO-GO conclusion.

Android execution is blocked: `./gradlew :app:testDebugUnitTest --tests com.example.data.remote.CallableContractTest --tests com.example.data.remote.SosIncidentQueueTest --tests com.example.data.SosAdminQueueTest` exited before Gradle startup with `JAVA_HOME is not set and no 'java' command could be found in your PATH`; `java`, `javac`, `gradle`, and Android SDK variables are absent. Do not promote REM-082 until the Android compile and targeted tests succeed. Static verification passed: story-status guard (403 stories; DONE 235, IN_PROGRESS 21, VERIFICATION_PENDING 29, NOT_STARTED 77, UNVERIFIED 8, BLOCKED 4, IMPLEMENTING 14, TESTING 15), inventory renderer/hash (168 non-DONE records, 18 full-story-startable A and 2 B), callable-usage guard (115 registered / 109 invoked), Functions test-registration guard, Kotlin file-shape guard (306 files), audit-number and UI-copy guards, XML parsing, and `git diff --check`.

The unfinished-story count remains unresolved: 403 canonical PRD stories include 168 non-DONE, not the requested 169. No 169th ID/title was invented. The current A/B audit classifies 18 category-A and 2 category-B stories as full-story-startable; this slice advances the already-authorized category-A REM-082 only. Next: when a JDK/Android toolchain is available in an authorized environment, run the Android compile and targeted tests; retain REM-082 as `IN_PROGRESS` until then. Continue the authorized A/B batch one story at a time without touching the 75 deletions or external systems.

## 2026-12-25 continuation — unfinished-story snapshot; 2026-11-24 REM-144 evidence

Checkout remains `/home/user/skills-exchange`, branch `arena/15535ed2-skills-exchange`, HEAD
`121646f14443ec3619e71914942aee8ecb869caa`. The 75 pre-existing unstaged deletions under
`functions/coverage/tmp/` remain untouched. No commit, push, merge, deploy, production write, provider
call, money movement or live service/worker activation.

Reviewed the current PRD/story counts and relevant task/decision/requirement records. `prd.json` has
403 unique stories:235 DONE,168 non-DONE (78 NOT_STARTED,29 VERIFICATION_PENDING,20 IN_PROGRESS,
15 TESTING,14 IMPLEMENTING,8 UNVERIFIED,4 BLOCKED). Added the full 168-row triage inventory at
`docs/triage/unfinished_story_inventory_2026-12-25.json`, preserving exact PRD IDs/titles/statuses,
priorities, dependencies, acceptance/tests and blockers, plus A–D rationale, low-confidence effort,
start-now scope and unpriced operating-cost drivers. The request says169; no canonical 169th story was
found, and no ID/title was invented. TASKS.md/requirement_file.md comparison did not establish one
additional current story with the full authoritative fields. Inventory is explicitly NOT complete for
169 until the source/owner reconciles the one-story discrepancy. Counts: A33/B41/C67/D27; full-story
startability is A18/B2/C0/D0 (B startable stories: INT-001 and INT-005, repository/local-test scope
only; this is not emulator or production acceptance).

REM-144 remains IN_PROGRESS. Added explicit Kotlin receipt tests for valid/malformed/missing/
inconsistent/legacy ID-only receipts and an exact optional admin-reference contract assertion; these
are WRITTEN, NOT RUN: `./gradlew :app:testDebugUnitTest` stopped before test execution because JAVA_HOME is unset and no `java` command exists on PATH. Strengthened fake-Firestore
admin search to assert normalized equality lookup + limit(1), rejection before dispute reads, and EN/SW
reference label assertions. Extended the Firestore-handler test source to assert reference persistence,
respondent notice and preservation of legacy/current ID/party/job fields; syntax checked only, no
emulator run. Local Functions build/lint and full Node suite pass (2,954/2,954); focused suites pass
63/63; localization guard/XML parsing and JS syntax checks pass. Fake concurrent allocation is not real
Firestore contention evidence.

Read-only production run metadata: runs51819267762 and51817753674 both failed at Deploy after
preflight/target preparation succeeded; `gh run view --log-failed` returned EOF and no artifacts were
available. Workflow has sequential rules/indexes/storage then functions deploys; without the failure
payload or authoritative live-state evidence, possible partial application and current production
state remain unknown. The push fallback maps to `skills-exchange-f9189`; no retry/query/action taken.

## 2026-11-24 continuation — FULL-001 fee-link reader (user-selected scope)

The user selected the fee-link-only follow-up. `recordPlatformFee` no longer reads the first
`momo_transactions` row matching `jobId` and legacy `status == "SUCCESS"`. It now follows the exact
server-owned `jobData.escrowLockedByTransactionId` document and links it only when the payment's job and
payer match, `status == "SUCCESSFUL"` with `successEvidenceVersion == 1`, and a valid escrow-application
marker is present. The ledger value is the internal transaction document ID. Missing, malformed,
mismatched, unverified or unreadable evidence remains the optional `null` link; there is no status/job
scan or legacy alias fallback. Fee arithmetic and all payment behavior other than that optional link are
unchanged.

Five regressions cover exact-pointer selection among legacy matches, no-pointer fail-closed behavior,
binding/status/version/escrow-marker refusal, read failure, and source wiring. Functions build passed;
focused `collectionEvidence.test.mjs` passed 9/9; full Functions suite passed 2,913/2,913; coverage gate
passed at 95.87/91.00/95.33 (line/branch/function); coverage transparency and suite-count guard passed.
`applyRefundEffect` was not edited, and refund request/status plus provider gates remain false. The actual
release callable is not exercised because outbound payouts are disabled; Firestore handler emulator,
Android, provider, deployment and production acceptance are not claimed.

The active checkout remains `/home/user/skills-exchange`, branch `arena/15535ed2-skills-exchange`; the
index is clean and the broad worktree remains 765 paths, unstaged. No commit, push, merge, deployment,
provider call or money movement occurred. Arena's `pr_open` status still conflicts with GitHub CLI's
merged PR #257 / no-open-PR result; no PR action was taken.

## 2026-11-24 continuation — SEC-010 rules-document source alignment

Read-only comparison of `docs/security/SEC_010_CAPABILITY_MAPPING.md` and
`docs/security/SEC_010_RULES_VERIFICATION.md` against current `firestore.rules`, role helpers, and tests
found stale descriptions of the present dispute write grants, KYC/client-write boundaries, incident/chat
read gates, and helper-check scripts. Updated the capability map to describe current source behavior and
mark the original dispute write change historical in the verification record. Reconciled the parity
count: `firestoreRulesRoleParity.test.mjs` has 15 top-level Node tests; §3.2 and §4.3 had stale 12-test
references while §6.2 was already current. Updated both counts and described the current test coverage.
No Firestore rules, application code, or tests changed.

Validation: current role-matrix/parity test files pass 25/25, including the parity file's 15/15; stale-
claim search returned no matches for the reviewed phrases; tracked diff checks plus a trailing-whitespace
scan across all six updated text files passed; `prd.json` parses; index remains clean. No Firestore emulator
or Android tests were run. The wider pre-existing worktree remains unstaged.

## 2026-11-24 continuation — FULL-001 legacy-reader and retention review

Read-only follow-up in `functions/src/index.ts` confirmed two legacy `momo_transactions.status == "SUCCESS"`
readers. `recordPlatformFee` queries by job with unordered `limit(1)` and converts query failure/no match
to a null optional fee-ledger link; it does not calculate the fee amount, but new `SUCCESSFUL` plus
versioned-evidence rows do not match. `applyRefundEffect` uses a first-match legacy collection query for
funded amount, then falls back to job price fields. Its separate `refunds.status == "SUCCESS"` history
query is the refund vocabulary, not a collection-status alias. The current refund reservation instead
uses exact `escrowLockedByTransactionId` binding and requires verified collection success plus recorded
escrow application, exact whole-UGX amount and currency. Refund request/status gates remain false, so the
legacy post-refund effect needs reconciliation before any enablement. No payment code changed.

Retention review: the scheduled sweep executes `RETENTION_POLICY` only; `LEGAL_HOLDS` is declarative and
not consulted. The payments catalog now names nine financial collections: `momo_transactions`,
`momo_payouts`, `payouts`, `refunds`, `platform_fees`, `reconciliation_reports`, `wallet_entries`,
`wallets`, and `wallet_withdrawals`. `reconciliation_reports` is a known catalog conflict: the
account-deletion source classifies it as financial and the payments hold declares 2,555 days, but the
collection-wide sweep target purges it at 400 days. The updated test compares individual names and
requires actual overlaps to match `sweepConflicts`; this is catalog consistency/conflict detection only,
not a sweep exclusion or legal-hold enforcement. Source inventory found three `index.ts` writers:
`ESCROW` stores report counts, an at-risk total and job-level alert items; `AUDIT_CHAIN` stores counts and
ledger findings; `REFUNDS` stores aggregate counts with an empty `items` array. No server-side
reader/export was found in the searched source, and the collection-wide retention target has no `kind`
filter. These shapes do not settle the legal period; a purge/hold change still needs owner/legal review.
No financial pseudonymization or seven-year expiry lifecycle was found. Account deletion blocks on payment
evidence and does not pseudonymize it. Validation: Functions build passed; `npm test` passed 2,908/2,908;
`node scripts/check_retention_targets.mjs --verbose` passed for all 9 policy rows. No direct test of the
`index.ts` legacy-reader query wiring was found. No payment behavior or refund gates changed. The exact
code-migration scope remains unselected; `applyRefundEffect` must stay untouched absent an explicit
refund-policy decision. Current shell status shows 765 worktree paths with a clean index. Arena says
`pr_open`, but GitHub CLI reports PR #257 merged and no open PR for this head; no PR action was taken.
FULL-001 stays P0 IMPLEMENTING; emulator, Android, provider or production acceptance is not claimed.

## 2026-11-24 continuation — FULL-001 server-only MoMo transaction ledger

The active checkout remains `/home/user/skills-exchange`, branch `arena/15535ed2-skills-exchange`,
HEAD `3a40682929f4b1a2d53dc491eb4c941a25c9a1d7`; Arena reports `pr_open`. The index is clean and
the pre-existing broad worktree remains at 765 status entries. No branch switch, reset, broad staging,
commit, push, merge, deployment, or provider action occurred.

**Finding/decision:** `firestore.rules` described `momo_transactions` as Admin-SDK-only but permitted
`canSettlePayments()` clients to update arbitrary transaction fields. Per the user's selected
server-only contract, client create/update/delete are now all denied, including legacy admins and every
role-scoped admin; settlement writes remain in Admin-SDK workflows. Reads are unchanged. The helper and
its `momo_payouts` create/update authorization were not changed. The capability map now distinguishes
server-only transaction-ledger writes from the role-scoped payout rules.

**Security tests:** the rules emulator case now checks create/update/delete denial for an owner, legacy
admin shapes, and all seven role-scoped admin roles, including `payment_administrator` and
`super_admin`. The Kotlin structural invariant pins `allow update: if false` and the unchanged
`momo_payouts` capability gates.

**Validation:** Functions build passed; role-matrix/parity suite 25/25; full Functions suite 2,908/2,908;
pure-core coverage 95.86/90.96/95.32 and whole-code coverage 82.23/86.37/88.74 (line/branch/function).
Repository CI-integrity guard passed 95 assertions; suite-count, story-status, test-registration,
rule-helper/admin-gating guards and rules-test JavaScript syntax passed. The workflow/documentation
count pins were corrected to the observed 2,908 total / 2,314 pure-core tests. The Firestore emulator
and Android/Kotlin test were not run: Java and Firebase CLI are unavailable. No production Firestore,
provider, or Android acceptance is claimed.

**Source audit follow-up:** The `functions/src` inventory found three direct transaction-ledger mutation helpers: `collectionReservation.ts` creates a pending row; `confirmationUpdate.ts` performs guarded allowlisted non-success status updates; and `confirmationSuccess.ts` atomically commits versioned success evidence plus any eligible escrow lock. No explicit production delete of `momo_transactions` was found. Other references classify as read-only lookup/history fences, account-deletion blockers, subject export, or retention legal holds. Two legacy index readers (`recordPlatformFee` and `applyRefundEffect`) still query `status == "SUCCESS"`; they remain an open canonical-history review item, not additional writers. The Firestore emulator and Kotlin tests remain unexecuted locally.

FULL-001 remains P0 `IMPLEMENTING`. Broader canonical consumer/history migration, actual Firestore behavior, Android acceptance, provider evidence and production acceptance remain open. No payout authorization, provider request, deployment, refund, or money movement changed.

## 2026-11-24 continuation — FULL-001 immutable confirmation write boundary

The current Arena checkout remains `arena/15535ed2-skills-exchange` at
`3a40682929f4b1a2d53dc491eb4c941a25c9a1d7`; Arena marks it `pr_open`. A fresh `gh pr list --state
open --head arena/15535ed2-skills-exchange` returned no matching PR, so this work is not attributed to
PR #256 or another PR. The pre-existing broad worktree was preserved; it now has 765 status entries (217 modified tracked
files, 4 deletions, 544 untracked paths) and a clean index. Compared with the 762-entry baseline
(215/4/543), this slice adds two tracked source modifications and one new test path; no pre-existing
path was removed or staged. No branch switch, reset, broad stage, commit, push, merge, deployment, or
provider action occurred.

The user selected the next dependency-ready implementation story. `FULL-001` is P0, has no dependencies,
and remains `IMPLEMENTING`; `prd.json.current_story` now points to it. REM-027 remains `IN_PROGRESS`,
`REFUNDS_ENABLED` and `VERIFIED_REFUND_STATUS_SUPPORTED` remain false, and no provider-specific refund
acceptance is claimed.

**Finding/fix:** `updateConfirmationIfUnchanged` and `commitSuccessfulConfirmation` accepted generic
patch maps. Current production callers supplied status/evidence fields, but the storage boundary itself
could also have been given a provider reference, transaction/job/payer identity, provider, amount,
currency, creation time, or escrow marker. Added runtime allowlists at both persistence boundaries.
Ordinary status updates cannot write `SUCCESSFUL` or success-only evidence; verified success uses the
atomic helper, which adds escrow markers itself inside the same transaction. Unknown fields fail before
any database read/write. No binding, price, history, provider adapter, feature flag, rule, index, or
settlement policy was changed.

**Validation:** the new FakeFirestore regressions were run first and failed on both unguarded writers.
After the guard, TypeScript build passed; focused collection-reservation/confirmation tests passed
61/61; full Functions suite passed 2,908/2,908. (The full suite includes the new confirmation-binding
tests.) The Firestore handler emulator suite was not run locally because Java and Firebase CLI are
unavailable. These tests do not establish actual Firestore contention, Android acceptance, provider
behavior, or deployment readiness. No provider request, deployment, refund, or money movement occurred.

**Still open:** FULL-001's cross-system/history/writer audit, global reference-alias uniqueness and real
Firestore concurrency remain unfinished. FULL-003/FULL-058 and their emulator/provider/Android gates were
not promoted. Keep the current broad worktree intact and do not introduce an alias registry/history
migration before the actual collision/recovery tests and writer audit. Next: run the handler suite on CI
or a JVM/Firebase-enabled environment, then continue the bounded canonical writer audit. Production
readiness remains NOT READY.

## 2026-11-24 continuation — REM-027 unavailable status evidence requires reconciliation

PR #255 is merged at `193b7623c8f4e081a2b352a989cf5fa1062cf216`; its GitHub checks passed. This
follow-up found that `provider_error`, `provider_timeout`, `not_found`, and `malformed` status-query
results returned `NOOP`, leaving a refund apparently `PENDING` despite having no usable status evidence.
`decideRefundStatus` now flags those non-`ok` results as `NEEDS_RECONCILIATION`; it does not settle a
refund or infer a provider outcome. Verified refund-specific `PENDING` and the separate collection-status
policy are unchanged.

Validation: Functions build; focused refund-status tests 27/27; full Functions suite 2,903/2,903;
repository guard 95 assertions / 0 failures. The provider contract search still found only the stale
2018 GitHub documentation mirror, with no refund-specific status path. No provider request, sandbox
E2E, deployment, refund, or money movement occurred. Both refund gates remain false and REM-027 stays
`IN_PROGRESS`.

Next: obtain the current official refund-status contract and owner authorization for a sandbox-only E2E;
provision any secrets outside chat. Do not change either gate or claim external acceptance before that
evidence exists.

## 2026-11-24 continuation — REM-027 status evidence types separated (no provider acceptance)

The next local safety step was to prevent a generic collection-status response from being represented
as a successful refund-status adapter result. `ProviderRefundView` is now a discriminated union: only
`kind: "ok"` carries `operation: "REFUND_STATUS"` and an operation reference; collection queries are a
separate `collection_status` variant. The legacy collection query is explicitly mapped to that
non-settling variant, and terminal collection SUCCESS/FAILED/REJECTED values require reconciliation.
Existing checks still require an exact matching refund reference, positive exact UGX amount, and
currency. This is a type/policy boundary only, not a provider adapter or external verification. The existing
provider-outcome test also verifies that a failed refund-document update propagates before any job
state transition.

Validation in the current checkout: TypeScript build; combined refund/refundStatus tests 41/41; full
Functions suite 2,903/2,903; pure-core coverage 95.94/91.22/95.28 line/branch/function; callable suite
594/594; whole-codebase coverage 82.22/86.30/88.70; suite-count/test-registration/story checks and
repository integrity guard passed. Firestore emulator tests were not run: Java and the Firebase CLI are
unavailable. No provider request, deployment, or money movement occurred. Both refund gates remain
false; REM-027 remains `IN_PROGRESS`.

A bounded provider-contract search found no refund-specific status contract in this repository. The
GitHub search surfaced `sparkplug/mtn-momo-api-documentation`, a public mirror last pushed in 2018 with
no refund-related paths in its tree; that is not sufficient/current evidence for a refund-status API.

Next: obtain the current official refund-specific status contract and explicit owner authorization for
a sandbox-only E2E, with test configuration provisioned outside chat. Do not infer provider behavior,
change gates, or promote the story from these local tests.

## 2026-11-24 continuation — REM-027 provider outcome persistence (mock only)

Live PR state was rechecked: PR #254 is merged at `99b57b8f3b53bece5830366097e976cd4e11856e`; the
current branch remains `arena/15535ed2-skills-exchange` at `125c137271199eb76860cc56cbe2f3501a31cd29`.
The branch tree equals `origin/main`. The existing dirty worktree was preserved and not staged.

The focused refund-test failure from the discarded attempt was recreated with retained output and
identified exactly: the new persistence-error assertion double-counted a token event in its test
recorder, while the orchestration behavior passed. The harness now records HTTP call count separately.
The extracted `executeRefundProviderStage` is called by production only after `requireRefundsEnabled()`
and transactional reservation; it injects only the HTTP transport and refund/job writer. Stub coverage
checks strict non-empty/no-whitespace access tokens, token failure recorded as `FAILED` without a refund
request, uncertain HTTP/disconnect recorded as `NEEDS_RECONCILIATION` without a job transition, accepted
200/201/202 recorded as `PENDING` before the job transaction, and propagation of a job-persistence
error. No gate override or real endpoint was added.

The isolated candidate passed, and its exact source patch was then validated in the current checkout:
root and Functions dependency installs, Functions TypeScript build, refund tests 14/14, full Functions
suite 2,903/2,903, pure-core coverage (95.94/91.22/95.28 line/branch/function), separate callable
suite 594/594, build freshness, suite-count, test-registration, story, documentation and
money-movement checks, and repository CI-integrity guard (95 assertions) all passed. A documentation
coverage check attempted before compiling initially failed because ignored `functions/lib` output was
absent; after install/build, the same check passed. The optional `npm run lint` command was also
attempted but cannot start: `functions/package.json` references a `tslint` binary absent from its
package/lock, and no TSLint config exists; CI does not invoke this backend lint script. Suite-count
documentation is synchronized to 2,309 pure-core + 594 callable = 2,903. A first debug focused run was
13/14 due solely to the assertion recorder defect; the corrected focused and full suites passed.

Evidence remains mock-only. `REFUNDS_ENABLED` is still false; no provider sandbox request, deployment,
refund, or money movement occurred. No provider acceptance or verified provider-specific settlement
adapter is claimed. REM-027 remains `IN_PROGRESS`; owner-authorized sandbox evidence and the provider
contract/status adapter remain outstanding.

A follow-up source audit confirmed why no adapter can safely be inferred from the current code:
`refreshRefundStatus` is behind both false gates; its legacy post-gate path queries collection status with
the stored `providerReferenceId` (the original collection reference), and `ProviderStatusQueryResult`
does not carry a refund operation/reference. `decideRefundStatus` flags terminal data unless it is
bound to the exact `REFUND_STATUS` operation and refund reference, so this path cannot settle a refund.
Do not reuse that query or infer provider response fields.

Recommended sequencing: first review the official provider contract for the refund-status endpoint,
reference binding, status semantics, and amount/currency fields; do not infer these from the collection
API. Then obtain explicit owner authorization and provision sandbox-only configuration outside chat. Run
a separately scoped sandbox test without changing either production gate, capture sanitized provider
and ledger evidence, and review it before any status decision. No secret values should be pasted here.
Keep both gates false and REM-027 `IN_PROGRESS` until the verified evidence exists.

## 2026-11-24 continuation — REM-027 refund-history hardening (not complete)

Arena identifies the current branch as `arena/15535ed2-skills-exchange`, status `pr_open`, HEAD
`3a40682929f4b1a2d53dc491eb4c941a25c9a1d7`. Preserve the large pre-existing worktree: before this
slice it had 215 modified tracked files, 4 tracked deletions, and 737 untracked paths. No broad stage,
reset, restore, branch change or commit was performed; only REM-027 files and its tracking records were
edited.

**PRD selection:** REM-027 is CRITICAL, `IN_PROGRESS`, and both dependencies (REM-002/REM-026) are
`DONE`; it is the first dependency-ready CRITICAL item in the current task order. REM-082 is also
CRITICAL and dependency-ready but follows it in the register and was not changed. FULL-044 is not
eligible yet (FULL-019 is `NOT_STARTED`; FULL-039 is `IMPLEMENTING`). REM-027 remains the only story
worked in this continuation.

**Finding and fix:** `summariseRefundHistory` previously coerced unreadable/fractional/negative amounts
to zero, and `decideRefund` could accept that history as permission to refund the full settled amount.
It also treated a `FAILED`-only summary as available balance, although a status label alone does not
prove the provider moved no money. The helper now accepts only positive safe whole-shilling row amounts,
rejects unsafe totals, and the policy refuses malformed history or any positive failed total until
reconciliation. The transactional reservation maps a summary error to a fail-closed manual-reconciliation
result. No price, balance, refund state, policy amount, feature flag, or provider request was changed.

**Verification:** the new regressions were run before the implementation and failed 4 cases (9/13
passed), reproducing the unsafe paths. The first post-fix targeted rerun was 12/13 because the
overflow-test regex did not match the correct error wording; only the matcher was corrected, and the
final targeted run passed 13/13. TypeScript build passes; full Functions `npm test` passes 2,902/2,902
with 0 failures/skips; build freshness and
`check_payout_enablement.mjs`, `check_money_moves_are_claimed.mjs`, and
`check_money_callables_are_not_retried.mjs` pass. Added an aggregate-overflow/no-lock assertion to the
existing Firestore handler regression; syntax check passes, but Java is unavailable so emulator and
Android acceptance were not run. No real provider test, deployment, or live-money action. `REFUNDS_ENABLED`
remains false and REM-027 stays `IN_PROGRESS`; its sandbox/provider and end-to-end acceptance remain open.

Next: obtain emulator/CI and owner-authorized provider evidence before considering status promotion; do
not enable refunds or infer provider success from these local policy tests.

## Current continuation — FULL-044 after legacy owner-alias merge (2026-11-24)

Active checkout remains `arena/15535ed2-skills-exchange`, now aligned locally to its existing remote head `0cb3ee3`; no branch switch. PR #249 is merged at `e7a8650f0f64811500a8d4d2622b71ae96d0c086`, and PR #250 is merged at `641a8138378b6e2a4cdca3cc3d0ff90f48679b74`. The latest Arena note says `pr_open`, but fresh GitHub reports PR #250 `MERGED` and no open PR for this branch. Before aligning, all 1,279 tracked remote-branch paths matched the worktree byte-for-byte and mode-for-mode except the 75 missing `functions/coverage/tmp` artifacts; `git reset --mixed` advanced only HEAD/index and preserved those deletions. The index is clean.

The merged guard discovers legacy `momo_transactions.jobId` rows through canonical `postedByUid` and `assignedProviderUid`, plus `clientId` only when `postedByUid` is absent, empty, or malformed; a different non-empty string canonical owner wins. Any linked row/status, overflow or read failure blocks before purge. Pages remain 50, with at most 200 distinct jobs per role and 200 raw matches per identity field. PR #250 final-head CI `50474242218` passed, including the Firestore-emulator handler suite (301-handler count pin) and backend tests; Android run `50474242220` passed compile/unit and release checks. Focused payment tests 12/12 and full backend suite 2902/2902 also passed. No human review was recorded before the user-requested merge.

Static review of the current server collection writer confirms it writes `jobId` and authenticated `clientUid`; no additional direct UID alias for legacy rows with a missing parent is established. Do not infer attribution from phone/provider/status fields. Missing-parent unbound rows, ambiguous worker/catalogue aliases, former assignments, authoritative settlement clearance and a deletion/write fence remain unresolved. FULL-044 remains IMPLEMENTING; FULL-019/FULL-039, FULL-045, R04 condition 6 / VC-05, VC-08, independent verification and external legal/financial approvals remain open. No story status, balance, quarantine, payout, cashout or deployment state changed.

The 75 preexisting `functions/coverage/tmp` deletions remain unstaged and excluded. Next safe step requires an authoritative, sanitized historical identity/schema inventory before expanding attribution; no financial approval or deployment occurred.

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

## 2026-11-24 — continuation iteration28 (FULL-029 IMPLEMENTING, NOT READY)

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

## 2026-11-24 — continuation iteration27 (FULL-029 IMPLEMENTING, NOT READY)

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

## 2026-11-24 — continuation iteration26 (NOT READY)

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

## 2026-11-24 — continuation iteration25 (NOT READY)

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

## 2026-11-24 — continuation iteration24 (NOT READY)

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

## 2026-11-24 — continuation iteration23 (NOT READY)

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

## 2026-11-24 — continuation iteration22 (NOT READY)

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

## 2026-11-24 — continuation iteration21 (NOT READY)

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

The live stored-transaction mapper also stops coercing jobId through String; malformed stored types
become an invalid empty binding and cannot acquire the new checked-reference provenance. One new
SOURCE mapper contract:4pass1fail ->5pass helper file, not assembled-callable execution. Only this
one mapper expression changes outside momoConfirmation; provider/auth/query/commit code is intact.

Final iteration21 verification:248/248 runnable CI guards,133/133 targeted regressions, separate
451/451 callable/helper subset,125-module isolated compiler parity,5-document live coverage
consistency, secret/syntax and32-path cumulative temporary-index whitespace/scope review PASS.
Core coverage96.68/90.49/96.48, entry51.72/67.15/56.33, whole79.24/85.97/86.55 (line/branch/
function); entry15334 of38576compiled lines39.8%. The initial coverage-doc gate caught stale
whole-codebase figures; the current table/gap explanation now match the fresh measurement.
All398 prior story objects, historical completed history, prior requirement prefix,75 preexisting
missing artifacts, all Android/rules/indexes/retention/other backend code preserved. Executable
production changes only in confirmation job checks/provenance and one live jobId mapper expression.
Ordinary index bytes exactly preserved. No source/compiled mutation left in place.

Two added real Firestore handler cases are WRITTEN NOT RUN (no Java/JDK/emulator artifacts);
Android/device/provider/operator/deployed acceptance remains unverified. No new provider call,
financial flag/fee/policy/retention change, commit/push/deploy. FULL-057 TESTING, overall NOT READY.
Next: FULL-001 broader canonical financial contracts, raw stored provider-reference/payer provenance,
quote/assignment binding and reservation/escrow recovery; historical job-reference provenance is
not solved by the new-writer marker.57 mission stories remain incomplete (4 explicit blockers,
53 other unfinished); independent safe work still exists, not an exhausted backlog.

---

## 2026-11-24 — renewed mission baseline / iteration20 (NOT READY)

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

Final iteration20 verification:248/248 runnable CI guards,124/124 targeted financial/security/
retention regressions, separate446/446 callable subset,125-module isolated compiler parity,
5-document coverage consistency, secrets/syntax and30-path cumulative temporary-index whitespace/
scope review PASS. Whole coverage is79.04/86.09/86.31; entry51.72/67.15/56.33 and15334 of38559
compiled lines39.8%. All397 prior story objects and legacy completed history preserved;FULL-056
is the only new story. Existing requirements retained as an exact prefix. All prior rules/Android/
retention/other backend code and tests/indexes preserved. Ordinary index bytes exactly preserved.
Fresh Gradle invocation exit1 BEFORE compilation: JAVA_HOME unset/java absent. Android compile,
JVM tests, instrumentation, real rules/Firestore/provider/device/release acceptance remain unrun
for this patch. No provider call, payment enablement, policy change, commit/push/deploy.

Resume with FULL-001 canonical contract work and exact collection identity/job-reference evidence
at the confirmation boundary, then reservation/escrow recovery respecting dependencies. Other safe
implementation remains; this is a verified checkpoint, NOT an exhausted backlog or final completion
report.56 mission stories remain incomplete (4 explicitly blocked,52 other unfinished),0 externally
verified. Exact per-story dependencies/limitations are in prd.json and the progress report.

---

## 2026-11-24 — continuation iteration19 (NOT READY)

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

Final iteration19 checks:248/248 runnable CI guards,149/149 targeted identity/guarantor/KYC/
training/activation/quote/provider/retention regressions, separate446/446 callables,5-document
coverage consistency, secret scan, JS syntax, isolated125-module compiler parity and28-path
cumulative temporary-index whitespace/scope review PASS. Coverage unchanged: core96.68/90.46/
96.48, entry51.72/67.15/56.33, whole79.04/86.10/86.31; entry15334/38555compiled lines39.8%.
395 other HEAD story objects/396 prior objects, requirements prefixes,75 preexisting missing
artifacts, all prior backend runtime/tests/indexes/guards and live Android callable/repository
bytes preserved. Only nested verification write grant changed in executable rules; all reads/
other rules exact. Ordinary index byte-identical to iteration19 start. Gradle compile/JVM-test
attempt exit1 before compilation: JAVA_HOME unset and java absent. Real rules/operator/deployed
acceptance unrun. No new commit/push/deploy; NOT READY and actionable backlog remains.

---

## 2026-11-24 — continuation iteration18 (NOT READY)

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

Final iteration18 local verification:248/248 runnable CI guards,99/99 targeted identity/KYC/
training/activation/quote/provider/retention regressions, separate446/446 callables, live5-document
coverage consistency, secret scan, JS syntax and isolated125-module compiler parity PASS.27-path
cumulative temporary-index whitespace/scope review PASS;395 other HEAD story objects/396 prior
objects, requirement prefixes,75 preexisting missing artifacts, prior runtime/tests/indexes and
all executable Android bytes preserved. Rules changes this slice confined to KYC/training write
blocks, reads/other rules unchanged. Ordinary index bytes exactly preserved. Actual rules/Kotlin/
handler/operator/deployed acceptance remains unrun for these local changes. NOT READY; no new
commit/push/deploy, and actionable backlog remains.

---

## 2026-11-24 — continuation iteration17 (NOT READY)

User requested continue. FULL-039 quote create gap confirmed: arbitrary lifecycle/extra fields
could bypass update denial through new documents. Added isPendingQuoteSubmission to create:
13 proposal keys only; explicit PENDING; optional id matches document; absent/integer0 response;
optional string display fields/nonnegative safe integer submittedAt; positive integral minor total
and positive rate/hours capped at9007199254740991 (representation, not new business price/hour
policy). Existing KYC/job/actor/moderation/licence/stamp checks retained; reads/update/delete denial
unchanged. Server SDK cleanup unaffected. No live Android Firestore quote writer or server decision/
withdrawal/operator endpoint invented. Room-only UI still not canonical submission/acceptance.

5 new SOURCE cases (expanded baseline4pass5fail->9pass).6 separate rules-source probes: unwire
schema, removePENDING, removeid, loosenintegralminor, allowauthorityfield, allowresponsetime ->1fail
each, exact restored.3 new real rules cases/control paths WRITTEN NOT RUN locally. Build PASS;
2663/2663backend=2217core+446callable,0fail/skip; separate446callable PASS; unchanged core96.68/
90.46/96.48 and90/80/90 floor. Coverage index51.72/67.15/56.33, whole79.04/86.10/86.31;125JS,
entry15334/38555lines. Source contracts do not prove rules compilation/evaluation or Android.

FULL-039 IMPLEMENTING;37NOT_STARTED/4BLOCKED/5IMPLEMENTING/9TESTING,0complete/external. New schema
is not arithmetic, actual business limits, time/stamp provenance, canonical receipt/selection or
pause/block consent. Old malformed creates will now refuse; real emulator/operator compatibility
required before rollout. Historical pre-decided/altered/deleted data, read roles, FULL-024 canonical
workflow and other sinks remain open. Prior retention code/index/fake/tests and narrowing preserved;
no new fee/flag/retention/training policy, provider call, commit/push/merge/deploy. Work uncommitted
on88d4cae; prior merged PR236 CI does not verify current changes. NOT READY, backlog remains.

Next: real rules/operator/index/scheduler checks when JVM/artifacts available; FULL-039 read-role/
KYC/SOS/identity/Storage and remaining sinks; FULL-024 authoritative lifecycle, FULL-019 settlement
serialization, FULL-038 programme/operator writer without invented policy. D-66 and requirement
§20.13 document this bounded proposal schema. Preserve ordinary index from iteration17 start,
75 missing coverage artifacts, all Android and prior runtime changes. No readiness upgrade.

Final local gates:248/248 runnable CI guards, live coverage-doc5/5 (15334/38555compiled lines39.8%),
125JS isolated parity, secret scan/rules-test JS syntax and23-path temporary-index whitespace/scope
review PASS.395 other HEAD story objects (342 originals),396 other iteration16 objects, prior
requirements, all retention/Android/other collection-rule bytes and75 missing artifacts preserved.
Only quote helper/invocation added to executable rules this slice; original eligibility expression,
reads and update/delete denial exact. Ordinary index byte-identical to iteration17 start. Actual
rules compiler/evaluator, lint artifact, device/deployed/operator acceptance unrun for this patch.
No new commit/push/deploy/provider/fee/flag/policy change.

---

## 2026-11-24 — continuation iteration16 (NOT READY)

User requested continued work. FULL-039 stored-quote mutation slice: removed canMonitorJobs arbitrary
update and fresh-author-or-monitor delete. All client job_quotes updates/deletes denied; read/create
expressions byte-identical. No live Android/console Firestore update/delete caller found; server SDK
blocked-contact cleanup/account erasure unaffected. No server decision/withdrawal/operator endpoint
invented. Android submit/respond remain Room-only with optional server arithmetic and local price/
assignment/notification writes: these are NOT canonical server agreement. Legacy create schema/
status/extra fields, read roles, historical quotes and FULL-024 connected lifecycle remain open.

4 new SOURCE cases1pass3fail->4pass; source probes restoring admin-update/fresh-author-delete each
fail1, exact rules bytes restored.3 new real-rules actor/control cases+2 strengthened unsafe success
expectations WRITTEN NOT RUN locally. Stale quote canMonitorJobs helper-table row removed; dedicated
source checks retain the actual read/create gates, no read role widening. Backend2658/2658=
2212core+446callable,0fail/skip; separate446callable PASS; core96.68/90.46/96.48 unchanged. Coverage
index51.72/67.15/56.33 and whole79.04/86.10/86.31 (line/branch/function);125JS modules, entry15334/
38555lines. TypeScript build PASS. Source assertions are not emulator/Android/runtime evidence.

FULL-039 stays IMPLEMENTING. Mission37NOT_STARTED/4BLOCKED/5IMPLEMENTING/9TESTING, none complete/
external. Iteration15 retention code/index/fake/emulator work preserved. No fees/flags/retention/
training/financial policy, provider call, new commit/push/merge/deploy. Local cumulative patch remains
uncommitted on88d4cae; PR236 was already merged externally, not current-patch CI verification.

Next: real rules/scheduler/index/Android checks when available; continue FULL-039 creation/read-role/
KYC/SOS/identity/Storage sinks, FULL-024 authoritative quote workflow, FULL-019 settlement races,
FULL-038 programme/completion writer without inventing policy. Do not claim backlog exhausted or
production readiness. Preserve ordinary index byte-for-byte from iteration16 start (its staged tree
is historical base9670fc797c7390a4532aa1cf3f17f69415cabcfb),75 missing coverage artifacts and all prior
retention work. D-65, requirement§20.12 and CLIENT_WRITE_AUDIT.md document limits/rollout gates.

Final local gates:248/248 serial guards,5/5 live coverage docs, secret/syntax and125JS isolated parity
PASS.23 cumulative explicit paths/whitespace scope review PASS.395 other HEAD story objects (all342
originals),396 other iteration15 objects and prior requirement prefixes retained; all retention
code/index/test/fake bytes, all Android, quote read/create and other rules,75 missing artifacts
preserved. Ordinary index byte-identical to iteration16 start. No new commit/push/deploy/provider.

---

## 2026-11-24 — continuation iteration15 (NOT READY)

User requested continued work. FULL-046 now IMPLEMENTING: verified retention first-page starvation,
implemented one200-document page/category/run with server-only, policy-fingerprinted timestamp+full
path cursor; checkpoint only on completed page and exact checkpoint-version CAS; versioned null wrap
revisits holds/backdated inserts. Fully blank marked rows keep first redactedAt; marker alone never
exempts sensitive fields. Added scanned/alreadyAnonymised/cycleComplete/checkpointSaved. Multi-job
hold lookup now respects combined30-disjunction bound. Added required collection-group messages timestamp
index config, not deployed. Periods/actions/blank fields/fees/flags unchanged.

14 compiled/fake cases pass (initial9:0pass9fail);2654/2654 backend,446/446callables,0fail/skip.
Core96.68/90.46/96.48; index51.72/67.15/56.33, whole79.04/86.10/86.31 (line/branch/function).
Compiled probes removed cursor8fail/CAS2fail/blank-fields1fail/disjunction bound1fail, exact restored.
2 real-Firestore+1 checkpoint-denial rules cases written/syntax checked, unrun locally. Source/hold
serialization, undated/mixed timestamps, path reuse/audit atomicity, index deployment and SLO open.
One server-only cursor row/category can identify OTP number via path; cleared on wrap, clients denied.
FULL-047 legal policy remains BLOCKED; no new periods/approval.37NOT_STARTED/4BLOCKED/5IMPLEMENTING/
9TESTING; none complete/external. Backlog not exhausted. Current patch uncommitted, no new push/deploy.

PR236 is now MERGED externally (merge bf5bb276). At88d4cae GitHub checks show Android compile/unit/
release, backend/handler/docs passed; rules failed. Published main diagnostics run49610938449 at
bf5bb276 show201pass2fail13skip: obsolete admin-direct-suspension and badge-bearing-catalogue success
assertions. Corrected tests to intended server-only decisions/current8-field map, no rule widening.
Two existing provider source cases now check those emulator fixtures: prior fixture4pass2fail,
corrected suite6pass. This does not execute rules. These external CI checks do NOT verify this new
local patch or device/provider/deployed behavior.

Next inspected sink: job_quotes direct canMonitorJobs update/fresh-owner-or-monitor delete still
exists, Android submitQuote remains Room-only; no quote code changed. Map authoritative consumers
before narrowing; no cross-device quote or operator workflow is certified.
Continue real rules/query/index/scheduler verification when JVM/artifacts available, remaining
FULL-039 sinks and FULL-019/FULL-038 workflows without inventing financial/training/legal policy.
D-64 and docs/privacy/RETENTION.md give cursor-reset privacy/recovery limits. Ordinary index and75
preexisting missing coverage artifacts must remain untouched. No commit/push/merge/deploy authorized
by this continuation; previous publication checkpoints below are historical.

Final checks:248/248 runnable CI guards,125JS isolated parity, secret/syntax/coverage-doc and20-file
scope/whitespace preservation pass.396 other PRD objects (342 originals), requirements prefix,75
missing coverage files, retention policy/rules/Storage unchanged. The review git status refreshed
ordinary-index stat cache, not staged payload: staged tree remains original base9670fc797c7390a4532aa1cf3f17f69415cabcfb.
Do not claim byte-identical index this turn. No changes staged/unstaged in ordinary index.

---

## 2026-11-24 — pull request publication

User requested a pull request for this branch. Publication scope is the52 cumulative reviewed
iteration8–14 onboarding/activation/provider/dispute files, on arena/15535ed2-skills-exchange;
previous PR235 is merged, so this is a separate follow-on review. Fresh publication checks:
TypeScript build and2640/2640 backend tests pass without skips/failures, suite-count/story-status
and secret guards pass. Earlier detailed evidence/limitations below still apply; Android/real
Firestore/Storage/device/deployed verification is not certified. NOT READY; this is not a release.

Only the named patch is published;75 preexisting missing coverage artifacts and the ordinary index
are preserved. No merge or deployment is authorized by this request. Earlier no-commit/no-push
statements below describe the development checkpoints before this requested publication.

---

## 2026-11-24 — continuation iterations13–14 (NOT READY)

User requested continued autonomous work. FULL-039/FULL-040 now IMPLEMENTING, not complete.
Provider: direct writes owner+8 catalogue keys only, id bound, admin overrides/self-issued resident
badge removed, direct deletion denied. Android payload auth-owner-bound/merge, no badge. SDK server
writers unchanged. Client-first rule rollout; historical forged trust data/prerequisite provenance
and other sinks remain open. docs/security/CLIENT_WRITE_AUDIT.md is working inventory, not full audit.

Disputes: live ViewModel now server-first filing, no local duplicate/status/notice fabrication.
Strict request selector/authority schema; canonical job/reporter/respondent receipt, strict parser,
UID/latest-response UI guards. Local projection uses server parties; cache failure does not negate
confirmed server receipt. Legacy mirror/create fail closed, unused local decision refuses. Pending
SYNC_DISPUTE rows preserved FAILED with payload/count/local case, never replayed/deleted/claimed sent.
Unknown response may have committed; unsupported evidence refuses visibly. Receipt backend before
client before restrictive rules. FULL-019 financial serialization/freeze/payout race NOT solved;
evidence/readback/request-id/notice recovery and historical reconciliation still unfinished.

19 new Node cases (6 provider source +9 filing runtime/fake +4 source);2640/2640 backend=2208 core+
432 callable, no skips/failures. Core96.68/90.46/96.48,index51.48/65.85/55.34,whole78.98/85.97/86.18.
Provider SOURCE probes rejected1/1/1; filing COMPILED probes1/2/1; exact bytes restored. New8 rules and
2 handler cases,3 Kotlin receipt cases and strengthened queue case WRITTEN NOT RUN locally. No
Java/SDK/emulator/device/deployed proof. Rules changed only provider/dispute permissions, narrowing,
no fee/flag/retention policy/provider/deploy/commit/push change.55 mission stories:38 NOT_STARTED/
4 BLOCKED/4 IMPLEMENTING/9 TESTING; none complete/external.342 original legacy objects preserved.
Final2640/2640 backend,432/432 callable subset, core floor and live coverage-doc pass;248 runnable
CI check_* commands pass serially, actual lint artifact gate unrun. Secrets, emulator syntax and
isolated125-JS parity pass.52-file temp-index whitespace, original342 stories,394 other objects,
24 unrelated iteration8–12 files, prior requirement prefix and ordinary-index preservation pass.
Rules diff isolated to provider/dispute; Storage/config and75 missing coverage files untouched.
Gradle compile invocation ATTEMPTED, blocked before compilation: JAVA_HOME unset/no java (exit1).
Real rules/Android runtime gate remains; do not claim new code is verified by historical CI or deploy.
Details in docs/FULL_SYSTEM_PROGRESS.md. D-2026-11-24-62/63.

Next safe work: run real rules/Android checks and staged rollout compatibility when environment is
available; finish FULL-039 remaining direct sinks; independently investigate FULL-046 retention
starvation without inventing legal retention periods (FULL-047 blocked). Backlog is NOT exhausted.
No claim that there is nothing left to do; financial/provider/policy and real integration gates remain.

---

## 2026-11-24 — continuation iteration12 (NOT READY)

FULL-055 TESTING follow-on: new activation now commits in-app notification with grant and audit.
Allocate1 notification ref per invocation outside callback retries. No postcommit notification write;
storage failure denies the entire new grant. Eligible active retry remains read-only, lost response
still reconciles UNCONFIRMED without compensation, and committed notice survives it. Read state is
not reset; later suspension/reactivation gets a fresh note. Historical active rows with no notice
are not backfilled or claimed reconciled. Message records activation, not guaranteed current
eligibility. In-app persistence is not push delivery/receipt. Suspension path unchanged.

8 new executed Node cases (red4pass4fail to8/8); backend2621/2621=2202 core+419 callable, no skips/
failures. Core96.68/90.46/96.48,index50.66/65.28/54.70,whole78.66/85.99/86.08. Compiled mutations
rejected detached write3/unstable identity1/read-only bypass3; exact restoration. Strengthened1 real
Firestore test, added1 commit-response-loss test; all3 FULL-055 emulator cases and2 Compose cases
WRITTEN NOT RUN locally (no Java/SDK). No Kotlin edits this slice. Full-system55 mission stories:
40 NOT_STARTED/4 BLOCKED/2 IMPLEMENTING/9 TESTING; none complete/external. FULL-038 programme/
duration/operator writer unfinished. Real isolation/Android/deployed checks, privileged direct-write
bypasses, historical notification reconciliation and push/handset receipt remain open. No rules/
fees/flags/provider/deploy/commit/push change. Final248 runnable CI check_* commands, separate419
callable subset, core coverage floor and live coverage-doc pass. Real lint artifact gate unrun.
Secret scan, emulator syntax, isolated125-file compiled parity and42-file temp-index whitespace pass.
Original342 story objects/rules/config,396 other stories, prior requirement prefix and27 unrelated
iteration8–11 files preserved.75 missing coverage artifacts untouched; ordinary index unchanged.
Details in docs/FULL_SYSTEM_PROGRESS.md.
D-2026-11-24-61. Next: execute real environment checks when available, or continue the separately
tracked FULL-039 client-write audit without claiming this closes global activation authority.

---

## 2026-11-24 — continuation iteration11 (NOT READY)

FULL-055 TESTING: activation reads exact canonical KYC/training and provider revision, writes grant
and audit in one transaction. No transient unaudited grant; active eligible retry revalidates and is
read-only. Concurrent provider change aborts. Unknown commit records UNCONFIRMED reconciliation,
no compensation, honest tagged error; cannot claim rollback. Suspension CAS/compensation retained.
Android checks bound receipt, reports unconfirmed instead of refused, separates existing activation
and suspension powers. No rules/fees/flags/deploy/provider/commit/push change; ordinary index retained.

55 mission stories/397 total:40 NOT_STARTED/4 BLOCKED/2 IMPLEMENTING/9 TESTING/0 complete/external;
342 historical objects preserved. FULL-038 programme/duration/operator completion still unfinished.
Latest measured backend2613/2613=2202 core+411 callable,14 new Node tests including source wiring.
Core96.68/90.46/96.48,index50.66/65.35/54.70,whole78.66/85.99/86.08. Compiled mutations rejected
1/2/8 tests, exact restore.2 new emulator +2 Compose cases WRITTEN NOT RUN locally (no Java/SDK).
Real Firestore isolation/Android/device/deployed verification remains open. Postcommit notification
failure leaves grant/audit intact but unconfirmed client outcome; read-only retry does not re-notify.
Durable notification recovery and global privileged direct provider writes remain outside this slice.
Final248 locally runnable CI check_* commands pass serially; actual lint-artifact gate unrun.
Separate411/411 callable subset and unchanged core coverage gate pass. Live coverage-doc, secrets,
handler syntax and build freshness pass. Original342 story objects, rules/config bytes and original
requirement prefix preserved;75 preexisting missing coverage files untouched. Explicit41-path
cumulative temp-index whitespace passes; ordinary index hash unchanged. Details in
docs/FULL_SYSTEM_PROGRESS.md. D-2026-11-24-60.

---

## 2026-11-24 — continuation iteration10 (NOT READY)

FULL-038 IMPLEMENTING, not complete: delivered owner-only read-only server training status and
removed false local-completion/activation claims.54 mission stories:40 NOT_STARTED/4 BLOCKED/
2 IMPLEMENTING/8 TESTING/0 complete/external. Existing required2–3 day programme and explicit
operator activation remain; no curriculum/evidence/duration/attestation writer was invented.

getMyWorkerTrainingState requires auth/App Check, accepts no selector/evidence, returns only exact
canonical protected status; unknown/malformed is UNCONFIRMED, absent is NOT_STARTED, read errors
propagate. No writes, completion, audit or activation side effects. Android parses strictly, scopes
state to owner, treats failed lookup as unknown and gates latest response/account before caching.
Legacy finish action is now readback only, not a Room COMPLETED write or activation-ready notice.
Training privilege at restore is explicit server completion, not a cached local grant. Offline/
missing training now denies it; older unsafe test expectations strengthened, not used as authority.
Other existing KYC/activation cache-merge semantics are unchanged and not re-verified here.

Three device-global training collectors replaced by one UID-switched local-notes flow; foreign/
legacy COMPLETED rows cannot render verified training. Local module ticks are labelled study notes,
not enrolment/certification. Server state is a point-in-time observation, not a continuous listener.
No DB migration, rule expansion, fee/flag/provider/deploy/commit/push change. Endpoint rollout must
precede client rollout or status stays unconfirmed. FULL-038 completion workflow remains unfinished.

Backend2599/2599 (2202 core+397 callable),9 new executed Node tests including source wiring.
Core96.68/90.46/96.48,index50.45/64.51/54.17,whole78.62/85.95/85.99 line/branch/function. Three
compiled mutations rejected auth bypass1/foreign record4/status coercion1; exact bytes restored.
Eight new Kotlin tests and one real-Firestore handler case WRITTEN NOT RUN locally (no Java/SDK).
Local fake/source checks do not prove Android compilation, async races, deployed App Check or
operator/Storage integration. Final248 runnable check_* commands, live coverage-doc, secret/syntax/parity/preservation and
temporary-index whitespace pass; real lint artifact gate unrun. Details in
docs/FULL_SYSTEM_PROGRESS.md. D-2026-11-24-59.

---

## 2026-11-24 — continuation iteration 9 (NOT READY)

FULL-037 changes-required correction is implemented locally and TESTING. Mission54:
41 NOT_STARTED/4 BLOCKED/1 IMPLEMENTING/8 TESTING/0 complete or externally verified.
Owner-only getMyKycSubmissionState returns status/exact seconds:nanoseconds revision, no evidence
or account selector. Authenticated/App-Check resubmitWorkerKyc accepts typed evidence plus that
revision; only the current owner CHANGES_REQUIRED row may change. One transaction/update preserves
review metadata in deterministic correctionReceipts on the protected parent document and returns
canonical queue fields to SUBMITTED. Approved/rejected/stale/foreign states refuse. Exact unchanged
pending retry is read-only; reviewed-since-retry refuses. No approval/training/activation grant.

Android checks authoritative state before upload (lookup failure is not absence), carries revision
through repository/typed callable and checks success receipt. Pending/closed records cannot be
replaced by re-upload retry. The sheet hides upload for pending/rejected/approved states; server
checks remain authoritative. No automatic uncertain retry with different evidence. Receipts archive
review metadata/fingerprints, not extra DOB/photos; parent placement avoids new orphan descendants.
History is capped at32 receipts as a technical document bound, failing closed without dropping any.
Existing account export/deletion/retention policy is unchanged; real lifecycle execution is unverified.

Build/backend2590/2590 (2202 core+388 callable);13 new executed Node cases. Core96.68/90.46/96.48,
index50.40/64.17/54.04,whole78.61/85.92/85.98 line/branch/function coverage. Core scope does not
execute KYC persistence. Three compiled mutations rejected stale revision1/closed state1/history
omission3; exact bytes restored. Two Kotlin contracts, two emulator races and one rules test WRITTEN
NOT RUN locally (no Java/SDK/emulator). Fake transactions are not real Firestore concurrency proof.
Final248 runnable check_* commands, live coverage-doc, secret/syntax/parity/preservation/temporary-
index whitespace pass; actual lint-report artifact gate unrun. Details in docs/FULL_SYSTEM_PROGRESS.md.
D-2026-11-24-58 records scope.
No deployment, provider call, rule expansion, new commit or push. PR235's earlier green CI does not
verify iteration8/9. FULL-038 training and real Android/Storage/operator integration remain open.

---

## 2026-11-24 — continuation iteration 8 (NOT READY)

54 mission stories:42 NOT_STARTED/4 BLOCKED/1 IMPLEMENTING/7 TESTING/0 complete or externally
verified. FULL-036 initial KYC callable implemented/TESTING; new FULL-054 canonical KYC queue contract
TESTING. FULL-037 resubmission and FULL-038 training remain open; no reopening reviewed/rejected
applications or self-certified activation. Prior audit findings are baseline, not all-current claims.

Android submits typed evidence to authenticated/App-Check submitWorkerKyc. Server validates age
using existing policy, bounds private owner-path shape and derives UID/status/timestamps. Transaction
requires account, creates initial row, returns exact pending retry read-only and refuses changed/
legacy/reviewed states. Queue status/submittedAt shape written and actual queue query exercised.
No rules broadened. Blob existence/authenticity/completeness and legacy migration remain unverified.

Build+backend2577/2577 (2201 core+376 callable);15 new Node cases,2 new Android contract tests
WRITTEN NOT RUN (no JDK/SDK). Core97.01/90.46/96.76,index50.32/63.76/53.65,whole78.55/85.88/
85.88. Three compiled mutations rejected3/2/6 cases; exact bytes restored. Final248 guards, live coverage-document report,376/376 callable subset, secret scan, syntax and
compiled parity pass. Original342 stories and rules unchanged; temporary-index whitespace passes.
Details in docs/FULL_SYSTEM_PROGRESS.md. Fake database is not real concurrency evidence.

PR235 remains OPEN at fef251b (all21 checks reported successful for that earlier commit); these new
edits are uncommitted and not CI/device/emulator/deployed verified. No push/deploy/provider calls.
Preserve stale ordinary index and75 unrelated missing coverage files. D-2026-11-24-57 records scope.

---

## 2026-11-24 — continuation iteration 7 (NOT READY)

FULL-053 implemented through deadline-aware fallback, now TESTING.53 mission stories:
**43 NOT_STARTED,4 BLOCKED,1 IMPLEMENTING,5 TESTING,0 COMPLETED/VERIFIED_EXTERNALLY**.
Push attempted first; delay+sweep must fit strictly before original offer to enqueue. Otherwise
already-permitted SMS runs now through unchanged consent/block/eligibility/cost gates. Longer offers
queue with pinned attemptDeadline; late/retried rows expire. No offer duration/schedule/fee/flag change.

Build+backend2562/2562 (2197 core+365 callable), no failures/skips. Added5 pure+8 connected
virtual-clock handler cases; default immediate/long queued/accept/expiry/decline/consent/cancel/
uncertain outcome paths. Coverage core97.11/90.42/96.85,index50.25/63.46/53.39,whole78.50/85.79/
85.80. Three compiled mutations rejected4/1/2 cases, exact bytes restored. Final248 guards, live transparency --check-docs,365/365 callable subset, secret scan, emulator-file
syntax and temporary-index whitespace checks pass. Original342 story objects reverified unchanged.
Details in docs/FULL_SYSTEM_PROGRESS.md. Not real scheduler/provider/handset verification.

PR234 was merged after21 successful checks in prior turn; no current iteration commit/push/PR/deploy.
On resume HEAD was old3a40682, working files matched same-branch746d33d except75 previously absent
coverage files. Safely aligned only current branch ref to existing same-branch746d33d; no checkout,
reset, clean, ordinary-index rewrite or unrelated deletion. Preserve stale index.

Next: cross-job reservation/release lifecycle, owner-hire consistency, notification recovery and
financial canonicalization/atomic recovery. External financial/policy blockers remain; flags off.
D-2026-11-24-56 documents timing choice and limitations. Full-system verdict NOT READY.

---

## PR #234 — coverage-document CI correction

User authorized fixing checks and merging PR234 after green CI. Head4c15a0e failed only the live
coverage-document step in both CI events; build,2549 tests, three flake repeats and pure-core floor
passed. Logs' external download host was inaccessible; check-run annotations provided the exact
failures, which were independently reproduced locally. Remeasured index49.94%, whole78.37%,
core97.10/90.38/96.85, counts2192 core/357 callable/266 handlers. Corrected TEST_STRATEGY table/gap2
and module counts without changing guards/tolerances/floors. report_coverage_transparency is a
separate report_* gate not included in the248 check_* inventory; run it explicitly.

PR commit4c15a0e also has successful remote Android compile/unit/release and emulator handler/rules/
SOS/auth checks, but this is not handset/provider/production verification and no mission status is
promoted. Await fresh complete checks for the correction before merge; no payment flags changed.
Preserve the stale ordinary index; use a temporary index for the focused commit as before.

---

## 2026-11-24 — Full-system completion, continuation iteration 6 (NOT READY)

53 mission stories: **44 NOT_STARTED, 4 BLOCKED, 1 IMPLEMENTING, 4 TESTING, 0 COMPLETED or
VERIFIED_EXTERNALLY**. All 342 legacy story objects preserved. FULL-025 remains TESTING. New
FULL-052 SMS lifecycle spelling fix is TESTING; new FULL-053 fallback timing defect is NOT_STARTED.

Production code: discovery unions both top-level block directions with a 500-per-direction technical
read ceiling (fail closed, not a product limit). Push, immediate SMS, queue insertion and pending SMS
now read current job/provider/attempt/user/both blocks, including master/channel switches. Refused
pending contacts drop as not_eligible. External sends are outside transaction retries; authorization
is point-in-time, not atomic with future consent changes. SMS policy now shares canonical pre-hire
statuses; pure-policy legacy OPEN remains, without expanding authoritative dispatch.

Executed: TypeScript build; full backend **2549/2549**, no failures/skips (2192 core + 357 adapter/
callable). Added25 cases; production sweep and pending-SMS entry points run against fake Firestore/
FCM/fetch, not live providers. Core coverage **97.10/90.38/96.85** lines/branches/functions; contact
module100% lines/functions,91.55% branches. Four compiled mutations rejected2/14/4/6 failures and
exact bytes restored. Final248 distinct current CI guards pass (including required YAML differential), separate callable
subset357/357, secret scan, emulator-file syntax and temporary-index diff whitespace pass. Original342
story objects reverified equal to baseline. Details in docs/FULL_SYSTEM_PROGRESS.md.

Open: cross-job reservations/owner-hire consistency, broader notification prefs/history/recovery,
real emulator races/Android/provider verification, financial canonicalization and atomic recovery.
FULL-053: default90s fallback exceeds25s offer with minute sweeps; no silent deadline extension.
Refund-specific adapter blocker remains; no financial flags/policy/deploy/provider calls/commit/push.
Current report: docs/FULL_SYSTEM_PROGRESS.md; decision D-2026-11-24-55. Preserve stale ordinary index.

---

## 2026-11-24 — Full-system completion, continuation iterations 4–5 (NOT READY)

51 mission stories: **43 NOT_STARTED, 4 BLOCKED, 1 IMPLEMENTING, 3 TESTING, 0 COMPLETED or
VERIFIED_EXTERNALLY**. Original 342 story objects preserved. FULL-025 remains TESTING; FULL-013
moves from NOT_STARTED to BLOCKED with implemented hardening and an exact missing-adapter remedy.

Code: transaction-read current skill, finite/fresh coordinates and contacted radius now reuse
matching eligibility; both deterministic mutual-block documents (including absence) are read in the
assignment transaction. Generic refusal hides the blocker; lookup errors fail closed. Missing poster,
self-assignment, revoked opt-in and malformed/path/control/overlength IDs or coerced/unsafe attempt
numbers cannot assign. Existing winner retries stay read-only. Cross-job exclusivity remains open.

Refund status now requires exact refund-specific adapter provenance for terminal success/failure;
collection status can never certify a refund. Success also requires exact positive safe integer amount
and explicit matching UGX currency. Decimal provider strings and currency normalization remain valid.
One unsafe pre-existing missing-money-success assertion was strengthened to FLAG, not removed. The
actual verified refund adapter/provider contract is unavailable; gates stay false and no call ran.

Evidence: TypeScript build passes; restored complete Node suite **2524/2524**, no skips/failures
(previous milestone2510, +14 cases). Pure-core coverage **97.06/90.33/96.63** lines/branches/functions;
not whole-system coverage. Four new sabotage checks rejected block/radius/provenance/currency bypass
(2/2/1/2 failures), compiled files restored. Two more real-emulator cases written, cumulative4 mission
handler tests unexecuted locally; Android JVM/device work still unexecuted. Java/SDK/emulator/provider
limitations unchanged. Guard run initially found missing report-map registration and duplicate ADR
addendum heading from earlier work; corrected without relaxing guards. Final rerun: all 247 CI guard commands pass; separate callable suite 347/347, secret scan and diff whitespace check pass.

Next: FULL-025 cross-job worker reservation, discovery/SMS contact-boundary rechecks and owner-hire consistency; FULL-001 remaining financial
consumer migration and FULL-014/015 atomic refund recovery/effects. FULL-013 requires an authorized,
verified refund-specific adapter, not the existing collection query. Other independent Android,
privacy and security work remains actionable. No policy, payment flags, deployment, commit or push.
Current report: docs/FULL_SYSTEM_PROGRESS.md; details in PRD and D-2026-11-24-54.

---

## 2026-11-24 — Full-system completion, iterations 1–3 (NOT READY)

**Mission incomplete.** 51 new independent stories registered in existing `prd.json`, phase 25;
342 original story objects preserved exactly. Counts: 44 NOT_STARTED, 3 BLOCKED, 1 IMPLEMENTING,
3 TESTING, 0 COMPLETED, 0 VERIFIED_EXTERNALLY. FULL-001 is implementing; FULL-010/025/051 testing.
`docs/FULL_SYSTEM_PROGRESS.md` records every incomplete story's missing work, dependencies, remedy
and launch impact, exact evidence and environment limitations.

Code: dispatch pause/current provider contract gates now transaction-bound; runner skips pauses.
Canonical collection evidence distinguishes SUCCESSFUL + verification version from internal escrow
application; confirmation and refund share predicates. Refund resolves exact server-applied collection
and checks job/payer/reservation bindings. Push never promotes provider-only success to escrow: unsafe
success pushes suppressed for old APKs; Android uses explicit effect flag and matching non-null ref.

Final local evidence: TypeScript build passed; Node 2510 passed / 0 failed / 0 skipped (baseline2479).
Callable subset 341/341. Pure-core coverage 97.05% lines / 90.29% branches / 96.63% functions; not whole
system coverage. 247 CI guard commands plus secret scan passed. Four compiled-code sabotage checks
rejected regressions and exact bytes restored. Two new emulator + two Android JVM tests are WRITTEN,
NOT EXECUTED here. No Java/adb/firebase/Android SDK. No actual MTN/FCM/deploy/provider verification.

Next: finish FULL-001 financial consumer migration and FULL-010 refund connected-workflow evidence;
finish FULL-025 skill/location/mutual blocks/other assignment checks; run real transaction races.
Advance offset FULL-018 and retention FULL-047 require approved decisions; FULL-007 requires authorized
provider environment. Continue other independent tasks, do not enable payment flags or deploy.

Baseline: same-branch remote730f98ac matched working files except75 pre-existing absent coverage
artifacts. Branch ref aligned, but ordinary index still older; no reset/clean/broad stage/commit/push.
Compare new edits with a temporary index based on remote, never mistake preserved initial work for
this mission's changes. D-2026-11-24-53 records baseline and order decisions.

---

## 2026-11-24 (MISSION PHASES 1-3) — PR #231 opened, all 11 checks pass

**PR #231 — https://github.com/oloyaisaac/skills-exchange/pull/231 — OPEN, MERGEABLE (`CLEAN`), NOT
MERGED.** Base `main` (`019e193`), head `c67c53d`, 55 commits, 23 files, +2117/-54. The branch had 52
commits ahead of `main` and **no open PR** — PRs #227-#230 were squash-merged and closed — so this PR
carries the production-readiness mission, Phases 1-3.

**All 11 checks pass** on `c67c53d`: CI 9/9 (including `Backend handler tests (Firestore emulator)`
and `Backend build and tests`) and Android 2/2.

### The five money defects fixed

| Task | Where | Measured before |
|---|---|---|
| 08 | `escrowRelease` paid a snapshot's `workerNetEarningsUgx` verbatim, bounded only by `customerTotalUgx` | fee 0, net = customer total -> **RELEASE 100,000** |
| 09 | `feeLedger` recomputed from labour+materials and ignored the snapshot; jobs with `additionalCharges` could not be collected | release 97,500 / ledger 90,000, `ok:true` |
| 10 | material advance + release both pay the materials (recorded gap `D-2026-11-24-51`, tripwire test) | advance 25,000 + release 140,000 = **165,000 vs 140,000** |
| 11 | five readers of "what the customer paid" each omitted `customerTotalUgx` | `refundOwedUgx` 0; partial refund marked `fullyRefunded:true`; escrow graded `UNREADABLE`, `atRiskUgx:0` |
| 12 | `resolveDispute` compared the RAW request's `resolutionType` after the policy normalised it | lower-case `worker_suspended` recorded a suspension and **left the worker activated** |

Every fix was sabotage-verified (reverted, watched go red, restored). Task 11's first version was
itself a regression — flattened three different legacy `??` chains into one order and skipped a zero,
which made the never-funded cancellation fixture owe 400,000 and turned the handler job red;
`549ad20` restores each caller's own order and treats zero as an answer.

### Not claimed

No real MoMo call has ever run (provider-UNVERIFIED); nothing is deployed (GAP-001); no device or
instrumented test (GAP-018/019). The TASK 12 emulator test was written but NOT executed here (no
firebase CLI or Java in the sandbox) — it executes in the CI handler job, which passes on `c67c53d`.
**Open finding, not fixed:** `applyRefundEffect` resets a `RELEASED_TO_WORKER` job to
`FUNDS_LOCKED_IN_ESCROW` on a partial refund; a second payout is blocked by the terminal
`payouts/PAYOUT-<jobId>` record and `REFUNDS_ENABLED = false` keeps it latent, but refund-after-release
is an undecided policy. Owner decisions still open: `D-2026-11-24-48` partial refunds,
`D-2026-11-24-51` advance offset. The working record is `docs/MISSION_30_TASK_LEDGER.md`.

### The merge

`main` moved on after the earlier squash-merges, so the branch had five conflicts (`ci.yml`,
`AGENT_STATE.md`, `docs/qa/TEST_STRATEGY.md`, `workerFeeLifecycle.test.mjs`, `prd.json`). Every one is
a file where both sides only ever added and the branch already contains all of `main`'s text, so the
merge (`c67c53d`) takes the branch side and its tree is byte-identical to the branch tree.

---

## 2026-11-24 (FEE POLICY) — PR #230 opened, all 11 checks pass

**PR #230 — https://github.com/oloyaisaac/skills-exchange/pull/230 — OPEN, MERGEABLE, NOT MERGED.**
Head `e3b98ea`, base `main`, one commit, 10 files. Branch `fee-policy-authority`, branched from
`origin/main` (`83ae0d9`) so the fee-policy change can be reviewed without the unrelated documentation
work already sitting on `arena/15535ed2-skills-exchange`.

**All 11 checks pass**, including `Backend build and tests` — which is **red on `main`** at `83ae0d9` for
a reason this PR fixes (the coverage-doc step's exact-match comparison that no runner and laptop can both
satisfy). That is why the tolerance change is in this PR rather than separate: main cannot go green
without it.

The session branch `arena/15535ed2-skills-exchange` at `e8757d6` is also green (CI 8/8, Android 2/2) and
carries the same fix plus the documentation round.

---

## 2026-11-24 (FEE POLICY IMPLEMENTATION) — the policy was already right; the statement about it was not

**Branch `arena/15535ed2-skills-exchange` at `da0a6e2`. Nothing merged, nothing deployed, no MoMo
transaction, no refund policy invented.**

The owner's fee decision (D-2026-11-24-48) was already implemented and correct in
`workerDeductedQuote.ts`, `escrowRelease`, `feeLedger` and the collection guard. So the useful work was
not re-implementing it — it was finding what disagreed with it. Four things did.

### The one that mattered: the worker's own earnings statement was wrong

`getMyEarningsStatement` read `jobs.platformCommission` and `jobs.grandTotal`. **Nothing in this
repository has ever written `platformCommission`**, and a job priced under the approved policy has no
`grandTotal` — the snapshot writes `customerTotalUgx`. Measured, not guessed:

```
a worker paid 90,000 on a 100,000 job was told:
  grossTotal 100,000 | commissionTotal 0 | netTotal 100,000
```

The single document a worker reads about their own money overstated their pay by 10,000 and reported
zero platform revenue. It survived review because the mapping was three lines inside a Firestore
callback, where only a real database could reach it. It is now the pure, tested `statementJobFields`,
and the statement reports the two 5% charges separately as the policy requires.

### The other three

- **Four dead imports of the retired surcharge module** sat in `index.ts`: `computeStampedQuote`,
  `validateStoredQuote`, `LEGACY_PLATFORM_FEE_BPS`, `LEGACY_PLATFORM_FEE_POLICY_VERSION`. None was
  called. `validateStoredQuote` checks `labour + materials + fee == grandTotal` — the wrong identity —
  and refuses every correctly priced job, so having it one autocomplete away was the risk.
- **The doc comment above `priceJobQuote` described the retired surcharge model** (10% added to the
  customer's total) directly above code implementing the worker deduction. The code was right and the
  prose was wrong, which is the more dangerous arrangement.
- **`pricing.ts` is the surcharge model and is now unreachable.** Recorded as RETIRED in both
  reachability guards, and `check_platform_fee_single_source` now refuses any live import of it —
  mutation-checked by re-adding one.

### Evidence

| Check | Result |
|---|---|
| CI `49261094360` | **8/8 success** (emulator suites included) |
| Android `49261094268` | **2/2 success**, R8 included |
| Backend unit | **2424/2424** (was 2395), coverage **97.23 %** |
| Callables | **317/317** |
| Documentation | **251/251** |

27 new tests in `functions/test/workerFeeLifecycle.test.mjs` walk one job through quote → snapshot →
collection → release → ledger → statement and assert the stages agree. Sabotage-verified in five
directions, including restoring the exact statement defect (4 tests red).

### Deliberately NOT done
No refund or clawback policy — D-2026-11-24-48 leaves partial refunds to the owner, and a test asserts
no refund path books or reverses revenue. No device test exists. No MoMo call was made. GAP-026 stays
**IN_PROGRESS**.

---

## 2026-11-24 (FINAL THIS TURN) — CI green at `775250a`, and the coverage disagreement is documented rather than hidden

**Branch `arena/15535ed2-skills-exchange` at `775250a`. Nothing merged, nothing deployed, no real
financial transaction, no credential rotated.**

### Green, on the real runner

| Check | Run | Result |
|---|---|---|
| CI | `49253768982` | **8/8 success** |
| Android build | `49253768823` | **2/2 success**, `Release build (R8 + shrink)` included |

### What cost the most, and what I got wrong on the way

Getting `Backend build and tests` green took five commits because I broke things while diagnosing:

1. I added a diagnostic step with `continue-on-error: "true"` to satisfy `check_ci_integrity` (which
   compares strings). The workflow schema wants a boolean. **The file stopped parsing, the run was named
   after its own path, and all eight jobs silently vanished.** A local guard passing on a file GitHub
   cannot read — the exact failure mode the guard exists to prevent.
2. The real cause of the red step was a genuine CI/laptop disagreement in measured coverage: 96.97 % vs
   97.00 % pure-core at the same commit, same denominator, ~7 lines. I could not reproduce CI's number
   here — `npm ci` from the lockfile (zero non-optional drift), rebuilt, serialised, five runs, always
   97.00.
3. Then the whole-codebase figure moved between two CI runs (75.84 → 75.86) with **no document change**,
   which showed part of this is nondeterminism in which lines execute, not an environment delta.

**So I stopped trying to pick the winning number.** An exact percentage match is a test that neither
environment can pass while both are measuring correctly — I produced a red build for each of the two
figures myself. Coverage percentages are now accepted within ±0.05; every count (handler tests, callable
tests, `onCall` exports, compiled lines) stays exact. Mutation-verified in four directions: 0.05 drift
accepted, 90.00 refused, 60.00 refused, `317 → 300` refused.

`TEST_STRATEGY.md` now quotes **CI's** figures, states the disagreement and the observed spread in prose,
and warns against the thing I did twice — copying the local number in to get green.

### Still not done, and not claimed
No instrumented/device test exists (`app/src/androidTest` holds only the generated template). No real
MoMo collection or payout has ever run. Africa's Talking rotation is an open owner action. Secret
scanning, push protection and branch protection remain unreadable to this token. GAP-026 stays
**IN_PROGRESS** on the owner's fee-model decision.

---

## 2026-11-24 (PUBLIC-REPO AUDIT + RESERVATION TESTS) — the reservation path is now tested, and the history was audited

**Branch `arena/15535ed2-skills-exchange` at `1f7431e`. Nothing merged, nothing deployed, no real
financial transaction, no credential rotated.** PR #229 was merged by the owner; that is recorded below
and is not an agent action.

### What I did, and what it is worth

**1. `reserveCollectionTransaction` has dedicated tests for the first time.** It is the one place a
price must not change under a collection in progress, and it previously ran only under the Firestore
emulator — untested on any machine without one. `functions/test/collectionReservation.test.mjs` now
drives the real function against the optimistic-concurrency double: 8 tests, backend 2387 → 2395.

**I had to throw my own test away twice, and that is the most useful part of this entry.** The first
version of the snapshot tests used a normal job with a labour line. Changing `customerTotalUgx` there
ALSO breaks the labour+materials guard, so `validateCollectionInput` refused on its own and the pinned
field list was never reached — the tests passed with the pinning deleted. Sabotage caught it: remove the
three snapshot fields from `pinnedFields` and only 1 of 8 went red. The isolating case needs every amount
identical and only the policy stamp changed, which no amount guard can see. Now removing the pin turns
exactly 2 of 8 red, restored 8/8 pass. **A test that passes when you break the code it claims to protect
is worse than no test, because it is a claim.**

**2. The whole Git history was audited**, now that the repository is public: 613 commits, 3,982 distinct
blobs, 8,616 objects. Full findings in `docs/security/PUBLIC_REPOSITORY_EXPOSURE_AUDIT.md`. In one line:
no private keys, no keystores, no `.env` file ever committed, no real provider key value; a Firebase Web
API key that is client config and ships in the APK anyway; a JWT that decodes to the JWT.io example.
**The Africa's Talking rotation stays open** (`CREDENTIAL_ROTATION_REQUIRED.md`) — I could not reproduce
that value in any ref still present, which is not the same as proving it was never exposed.

**3. A guard failed in CI and passed locally, and the log was unreadable.** `Backend build and tests` was
red at `fcdeaf4` on "Coverage figures in the documents match the tree". Same commit, same Node major,
exact CI step sequence — green locally, every time. The job log is served from an Azure blob host this
environment cannot reach, and the annotation said only "exit code 1". Rather than guess, I made the step
re-emit the guard's diagnostics as an annotation and pushed: **`1f7431e` is green, CI 8/8 and Android
2/2.** So the earlier failure was environmental or ordering-dependent in CI and is not reproducible
here — recorded as unexplained rather than as fixed.

### Verified state at `1f7431e`

| Check | Result |
|---|---|
| CI (`49243429083`) | **8/8 success**, including `Backend build and tests` |
| Android (`49243428852`) | **2/2 success**, `Release build (R8 + shrink)` included |
| Backend unit | **2395/2395**, coverage **97.00 %** (floor 90) |
| Documentation | **251/251** commands |
| Handler / rules / SOS emulator | run in CI, green |
| Instrumented / device tests | **none exist** — `app/src/androidTest` holds only the generated template |

### Deliberately NOT done
No deploy, no MoMo transaction, no secret rotation, no merge, no history rewrite. GAP-026 stays
**IN_PROGRESS**: what remains is an owner decision about the fee model, not code.

---

## 2026-11-24 (CI GREEN) — the repo went public, every check executed, and the compiler found my bug

**Branch `arena/15535ed2-skills-exchange` at `3803c39`. Nothing merged, nothing deployed, no real
financial transaction.** This supersedes the three "billing blocked" entries below, which are kept
because they record what was actually true at the time.

### The block cleared the moment the repository became public

Private-repo Actions consume paid minutes, so a failed payment blocked every job. Public repos get free
minutes on standard runners. `visibility: public` → the very next re-run executed: 258 steps in the
Documentation job instead of 0, and every emulator suite started.

### First real CI in this branch's history — three genuine defects, all fixed

**1. Android did not compile.** The first honest Android build failed on my own code:

```
SkillsExchangeRepository.kt:1725:34 Argument type mismatch: actual type is 'Long?', but 'Long' was expected.
SkillsExchangeRepository.kt:1726:41 Argument type mismatch: actual type is 'Long?', but 'Long' was expected.
```

`acceptedLaborUgx`/`acceptedMaterialsUgx` are nullable by design; acceptance passed them into
`PriceSource.price(Long, Long)`. My earlier standalone Kotlin check covered `ServerPricing`,
`PriceSource`, `AcceptedQuoteAmounts` and `FakePriceSource` — **not the repository** — which is exactly
the gap I reported and could not close locally. Null is now a `PriceUnavailable` with an actionable
sentence, never a zero and never a `JobMoney` fallback. Fixed in `3803c39`.

**2. A coverage figure I had left stale.** `TEST_STRATEGY.md` quoted 97.02 %; the tree measured 96.99 %
after the payment-prep tests landed. `report_coverage_transparency --check-docs` reads that paragraph
rather than trusting it. Fixed in `7f1244d`.

**3. (previously) the payment-prep split-brain** — see the entry below. Still fixed, now CI-verified.

### Final state, measured from the runs

| Workflow | Job | Result | Duration |
|---|---|---|---|
| CI | Auth emulator (OTP → real UID) | **pass** | 37 s |
| CI | Backend build and tests | **pass** | 1 m 45 s |
| CI | Backend handler tests (Firestore emulator) | **pass** | 1 m 31 s |
| CI | Documentation checks | **pass** | 1 m 18 s |
| CI | Firestore rules tests (emulator) | **pass** | 48 s |
| CI | SOS dispatch trigger (emulator) | **pass** | 37 s |
| CI | Secret scan | **pass** | 9 s |
| CI | Supply chain (SBOM, licences, hygiene) | **pass** | 18 s |
| Android build | Compile and unit tests | **pass** | — |
| Android build | Release build (R8 + shrink) | **pass** | 3 m 39 s |

Both the `push` and `pull_request` variants pass. Android steps that actually ran: *Compile debug
Kotlin*, *Assemble debug APK (resource linking, manifest merge, dexing)*, *Run JVM unit tests*, *Android
Lint*, *Gate on lint errors*, *Unit-test coverage (JaCoCo)*. So the Kotlin compiles, the APK links and
dexes, R8 shrinks, and 985 Robolectric tests across 116 files pass.

The pinned emulator counts held: handlers 224, rules 206/193, auth 7, SOS 6 — the counts I re-derived
locally were right, and the runs confirm it.

### What this does and does not prove

Proves: the app builds and its unit tests pass; the four emulator suites execute; every documentation,
secret and supply-chain guard passes on a real runner.

Does **not** prove: no instrumented/device test was run (`app/src/androidTest` is the template only),
and no real MoMo collection or payout has ever executed. Production readiness is not claimed.

`GAP-026` remains **IN_PROGRESS** — not because the code is unverified any more, but because acceptance
coverage and payment-prep consistency are the acceptance criteria and the device-level behaviour is
still untested. See `prd.json`.

## 2026-11-24 (CI attempt 3) — the billing block is STILL ACTIVE; payment-prep split-brain found and fixed anyway

**Branch `arena/15535ed2-skills-exchange` at `d1def94`. Nothing merged, nothing deployed, no real
financial transaction.** The owner reported billing as addressed. It is not, from this repository's
point of view.

### The block, measured three times on the current commit

Re-ran the workflows at 07:04:48Z, 07:05:56Z and 07:07:07Z, then pushed `d1def94` and watched the
fresh run at 07:14:43Z. All three attempts plus the new push: **`steps: []`** on every job, with the
identical annotation --

> The job was not started because recent account payments have failed or your spending limit needs to
> be increased. Please check the 'Billing & plans' section in your settings

`d1def94` → run `49233560009` (push) / `49233565517` (PR). Every job `steps=0`. So the repository is
**unverified by CI**, not broken. This is the same blocker as the previous entry; nothing in the repo
changed it and nothing in the repo can.

### What WAS fixed, and it is a real money defect

Payment preparation and payout were reading different fields for the same money:

| Path | Field it trusted |
|---|---|
| `momoCollection` (what the customer is charged) | `job.grandTotal` |
| `escrowRelease` (what the worker is paid, and the ceiling) | `job.customerTotalUgx`, `job.workerNetEarningsUgx` |

A job whose snapshot said 60,000 and whose `grandTotal` said 65,000 would **collect 65,000 and then
refuse to pay out** against a 60,000 ceiling: customer charged, no payout path, no error anywhere. The
collection succeeds and the release simply never happens.

Now `momoCollection` refuses to collect a figure that disagrees with a present snapshot. It does not
recompute anything — the snapshot is the authority and `firestore.rules` keeps it server-owned. Jobs
with no snapshot collect unchanged (documented release fallback; refusing them would strand every
pre-policy job mid-service).

The transaction-level `pinnedFields` list had the same hole: it re-checked only the fields the
collection itself read, so a snapshot rewritten mid-collection was invisible. `customerTotalUgx`,
`workerNetEarningsUgx` and `pricingSnapshotVersion` are now pinned (18 fields).

### The test-double trap, again

The double in `momoCollection.test.mjs` keeps its own copy of the pinned list and I had to extend it
too. Un-extended it would **pass on input production refuses** — green suite, unprotected path. Its own
comment already claimed it mirrored production and was wrong in the same commit that wrote it, so
`check_pinned_fields_parity.mjs` now compares the two lists and fails in either drift direction
(verified by removing the three fields: it went red and named all three).

### Verified locally on this tree

| Check | Result |
|---|---|
| Backend `npm test` | **2387/2387** (was 2383; +4 new) |
| `test:coverage` | **96.99%** lines (floor 90) |
| `test:callables` | 317/317 |
| Documentation job, all steps in order | **251/251** |
| New guards neutralised → tests fail | 3 of 4 red, so they are evidence |
| `check_pinned_fields_parity` both directions | OK (18 fields) |

Pinned counts were reconciled after the new guard moved them — `ci.yml` 2383→2387, `TEST_STRATEGY`
2066→2070 pure-core, guard figures 149→150 in three documents. Each figure was reported by a failing
guard first; none was guessed.

### Still unverified

Android compile, Android unit tests, release/R8 — no SDK and no reachable Gradle/Maven host. All four
emulator suites — `storage.googleapis.com` unreachable, so no emulator can start. The reservation
transaction itself is covered only by the emulator suite, so that specific pinning is **unexecuted**.

`GAP-026` stays **IN_PROGRESS**; its Android half is `VERIFICATION_PENDING`.

## 2026-11-24 (later) — CI FAILURE INVESTIGATION: every current check is billing-blocked; the last real failures were mine and are already fixed

**Branch `arena/15535ed2-skills-exchange` at `eb51ecd`. No workflow file was changed. Nothing merged or
deployed.** This entry exists because "all checks red" was being read as "the code is broken". It is not.

### What the run data actually shows

Every job on the current SHA (`eb51ecd`, runs `49227991411` / `49227990417`) executed **zero steps**:
`"steps": []`, started and completed one second apart. Every one of the ten jobs carries the same
annotation: *"The job was not started because recent account payments have failed or your spending limit
needs to be increased."* So for the current head, **no runner ever started** — the repository is
unverified, not broken. The failure is account-level, and only the owner can clear it.

The last Android jobs that genuinely executed ran at `7da06d0` (2026-12-13T20:25Z). There the toolchain
**worked**: `Install Android SDK` and `Set up Gradle` both succeeded, so `compileSdk = 37`, AGP 9.3.2,
Gradle 9.5.0 and JDK 21 all resolve. Those jobs then failed on exactly two Kotlin errors of mine
(`viewerUid` unresolved in `JobPipelineCard`; a named argument after a trailing lambda). Both were fixed
by `701169d`, which is an ancestor of HEAD — so the last real compile failures are **already repaired**,
and nothing has executed against the fix since.

### Verified locally on this tree (everything here actually ran)

| Check | Result |
|---|---|
| Documentation job, all 251 steps in order | **251/251 pass**, including every `--selftest` |
| Backend `npm ci` / `tsc` / `npm test` | build clean, **2383/2383** |
| Backend `test:coverage` | **97.02%** lines (floor 90%), branches 89.97 (floor 80%) |
| `check_build_freshness` | OK |
| `check_client_server_fee_parity`, `check_prohibited_services_parity` (+selftests) | OK |
| Supply chain: hygiene, SBOM/licences, `npm audit --audit-level=high` (root, functions, rules-test) | OK, 618 components, 0 high/critical |
| Secret scan | clean |
| `check_workflow_structure`, `check_ci_integrity --require-differential` | 3 workflows parse; 370 steps, 0 mismatches |
| New Kotlin (`ServerPricing`, `PriceSource`, `AcceptedQuoteAmounts`, `FakePriceSource`) standalone compile | 0 errors |

Suite pins were re-counted against the real files and are **correct, not stale**: handlers 224 (172 + 10
+ 10 + 8 + 12 + 12), rules 206 / pass 193, auth 7, SOS 6.

One self-inflicted finding: a `firebase-tools@13` install I made with `--no-save` left `fuzzy@0.1.3`
extraneous and unlicensed, which turned the supply-chain check red. Removing the artefact restored it to
green. CI's Supply chain job never installs firebase-tools, so this was local only — recorded because the
red was real and its cause was not the repository.

### Still genuinely unverified, and why

- **Android compile, unit tests, release assemble, R8**: no Android SDK and no reachable Gradle/Maven
  host in this sandbox (`services.gradle.org`, `dl.google.com`, `repo.maven.apache.org` all HTTP 000).
- **All four emulator suites** (handlers, rules/auth, SOS): `firebase-tools` downloads the Firestore
  emulator jar from `storage.googleapis.com`, which is unreachable here. Source-text substitutes were
  deliberately not used.
- **`check_lint_report` plain**: exits 1 without `app/build/reports/lint-results-debug.xml`. CI only runs
  its `--selftest` (exit 0), so this is not a CI failure — an earlier note calling it a failing check was
  wrong and is corrected here.

### What the owner must do, and cannot be done from the repository

Clear the billing block (Settings → Billing, or the account's spending limit), then re-run. Until that
happens every check reports red regardless of the code, and **no claim of CI-green is honest**. The first
thing to read after the re-run is the Android compile job: it is the only one whose content is genuinely
unproven at HEAD.

## 2026-11-24 — PAY-005/GAP-026: the price is committed on the real path; CI is blocked on billing

**Commits `4144db7`, `7da06d0`, `701169df`, `644f55e3` on `arena/15535ed2-skills-exchange`. Nothing
deployed, no rate changed, no commission setting touched, no real financial transaction executed.**

### Shipped

1. **`onJobPricedByQuote`** commits the price when an accepted quote prices a job — the path that
   actually prices most jobs and had no snapshot writer at all.
2. **All 11 snapshot fields are server-owned.** Before this, any signed-in user could write
   `workerNetEarningsUgx` on their own job and `escrowRelease` would pay it verbatim.
3. **`check_snapshot_fields_are_server_owned.mjs`** pins that from both directions.
4. **Android:** the job card shows the worker's labour / 5% / 5% / net, and the customer only the total.
   `JobPostEntity` no longer defaults to a 12.0 surcharge on a 132.0 total.

### Where verification actually stands — read this before anything else

- `701169df`: Documentation checks **GREEN**; Compile/Release failed on two Kotlin errors of mine
  (a named argument after a trailing lambda; `viewerUid` unresolved inside `JobPipelineCard`).
- `644f55e3` fixes both. **No CI job has executed against it.** Every workflow on the last four runs died
  in 2-3 seconds with "recent account payments have failed or your spending limit needs to be increased".

So: the backend and guard work is verified locally and the docs job passed on the immediately preceding
commit, but **the Kotlin is unverified by a compiler** and the Android change is `VERIFICATION_PENDING`.
Nothing in this branch should be described as CI-green at `644f55e3`.

### What is still not true

No real MoMo collection, no real payout, no production document read. `PAY-005`, `INT-006` and
`GAP-026` stay **IN_PROGRESS**. Production readiness is not claimed.

## 2026-11-24 — PAY-005/GAP-026: the price is committed at acceptance; the payout branch it feeds was broken

**Change commit follows on `arena/15535ed2-skills-exchange`. Nothing deployed, no rate changed, no
commission setting touched, no real financial transaction executed.**

### What changed

1. **`pricingSnapshot.ts` (new)** builds the committed price from an agreement's terms. Base is
   `terms.servicePrice` — LABOUR. `materialsCost` and `additionalCharges` are paid in full and never
   charged.
2. **`acceptJobAgreement` writes it** at the moment the agreement binds, so `escrowRelease`'s
   snapshot branch is now reachable for the first time.
3. **`escrowRelease` bounds a snapshot payout by `customerTotalUgx`**, not `escrowAmount`.
4. **Six demo jobs** stopped charging the customer a surcharge.

### The finding worth carrying forward

The snapshot branch had existed for a long time with a correct comment and no writer. Writing the writer
was still not enough: the first end-to-end run **rejected** the payout, because the ceiling was a
client-written `escrowAmount` holding labour only while the worker was owed labour minus deductions plus
materials. 117,000 against an 80,000 "escrow".

Both defects are invisible to a source read. Neither is caught by a unit test of either function alone;
it took driving `acceptJobAgreement` → stored document → `decideEscrowRelease` and looking at the result.

### I made a mess and reverted it

My first pass at the demo data used a ±16-line window around each `platformFee`, which bled across job
boundaries and produced `1.221e+06` (not valid Kotlin) plus two blocks with identical totals. I reverted
the entire file rather than patching over it, then parsed each `JobPostEntity(` block to its closing
parenthesis and verified with an independent second pass: 6 blocks, 0 violations.

### Evidence

- Backend **2383 pass / 0 fail** (2066 pure-core + 317 callable).
- Every new test was **sabotage-checked**: reverting the bound to `escrowAmount` fails the materials
  regression test; reverting the window filter fails the month-boundary test.
- Guard suite **146/148** — same two environmental failures throughout.
- Android suite not run here (no JVM in this sandbox); the seed change is data-only and no test asserts
  the old figures (grepped for every old total).

### Still not true

No real collection, no real payout. The **Android** write path does not yet persist a snapshot; only
`acceptJobAgreement` does, so a job that never binds an agreement still recomputes at release. `PAY-005`,
`INT-006`, `GAP-026` remain **IN_PROGRESS**.

## 2026-11-24 — GAP-026/INT-006: the revenue reader exists, and it took three defects to get right

**Change commit `305843d` on `arena/15535ed2-skills-exchange`. Nothing deployed, no rate changed, no
commission setting touched, no real financial transaction executed.**

### State of the workstream

The worker-deducted model is integrated on the backend (`priceJobQuote`, `momoCollection`,
`escrowRelease`, `feeLedger`) and on Android (`JobMoney`, `SkillsExchangeRepository` writing
`platformFee = 0.0` on both write paths, the customer fee row removed from `QuickRequestDrawer`). What was
still missing was any way to **read** `platform_fees` — one writer, no reader.

`getPlatformRevenueReport` closes that. Gated on `payment.read`, one `YYYY-MM` month, commission and
maintenance reported as separate numbers.

### The three defects execution found

| # | Defect | Found by | Fix |
| --- | --- | --- | --- |
| 1 | `period: 2026` (a number) fell through to the default and returned **this month's** revenue, silently | running the callable with `2026`, not reading it | wrong types refused; only absent/null defaults |
| 2 | a two-sided range needed `recordedAt+recordedAt`, which has no declarable index; `firebase deploy` would have aborted the whole step with HTTP 400 | `check_firestore_indexes` | single lower bound + `orderBy`, upper edge filtered in memory |
| 3 | the callable was unclassified in two guards | `check_admin_audit_written`, `check_capability_enforcement` | explicit `READ_ONLY` and `payment.read` entries, counts re-pinned with reasons |

Defect 2 is the one worth remembering: I declared the single-field index the guard suggested, the guard
then rejected it as automatic-and-undeployable, and the real fix was to change the query rather than the
index file.

### Evidence, and its limits

- Boundary test **proved non-vacuous**: sabotaging the window filter to `return true` makes it fail.
- `truncated` flag: sabotaging it to measure filtered entries did **not** fail the test, because ascending
  order means out-of-window rows never enter a full page. The code comment says that instead of claiming
  otherwise.
- Backend suite **2373 pass / 0 fail**; callables **317**; Android unchanged at 972 in 114 files.
- Guard suite **146/148** — the same two environmental failures throughout (`check_lint_report` needs a
  Gradle lint report this sandbox cannot produce; `verify_restore` needs arguments).

### What is still not true

No real MoMo collection and no real payout have been executed. `escrowRelease`'s snapshot branch is
still unreachable because `priceJobQuote` persists no snapshot. `PAY-005`, `INT-006` and `GAP-026` remain
**IN_PROGRESS**, and production readiness is **not** claimed.

## 2026-11-24 — GAP-026/INT-006: the ledger now records the rate, so a rate change moves money

**Change commit `68f8502` on `arena/15535ed2-skills-exchange`. Nothing deployed, no rate changed, no
commission setting touched, no real financial transaction executed.**

### Read this first: my earlier report on this story was wrong about the cause

I had recorded the blocker as a hardcoded 10% that needed replacing. It was not. The **ledger** refused
every job not priced at exactly 10%, and refused it quietly. Executed against the compiled tree:

```
computeStampedQuote(100000,0,{platformFeeBps:800}) -> platformFee 8000
validateStoredQuote(...)                            -> ok
validateFeeLedger(<correct 8% entry>)               -> {"ok":false,
   "message":"Platform fee is not the quoted 10% of labour."}
recordPlatformFee(...)                              -> console.warn + return
```

`FeeQuote` had no field for REM-099's stamp, so `buildFeeLedger` wrote `legacy-customer-surcharge-v1` on
every entry and `validateFeeLedger` re-derived the fee from the constant. Any job priced at another rate
recorded **no revenue**, with no alert and all tests green. Editing the constant would have moved nothing.

### State now

- `FeeQuote` carries the stamp; `FeeLedgerEntry` records `platformFeeBps`; `validateFeeLedger` checks
  against the rate **the entry records**. Non-legacy version with no rate -> refused; bps must be a safe
  integer 0..10000; pre-stamp entries keep the legacy fallback.
- `recordPlatformFee` writes a durable `admin_audit_reconciliation` marker on rejection
  (`PLATFORM_FEE_REJECTED`, `status: PENDING`). That collection is `allow write: if false`.
- `priceJobQuote` prices a job **on the server** for the first time; ignores a caller-supplied fee and
  refuses non-number amounts before coercion. It writes nothing.
- The jobs **create** rule refuses a forged fee stamp. It had none: `serverOwnedJobFieldsTouched()` diffs
  against `resource.data`, which does not exist on create.

### Numbers

| Suite | Was | Now |
| --- | --- | --- |
| `functions` (node:test) | 2339 | **2351** |
| `functions/test/callables` | 304 | **310** |
| `rules-test` declarations | 203 | **204** |
| `functions` coverage floor | 2035 | **2041** |

All pins in `.github/workflows/ci.yml` and `docs/qa/TEST_STRATEGY.md` were updated to match — that is the
`check_suite_counts` guard working, not a count being fudged to pass.

### CI has now executed what this sandbox could not (run `49137599712`, head `924a87d7`)

**All 11 checks pass.** The two I had recorded as unverified are now verified, by CI rather than here:

- **`Firestore rules tests (emulator)` — pass, 1m15s.** This executes
  `GAP-026: a fee stamp cannot be forged onto a NEW job`, so the create-door fix is proven by a real
  emulator, not by reading the rule. It also ran 195 other rule assertions unchanged.
- **`Compile and unit tests` / `Release build (R8 + shrink)` — pass.** Android compiles with no Kotlin
  changed. This is **not** evidence that `JobMoney.kt` agrees with the new callable; it is evidence that I
  did not break the build.
- **`Backend build and tests` — pass on the second attempt.** The first run failed on
  `report_coverage_transparency.mjs --check-docs`, which I had called green locally. It needs instrumented
  coverage (`npm run test:coverage`) and I had run it against a plain build, so it reported OK while CI
  reported four disagreements. Reproduced and fixed in `924a87d7`; the lesson is in that commit message.

### Next, in order

1. **Android still has not been aligned.** `JobMoney.kt` computes the fee locally at lines 61 and 114 and
   is still what the customer is actually charged until the client calls `priceJobQuote`. Nothing in this
   round makes the client use the server's number, and no Kotlin was changed.
3. **The model is undecided and must stay undecided by me.** Three models exist in writing: the live
   customer surcharge, D-2026-11-19-3's worker-deducted direction, and PAY-005's two distinct 5% charges.
   `commission.ts` records one composite rate and cannot express PAY-005. The rate remains 10%.
4. `resolveFeePolicy` is still off the live path because no approved policy row exists, and no
   `fee_policies` reader or admin callable has been written. Publishing one is the owner's decision.

### Still not ready

Charging under an unapproved policy remains **NOT READY FOR PRODUCTION** (D-2026-11-24-39). This change
makes the next step *safe* — a rate change will record revenue on the first job instead of silently
recording none — but it does not take that step.

## 2026-12-11 — CI verification milestone: the emulator ran, and it found what reading could not

**HEAD of record: `fd1927b6` on `arena/15535ed2-skills-exchange` (PR #222). Nothing deployed, no claims
touched, no migration flag set, no account provisioned or listed.**

### READ FIRST: PR #221 was merged mid-milestone, and it does NOT contain the fix below

The owner merged PR #221 at `2026-12-11T19:32:30Z` (merge commit `2781b046`, a SQUASH). It was merged
while this milestone was still running, and it captured the tree as of `4fdcb70` -- the head that was green
*before* the evaluation-error fix. The consequence is concrete:

```
origin/main:firestore.rules  ->  resource.data.escrowStatus == 'QUOTE_PENDING'   (the throwing form)
arena/.../firestore.rules    ->  resource.data.get('escrowStatus', '') == '...'  (fixed)
```

So **`main` currently carries the rule defect this milestone found and fixed**: a job document without
`escrowStatus` raises instead of comparing, the raise denies, and the deny is invisible to every negative
assertion. It is the same code that produced 63 evaluation errors per suite run.

Everything after `4fdcb70` is **unmerged** on this branch: the fix, its must-succeed regression test, the
guard, the inventory tool, the migration-readiness assessment, and the documentation corrections. The final
tree contains **no scaffolding** -- the seven `TEMPORARY`/`MUTATION TEST` commits were followed by commits
that reverted them, and `git diff 4fdcb70 HEAD` is exactly the 17-file delta above.

**PR #222 was opened at the owner's instruction to land the fix. It is open, `MERGEABLE`/`CLEAN`, with all 21
CI contexts green on `fd1927b6`. Merging is the owner's action, not an agent one.**

**The shape of that PR, measured after the sandbox was rebuilt (do not re-derive this):** the branch is
**21 commits ahead** of `main`, but only the first 8 are in `main` under the squash, so the *file* delta is
**17 files, +882/−33** — the rules fix, its regression test, the guard, the inventory tool and its tests, the
migration-readiness document, and the documentation corrections. `git diff --stat origin/main..HEAD` is the
number to read; `rev-list --count origin/main..HEAD` is misleading here because a squash merge rewrites
identity rather than fast-forwarding.

**RESOLVED: the PR first showed 83 files and `CONFLICTING`.** Both symptoms had one cause. The squash made
this branch and `main` "add" the same lines independently, so merging would be add/add -- git reported 10
conflicting files, all of them files where the branch carries main's content *plus* a correction. Resolving
to the branch side was provably lossless, not assumed: the resulting tree is **byte-identical to `4bf85c1e`**
(`git diff --name-only 4bf85c1e` -> 0 files). The merge commit fixed the displayed diff too, because GitHub
now computes it from the merge base rather than the stale squash point: **83 files -> 17 files**. No rebase,
no force-push.

**One measurement trap, recorded because it cost time:** this clone is **shallow**
(`git rev-parse --is-shallow-repository` → `true`). In a shallow clone `origin/main` appears to have no
history (`git rev-list --parents` reports 0 parents and the log shows one line), which makes the unmerged
count inflate to **589** and makes ancestry look broken. `git fetch --unshallow` fixes it and the real count
appears. This is the same class of error as the earlier "567 reverted commits" scare: the number was an
artefact of clone depth, not of the branch.

The previous entry ends with SEC-010 marked **VERIFICATION_PENDING** because the 174-assertion suite had never
executed anywhere. **It has now executed, and this milestone is the record of what that showed.** The short
version: the suite was green for the wrong reason for several milestones, and the emulator found two defects
that no amount of reading had found.

### What ran, at which commit

| Workflow | Run | Commit | Result |
|---|---|---|---|
| CI (all jobs) | `48868121702` | `887b6ace` | **success** |
| Android build | `48868121749` | `887b6ace` | **success** |
| CI (all jobs) | `48866533445` | `56d9549d` | success |
| Android build | `48866534123` | `56d9549d` | failure → **success on re-run** |

The `56d9549d` Android failure was `Install Android SDK` — infrastructure, with every downstream step skipped
and the Release build in the same run passing. Re-running the job produced success at the same SHA, which is
what distinguishes a transient from a defect. It is recorded rather than smoothed over.

### The rules really did run — measured, not inferred

Un-gating the 13 Storage tests in CI (`48860487842`) forced the job to publish its log, which is readable here
via the `ci-logs-rules` branch where the Actions log blobs are not:

```
# tests 187   # pass 174   # fail 13   # skipped 0
```

**174 Firestore assertions executed and passed**, and among them the seven that are this milestone's
purpose — read straight out of the published log:

```
ok 169 - SEC-010: a verification officer reads KYC; a support officer does not
ok 170 - SEC-010: the legacy administrator still reads KYC (absent adminRoles)
ok 171 - SEC-010: a malformed adminRoles claim is refused, not widened
ok 172 - SEC-010: an unknown role grants nothing
ok 173 - SEC-010: platform_config is writable by super_admin only
ok 174 - SEC-010: the audit trail is readable by every role and writable by none
ok 175 - SEC-010/G: refusal counters are readable by administrators and writable by none
```

That is the claim the earlier entry said had never been executed — including the exact example from the brief,
a support officer denied a national ID a verification officer may read. The environment block in the previous entry — jar host
unreachable, no JDK — was about *this sandbox*, and it was correct about this sandbox. CI has the jar, and the
distinction between "cannot run here" and "cannot run" was the error in the earlier reporting.

### Defect 1: the rules threw on an ordinary document shape

```
evaluation error at L1276:24 for 'update' @ L1276, Property escrowStatus is undefined on object.
```

`jobMoneyPinned()` and `escrowTransitionAllowed()` read `resource.data.escrowStatus`, `.postedByUid`,
`.assignedProviderUid` with a **bare property access**. On a job document without the field this RAISES; it
does not compare as null. A rule that raises denies, so every `assertFails` around the jobs update kept
passing — **63 times per suite run, invisibly**. Fixed with `.get(field, '')`, which changes no decision
(absence never equalled a value; it only threw). After: **0** occurrences, proven in run `48865474301`.

The lesson is about test design, not rules: a negative assertion cannot distinguish "correctly refused" from
"the rule is broken". The defect was finally isolated by an operation that had to SUCCEED. My first diagnostic
did the opposite and proved nothing — recorded in the test's own comment.

### Defect 2: REM-014 is real, and the note was right

Re-measured rather than inherited: 13 Storage upload tests, all `storage/unknown`, uploads refused before any
rule is consulted. **REM-014's two acceptance criteria remain unverified**, and the gate stays. What changed is
that the note now carries this milestone's measurement, and `TEST_STRATEGY.md` no longer implies the static
Storage check is coverage of it.

### Also in this milestone

- `scripts/inventory-admin-claims.cjs` — read-only inventory, refuses to print a count it could not measure
  ("this is not an empty roster"), cross-checked against the real server module for twelve claim shapes.
- `docs/security/SEC_010_MIGRATION_READINESS.md` — the role × data table, the bounded ≤1h revocation window
  that the rules do **not** close, and a five-step deploy order with a gate on each.
- `scripts/check_rules_no_bare_existing_field_reads.mjs` — kills the original defect by name; scoped to the
  two helpers that threw, and says so, rather than claiming the file is clean.
- Backend **2218/2218**, coverage **1933/1933 at 97.21%**, guards **138** (239/240 invocations pass; the one
  skipped needs a JDK).

### Still not done, and it needs the owner

The three findings that block a real migration are unchanged and now documented: administrators have never
been inventoried (no credentials anywhere in reach), the revocation gap means a demoted admin keeps rule-level
access for up to an hour, and **deploying the narrowed rules before role-scoped claims are provisioned turns a
correctly-scoped administrator into one who cannot reach their queue** — a failure that looks like a bug.

## 2026-12-11 — GAP-006 final audit: a false CI claim withdrawn, two live console mismatches fixed

**Nothing pushed, nothing deployed, no claims touched, no migration flag set, no account provisioned.** HEAD of
record is this working tree; the commits that carried the earlier parts of this milestone were lost with the
sandbox and are re-established below.

**The finding that mattered most was about my own reporting.** An earlier revision of
`docs/security/SEC_010_RULES_VERIFICATION.md` §4 said the SEC-010 rules had executed against the real Firestore
emulator in CI (`48781868122`, 58s, 174 assertions). That was false. Fetching the exact commit the run tested
settles it:

```
$ git fetch --depth=1 origin 836b5599 (the run's headSha)
$ git show 836b5599:firestore.rules | grep -c "hasRole|hasAnyRole|canReadKyc"   -> 0
$ git show 836b5599:rules-test/firestore.rules.test.mjs | grep -cE "^test\(" -> 167
$ ... | grep -c "support_officer|read_only_auditor|adminRoles"                  -> 0
```

So the green job tested the **pre-SEC-010 rules**: 75 flat `isAdmin()` gates and a 167-test suite with no role
actors. The counts did not match (167 vs 174) and that was the tell I read past. `SEC-010` is
**VERIFICATION_PENDING**, and the 174-assertion suite has never executed anywhere. §4 now carries the
comparison, the re-verified environment block, and the one command that closes it. Emulator feasibility was
re-tested in this sandbox rather than inherited: `storage.googleapis.com` is unreachable (the emulator jar),
no JDK is installed, and npm's only JDK route (`node-jre`) fetches from `download.oracle.com`, also
unreachable; `firebase-tools` ships no jar.

**Two live defects found by auditing the console against the server, both of the same shape -- a control the
server refuses, offered as if it worked.**

1. `AdminDisputeArbitrationSheet` had **no capability gate at all**. Any administrator reaching the drawer
   got a working decision form for `resolveDispute`, which requires `dispute.decide`. A `support_officer`
   holds `dispute.read` and not `dispute.decide`, so the console invited them to fill in a resolution the
   server refuses.
2. `MainScreen` passed `canReadSafetyIncidents` (`incident.read`) for the SOS **acknowledge** flag, while
   `acknowledgeSos` enforces `incident.investigate`. A `safety_officer` holds the former and not the latter.
   On an emergency desk that is worse than a dead button: the operator believes the raiser has been told and
   nobody is coming. The two names differ by one word, which is why reading the sheet was not enough.

Both fixed; the dispute sheet now takes `dispute.read`/`dispute.decide` with an explanation instead of an
empty queue or a dead button, and acknowledge is gated on the capability the server actually requires. Two
new guards, both wired into CI and both demonstrated failing on the injected defect: `check_admin_sheets_capability_gated.mjs`
(every operator sheet takes a capability it uses) and `check_admin_capability_parity.mjs` (the console's flag
and the server's `requireCapability` must name the same capability, read from both files).

**The refusal monitor was verified end to end, not just as logic.** `check_alert_kinds` had earlier caught
that `REPEATED_REFUSAL` and `REFUSAL_SWEEP_FAILED` were written and never fetched -- the monitor worked, the
document was written, no screen showed it. That is now fixed AND driven: a test calls
`getSmsMessagingOverview` as a `read_only_auditor`, a `support_officer` and a `super_admin` and asserts both
new kinds come back to each, and that an ordinary session is refused. `sms_admin_alerts` stays
`allow read, write: if false`, so the page is server-mediated.

**State in this sandbox, measured not inherited:** backend **2214/2214** (285 callables), pure core
**1929/1929** at 97.21% lines, provisioning **33/33**, guards **130 of 130** green plus **100/100** guard
selftests (a JDK supplied by `jdk4py` lets `check_lint_report` run here). **GAP-006 rules wiring is DONE**:
zero administrative `allow` statements remain on the flat `isAdmin()`, down from 49 across 39 collections. **Android remains UNVERIFIED**:
no SDK, no Gradle distribution (`services.gradle.org` unreachable), no dist cache, and pushing is outside this
milestone's authority, so CI has not seen these Kotlin files either. 28 JVM tests are written and none has
run. `docs/qa/TEST_STRATEGY.md` records that as VERIFICATION_PENDING rather than letting a row of green
backend numbers imply otherwise.

**PRD:** 342 stories, surgically edited -- `SEC-012` DONE with evidence, `SEC-010` and `SEC-011` VERIFICATION_PENDING
with their exact remaining requirements, `GAP-006` IN_PROGRESS because it is. An earlier edit that replaced
`prd.json` with a 185-story generation was reverted and the 342-story file recovered from commit `439c581d`;
that recovery is why the file is now described as recovered rather than regenerated.

## 2026-12-11 — GAP-006 T-01: the inventory found the provisioning path cannot assign roles

**T-01 only. No source change, no provisioning, no claims touched, no flag set, `LEGACY_ADMIN_ROLES` untouched, nothing pushed.**

**The inventory could not be populated, and that is the finding.** Production (`skills-exchange-f9189`) and staging (`skills-exchange-staging-6b2d`) are named in `.firebaserc` and both are unreachable: no service account, no `gcloud`, no `firebase` CLI, no `GOOGLE_APPLICATION_CREDENTIALS`. `.env.example` declares only `MAPS_API_KEY`. **The honest answer is "cannot inventory", not "no administrators exist"**, and `docs/security/ADMIN_ROLE_PROVISIONING.md` records the four categories separately rather than collapsing them: production admins **unknown**; emulator fixtures **known but fabricated** (all seven roles appear somewhere in tests, five at emulator level); documented real accounts **none**; un-inventoriable **all of production and staging**.

**The discovery that matters.** `scripts/grant-admin.js` is a **second** `setCustomUserClaims` writer, and the previous spec said there was only one. Its own header calls it *"the only supported way to provision or revoke the `admin` custom claim"*, and `requirement_file.md:933` (REM-023) agrees. **It writes `admin` and never `adminRoles`.** So the documented provisioning path produces exactly the token shape that `actorFromToken` resolves to all seven roles: following the requirement would restrict nobody. That is now **SEC-011**, blocking for T-04.

**A second defect, found by executing rather than reading.** `actorFromToken` **fails open on a malformed claim**. Reproduced against its real logic: `adminRoles: "support_officer"` → 7 roles; `adminRoles: 5` → 7; `adminRoles: {}` → 7; `adminRoles: [1,2,3]` → 7; only a correct string array gives least privilege. An empty array → 7 is *intended* (pre-migration); the rest are present-but-invalid and should be refused. Now **SEC-012**. Note this survives GAP-006: provisioning the fleet does not fix a parser that grants everything on a typo.

**Five stories minted, none of them silently closed.** SEC-010 (rules still gate on the boolean), SEC-011 (provisioning path), SEC-012 (fail-open parsing), SAFETY-013 (`appeal.decide` unenforced), SAFETY-014 (`recovery.decide` unenforced). PRD is 337 → 342; the only statuses that moved are NOT_STARTED, 62 → 67. Coverage rows for `SEC` (9→12) and `SAFETY` (12→14) were updated because the guard caught the drift, not after the fact.

**The completion-flag design is now six gates, not one hash.** A roster digest proves which document was hashed and nothing about provisioning. Setting the flag now requires: an approved roster read from Firestore and canonically hashed; the actual claims read back from Auth at completion; no unlisted admin and no account still resolving to legacy; refresh-token invalidation recorded; a **second operator** signing the verification (a self-attested migration is the weakness the recovery flow already forbids); and a rehearsed break-glass path. The document states what the flag does and does **not** assert — including that F7, rules-level access, remains open.

**Deliverables.** `docs/security/ADMIN_ROLE_PROVISIONING.md` (roster template, empty by design, six mandatory fields, four preconditions); `tools/admin_inventory.mjs` (read-only, UID-and-claims only, exports a testable classifier, exits 2 rather than implying an empty fleet when credentials are absent); the refined §2.6; and five PRD stories. Guards: **120 pass, 7 environmental** (five need root `yaml`, one needs `functions/lib`, one needs a lint report) — the same seven as before T-01.

## 2026-12-11 — GAP-006 security design review: the role system is built, tested, and inert

**No source change. No story status change. Design only:** `docs/security/GAP_006_AUTHORIZATION_SPEC.md`.

`GAP-006` stays `NOT_STARTED`, and the design review is the reason to be more confident about why. The seven-story sketch from the previous turn had three assumptions that reading the source disproved, and one recommendation that would have been a mistake.

**What is actually true.** `adminRoles.ts` defines 7 roles and 27 capabilities, and `requireCapability` gates 38 callables across 17 capabilities — the guard that pins this passes and is not wrong. But `actorFromToken` resolves a token **without** `adminRoles` to `LEGACY_ADMIN_ROLES`, which is all seven roles. No administrator is provisioned in any real project, so **every one of those 38 capability checks currently answers "yes" to anyone holding the boolean.** The bridge is deliberate and tested; what is missing is anything that finishes the migration or can detect that it is unfinished.

**Findings that changed the plan.**

- **`adminRevoked` is dead code.** It is read at `adminRoles.ts:408` and covered by two unit tests, but *no code path anywhere writes it*, and none could clear it. The comment claiming "an operator can revoke administrative access without needing a deploy" describes a mechanism that does not exist. The previous sketch proposed adopting it for the migration; it must not be used.
- **`decideSafetyAppeal` does not enforce `appeal.decide`.** It checks `incident.investigate`. A `safety_officer` holds `incident.investigate` and *not* `appeal.decide`, so today safety officers can decide appeals that the matrix says only `dispute_investigator` may decide.
- **`recovery.decide` is unenforced, so the dual-approval rule is decorative.** `reviewAccountRecovery` gates on `recovery.review` and only recommends. The matrix intends `safety_officer` to decide and `support_officer` only to open — two different people — but only one capability is ever consulted.
- **The rules-level gap is the one that stops GAP-006 being closed by callable wiring.** `firestore.rules` gates `platform_config`, `admin_audit` and `sensitive_access_ledger` on `isAdmin()`, which reads the boolean, not capabilities. A narrowly provisioned role still has whatever rules-level access the boolean grants. Saying GAP-006 is closed without addressing this would be the same overclaim this programme exists to prevent.
- **`platform_config` is client-writable by any admin** (`firestore.rules:729`), so a completion flag stored there could be set by an admin from a client. The flag needs its own collection with `allow write: if false`.

**A correction I made to my own work.** The first draft of the spec said `retention.manage` was "granted to no role". Checking the matrix rather than trusting the summary: `super_admin` is declared as `ADMIN_CAPABILITIES`, the whole set, so nothing is ungranted. Six are super-admin-only and five carry a documented reason; `retention.manage` is the one without, which is a much narrower finding than the one I first wrote. The claim is corrected in the document and the correction is kept visible rather than quietly overwritten.

**Deliverable.** Twelve small stories (T-01…T-12), each with exact files, backend/emulator/Android/security test layers, acceptance and rollback; a migration design whose completion flag stores a roster digest and refuses on any count mismatch; refusal auditing that reuses the existing hash-chained ledger and keeps the denial thrown when the audit write fails; and tri-state handling on Android so "offline" is no longer indistinguishable from "not an operator". Nine items require explicit approval before any source change, including the roster itself, which is an owner decision.

## 2026-11-24 — The Android build passes on a real runner, and it earned it

**Result: [run 48778454236](https://github.com/oloyaisaac/skills-exchange/actions/runs/48778454236), `success`, 7m, on `2ae72cf`.** A debug APK is built and uploaded (28 MB), a release build is R8-shrunk and uploaded, 928 JVM unit tests across 72 classes pass, lint passes, coverage meets its floor. Full step table and what it does and does not prove: `docs/verification/ANDROID_BUILD_BLOCKED.md`.

It failed three times first, and the failures are the substance of this entry rather than an embarrassment to be omitted. All three were real and none was visible to any check that existed:

1. **Malformed resources.** A scripted edit inserted strings after `app_loading`'s opening tag instead of its closing tag. The XML remained well-formed, so every structural check passed; AAPT2 emitted no id for `common_close`/`common_refresh` and five sheets failed with `Unresolved reference`. Fixed in both locales, and `check_string_resources.mjs` now counts opening against closing tags per line — demonstrated to fail on the exact reproduced corruption.
2. **Three compile errors nothing had ever compiled.** `loadDisputesQueue()` called without its new required `purposeRef`; `AdminArbHeaderRow` genuinely missing `@Composable`; `stringResource()` called inside `scope.launch {}`. The first is now refreshed with the purpose the queue was opened under, kept in `lastDisputePurpose`, because a placeholder purpose would write a false row to the sensitive-read ledger.
3. **Two tests that were wrong, not the code.** One asserted `normalize("suspend\u001b[31m now") == "suspend now"`; the server's own `sanitizeReason` yields `"suspend [31m now"` because U+001B is Cc, which collapses to a space, not Cf, which is deleted. Verified by running the real function. The other asserted a wrongly-typed field was refused but omitted a now-required field, so it passed for the wrong reason.

**The lesson worth keeping:** the local harness asserted the correct escape behaviour while the JUnit copy asserted the prettier wrong one, and only a real runner compared them. A test that has never executed is not evidence.

**Areas A and B:** compile, package and JVM-test verification is now PASSED. They remain NOT complete on one narrow, external point — **no physical device has run them**. That is recorded as the open blocker rather than assumed away.

## 2026-11-24 — Worker activation audit closed; the Android pipeline found to be working

**Task 1 — the audit defect, fixed.** `setWorkerActivationStatus` recorded `reason: data?.reason` and the
client contract declared no such field, so `payload()` dropped the operator's explanation and every
`WORKER_ACTIVATE` / `WORKER_SUSPEND` row was written without a reason. The rule now lives in
`ACTIONS_REQUIRING_REASON` + `sanitizeReason` + `buildAdminAuditRecord` in `functions/src/admin.ts`, which
is the funnel every administrative decision passes through, and is enforced again in the callable before
any write. `resolveDispute`, the other writer of `WORKER_SUSPEND`, sanitises its dispute-derived reason so
arbitration-time suspensions cannot fail their own audit.

**The deeper half of the defect: the control did not exist.** `AdminVerificationQueueSheet` had Approve,
Changes and Reject for KYC and **no suspend or activate control at all**, so a correct backend was
unreachable from any screen. Buttons and a required reason field are now there, wired through a ViewModel
method that previously had no call site.

**Task 2 — the Android pipeline is real, and it works.** `.github/workflows/android.yml` ran to
`success` in 5m 38s on this branch at `8f92c411`
([run 48755885937](https://github.com/oloyaisaac/skills-exchange/actions/runs/48755885937)): JDK 21, SDK
install from `dl.google.com`, Gradle 9.5.0 wrapper, `:app:compileDebugKotlin`, `:app:testDebugUnitTest`,
lint and JaCoCo. That run's tree is **byte-identical** to this branch's base commit `16640b8`
(`git rev-parse` both trees → `e1262289`), so the environment, dependency resolution and compiler are
proven on the starting code.

`compileDebugKotlin` stops before AAPT2, the manifest merge and dexing, so a green compile was never a
green build. `:app:assembleDebug` and an AAPT/manifest error annotator were added, with the APK uploaded.

**What has NOT happened, and is not claimed.** No run of the current commits (`ebd98f7`, `82dcc57`,
`7682355`, `18675dc`) — they are unpushed. **Areas A and B stay VERIFICATION_PENDING.** No APK, no device
run. The Kotlin that could be compiled locally was: `ActivationReasonLogic.kt` compiles and its assertions
execute (20/20), the added UI block type-checks in isolation, and the error profile of the edited sheet is
identical before and after the change.

**Also fixed:** `doorstepPin.test.mjs` asserted a SHA-256 digest does not contain `"4829"`; measured over
200,000 hashes it does 0.098% of the time, so the suite failed about once in 1,020 runs for no defect. It
was observed failing once, right after an unrelated change. And the resource tree was 10 bytes from its
limit — deduplicating single-use `Refresh`/`Close`/loading strings recovered ~1.9 KB without changing any
user-facing wording, and fixed an untranslated Swahili string.

**Measured:** backend **2052/2052** (203 callables), `tsc` clean, guards **126/127** (`check_lint_report`,
environmental and unchanged), rules 167, Kotlin + contract assertions **67/67**.

**Next unfinished PRD story:** the P0 gaps, of which `GAP-006` (role-based operator authorization
replacing the claim boolean) is the largest self-contained engineering item, and `GAP-001` (a real
deployment) is the one that needs a decision and credentials rather than code.

## 2026-11-24 — verification round: Kotlin compiled, one shipped bug found and fixed

Feature freeze honoured: **no new feature work**, Areas E and D not started. Both feature commits are
preserved unamended — `ebd98f7` (Area A) and `82dcc57` (Area B). **Nothing pushed**, no PR opened, no
deploy, no live Firestore change, no real SMS, no payment.

**The build question, answered with evidence rather than assumption.** A JDK was obtained
(`jdk4py` → Temurin 25.0.5.1 on PyPI) and the Kotlin compiler matching `libs.versions.toml`
(`kotlin-compiler@2.2.10` on npm). The full Android build remains **IMPOSSIBLE HERE**, and this is now
proven rather than suspected: every Android-relevant host (`dl.google.com`, `maven.google.com`,
`repo1.maven.org`, `repo.maven.apache.org`, `plugins.gradle.org`, `services.gradle.org`, `jitpack.io`,
`storage.googleapis.com`) fails `SSL_ERROR_SYSCALL`, the network is allowlisted to
github/npm/PyPI, no `android.jar` or `.aar` exists anywhere on disk, PyPI's Chaquopy stubs predate
Compose, and the JDK obtained is JRE-only (no `javac`). AGP, the SDK and androidx are simply not
obtainable. **Android verification stays BLOCKED** — the reasoning, every avenue tried, and the
reproducible CI path are in `docs/verification/ANDROID_BUILD_BLOCKED.md`.

**What was compiled and executed instead** — `verification/kotlin-check/`, reproducible from a clean
checkout with one script:

| Evidence | Result |
| --- | --- |
| Kotlin 2.2.10 compiles the two logic files | clean |
| Logic assertions **executed** against the real functions | **27/27 pass** |
| The three new Compose sheets type-check against API stubs | clean (zero sheet-attributable errors) |
| `CallableContracts.kt` compiles and its validator **executes** | **29/29 pass** |
| `R` stub regenerated from `strings.xml` on every run | 911 keys resolve |

This is real evidence and it is **not** an Android build. AAPT2, the manifest merge, D8/R8 and the
Compose compiler plugin never run. It does not make Areas A and B complete.

**One shipped bug found, and it was not in the new code.** `getDisputesQueue` requires `purposeRef`
server-side — it refuses with `NO_PURPOSE` and writes a DENIED line to the hash-chained sensitive-read
ledger, because the queue returns both parties' statements and evidence. The client contract declared
only `status`, so `payload()` threw the purpose away and the server refused **every** call. The admin
dispute-arbitration screen was unreachable in the shipped app, and the failure looked like an empty
queue. Fixed end to end: contract declares the field, `FirebaseService`/repository/ViewModel thread it
through, the sheet now asks for a reason before it will load, and the ViewModel surfaces a failure
instead of showing zero rows. Guarded by a new check, `check_contract_field_parity.mjs`, with a
`--selftest` and a demonstrated failure when the field is removed again.

**A guard that did not exist.** Nothing compared the client's declared contract fields against the
fields the server actually reads. `check_contracts_are_called` checks the *call* direction; this is the
*shape* direction, and it is where the bug above lived. The new guard checks both directions across
79 callables, reports 15 that forward their payload as unchecked rather than passing them, and keeps
three documented disagreements in an allow-list that **fails if it goes stale**. The third of those is
a known, unfixed gap: `setWorkerActivationStatus` writes `data?.reason` into the admin audit but the
contract does not declare it, so those audit lines record `undefined`. It is outside Areas A and B, so
it is recorded in `REMAINING_TASKS.md` rather than fixed under the freeze.

**Measured, not estimated:** backend **2032/2032** (183 callables), `tsc` clean, guards **125/126**
(the failure is `check_lint_report`, which needs a Gradle-produced lint report — unchanged and
environmental), Firestore rules tests **167** (one added for `support_impersonation_reports`, which
had no executed denial test), Kotlin+contract assertions **56/56**, asset tree at the 1024 KB limit
with 10 bytes of headroom.

**Not claimed.** No device test, no APK, no emulator run, no JUnit run (JUnit is not obtainable here;
the assertions are a `main()`, labelled as literal assertions). Areas A and B remain
VERIFICATION_PENDING with Android verification BLOCKED.

## 2026-12-11 — Task 43 and Task 44: two features built and unreachable

Working tree holds REM-146, REM-147 and the audit document. **Nothing committed or pushed**; no deploy, no
live Firestore change, no real SMS, no payment. Kotlin is **static-only** — no JDK or SDK here.

**Where the tree stands.** Branch `arena/15535ed2-skills-exchange` off `3a40682`. `prd.json` is **329
stories** (was 305) and agrees row for row with `TASKS.md`, enforced by `check_story_status`.

| id | what it was |
|---|---|
| REM-146 | The bug-report backend was complete — builder, callable, triage queue, 48-hour escalation, secret redaction, allowlisted diagnostics — and **nothing in the app called it**. `grep -n bugReport app/src/main/java` returned three matches, all in the contract and the service wrapper. A person with a broken app still had no path and wrote a one-star review, which is precisely the outcome REM-116 was built to prevent. |
| REM-147 | The drawer was one flat list with an operator console between *Job history* and *Data backup*, and **Suggest an Improvement did not exist**. An idea had to be filed as a defect — into a queue with a 48-hour SLA that a suggestion can never meet. |

**What is now reachable.** `BugReportSheet.kt` and `ImprovementSuggestionSheet.kt`, both hosted by
`MainScreen.kt` and both behind drawer entries under a Help & Support section; Operator Tools is its own
group below the person's own records, and **no entry was removed**. A suggestion is a separate collection
with its own statuses and **no triage SLA** — the reasoning is D-2026-12-11-a in `DECISIONS.md`.

**What is deliberately not claimed.** The UI is reviewed, not compiled. `check_lint_report` fails exactly
as it did before this round, because it needs `./gradlew :app:lintDebug` and there is no JDK. The
screenshot upload Task 43 asks for is **not built** (REM-135); the sheet collects text and diagnostics only.

**Guards that fired, all correctly:** `check_contracts_are_called` refused `submitSuggestion` as
registered-but-uncalled (the defect class this round is about, on the new code);
`check_firestore_indexes` refused the new query until the composite index was declared; `check_ui_copy`
refused the drawer strings until translated, and then refused two **character counters** — it cannot tell a
digit from a sentence, and a guard that guessed would eventually guess wrong.

**Measured, not estimated:** functions **1722/1722**, guards **121/122** (the one failure is
`check_lint_report`, unchanged and environmental), `prd.json` **329**, traceability `REM` count 122 → 146, contracts 63 registered / 57 invoked,
indexes 17 needed / 17 declared.

**Next task.** REM-144 — a dispute carries a Firestore id and no human-readable reference, which is
confirmed by an empty grep of `disputeWorkflow.ts`. It is self-contained, needs no external decision, and
it is the case type most likely to be quoted on a phone call.

## 2026-11-24 — master systems audit, rounds 1–2 (uncommitted)

Working tree holds INT-012 plus REM-109 … REM-121. **Nothing committed or pushed**; no deploy, no live
Firestore change, no real SMS or payment.

Thirteen defects found and fixed, eleven of them in code that the test suite already reported green:

| id | severity | what it was |
|---|---|---|
| REM-109 | P0 | dispatch, acceptance and decline all gated on the LOCAL job spelling; the app writes the Firestore one. Dispatch never fired for any real job, and accept/decline of a real dispatch were refused. Three modules held three copies of the same two strings. |
| REM-110 | medium | `EXPIRED` was written to Firestore as `CANCELLED`, so an expiry and a withdrawal were indistinguishable. |
| REM-111 | high | escrow could be released while the job was `IN_PROGRESS` — by the JOB OWNER. The client was already stricter; the server was the weak half. |
| REM-112 | high | `fullName`/`phoneNumber` stayed client-writable after verification, and `worker_kyc` stores no legal name, so the profile field was the only record of a verified identity. Delete-and-recreate was a second door. |
| REM-113 | medium | no feature flags and no maintenance mode existed at all; the only switch was a compile-time constant. |
| REM-114 | high | no immutable job history — every transition overwrote the evidence of the previous one, so a dispute asking "did the worker arrive before the resident cancelled?" had nothing to read. |
| REM-115 | high | (a) Google sign-in was OFF in every clean build, because the client id came only from env/property/`.env`; (b) phone+OTP is the only credential and there was no account-recovery path, so a lost SIM was a permanent lockout. |
| REM-116 | medium | no bug-reporting path, so every platform defect became a one-star review. |
| REM-117 | medium | no quotations→revisions→invoice path and no monthly earnings statement. |
| REM-118 | critical | (a) a job's status changed on one phone and nowhere else: `transitionJobStatus` wrote Room and never mirrored, so the other party never saw the move and `onJobChanged` never recorded it. (b) No worker could ever be paid: rules Case 2/3 compared `request.auth.uid` to `assignedProviderId`, a catalogue id, so IN_PROGRESS and COMPLETED were unreachable — and the release path needs a finished job. |
| REM-119 | high | an appeal that succeeded handed the dispute back to the administrator it had just overruled: the overturn cleared `decision` but left `assignedAdministrator` set, so the overruled administrator was immediately eligible to decide again. |
| REM-120 | critical | the tested dispute core governed OPENING a dispute and nothing else. `resolveDispute` validated three strings and wrote the document: a closed dispute could be re-resolved (and the record showed only the last word), no evidence or reason was required for a decision against a party, and the recusal list was ignored. |
| REM-121 | high | no appeal callable existed, so the appeal the rules describe was reachable only from a module nothing called — and `ESCALATED` could only be reached by an administrator escalating against themselves. |
| REM-122 | critical | two rules helpers (`changesIdentityField`, `isVerifiedIdentity`) were declared inside `match /worker_kyc` and called from the `users` rules, so the file compiled but every write they guarded was denied with `Function not found error` — including ordinary profile edits and account creation, i.e. the app was unusable. No guard in the repository knew what a rules scope is. |

Evidence: `functions` **1715/1715**, rules **149** (CI-pinned), battery **122/123** — the one failure is
`check_lint_report`, which needs a JDK this environment does not have; guards **126**. Every story above records
its probes in `prd.json`: each property was broken on purpose, watched to fail, and restored.

The rules suite is CI-only (no JVM here). REM-122 was found BY CI, after the first push: the guard for it was
written afterwards, and reverting the fix makes that guard print the same four call sites the emulator printed.

Coverage: 14 new stories, **305 stories** in `prd.json` (DONE 217), all registered row-for-row in `TASKS.md` and
`docs/traceability.md`.

Four owner decisions are recorded in `docs/SKILLS_EXCHANGE_REMAINING_WORK.md` §6 — the `exportMyData`
conflict with the no-download directive is the one that matters most.

**What the round did not do:** nothing was deployed, no rules were published, no emulator or device ran,
no MTN sandbox call was made. `RESULT: not production ready.` The blockers in the table at the top of
`REMAINING_TASKS.md` are unchanged.

## 2026-11-24 (MSG-028..036) - launch work, and the final production readiness review

The production-readiness investigation found the code complete and the deployment absent. This round fixed
the four defects it named, all of the now-familiar shape: present, tested, and unable to do its job.

**MSG-028 - `UGATEXT_SENDER_ID` had no configuration channel.** Not a secret, not a parameter, and not
written by any workflow, so `process.env.UGATEXT_SENDER_ID` was `""` on every CI deploy. Now a
`defineString` with a validation regex and **no default** -- a default would let an unconfigured deploy
look healthy and send under a sender nobody approved. `deploy.yml` writes it into `functions/.env` and
**fails the step** when absent. `messaging/configuration.ts` separates "not configured" (a state) from
"declared `SMS_PROVIDER_EXPECTED=ugatext` and cannot send" (a fault), and the three sweeps that used to
`console.info` and return now write a durable `sms_admin_alerts` document. `loadUgaTextConfig` now applies
the same regex, so four places agree instead of drifting.

**MSG-029 - the legacy fallback bypassed every accounting path.** Africa's Talking is now a first-class
`SmsProvider` (`messaging/legacyProvider.ts`) and both legs of `sendSmsAlert` go through `sendOne`, so a
fallback send has a `sms_messages` row, a cost row, a provider index entry and dedupe. `status()` and
`balance()` return `undefined` rather than inventing evidence.

**MSG-030 - the Deploy workflow reported `success` while deploying nothing.** Job name computed from the
credential check; a `preflight` job inspects every input and prints presence/shape only; the job publishes
a `deployed` output.

**MSG-031/032/033 - three smaller closures.** OTP collections are explicitly server-only with three
executed assertions (they had been protected by default-deny alone, untested); a missing or disabled Verify
Service is classified `AUTH` rather than reported to the user as their own mistake; and
`scripts/check_deploy_configuration.mjs` asserts the whole deploy contract, with a selftest that proves it
refuses each broken half.

**MSG-034/035 - the Final Production Readiness Review, and what executing the paths found.**
A review that only reads code would have passed both. MSG-034: routing SOS through `sendOne` put
emergency traffic behind a copy guard that *refuses* rather than trims, so a district named
"Plot 5 Kampala" or a long district name could stop an emergency alert. Fixed by clipping the SOS
body to one segment and by exactly one sanctioned waiver, whose two volume rules are constants and
whose person-protecting rules are never waived. MSG-035: the configuration-fault reporter ran
unguarded at the top of three scheduled jobs, so a Firestore failure would abort the wallet monitor.

**MSG-036 - WITHDRAWN before merge, and that is the most instructive result of the round.**
A pre-flight replay guard was written to stop a retried alert double-billing on the legacy leg (no
provider-side idempotency, `alertIdempotencyKey` bucketed by minute). It was unit-tested, every local
suite was green, and CI rejected it: `alertIdempotencyKey` is `alert_{purpose}_{msisdn}_{minute}`, a
time-bucket key rather than a message identity, so the guard matched a *different* earlier alert in the
same bucket, returned `ok: true`, and made `sendSmsAlert` report **SENT with delivered > 0 for an alert
whose provider call had failed**. The SOS emulator suite -- which had been green before the round --
caught it. Reverted; the four unit tests replaced with a record of why the approach cannot work; the
residual double-bill added to the PRD as an open item, bounded by MSG-023's TIMEOUT/NETWORK
no-fallback rule. A correct fix needs a per-send identity in the message document.

**FINDING SEC-1 - a payout bypass in `firestore.rules`, present before this round.**
`decideCashoutDestination` refuses a withdrawal unless `phoneVerified` is true and refuses one inside
the cool-off after `momoNumberUpdatedAt`, and *both fields were owner-writable*: they were in neither
privileged-field helper. A signed-in user could verify themselves, point the payout at any number and
withdraw immediately. Added to both helpers (create and update); the server writes them through the
Admin SDK and bypasses rules, so nothing legitimate breaks. Four executed rules tests added, including
one that pins the ordinary profile fields as still allowed. Proven by reading the rules, not by
running them -- the emulator needs Java, which this sandbox does not have. **CI must be green on this
before the rules are deployed.**

**Evidence:** 1358/1358 backend unit (1273 pure-core + 85 callables), 132 rules assertions declared /
132 executed (142 counting the 10 gated Storage cases; CI only -- no Java here), guards 88/89 (Gradle
only), A-gate **97.65 / 90.51 / 97.54**, D **74.07 %**, compiled tree 7,708 of 21,371 (36.1 %).
`check_suite_counts`, `check_audit_numbers`, `check_document_map`, `check_guard_wiring`,
`check_rules_field_parity` and `report_coverage_transparency --check-docs` all pass; 69/69 selftests.

**Still NOT DEPLOYED.** No credential exists, nothing is deployed, and evidence levels 3-6 (authenticate,
provider accepts, delivered to a handset, OTP verified end to end) remain **not tested**. The four account
actions in `docs/qa/PRODUCTION_READINESS_INVESTIGATION.md` §12 are unchanged and remain the gate:
`FIREBASE_SERVICE_ACCOUNT`, the two Secret Manager credentials, the funded wallet, the approved sender ID.

## 2026-11-24 (MSG-007) - the SMS deep link could not be opened, by construction

Following a job alert end to end found that **no SMS link could ever have resolved**. The reference is a
truncated one-way HMAC, and `resolveOpportunityLink` required a `jobId` the link never carries — so the
endpoint could only answer "not found", for real links as well as forged ones. Nothing in the app
registered `/j/` either.

Fixed without putting a job id in the URL: the sender writes `opportunity_refs/{reference}` when it
issues a link, the resolver reads it and re-derives the HMAC, and the client gained an `ACTION_VIEW`
intent filter plus a parser. Three distinct refusals replace one "not found". The index also makes
revocation possible on job close.

**Evidence:** pure-core **1198/1198**, callables **85/85**, rules **135** declared, guards 83/84 (Gradle
only). The Kotlin half is **unverified locally** — no JDK — so CI's `Compile and unit tests` is its first
real evidence; do not treat it as done until that is green.

**Sixth face of the same defect.** MSG-002→004: *documented, never called*. MSG-005: *called, effect
never written*. MSG-007: *called, and the input it needs is not the input it is given*. All three are
invisible to a diff and to a green suite, and all three surface the moment somebody follows the feature
from the user's side instead of the code's.

## 2026-11-24 (MSG-005) - the delivery monitor was structurally blind

`getSmsMessagingOverview` reports `todayDelivered` / `todayFailed` from `sms_cost_daily/{day}`, and
nothing ever wrote those fields after send time. `applyDeliveryObservation` advanced `sms_messages/{id}`
and never touched the ledger — so a message could be delivered and the dashboard would say **zero
delivered**, permanently.

`service.ts` was the only module without tests, which is exactly why a write that never happened went
unnoticed. It now has 15, and two of them fail if the ledger fix is removed (verified by reverting it).

**Evidence:** pure-core **1173/1173**, callables **85/85**, A-gate **96.98 / 90.35 / 97.24**. The gate
drop from 98.24 is real: `index.ts` gained ~110 lines of OTP and funnel code that pure tests do not
reach. It clears the 90 floor and is now reported honestly rather than left at the stale higher number.

**The pattern has a fifth face.** MSG-002→004 were "implemented, documented, never called". This one is
"called, and the effect never written". Both are invisible to a diff and to a passing test suite, and
both are found by asking a different question: not "does this work?" but **"what is the observable
evidence that it worked, and is anything actually producing it?"**

## 2026-11-24 (MSG-004) - two features that existed as modules nothing imported

Auditing "what does the documentation claim that no code path does?" found the largest remaining item
of the whole migration, and it is the one the brief was written to prevent.

**UgaText OTP was never wired in.** `messaging/otpProvider.ts` implemented the entire Verify flow and the
migration report said "switching is one environment variable". `sendOtp`/`verifyOtp` had never imported
the module. Both now branch, and the challenge records which provider issued it so a mid-flight flag
change cannot invalidate a code the user is holding.

**The SMS provider could not be constructed.** `ugatextProviderFromSecrets` read the sender id through a
secret helper whose fallback made it read `process.env` by accident — a working expression that reads as
a hardcoded empty string. Fixed, with a constructibility test.

**Evidence:** pure-core **1158/1158**, callables **85/85**, guards 84/85 (Gradle only), A-gate
**98.24 / 90.27 / 98.51**, compiled tree 7,708 of 21,371 (36.1 %).

**Pattern across MSG-002 → MSG-004:** all four defects were *the same defect* — a feature whose
implementation exists, whose documentation describes it as done, and whose call site was never connected.
Reading diffs does not find these. Grepping for "what exports does nothing import" does.

## 2026-11-24 (MSG-002) - the three gaps are closed, and one of them was a defect

Auditing my own MSG-001 commit for dangling features found three things it referenced and nothing
implemented. One was worse than a gap.

**The defect.** `sendJobAlertFallbackSms` branched only on `suppress || push_only`, so a `push_then_sms`
decision fell through and **sent the SMS immediately** — push and SMS at once, the exact behaviour
"push first, SMS as fallback" exists to prevent. The policy was right; the caller ignored half of it.

**Closed:**
- `messaging/queue.ts` + `sendPendingSms` — `push_then_sms` writes `sms_pending/{...}`; a one-minute sweep
  re-decides. Acknowledgement is read from `declinedUids`, never assumed from a delivered push. `expire`
  kept distinct from `drop`.
- `messaging/optOut.ts` + `ugatextInbound` — `canContact` had read `sms_suppressions` since MSG-001 and
  nothing wrote to it, which is worse than no list: it looks like a control in review and is an empty
  table in production. Now a separate signed endpoint classifies STOP/START, writes the row and appends
  to `consent_ledger`. A marketing opt-out does not block a requested OTP.
- `messaging/opportunityLinks.ts` + `resolveOpportunityLink` — `/j/{ref}` had no resolver. Day-scoped
  HMAC over (job, worker, day), shared by sender and resolver, separate from the webhook secret. A
  forwarded SMS does not open the job.

**Evidence:** tsc 0; pure-core **1132/1132**; callables **85/85**; rules **133 declared / 123 executed**;
guards **84/85** (`check_lint_report` needs Gradle). 37 more tests executed.

**Two guards caught real staleness**, both legitimate: the line-pinned audit test shifted by exactly +8
lines (the new import block; verified nothing else moved) and five documents quoted compiled-line figures
the +355 lines invalidated. Both fixed, `--check-docs` green.

**Lesson recorded:** after MSG-001 I wrote "the fallback is tested but not scheduled". That was true and
still hid a bug — the untested part was the *caller*, not the policy. Auditing "what does this feature
reference that nothing implements" found it in minutes; reading the diff would not have.

## 2026-11-24 (MSG-001) - UgaText migration and offline-worker alerts: READY FOR SANDBOX TESTING

Africa's Talking is replaced behind a provider seam and job alerts gain an SMS fallback for workers not
using the app. **Committed and pushed as `9a01524` + `ea4e6ee`; both workflows green.** Not deployed, no
live SMS sent, no real OTP delivered.

**CI verified:** run `47872808404` — all 8 jobs success, including `Firestore rules tests (emulator)`,
which is the only place the 10 new rules tests actually execute (132 declared / 122 executed), and
`Auth emulator (OTP -> real UID)`. Android run `47872808372` success.

**One CI-only failure was found and fixed (`ea4e6ee`).** `report_coverage_transparency --check-docs`
compares quoted coverage figures against a live count, so the +540 lines added to `lib/index.js`
invalidated five documents at once (6,038 → 7,669 of 16,036 → 20,888; 37.7 % → 36.1 %; the absolute has since moved with further edits). The guard passed
locally because it only fails with the built artifact present — reproduced with `--check-docs` in
`functions/`. Lesson: a guard passing in the sweep is not evidence when its CI invocation passes an
extra flag.

**Verified from the live provider, not from examples.** `GET /api/v1/openapi.json` (OpenAPI 3.0.3),
`/api/v1/health`, and `docs.ugatext.com` were read on 2026-11-24. Auth is `Client-ID`/`Client-Secret`
headers; `Idempotency-Key` is cached 24 h; `200` means queued, not delivered; sandbox number
`+256700000000` costs nothing; rate limit 600 req/min; OTP exists (`/verify/start` + `/verify/check`) with
its own limits (60 s cooldown, 5/hr/phone, 30/min/IP). `curl` cannot reach the host from this sandbox
(HTTP 000) — `fetch_page` is the only route.

**Built** (all pure except `service.ts`): `smsProvider.ts` (error taxonomy + monotonic status),
`ugatextProvider.ts`, `webhookSignature.ts`, `deliveryTracking.ts`, `notificationPolicy.ts`,
`batching.ts`, `otpProvider.ts`, `service.ts`; wired into `index.ts` as `ugatextWebhook`,
`sweepSmsStatus`, `getSmsMessagingOverview`, and `sendJobAlertFallbackSms` inside the existing
`notifyCandidates` seam.

**A real cost defect found:** truncation used `…` (U+2026), which is not in GSM 03.38 — one ellipsis
flips the message to UCS-2, cutting the budget from 160 to 70 characters and **doubling the price**.
Now ASCII `...`, with a regression test asserting GSM-7 and one segment.

**Evidence:** tsc 0; pure-core **1095/1095** (was 1034); callables **85/85**; rules **132 declared / 122
executed** (was 122/112, 10 new); guards **84/85** (`check_lint_report` needs a Gradle artifact — the one
pre-existing environmental failure); 146 new backend tests, all executed. Pinned CI counts and
`docs/qa/TEST_STRATEGY.md` updated; one composite index added and verified by
`check_firestore_indexes.mjs`.

**Security:** `grep -rni ugatext app/` → nothing; `client_secret|sk_live|sk_test|whsec_` under
`app/src/main/` → nothing; 3 secrets in Secret Manager only; 7 new collections `allow read, write: if
false`, each proven by an executed emulator rules test; no unrestricted SMS callable exists.

**Deliberately not done:** Africa's Talking code left in place and unmodified (rollback path); UgaText
OTP ships behind `UGATEXT_OTP_ENABLED` returning `null` → stay on the current path, never "fail
registration"; `POST /sms/bulk` not used (one idempotency key cannot cover 5,000 recipients).

**Classification: READY FOR SANDBOX TESTING — NOT READY FOR PRODUCTION.** Blockers are all account-level:
no issued credential, unfunded wallet, unapproved sender ID, unconfirmed OTP permission, and no send
observed end to end. Also outstanding: the 90-second SMS fallback delay is implemented and tested but not
yet scheduled as a Cloud Task; the provider's STOP webhook is not yet ingested into `sms_suppressions`.

## 2026-11-24 (GAP-005, fourth correction round) - REVIEW FINDINGS FIXED

The independent review rejected the third round and named three defects plus a flaky test. All four are
addressed. Still `VERIFICATION_PENDING`: nothing committed, pushed or deployed, and no emulator or CI run.

- **Dedup was millisecond-scoped.** Measured 46/300 duplicates on an immediate retry; identity is now the
  logical operation (operation + entity + actor + intended transition), so retries collapse and different
  decisions do not. Creation is an atomic create-or-get. Re-measured: 0/300.
- **A failed completion could erase another administrator's completion.** The status change and its audit
  row now commit in one transaction, so there is no revert. This also exposed that the fake applied
  transactional writes one at a time -- it now rolls back, which is what makes the atomicity testable.
- **A created document was left behind as a phantom.** Compensation now deletes it under a
  `lastUpdateTime` precondition, and the fake reports `updateTime === undefined` for missing documents so
  the create branch is actually reachable in tests.
- **Mutation-tested:** each finding's regression test was shown to fail when its protection is removed.
- **Evidence:** tsc 0; build 0; backend **1016/1016** (949 core + 67 callables, was 1004/55); 12 full-suite
  runs with 0 failures; R2 alone 40x with 0 failures; guards 74/75 (`check_lint_report` needs Gradle).
- **Not done:** no emulator (no Firebase CLI, no JDK), no rules execution, no CI, no deployment. The fake
  models `lastUpdateTime`, `writeTime` and transaction atomicity; that makes the tests meaningful but does
  not prove Firestore's real behaviour under concurrency.

## 2026-11-24 (GAP-005, third correction round) - VERSION RACE FIXED, RECONCILIATION CLOSED OUT

The independent review of the second round found three defects; this pass fixes them. Still
`VERIFICATION_PENDING`: nothing is committed, pushed or deployed, and no emulator or CI run was executed.

- **The version race (the serious one).** Compensation trusted a version captured by a separate read
  after the forward write committed; a competing admin writing in that gap became the expected token and
  was then overwritten. Reproduced before fixing (admin B's `REJECTED` erased, operator told "Nothing was
  changed"), and re-probed after: admin B's decision now survives and the message says another change was
  made. The fix removes the read entirely -- `update(data, { lastUpdateTime })` returns
  `WriteResult.writeTime`, which is the committed version from the commit response.
- **KYC field states.** Absent is restored absent (`FieldValue.delete()`), null stays null, populated is
  restored exactly. Three tests, one per state.
- **Reconciliation is now completable.** New admin-only `completeAuditReconciliation`: validates id and a
  substantive note, re-checks PENDING and that the original failure fields are unchanged inside a
  transaction, writes a `RECONCILIATION_COMPLETE` audit row, and undoes the completion if that write fails.
  Idempotent for the same resolution; refuses to rewrite a completed record with a different one.
- **Records carry before/after** (`intendedBefore`/`intendedAfter`) and a deterministic id, so one failure is
  one record.
- **A guard blind spot, found and reported.** `check_admin_audit_written` saw only `isAdmin(context)`;
  widening it to `authorizeAdmin(context)` took the gated set from 7 to 15 and exposed five GAP-004
  mutators with no audit record. They are recorded in `KNOWN_UNAUDITED`, **not fixed** -- that is GAP-004.
  *Updated 2026-11-24:* `reviewGuarantorSubmission` has since been closed (REM-077) and moved to
  `MUST_AUDIT`; four remain (`refundEscrow`, `resolveReport`, `openReconciliationCase`,
  `recordReconciliationEvidenceFingerprint`). The counts in this section are from the original pass and
  are kept unedited for that reason.
- **Evidence:** tsc 0; build 0; backend **1004/1004** (949 core + 55 callables, was 989/40); guards 74/75
  (`check_lint_report` needs the Gradle/Android toolchain). CI pins re-derived from actual output: 1004/55.
- **Not done:** no emulator (no Firebase CLI, no JDK), no rules execution, no CI, no deployment. The fake
  implements `lastUpdateTime` as a version compare-and-swap, which makes the tests meaningful but does not
  prove Firestore's own behaviour under real concurrency.

## 2026-11-24 (GAP-005, correction round) - COMPENSATION MADE SAFE; STILL VERIFICATION_PENDING

The round below was reviewed and **not approved**. Five defects were reproduced and corrected. Nothing
here is committed, pushed or deployed; GAP-005 stays `VERIFICATION_PENDING` and is not being declared
complete.

- **Lost update.** Compensation restored a value read before the write, overwriting any administrative
  change made in between. The fix is at the forward write, not the undo: `writeIfUnchanged` applies the
  mutation only if the document is still at the version that was read, so a losing decision never
  applies. Reported to the operator as retriable `aborted`.

- **A version token, not a value comparison.** The first correction compared field values. A test failed
  and was right to: two admins suspending the same worker write identical data, so the comparison cannot
  tell "untouched" from "written with the same value". `DocumentSnapshot.updateTime` is compared instead.
  `FakeFirestore` gained `updateTime` (monotonic, `isEqual`) so this is expressible in a test.

- **KYC metadata was erased.** The prior `reviewFeedback`/`reviewedAt`/`reviewedBy` were blanked on
  compensation. All four review fields are now captured with a `present` flag (absent vs `null` vs value)
  and restored together in one guarded write.

- **False "nothing changed" on disputes.** `resolveDispute`'s suspension branch said "Nothing has changed;
  please retry" with the dispute already `RESOLVED`. Every dispute failure path now states which of the
  four situations applies, and never invites a retry of a possibly-completed refund.

- **No durable record.** `admin_audit_reconciliation` now holds operation, entity type/id, actor, failure
  timestamp, `auditStatus`, compensation status, `requiresManualReconciliation` and
  `reconciliationStatus`. Rules: admin-read, no client write (the rules test asserts an admin client write
  fails too). A marker write that fails is reported as such; it is never presented as tracked.

- **The double could not detect a conflict.** `runTransaction` now models read set, conflict, retry and
  bounded attempts, instead of applying buffered writes unconditionally. Stated limitation: it is still a
  double. It does **not** establish that the deployed system is concurrency-safe — only that the code does
  not depend on behaviour Firestore lacks. Emulator and staging runs were not executed here.

- **Evidence:** `tsc` 0; build exit 0; backend **989/989** (949 + 40 callables, was 976/32); guards
  **74/75** (`check_lint_report` still needs the Gradle/Android toolchain; the only failure). CI pins
  re-derived from actual output: 989 and 40. The lost-update test was verified to fail with the version
  guard removed.

- **Not done, deliberately:** no emulator run (not installed), no rules execution, no deployment, no
  automatic refund reversal and no retry mechanism — inventing either would be worse than the gap.

## 2026-11-24 (GAP-005) - A MANDATORY AUDIT WRITE NOW FAILS THE OPERATION

Scoped to one defect. No rules edit, no Kotlin, no deployment, no PRD status change.

- **What was broken.** `recordAdminDecision` caught its own `admin_audit.add` failure, logged it, and
  returned normally; all four call sites then returned `{ success: true }`. The protected write happens
  *before* the audit write, so the failure mode was a completed KYC approval or worker suspension with
  nothing naming the operator.

- **What changed.** The helper rethrows as a client-safe `HttpsError("internal")`; detail is logged
  server-side only. The write is staged in `runTransaction` for retry on abort. Each of the three
  mutating callables compensates the mutation it made and rethrows, except `resolveDispute`'s final
  record, where a refund may already be out — that one fails with "the decision stands, add the audit
  record manually". No atomicity is claimed for two separate Firestore writes.

- **Ordering is unchanged on purpose.** Recording before mutating would leave an audit line for a
  decision that never happened, and `check_admin_audit_written.mjs` (R31) exists to prevent exactly
  that. So the fix keeps "audit describes what happened" and adds "and if it cannot be written, say so".

- **The guard was widened and strengthened.** It now accepts a transactional write to `admin_audit`
  (`doc()` as well as `add()`) and fails on any non-rethrowing `catch` in the helper. Proven by
  re-injecting the original swallow: red, naming the defect; restored: green.

- **A test-harness defect was blocking honest testing.** `fakeFirestore.mjs` replaced
  `admin.firestore` with a bare function, so `admin.firestore.FieldValue.serverTimestamp()` was
  `undefined` and *no* admin callable could be exercised. Carrying the real SDK statics means the
  tests now write the timestamp production writes, not a stand-in. Transaction writes are buffered so
  a rejected transaction persists nothing — the property the fix relies on.

- **Evidence:** `tsc` 0 errors; build exit 0; backend **976/976** (963 before, 13 new); guards **74/75**
  (`check_lint_report` needs a JDK). CI pinned counts updated to 972 and 28 so the suite cannot shrink
  unnoticed. **Not** CI-run, staging-run or device-run from here.

- **Left alone:** the seven other unaudited admin mutators (GAP-004), the status vocabulary (GAP-003),
  KYC submission (GAP-002), and everything else in the GAP list.

## 2026-11-24 (B1) - TWELVE TRUST, SAFETY AND PRIVACY CORES, AND WHAT THEY DO NOT PROVE

Scoped deliberately: the brief asks for implementation across nine phases, and this pass implements
only what can be *executed and observed in this environment*. No `firestore.rules` edit was made and
no Kotlin was written, because there is no Java runtime here and an unexecuted rules or UI change is a
claim, not a feature. Those phases are recorded as blocked, with the exact reason, in
`docs/TRUST_SAFETY_GAP_MATRIX.md`.

- **Twelve modules, 263 new tests, zero regressions.** `node --test functions/test/*.test.mjs` reports
  **944/944**: 681 pre-existing pure-core cases plus 263 new ones, counted per file rather than
  estimated (`disputeWorkflow` 31, `enforcement` 26, `locationPrivacy` 26, `cancellation` 22, `adminRoles`
  21, `jobAgreement` 21, `incidentReporting` 21, `commission` 20, `consentLedger` 19, `reviewModeration`
  19, `sensitiveAccess` 19, `dataRights` 18). `tsc` is clean and the coverage gate still passes at
  98.27 % lines / 90.35 % branches / 98.42 % functions (the coverage gate's own figures), so the new
  code did not dilute the floor it is
  measured against.

- **Each module closes a behaviour the verification found absent**: a hardcoded 0.1 commission, one
  flat `isAdmin()`, no appeal or suspension path, no consent ledger, no versioned agreement, no
  location gate beyond the stored field, no dispute lifecycle, no cancellation policy, no incident
  reporting, no review moderation, no audit for *reads* of private data (the existing guard exempts
  read-only callables, which are the only ones that read KYC), and no per-category retention with a
  legal hold.

- **The suites caught four real defects in this pass**, which is the argument for writing them:
  `withdraw()` refused only `RESOLVED`, so a **decided** dispute could be withdrawn to erase an
  adverse outcome; `isFrozenForSafety` was written against an invented `EnforcementRecord` shape
  instead of the real field names; `publicIncidentView` leaked an `outcome: undefined` key that
  serialises as `"outcome": null`; and a moderation test passed for the wrong reason because the
  chosen role never held `payment.read`.

- **Two counts were stale because of this work and are now honest.** `ci.yml` pinned `# pass 700`;
  the suite now prints **963** (944 pure-core + 19 callables) and the pin, `docs/qa/TEST_STRATEGY.md`
  and the coverage-floor row were corrected to what the run actually emits. `check_suite_counts.mjs`
  independently recomputes both numbers and passes.

- **Every new story is `VERIFICATION_PENDING`, not `DONE`.** The behaviour is implemented and its
  tests execute; no callable calls these modules, so nothing is reachable from the app. `prd.json`
  gained 12 `SAFETY-0NN` stories and `docs/traceability.md` gained 12 requirement rows, each ending
  in the words "implemented-not-wired". A story that claimed DONE here would be the exact error the
  brief warns about: a module without a caller is not a feature.

- **One commit carries newer `main` content that is not this pass's work.** `TASKS.md` in commit
  `7497e17` is byte-identical to `origin/main` (`00cf672`) - it arrived in the working tree before this
  session and was staged deliberately rather than discarded, because the branch base `3a40682` predates
  it. Its content is main's; only its inclusion here is this commit's. Every other changed file was
  authored in this pass. The commit message names the story files, and this note is the disclosure.

- **Nothing was deployed, no real money moved, and no legal claim is made.** The cancellation module
  contains no forfeiture percentage and its policy ships unapproved, so no fee can be charged until a
  business decision and legal review set one. The retention catalogue's statutory day counts are
  labelled placeholders; `docs/legal/UGANDA_COMPLIANCE_REGISTER.md` records what a Ugandan lawyer must
  confirm before any of them is asserted as law.

## 2026-12-03 (R16) - THE GUARD COULD NOT SEE WHAT IT POLICED

- The PR #176 review found the coverage *architecture* sound but the *guard* blind: `onDisk` was built
  with a flat `readdirSync`, so the three files in `test/callables/` were invisible to the very check
  that exists to police them (57 entries, `includes callables? false`). Deleting `test:callables` from
  `npm test` and from CI left the guard **green** while its message claimed "CI runs every gate".

- **Root cause, generalised:** each guard encoded a *snapshot* of the tree rather than the *invariant*.
  A flat scan and a hardcoded gate list both describe today's layout; the tree grows a subdirectory or
  a suite and the description silently stops matching.

- **Ownership was also modelled wrongly.** `npm test` is an umbrella: it runs `test/*.test.mjs` AND
  `test/callables/*.test.mjs` (58 files, 700 tests), while `test:callables` re-runs those 3 as a
  focused pinned gate. "Every file is run by exactly one script" is therefore false about the real
  architecture. Ownership is now **declared** (`owns`/`includes`), never inferred.

- **Nine rules**, all derived from one registry: recursive discovery, ownership, declaration drift,
  duplication (same basename in two suite dirs), stale globs, phantom files, unknown suites, missing
  test directory, coverage scope. The CI gate list is derived from the same registry, so a new runner
  cannot be forgotten, and a renamed script surfaces twice.

- **Negative tests, 23 across three guards** — previously `check_suite_counts` had none at all.
  Registration 12, suite-counts 5, build-freshness 6, each asserting the *reason*, not just a non-zero
  exit. An earlier draft passed 12/12 with three cases failing for the wrong reason; the harness caught it.

- **Stale compiled artifacts are now refused locally.** Tests import `lib/*.js`, which is untracked;
  edit `src/` without `tsc` and you test the previous compile. CI built first, local runs did not.
  `check_build_freshness` is prefixed to all five test scripts (exit 1 stale / 0 fresh, proved on the
  real tree) and never rebuilds, so it cannot mask a broken build.

- **Coverage is now quantified, not just described.** `scripts/report_coverage_transparency.mjs`
  measures all four: pure-core **98.47/90.49/98.12** (681 tests, the 90/80/90 gate) · `index.js` alone
  **23.37** · emulator **not collected** · whole codebase **67.06/89.51/76.62** (700 tests). `index.js`
  is {INDEX} of {TOTAL} compiled lines ({PERCENT} %), so the gate's number is a statement about the pure
  cores, never about the backend. The assignment brief transposed branch and function; the header is
  `line % | branch % | funcs %`.

- Thresholds unchanged 90/80/90, no exclusions, `src/` untouched (`8a58377c…`), refund still BLOCKED.

## 2026-11-24 (R15c-5) - THE COVERAGE GATE WAS MEASURING THE WRONG THING

- PR #175 turned `main` red: 97.47% -> 60.43%, exit 0 -> 1, with all 700 tests passing. The obvious
  fix -- exclude `lib/index.js` -- recovered only to 85.99%, still red. That is why this needed an
  architecture repair, not a config flag.

- **Root cause.** `--test-coverage-include='lib/**/*.js'` measures every module the COVERAGE run
  loads. The three callable tests import `lib/index.js`, and the entry point requires ~40 modules, so
  one test dragged its whole import graph into a 90% floor at whatever coverage unrelated tests gave
  it. Demonstrated directly: the same two files, with and without one `index.js`-loading test, gave
  **30.26% vs 100.00%**. The graph was the problem, not the file.

- **A second, older defect.** `include='lib/**/*.js'` measures COMPILED CommonJS, but tests imported
  `../src/*.ts` for 6 suites. Node keys coverage by the file it executes, so the `.js` copy was simply
  absent from the report. That is why the pre-#175 report held only 37 of 45 modules and still read
  97.47%: eight modules were never measured at all. `guarantorReview` proved it -- 100.00% from its
  own test, 50.38% line / 0.00% function when reached through `require()`.

- **Fix, in three parts.**
  1. All tests now import the COMPILED layer -- the artifact production runs. No source/compiled skew.
  2. The three callable suites moved to `test/callables/` and run as their own registered, pinned gate
     (`test:callables`, 19 tests). They no longer share a coverage process with the pure cores.
  3. `test:coverage` measures `test/*.test.mjs` only -- the suite where every module is loaded by its
     own dedicated test. 90/80/90 untouched, no exclusions, no wildcards.

- **Result: 98.47% line / 90.49% branch / 98.12% function, exit 0.** Higher than the old 97.47%
  because the six converted suites now credit modules that were previously invisible, not because
  anything was excluded.

- The three guards that encode this were updated, not bypassed: `check_test_registration` (replaced
  "coverage == test" with "coverage == the pure-core set, and the callable set is separately
  registered and mandated"), `check_suite_counts` (five pinned suites now), and the docs.

- Regression protection re-proved AFTER the move: guarantor reuse 5/6 fail, safety metrics 4/7 fail,
  KYC queue 3/6 fail when the original defects are restored. Refund history stays BLOCKED.

- **The PR was CONFLICTING and produced no CI run at all.** The branch was cut from `b578764`, whose
  content equals `2098b7d` but which is not its ancestor (`2098b7d` is a squash), so the merge ref
  could not be built and `pull_request` workflows never triggered. A merge resolved it, and that
  merge exposed three defects: the `git mv` renames were undone so all 19 callable tests ran TWICE
  (719, caught only by running `npm test`); a retargeted doc row was skipped silently by
  `if (!suite) continue`, so a corrupted 999 passed; and my own CI pin of 681 was wrong because the
  flake step greps `npm test` (700), not `test:coverage` (681). All three fixed and each fix proved
  by making the guard fail on purpose.
- **CI is green on `aa56fbd`**: run `47149050079` success (8/8 jobs, including the new pinned
  `test:callables` step) and `47149050171` success. PR #176 merge state `CLEAN`. The run log itself
  could not be read (`gh run view --log` blocked by egress), so CI's own percentages are not quoted;
  the step outcomes are GitHub's.


## 2026-11-24 (R15c-3) - REGRESSION TEST HARDENING: FOUR FIXES NOW HAVE TESTS THAT CAN FAIL

- The verification report left one substantive gap: fixes 2-5 were in the source but a REGRESSION
  would not have been caught. Fix 4's test was documentary (it asserted arithmetic on an unchanged
  pure helper); fix 5's hand-fed its own input. Both could stay green with the bug back in place.

- The method that fixed this: install a fake at exactly ONE boundary (`admin.firestore()`) and drive
  the REAL compiled callable. Everything above the boundary -- argument validation,
  `loadPriorGuarantors`, the query it builds, `reviewGuarantorIntake`, the refusal it raises -- is
  production code. A test that feeds `existing` to a helper cannot regress a query, because the query
  is what broke. (`functions/test/support/fakeFirestore.mjs`.)

- Three new files, 19 tests, 681 -> 700. Each was proved against the GENUINE original defect taken
  from git history, not a paraphrase of it:

  | Task | Original defect | Tests that fail with it restored |
  |---|---|---|
  | Guarantor reuse | `.collection("guarantors").limit(500)` (`f9b67a7^:3194`) | 5 of 6 |
  | Safety metrics | `.limit(500)`, window applied in memory (`f9b67a7^`) | 4 of 7 |
  | KYC queue order | unordered `guarantor_submissions` read + limit | 3 of 6 |

- Under the restored guarantor defect the reused submission was **ACCEPTED** (`expected: false,
  actual: true`) -- the production bug, reproduced, not described.

- **What is still NOT tested, and why it is not a scheduling problem.** Refund history (task 2) is
  **unreachable by design**: `REFUNDS_ENABLED = false` at `index.ts:3955` makes `refreshRefundStatus`
  return at :1582 before any provider call, so `applyRefundEffect` -- where the fixed query lives --
  cannot run. It is not exported, and `src/index.ts` cannot be imported by Node's type-stripping
  (it uses TypeScript parameter properties, `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`). A test was written
  honestly as far as that allows and then deleted rather than left asserting a duplicate of the
  production query. The real fix is to extract `applyRefundEffect` into its own module, or move the
  read into one that can be imported; neither is a test-only change, so it needs a decision.

- Guard: `check_firestore_indexes` had one rule with no case of its own (the "indexes.json is not part
  of the project" claim that JUSTIFIED an unordered query). The rule is now an exported function with
  11 selftest cases -- 4 positive, 4 negative, plus line-scan and message assertions -- and neutering
  it in an isolated copy fails 7 of them and exits 1.

- Documentation: three `prd.json` notes claimed `check_suite_counts` "pins ... 8 indexes". It pins no
  index count at all, and the real count is 9. Corrected to name the guard that does report it.

## 2026-11-24 (R15c-2) - ONE BUG CLASS, SIX TIMES: A LIMIT THAT IS NOT A PERF BOUND

- After re-deriving KYC-006 I noticed its SLA was computed from a value the queue also SORTED by, and
  those two had drifted apart. Chasing that produced six instances of a single bug class:

  | Where | Consequence |
  |---|---|
  | KYC queue SLA | deadline read KYC `submittedAt`, sort read the earlier of two reviews |
  | KYC queue order | decided (APPROVED) work led the queue of outstanding work |
  | KYC guarantor query | unordered + limited, so the most urgent row **could never be read** |
  | Refund history | `limit(20)` under-counted refunds, **over-stating escrow by thousands** |
  | Guarantor reuse | `limit(500)` scan, so the collusion rule **stopped working past 500 records** |
  | Safety metrics | window applied in memory, so the **incident count FELL as incidents rose** |

- **The shared mistake: treating `limit(n)` as a performance bound when it is a CORRECTNESS bound.**
  Every one of these reads a set, then answers a question about the WHOLE set -- "what is still
  outstanding", "what has already been refunded", "has this guarantor been used before", "how many
  incidents" -- from a prefix of it. The arithmetic looks right at every step; only the answer is
  wrong, and it is wrong silently.

- Severity ordering matters more than the count. The safety one is worst because the error is
  self-concealing: a desk under an incident spike reads a LOWER count, i.e. the metric says things are
  improving exactly when they are not. The escrow one is worst for money: 10,000 funded with thirty
  settled 300-refunds reported 3,500 still payable where 500 is right. The trust & safety one is worst
  for trust: a reuse rule that decays as the platform grows is worse than one never written, because
  nothing in the response says the answer was partial.

- **The fix pattern is always the same three parts**, and it is worth applying by habit now:
  1. push the filter into the QUERY (time range, fingerprint `in` list, worker id list) so the read
     answers the question asked;
  2. keep a cap, but make it a BACKSTOP and REFUSE when it is hit rather than return a partial answer
     -- `failed-precondition` is the honest code for "I could not see everything";
  3. derive every dependent value from the SAME source, so position and deadline (or total and
     remainder) cannot disagree.

- `check_firestore_indexes.mjs` earned its keep three times: it caught the missing
  `guarantor_submissions` and `refunds` indexes the moment an `orderBy` was added, and it now also
  REFUSES source that claims the index file is absent -- the stale claim that justified the unordered
  KYC query in the first place. A false justification is worse than none: it turns a missing index into
  a design decision nobody revisits.

- Tests were reversion-proven in every case, which is the only reason to trust them here: the KYC fix
  fails THREE tests when reverted (two assertions that had encoded the old behaviour plus the new
  regression), and the two ordering assertions that had to be reversed were not sloppy -- they were
  correct descriptions of a wrong behaviour.

- Two notes corrected after the fact, both recorded rather than quietly edited: KYC-006's SLA exists and
  is tested (`REVIEW_SLA_MILLISECONDS` in `guarantorReview.ts`, missed by a one-level grep), and the
  existing test asserting `slaDeadline, 0` for a guarantor-only worker had PINNED the first bug.

## 2026-11-24 (R15c) - THE UNVERIFIED PILE WENT FROM 98 TO 15, AND THE GUARD LEARNED TO ARGUE BACK

- Counts moved: **DONE 68 -> 151, UNVERIFIED 98 -> 15**, with IN_PROGRESS 26 and VERIFICATION_PENDING 9
  unchanged. Every promotion is pinned to a named file and a named test, and every note states its limit
  (no device, no live Firebase project, storage emulator refuses uploads) instead of rounding up.
- **The two best finds were stories the code had already outgrown.** AI-001 and AI-002 asked to "update
  requestUrl to gemini-2.0-flash" in two client services. Both client files now contain NO Gemini URL at
  all: the calls were moved to the `transcribeVoiceJob` callable so **the credential is no longer compiled
  into the APK**. `MapsGroundingContractTest` asserts the absence directly ("the Gemini key is no longer
  referenced by any app source file", "...not read from the generated BuildConfig", "...not injected into
  the build either"). The narrow repair was done and then superseded by a better one, and the notes say so
  so nobody "restores" the old shape.
- **The guard caught me, which is the point of it.** `check_story_status.mjs` now refuses a DONE whose
  note contains a disqualifying phrase. I built it because I had just promoted JOB-002/JOB-003 with notes
  saying PARTIAL, and KYC-006 with evidence reading "the SERVICE LEVEL is not implemented" for a story
  titled "Verification State Machine & 48h SLA Timestamps". Writing the rule took three attempts, each
  recorded in the file: "does not exist" fired on a quoted TEST NAME and on copy that was correctly
  REMOVED; bare PARTIAL fired on "a partial counter" and "a partial failure"; the final rule anchors
  PARTIAL at the START of a note. It then immediately caught KYC-006 - a real overclaim made minutes
  earlier. **A guard that passes proves nothing; one that fails on something true proves it works.**
- **The same mistake I had written a note about, made again in that note's own round.** I concluded
  "NOTIF-001 has no entity" from `grep functions/src` - the entity is in Room, `NotificationEntity` at
  `Entities.kt:781` with a 13-value `NotificationType`. Same for JOB-005 (the table is `job_status_audit`,
  not the names I guessed) and DISP-001 (`DisputeEntity`, five states, seven typed reasons whose
  `fromValue` returns null rather than inventing one). The lesson in this repository's own history is that
  a narrow grep returning nothing is NOT evidence of absence; it is now recorded twice.
- **CI caught a fixture that tested the wrong thing.** The new selftest fixture put PARTIAL mid-note, where
  the rule deliberately does not fire, AND omitted the `evidence:` prefix - so it was refused for a
  different reason than it claimed to test, and passed on the wrong problem. A selftest failing for the
  wrong reason is a green light wired to the wrong lamp. Root cause worth keeping: my sweep loop ran
  `scripts/check_*.mjs` WITHOUT `--selftest`, so every selftest in the tree was invisible. The correct
  sweep runs each guard, then each guard's `--selftest`, then the exact step list from ci.yml.
- Two stories where the honest answer was NOT done, and the notes say why: PAY-005 requires two 5% charges
  kept distinct and the code has ONE `PLATFORM_FEE_RATE = 0.1` with a single `platformFeeUgx` - the total
  matches and the split does not exist, which matters because the halves settle to different parties.
  REL-001's signing config fails the build without a keystore, but a release SIGN-OFF needs an artifact
  and no JDK here builds one; CI compiling the release variant does not prove ProGuard preserves
  reflection-dependent paths at runtime.
- Cross-cutting design worth remembering: the client's offline queue (OFF-001) retries to a cap and the
  server's payout path returns the original `payoutId` on `duplicate_request`. **Retry and idempotency
  were designed against each other**, so a replayed action cannot double-charge.

## 2026-11-24 (R15b) - TEN UNUSED DEPENDENCIES BISECTED OUT, AND THE COVERAGE GATE EARNED ITS KEEP

- REM-004 is DONE. Ten artifacts are gone from `app/build.gradle.kts` — `firebase-ai`; the
  credentials trio (`androidx.credentials:credentials`,
  `:credentials-play-services-auth`, `identity.googleid:googleid`); and the
  retrofit/moshi/okhttp cluster (`retrofit`, `converter-moshi`, `moshi-kotlin` plus its KSP codegen,
  `okhttp`, `logging-interceptor`). 43 `implementation(libs…` lines became 34.
- **A bulk prune broke the build twice and the logs were unreadable both times** (blob URL returns
  EOF; the only annotations are "exit code 1" and a Node-20 deprecation notice). Reading harder was
  not available, so the work became a bisect: three groups, one build each. firebase-ai alone is
  green, the credentials trio is green, the retrofit cluster is green. That is the method this
  repository should keep using for build-file questions — **a prefix scan proves an import exists,
  not that nothing links reflectively**, and only a build answers the second question.
- One prune was a mistake worth recording. `play-services-auth` looked removable and is not:
  `GoogleSignInHelper.kt:5-7` imports `com.google.android.gms.auth.api.signin.*`, and nothing at all
  uses the `androidx.credentials` replacement. It is kept, with the reason inline in the build file.
- **Deleting the orphaned version-catalog aliases went red 8/10 and was reverted.** The prune left
  ten orphan aliases and seven orphan version pins in `gradle/libs.versions.toml`. Removing them
  looks like hygiene and breaks the build. They are inert. Leave the catalog alone; a green
  dependency prune does not license a catalog edit.
- The guard's baseline is now empty: 37 declared dependencies each have an importer, 8 are skipped
  by nature, **0 known-unused**. The guard also states its own limit in its output — it proves an
  import exists, not that Gradle resolved the artifact for every variant.
- REM-023 is DONE and turned up the round's best find: `getAdminAccess` — the callable the client's
  entire operator gate trusts — **had no test**. Its delegate `hasAdminClaim` was covered; the
  wrapper choosing between "unauthenticated" and "here is your answer" was not. Extracted as
  `evaluateAdminAccess()`, 5 tests, suite 672 -> 677. Mutation-tested: `admin === true` ->
  `Boolean(admin)` kills the truthy-lookalike test, and the probe was run in both locations.
- **The coverage floor caught what 677 passing tests did not.** The new test imported
  `../lib/index.js`; `index.ts` registers every callable, so loading it pulled all 55 compiled
  modules into the coverage report and diluted whole-tree coverage to 57.62% against a 90% floor —
  while every test passed. Moving `evaluateAdminAccess` beside `hasAdminClaim` and importing
  `../lib/admin.js` restored 97.47%. Lesson: every test imports the narrow module it exercises.
- Housekeeping: the backend count pin moved 672 -> 677 in `ci.yml`, `docs/qa/TEST_STRATEGY.md` and
  `scripts/check_suite_counts.mjs`, and the test-file count 54 -> 55.
- Branch protection is still unreadable (`403 Resource not accessible by integration`), so "a red
  build blocks merge" remains unproven from here and is recorded as unproven rather than inferred.
- Not verified: nothing deployed, no device, no Firebase project, no provider sandbox. The nine
  VERIFICATION_PENDING money stories are unchanged and still waiting on live credentials.

## 2026-11-24 (R15) - THE 103 "UNVERIFIED" STORIES WERE SAMPLED, NOT ASSUMED

- The open suspicion behind those 103 rows was that some were fabricated: an earlier agent marked
  stories complete with `verified_by=code_inspection`, and the Prompt-4 cycle found several of those
  claims wrong. Sampling them one at a time was too slow to finish, so I measured the population
  first: for every UNVERIFIED story, take the identifiers its own TASKS.md row names and look for
  them in `app/src/main/java` and `app/src/test/java`.
- **Result: 95 of 99 sampled stories name at least one symbol that appears BOTH in source and in a
  test; 4 appear in source only; ZERO name nothing at all.** The rows are therefore descriptions of
  code that exists, not inventions. That is the opposite of what the suspicion predicted, and it
  changes what the remaining work is: not "find the fabrications" but "decide, story by story,
  whether what exists meets the criterion".
- Six were then checked by hand and all six held: AUTH-001 (a server-minted token becomes a real
  signed-in UID against the Auth emulator, plus session restore on both sides), SKILL-001 (exactly
  125 `ServiceTaxonomyItem` constructions, asserted as `assertEquals(125, ...)` in CI),
  SKILL-002 (`validateWorkerSkills` with a crossover-family list and 11 tests), ROLE-003
  (`WorkerVerificationStatusView` gated on `isWorkerActivated`, mounted from MainScreen), JOB-001
  (`jobType`/`recurringSchedule` on the entity, exercised by the v11-to-v35 migration chain), and
  STAB-003 (`:app:testDebugUnitTest` in the Android workflow).
- **I WAS WRONG ONCE, IN THE SAME DIRECTION THE AUDIT EXISTS TO CATCH.** On SKILL-002 I grepped four
  plausible names in two plausible directories, found nothing, and nearly filed a false accusation
  that the completion claim was fabricated. The symbol was `validateWorkerSkills` on
  `ServiceTaxonomyCatalog`, in `data/db/`. A narrow grep returning nothing is not evidence of
  absence, and a false accusation of fabrication is the same class of error as the fabrication it
  accuses — just pointing the other way. The rule for the rest of the sweep: search for the symbol
  the row NAMES before concluding anything is missing.
- Promoted on executed evidence: AUTH-001, SKILL-001, SKILL-002, ROLE-003, JOB-001, REM-006
  (portable build), REM-021 (webhook auth), plus REM-012/015/016 earlier in the session. Counts moved
  DONE 56 -> 66, NOT_STARTED 1 -> 0, VERIFICATION_PENDING 14 -> 10.
- Also closed in this round: REM-040's dispatch read `emergencyContactPhone`, a field nothing has
  ever written, while the app collects `backupContactPhone` — so the runbook's personal-contact leg
  could never fire and the incident recorded `emergencyContactOnFile: false` about a field the user
  had filled in. Fixed, with a fifth emulator test that asserts on the transport that the saved
  number is dialled.

## 2026-11-24 (Prompt-5 R04 continuation) - DISPLAYED MONEY NOW COMES FROM THE STORAGE RULE

- R04 is still **PARTIALLY VERIFIED / not approved** (`VERIFICATION_EXECUTION_STATE.md` §1). This round
  did not attempt to approve it: it closed four precision defects where the app displayed or exported
  an amount different from the one it stored, then recorded them as implementation evidence only.
- Preview: `QuoteProposalValidators.formatUgxTotal` truncated with `toLong()`, so 1.125 UGX/h × 1 h
  previewed "UGX 1" while 113 minor units were stored and "UGX 1.13" was announced. The sheet now
  converts with `Money.toMinorUnits` (`previewMinor`), formats from minor units, shows `UGX —` plus a
  translated sentence and disables Submit when the total is not representable.
- Identity: `quote_${System.currentTimeMillis()}` collided for two submissions in one millisecond and
  `insertQuote` resolves a duplicate id by UPDATE, so the second quote silently replaced the first.
  Quote and notification ids are UUID-based now; the chat id keeps its millisecond prefix plus a UUID
  suffix, because chat is read `ORDER BY id ASC`. A new test submits twice, asserts both rows survive
  with their own amounts and that the message id stays time-ordered.
- One rendering per amount: `SearchModal` used `hourlyRate.toInt()`, `ShareHelper.shareJob` printed
  `$$budget`, the recurring-proposal message interpolated a raw Double, and the review step echoed the
  typed string. All go through `CurrencyRegion.format` or `Money.legacyMajorUnitsText`; a recurring
  proposal whose rate `Money.toMinorUnits` refuses is not written (`submitRecurringProposal` returns
  false and the ViewModel stops).
- Export honesty: `DataBackupDialog` called two tables the user's "full on-device database (GDPR Art.
  20)". It is a device catalogue copy — no chat, wallet, withdrawals, quotes, disputes or recovery —
  and now says so in the UI and the JSON (`exportKind`, `exportScopeNote`). Money fields are
  `budgetLegacyReal`/`hourlyRateLegacyReal` strings; a seeded placeholder MoMo number is exported as
  null.
- Decision record: `DECISIONS.md` D-2026-11-20-16. Evidence: new tests in `QuoteProposalValidatorsTest`
  (42 preview-vs-stored combinations), `MoneyTest`, `DataBackupHelperTest` (new file) and
  `CriticalFlowComposeTest`, plus the two-submission case in `QuoteAuthorizationSecurityTest`.
- Not claimed: **no local Android run** (no JDK/SDK here) — the evidence is a CI run on this branch;
  VC-05 (fourteen REAL money columns + two `walletBalanceDisplay`), VC-06, VC-07 and VC-08 remain
  open; no column converted, no ledger input, server call or quarantine state touched; R05 stays
  closed and R04 still needs an independent verifier.
- Next action: read the Android and CI runs for this branch; if green, continue R04's open conditions
  (VC-05/VC-08 need an owner decision and authoritative historical evidence, not more UI work), then
  re-verify R04 independently before opening R05.

## 2026-11-20 (Prompt-4 R14 COMPLETE) - DEVOPS AND SUPPLY CHAIN GATE PASSED

- R14 closed on `arena/29125468-skills-exchange` (PR #30), from `main` at `6f659d7`. Each finding was
  re-verified first: two were largely stale (R8/shrinking since R07; predeploy, indexes and .firebaserc
  since R03/R11), five were live, and running the tool the review asked for found a defect the review
  did not name.
- P2-01: five artefact files were still tracked - `_device_test/ondevice_db.sqlite` (a real Room
  database, 8 service_providers rows), two `hs_err_pid*.log` and two `replay_pid*.log` - and .gitignore
  had no rule for any of them. Deleted; `scripts/check_repo_hygiene.mjs` refuses a forbidden tracked
  path and a missing ignore rule, with a selftest. Tracked files 452 -> 447. google-services.json stays,
  deliberately: client config, no secret, named in the guard's selftest.
- P2-02: Android Lint had never run. `:app:lintDebug` now runs per PR and
  `scripts/check_lint_report.mjs` gates Error/Fatal, counts warnings, and fails on a stale allowlist
  entry. First run: 120 issues, 56 errors. 54 were `NewApi` - java.time (API 26+) on minSdk 24, a
  NoClassDefFoundError on Android 7.0/7.1 - fixed with core library desugaring rather than raising
  minSdk. One was `CALL_PHONE` implying telephony hardware (now an optional uses-feature). One is
  MissingTranslation, allowlisted with a written reason because the partial Swahili locale is a
  deliberate R12 state.
- P2-04: `engines.node` was already 22. The SDKs were behind: firebase-admin 11 -> 12 and
  firebase-functions 4 -> 6. Version 6 re-types the package root as the v2 API, so src/index.ts imports
  `firebase-functions/v1`; all 43 functions are gen-1 and the deployed shape is unchanged. rules-test
  moved to firebase 11 + rules-unit-testing 4 with an @grpc/grpc-js override. npm audit: functions
  1 critical / 10 high -> 0 / 0, rules-test 6 high -> 0. `npm audit --audit-level=high` is a CI gate.
- P2-05: R8 was already on. versionCode/versionName were placeholders; `version.properties` now owns
  both with format validation and VERSION_CODE/VERSION_NAME overrides, and a release build graph without
  a signing key fails at configuration time with a message naming KEYSTORE_PATH, STORE_PASSWORD and
  KEY_PASSWORD instead of an AGP validateSigningRelease error.
- P2-06: `scripts/report_dependencies.mjs` writes a CycloneDX 1.5 SBOM plus a licence inventory from the
  installed tree - 234 production components, MIT 176 / Apache-2.0 31 / BSD-3-Clause 12 / ISC 11 /
  BSD-2-Clause 1 / 0BSD 1 - and refuses copyleft or unknown licences. OR expressions are treated as a
  choice (node-forge `(BSD-3-Clause OR GPL-2.0)` ships as BSD) and a package with no metadata field is
  resolved from its LICENSE file, visibly (`limiter@1.1.5`).
- P2-03/P2-07: firebase.json gained an `emulators` block; `docs/ops/DEPLOY_AND_ROLLBACK.md` writes the
  one-command deploy, the ordering, promotion, per-layer rollback and a five-step drill. No staging
  project exists and the drill has never been run - both are stated, and
  `docs/ops/RELEASE_AND_SUPPLY_CHAIN.md` records each finding against measured evidence.
- New CI: a `supply-chain` job (hygiene, SBOM, licence gate, rules-test audit) and a lint gate in the
  Android job; the functions job audits too. CI is now 6 + 2 jobs on every PR.
- Evidence: CI 8/8 on 424ce6b - backend 318/318, handler suite, rules suite, supply chain, documentation,
  secret scan, Android 494/494 with the lint gate, release build with R8. Guards: 16 static with 7
  selftests. Docs: 32 documents, 46 requirements (REQ-REL-01..05). prd.json: REM-005/007/008
  IN_PROGRESS, REM-006 VERIFICATION_PENDING, each with a status_note.
- Not claimed: no deployment, no staging project, no rollback drill, no Play upload, throwaway-signed CI
  APK, 28 moderate advisories recorded not resolved, no SBOM consumed downstream, lint never run
  locally. Next: R15.

## 2026-11-20 (Prompt-4 R13 COMPLETE) - PERFORMANCE, SCALE AND RELIABILITY GATE PASSED

- R13 closed on `arena/b2e695fc-skills-exchange` (PR #29), from `main` at `94362a1`. Each of the
  seven findings was re-checked against the tree before anything changed: one was stale (R8 and
  resource shrinking were already on since R07), one was worse than reported (the offline queue
  could only grow), four are fixed, one is accepted with a recorded threshold, one is partial
  because telemetry cannot be wired in this environment.
- P2-01: `flushPendingActions()` snapshotted the queue, logged the count and deleted nothing.
  `SkillsExchangeRepository.drainPendingActionQueue()` now executes the supported action (the SOS
  mirror retry), retries to `maxRetries`, dead-letters `FAILED` with the payload intact instead of
  deleting an unexecuted row, retires an unknown action type the same way, and returns a
  `PendingDrainReport`. `pendingActionCount` drives the offline banner ("N update(s) waiting to
  sync"). `PendingActionDrainTest` drives all five paths.
- P2-03: `streamJobsFromFirestore()` listened to the whole `jobs` collection and had no caller -
  dead code one call from live. Deleted. The live chat listener is bounded to the last 200 messages;
  `check_query_limits.mjs` now also refuses any client `addSnapshotListener` without a limit, and
  was proved to fail on a fixture with an unbounded one.
- P2-05: all 43 callables ran on platform defaults. `functions/src/runtime.ts` declares
  `CALLABLE_RUNTIME` (60 s / 256 MB) and `PROVIDER_CALL` (120 s / 512 MB); 33 callables use
  `callable()`, 9 use `providerCallable()` and one keeps a multiline `withAppCheck({ secrets })`.
  `functions/test/appCheck.test.mjs` fails a callable site that declares neither, and asserts the
  provider preset is the longer one. Region is left to the deploy runbook and recorded as a gap.
  The two SMS triggers take `{ ...PROVIDER_CALL, secrets }`.
- P2-07: `functions/src/providerRetry.ts` retries idempotent provider reads (transport errors,
  timeouts, 429, 5xx) with exponential backoff from 250 ms capped at 2 s, full jitter, 3 attempts,
  and an `onRetry` log. Writes are never retried - a repeated payout is a second payment. Applied to
  the MoMo status query, whose per-attempt timeout dropped from 20 s to 15 s so 3 attempts plus
  backoff fit inside the 120 s provider runtime. Seven tests.
- P2-06: three sample JPEGs were 895 KB, 680 KB and 371 KB (80 percent of `res/`); re-encoded to
  68 KB, 41 KB and 16 KB, so `res/` is 181 KB across 24 files. `scripts/check_asset_budget.mjs`
  (150 KB per file, 1 MB per tree) with a selftest. A new `release-build` CI job generates a
  throwaway keystore, assembles `:app:assembleRelease` and fails unless an APK and a non-empty R8
  mapping exist: APK 6.3 MB, mapping 679,287 lines, 599.8 KB of uncompressed resources.
- P2-02 remains the one open finding: there is no Crashlytics, Performance Monitoring or alerting.
  `docs/ops/RELIABILITY_AND_PERFORMANCE.md` section 7 records the seven SLIs, proposed 28-day SLOs, the
  measurement each needs and the error-budget policy, and section 8 states that nothing is measured.
  Paging 3 is an accepted decision with the volume that would reverse it (section 6); the circuit
  breaker is a recorded omission with its reason (section 4).
- New CI plumbing, because the failures it produced were real: the release job publishes its summary
  to a `ci-metrics` branch (artefacts are unreachable from this environment), diagnostics go to
  `ci-logs-release` because two jobs force-pushing `ci-logs` erased each other, and the Android
  compile failure log is published with every `*.log`.
- Evidence: backend 318/318 (tsc clean), Android 494/494 (run 44799076234), release build green
  (run 44799912835), CI 7/7 (run 44799913154). Guards: 13 static plus 4 selftests. Docs: 30
  documents, 41 requirements (REQ-PERF-01..05). prd.json: REM-059, REM-060, REM-062, REM-063 to
  IN_PROGRESS with status_note; REM-061 stays NOT_STARTED and says why.
- Two Android failures happened in this round and both were genuine: a public property exposing the
  internal `PendingDrainReport` (only the release compile catches it) and a foreign key on
  `job_posts.assignedProviderId` that the new drain tests had guessed past.
- Not claimed: no deployment, no device, no crash/ANR/startup figure, no Baseline Profile, no
  circuit breaker, no region pinning, no Paging 3. Next: R14.

## 2026-11-20 (Prompt-4 R12 COMPLETE) - UI/UX AND ACCESSIBILITY GATE PASSED

- R12 closed on `arena/e2ab81c4-skills-exchange`. The review could not render, so its findings were
  re-checked against the code first: two were already closed (escrow in-flight states and
  `FLAG_SECURE`, both R02) and are recorded as stale rather than re-implemented.
- Screens are navigable now. `app/src/main/java/com/example/ui/a11y/Accessibility.kt` adds
  `sectionHeading`, `emergencyLiveRegion`, `announcementLiveRegion`, `describeState` and
  `minTouchTarget`, applied to the panic control, the dispatch verdict, release feedback, onboarding
  errors, the safety desk and the offline banner. `AccessibilitySemanticsTest` reads the tree: Heading
  on the role question, assertive LiveRegion on the dispatch verdict, polite on the offline banner,
  a stateDescription on the panic button. The 58 null descriptions were triaged (decorative or beside
  a label), not counted.
- Ten controls were too small to hit: a 40 dp panic button, a 28 dp auth dismiss, and eight
  `IconButton`s at 20-36 dp because an explicit `Modifier.size` overrode Material's 48 dp. All are
  48 dp, two are asserted at that floor, and a guard refuses a sub-48 dp `IconButton`.
- Contrast is measured by `ContrastTest`, not eyeballed. It found white on `IndustrialEmerald` at
  3.77:1 (now 5.48:1) and `Slate400` at 2.56:1 while painting real sentences (now a 3.5:1 graphics
  tone, 19 text usages moved to `Slate500` at 4.76:1); a later run caught `RedDanger` on its own error
  surface at 4.41:1 (now 5.24:1). The escrow sheet is rendered at a 200 percent font scale.
- Copy: 15 critical strings externalised to `values/strings.xml` with a drafted `values-sw` locale and
  a Swahili render asserted in CI. The translations are DRAFTS with no native-speaker review. The
  other 472 inline sentences are baselined by `scripts/check_ui_copy.mjs`, which fails if the number
  rises and also refuses an unlabelled `IconButton`. Luganda, Kinyarwanda and pseudo-locales are not
  started.
- The privacy sheet no longer claims a "24/7 neighborhood arbitration protocol": the desk is
  single-operator with no on-call rota, and the copy now says what happens and what to do instead.
- Evidence: Android **489/489** (run 44795261468); eleven static guards plus the UI-copy guard and its
  self-test; 29 documents; 36 requirements. Three Android runs failed before the green one, and each
  failure is fixed in the round: a missing Compose `assert` import, RedDanger at 4.41:1, and an
  ellipsis mismatch in an existing test.
- Not verified, and said so: no TalkBack, Accessibility Scanner, switch-access or screen-curtain pass;
  no native-speaker translation review; no screenshot baseline; no dark-theme contrast; no RTL; and
  nothing rendered on a device. `REM-055` to `REM-058` stay `IN_PROGRESS`. R13 is next.

---

## 2026-11-20 (Prompt-4 R11 COMPLETE) - QA GATE PASSED

- R11 closed on `arena/f11c33ea-skills-exchange`. The review
  (`review_results/prompt2/REVIEW_11.md`) said the test programme was a claim. Four of its seven
  findings were already closed by earlier rounds and are recorded as stale, not re-implemented: the
  rules suite (26 emulator tests, R07), the Compose tests (7 in 3 files, R02) and the Android CI job
  (478 tests, R01). The stale `ci.yml` header claiming that job was "intentionally absent" is fixed.
- Suites can no longer exist and never run. `functions/package.json` `test` is the glob
  `node --test test/*.test.mjs`; `scripts/check_test_registration.mjs` fails the build when a test
  file is executed by no script, when `test:coverage` covers a different set, or when CI stops calling
  a suite. Its `--selftest` plants an unregistered suite and proves the guard refuses it.
- Coverage is measured and gated. Backend `test:coverage` enforces 90 lines / 80 branches / 90
  functions against a measured 96.38 / 85.94 / 96.81 on Node 22.22.3 (a `--test-coverage-lines=99`
  run fails, so the floor is enforced). Client: JaCoCo 0.8.12, `jacocoTestReport` and
  `jacocoTestCoverageVerification` (LINE 0.20, generated code excluded), both invoked by
  `android.yml`, with the LINE total printed per run and `android-coverage` uploaded.
- The emulator handler suite grew from 5 to 19 tests (fileReport, reports queue, resolveReport,
  submitRating, getSosDispatchStatus, getSafetyMetrics); the CI step asserts `# pass 19` so a suite
  that runs nothing fails. The backend unit suite is repeated three times per PR with an identical
  pass count: 310/310 three times locally.
- Stale evidence is gone: 190 tracked artefacts (74 MB), including `build.log`, `c123_verify_*.log`,
  `diag-*.txt`, `ui-*.xml`, two 32 MB APKs and stray `res/`/`META-INF/` output, described commits that
  no longer exist. README now names the command instead of stating counts (it said 171 backend / 355
  Android against 310 / 478), and `docs/qa/TEST_STRATEGY.md` records inventory, gates, floors, flake
  policy, a critical-path matrix and seven gaps by risk.
- Beyond the findings: `check_document_map.mjs` read only one directory level, so documents under
  `docs/privacy/`, `docs/safety/` and `docs/qa/` could be added unseen. It walks the tree now: 22 to
  28 documents verified.
- Evidence: backend 310/310 three times, coverage floors met, rules 26, eleven static guards plus two
  self-tests green, traceability at 32 requirements (2 without a test). CI **7/7** (runs 44789646720
  and 44789646910): handler tests 19/19 on the emulator, Android job green with the JaCoCo steps. The
  new handler gate failed its first execution, on an assertion that treated `breachingSla` as an
  envelope field; the exact-count assertion surfaced it, and the fix is in the same round. Android's
  coverage figure is in the `android-coverage` artifact, which this sandbox cannot download, so no
  number is quoted here.
- Not verified, and said so in the docs: no instrumented device test (`app/src/androidTest` is the
  template), no coverage number for `lib/index.js`, no flake evidence for the Android or rules suites,
  no provider sandbox tests, no screenshot baseline, no load testing. Nothing is deployed. `REM-065`
  and `REM-066` stay `IN_PROGRESS` for those reasons. R12 is next.

---

## 2026-11-20 (Prompt-4 R10 COMPLETE) - SAFETY GATE PASSED

- R10 closed on `arena/a19ae51b-skills-exchange`. The review (`review_results/prompt2/REVIEW_10.md`,
  written against `aa4a0bc`) said safety was a set of screens, not records. Each finding re-checked
  before any change; two had moved under later rounds and are recorded that way rather than re-fixed:
  the client-side PIN comparison (R07) and the `0,0` sentinel on the SOS raise path (R02).
- Reports are now records. `reports.ts` owns validation, the priority ladder (`SAFETY` always P0;
  `FRAUD`/`HARASSMENT` escalate at one prior open report, the rest at two) and a forward-only triage
  state machine; `fileReport` writes the record and pages `notifications/safety_desk` for a P0;
  `getReportsQueue`/`resolveReport` are admin-gated; the rules give the reporter read access and give
  clients no write. The app files through the callable and shows the server's sentence; the new
  `SafetyReportQueueSheet` is the operator console, with a metrics line that renders "unavailable"
  rather than zeros when the read fails.
- SOS copy is honest. `sosStatus.ts` describes the recorded `dispatch` (`SENT`/`FAILED`/
  `NO_RECIPIENTS`/`PENDING`/`STALE`/`UNKNOWN`), appends "call the police or an ambulance yourself now"
  to everything that is not a confirmed send, and the view model polls while pending, shows the
  sentence in the banner and writes it to the job chat.
- Guarantor identity reuse is refused server-side (salted NIN fingerprints, last-nine-digit phone
  keys, self-guarantee, duplicate, already-used, 4th submission in <24h) and audited in
  `guarantor_intake_audit` with codes and counts only. `guarantors`/`guarantor_submissions` are
  server-only in the rules; the client may not write a guarantor row at all.
- Ratings moved to the server (`ratingsCore.ts`, `ratings/{jobId}_{raterUid}`, `worker_stats`
  aggregate in one transaction). The device keeps a copy only after the server accepts, and a refusal
  reaches the sheet as the server's own sentence.
- The invented location is gone from the failure path: `requestGpsDetection` reports no fix (no
  coordinates, no district, `isUsingCurrentLocation = false`), `GpsLocationState` no longer defaults
  to claiming a position, `LocationHelper` returns an error instead of Kampala city-centre
  coordinates, and `updateWorkerLocation` keeps the stored position when there is no fix.
- The shared PIN default is closed for existing installs: schema **v29** (`MIGRATION_28_29`) blanks
  `doorstepPin` rows still holding `'4829'`; the DDL default in the creating migration is `''`. A
  migration test proves a real PIN survives.
- CI: 7/7 green (run 44784548015). CI caught two defects that reading did not: `ReportUiState` was
  referenced as a nested class when it is top-level, and the new migration test hand-wrote a partial
  `job_posts` INSERT that violated a NOT NULL column a later migration added; the INSERT is now
  generated from the exported schema.
- Evidence: backend `npm run build && npm test` **310/310** (four new files registered in
  `functions/package.json`), rules **26** tests in CI, ten static guards pass, traceability at 30
  requirements. Client compiles and tests run in CI only (no JDK here).
- Not verified, and said so in the docs: nothing deployed, no live SMS/FCM dispatch, no operator has
  ever triaged a report, the desk is single-operator with no dual control and no on-call rota
  (`docs/safety/SAFETY_DESK_RUNBOOK.md`), the seeded demo provider rows still carry illustrative
  coordinates (demo data, never a device fix), and off-platform-contact detection (review section 6,
  no finding id) remains unimplemented. R11 is next.

---

## 2026-11-20 (R09 gate audit, PR #25) - THREE OPEN CONDITIONS CLOSED

- After the R09 merge I audited the reviewer's section 11 PASSING CONDITIONS, not just the seven
  findings. Three were not actually satisfied:
  1. `private_docs/{uid}/` is owner-writable in `storage.rules` (nothing writes there today) but was
     missing from `storagePurgePrefixes`, i.e. a person could upload a document that would outlive
     their erasure. Added, and a test asserts every owner-writable prefix is purged.
  2. "No PII in logs" rested on `scrubForLog`, which had no caller. Eleven log and persisted-report
     sites now scrub provider error bodies; `scripts/check_no_pii_logs.mjs` fails the build on an
     unmasked identifier and has a `--selftest` that proves it can fail.
  3. The brief's required evidence (data inventory: category/subject/purpose/basis/location/
     recipient/retention) did not exist. `docs/privacy/ROPA.md` now lists 16 categories and states
     five gaps, including that no DPA is claimed and provider-side copies are outside the sweep.
- `scripts/check_backup_policy.mjs` pins allowBackup=false and every excluded domain, so the backup
  finding cannot silently regress. It is a static check; no on-device restore test is claimed.
- Backend 273/273 after the new prefix test; all guards pass locally.

## 2026-11-20 (Prompt-4 R09 COMPLETE) - PRIVACY GATE PASSED

- R09 closed on `arena/e11de41e-skills-exchange` (PR #24). The review's point was that privacy was a
  document, not a control: erasure missed the worker's own chat in the resident's job, `recordConsent`
  had no caller, `exportMyData` had no entry point, nothing purged anything on a schedule, and the UI
  claimed encryption the code did not implement.
- Erasure: `deleteMyAccount` also purges the account's messages in jobs it was assigned to (matched on
  `senderId`; a name-only legacy attribution is not deleted because ownership is not provable), writes
  an `account_deletions` record with counts and retained categories, and returns a plain-language
  notice. `ERASURE_STEPS` is the published order; Auth is last and only when nothing is pending.
- Consent: the privacy sheet records a receipt and cannot claim agreement without one; third-party
  guarantor consent is a separate dated grant (`recordGuarantorConsent`), required by `firestore.rules`
  on both `guarantors` and `guarantor_submissions`; `withdrawConsent` records revocation on the receipt
  instead of deleting the proof. `scripts/check_consent_version.mjs` keeps client and server versions
  equal.
- Retention: `functions/src/retention.ts` (policy as data, legal holds, pure decision + plan), a daily
  `applyRetentionPolicy` sweep writing `retention_reports`, and undated documents retained and counted
  rather than purged. New `docs/privacy/RETENTION.md`; `docs/privacy/DSAR.md` corrected to the code.
- Data minimisation: `functions/src/pii.ts` (masking, salted fingerprint, log scrubbing, third-party
  redaction for the subject export); the reviewer's NIN verification now stores `ninMasked` and
  `ninFingerprintHash`, both admin-only in rules.
- Evidence: backend 272/272, Firestore rules 24/24, seven CI checks green (run 44766861805). CI caught
  a test that proved the wrong rule (denials asserted after creating the document) - fixed by ordering.
- Not claimed: deployment, the sweep firing, Storage purge against a real bucket, backups, and any
  regulator/DPA/provider-sandbox claim (all UNVERIFIED). REM-037 stays IN_PROGRESS by decision.

## 2026-11-20 (Prompt-4 R08 COMPLETE) - PAYMENTS GATE PASSED

- R08 closed on `arena/5eb05553-skills-exchange`. The review's verdict was that the platform kept
  "bookkeeping that looks like payment": the release marked the worker paid and wrote a QUEUED
  `momo_payouts` record that nothing read; the wallet existed only in Room; the fee was a client
  estimate; and no sweep ever compared the platform with the provider.
- The escrow release now calls the provider through `initiatePayout` BEFORE it marks the job
  released. 202 -> PAYOUT_PENDING with a server-minted reference; anything else throws and leaves the
  escrow funded. A provider failure can no longer look like a completed payment.
- One money core: `submitDisbursement` is the only code that talks to the disbursement provider. The
  release, the material advance and the wallet cashout are thin front ends; the idempotency gate is
  scoped by payoutKind, so an advance no longer blocks the release it funds, and a legacy
  `momo_payouts` record is reported as PAYOUT_UNCONFIRMED rather than assumed paid.
- The wallet left the phone: `wallet_entries` + `wallets/{uid}` hold the ledger and the balance,
  `getWallet` / `requestWalletCashout` / `cancelWalletCashout` decide everything server-side, and a
  cashout reserve is atomic with the balance. Minimum UGX 5,000, max UGX 2,000,000 and three requests
  a day, verified destination only, and a number changed inside 24 hours must be re-verified.
- Material advance: authorize first, then claim the slot in a transaction. The amount is half of
  `job.materialsSubtotal` from the job document and the payee comes from `users/{workerId}`. The old
  path could never pass its own validator (it compared half the materials with the labour total), so
  every honest advance failed; `expectedAmountUgx` fixes that.
- The fee is ledgered: one immutable `platform_fees/{FEE-<jobId>}` per release, validated so labour +
  materials + fee equals what was collected. Worker gets labour, platform keeps the fee.
- Reconciliation: hourly `reconcilePayments` and `reconcileRefunds` settle what the provider confirms,
  flag amount disagreements for a human and write immutable reports. Refunds are polled, and a
  partial refund reduces the escrow while keeping the remainder payable.
- Evidence: backend 250/250 (48 new tests across wallet, material advance, fee ledger, reconciliation,
  payout core and refund status), rules 17 -> 20 emulator tests, callables 30 -> 34 all App Check
  wrapped, seven static guards pass. Client suite not run here (no JDK); CI runs it.
- Not verified: no MTN sandbox call was ever made, no deploy, the sweeps have never run against real
  data, and a release still pays Mobile Money directly - so its wallet line is a statement
  (`withdrawable: false`), not a spendable balance. Crediting it would let the same shilling be
  withdrawn twice; what funds a withdrawable balance is the open product decision.

## 2026-11-20 (Prompt-4 R07 COMPLETE) - APPLICATION SECURITY GATE PASSED

- R07 gate passed on `arena/503811fb-skills-exchange` (PR #22). Android run 44758119411 green
  (7/7 checks), backend 202/202 on run 44758119327, and a new CI job - "Firestore rules tests
  (emulator)" - green in 32s. Client suite: the readable XML from the preceding run of the same test
  set totals 466 cases; its two failures were an error in a new policy test, fixed before the green
  run, so 466 tests, 0 failures.
- Both critical findings closed. The doorstep PIN is server-held: salted SHA-256 in
  `job_secrets/{jobId}` (no client, admin included, may read it), constant-time comparison, five
  attempts then a fifteen-minute lockout, and the success path is the only way a job starts. The
  local comparator, the `4829` default and the worker's view of the PIN are gone. Account erasure
  regained owner-delete rules with a fresh sign-in for users, worker_kyc, worker_training and
  providers.
- Escrow can no longer be forged at the rules layer: release timestamps, payout fields and PIN
  material are pinned, terminal escrow outcomes and priced amounts after funding are Admin-SDK-only,
  and the client mirrors jobs with a merge that withholds exactly those fields.
- App Check is enforced on all 28 callables and installed in the client; avatars now need a session;
  the release build has R8 and resource shrinking.
- CI again found what reading did not: a new policy test assumed escrow and money withholding were
  independent.
- Not verified: no deploy (production rules unchanged), App Check has never minted a token, no
  release APK was built, Storage rules are only structurally checked, no on-device bypass attempts.
  R08 is next.

---

## 2026-11-20 (Prompt-4 R06 COMPLETE) - AUTHENTICATION & IDENTITY GATE PASSED

- R06 gate passed on `arena/2029ee23-skills-exchange` (PR #21). Android run 44752473651 green (6/6
  checks), backend 190/190 on run 44752473672. The readable per-test XML from the preceding run of the
  same test set totals 447 cases; its single failure was a bug in one of the new static scans, fixed
  before the green run, so the suite is 447 tests, 0 failures.
- All six findings closed. Deletion is now server-authoritative: `deleteMyAccount` purges Firestore and
  Cloud Storage (`users/{uid}/`, `avatars/{uid}/`, `jobs/{jobId}/`) with counted reports, refuses a
  missing or stale `auth_time`, and the client deletes the Firebase Auth user only on a complete purge.
  The dialog is state-driven, names the photos it removes, and offers in-app re-authentication (Google
  re-consent or SMS code). Google sign-in links to the existing account instead of creating a second
  uid; a collision is shown as text. Logout and deletion delete the FCM token locally and server-side.
  The Google web client id comes from build config, and an unset id disables the button with an
  explanation instead of launching an empty flow.
- CI again found what reading did not: a non-suspend teardown calling suspend functions, and a static
  scan that matched the helper's own suffix guard.
- Not verified: no Firebase project, device or `firebase deploy`, so live re-authentication, linking,
  revocation, `user.delete()` and Storage deletion against a real bucket remain UNVERIFIED; REM-025
  stays IN_PROGRESS because its required E2E link log cannot be produced here. R07 is next.

---

---

## 2026-11-20 (Prompt-4 R15 COMPLETE) - DOCUMENTATION AND TRACEABILITY GATE PASSED; PROGRAMME CLOSED AT 15/15

- R15 landed on `arena/9287401d-skills-exchange`, based on `39d9043`. CI run 44871206306 was 6/6 green
  (backend 318/318, handler tests, rules tests, supply chain, documentation checks, secret scan) and
  Android run 44871206321 was 2/2 (compile and 494 unit tests behind the lint gate; release build with
  R8). Three of the six findings were live, two were stale, and one was worse than reported.
- The status file was the main problem. It had three spellings for finished (completed 112, COMPLETED 16,
  DONE 9), and the 112 `completed` stories rested on `verified_by: code_inspection` - exactly the claim
  this programme watched fail for escrow release (R02), account deletion (R06), the doorstep PIN (R07),
  the offline queue (R13) and reports (R10). All 112 are now UNVERIFIED, each with the reason written in;
  29 stories are DONE with an `evidence:` note; 26 are IN_PROGRESS, 10 VERIFICATION_PENDING, 8
  NOT_STARTED. The completion count fell from 137 to 29 on purpose.
- New guards, each with a selftest and wired into `Documentation checks`: check_story_status.mjs (one
  vocabulary, evidence required for DONE, a reason required for UNVERIFIED, and TASKS.md cross-checked
  row for row - 41 of 73 rows had drifted), check_story_coverage.mjs (all 27 story areas against the
  coverage table, plus requirement_file.md section 17 group rows - 6 of 15 were wrong), and
  check_onboarding_docs.mjs (no Windows absolute path, no "setup is not required" claim, CI named).
- docs/traceability.md now maps 49 requirement ids and adds a coverage table over all 27 story areas;
  three areas that had code and tests but no row got one (chat, disputes, map fallback). Two requirements
  still have no automated test and the matrix says so.
- AGENTS.md no longer promises "No environment setup is required", no longer pins D:/ JDK paths (R01
  deleted them), and no longer tells agents to suppress a "no JDK" blocker - missing JDK is a reportable
  blocker and CI is the compiler of record. README_AI.md and README.md follow; the onboarding guard
  refuses a regression. DECISIONS.md gained D-2026-11-20-13 and D-2026-11-20-14 and marks D-2026-09-27-1
  superseded.
- The root gave up 22 files: fix/inspect/update scripts, a stray root package-lock.json, two audit dumps
  moved to review_results/archive/, and dependency-report.json which our own supply-chain script wrote.
  check_repo_hygiene.mjs now refuses a root file that is neither a document nor a build/config file.
- Not verified: nothing deployed, no device, no Firebase project, no provider sandbox. SLOs, provider
  behaviour and the rollback drill remain exactly as R13/R14 left them - written, not executed. The
  project is not production-ready and no document may say it is.
- Programme state: fifteen reviewers, R01-R15 implemented and merged, none deployed. The repository flips
  private after this round; there is no next reviewer.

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

## 2026-11-24 — Kampala pilot readiness audit (target 2027-03-22)

Current decision: **NO-GO on available evidence**. The source-backed journey trace and pilot gate register are
in `docs/triage/KAMPALA_PILOT_READINESS_2027-03-22.md`. Scope remains audit/planning only; no application source,
production configuration, feature path, or live data was changed. Preserve the pre-existing dirty-worktree
baseline and owner edits.

Fresh local checks on the current worktree: Functions TypeScript build and freshness pass; Functions
unit/callable suite **3018/3018** passes; Functions lint and configured coverage thresholds pass (95.38% lines,
90.53% branches, 95.04% functions); root CI/workflow and catalogue checks pass; Storage structural and static
denial assertions pass. These checks are not Android, Firestore/Storage emulator, device, provider, deployment,
legal, or field acceptance. Java/JDK and Firebase CLI were absent; none of those gates was run.

Readiness blockers: local seeded provider cards assert approved/verified status while not being real local
supply; worker activation depends on KYC plus trusted training evidence and the training review path is not
field-verified; the location-without-GPS dispatch outcome and full resident/worker journey need acceptance;
Mobile Money APIs, escrow/fund holding, automated collection verification, refunds and payouts are deferred;
the retained 10% worker deduction is not evidence of a fee collected from a cash-settled job. Legal/privacy,
reviewer operations, release signing, emulator/device tests and supervised field rehearsal remain open.

The pre-audit PRD had `last_updated: 2026-12-26`, future relative to the audit clock, and its top-level
`completed_stories` list does not reconcile to story-object statuses. The PRD project readiness/date metadata
was updated for this audit only; no story was removed or reclassified, no prior decision was rewritten, and
D-48 remains unchanged. D-86 records the payment scope additively. Continue with G0 scope/provenance, G1 real
supply, G2 trusted worker activation and G5 legal/privacy before scheduling the connected non-money journey.
There are 90 days to the proposed 22 February implementation cutoff and 28 days for acceptance before the
22 March target. No readiness upgrade is inferred from local tests.

## 2026-11-24 — Fresh source revalidation and focused audit-classification fix

Current branch `arena/15535ed2-skills-exchange` is pinned by the session. The source/test snapshot for this
revalidation was code commit `48a914ce9080e5288e1fadbbf1163c8c3f5cb647`; the tracker/readiness documentation
was initially committed as `04f55ab71384bcdab36c9d802b633756f98fe05a`. The latest fetched `origin/main` is
`aac20b26c63d399c28040f12a249f8e10b7c43e2`; local `48a914ce` is not an ancestor of it. GitHub reports PR #289
**MERGED** at that commit, despite the latest session note saying `pr_open`. The API's `mergedAt` value is
2026-12-29, future-dated against the 2026-11-24 audit clock; use the reported state and SHA, not that timestamp,
for chronology. No merge/reopen/revert was attempted in this cycle. A separate clean integration worktree was
not created. At the initial tracker commit, code `48a914ce` and documentation `04f55ab` were local/unpushed;
no new integration PR was opened.

Current PRD census, computed from `prd.json` story objects: **403 unique stories, 235 DONE, 168 non-DONE**;
raw statuses are 22 IN_PROGRESS, 15 IMPLEMENTING, 15 TESTING, 31 VERIFICATION_PENDING, 8 UNVERIFIED,
4 BLOCKED and 73 NOT_STARTED. Exact incomplete P0/P1 are 52/59. The top-level `completed_stories` list has
113 unique IDs vs 235 DONE story objects (9 listed IDs are not DONE; 131 DONE objects are absent). `prd.json`
`last_updated` is 2026-11-24. No PRD/requirement story status or history was changed. There are 385 normalized
dependency references, no missing IDs, 83 unfinished stories with an unfinished dependency and 85 without one;
`GAP-002` and `GAP-003` form a dependency cycle. Further source/history inspection found `REM-101` marked DONE
and `docs/SKILLS_EXCHANGE_REMAINING_WORK.md:18-19` calling both stories CLOSED/WIRED, while the canonical PRD
objects remain VERIFICATION_PENDING and `REM-101` expressly excludes real-Firebase proof. Preserve the PRD
statuses; treat the pair as coupled until owner/history review resolves the reporting conflict. See
`docs/triage/KAMPALA_PILOT_EXECUTION_TRACKER_2026-11-24.md` for all 168 rows, row-level evidence and next actions.

Fresh source revalidation supersedes the earlier report's claim that every fresh local database seeds eight
approved fake provider cards. No production `seedInitialDataIfNeeded()`/`initialProviders` producer was found;
the current Room browse DAO excludes legacy IDs `prov_1`–`prov_8`. The provider feed is local Room and no shared
Firestore directory-list read was found in the current Android source search. The real blocker is an unevidenced
shared provider directory and no consented Kampala worker cohort. The server activation path checks canonical
KYC approval and trusted training completion; training APPROVE remains refused until a trusted course/attendance
evidence source exists. Two guarantors remain required. No real worker record or activation was created.

**Completed focused subtask (not the full SAFETY-011 story):** removed `getSosQueue` from `READ_ONLY`; added
checker invariants against sensitive-read/read-only and mutation/read-only overlap and a regression test.
Commit `48a914ce9080e5288e1fadbbf1163c8c3f5cb647` changed only
`scripts/check_admin_audit_written.mjs` and `functions/test/adminAuditClassification.test.mjs`.
The PRD story remains VERIFICATION_PENDING. Full field-by-field sensitive-read review and emulator acceptance
remain open.

Prior SOS-fix cycle checks: focused tests 18/18; Functions `npm test` 3074/3074, build and lint PASS; admin audit
guard PASS (17 mutating / 18 sensitive reads / 11 read-only / 53 gated); PRD status/coverage/traceability guards
PASS; secret scan PASS. In the current tracker cycle, focused KYC/correction/guarantor tests passed 99/99 and
reviewer/audit/capability tests passed 71/71; stale-claim, story-status/coverage/traceability, strict 168-row
tracker, admin-audit-classification and whitespace checks passed. Those are Node/source-wiring/FakeFirestore
checks, not Firebase emulator or Android execution. Dashboard npm audit reports
0 vulnerabilities; Functions audit reports 29 moderate, 0 high/critical; no breaking upgrade applied. No Java,
Firebase CLI, or adb is installed. No Firebase/Storage emulator, Android build/device, deployment, Vercel preview,
legal review, SMS/FCM delivery, field test, backup restore, or production operation was performed. Vercel
operator-preview has no env vars or deployments. Kampala remains **NO-GO**; preserve ADMIN-001 UNVERIFIED,
AUDIT-ADMIN-WEB BLOCKED, and REM-132 IN_PROGRESS.
