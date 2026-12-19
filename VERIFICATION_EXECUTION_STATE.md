# VERIFICATION EXECUTION STATE

**Programme:** Prompt-5 strict sequential independent verification · **Order:** original reviewer
numbering R01 → R15 · **Updated:** 2026-11-24 (latest independent R04 verification: `4afb8f2`)
**Source of truth for this phase:** this file. It is written after each reviewer, never in advance.

**Current-source caveat (working-tree update; not independent verification):** this checkout remains on
`arena/15535ed2-skills-exchange` at base HEAD `3a40682` with a large dirty worktree. `AppDatabase` now
declares version 37; `MoneySchemaMigration.kt` is modified relative to the existing v36 branch head,
`app/schemas/.../36.json` remains the tracked v36 snapshot, and no v37 export exists. The code contains exact-only 35→36 conversion plus a nullable 36→37 repair, but neither
the Room migration chain nor Android/JVM tests have run because no JDK is available. A source-extracted
SQLite replay and static checks are limited evidence, not Room validation. This delta does not update or
supersede the latest independent R04 verdict against schema v34 at `4afb8f2`. R04 remains not approved.

## 1. Position

| Field | Value |
|---|---|
| Original reviewer count | **15** (R01–R15, per `REVIEWER_REGISTER.md`, which is authoritative) |
| Current reviewer number | **R04** (re-verified 2026-11-24 at `4afb8f2` — still FAILED its gate on condition 6) |
| Current reviewer name | R04 — Data & Persistence Integrity Engineer (blocked at its own gate; R05 not opened) |
| Verified reviewers | **R01, R02, R03** |
| Failed reviewers | **R04 — PARTIALLY VERIFIED** (1 of 6 conditions unmet) |
| Blocked reviewers | none |
| Reviewers awaiting verification | R04 (re-verify after correction), R05, R06, R07, R08, R09, R10, R11, R12, R13, R14, R15 (12) |
| Next reviewer number | **R04** (do not advance to R05) |

## 2. Per-reviewer ledger

| # | Reviewer | Verification | Report | Tests executed by verifier | Deleted instruction file |
|---|---|---|---|---|---|
| R01 | Principal Software Architect & Codebase Integrity | **VERIFIED COMPLETED** | `verification/reports/VERIFICATION_01.md` | Local Node guard suite (19 checks + secret scan + SBOM); Android **44873267251** — compile, 66 suites / 494 tests / 0 failures, R8 release; full CI **44873865641** 6/6 and Android **44873865632** 2/2 on this branch | **`reviewers/ARCHITECTURE_REVIEWER.md`** (text preserved in the report §9) |
| R02 | Senior Android Client Engineer | **VERIFIED COMPLETED** | `verification/reports/VERIFICATION_02.md` | Compose critical-flow classes from CI XML (7 tests, 0 failures); full Android suite 494; local guard suite; **CI 44876801082 6/6**, **Android 44876801131 2/2** on this branch | **`reviewers/ANDROID_CLIENT_REVIEWER.md`** (text preserved in the report §9) |
| R03 | Backend & Cloud Functions Engineer | **VERIFIED COMPLETED** | `verification/reports/VERIFICATION_03.md` | Executed locally: `npm ci`, `npm run build` (tsc exit 0), `npm test` **318/318**, `webhookAuth.test.mjs` 8/8, export/auth structural scan (43 callables, 2 unauthenticated by design); **CI 44878042617 6/6**, **Android 44878042621 2/2** | **`reviewers/BACKEND_REVIEWER.md`** (text preserved in the report §9) |
| R04 | Data & Persistence Integrity Engineer | **PARTIALLY VERIFIED — FAILED** | `verification/reports/VERIFICATION_04.md` | Initial verification: schema v29, migration-chain review, cashout transaction + 27 tests. Latest independent re-verification: schema v34 at `4afb8f2` (5/6 conditions; condition 6 fails). Active source is now v35 but has not been independently re-verified. | `retained` (Phase 5 — never delete an unverified file) |
| R05 | API & External Integrations Engineer | awaiting verification | — | — | — |
| R06 | Authentication & Identity Engineer | awaiting verification | — | — | — |
| R07 | Application Security Engineer | awaiting verification | — | — | — |
| R08 | Payments, Escrow & Financial Controls Auditor | awaiting verification | — | — | — |
| R09 | Privacy, KYC & Regulatory Compliance Reviewer | awaiting verification | — | — | — |
| R10 | Safety, Trust & Fraud Prevention Reviewer | awaiting verification | — | — | — |
| R11 | QA & Test Engineering Lead | awaiting verification | — | — | — |
| R12 | UI/UX & Accessibility Specialist | awaiting verification | — | — | — |
| R13 | Performance, Scalability & Reliability Engineer | awaiting verification | — | — | — |
| R14 | DevOps, Release Engineering & Supply Chain Reviewer | awaiting verification | — | — | — |
| R15 | Documentation & Requirements Traceability Auditor | awaiting verification | — | — | — |

## 3. Outstanding correction tasks handed back

These are records the verifier will not edit (a verifier that fixes what it verifies is not verifying):

| ID | Owner | Task | Raised by |
|---|---|---|---|
| VC-01 | Implementation agent | `prd.json` REM-001 is `VERIFICATION_PENDING` although CI compiles and tests every push — cite the run id and move to `DONE`. REM-004 is `NOT_STARTED` although the duplicate manifest and dead `ActiveJobScreen.kt` are gone and guarded. | R01, caveat B |
| VC-02 | Implementation agent | The god-class roadmap (D-2026-11-20-1) has no slice started; `SkillsExchangeRepository.kt` and `SkillsExchangeViewModel.kt` grew to 3,357 and 3,429 lines. REM-003 is correctly `NOT_STARTED`; the roadmap must not be cited as decomposition. | R01, caveat A |
| VC-04 | Implementation agent | `functions/src/index.ts:2215` still says `firestore.indexes.json` "is not part of the project"; four indexes are declared and wired. Stale comment. | R03, §7 |
| **VC-05** | Implementation agent / owner policy | **Implementation authorized; R04 gate remains open.** The owner selected exact-only conversion of all 16 v35 REAL money fields to minor units and kept condition 6 unchanged (D-2026-11-24-79). Historical CI on PR HEAD `3b17a0b` passed for the v36 implementation, but it does not cover this dirty v37 working-tree delta. Here, the v36 schema is tracked and the migration source has local v37 changes; v37 schema export and Android/JVM validation are missing. A source-extracted SQLite replay and static checks pass but are not Room validation. Keep VC-05 open pending complete export/build/migration evidence review and independent R04 re-verification. Do not clear wallet quarantine or authorize affected cashouts; see `verification/reports/VERIFICATION_04.md` §13. | R04 §3, §6; owner decision D-2026-11-24-79 |
| **VC-06** | Implementation agent | **Partly closed 2026-11-24.** The guard exists, `--selftest` passes, and it is CI-wired. VERIFICATION_04 §8's specific criticism — that an unclassified TEXT money field went undetected — is **fixed and regression-tested** (`check_money_representation.mjs:272`). It remains a **lexical heuristic**: nested/raw/dynamic SQL, indirect flows and `JobMoney.splitProbe` provenance are unenforced, so a green run is still not evidence for condition 6. | R04 §6 |
| VC-07 | Implementation agent | **Historical v36 schema/export checkpoint; not complete for the current working tree.** `AppDatabase` declares v37, while the tracked schema export remains v36. The schema README and current representation notes accurately describe v37 source and the missing export; normal schema guard fails on absent `37.json`, and the money guard fails because the newest export is v36. No Android/JVM validation has generated or validated v37. Migration-chain tests now expect 11→37 and include v36→37, but have not run. Do not close VC-07 from the earlier v36 CI; R04 condition 6 remains open. | R04 §6; current v37 working-tree delta |
| VC-03 | Implementation agent | `EscrowAndProofSheet.kt:1430` says "Payout Dispatched" / "Funds sent to … via Mobile Money" while the server has only an accepted `PAYOUT_PENDING` request. Reachable only after server confirmation, so the gate holds; the wording overstates settlement. | R02, §7 |

## 4. Instruction-file deletion policy (decided)

Phases 6–8 ask that a verified reviewer's original instruction file be deleted, and the programme lead
chose that as written. The procedure is fixed so all fifteen rounds behave identically:

1. Copy the assignment's full text into the verification report as §9 ("Preserved assignment text").
2. `git rm` the instruction file.
3. Repoint every inbound reference — this round had ten, including `REVIEWER_REGISTER.md`,
   `REVIEW_PLAN.md`, `IMPLEMENTATION_ROADMAP.md`, `ASSESSMENT_REPORT.md`, the two historical reports
   (`review_results/R01_ARCHITECTURE.md`, `review_results/prompt2/REVIEW_01.md`), the reviewer report
   (`reviewers/reports/REVIEW_01.md`) and three `prd.json` fields on `RVW-001` — to the preserved copy.
   Historical reports keep their verdicts; only the pointer changes.
4. Run `check_doc_links`, `check_document_map`, `check_repo_hygiene`, `check_story_status` and
   `check_story_coverage` before committing; a broken path fails the build.

Applied to R01 on 2026-11-20. Nothing else was deleted: `review_results/` findings, `reviewers/reports/`
and `reviewer_completions/` are evidence and stay.

## 5. Independence limits, stated

- The verifier has no JDK, Android SDK, Firebase project or device in this environment. Android
  compile and unit-test evidence therefore comes from CI runs generated from the same tree, not from a
  local run. Each report names the run id.
- This verification pass is executed by the same model family that implemented the rounds. That is a
  real independence limit, not a formality: every claim below is re-derived from source, configuration
  and executed runs, and no completion declaration was accepted as evidence — the R01 declaration
  ("I finished the work for this reviewer.") contains none.

### R04 proposed-correction re-check

PR #34 merged the proposed corrections, but R04 remains **PARTIALLY VERIFIED** and not approved.
VC-05 remains open; VC-06 has demonstrated limitations and overclaims; VC-07 is partial. The
re-check record is restored in `verification/reports/VERIFICATION_04.md` §8. Await a separate
implementation agent's corrections and independently re-verify R04; do not open R05.

### R04 implementation handoff (not independent verification)

At the user's direction this session switched from verifier to implementation. It corrected unsupported
money/time claims, scoped the heuristic guard and extended its data-layer member-access selftest, and
corrected the schema README. These changes do **not** complete VC-05: the two Room columns have not
been renamed, the proposed 29→30 migration has not been written or exported, and the treatment of
legacy REAL values in authorization still requires independent evidence. Android compilation and tests
were not run locally because the Android SDK and JDK are unavailable. R04 remains not approved. A
separate agent must complete the migration if required and independently verify the full correction;
R05 remains closed.

### Additional R04 implementation progress

The money guard now tests money-shaped TEXT as well as numeric affinities, detects a stale REAL
allowlist when a field becomes INTEGER, and checks a direct data-layer member read following a URL
literal (comments are removed without truncating URL strings). This remains a lexical heuristic, not
proof of data flow or SQL behavior. On `6716927`, CI and Android build completed successfully; these
latest guard edits have only been checked locally so far.

The column rename is still outstanding. Schema v29 declares dependent foreign keys with CASCADE
and SET NULL actions to both affected tables. A local SQLite 3.40.1 in-memory probe with foreign keys
on showed that dropping a parent table deletes its ledger child row. A naive Room table rebuild would
therefore risk data loss, and using `ALTER TABLE ... RENAME COLUMN` without handling older supported
Android SQLite versions is not justified. A safe migration with representative child-data tests and
Room-generated schema is still required; do not interpret this as completion of VC-05.

### R04 implementation update — migration 29→30

The two legacy balance columns are renamed to `walletBalanceDisplay` by `MIGRATION_29_30`; Room's
compiler-generated v30 JSON is committed. The migration snapshots dependent tables and restores them
in foreign-key order, inside Room's migration transaction. A local SQLite 3.40.1 exercise preserved
all values in 17 parent/descendant fixture tables with foreign keys enabled. The Android CI run
44912407962 on `0caf544` passed compile, unit tests (including the complete v11→30 chain,
parent/descendant row preservation and forced-restore-failure rollback), lint, coverage, and release
build. The migration requires temporary storage proportional to descendant rows. These are implementation
test results, not independent verification.

VC-05 is **not yet closed**: legacy REAL job values are sent to Firestore and used in collection
pricing decisions; they cannot honestly be claimed never to participate in payment decisions.
`MIGRATION_30_31` is a proposed, unimplemented conversion. VC-06 and VC-07 changes also await independent
review. R04 remains not approved; R05 remains closed.

### R04 payment-boundary hardening (implementation, not approval)

Collection and server quote validation now reject fractional, negative, or unsafe-integer quote
components and unsafe totals before a provider call. The fee calculation uses integer quotient and
remainder for whole UGX and rejects totals outside JavaScript's safe integer range. New tests cover
fractional components whose sum is an integer, negative components, unsafe/overflow amounts, and no
provider call or transaction persistence on rejection. Locally, `npm run build`, all 320 backend tests,
and the coverage gate passed. This is a fail-closed boundary mitigation, **not** the pending conversion
of legacy Room/Firestore REAL pricing; VC-05 remains open and R04 remains unapproved.

### Additional R04 implementation — schema drift and rounding

The money guard now checks that the newest export's filename and JSON version match the declared Room
version, verifies nonempty allowlist reasons, and detects reintroduction of the old balance column
names after v30. Selftests cover these cases. A separate inconsistency was found: migration 27→28
uses SQLite `ROUND` (half away from zero), while live `Money.toMinorUnits` used ties-to-even. The live
conversion now uses half-away rounding; tests cover positive and negative binary-exact ties and compare
them to SQLite. This changes tie handling for new cashout requests and requires Android CI and independent
review. Floating-point inputs near decimal ties still have representation limitations; these changes do
not implement the legacy REAL-field conversion or close VC-05.

### R04 implementation — quote-total migration 30→31

`job_quotes.totalQuote` has been converted from REAL to `totalQuoteMinor` INTEGER. Submission converts
rate × hours to bounded minor units; DAO ordering uses the integer and UI formatting converts at the edge.
The Room-generated v31 export is committed. Migration 30→31 checks that every old REAL value round-trips
through minor units and is within the exact range before rebuilding the quote table and indexes. A value
such as 1.125 UGX aborts the entire upgrade rather than being silently rounded; the old database remains
intact, but the application cannot open it until a recovery path is provided. This is an **unresolved
upgrade-availability blocker** and must not be shipped as a completed migration. Tests cover conversion,
ordering, foreign keys, rejection, and rollback. Android CI run 44930025025 passed on `ae2c603` (before
the generated schema and documentation-only follow-up). Schema guard and repository documentation
checks passed locally with the generated v31 export.

The other fifteen legacy REAL money fields remain, including job price totals used in Firestore payment
decisions; VC-05 remains open. VC-06/07 and all migration work still require independent review.
R04 is not approved and R05 remains closed.

### R04 implementation — legacy quote recovery

The 30→31 migration now preserves unrepresentable values and their original SQLite types/statuses in
`quote_amount_recovery` instead of aborting startup. Affected quotes are quarantined as
`AMOUNT_REVIEW_REQUIRED`, cannot be accepted, and are labelled in the UI with a request for a new
quote; they do not count as pending. Migration 31→32 adds the recovery table to existing v31 databases;
the compiler-generated v32 schema is committed. The recovery record is deleted with its quote. There is
no automatic re-pricing or restoration of the original status.

A local SQLite simulation and Android CI run 44931956329 on `25aea14` passed, including real/text/blob
and out-of-range recovery cases, v31 upgrade, and the quote acceptance guard. The other fifteen REAL
money fields still remain; this is not completion of VC-05. R04 remains unapproved pending a separate
independent verifier; R05 remains closed.

### R04 implementation — dispute resolution migration 32→33

`MIGRATION_32_33` converts representable `disputes.resolutionAmount` values to nullable integer
`resolutionAmountMinor` and retains unrepresentable SQLite values in `dispute_amount_recovery` with
their original types. Null prevents a fabricated zero from being mirrored to Firestore and is labelled
for review in the local UI. The Firestore conversion also refuses values that cannot round-trip through
a Double exactly. This is not a refund implementation, and there is no automated recovery workflow.
A local SQLite simulation and Android CI 44934798088 on `e9dee2c` passed migration tests including REAL,
TEXT, BLOB and out-of-range values; the subsequent rounding-boundary fix and generated schema still
require CI on their own commit. Fourteen other money fields plus two legacy balance columns remain REAL,
and the recovery tables intentionally retain original REAL values. VC-05 remains open; none of these
implementation results are independent approval. R04 remains unapproved and R05 stays closed.

### R04 implementation discovery — VC-08 wallet migration

The v27→28 wallet migration can silently round, clamp or coerce incompatible legacy amounts. The
previous no-data-loss PASS is not established for these inputs; see `verification/reports/VERIFICATION_04.md`
§9 and re-evaluate it independently. VC-08 blocks R04: agree a recovery policy, preserve original
values/types, prevent affected local balances or payouts from being treated as authoritative, and test
atomic migration and reconciliation. Await the user's policy decision before changing financial outcomes.

### R04 continuation — quarantined wallet reconciliation evidence

PR #36 was merged at `87b1def`; its Android build (44937129567) and CI (44937129634) passed, but
that does not independently approve R04. The v34 wallet quarantine has no unquarantine path. The
server `getWallet` endpoint returns at most 50 recent entries and an aggregate balance; its entries
are not a complete mapping to historical device-local ledger and withdrawal rows. Some v28–v33
installations have already discarded the original values entirely. Consequently, an aggregate or
partial statement cannot by itself verify each affected historical amount, reconstruct missing
originals, or justify clearing quarantine. A trusted source of transaction-level historical records
and an authorized reconciliation process are needed before implementing such a path; do not infer
financial amounts from placeholder zeroes or release quarantine merely because a balance matches.

On branch `arena/5365f39c-skills-exchange`, added migration fixtures for v28–v33 with separate
ledger-only and withdrawal-only accounts and an account with no local history; they assert quarantine,
preservation of the converted values and foreign-key integrity. Android CI must run these tests; no
local JDK/Android SDK is available. VC-05 through VC-08 remain open for implementation/independent
re-review, R04 remains unapproved, and R05 remains closed.

PR Android run 44938781619 on `b2dffae` passed, including the added migration fixture; its backend
and documentation CI run 44938781623 passed. The separate push-triggered Android run 44938777094
failed in its JVM unit-test step, but its logs could not be downloaded (EOF) and push runs do not
publish PR diagnostics, so the failure cause is unknown. The passing PR run does not explain that
failure; keep it as an unresolved intermittent/CI evidence discrepancy.

### R04 continuation — local wallet bounded-read counterexample

The R04 report records a further reason to re-evaluate the historical cashout PASS: bounded 500-row
ledger and 200-row withdrawal reads were used as though complete, and unchecked Long sums can overflow.
The branch adds fail-closed caps, checked summation and transaction-time balance revalidation, with
regression tests. This restricts legacy local cashouts with larger history; it does not change the
server-authoritative cashout endpoint or implement recovery of quarantined historical values. Local
Node query/money guards passed; Android compile/tests must be verified in CI.

PR #37 Android run 44942851396 and CI run 44942851263 passed on `9a4e31e`, including the new
bounded-history and concurrent retry tests. The immediately preceding Android PR run 44942494350 was
cancelled when a newer commit arrived; this is not a test failure. The earlier push-run failure
44938777094 remains unexplained as recorded above. R04 is still unapproved: authoritative historical
transaction records and a reconciliation process have not been identified, VC-05's legacy job-pricing
issue remains, and a separate independent verifier must re-evaluate the gate. R05 remains closed.

### R04 continuation — new local job pricing

On `arena/852e26fa-skills-exchange`, `JobMoney.split` now proposes fail-closed validation of unsafe
input and total values and integer quotient/remainder fee calculation consistent with the server's
whole-UGX contract. New tests cover invalid values, unsafe totals and large odd amounts. This does not
convert legacy REAL job fields, establish all pricing flows, or resolve wallet reconciliation; R04
remains unapproved and R05 closed. Android compilation and tests require CI.

### R04 continuation — mirror and price boundaries

On `arena/edd3a44d-skills-exchange`, local new-job status `Requested` was found incompatible with the
Firestore create rule (`REQUESTED`); the previous mirror also withheld its price and omitted quote
components. The proposed mirror normalizes that known spelling and sends a validated whole-UGX split
before funding. Server rules pin prices once escrow is past `QUOTE_PENDING`, and escrow release rejects
unsafe or fractional amounts. This changes which server payout/fee branch new price components reach;
see the R04 report and require financial review. Local backend build and 322 tests passed; Android,
Firestore emulator and handler tests require CI. The historical reconciliation and VC-05 work remain
open; no deployment or independent approval is claimed.

**Safety correction:** The proposed new-job status mapping and split mirror were reverted before
review; the collection path has non-atomic idempotency/price checks and treats provider timeouts as
known failures. Do not broaden the payment path until those outcomes have a safe reservation and
reconciliation design. The pre-funding price-pin and release range checks remain proposed; the
status-vocabulary mismatch and omitted pricing components remain unresolved.

The known-failing, offline `verification/probes/collection_concurrency.mjs` produced two provider
calls and two identical timestamp-derived transaction IDs for concurrent requests (Node 22, injected
fakes; no external effects). This is a concrete counterexample, not an independent approval. It is
not wired into CI because the payment-race finding is unresolved.

### R04 continuation — provider uncertainty mitigation

Proposed pre-provider persistence and UUID-derived transaction IDs, retained unresolved records
on ambiguous responses, status lookups for UNKNOWN/NEEDS_RECONCILIATION, and Android fail-closed
messaging. Local backend build and 324 tests passed; Android and emulator checks require CI. These
changes do **not** make the pending lookup atomic: `verification/probes/collection_concurrency.mjs`
still fails with two provider calls. Crash-before-send can leave a record requiring reconciliation;
prior incorrectly FAILED records are not repaired. R04, wallet reconciliation and independent review
remain open; no deployment claim.

PR #40 backend/emulator CI 45000143293 passed on `1685420`. Android PR run 45000143297 initially
failed six Robolectric classes because Maven Central returned HTTP 429 while fetching an instrumented
Android artifact; its failed-job rerun passed. The push-triggered Android run 45000139755 also passed.
This is implementation evidence, not independent verification; the non-atomic concurrency probe
remains a known failure.

### R04 continuation — collection reservation prototype

`arena/7dd6a760-skills-exchange` proposes a Firestore transaction to revalidate the job, check legacy
unresolved transactions, create a PENDING record and set an immutable per-job active marker before
provider contact. Proposed Firestore rules freeze payment-relevant fields while that marker exists.
The injected-fake probe now returns one provider call; real Firestore emulator concurrency tests and
Android CI must run. Markers have no automatic clearing, including on confirmed failure, so an
unimplemented authorized resolution process is required. Old falsely FAILED transactions and
confirmation-update races remain unresolved. Rollout ordering matters; nothing is deployed. Wallet
reconciliation, legacy pricing and independent R04 review remain open.

PR #41 initial backend handler run 45002394629 failed; its diagnostics upload also failed. The
workflow asserted exactly 19 passing handler tests although the branch added tests; the assertion is
updated to 22 for the current suite, and a temporary PR diagnostic is enabled to expose any real
emulator failure. The new reservation also pins the pre-token job price and assignment snapshot and
adds rollback and changed-price tests. Do not treat the initial red check as resolved until CI passes.

Backend CI 45002524976 on `fdbea82` passed, including 22 handler tests (real Firestore emulator
reservation concurrency, legacy unresolved and rollback) and Firestore rules tests. The initial
handler failure's diagnostic could not be published, so its precise cause remains unknown; the
previous exact-count assertion did not match the expanded suite. The temporary diagnostic permission
and step have been removed. Android verification and independent review remain required.

Confirmation display now distinguishes provider success from a recorded escrow lock: unsuccessful
locking is shown as needs-attention and recorded prior locks are reported as historical, not as proof
of current escrow funds. This does not fix non-atomic confirmation status writes or recovery of a
success persisted before locking. Backend coverage tests passed locally; Android CI remains required.

### R04 continuation — confirmation conditional update

On `arena/b7bc011c-skills-exchange`, confirmation now proposes a transactional exact-document-revision
check before writing a provider result; a stale check returns an error and does not lock escrow.
The suite adds Firestore emulator contention and stale-binding tests. Local backend build, unit and
coverage passed; CI emulator verification is required. The status-write/escrow-lock crash window,
historical repair, reservation release and independent R04 review remain open. A mixed-version
rollout with old unconditional writers can bypass the guard; no deployment is claimed.

PR #42 CI on `b41014d`: backend workflow 45008172749 passed, including all 25 Firestore
emulator handler tests and the rules suite; Android PR workflow 45008172699 passed. These are
implementation checks, not independent R04 approval.

### R04 continuation — atomic success/escrow proposal

`arena/b2af1707-skills-exchange` proposes committing provider success and an eligible escrow lock in
one Firestore transaction. Ineligible or unreserved legacy jobs retain success without a lock and
need attention. It also corrects the permanent pre/post-lock job-status freeze while protecting the
server lock reference, payout fallback and assignment aliases. Local TypeScript build and 329 backend
tests with coverage passed; new handler/rules emulator tests and Android CI remain required.
Historical successes without locks, legacy falsely FAILED records, marker release, authoritative wallet
reconciliation, rollout and independent R04 review remain unresolved. R05 stays closed.

PR #43 implementation commit `374b22d` passed backend CI 45010608499 (including the 29-handler
Firestore emulator suite and rules suite) and Android PR CI 45010608477. These implementation
checks do not establish independent R04 approval or resolve the historical/reconciliation blockers.

### R04 continuation — newly identified outbound payout blocker

The offline probe `verification/probes/payout_concurrency.mjs` reproduces two simultaneous payout
provider calls with different provider references and the same payout document ID; a simulated timeout
is recorded as terminal `PAYOUT_FAILED`. The cashout path can reverse its debit after initiation or
status uncertainty, and cancellation can race an in-flight request before a reference is stored.
These are open, unmitigated money-safety issues, not Firestore/live-provider test results. R04 remains
unapproved; R05 remains closed. PR #43 also bounds the actual `escrowAmount`/`budget` payout fallback
for new collection validation, which does not repair historical funded jobs.

### R04 continuation — fail-closed outbound payout containment

`arena/9d111c62-skills-exchange` proposes disabling real outbound payout initiation, including escrow
release, material advances and server-wallet cashout. PROCESSING cancellation and automatic historical
cashout compensation are disabled; provider-status uncertainty maps to NEEDS_RECONCILIATION. This is
an intentional availability loss, not a safe re-enabled payout implementation. The old algorithm is
still reproducibly unsafe when enabled in an offline fake. Local backend build and unit coverage passed;
emulator/CI testing, historical reconciliation, rollout safety and independent R04 review are open.
Nothing has been deployed; R05 remains closed.

PR #44 implementation commit `4d6a63f` passed backend CI 45011617901, including 32 Firestore
emulator handler tests and rules tests, and Android PR CI 45011617950. This validates the proposed
containment only; it does not repair payout execution or historical funds, deploy anything, or grant
independent R04 approval.

PR #44 continuation: new collection initiation is also blocked while payouts/refunds are unavailable,
to avoid accepting money without an ordinary way to return or pay it. Refund initiation is blocked
because it has its own non-atomic pre-persistence provider call and ambiguous outcomes. Historical
refund refresh is blocked and returns NEEDS_RECONCILIATION: stored providerReferenceId is the original
collection reference, yet the old refresh path queried it as if it were a refund. Dispute refund
resolutions are rejected before mutating the dispute. These are availability-reducing containments,
not historical fixes; local backend build and 331 tests passed, emulator/Android CI still required.

Further PR #44 containment: the legacy payout-status fallback previously returned payout data without
checking ownership. A server-side ownership check is proposed. While payouts are disabled, old and new
payout-status reads return NEEDS_RECONCILIATION without writes, and the scheduled payout sweep is
paused. Local backend build/331 tests pass; new emulator tests and CI are pending. This does not fix
historic references or status races and deliberately leaves existing payout outcomes needing review.

PR #44 on `93f6afa` passed backend CI 45013284951 (including 38 handler emulator tests and rules)
and Android PR CI 45013284973. Subsequent continuation conservatively reports historical collection
FAILED records as needs-reconciliation without changing them, and Android overrides misleading failure
messages from old servers. The earlier false-FAILED history is not repaired. The new changes require
emulator and Android CI; R04 remains unapproved and R05 remains closed.

PR #44 continuation proposes server-wallet read hardening: do not derive missing aggregates from the
50-row statement, reject invalid numeric/statement values, label the statement recent-only, make the
Android parser fail closed and guard major-to-minor overflow. This may make incomplete historical
server wallets unavailable, not repair them. It does not establish full history or clear local
quarantine. Local backend tests passed; emulator and Android CI are required. R04 remains unapproved.

R04 continuation: the collection reservation now blocks any historical transaction bound to the job,
including FAILED, SUCCESSFUL and unrecognized/missing statuses, and rejects malformed non-null
reservation markers. This is an availability-reducing safeguard, not reconciliation or permission to
resume collections. Local functions build and unit/coverage passed (332/332); the expanded emulator
test has not been run locally (no Java). Missing/wrong historical job bindings and mixed-version
writers remain unresolved. R04 remains unapproved and R05 closed.

R04 continuation: the owner selected a 10% deduction from worker labour (5% commission and 5% app
maintenance), whereas the current client/server pricing and legacy fee ledger add that amount to the
customer total. This is an open product/payment-integrity blocker, not yet implemented. The legacy
fee-ledger validator now rejects negative, unsafe, overflowed or wrong-currency entries and matches
integer pricing rounding; this does not prove collection or safe payout and does not implement the new
policy. Local functions build/coverage passed 334/334. Real payment initiation remains disabled,
independent R04 review remains outstanding and R05 stays closed.

Further R04 continuation removes a fabricated 1 UGX successful quote for legacy jobs with missing
labour: incomplete or nonnumeric stored quote components now fail fee-record validation instead of
being synthesized/coerced. The old fee writer skips these cases; no reconciliation is performed. Its
collection lookup uses `SUCCESS` while confirmation uses `SUCCESSFUL`, so the lookup cannot establish
provider settlement and still needs redesign. Local functions build/coverage passed 336/336. Payment
initiation remains disabled, fee policy is not yet updated, and R04 remains unapproved.

R04 continuation added an isolated, tested draft calculation for a 10% deduction from labour, with
worker-payable materials excluded from the fee. It is not wired to any production workflow and does
not replace the legacy customer-surcharge quote. Half-up rounding is provisional and the 5%/5%
allocation of odd shillings remains undecided. Local functions build/coverage passed 340/340. No
payments are re-enabled; migrations, synchronized UI/server/ledger and payment workflows, provider
and legal evidence, CI and independent R04 review remain open.

R04 continuation identified an unsafe Android payment dialog asking users for their mobile-money PIN
and claiming a provider prompt was dispatched before initiation. The proposed UI removes that PIN
input, disables/disconnects the dialog's collection request, clarifies the separate doorstep PIN, and
removes selected unsupported protection, fee and payout claims. This is targeted UI containment only;
other screens and old deployed clients are not proven safe. Added Compose/source tests await Android
CI (no local Java/Android SDK). The backend gate remains necessary; R04 stays unapproved.

R04 continuation: a SUCCESSFUL provider status formerly needed no returned amount/currency to lock.
The proposed confirmation logic requires both fields, rejects malformed/unsafe monetary evidence, and
flags a conflicting supplied external job ID. Missing evidence stays UNKNOWN without locking. Local
backend build/coverage passed 345/345; provider fakes do not establish live-provider behavior. Historic
successful records and old-version writers remain unresolved. PR #46 backend/emulator CI 45126427876
and Android CI 45126427798 passed; this is not independent approval. R04 remains unapproved and R05
closed.

Further R04 containment: terminal historical SUCCESSFUL collections without the new server-written
monetary-check version return NEEDS_RECONCILIATION without mutation, even if they have a lock timestamp.
Fresh successful decisions carry the version in the atomic success transaction; the version is not
provider settlement proof. Stored amount types are no longer coerced by the loader. Local backend
build/coverage passed 346/346; expanded emulator tests remain unrun locally. Existing locks, old
writers, provider reconciliation and safe rollout remain unresolved. R04 remains unapproved.

R04 continuation adds Android-side refusals for server cashout, cancellation and refund-status lookup:
older deployed handlers may still execute unsafe provider calls or mutate escrow during refund status
reads. This deliberately removes those capabilities on the updated client and is not reconciliation;
old clients, other callers and old servers are unaffected. A checked cashout mirror conversion avoids
integer wrap. Added Android tests have not run locally (no Java/Android SDK); CI is required. Backend
and rollout restrictions remain necessary; R04 stays unapproved.

R04 continuation adds client-side gates for collection initiation, collection-status polling and
release payout, plus refund-type dispute resolutions, protecting the updated app from unsafe older
server endpoints. Collection status is now a local reconciliation warning, not a provider lookup.
The gates do not protect other clients or old deployments; non-refund disputes remain available.
Robolectric and source tests were added but need Android CI. R04 remains unapproved and R05 closed.

R04 continuation found that cancelling a locally mirrored server withdrawal lacking a local RESERVE
could create a RELEASE credit. Local cancellation now requires a single matching local reservation,
checked in the same transaction; the bounded local-balance calculation also rejects orphaned,
mismatched or duplicate reserve/release pairs. This may make inconsistent wallets unavailable and
is not historical or provider reconciliation. Room/repository and pure-logic tests were added but
cannot run locally without Java/Android tooling; CI and independent review remain required.

PR #47 implementation commit `8d3b3a6`: backend CI 45132418004 passed (including Firestore handler
emulator and rules), and Android CI 45132418073 passed (including the new local wallet and client
containment tests). These are implementation tests, not independent review or proof of safe payment
re-enablement. R04 remains unapproved and R05 closed.

R04 continuation binds a local cashout retry key to the recorded amount and normalized destination;
mismatches are conflicts, and duplicate historical keys make local history unavailable. Matching
retries remain idempotent. Android tests added; CI and independent review required. This does not
establish server/provider idempotency or reconcile historical payouts.

PR #47 commit `d174757` passed backend CI 45134684734 and Android CI 45134684785. A subsequent
change checks bounded ledger consistency before reusing a retry and requires active retries to have
one matching local reservation with no release. New tests require CI; provider and historical-wallet
reconciliation remain unresolved, and R04 remains open for independent review.

PR #47 commit `ce4f3b1` passed Android CI 45138354381 and backend CI 45138354254. The subsequent
local retry guard checks the globally linked lifecycle and local reserve ID like cancellation and
rejects multiple active rows. New tests require CI; this is not reconciliation or R04 approval.

PR #47 was merged as `3aebe60d` after Android CI 45154619426 and backend CI 45154619648 passed on
`80a9bc6`. R04 remains incomplete and unapproved. Subsequent local cancellation changes check the
bounded wallet ledger before and after release and reserve space for that release; tests need CI.
They do not establish provenance or implement reconciliation.

R04 continuation: PR #48 head `8b8b815` passed Android CI 45157124258 and backend CI 45157124156;
PR #48 merged as `2a54d5b`. The scheduled payout sweep is now made inert independently of the payout
enable switch, and its unwired offline triage cannot settle or credit based on incomplete provider
evidence. Local TypeScript build/coverage passed 345/345; expanded emulator tests need CI. This is
containment, not operational reconciliation or a provider settlement claim. R04 remains unapproved.

PR #49 head `7bc2ed2` passed backend CI 45162566803 and Android CI 45162566827. Further work extends
the money guard to named legacy balance references in literal Room queries with a narrowly scoped
existing-setter exception. Normal/selftest pass locally; CI and independent review remain required.
SELECT *, raw/dynamic SQL and indirect entity flows remain outside this heuristic. R04 stays open.

R04 continuation: the owner chose recommended fee rounding and allocated an odd fee shilling to
maintenance. The isolated quote draft applies half-up total rounding and a maintenance-favoring split;
D-2026-11-19-3 records that interpretation. It remains unwired and does not change the legacy policy.
No authoritative historical wallet evidence was identified; quarantine remains in place. R04 is not
approved and R05 remains closed.

R04 continuation adds a server-side admin/fresh-auth investigation intake for wallet and payment
cases, with transactional idempotency and client-immutable rules. It merely records AWAITING_EVIDENCE;
it does not validate evidence, mutate balances or clear local quarantine. Local backend build/coverage
passed 348/348; emulator and rules tests need CI. Trusted evidence, privacy/retention, authorized
resolution, actual reconciliation and independent review remain open. R05 remains closed.

R04 continuation: draft investigation cases can record an admin-asserted document fingerprint with
fresh authentication, client-write denial and retry checks. A fingerprint is not source verification
or settlement evidence and causes no money or quarantine change. Local backend build/coverage passed
349/349; emulator and rules CI required. Evidence custody, provenance, privacy, audit, adjudication,
actual recovery and separate R04 review remain open; R05 remains closed.

R04 continuation: draft investigation case and fingerprint reads now require a fresh administrator
claim in Firestore rules, including list access; added rules tests require emulator CI. Admin SDK
access, privacy/retention, evidence provenance and authorized resolution are not addressed by this
rule. R04 remains unapproved.

R04 continuation removes unsupported released-earnings and held-escrow totals derived from Room job
statuses in the worker dashboard, drawer and wallet sheet. Those surfaces show amounts unavailable;
history labels stored totals as unverified. Android tests require CI. This does not reconcile balances,
protect old clients or prove every payment-facing surface safe. R04 remains unapproved.

R04 continuation adds an injected-failure Room test for v27 wallet conversion rollback, followed by
normal upgrade and repeated reopen checks for preserved typed originals and quarantine. Android CI
is required. This improves migration evidence only; it is not historical reconciliation, proof for
all devices or independent approval.

R04 continuation discovered profile `REPLACE` and logout's profile deletion could cascade-delete
local wallet and recovery records. Proposed changes use non-destructive transactional profile writes,
keep wallet-parent profiles during cache clearing and locally block account deletion with wallet
history. Tests need Android CI. This retains personal data after logout and the deletion preflight is
only local, non-atomic with the server, and cannot protect old clients, other devices or uninstall.
Privacy, retention, trusted recovery and independent R04 verification remain open.

R04 continuation identifies quote/dispute typed-recovery cascades through job/provider and child
REPLACE or cache clearing. Proposed DAO changes preserve required parents and reject ordinary updates
to recovered rows; migration tests need Android CI. Retained personal/job data raises unresolved
privacy/retention concerns. The local deletion preflight still covers wallet history only, not these
records; raw SQL, older clients, uninstall and server deletion remain unprotected. No reconciliation
or independent approval; R05 remains closed.

R04 continuation extends the device-local account-deletion preflight to block on any local quote or
dispute recovery, conservatively device-wide because legacy ownership can be incomplete. Added tests
need Android CI. It can block unrelated accounts on a shared device, has no resolution workflow and is
not a server-side or atomic retention gate. Privacy, lawful retention, authoritative recovery and
independent R04 review remain open; R05 remains closed.

R04-only continuation makes quote/dispute DAO write primitives themselves refuse replacement or
updates of recovery-bearing rows, with direct-call and ordinary-update migration tests. It also adds
a field-group v34 REAL conversion inventory and unimplemented plan to D-2026-11-20-15. Android CI is
required. This does not implement conversion or authorized wallet reconciliation, waive a passing
condition or constitute independent verification. R04 remains unapproved and R05 remains closed.

R04-only continuation: local wallet gates now treat either a quarantine marker or typed recovery
rows as unresolved; wallet DAO transitions and cache clearing also protect both cases. Tests cover
missing-marker and marker-only cases and require Android CI. These checks do not recover historical
amounts or protect other devices, old clients, raw SQL or uninstall. R04 remains unapproved and R05
closed pending corrections and independent verification.

User requested the Uganda administrative-unit dataset and its use in the application. Source inspection,
rights caveat, implementation scope and queued reviewer routing are recorded in
`verification/reports/UGANDA_ADMIN_UNITS_HANDOFF.md`. The upstream says the data's redistribution
rights must be confirmed separately from its code's MIT licence. No dataset was bundled and no later
review was opened; R04 remains current and R05 remains closed.

R04 continuation: the typed wallet-recovery complete-read wrapper now checks the count and bounded
read transactionally and fails rather than presenting more than 500 records as a complete list. New
500/501 and worker-isolation tests require Android CI. This is a safety guard, not reconciliation or
proof that missing historical evidence can be recovered. R04 remains unapproved; R05 remains closed.

The user states they have permission for the Uganda administrative-unit dataset; its document and
specific redistribution terms have not been reviewed. The handoff records that statement without
claiming verified rights. No dataset is bundled and no later reviewer is opened.

R04 continuation adds representative migration entry fixtures for each exported legacy version
v27–v33, checking typed money recovery, parent relationships and foreign keys, and fixes Long.MIN_VALUE
formatting overflow with boundary tests. Android CI required. These changes neither recover missing
history nor convert the remaining REAL money fields. R04 is not approved and R05 remains closed.

R04 continuation adds failure-injection rollback and repeated-reopen tests for quote 30→31 and dispute
32→33 conversions with BLOB/REAL originals and statuses. Android CI is required. It does not recover
already lost values, implement authorized reconciliation or independently approve R04; R05 remains
closed.

R04 continuation rejects unusable local quote totals and rate/hour fields on acceptance, binds the
validated values into the conditional status update and labels the affected UI for review. Existing
values are retained without recalculation. Unit, migration, race-condition and Compose tests require
Android CI. This does not establish historical agreement, comprehensive concurrency safety or payment
truth. Remaining REAL fields, authorized recovery and independent R04 review remain open; R05 closed.

R04 continuation contains invalid legacy dispute amounts: negative or unsafe values are not mirrored,
shown as needing review, and preserved through ordinary local DAO updates/cache clearing; a small
negative input cannot be rounded into zero. Device-local deletion preflight conservatively detects these
rows. Added tests require Android CI. This retains personal/job data after logout and is not server-side
retention, historical reconciliation or independent approval. R04 remains open; R05 remains closed.

R04 continuation expands the VC-06 heuristic to flag new simple literal Room wildcard projections
on legacy balance-parent tables, retaining six exact existing query exceptions. Local selftests pass;
CI required. Existing whole-entity reads and complex, nested, raw or dynamic SQL and indirect flows
remain review concerns. R04 remains unapproved and R05 closed.

R04 continuation binds local quote acceptance to a snapshot of the rendered terms, checks those
terms in the conditional update, displays exact minor-unit totals and reports changed terms. Added
repository, DAO and Compose tests need Android CI. This is not a server-side revision/consent protocol
and does not implement remaining REAL conversion or authorized wallet recovery. Independent R04
review remains required; R05 remains closed.

R04 continuation closes four display/identifier precision defects on the quote and export paths: the
quote sheet preview converted with `toLong()` truncation and disagreed with the stored minor-unit
total (1.125 × 1 h previewed UGX 1, stored UGX 1.13); the quote, chat and notification ids on quote
submission were millisecond timestamps that a same-millisecond second submission overwrote (the chat id
keeps its millisecond prefix and only gains a UUID suffix, because chat is read `ORDER BY id ASC`);
provider
rate, recurring-proposal, share-text and review-step amounts each used a different ad-hoc rendering
(including a dollar sign and a raw Double); and the local catalogue export called two tables the
user's "full on-device database (GDPR Art. 20)" while omitting chat, wallet, withdrawals, quotes,
disputes and all recovery records. The preview now uses the storage rounding rule and refuses an
unrepresentable total instead of displaying one, quote-path ids are unique (UUID-based for quotes and
notifications, millisecond-prefixed for chat so the transcript keeps its order), every legacy-rate
surface renders through `Money.legacyMajorUnitsText`/`CurrencyRegion.format`, and the export declares
its real scope with `budgetLegacyReal`/`hourlyRateLegacyReal` string fields. Added tests: preview vs
stored conversion across 42 combinations, two-submission id uniqueness, legacy text formatting, and
the export's scope and field names. Android compile/tests require CI (no JDK or SDK locally).
VC-05, VC-06, VC-07 and VC-08 remain open, no REAL column was converted, and R04 remains unapproved;
R05 remains closed.

R04 continuation (same session, correcting the previous entry). CI run 45359330566 on `28ff355`
compiled the Kotlin for the first time and failed with one error: `submitRecurringProposal` had gained
`return false` guards but no `return true`, so the Boolean-returning function fell through
(`Missing return statement`). The previous entry's claim that quote-path ids were unique was also
incomplete. While fixing the compile error, the same identifier defect was found outside the quote path:
`chat_messages`, `pending_actions`, `job_status_audit`, `ratings`, `skill_endorsements`, `reports`,
`disputes` and `notifications` are all inserted with `OnConflictStrategy.REPLACE`, and their ids were
`<kind>_<millis>` — the same string for any two rows written in one millisecond. That does not fail
loudly; the second write replaces the first, so a status-audit entry, a rating, an endorsement, a report,
a queued action, a notification or a chat line is lost with no error. `jobs` had the same shape and the id
is also the Firestore document id (`jobs/<id>`), so a second post in one tick overwrote the first document.
Every local id now comes from `util/LocalIds` (`<prefix>_<13-digit millis>_<uuid>`): the stamp keeps
`ORDER BY id ASC` chat ordering, the suffix satisfies REPLACE. Nothing in `main` parses these ids, so the
shape change is internal. Added `LocalIdsTest` (2,000 same-millisecond ids unique, 13-digit stamp, sort
order across a tick, prefixes preserved) and a repository-level `appendSystemChatMessage` test that two
messages in one tick both survive. All 17 local `check_*.mjs` guards pass except `check_lint_report`,
which requires a Gradle lint artifact and only CI can produce it. The compile fix is unverified until a
new CI run; no REAL column was converted, VC-05/06/07/08 remain open, R04 remains unapproved and R05
remains closed.

CI run 45360349528 on `a606f87` compiled `main` successfully (and the release/R8 job succeeded), so the
`Missing return statement` fix is confirmed. It then failed compiling the *test* source set on my own new
test: `"expected prefix $prefix_"` parses as the identifier `prefix_`, so `LocalIdsTest` did not compile
(`Unresolved reference 'prefix_'`). Fixed by quoting the interpolation. No production code changed, so the
`main` compile result and the id change above stand; the test evidence is still outstanding until a CI run
executes `testDebugUnitTest` rather than failing at `compileDebugUnitTestKotlin`.

CI run 45361239625 on `cdf8532` is the first run that executed the test suite. Both source sets
compiled, the release/R8 job passed, and **582 tests ran in 72 suites with 6 failures, all six in tests
added by this R04 work and none in pre-existing code**:

  - `LocalIdsTest` — 4/4 passed, so the id format is real evidence now, not a claim.
  - `DataBackupHelperTest` — 3/3 failed with `NullPointerException` in `JSONObject.toString`. My fault in
    the harness, not the export: `org.json` is a stub on the plain-JVM classpath and every method throws
    "not mocked", so the suite needed `@RunWith(RobolectricTestRunner::class)` (as
    `DatabaseMigrationChainTest` already does).
  - `CriticalFlowComposeTest` — 2 failures, both "expected exactly 1 node, found 2" for `Submit Quote`.
    The sheet's header text is also "Submit Quote", so `onNodeWithText` was ambiguous; the matcher is now
    `hasText(...) and hasClickAction()`.
  - `QuoteAuthorizationSecurityTest` — the quote-id test called `submitQuoteInternal("job_1", ...)`
    without inserting a `job_1` row (only `job_2`), so it got `JobNotFound`. Test-setup bug.

These are test-only fixes. They do not weaken any assertion: the uniqueness, refusal and export-scope
checks are unchanged, and the paper trail is left in place deliberately — every one of these defects was
found by CI, not locally, because this sandbox cannot compile Kotlin. The corrected tests are unverified
until a new run executes them; R04 stays unapproved and R05 stays closed.

CI run 45366623697 on `81a7d62`: 582 tests, 72 suites, **1 failure** (down from 6). Now passing:
`LocalIdsTest` 4/4, `DataBackupHelperTest` 3/3, and the quote-id uniqueness test. The last failure was
`CriticalFlowComposeTest` "previews the stored amount": the preview assertion (`UGX 1.13` shown,
`UGX 1` absent) and `assertIsEnabled` both passed, but `onSubmit` was never called. Cause is geometry,
not logic — the button sits near the bottom of a `verticalScroll` column inside a `ModalBottomSheet`, so
touch injection landed outside the visible window and the tap was dropped. Fixed with
`performScrollTo()` before the click (a real tap, not a semantics shortcut). One test-only line; the
assertions are unchanged. Unverified until the next run.

Worth recording plainly: every defect in this stretch — one compile error, one test-source compile error
and seven test failures — was found by CI, and none by inspection. The sandbox cannot compile Kotlin, so
"the tests I wrote pass" was an assumption each time until the runner said otherwise.

PR #54 opened from this branch so the `ci.yml` workflow (which only runs on `main` pushes and pull
requests) would provide guard, backend, handler-emulator and rules evidence. Android runs do not need the
PR — `android.yml` also runs on `arena/**` pushes.

Green evidence on `c4dc11f` (same commit, same tree):

  - Android build **45367828530** (push): compile, 582 JVM tests, lint, lint gate, JaCoCo gate, release/R8
    — all green.
  - CI **45368959912** (PR): backend build, 29 handler tests on the Firestore emulator, rules emulator,
    documentation checks, secret scan, supply chain — all green.
  - Android build **45368960182** (PR): **failed first**, then passed on retry (job 138361167659, 5m36s).

That first PR Android failure is recorded rather than waved away, because it was *not* a code defect and
it *did* look like one. 8 of 72 Robolectric suites reported a single failing "testcase" each, named
`classMethod`, with `AssertionError: Failed to fetch maven artifact
org.robolectric:android-all-instrumented:14-robolectric-10818077-i7` and `IOException` underneath. The
same commit had run 582/582 green on the push a few minutes earlier, which is what made it diagnosable:
a real defect cannot pass one run and fail 8 unrelated suites in another. The suites that failed are
exactly the ones that instantiate a Robolectric sandbox (all Compose/UI tests, plus the new
`DataBackupHelperTest`); `QuoteAuthorizationSecurityTest` and `LocalIdsTest` were unaffected. The retry
downloaded the artifact and passed.

`robolectric.properties` pins `sdk=34` because Robolectric 4.16 has no `android-all` jar for
`compileSdk 37` (documented by R01-P2-01), so every sandboxed suite needs that same remote artifact and
the whole JVM suite is coupled to Maven Central for it. Nothing in this round can fix that; it is a
pre-existing property of the test harness worth noting for anyone reading a future red-and-green pair.

Also note for anyone reading the PR: the PR run reports head `c4dc11f` but the checked-out commit is
`34972de`, which is `refs/pull/54/merge` — GitHub's synthetic merge of this branch onto `main`, already
mergeable at base `3a40682`. That is not another agent's work.

Tip `a83ecc3` (documentation only) re-ran the full suite and is green everywhere on the first attempt:
Android build **45370969856** / **45370957040** and CI **45370969962** — compile, 582 JVM tests, lint,
lint gate, JaCoCo gate, release/R8, backend, 29 handler tests, rules emulator, documentation checks,
secret scan, supply chain. PR #54 is `MERGEABLE` / `CLEAN` at 6 commits over base `3a40682`.

The evidence base for R04's corrections is therefore: one green push run on the product-code commit
(`45367828530`), one green PR Android job after a download-only retry, and one green run on the final
tip. R04 itself is still **PARTIALLY VERIFIED — NOT APPROVED**: green CI shows the corrections compile and
that 582 tests pass, and it cannot show that the money representation is now single, because VC-05 is
unimplemented. Independent re-verification of R04 remains the next step, and R05 stays closed.

### R04 re-verification against the merged corrections — 2026-11-24 — NOT APPROVED

PR #54 was merged to `main` as `4afb8f2`, carrying all eight R04 correction commits. That is an
implementation fact, not an approval: merging corrections and verifying them are separate acts. This entry
records an independent re-verification performed against `4afb8f2`; the full evidence is in
`verification/reports/VERIFICATION_04.md` §10.

**All six conditions were re-derived mechanically, not read off the previous report.** Result: 5 PASS, 1 FAIL.

  - Conditions 1–5 pass and were re-tested: `exportSchema = true` with eight contiguous schemas (v27–v34);
    23 migration hops expected and 23 defined with none missing, plus a real v11-file upgrade through the
    production `AppDatabase`; all 11 `DROP TABLE` sites are rebuild-and-copy except `neighborhood_posts`,
    a removed feature; cashout runs inside `db.withTransaction` with idempotency branching and 51 tests;
    `doorstepPin` defaults to `""` and the literal `"4829"` survives only in the migration that blanks it.
  - **Condition 6 fails, but the nature of the failure has changed.** The documentation half is now genuinely
    corrected: `Money.kt` no longer claims one representation, and `D-2026-11-20-15` records the dual
    representation, the guard's limits and the outstanding conversion. The storage half is unchanged —
    14 REAL money columns and 2 REAL `walletBalanceDisplay` balances against 4 INTEGER minor-unit columns.
    Those REAL values are not inert either: `FirebaseService.kt:905` sends `job.grandTotal` to Firestore and
    `functions/src/momoCollection.ts` uses it for payment validation, which the decision record now states
    instead of denying.
  - R04-P2-04 **remains open**.

**A correction the round understates:** `SkillsExchangeRepository.kt:1359` computes the INTEGER
`totalQuoteMinor` from `proposedRate * proposedHours`, then stores both `proposedRate` REAL NOT NULL and
`proposedHours` REAL NOT NULL beside it. The rounding is applied once to the product while its inputs stay
binary floating point.

**A weak point in the evidence chain, recorded rather than smoothed over:** Android run 45376523713 on
`4afb8f2` failed on the merge commit and passed only on rerun. The failure was 8 Robolectric suites unable to
fetch `android-all-instrumented:14-…`, the same artifact-download flake seen earlier; the parallel `CI`
workflow passed first time and `main` is green after the rerun. The JVM suite's green therefore depends on
Maven Central at run time.

**Also corrected this round:** `HANDOFF_ANTIGRAVITY.md` asserted "`Money.kt` documents one representation",
which is no longer true after the correction it was written alongside. Fixed so the handoff does not
propagate a stale claim into the next session.

`reviewers/DATA_REVIEWER.md` is **retained** (Phase 5). R04 stays at the front of the sequence; **R05 remains
closed**. VC-05 and VC-08 block; VC-07 does not.

### R04 follow-up — VC-06/VC-07 resolved, VC-05/VC-08 need the owner — 2026-11-24

Two of R04's four correction items are now settled, and in both cases the **record** was wrong rather than the
code:

  - **VC-07 CLOSED.** Already fixed in code: the chain test asserts `(11 until 34)` and the schema README
    explains why the directory starts at 27. The stale "11→28" text existed only in verification documents.
  - **VC-06 partly closed.** VERIFICATION_04 §8's specific criticism — an unclassified TEXT money field going
    undetected — now has a passing regression test (`check_money_representation.mjs:272`). The guard is still
    lexical and has no `JobMoney.splitProbe` provenance check.

**VC-05 and VC-08 are unchanged and are not closable by a verifier.** Measured scope of a real VC-05
conversion on `4afb8f2`: roughly **500 reference sites** (e.g. `budget` 78 Kotlin + 19 backend, `proposedRate`
52, `grandTotal` 35 + 20, `materialsSubtotal` 32 + 26), plus a migration over live money data and a Firestore
contract change that `momoCollection.ts` consumes for payment validation. Detail in
`verification/reports/VERIFICATION_04.md` §10.2.

**VC-08 is now characterised concretely.** There is **no unquarantine path** anywhere in `app/src/main` — no
`unquarantine`, `reconcileWallet` or `clearRecovery` call exists. A worker whose v27 wallet amount was
quarantined is blocked from cashout permanently, with no supported way to clear it. Keep-forever (fail closed)
versus an authorised reconciliation path is an owner policy decision; the standing rule in this file already
says to await the user's decision before changing financial outcomes.

**Position at this checkpoint (before D-2026-11-24-79):** R04 remained the current reviewer and
**PARTIALLY VERIFIED — NOT APPROVED**. Condition 6 still failed and R05 remained closed. The earlier
“do the recommended” response was then interpreted as no-change deferral for VC-05 and preservation of the
fail-closed wallet state for VC-08. The owner later explicitly authorized exact-only conversion in D-52; that
superseded the no-change interpretation, but did not approve R04 or authorize wallet reconciliation.

### R04 status audit — pre-authorization checkpoint — 2026-11-24 (historical)

**Implementation evidence is not gate closure.** The narrow-documentation work proposed under VC-05 is
present: both legacy balance columns are named `walletBalanceDisplay`, the 16 REAL money-shaped fields are
enumerated, and `D-2026-11-20-15` exists. The independent report on `4afb8f2` confirmed those documentation
facts. The current v35 schema still contains those 16 REAL money-shaped fields (14 pricing/rate columns plus
two display balances) alongside four INTEGER minor-unit columns; v35 has not been independently re-verified.
Because R04 condition 6 requires a **single** representation, VC-05 remained unresolved for approval
purposes at this checkpoint. The earlier "complete as worded" interpretation must not be treated as a gate
closure. The owner subsequently selected exact-only conversion and kept condition 6 unchanged in D-52; the
gate remains open pending implementation evidence and independent verification.

**Historical instruction conflict at this checkpoint.** VC-05 permitted narrowing the claim, while condition 6
required one documented representation. See `verification/reports/VERIFICATION_04.md` §10.4. The owner was
asked to choose; the later explicit choice is recorded below.

  - **A — enforce singularity:** keep condition 6; a coordinated conversion is required, with migration,
    recovery semantics, Firestore/provider contract changes and independent review. R04 stays open until then.
  - **B — amend the criterion:** explicitly revise condition 6 to accept a documented and guarded dual
    representation, update the reviewer/register wording, and then re-verify against that amended criterion.
    No such amendment is recorded; do not treat this option as selected.
  - **C — defer (then-current interpretation, later superseded):** make no conversion or acceptance change and
    keep R04 blocked. The earlier “do the recommended” response was applied as a safe no-change option at that
    time; the owner later chose A (exact-only conversion) in D-52 without amending condition 6.

**VC-08 remains unresolved.** The latest recorded verification found no authorized wallet-recovery clearing
path and found that server wallet history is not a complete transaction-level map of the legacy local rows.
The user also replied “do the recommended”; conservatively, that means preserve the current fail-closed behavior
while deferring a permanent recovery policy. Do not alter amounts, enable payouts, or clear quarantine without
trusted historical evidence and explicit authorization.

**Position at this historical checkpoint:** R04 remained **PARTIALLY VERIFIED — NOT APPROVED**. Condition 6
was unmet; VC-05 and VC-08 remained unresolved; R05 remained closed. D-52 later authorized exact-only money
conversion, but no implementation evidence or R04 approval follows from that authorization.

### Current-source documentation alignment — 2026-11-24 (implementation; not independent verification)

The active branch declares Room schema v35, tracks nine schema snapshots (v27–v35), and asserts migration
coverage from 11→35. The v35 schema retains 16 REAL money-shaped fields (14 pricing/rate fields and two
wallet-display balances) alongside four INTEGER minor-unit fields. Migration 34→35 adds nullable job
coordinates; it does not convert money. Updated the current `Money.kt`, schema README and D-15 conversion
plan to v35; extended `check_room_schema_export.mjs` to enforce live version-documentation alignment;
clarified in `VERIFICATION_04.md` §10.4 that documentation work does not close condition 6; and marked
`REVIEWER_REGISTER.md` as a historical intake snapshot while the Prompt-5 registers carry current status.

Available checks all passed: money-representation normal mode and `--selftest`, Room schema-export guard
(including the new 12-case version-documentation selftest), migration-safety guard, documentation-link and
document-map checks, repository-hygiene check, story-status and coverage checks, review-progress and
stale-claim checks, and decision-ID validation. No Android/Gradle
tests were run locally because Java is unavailable and `ANDROID_HOME` is unset. These documentation/static
checks do not verify money flows or wallet reconciliation. No financial outcomes, wallet data or deployment
state were changed; VC-05 and VC-08 remain unresolved, R04 is not approved, and R05 remains closed.

### Focused current-source review — Room v35 — 2026-11-24

This targeted source/schema inspection updates current evidence but is **not** a complete independent R04
re-verification or approval. The v34 and v35 exports both contain 22 entities; their only structural
change is nullable `job_posts.latitude` and `longitude`. `MIGRATION_34_35` adds those columns without a
default/backfill, and its test checks an existing job remains NULL at v35. The chain assertion covers
consecutive migrations 11→35.

The v35 schema still has **16 REAL money-shaped fields** alongside **four INTEGER minor-unit fields**.
The REAL values include job pricing (`grandTotal`, `platformFee`, rates and component amounts), quote rate,
provider rate and two display-balance fields; integer values are the wallet ledger/withdrawal amounts, quote
total and dispute resolution. Code confirms pricing REALs are live inputs: the local quote-acceptance DAO
writes them, `FirebaseService` sends `grandTotal`, and backend collection validates `grandTotal` and
`platformFee`. No v34→35 money conversion exists. Condition 6 therefore remains unmet.

VC-08 remains fail-closed but unresolved. Recovery markers **or** recovery rows make a local wallet
unresolved; cashout/cancel are blocked, local balance is unavailable, local statements report
reconciliation-needed, and logout cache clearing preserves wallet/recovery-bearing profiles. No clear,
reconcile or unquarantine implementation was found under `app/src/main`; tests assert guards and retention,
not historical recoverability or an authorized resolution.

Two documentation drifts were recorded in `verification/reports/VERIFICATION_04.md` §11.4: the migration
test's “v34 stores money as minor units” wording is only accurate for the wallet/quote/dispute amount
columns it exercises, not the whole schema; D-15 says current wallet-display constructor defaults are
185.0, while both current entity defaults are 0.0. Migration 29→30 preserves old stored values, so no
persisted-value change is inferred.

Checks run in this focused pass: Room schema-export `--selftest` (12/12) and normal check; money
representation normal check and `--selftest`; migration-safety check — all passed. They are static checks;
Android tests were not run because Java is unavailable and `ANDROID_HOME` is unset. No code, financial
behavior, wallet values, quarantine behavior or deployment state was changed by this review.

**Status at the time of this focused review:** VC-05 and VC-08 remained unresolved; R04 was **PARTIALLY VERIFIED — NOT APPROVED**; R05 remained closed. The owner has since made an explicit policy selection, recorded below.

### R04 owner policy confirmation — conversion authorized; quarantine retained — 2026-11-24

In response to the VC-05/VC-08 choice, the owner selected the full-conversion path and kept existing
wallet quarantine. This supersedes the earlier conservative interpretation of “do the recommended”
as a no-change deferral. D-2026-11-24-79 records the authorization.

- Keep R04 condition 6 unchanged; convert all 16 money-shaped REAL fields in Room v35 to the integer
  minor-unit representation. Convert only exact values. Preserve unrepresentable original SQLite
  value/type in typed recovery and make the affected row unavailable for money-sensitive use; do not
  silently round, clamp, zero, or reprice historical records.
- Keep existing wallet quarantine/recovery records. Do not unquarantine, change historical balances,
  or enable affected cashouts. Any later resolution requires trusted transaction-level evidence and
  authorized review; the limited server statement is insufficient on its own.
- Keep collection, payout, refund and cashout paths gated while Android/Firestore contract changes
  and migrations are implemented and verified.

This is an implementation authorization, not condition-6 closure or independent R04 approval. The
35→36 migration, complete field/API conversion, rollback and migration tests, CI, and independent
re-verification remain required. R04 stays current; R05 remains closed until the gate passes.

### Historical R04 implementation checkpoint — v36 source (2026-11-24; not validated)

At that earlier checkpoint, `AppDatabase` declared v36 and included the exact-only 35→36 migration,
nullable minor-unit entity fields, recovery-aware DAO write protections, remote money-boundary changes,
and targeted tests for request inputs and dependent rows. The migration test source expected 11→36 and
added a v35 fixture covering listed foreign-key dependents and retention of wallet quarantine.
Emergency/material input paths no longer pre-rounded; request/decision state changes preserved recorded
amounts. Material advance remote outcomes used minor units, and malformed/ambiguous responses left local
state unchanged. Quote entry, server validation, legacy Room submission/acceptance, and connected quote
readback enforced exact minor-unit rates plus positive whole-UGX rate-times-hours totals; mismatched server
terms were held for review.

This was source-state only. At that checkpoint, exported Room schemas stopped at v35; the migration, DAO
queries, and Android tests remained uncompiled and unexecuted. The Functions TypeScript build passed and
the focused quote-workflow suite passed 4/4. The full Functions suite ran 2,897 tests: 2,895 passed and
two `jobDispatchLocation.test.mjs` assertions failed because the Android Firestore mirror did not meet
the latitude/longitude expectations. No Java/JDK or Android SDK was available locally, so no Kotlin build,
Room validation, migration run, rollback test, Android test, or v36 schema export had occurred. This
historical checkpoint did not complete writer/reader/DAO/remote review or independent R04 verification.
R04 remained **PARTIALLY VERIFIED — NOT APPROVED; condition 6 open**; R05 remained closed.

### Current v37 working-tree checkpoint — schema and tests pending — 2026-11-24

The current checkout declares `AppDatabase` v37. `MoneySchemaMigration.kt` has local v37 changes,
while the tracked schema artifact remains v36; no v37 export exists. `DatabaseMigrationChainTest` now expects 11→37 and includes a
direct v36→37 fixture covering typed recovery, quarantine preservation/addition, nulling of recovery-backed
placeholders, and preservation of unmarked values. The JUnit/Room migration test has not run.

As limited smoke evidence, all 26 SQL statements were extracted from `MIGRATION_36_37` and replayed
against a v36-shaped SQLite fixture. Value preservation, typed BLOB/REAL recovery, quote review state,
quarantine, indexes, and foreign-key checks passed. This did not execute the Kotlin migration or Room.
Migration-safety normal check and its 5-case self-test pass; schema-export self-test (12 cases) and
money-representation self-test pass. The current version docs now describe v37 source and disclose the
missing export. Normal schema-export check fails because `37.json` is absent; normal money-representation
check fails because AppDatabase declares 37 while the newest export is 36. No JDK is available, so schema
37 export, migration-chain tests, Android compile, and quote/wallet unit tests remain unrun.

R04 condition 6 / VC-05 and VC-07 remain open; D-2026-11-24-79 authorizes exact-only conversion but does
not approve R04 or enable financial paths. VC-08 remains open: no trusted recovery/unquarantine path or
proven device-loss/reinstall retention exists. The time audit remains incomplete: four KYC Long? date
fields have no active writers/units, and `recurringStartDate` has no established date-format contract.
No PRD story status changed; no balance adjustment, quarantine release, cashout enablement, or deployment
occurred. **R04 remains PARTIALLY VERIFIED — NOT APPROVED; R05 remains closed.**
