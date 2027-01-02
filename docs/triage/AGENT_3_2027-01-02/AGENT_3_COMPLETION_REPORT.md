# Agent 3 Completion Report — Skills Exchange `FULL-006`–`FULL-061`

**Date:** 2027-01-02 (UTC)
**Agent assignment:** Agent 3, exclusive owner of exactly the 56 PRD stories `FULL-006` through `FULL-061`.
**Repository:** `oloyaisaac/skills-exchange` at `/home/user/skills-exchange`
**Branch:** `arena/0031b87b-skills-exchange` (current Arena branch; the audit snapshot named `arena/15535ed2-skills-exchange`, a different Arena branch — see revalidation note)
**HEAD:** `c2b893f413829c6d63adc8febaf717e8c2c9b535`
**PRD SHA-256 (start and end):** `440322a639c0fb941cf83bcc4337fea28750083a1664b0b704d805148a39740e` (identical to the 2027-01-02 audit; `prd.json` was never modified)
**Post-merge status:** the first slice (FULL-045 + this report) was merged to `main` as PR #297 (merge commit `fbcae9d2ebab0d5df250d60ea0cd50005ca0c97d`, 2027-01-02T12:04:23Z) after CI, Android build and CodeRabbit all passed. A second increment (real-Firestore emulator evidence for FULL-045) is described in §3.1 and is tracked in its own PR.

## 1. Revalidation and provenance

| Item | Value |
|---|---|
| Repository | `/home/user/skills-exchange` (`oloyaisaac/skills-exchange`) |
| Branch | `arena/0031b87b-skills-exchange` |
| HEAD | `c2b893f413829c6d63adc8febaf717e8c2c9b535` |
| Base commit named in branch note | `c2b893f413829c6d63adc8febaf717e8c2c9b535` (matches) |
| `prd.json` SHA-256 | `440322a639c0fb941cf83bcc4337fea28750083a1664b0b704d805148a39740e` |
| Audit-recorded PRD SHA-256 | `440322a639c0fb941cf83bcc4337fea28750083a1664b0b704d805148a39740e` (match) |
| Initial `git status` | `nothing to commit, working tree clean` |
| Final `git status` (before commit) | modified `.github/workflows/ci.yml`, `docs/DOCUMENT_MAP.md`, `functions/src/accountDeletionJobs.ts`, `functions/src/index.ts`; untracked `functions/test/callables/accountDeletionScope.test.mjs`, `docs/triage/AGENT_3_2027-01-02/` |
| Pre-existing dirty changes | None. The working tree was clean, so no user/agent change was overwritten, reset, stashed or discarded. |

**Discrepancy note.** The audit inventory named the `arena/15535ed2-skills-exchange` branch. The current
session branch is `arena/0031b87b-skills-exchange`; both point at the same base commit and the PRD hash is
identical, so every assigned ID, title, status, dependency and acceptance criterion reconciles exactly to
the current `prd.json`. No story data was stale relative to the audit snapshot.

**Environment actually available.** Node `v22.22.3`, npm `10.9.8`. No `java`/`javac`, no Gradle, no Android
SDK, no `adb`, no Firebase CLI/Emulator. Root `yaml` and `functions/` dependencies were installed with
`npm ci` so the locally runnable Node suites and guards could execute.

**Preservation compliance.** `prd.json`, `requirement_file.md`, `DECISIONS.md`, `AGENT_STATE.md`, `TASKS.md`,
`CHANGELOG.md` and every other agent's scope were left untouched. No story ID, field or status was changed
in `prd.json`; all 168 non-DONE statuses are preserved exactly. No DONE status was claimed.

## 2. What was actually implemented this session

**One safe, unblocked, non-money slice was implemented: `FULL-045` (Server-discovered deletion).**

Before: `deleteMyAccount` built its erasure scope from a caller-supplied, capped `jobIds` list
(`requestedJobIds.slice(0, 200)`). A posted job the caller omitted kept its Storage photos, chat messages
and job document, so a client-supplied capped list could not define the erasure scope.

After:
- `functions/src/accountDeletionJobs.ts` gains a shared, read-only, bounded (50-row cursor pages, 200 per
  role) server discovery helper and two named inventories: `discoverPostedJobIds` (`postedByUid`) and
  `discoverAssignedJobIds` (`assignedProviderUid`). Each returns `{ok: true, jobIds}` or
  `{ok: false, reason: "read_failed" | "too_many_jobs"}`.
- `functions/src/index.ts` (`deleteMyAccount`) resolves **both** inventories **before** writing the
  deletion lock. If either discovery cannot read the complete inventory it throws `failed-precondition`
  with `DELETION_SCOPE_UNAVAILABLE` and removes nothing. The posted list is authoritative and the
  optional client-supplied `jobIds` are still accepted (backwards compatible) but only merged after
  verifying `postedByUid == uid`, so they can never shrink the scope or delete a foreign job. The
  assigned list replaces the old hard `.limit(200)` message-purge query: the account's own messages in
  jobs it was assigned to are purged, while the other party's messages, job document and Storage are kept.
- New test file `functions/test/callables/accountDeletionScope.test.mjs` (10 tests): posted/assigned discovery
  ordering and role filtering, overflow fail-closed, read-failure fail-closed, a callable-level test proving
  a terminal posted job the caller never listed is purged while a caller-supplied foreign job survives, a
  callable-level test proving assigned-job own-messages are purged while the other party's messages and job
  survive, page/budget constants, and source-contract checks that both discoveries precede the deletion lock
  and any caller-supplied ids.

### 2.1 Second slice — `FULL-028` (durable notifications): bounded push outbox

Before: `sendUserPush` was fire-and-forget. A push no registered device accepted produced one
`console.info` line and nothing else, so an offline user simply never received a live dispatch offer and
the server could not tell a delivered notification from a dropped one. SMS already had this
(`messaging/queue.ts`, `messaging/deliveryTracking.ts`); push had neither durable state nor a truthful
outcome.

After:
- `functions/src/pushOutbox.ts` (new) owns the decision and the persistence shape, and never sends:
  `pushDeadlineAt` (the notification's own expiry, capped by the same 60 minute envelope TTL),
  `pushOutboxId` (content-derived id, so a retry updates one row instead of piling up duplicates),
  `shouldRetryPush`, `pushAttemptPatch`, `recordPushAttempt`, `sweepPushOutbox`.
- `functions/src/index.ts`: `sendUserPush` now calls the extracted `deliverPushToDevices` (the only FCM
  transport call, recipient re-resolved from registered devices, no topic fallback) and records the
  outcome when it is not `accepted`; the outbox write is best-effort and can never fail the business
  action that triggered the notification. A new scheduled function `sweepPushOutbox` (`every 5 minutes`)
  retries due records and deletes them when delivered or expired.
- `functions/src/retention.ts`: a `push_outbox` policy row (1 day, PURGE) as the backstop if the sweep
  is not running, plus `docs/privacy/RETENTION.md` and a new `docs/privacy/ROPA.md` row 19. The
  collection has no client rule, so it is server-only by default deny.

Bounded on every axis, and deliberately not an audit record: 3 attempts, 2 minute backoff, the
notification's own deadline, 100 records per sweep, and the record is deleted (not anonymised) because
it exists only to re-send text that has expired.

This is a **durable-delivery slice**, not a financial change, and it does not claim device evidence.

This is a **bounded privacy/erasure fix**, not a financial change. It does not touch payments, provider
calls, escrow, refunds or payouts.

## 3. Verification actually executed (exact commands and results)

Environment: Node `v22.22.3`, npm `10.9.8`; `functions/node_modules` and root `node_modules` installed by `npm ci`.

| Command (cwd) | Result |
|---|---|
| `npm ci` (repo root) | OK — `yaml` installed |
| `npm ci` (`functions/`) | OK — 582 packages |
| `npm run build` (`functions/`) | exit 0 (TypeScript `tsc`) |
| `npm test` (`functions/`) — **before edits** | `# tests 3266`, `# pass 3266`, `# fail 0`, `# skipped 0` |
| `npm test` (`functions/`) — **after edits** | `# tests 3276`, `# pass 3276`, `# fail 0`, `# skipped 0` (+10 new) |
| `node --test test/callables/accountDeletionScope.test.mjs` | 10/10 pass |
| `npm run test:callables` | `# tests 777`, `# pass 777`, `# fail 0` |
| `npm run test:coverage` (pure-core `test/*.test.mjs`) | exit 0; all files 95.39% lines / 90.01% branches / 95.20% functions |
| focused 27-file run (refund, collection evidence/status, dispatch, kyc, retention, FULL-051–061) | `# tests 375`, `# pass 375`, `# fail 0`, `# skipped 0` |
| `npm run lint` (`functions/`) | exit 0 |

Guards (repo root), all exit 0: `check_build_freshness`, `check_test_registration`, `check_test_imports`,
`check_suite_counts`, `check_continuous_execution_register`, `check_repo_hygiene`, `check_story_status`,
`check_story_coverage`, `check_document_map`, `check_doc_links`, `check_documented_commands`,
`check_no_pii_logs`, `check_contracts_are_called`, `check_module_boundaries`, `check_query_limits`,
`check_orphaned_exports`, `check_traceability`, `check_readme_claims`, `check_architecture_guards`,
`check_ci_integrity`, `check_workflow_structure`, `check_client_server_fee_parity`,
`check_prohibited_services_parity`, `check_pinned_fields_parity`, `report_coverage_transparency`,
`report_coverage_transparency --check-docs` (documents agree with tree: 5 docs, 18268/46836 compiled lines, 39.0%).

`check_suite_counts` required updating two CI pins for the ten new callable tests:
`.github/workflows/ci.yml` `# pass 3266` → `# pass 3276` (full suite) and `# pass 767` → `# pass 777` (callable subset).
No guard, floor or assertion was weakened.

**Not run (unavailable infrastructure):** Firestore/Storage/Auth Emulator, Android compile/unit/instrumentation,
device acceptance, deployment, provider calls, legal review. These are not claimed.

### 3.1 FULL-028 verification (this turn)

| Command (cwd) | Result |
|---|---|
| `npm run build` (`functions/`) | exit 0 |
| `npm run lint` (`functions/`) | exit 0 |
| `node --test test/pushOutbox.test.mjs test/callables/pushOutboxFlow.test.mjs` | 12/12 pass |
| `npm test` (`functions/`) | `# tests 3306`, `# pass 3306`, `# fail 0` (2528 pure-core + 778 callables; after merging `origin/main` PR #298) |
| `npm run test:callables` | `# tests 778`, `# pass 778`, `# fail 0` |
| `npm run test:coverage` | exit 0; all files 95.43 % lines / 90.05 % branches / 95.03 % functions; `pushOutbox.js` 98.38 % lines (162-164 are the catch-path lines the pure suite cannot drive) |
| `node scripts/check_suite_counts.mjs` (root) | OK — 3306 unit, 778 callables, 317 handler emulator tests (CI pins and `docs/qa/TEST_STRATEGY.md` updated to match) |
| `node scripts/check_pure_suite_isolation.mjs` | pass (158 pure-core files, none loading the entry point) |
| `node scripts/check_query_limits.mjs` | pass after adding the `.where("nextAttemptAt","<= now)` filter — the guard correctly rejected a filtered-less `limit()` sweep |
| `node scripts/check_retention_targets.mjs` | pass (11 policy rows, including the new `push_outbox`) |
| `node scripts/report_coverage_transparency.mjs --check-docs` | OK (5 docs, 18433/47340 compiled lines, 38.9 %) |
| all 147 `scripts/check_*.mjs` | 146 pass; `check_lint_report.mjs` fails only for the missing Gradle lint report (infrastructure) |

`functions/test/handlers/pushOutbox.emulator.mjs` adds two real-Firestore cases for the outbox (one
notification is one row after a repeat send; due/expired transitions delete rather than accumulate).
They run in the `functions-handlers` CI job, whose handler pin moved 315 → 317 (and the same numbers in
`docs/qa/TEST_STRATEGY.md`).

Two CI-only failures on this increment were diagnosed from the repository's own `ci-logs-handlers` branch
and fixed, and both are recorded here because each was a real assertion about real behaviour:
(1) the first run's emulator case wrote 1970 timestamps, which the new `push_outbox` retention row purges
older than a day while the handler suites share one emulator — the timestamps are now the real clock;
(2) a repeated send of the same notification re-arms the backoff from its own write time, so a sweep at
the first attempt's backoff is correctly not due — the case now measures from the second write.

`origin/main` moved while this branch was open (PR #298 from another work package). The merge conflict
was in the shared count pins and `docs/qa/TEST_STRATEGY.md`; both were re-derived from a full local run
of the merged tree (3306 unit / 778 callables / 317 handler) rather than picked from either side, and
all guards were re-run green afterwards.

**Not run locally:** the outbox against a real Firestore emulator or FCM — CI executes the emulator
suite; only the module import and the deliberate emulator-host assertion were checked here. The scheduled
function's dispatch itself is verified by the source contract in `pushOutboxFlow.test.mjs`.

### 3.2 Second increment (FULL-045) — real-Firestore emulator evidence (earlier this turn)

FULL-045's fake-Firestore tests prove behaviour, not the queries against the real SDK. The emulator
harness could not run locally (no Java/Firebase emulator), so the emulator case was written for CI and is
executed by the `functions-handlers` job, which starts the Firestore emulator.

New file `functions/test/handlers/accountDeletionScope.emulator.mjs` (3 cases, counted by
`check_suite_counts.mjs`):

1. `discoverPostedJobIds` / `discoverAssignedJobIds` separate the two inventories on the real emulator,
   including a job where the subject is both poster and assignee, and a foreign job in neither inventory.
2. 201 posted jobs -> `{ok:false, reason:"too_many_jobs"}` while the assigned inventory is empty and
   `ok:true` (overflow fails closed per role).
3. Exactly one full page (50 rows = `DELETION_JOB_PAGE_SIZE`) issues a follow-up read and returns the
   complete page instead of truncating at the boundary.

Consequential pin/doc updates required by `check_suite_counts.mjs` (the guard failed until they matched):
`.github/workflows/ci.yml` handler pin `# pass 312` -> `# pass 315`; `docs/qa/TEST_STRATEGY.md` quoted
counts 312 -> 315 (Callable handlers row, `functions-handlers` step text, emulator-integration row) and
767 -> 777 callable tests. No assertion, floor or gate was weakened.

| Command (cwd) | Result |
|---|---|
| `npm run build` (`functions/`) | exit 0 |
| `npm test` (`functions/`) | `# tests 3276`, `# pass 3276`, `# fail 0`, `# skipped 0` |
| `node --test test/callables/accountDeletionScope.test.mjs` | 10/10 pass |
| `npm run test:callables` | `# tests 777`, `# pass 777`, `# fail 0` |
| `npm run lint` (`functions/`) | exit 0 |
| `node test/handlers/accountDeletionScope.emulator.mjs` (no emulator) | fails at the deliberate `FIRESTORE_EMULATOR_HOST` assertion — proves the import graph resolves and that it cannot run without the emulator |
| CI `Backend handler tests (Firestore emulator)`, run 53296412252 | **pass** — 315 handler tests, 0 fail, including the 3 new FULL-045 cases |
| `node scripts/check_suite_counts.mjs` (root) | OK — 315 Backend handlers, 3276 unit, 777 callables |
| all 147 `scripts/check_*.mjs` (root) | 146 pass; `check_lint_report.mjs` fails only because `app/build/reports/lint-results-debug.xml` needs Gradle/Java (pre-existing, infrastructure) |

**Emulator execution (CI, not local).** The suite cannot run in this sandbox (no Java/Firebase emulator), so
`firebase emulators:exec` ran it in the `functions-handlers` job:

- First run (`53295711404`, job `165049931818`) **failed at import time**: `admin.firestore()` was called
  without an initialized app (`FirebaseAppError: The default Firebase app does not exist`), unlike the
  `functionsTest(...)`-based files. The log was published to the repository's `ci-logs-handlers` branch and
  read back; 313 tests, 312 pass, 1 file-level failure.
- Fix: the file now follows the existing standalone-emulator convention — named `admin.initializeApp({projectId}, …)`,
  `FIRESTORE_EMULATOR_HOST` and `demo-` project assertions, `app.delete()` in `after`.
- Second run (`53296412252`, job `165052164204`) **passed**: the `Backend handler tests (Firestore emulator)`
  check is green, which requires `# pass 315` and `# fail 0` on that suite. The three new FULL-045 cases
  therefore executed against a real Firestore emulator, not only against `FakeFirestore`.

This is CI-emulator evidence, not device/staging acceptance, and it does not make the story DONE.

## 4. D-86 payment boundary

D-86 (`D-2026-11-24-86`) was treated as a hard stop. No provider/API call, collection request, collection
status polling, escrow/fund holding, refund, payout, disbursement or reconciliation that could imply live
financial action was implemented, enabled or executed. The current hard-coded gates were verified read-only:

- `functions/src/index.ts`: `OUTBOUND_PAYOUTS_ENABLED = false`, `REFUNDS_ENABLED = false`,
  `COLLECTION_REQUESTS_ENABLED = false`, `COLLECTION_PROVIDER_STATUS_QUERIES_ENABLED = false`,
  `VERIFIED_REFUND_STATUS_SUPPORTED = false`.
- `requireRefundsEnabled()` throws unless `REFUNDS_ENABLED && VERIFIED_REFUND_STATUS_SUPPORTED`;
  `requireOutboundPayoutsEnabled()` throws unless `OUTBOUND_PAYOUTS_ENABLED`.

Payment-related stories (FULL-006…FULL-020) received only read-only contract review/documentation; their
existing fail-closed modules (`refund.ts`, `refundReservation.ts`, `refundStatus.ts`, `payoutReservation.ts`,
`advanceReservation.ts`, `feeLedger.ts`) were inspected but not enabled or extended. The 10% worker deduction
remains a product concept only; `CASH_SETTLEMENT_ACKNOWLEDGED` remains an acknowledgement, not proof of payment.

## 5. Per-story ledger (all 56 assigned IDs)

Statuses and titles are read from the current `prd.json`. "Outcome" separates code completion from verification:
**Implemented this session** = code + local Node tests; **Already implemented** = source/tests pre-existed and
local suite passes; **Partially implemented** = source exists but the story's acceptance evidence is not
complete; **D-86 stop** / **BLOCKED** / **Owner-decision** / **External/device/infrastructure** = not advanced,
with the exact blocker.

| ID | PRD title | Status | Priority | Depends on | Outcome | Evidence / blocker |
|---|---|---|---|---|---|---|
| FULL-006 | Collection failure recovery | NOT_STARTED | P0 | FULL-003,FULL-005 | D-86 stop | Collection failure recovery is provider/collection scope; D-86 forbids provider calls and automated collection verification. Existing fail-closed collection code reviewed; gates off. No money/provider work done. |
| FULL-007 | Real MoMo verification | BLOCKED | P0 | FULL-002,FULL-004,FULL-005,FULL-006 | BLOCKED (D-86 + provider) | No authorized provider credentials/project; real MoMo lifecycle unverifiable. BLOCKED per PRD; D-86 remains in force. |
| FULL-008 | Automatic reconciliation | NOT_STARTED | P0 | FULL-001,FULL-006 | D-86 stop | Automatic reconciliation is explicitly in D-86 stop list (reconciliation that could imply live financial action). Not implemented. |
| FULL-009 | Manual reconciliation | NOT_STARTED | P0 | FULL-008 | D-86 stop + operator decision | Manual reconciliation is money recovery and needs operator authorization/architecture. Not implemented. |
| FULL-010 | Refund eligibility | TESTING | P0 | FULL-001,FULL-005 | Already implemented (TESTING) | refund.ts fail-closed eligibility implemented; local refund/collectionEvidence tests pass. REFUNDS_ENABLED=false. No provider/verification; NOT DONE. |
| FULL-011 | Refund idempotency | NOT_STARTED | P0 | FULL-010 | D-86 stop | Refund idempotency is money scope. refundReservation.ts exists behind REFUNDS_ENABLED=false; reviewed only. |
| FULL-012 | Refund execution | NOT_STARTED | P0 | FULL-011 | D-86 stop | Refund execution is money movement; REFUNDS_ENABLED=false. Not implemented. |
| FULL-013 | Refund status verification | BLOCKED | P0 | FULL-012 | BLOCKED (D-86 + adapter) | No verified refund-specific provider adapter; collection query is not refund evidence. Gates off. BLOCKED per PRD. |
| FULL-014 | Refund recovery | NOT_STARTED | P0 | FULL-013 | D-86 stop | Refund recovery is money scope; not implemented. |
| FULL-015 | Atomic refund effects | NOT_STARTED | P0 | FULL-014 | D-86 stop | Atomic refund effects are money scope; not implemented. |
| FULL-016 | Payout execution | NOT_STARTED | P0 | FULL-001,FULL-020 | D-86 stop | Payout execution is money movement; OUTBOUND_PAYOUTS_ENABLED=false. Not implemented. |
| FULL-017 | Payout recovery | NOT_STARTED | P0 | FULL-016 | D-86 stop | Payout recovery is money movement; OUTBOUND_PAYOUTS_ENABLED=false. Not implemented. |
| FULL-018 | Material advances | BLOCKED | P0 | FULL-016,FULL-017 | BLOCKED (D-86 + D-2026-11-24-51) | Material advances need owner advance-offset decision and D-86. BLOCKED per PRD. |
| FULL-019 | Atomic dispute settlement | NOT_STARTED | P0 | FULL-010,FULL-016 | D-86 stop | Atomic dispute settlement excludes concurrent money movement; money scope. Not implemented. |
| FULL-020 | Financial ledger | NOT_STARTED | P0 | FULL-001,FULL-005,FULL-015 | D-86 stop | Financial ledger reconciles movements; D-86 stop. feeLedger.ts exists; not enabled. |
| FULL-021 | Authoritative quotes | IMPLEMENTING | P1 | FULL-001 | Already implemented (IMPLEMENTING) | Server quote lifecycle + Android receipts implemented; local build/tests pass. Android/emulator/provider acceptance not run here. |
| FULL-022 | Quote submission | IMPLEMENTING | P1 | FULL-021 | Already implemented (IMPLEMENTING) | submitQuote callable implemented; local tests pass. Android/emulator acceptance not run here. |
| FULL-023 | Quote acceptance | IMPLEMENTING | P1 | FULL-022 | Already implemented (IMPLEMENTING) | respondToQuote transaction implemented; local tests pass. Android/emulator acceptance not run here. |
| FULL-024 | Job synchronization | IMPLEMENTING | P1 | FULL-023 | Already implemented (IMPLEMENTING) | Read-only Android quote overlay + bounded readback implemented; local tests pass. Android/emulator acceptance not run here. |
| FULL-025 | Dispatch eligibility and pauses | TESTING | P0 | — | Already implemented (TESTING) | Dispatch eligibility/pause controls implemented; local dispatch tests pass. Real Firestore/Android/deploy unverified. |
| FULL-026 | Real provider directory | NOT_STARTED | P1 | FULL-025 | External-evidence blocked | Needs real consented local cohort + live directory data; no live project queried. Stale Room-cache comment noted in audit. |
| FULL-027 | Accurate location | NOT_STARTED | P1 | FULL-026 | Device/location-evidence blocked | Needs device GPS/accuracy/permission evidence; no device available. |
| FULL-028 | Durable notifications | NOT_STARTED | P1 | FULL-024 | Partially implemented this session (durable push outbox) | `functions/src/pushOutbox.ts` (new) gives push the durable, bounded, truthful state SMS already has: one server-only record per notification that no device accepted, 3 attempts / 2 min backoff / the notification's own deadline (≤60 min), deleted on delivery or expiry; `sweepPushOutbox` (every 5 min) retries due records; `sendUserPush` records the outcome instead of only logging. 11 pure + 1 source-contract tests pass. Still missing: FCM/handset evidence, operator-visible delivery truthfulness, `notifications` inbox reader (still nothing reads the collection), deployment. NOT DONE. |
| FULL-029 | Reliable chat and pagination | IMPLEMENTING | P1 | — | Already implemented (IMPLEMENTING) | Chat coordinator/intents/pagination implemented with pure-Kotlin evidence; no Java/Android to re-run locally. |
| FULL-030 | Executed secure recovery | NOT_STARTED | P1 | — | Security-review gated, not implemented | accountRecovery.ts produces a DECISION only; actual credential restore is a privileged Auth operation needing security review/device. |
| FULL-031 | Incapacity operator lifecycle | NOT_STARTED | P1 | FULL-019 | Operator-decision blocked | Needs approved operator architecture/access model (D-87 direction); no operator workflow implemented. |
| FULL-032 | Incapacity reference recovery | NOT_STARTED | P1 | FULL-031 | Operator-decision blocked | Depends on FULL-031; caseReference.ts exists but no authorized operator workflow. |
| FULL-033 | Incapacity timer clocks | NOT_STARTED | P1 | FULL-031 | Operator-decision blocked | Depends on FULL-031; timer freeze/resume needs operator lifecycle. |
| FULL-034 | Operator backend | NOT_STARTED | P1 | FULL-009,FULL-031 | Owner-decision blocked | Needs D-87 operator access architecture; no capability/audit backend implemented here. |
| FULL-035 | Operator Android workflow | NOT_STARTED | P1 | FULL-034 | Dependency blocked | Depends on FULL-034; no reachable operator Android workflow. |
| FULL-036 | KYC payload compatibility | TESTING | P1 | — | Already implemented (TESTING) | submitWorkerKyc callable + Android wiring implemented; local tests pass. Android/emulator/App Check unverified. |
| FULL-037 | KYC changes-required resubmission | TESTING | P1 | FULL-036 | Already implemented (TESTING) | changes-required resubmission implemented; local tests pass. Android/emulator unverified. |
| FULL-038 | Authoritative training | IMPLEMENTING | P1 | FULL-037 | Partially implemented (IMPLEMENTING) | Read-only authoritative training status; no approved curriculum/completion writer/attestation (owner decision). |
| FULL-039 | Client-write security audit | IMPLEMENTING | P0 | FULL-036 | Partially implemented (IMPLEMENTING) | Client-write rules narrowed (provider/quote); broader direct-write audit + emulator rules evidence outstanding. |
| FULL-040 | Dispute callable boundary | IMPLEMENTING | P0 | FULL-019,FULL-039 | Partially implemented (IMPLEMENTING) | Dispute filing callable lock implemented; FULL-019 settlement serialization + emulator outstanding. |
| FULL-041 | Authentication audit | NOT_STARTED | P0 | FULL-030,FULL-039 | Infrastructure blocked | Needs device/emulator auth/claims/session regression evidence; no Android/emulator available. |
| FULL-042 | Complete data export | IMPLEMENTING | P1 | FULL-029 | Partially implemented (IMPLEMENTING) | Bounded export collector + receipts; manifest lists omissions; no full-account completeness claim; CI/emulator pending. |
| FULL-043 | Recoverable export delivery | IMPLEMENTING | P1 | FULL-042 | Partially implemented (IMPLEMENTING) | Export delivery acknowledgement implemented; recovery/device acceptance outstanding. |
| FULL-044 | Deletion blockers | IMPLEMENTING | P0 | FULL-019,FULL-039 | Partially implemented (IMPLEMENTING) | Deletion blocker probes implemented for jobs/payments/refunds/investigations; local tests pass; emulator pending; FULL-019 dependency. |
| FULL-045 | Server-discovered deletion | NOT_STARTED | P1 | FULL-044 | IMPLEMENTED THIS SESSION (not DONE) | Server-discovered posted- and assigned-job erasure scope + fail-closed refusal added before the deletion lock; 10 new local tests pass; FULL-044 not complete and no emulator/device/Android evidence, so NOT DONE. |
| FULL-046 | Retention starvation | IMPLEMENTING | P1 | — | Partially implemented (IMPLEMENTING) | Retention progress checkpoint implemented; emulator/scheduler/legal proof outstanding. |
| FULL-047 | Single retention policy | BLOCKED | P1 | FULL-045,FULL-046 | BLOCKED (legal) | Legal retention periods/exceptions not approved; unify only after approved category policy. BLOCKED per PRD. |
| FULL-048 | Meaningful Android instrumentation | NOT_STARTED | P1 | FULL-024,FULL-029,FULL-035,FULL-038 | Infrastructure blocked | Needs Android SDK/emulator instrumentation; generated package test is not evidence. |
| FULL-049 | Cross-system lifecycle integration | NOT_STARTED | P1 | FULL-007,FULL-018,FULL-028,FULL-040,FULL-043,FULL-045,FULL-048 | Dependency/external blocked | Depends on D-86-blocked (FULL-007/018), device (FULL-048) and other incomplete stories; not startable safely. |
| FULL-050 | Final readiness verification | NOT_STARTED | P1 | FULL-049,FULL-047,FULL-041 | Dependency blocked | Depends on FULL-049/047/041; NO-GO retained; not startable. |
| FULL-051 | Settlement push must not invent escrow application | TESTING | P0 | FULL-001 | Already implemented (TESTING) | Escrow-application evidence pinning implemented; local collectionStatusPush tests pass. Provider/Firestore/Android acceptance open. |
| FULL-052 | Canonical job statuses must reach SMS delivery | TESTING | P1 | FULL-025 | Already implemented (TESTING) | Shared status policy connected; dispatchContactDelivery/messaging.policy tests pass. Emulator/provider delivery open. |
| FULL-053 | SMS fallback must fit the authoritative dispatch window | TESTING | P1 | FULL-025,FULL-028 | Already implemented (TESTING) | Deadline-aware fallback connected; fallbackTiming/dispatchContactDelivery tests pass. Scheduler/handset open. |
| FULL-054 | Initial KYC submissions must enter the operator queue | TESTING | P1 | FULL-036 | Already implemented (TESTING) | Operator queue writer/reader wired; kycSubmissionFlow tests pass. Legacy migration/Android open. |
| FULL-055 | Activation prerequisites and durable grant audit must commit atomically | TESTING | P0 | FULL-037,FULL-038 | Already implemented (TESTING) | Atomic activation grant/audit/notification implemented; activation tests pass. Real Firestore/Android/push open. |
| FULL-056 | Collection evidence must reject fractional decimals before numeric conversion | TESTING | P0 | FULL-001 | Already implemented (TESTING) | Fractional-decimal rejection connected; momoConfirmation tests pass. Real provider/Firestore/Android open. |
| FULL-057 | New collection success must carry an exact provider job reference | TESTING | P0 | FULL-001 | Already implemented (TESTING) | Exact provider job-reference binding enforced; collectionJobReferenceFlow/momoConfirmation tests pass. Real provider/Firestore/Android open. |
| FULL-058 | Collection lookup must reject ambiguous and malformed identities | TESTING | P0 | FULL-001 | Already implemented (TESTING) | Ambiguous/malformed identity rejection; collectionLookupIdentity tests pass. Real provider/Firestore/Android open. |
| FULL-059 | Confirmation must retain the authorized server snapshot | TESTING | P0 | FULL-001 | Already implemented (TESTING) | Authorized snapshot pinning; collectionAuthorizedSnapshot tests pass. Real Firestore/Android open. |
| FULL-060 | Malformed or unknown collection state cannot certify success or enter verification | TESTING | P0 | FULL-001 | Already implemented (TESTING) | Canonical state validation; collectionStoredState tests pass. Real provider/Firestore/Android open. |
| FULL-061 | Stored currency coercion cannot manufacture monetary success evidence | TESTING | P0 | FULL-001 | Already implemented (TESTING) | Stored currency type preserved; collectionCurrencyMapping tests pass. Real provider/Firestore/Android open. |

### Summary counts
- Implemented this session (code + local verification, NOT DONE): 2 (FULL-045, FULL-028).
- Already implemented, local suite passing, external verification open: FULL-010, FULL-013, FULL-021–025,
  FULL-036, FULL-037, FULL-051–061 (17).
- Partially implemented / source present, acceptance incomplete: FULL-038, FULL-039, FULL-040,
  FULL-042, FULL-043, FULL-044, FULL-046 (7).
- D-86 / owner-decision / legal / operator / device / external / infrastructure blocked: the remainder
  (FULL-006–009, FULL-011, FULL-012, FULL-014–020, FULL-026, FULL-027, FULL-030–035, FULL-041, FULL-047–050).
- **Marked DONE: 0.** No story met its full acceptance criteria with the required evidence.

## 6. Acceptance criteria still lacking evidence

For every story the PRD acceptance criterion is the generic template: it works through the authoritative
connected workflow (including authorized Android callers), unauthorized/duplicate/stale/concurrent/interrupted
requests fail safely without fabricated outcomes, and relevant build/unit/integration/security checks pass with
limitations explicit. The missing evidence is consistent across the board:
- Firestore/Storage/Auth Rules Emulator and Functions-handler Emulator execution;
- Android compile, JVM tests, instrumentation and device journey;
- real provider credentials/sandbox (FULL-007/013/018 and the collection-evidence stories);
- named operator/access architecture and legal/privacy decisions (FULL-031–035, FULL-047);
- deployed/staging acceptance, backup/restore and rollback drills (FULL-050).

Even for the implemented FULL-045, `FULL-044` is not complete and no Emulator/device/Android evidence exists, so
it cannot be marked DONE.

## 7. Cross-agent dependencies and external owners

Dependencies outside this assignment (not edited): **FULL-001** (canonical financial lifecycle; depended on by
FULL-008/010/016/020/021/051–061), **FULL-002, FULL-003, FULL-004, FULL-005** (collection/payment primitives;
FULL-006 depends on FULL-003/FULL-005, FULL-007 on FULL-002/004/005). `FULL-025` has no dependencies. These remain
the property of the agents that own them; I only documented the dependency and did not edit their scope.
External owners: payment provider/legal (D-86), operator access architecture owner (D-87), training evidence
source owner, named safety/support staff, device/emulator environment owner, and the legal/privacy owner for
retention.

## 8. Source that exists but is not connected to the actual user workflow

- **FULL-026/027 (directory/location):** the authenticated bounded `provider_directory` callable is wired to the
  Android provider UI, but a Room feed with cached KYC state remains non-authoritative and its comment claiming
  no shared directory read is stale against current wiring (audit finding). No live consented cohort exists.
- **FULL-028 (durable notifications):** `messaging/queue.ts` and `messaging/deliveryTracking.ts` give SMS a
  durable, retryable, truthful delivery lifecycle; FCM push is still fire-and-forget (`admin.messaging().send`
  inside `publishAnnouncement` try/catch and best-effort `sendUserPush`), so durable push delivery is not connected.
- **FULL-030 (secure recovery):** `accountRecovery.ts` produces a pure DECISION and explicitly does not move a
  number, reset a session or change a credential; a `GRANTED` record therefore does not restore access.
- **FULL-039 (client-write audit):** provider/quote rules are narrowed, but legacy direct-write paths and historical
  forged badge/reputation records are unreconciled.
- **FULL-053:** the 90-second SMS fallback versus a default 25-second attempt and one-minute sweeps still prevents
  timely delayed fallback; no deadline extension or stale-offer revival is permitted.

## 9. Duplicate, stale, misleading or unsafe code found (not duplicated)

- `functions/src/index.ts` `deleteMyAccount` previously treated the caller-supplied `jobIds` as scope; that is the
  defect FULL-045 fixes. The verified client ids are now only additive.
- The Room directory feed's stale comment is misleading; it was left unchanged to avoid editing another story's
  UI scope, and is recorded here as a FULL-026/027 follow-up.
- `CASH_SETTLEMENT_ACKNOWLEDGED` and cash-fee administration must not be described as payment or fee collection.

## 10. Security / privacy / safety review and known risks

- New code is read-only and fail-closed: discovery failure refuses before the deletion lock; no destructive write
  occurs on an unreadable or oversized inventory.
- Client-supplied job ids are re-verified against `postedByUid` before any merge; a foreign job cannot be deleted.
- No PII, uid, phone, job id or provider reference appears in the new error text or logs; the error carries only
  `DELETION_SCOPE_UNAVAILABLE` and a reason code.
- Known risks retained: (a) a job created concurrently between discovery and the deletion-lock fence is not
  included (pre-existing race, needs Emulator proof); (b) >200 posted or assigned jobs deliberately refuses
  for assisted review. The previously noted assigned-worker `.limit(200)` erasure-scope gap is now closed by
  the same bounded, fail-closed discovery.
- FULL-028 risks, stated rather than implied: (a) a retry can re-send a notification FCM actually
  delivered but reported as failed — bounded to 3 attempts inside the notification's own lifetime, which
  is the tradeoff the story asks for ("truthful delivery semantics" rather than silence); (b) the outbox
  stores notification text for at most the notification's lifetime (≤60 min) and the nightly sweep is the
  backstop at 1 day; it is server-only, holds no token, phone or credential, and is deleted rather than
  anonymised; (c) the sweep re-resolves devices at send time, so a deleted account or revoked token cannot
  receive a queued push; (d) `deliver` rebuilds the envelope with `privatePushEnvelope`, which forces
  `recipientUid` to the stored recipient, so a record cannot be redirected to another account.
- No secret, token, credential, identity document or personal record was added to source, tests, logs or reports.

## 11. Commit / PR

- **PR #297 — MERGED.** `gh pr merge 297 --merge` merged the first slice (FULL-045 server-discovered deletion
  scope + this report) into `main`; merge commit `fbcae9d2ebab0d5df250d60ea0cd50005ca0c97d`, merged
  2027-01-02T12:04:23Z. Before merging, `gh pr checks 297 --watch` exited 0: the CI suite, Android build and
  CodeRabbit all passed on the PR head.
- **PR #300 — MERGED** (real-Firestore emulator evidence for FULL-045, §3.1): the first CI run failed at
  import time and was fixed (`90523a0`); the second run was green across CI, Android and CodeRabbit, and
  the PR merged into `main` (`31d617aa7d72cb16e201954bf9c2d506477cb189`, 2027-01-02T12:28:58Z).
- **PR #301 — MERGED** (FULL-028 durable push outbox + two real-Firestore outbox cases, §2.1/§3.1): two CI
  emulator failures were diagnosed from the repository's own `ci-logs-handlers` branch and fixed
  (`39a5627`, `77120e4`); the merged head was re-verified against a moved `origin/main` (PR #298) with the
  count pins re-derived from a full local run; final CI green across CI, Android and CodeRabbit; merged
  into `main` as `dfc1d6bbb530bf63bbafdf4696a801a2ce07e09b`, 2027-01-02T13:10:03Z.
- Nothing was deployed. Merging a PR is not product acceptance: `prd.json` is unchanged and no story is
  marked DONE.
