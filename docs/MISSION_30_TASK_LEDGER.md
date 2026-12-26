# The 30-task production-readiness mission — working ledger

**Status: IN PROGRESS.** A working record of the 30-task mission, its statuses and its evidence. It is
not a claim that the platform is production ready, and no row marked DONE means "verified on a device
or against a real provider" unless it says so.

**Branch:** `arena/15535ed2-skills-exchange`. **Started:** 2026-11-24 (this session).

## Vocabulary

| Status | Means |
|---|---|
| `DONE` | The task's expected behaviour was verified by executing something — a test, a guard, a script — and the evidence is named below. |
| `IN_PROGRESS` | Work started; the remaining part is named. |
| `BLOCKED` | Cannot proceed: a decision only the owner can make, a credential, hardware, or a provider. The exact blocker is named. |
| `NOT_STARTED` | Not begun. |
| `VERIFICATION_PENDING` | Code exists and reads correctly, but nothing runnable here proves it. |

**Standing rule for this ledger (from `D-2026-11-24-49`):** a test that names a guard is not evidence
until that guard has been disabled and the test has gone red. Every sabotage result below was performed,
not assumed.

---

## Phase 1 — Repository & PR #230 verification (01–05)

The phase tables preserve the initial investigation's evidence. Later continuation sections below
supersede earlier risk descriptions and counts; a historical statement is not the current CI status.

| # | Task | Status | Evidence |
|---|---|---|---|
| 01 | Repository truth: branch, main, open PRs, recent CI, working-tree state | **DONE** | Branch was at stale `3a40682` with a heavily dirty tree; the tree content was byte-identical to the pushed `077d7a3` except for 75 coverage artefacts (verified with a throwaway `GIT_INDEX_FILE` read-tree, and no content existed anywhere only in the tree). Realigned to `077d7a3`, restored the artefacts, tree clean. `origin/main` = `019e193` (**PR #230 merged** by the owner). Open PRs: none. CI at `019e193`: CI 8/8, Android 2/2 (run 49302095811 / 49302095822); `Deploy` fails as always (no credentials). |
| 02 | Inspect PR #230's diff; confirm it is separable and has no unrelated changes | **DONE** | PR #230 was merged as `019e193` (head `e3b98ea`, branch `fee-policy-authority`, 1 commit, 10 files) — all fee-policy: `commission.ts`, `index.ts`, `jobInvoicing.ts`, `workerFeeLifecycle.test.mjs`, three guard scripts, `report_coverage_transparency.mjs`, `ci.yml`, `TEST_STRATEGY.md`. No unrelated change. The session branch still carries 10 files not on main (security audit, reservation tests, records round) — see Phase 8. |
| 03 | Independent audit of the fee arithmetic | **DONE** | Executed `calculateWorkerDeductedQuote` over **200,000 labour values** (1..200,000, zero mismatches against an independently written `floor(l/10) + (l%10>=5)` and the half-split), plus boundary cases (1, 5, 15, 105, 999, 100k, 1M), materials independence (fee unchanged at +50,000 materials; customer 150,000, net 140,000), large amounts (1e12, 1e14, MAX_SAFE−1, overflow → refused), and malformed inputs (negative, fractional, NaN, Infinity, string, negative materials → all refused). `platformFeeFromBps` stays integer-exact across the safe-integer boundary. |
| 04 | Hunt for any live customer surcharge | **DONE** | Only `pricing.ts` adds a fee to a customer total, and no production module imports it (guard refuses the import). `momoCollection` expects `labour + materials`; `JobMoney.kt` sets `grandTotal = laborTotal + materialsSubtotal`; invoice totals sum billable lines only; cancellation retains nothing by default; seeded jobs all have `platformFee = 0` and `grandTotal = labour + materials` (6/6 rows checked). |
| 05 | Every worker-deduction path keeps the two fees separate | **DONE** | Both components present and separate in the quote (`commissionUgx`/`maintenanceUgx`), the snapshot, the ledger entry, the monthly statement (`commissionComponent`/`maintenanceComponent`) and the admin report (`platformRevenueByStream`). Release-time ledger write passes both. 29→42 lifecycle tests pass. Legacy no-labour jobs pay in full, documented and deliberate. |

## Phase 2 — Financial integrity (06–10)

| # | Task | Status | Evidence |
|---|---|---|---|
| 06 | Fee/policy fields are server-owned and immutable; release-time validation | **IN_PROGRESS — create-time gap corrected; historical provenance review outstanding** | `firestore.rules` lists all 11 snapshot fields + `platformFeePolicyVersion`/`platformFeeBps` as server-owned; `check_snapshot_fields_are_server_owned` passes (11 snapshot fields, 44 server-owned). Rules tests deny every field for owner and worker and assert a positive control. Executed `decideEscrowRelease`: snapshot net paid verbatim, corrupt net refused, net > collected refused, no-snapshot labour path computes, legacy path pays in full. |
| 07 | Server pricing is authoritative; client cannot supply a fee; re-pricing prevented | **IN_PROGRESS — snapshot writers guarded; quote/collection integration outstanding** | `priceJobQuote` prices server-side (ignores caller-supplied fee, type-checks before coercion); `onJobPricedByQuote` writes a snapshot once and skips an already-snapshotted job; `decidePricingSnapshot` refuses unusable figures. Client `ServerPricing.isSelfConsistent` refuses an inconsistent response and `PriceUnavailable` has no local fallback. |
| 08 | Pricing snapshot completeness — and it must be internally consistent | **DONE (defect fixed, commit `dfa1bdc`)** | The snapshot has 11 fields; it carries no `currency` and no timestamp (the job carries currency and Firestore its own update time) — noted, not a defect. **Real defect found and fixed:** `decideEscrowRelease` paid `workerNetEarningsUgx` verbatim and bounded it only by `customerTotalUgx`, so a snapshot whose fee was never applied released the full customer total. Reproduced: labour 100,000, fee 0, net 100,000 → **RELEASE 100,000**. Guard `reconcileSnapshotPayout` reconciles at the snapshot's OWN stamped rates (a job priced at an earlier rate still pays what it agreed; an unstamped snapshot is refused). 7 tests, 5 of them red with the guard disabled; honest lifecycle shapes all still pay. |
| 09 | The fee ledger records what was committed; no revenue loss | **IN_PROGRESS — arithmetic corrected; collection identity and fee settlement remain open** | **Defect 1:** `recordPlatformFee` recomputed the ledger from `labour + materials` and ignored the committed snapshot — on 100,000 labour + 7,500 agreed extras the release paid 97,500 while the ledger recorded payout 90,000 / customer total 100,000 and *validated ok*. A historic 800-bps job was re-priced at 1,000 the same way. Fixed: the ledger takes the snapshot, gains `additionalChargesUgx`, and `validateFeeLedger`'s identity includes it. **Defect 2:** any job with `additionalCharges` could not be collected at all (expected total was `labour + materials`, refused the committed `customerTotalUgx`, and the alternative was refused against the snapshot). Fixed: extras are part of the expected total. Verified all four stages agree (collect 107,500, release 97,500, ledger 97,500, grandTotal 107,500). 5 tests, 3 red with the fixes disabled. |
| 10 | Reconciliation and drift — advance, release, refunds interact correctly | **IN_PROGRESS — gap found, decision required** | **Offset gap found (not implemented; fail-closed reservation mitigation below):** a material advance pays 50% of materials, then the release pays the full snapshot net which includes all materials — 100,000 labour + 50,000 materials pays an advance 25,000 and a release 140,000 = **165,000 against an entitlement of 140,000**. Latent today: both paths sit behind `OUTBOUND_PAYOUTS_ENABLED = false` and nothing is deployed. `DECISIONS.md` `D-2026-11-24-48` says advances reduce the worker's receipt — no code does it. Recorded as **`D-2026-11-24-51`**; pinned by a test that trips when the switch becomes `true` (verified: flipping it turns 42/42 to 41/42). Offset mechanics = owner decision. |

## Phase 3 — Refunds, cancellations, edge cases (11–15)

| # | Task | Status | Evidence |
|---|---|---|---|
| 11 | Every reader of "what the customer paid" reads the field the policy writes | **IN_PROGRESS — prior reader fixes require collection-evidence review** | A job priced under `D-2026-11-24-48` carries `customerTotalUgx` and NEITHER `grandTotal` nor `escrowAmount`. Five readers each wrote their own chain and each omitted it. Measured on 100,000 labour + 50,000 materials (customer paid 150,000): (1) `cancelJob` → `collectedUgx` 0, so `refundOwedUgx` 0 for a paying resident; (2) the refund path → funded 100,000, so a 100,000 partial refund recorded `fullyRefunded: true` with 50,000 still owed; (3) `escrowAlerting` → undefined, a funded 240-hour job graded `UNREADABLE` and the sweep reported `atRiskUgx: 0`; (4) + (5) both invoice readers → invoice of 0. Fixed with one shared pure `customerPaidUgx(job, legacyOrder)` (`customerTotalUgx` first; each caller then keeps its OWN legacy order — `cancelJob` `escrowAmount` first because a legacy `escrowAmount: 0` means never funded, the refund path `grandTotal, laborTotal, budget`, the invoice readers `grandTotal, budget`; zero is an answer, `undefined` only when nothing is readable) and the monitor's own `escrowHeldUgx`. The sweep's Firestore projection now passes the field through. **`549ad20` is the correction of `6fea75f`**, which had flattened the three chains into one order and skipped a zero: that made the never-funded cancellation fixture (`escrowAmount: 0, grandTotal: 400_000`) report a 400,000 refund and turned the handler emulator job red. Sabotage-verified: flattened order → 3 red (13/16 → 16/16); dropping the projection field → 1 red. |
| 12 | Refund flow: authorization, idempotency, partial refunds, provider failure | **IN_PROGRESS** | `2284f0e` fixed normalized dispute decisions. Terminal-state and canonical reservation/ambiguity guards have CI evidence; post-release accounting, caller idempotency, unverified provider semantics and interrupted settlement remain unresolved. See continuation evidence below; no production-readiness claim. |
| 13 | Cancellation flow: cases A–G, who may cancel, what is owed | **IN_PROGRESS** | Inspected existing policy, handler and emulator cases; snapshot price is not proof of collection. Transactional fact pinning and canonical payment-claim checks mitigate stale decisions and payout/cancellation races; historical noncanonical claims and settlement policy remain open. |
| 14 | Disputes blocking money movement; appeal | **IN_PROGRESS** | Reviewed `settlementPermitted`, release guard, refund and dispute handler/tests. Open/appeal/refund outcomes are screened before release, but the query and payout reservation are not atomic. No end-to-end concurrency proof. |
| 15 | Edge cases: zero amounts, rounding, concurrency | **IN_PROGRESS** | Whole-safe-UGX refund validation and mismatched/malformed provider response tests added; unlike-amount refund reservations serialize; successful-retry idempotency and interrupted success application remain unsafe. |


## Continuation — protect incapacity freeze fields and serialize withdrawal

**TASK 13 / 15 / 20: IN_PROGRESS.** The rules source previously omitted `moneyMovementFrozen`,
`timersSuspended` and the incapacity report metadata from both create protection and the server-owned
update list. The owner could attempt to clear a freeze alongside an otherwise permitted job-status
transition; the assigned worker has a separate progress-transition path. The source-level finding is
not proof that a transfer occurred, and payout/refund switches remain disabled. Historic job records
may already contain untrusted fields and are not repaired or verified by this prospective rule change.

The rules now deny client create/update/delete of these five fields while server Admin SDK writes
remain available. The existing rules emulator test now checks both parties against positive controls
and create-time forgery; the static guard checks every field and both guard calls, with mutation
selftests. CI [49490801814](https://github.com/oloyaisaac/skills-exchange/actions/runs/49490801814)
on `d60c9eca` passed all eight jobs, including **194 Firestore-rules emulator tests** and **257
handler-emulator tests**. No report, transfer, deploy or live change was performed.

A separate callable-path defect was reproduced against the in-process Firestore fake: after the
worker and resident both filed reports, withdrawing the worker's report left the resident report
`OPEN` but wrote `moneyMovementFrozen=false` and `timersSuspended=false`. This is not evidence of
a real payout. Withdrawal now reads the report, job and bounded report history in one transaction,
retains the freeze if another report is open/unknown, history reaches the cap, or the job marker does
not identify the withdrawing report, and only clears it otherwise. Concurrent report filing writes
the same job, so it conflicts with the withdrawal's job read. This remains conservative for legacy
or malformed records, and a full operator recovery flow is not provided. Client confirmation text no
longer promises the job will resume. Focused fake and emulator concurrency regressions are added.
An injected transaction failure regression also verifies that neither report nor job is changed.
Local backend **2471/2471**, pure-core coverage **2152/2152** (97.05% lines, 90.25% branches,
96.62% functions), transparency and static guards passed; an isolated mutation that forced unfreeze
made the new callable regression fail. CI run 49490801814 passed the emulator concurrency regression;
[Android run 49490801823](https://github.com/oloyaisaac/skills-exchange/actions/runs/49490801823)
passed both jobs on `d60c9eca`. Historic reports missing a job binding cannot be found by this query.


## Continuation — revalidate incapacity filing facts

**TASK 13 / 15 / 20: IN_PROGRESS.** Filing previously checked the job's parties and reportable status
before risk lookups, but did not read the job inside the transaction that froze it. A removed worker or
an otherwise-finished job could therefore pass stale checks. The transaction now rereads the job,
rechecks actor and status, and rejects a changed ordered participant list or role so that report access
and the audit target cannot be derived from stale parties. Transaction retries repeat these checks.
Controlled fake tests cover participant changes, deletion, completion and a version-conflict retry;
a Firestore emulator regression injects changes before the real transaction. TypeScript build,
**2473/2473** backend tests, **2152/2152** pure-core coverage (97.05% lines, 90.25% branches,
96.62% functions), documentation/static checks and an isolated guard-removal mutation all passed
locally. CI [49497809078](https://github.com/oloyaisaac/skills-exchange/actions/runs/49497809078)
passed all eight jobs on `260b49dc`, including **194 rules / 258 handler emulator tests**.
Android run 49497809091 was superseded/cancelled by the next push, not a test failure. No actual incident, payout or deployment is asserted.

A separate double-tap race was reproduced against the in-process fake before the following change:
two concurrent filings by the same resident both succeeded and wrote two reports. This is not evidence
of a live emergency or payout.

## Continuation — serialize duplicate incapacity filing

**TASK 13 / 15 / 20: IN_PROGRESS.** Duplicate detection now runs in the same transaction as the
report, job freeze and audit. The job's read/write serializes competing filings; every retry rechecks
the report query. A new composite index supports a query scoped to the job, reporter and existing
two-minute duplicate window (including the existing future-time tolerance). Old history can no longer
hide a recent report behind the old ten-record cap. The query is bounded to 100; a full page with no
visible duplicate refuses with a support-review/emergency-services message rather than guessing about
unread history. Withdrawn reports do not block a new report unless this cap is reached, and different
parties can still report independently. Historical malformed/non-numeric timestamps are not repaired;
no operator recovery path is claimed. The required index has only been committed, not deployed.

Local backend **2477/2477**, focused incapacity **28/28**, pure-core coverage **2152/2152**
(97.05% lines, 90.25% branches, 96.62% functions), coverage transparency and relevant static checks
passed. Removing the transactional duplicate guard in an isolated copy made the interleaved-commit
regression fail. Added real-Firestore races assert one report/audit for three same-party calls (both
roles) and two reports/audits for different parties despite twelve older records. CI [49498439503](https://github.com/oloyaisaac/skills-exchange/actions/runs/49498439503)
on `bee8afa2` passed all eight jobs, including **194 rules / 260 handler emulator tests** and these
races. Android run 49498439447 was subsequently superseded/cancelled; current implementation evidence follows. Payment switches remain disabled; no deployment,
provider call, live money movement, merge or historical record rewrite was performed.

## Continuation — cancellation respects an active incapacity pause

**TASK 13 / 15 / 20: IN_PROGRESS.** The real cancellation callable against the fake changed a
paused job to `CANCELLED` / `REFUND_PENDING` while its money freeze remained true. No provider was
called and no money moved. That still contradicts the report's promise not to cancel while paused.
Cancellation now checks both pause flags inside its existing transaction. Concurrent filing and
cancellation write the same job, so the loser must revalidate rather than recording both outcomes.
Direct client/offline transitions to `CANCELLED` are likewise denied by rules while either flag is
true. This does not disable dispute filing or ground-proof uploads, whose positive controls are
included in the rules regression. Existing unfrozen cancellation remains permitted. No fee,
refund entitlement or timer implementation is introduced by this change.

Local backend **2479/2479**, focused incapacity **30/30**, pure-core coverage **2152/2152**
(97.05% lines / 90.25% branches / 96.62% functions), coverage transparency and relevant rules/static
guards passed. Removing the cancellation pause guard in an isolated copy made both new callable
regressions fail. Added real-handler tests cover both parties and either pause flag, plus an actual
concurrent filing/cancellation pair; expanded the existing rules cancellation test with paused denials
and unfrozen, dispute and proof positive controls. CI [49499333232](https://github.com/oloyaisaac/skills-exchange/actions/runs/49499333232)
passed all eight jobs on `1644db0b`, including **194 rules / 262 handler emulator tests**, the
filing/cancellation race and the direct-write pause controls. All **253** single-command documentation
checks/selftests from the CI workflow also passed locally.
[Android 49499333231](https://github.com/oloyaisaac/skills-exchange/actions/runs/49499333231)
passed both jobs on `1644db0b`: compile, lint, JVM tests, JaCoCo coverage and release/R8 build.
Prior Android runs 49497809091 / 49498439447 were superseded, not evidence of test failure.
The general `timersSuspended` field is a marker, not proof of a running no-show/SLA scheduler: no such
consumer was found in the current functions source. Historical freeze provenance, provider-request
races after reservations, operator resolution and client mirror integration remain unverified.


## Continuation — operational rollback and recovery claims

**TASK 27 / 28 (inferred ops scope): IN_PROGRESS.** The rollback runbook incorrectly claimed that
`refundEscrow` reverses a worker payout, and the restore section recommended `refreshRefundStatus`
as a money-recovery procedure. The reliability SLO table also cited an inert `reconcilePayments`
report as a measurement source. Those are documentation claims, not evidence that a payout was
actually reversed or an operator executed either path. The runbooks now state the no-clawback
boundary, preserve uncertain money records for authorized review, identify the scheduled sweep as
inert, and describe case intake and fingerprints as non-settling assertions rather than recovery.
The deploy-runbook guard checks these warnings with negative selftests. No real recovery workflow,
backup, deployment, operator decision, or provider verification is claimed.

## Continuation — historical failed refunds are not proof of non-payment

**TASK 12 / 15: IN_PROGRESS.** The production refund reservation previously excluded all historical
`FAILED` rows from committed amounts and allowed another request, even though earlier provider/transport
failures may be ambiguous. The pure arithmetic helper remains available for callers with proven
non-payment, but the production transaction now refuses any `FAILED` history before writes; even a
current token-before-provider failure needs reconciliation until an evidence-backed recovery flow
exists. This may strand valid retries, deliberately, and does not establish that any real double
refund occurred. `SUCCESS` rows are still counted, not erased or reclassified; historical provenance,
collection matching, post-release accounting and retry idempotency remain open. Refunds remain disabled.
The TypeScript build, backend tests **2469/2469**, coverage **2152/2152** (97.05% lines,
90.25% branches, 96.62% functions), transparency and static guards passed locally. Removing the
FAILED-history refusal in an isolated mutation made the new focused test fail. CI
[49489350290](https://github.com/oloyaisaac/skills-exchange/actions/runs/49489350290) on `0836d2c`
passed all eight jobs, including **256 handler-emulator tests** and the new regression. Android run
[49489350009](https://github.com/oloyaisaac/skills-exchange/actions/runs/49489350009) passed both
jobs on the same commit. No provider call or deployment is involved.

## Continuation — Android refund evidence under version skew

**TASK 12 / 15: IN_PROGRESS.** An updated Android client can still reach an older server whose
read-only response described a historical stored success as provider-confirmed. The client parser
now treats every read-only response as requiring reconciliation, refuses an absent, invalid or
unsafe amount and rejects a non-UGX currency, without trusting the server's outcome sentence. This
is intentionally conservative until an evidence contract exists. A regression covers legacy server
success, failure and other statuses. Local Kotlin execution is unavailable because no JDK is
installed; Android CI is required. CI run 49488196442 at `19c1d3b` failed the onboarding-doc guard
because the newly added test file changed the Android test-file count from 116 to 117; this count is
corrected in this continuation; the other seven CI jobs passed, including the 255 handler-emulator
tests and backend build/tests. Android run [49488196329](https://github.com/oloyaisaac/skills-exchange/actions/runs/49488196329)
passed both jobs on `19c1d3b`, including JVM tests and release build. Successful cancellation display
also uses a neutral message
instead of relaying an older server's refund promise; failed attempts keep their reason or use a
neutral fallback. The tradeoff is that the client does not display the server's assessed amount or
split until a versioned, verified messaging contract exists. A prior cancellation message is cleared
before each local check to avoid displaying it on a later refused attempt. This does not update
installed clients or deployed backend code.

## Continuation — collection and confirmation state alignment

**TASK 10 / 13 / 15: IN_PROGRESS.** Collection validation previously blocked only funded or
released escrow, while provider-success confirmation only locks `QUOTE_PENDING`. A job with an
allowed job status but refunded, pending-refund, missing or unknown escrow state could therefore be
accepted for a collection that confirmation would not lock. Collection validation also ignored
`moneyMovementFrozen`, including during confirmation. This is a latent path in the current build:
`createMoMoCollection` requires both outbound payout and refund switches, which remain false. No
real provider transaction was attempted and no historical double collection is asserted.

Validation now requires exactly `QUOTE_PENDING` and refuses a true or malformed freeze flag;
transactional collection reservation revalidates the same fields and pins freeze and agreed
additional charges. Confirmation preserves a reported provider success without locking a frozen
job. Historic provider outcomes still require reconciliation; this is not an offset, recovery,
refund, or dispute atomicity policy. A freeze occurring after reservation but before the provider
request is not atomic with that external call. Local backend tests passed **2468/2468**, pure-core
coverage **2151/2151** (97.05% lines, 90.29% branches, 96.31% functions), and static guards
passed. Removing either the escrow-state or freeze check separately caused the focused unit test
to fail in isolated copies. CI run 49488196442 passed the 255 handler-emulator tests including the
new reservation and confirmation checks; its only failure was the now-corrected Android test-file
documentation count. Android run 49488196329 passed both jobs on the same commit.

## Continuation — refund status presentation

**TASK 12 / 13 / 15: IN_PROGRESS.** The read-only refund callable previously treated a stored
`SUCCESS` as provider confirmation, despite historical records that may have used a collection
reference; it also described `FAILED` as a provider rejection and `RESERVED` as pending at the
provider. The job-level read filtered out failed attempts, limited an unordered query to 20, and
selected the highest amount while calling it the latest. These are presentation defects, not proof
of a transfer or an authorization to settle one.

Both read-only views now report `NEEDS_RECONCILIATION` without changing documents or contacting a
provider. The job view reads at most two records of any status and refuses to pick one if multiple
exist. This is deliberately conservative, including for newer records, until verified evidence and
an aggregate/status contract exist. Android shows an uncertainty warning on lookup failure; the
cancellation response describes an assessment rather than promising a refund. No fee, recovery,
escrow, or provider policy was changed. This does not implement reconciliation or end-to-end
refund settlement and may require an operator for otherwise valid records.

Local TypeScript build, backend **2468/2468**, coverage **2151/2151** (97.05% lines,
90.26% branches, 96.31% functions), focused callable tests and static guards passed. Isolated
mutation checks made the callable tests fail when the direct read falsely returned success (five
failures) or when the multi-record refusal was removed (one failure). Initial emulator and Android
verification was pending when this entry was written; subsequent CI evidence follows. CI run [49487136921](https://github.com/oloyaisaac/skills-exchange/actions/runs/49487136921)
on `7c77698` passed the 254-handler emulator and six other jobs, but failed the coverage-document
check because the index coverage changed from the previously documented 44.59% to 44.42%; the
reported figures are corrected and the transparency guard passes locally in this continuation.
Android run [49487136875](https://github.com/oloyaisaac/skills-exchange/actions/runs/49487136875)
passed both jobs on `7c77698`. No provider call, live transaction, deployment or payment switch
change was made.

## Continuation — legacy release evidence CI

`a4f4672` passed all eight jobs in [CI 49384760409](https://github.com/oloyaisaac/skills-exchange/actions/runs/49384760409),
including the extended **253 handler emulator tests**, and both jobs in
[Android 49384761117](https://github.com/oloyaisaac/skills-exchange/actions/runs/49384761117).
The modern reservation checks preserve the canonical legacy row; they do not establish that every
historical payout uses that identifier or that its provider outcome is known.

## Continuation — preserve legacy release evidence before new payouts

**TASK 10 / 15 / 16: IN_PROGRESS.** An older release may exist only at
`momo_payouts/PAYOUT-{jobId}`, while the modern payout and advance reservation transactions checked
only `payouts` and `materialAdvances`. If a historical job also lacks a release marker, the disabled
outbound path could miss the legacy evidence. This is source-level risk, not proof of an actual
second transfer. Both reservation transactions now read that canonical legacy document and refuse
any status without changing it. Existing emulator cases were extended for queued, pending, failed and
successful-looking records; they await CI. Noncanonical legacy identifiers and external provider
outcomes remain unresolved, and the payout switch is still false.

Local build, backend **2468/2468**, pure coverage **2151/2151** (97.05% lines / 90.26% branches /
96.31% functions), claim, switch, fee, contract, count and transparency checks passed. No emulator or
provider was run locally.

## Continuation — quote-label and escrow-guard CI

`e3e62cd` passed all eight jobs in [CI 49382504835](https://github.com/oloyaisaac/skills-exchange/actions/runs/49382504835)
and both jobs in [Android 49382505085](https://github.com/oloyaisaac/skills-exchange/actions/runs/49382505085),
including the new quote-submission and pre-funding acceptance tests. The phase summaries below were
also updated to distinguish mitigated historical risks from outstanding policy, provider, historical
record and server-integration gaps. This is not a production-readiness, deployment or payment claim.

## Continuation — quote submission labels and pre-funding acceptance

**TASK 07 / 15 / 24: IN_PROGRESS.** The quote submission boundary and its pure authorization helper
still used the raw enum parser, so the `Requested` label actually stored by job creation could not
receive a local quote. Both now use the existing shared vocabulary; unknown and terminal states still
fail closed. Quote acceptance now refuses an escrow state other than `QUOTE_PENDING`, instead of
locally repricing a job with a prompt, funding or unknown state. The pure response helper uses the same
status vocabulary. New Robolectric tests exercise local quote submission for display labels and
refusal of non-pre-funding acceptance. The Kotlin tests await Android CI; no JVM is installed locally.
This does not make quote acceptance server-authoritative, sync labour/material fields, or enable money.

`3082fc5` passed all eight jobs in [CI 49380980855](https://github.com/oloyaisaac/skills-exchange/actions/runs/49380980855)
and both jobs in [Android 49380980835](https://github.com/oloyaisaac/skills-exchange/actions/runs/49380980835),
including the local stale-job and terminal-label regressions.

## Continuation — local quote response revalidation and collection status mismatch

**TASK 07 / 15 / 24: IN_PROGRESS.** Android's quote response parsed only enum spellings; a terminal
Room display label such as `Review` or `Completed` parsed as null and bypassed the terminal-state
guard. Unknown states also fell through. The response path now uses the shared vocabulary and refuses
unknown states. It also rereads authorization, status, escrow, assignment and pricing facts inside the
Room transaction after the server-pricing suspension, refusing to overwrite a locally changed job.
New Robolectric tests cover terminal/unknown labels and changes during pricing. This is only a local
Room boundary: it does not implement a server-side quote acceptance, prove Firestore consistency, or
prevent changes by another device. Java is unavailable locally, so these tests await Android CI.

**TASK 11 / 12 / 16: IN_PROGRESS — concrete status mismatch.** The confirmed collection path writes
`momo_transactions.status = SUCCESSFUL`; `performEscrowRefund` selects `status == SUCCESS`, and
`decideRefund` also requires `SUCCESS`. Consequently the current verified collection shape cannot
satisfy that refund path even if the switches were changed. `recordPlatformFee` and the refund-effect
funding lookup similarly query only `SUCCESS`. A `SUCCESSFUL` record may also explicitly have failed
to lock escrow, so simply accepting the spelling would be unsafe. Verified provider evidence,
transaction/job lock identity, historical `SUCCESS` provenance, duplicates and funding selection must
be reconciled together. Refunds and payouts remain disabled; no live payment outcome is asserted.

`33aa2a2` passed all eight jobs in [CI 49379370662](https://github.com/oloyaisaac/skills-exchange/actions/runs/49379370662),
including **253 handler** and **194 Firestore rules** tests, and both jobs in
[Android 49379371296](https://github.com/oloyaisaac/skills-exchange/actions/runs/49379371296),
including the status-normalization Kotlin regression. Superseded runs for `68f4d3d` were cancelled.

## Continuation — Android job-mirror status normalization

**TASK 07 / 16 / 24: IN_PROGRESS.** Source tracing showed `syncJobToFirestore` sends a normalized
Firestore status, but passes the raw Room status to `JobSyncPolicy`: a newly created `Requested` job
was therefore classified as non-editable and its `budget`/`grandTotal` were omitted from the create
payload. `JobSyncPolicy` now uses the same `JobStatusVocabulary.firestoreValue` translation before
filtering. Unknown statuses and non-`QUOTE_PENDING` escrow still withhold price fields; Firestore
rules continue to decide whether an update is permitted. A Kotlin unit regression covers display and
cloud spellings, unknown/accepted states and funded escrow.

This is a targeted client payload correction, not an end-to-end quote acceptance or payment fix.
The mirror still does not include labour/material components, quote acceptance remains Room-only,
and the `ACCEPTED_FUNDED` integration discrepancy remains. Onboarding, count, documentation and diff
checks passed; Java is unavailable locally, so the Kotlin test and Android build await CI. No device
or live payment was exercised.

## Continuation — direct dispute rules CI and legacy SUBMITTED status

`ae3bfb3` passed the Firestore rules emulator (**194 tests**, 13 Storage tests still skipped) and six
other jobs in [CI 49378600066](https://github.com/oloyaisaac/skills-exchange/actions/runs/49378600066).
The documentation job **failed** `check_audit_numbers`: `REMAINING_TASKS.md` still quoted 193 rules
tests. That sentence now says 194 and the guard passes locally. Both jobs in
[Android 49378600074](https://github.com/oloyaisaac/skills-exchange/actions/runs/49378600074) passed.

A further review found the callable dispute history query omitted the canonical `SUBMITTED` state.
It now includes that state, with an emulator regression for a legacy row that has no filing lock.
The new assertion awaits CI; direct client writes, caller idempotency and payout/dispute concurrency
remain unresolved. Build, count, documentation-number and concurrency guards passed locally.

## Continuation — constrain legacy direct dispute creation

**TASK 14 / 20: IN_PROGRESS.** The legacy Android path still writes `disputes` directly, and the
previous rule checked only `reportedBy`. That permitted a signed-in user to file against unrelated
people or create a purportedly resolved dispute, including fabricated resolution fields. The rule
now accepts the existing Android `OPEN` shape only when the reporter and respondent are the two
current job parties; it rejects extra fields and nonempty resolution/admin fields. The test covers
owner and worker positive controls, forged resolution/status, stranger, wrong subject and missing job.
Existing documents are not rewritten, and legacy jobs without a canonical participant pair now fail
closed. The callable remains available for server-validated intake.

This does **not** provide the callable's description/category/deadline validation, deduplicate direct
writes, or serialize direct dispute writes with payouts. Android's offline mirror and pending retry
need a coordinated migration before direct creates can be removed. Local rules structure, function
scope, authorization, field-parity, suite and snapshot guards passed; the new rules emulator test
awaits CI (no local emulator). The rules suite pin is now **194 passed / 13 skipped**.

`cbc2cdd` passed all eight jobs in [CI 49378057830](https://github.com/oloyaisaac/skills-exchange/actions/runs/49378057830),
including **253 handler emulator tests** and the callable filing race. Its
[Android 49378057874](https://github.com/oloyaisaac/skills-exchange/actions/runs/49378057874) was
still running at this check.

## Continuation — callable dispute filing concurrency

**TASK 14 / 15 / 20: IN_PROGRESS.** `fileDispute`'s duplicate query and document creation were
separate, allowing simultaneous callable requests by one party to both create live disputes. Its
status filter also omitted `UNDER_INVESTIGATION`, `DECIDED` and `APPEALED`. The callable now uses a
server-only per-job/party filing lock, rereads current job parties inside the transaction, checks the
prior locked dispute and creates the new dispute and lock atomically. Unknown or damaged lock history
requires review, and an already-resolved/withdrawn locked dispute is preserved. The existing query
also includes the missing live lifecycle states. A new race test and lifecycle test await emulator CI.

This is **not** a complete dispute boundary: Firestore rules still permit direct client creates, and
Android still contains a direct mirror path. Those writes do not take this lock and can bypass the
callable's validation. Migrating that path, rules, and all update/appeal flows needs coordinated work;
this change does not claim to serialize disputes with payout reservations or prevent all duplicate
filings. No user report was removed or automatically refused after a payout.

Local build and backend **2468/2468**, pure coverage **2151/2151** (97.05% lines / 90.26% branches /
96.31% functions), count, race, claim, fee, switch, contract, reachability and transparency checks
passed. The two new emulator tests have not run locally.

`e36be41` passed all eight jobs in [CI 49377263229](https://github.com/oloyaisaac/skills-exchange/actions/runs/49377263229),
including all **251 handler emulator tests**, and both jobs in
[Android 49377262480](https://github.com/oloyaisaac/skills-exchange/actions/runs/49377262480).
That passing contention test is evidence for this run, not proof of the earlier error's root cause.

## Continuation — cancellation boundary and refund query retry

**TASK 12 / 13 / 15: IN_PROGRESS.** `cancelJob` pinned job facts but did not read payout, advance or
refund claims. If a claim committed first without changing the job, cancellation could still record a
full refund owed. Its transaction now reads the shared refund lock and canonical payout/advance
records before changing the job; if cancellation wins first, the changed job invalidates a payout
reservation. A refund may still be initiated *after* a valid cancellation, as the existing flow intends.
This fails closed on even failed-looking claims and does not settle or claw back any worker payout.
Three emulator tests cover existing evidence, concurrent cancellation/release and refund ordering.
They await CI; historical noncanonical documents and dispute races remain open.

[CI 49375758617](https://github.com/oloyaisaac/skills-exchange/actions/runs/49375758617) for
`ff75e66` passed both new refund/advance and refund/release concurrency tests and 245 other handler
tests, but **failed** the pre-existing unlike-amount refund race with `3 INVALID_ARGUMENT: Transaction
is invalid or closed` while reading history (247/248). Seven other CI jobs passed. The same symptom
occurred in earlier runs; the cause is not established. The refund transaction now retries at most
three times **only** if that exact error arises during the history read before any transaction write;
other reads and any commit error propagate without retry. Three local unit tests cover the bound,
pre-write behavior and non-retry of potentially ambiguous commit errors. This does not claim a root
cause or fix caller-level refund idempotency. A new CI run is required to verify the emulator result.

Build, backend **2468/2468**, pure coverage **2151/2151** (97.05% lines / 90.26% branches / 96.31%
functions), count, claim, fee, switch, contracts, reachability, concurrency and transparency guards
passed locally. The coverage documentation was updated to the newly measured aggregate and a historical
supply-chain count corrupted by a broad test-count replacement was restored to its original value.
[Android 49375758817](https://github.com/oloyaisaac/skills-exchange/actions/runs/49375758817) passed
both jobs for `ff75e66`; the earlier Android runs 49374527709 and 49375090552 were cancelled.

## Continuation — serialize canonical refund, payout and advance reservations

**TASK 10 / 12 / 15: IN_PROGRESS.** The refund reservation lock and canonical payout/advance
reservations previously occupied different Firestore documents, so each could validate without seeing
the other's in-flight claim. This is a disabled-path race; no real duplicate payment or refund is
claimed. All three transactions now read the job and refund lock in the same order. Refund reservation
writes that lock and checks the canonical release and advance claims/slot, including the legacy release
mirror. Release and advance reservation refuse any existing refund lock. Existing evidence is retained.
A release already recorded on the job may still be followed by a refund under the existing path; the
worker payout is never reversed or modified. An advance record blocks automatic refund until review.

This is deliberately conservative: even a refund attempt that failed before the provider was called
leaves the job unable to auto-release, pending a reviewed reconciliation process. It does not prove
historical noncanonical payout/refund records absent, settle the financial consequences of a
post-release refund or advance, or fix the separate settlement and dispute/cancellation races.
Firestore transactions use server-side document contention, not a process-local mutex. Four emulator
regressions exercise both concurrent reservation orders, conflicting history, and preservation of the
worker payout after release. They await CI. Local build, backend **2465/2465**, pure coverage
**2148/2148** (97.25% lines / 90.39% branches / 96.89% functions), concurrency, count, claim, fee,
switch, contract, reachability and transparency checks passed. No emulator was run locally.

The `7605183` Android run was cancelled by a newer run; it did not pass. The later CI and Android
runs for `367fa20` were still in progress at this check.

## Continuation — pricing-boundary CI and payout status gap

`7605183` passed all eight jobs in [CI 49374527464](https://github.com/oloyaisaac/skills-exchange/actions/runs/49374527464),
including the **244 handler emulator tests** and both new collection/snapshot race tests. Its
[Android 49374527709](https://github.com/oloyaisaac/skills-exchange/actions/runs/49374527709) was
in progress at this check; do not infer its outcome.

**TASK 10 / 16: IN_PROGRESS.** A further source review found that `getMoMoPayoutStatus`, if
`OUTBOUND_PAYOUTS_ENABLED` were ever enabled, queries using a previously read ledger, updates payout
status outside a transaction, and subsequently credits the wallet. Concurrent provider observations
can race or leave a success/credit crash window; its terminal fast path also does not itself repair a
missing credit. The current false switch returns reconciliation before provider access and mutation, so
this is a disabled-path finding, not a demonstrated live duplicate or missing credit. Historical payout
and wallet evidence, verified provider identifiers and idempotent atomic transition/recovery require
further investigation before enablement. Existing provider switches remain false.

## Continuation — block new snapshots after job-level money evidence

**TASK 06 / 07 / 16: IN_PROGRESS.** Even after snapshot overwrite protection, both pricing writers
could introduce a *first* snapshot after a collection had been reserved or funds were locked. The quote
snapshot transaction also did not notice a partial existing snapshot without a version marker. Those
are source-level paths, not evidence of a real charge or payout.

Creating a new snapshot now requires `escrowStatus == QUOTE_PENDING` and no job-level collection,
lock, release, refund or advance evidence. Both writers check this while holding the job transaction;
the quote writer also refuses partial snapshot evidence. A matching existing snapshot can still be
preserved without re-pricing. The agreement emulator fixtures were changed to pre-funding state for
new snapshot creation; new tests separately cover funded/ambiguous jobs and races against the actual
collection reservation transaction. Local build and focused **21/21**, backend **2465/2465**, coverage
**2148/2148** (97.25% lines / 90.39% branches / 96.89% functions), count, concurrency, claim, fee,
switch and coverage-transparency guards passed. Four new Firestore emulator tests await CI.

This is a conservative availability change: legacy jobs with missing/uncertain escrow state need review
rather than a new snapshot. A clear job document does **not** prove no older unmarked collection exists;
refund/payout/dispute reservations in other documents and races after a money claim remain unresolved.
The snapshot trigger can only refuse and log; it cannot undo an acceptance or prove collection safe.

The amended snapshot-writer race at `7d6e7cf` passed all eight jobs in
[CI 49373791662](https://github.com/oloyaisaac/skills-exchange/actions/runs/49373791662), including
all 240 handler emulator tests, and both jobs in
[Android 49373791469](https://github.com/oloyaisaac/skills-exchange/actions/runs/49373791469).
The superseded Android run 49373182942 was cancelled, not passed.

## Continuation — snapshot race CI guard

[CI 49373182890](https://github.com/oloyaisaac/skills-exchange/actions/runs/49373182890) for
`308c3ac` passed the **240 handler emulator tests**, including the snapshot writer race, and six other
jobs. Its documentation job failed because the new race test did not use an aggregate assertion
recognized by `check_concurrency_coverage`. The test now asserts exactly one valid pairing between
the transaction outcome and the snapshot source; the guard passes locally. The amended assertion
requires another CI run. The associated Android run was still in progress at this check.

## Continuation — preserve committed pricing snapshots on agreement binding

**TASK 06 / 07: IN_PROGRESS.** A formal agreement's final acceptance wrote its freshly calculated
snapshot over any existing quote snapshot, even if the existing price, rates or provenance differed.
The delayed quote trigger already uses a transaction, but the agreement writer also needed a guard.
No deployed repricing or payout is claimed.

The binding transaction now leaves a complete matching quote/agreement snapshot unchanged, including
its source and historical values; a partial, unknown-source or conflicting snapshot fails closed for
reconciliation. It also refuses to replace a different or incomplete previously recorded binding.
The quote writer and agreement writer both transact on the job. A pure regression covers exact and
partial records; three new Firestore emulator tests cover matching preservation, conflicting records
and concurrent quote/agreement commits. They await CI. Local build and focused tests **32/32**,
backend **2464/2464**, coverage **2147/2147** (97.24% lines / 90.35% branches / 96.88% functions),
fee/switch/claim/contracts/transparency and documentation guards passed. The comparison does not prove
historical provenance, does not authorize a new amendment over an old binding, and does not serialize
with payout or refund reservations; those remain unresolved. Pricing a job with no snapshot after a
collection is another open boundary, not made safe by this matching check.

The overflow and invalid-historical-terms change at `f66a8aa` passed all eight jobs in
[CI 49372166245](https://github.com/oloyaisaac/skills-exchange/actions/runs/49372166245) and both jobs
in [Android 49372166185](https://github.com/oloyaisaac/skills-exchange/actions/runs/49372166185).

## Continuation — agreement total overflow and invalid historical terms

**TASK 07 / 15: IN_PROGRESS.** Agreement term validation checked each numeric component separately,
but their sum could exceed JavaScript's safe-integer range. `buildPricingSnapshot` likewise checked
labour and materials together but added extra charges without checking the final total. The binding
handler previously swallowed *any* snapshot error and committed the final acceptance without a
snapshot, assuming the job should then use the legacy gross payout path. No real charge or payout was
made in this investigation.

New proposals/amendments now reject an unsafe combined total. The snapshot builder rejects unsafe
additional-charge totals and explicit null extras while still allowing missing optional extras as zero.
Before a binding write, historical terms are revalidated; if they cannot be priced safely, the final
acceptance and job update are both refused for reconciliation, leaving existing records intact. This
does not rewrite historic agreements or decide their payout. Focused tests **31/31**, full backend
**2463/2463**, pure coverage **2146/2146** (97.24% lines / 90.33% branches / 96.88% functions),
platform-fee, switch, suite and transparency guards passed locally. The added historical-record
Firestore emulator regression awaits CI.

The superseded-acceptance and party check at `b528972` passed all eight jobs in
[CI 49371483385](https://github.com/oloyaisaac/skills-exchange/actions/runs/49371483385) and both jobs
in [Android 49371483372](https://github.com/oloyaisaac/skills-exchange/actions/runs/49371483372).

## Continuation — agreement acceptance and current parties

**TASK 07: IN_PROGRESS.** A party could finish accepting an older version after it was superseded by
an amendment, allowing obsolete terms to bind. Also, acceptance relied on the agreement's stored
parties without checking whether the job had since been reassigned. Both are source-level findings;
no live money movement is asserted.

Acceptance transactions now read the job before the agreement (the same order as proposals), require
the latest version, and verify the stored client/provider match the current job's distinct owner and
assigned worker before recording any acceptance. Prior versions and acceptances remain stored; stale
retries and reassigned-party cases require review instead of changing historical records. Tests add
superseded-version and reassignment cases and make the concurrent amendment/acceptance test accept
either correct transaction ordering. Local build, **21** focused tests, backend **2463/2463**, pure
coverage **2146/2146**, suite/contracts/transparency checks passed. The **236** handler emulator
suite including the new cases awaits CI. This does not prevent a binding agreement from overwriting an
existing quote snapshot, repair historical partial agreements, or serialize with money reservations.

The advance-slot change at `2f36e57` passed all eight jobs in
[CI 49370611752](https://github.com/oloyaisaac/skills-exchange/actions/runs/49370611752), including
both new reservation emulator tests, and both jobs in
[Android 49370611651](https://github.com/oloyaisaac/skills-exchange/actions/runs/49370611651).

## Continuation — transactional advance-slot authorization

**TASK 10 / 15: IN_PROGRESS.** `createMoMoMaterialAdvance` previously decided ownership, freeze,
worker and amount from an early job read, then claimed `materialAdvances/{jobId}` in a transaction
that read only the advance row. It could overwrite a historical `FAILED` or malformed row, and a
release could already have claimed its payout before the advance wrote a misleading PENDING slot.
Its decision also coerced string/boolean materials values, despite the helper's strict-number contract.
These are source-level findings behind the disabled outbound switch, not proof of a paid advance.

A new transaction rereads the job and rederives the decision, checks that amount, subtotal and worker
still match the earlier decision, and reads the canonical release, advance slot and advance payout in
the same order as the payout reservation. It creates a slot only when all are absent. Existing slots,
including `FAILED` and blank-status rows, are never overwritten. Materials must be a positive safe
integer number rather than coerced data. Two new Firestore emulator tests cover stale authorization,
historical row preservation, and a release-versus-slot race; they await CI. Local build, **49** focused
tests, backend **2463/2463**, pure coverage **2146/2146** (97.24% lines / 90.32% branches / 96.88%
functions), count/claim/switch/contract guards passed. This does not implement the advance offset,
verify provider status, bind the worker-profile phone number, address noncanonical legacy records,
or serialize advances against refunds and disputes.

The cashout correction at `abdd456` passed all eight jobs in
[CI 49369361679](https://github.com/oloyaisaac/skills-exchange/actions/runs/49369361679), including
its new transaction emulator regression. [Android 49369361688](https://github.com/oloyaisaac/skills-exchange/actions/runs/49369361688) passed.

## Continuation — cashout failure compensation

**TASK 12 / 15: IN_PROGRESS.** Source tracing found `requestWalletCashout` unconditionally called
`releaseWithdrawalReservation` on *every* payout error. That credited the wallet and wrote a reversal
for a `PROCESSING` withdrawal even when an error followed a provider request and its outcome was
unknown. The handler is currently blocked by the false outbound switch; this is a latent path, not an
observed provider transfer or duplicate withdrawal. The payout core also currently asks for a `jobs`
document whose id is the withdrawal id, so an ordinary cashout may fail before provider submission;
this does not prove all possible histories or id collisions are safe.

The unsafe automatic compensation helper was removed. On an error, a transaction flags only the
same owner's still-`PROCESSING` withdrawal `NEEDS_RECONCILIATION` without changing the wallet,
ledger or payout. It does not overwrite a concurrent terminal state and does not assert whether a
transfer happened. This conservatively holds even a provably pre-provider failure for review; a safe,
provider-verified recovery protocol remains to be designed. A Firestore emulator regression exercises
the transaction, historical reference preservation, no reversal and terminal-state protection;
that new test awaits CI. Build, backend **2463/2463**, pure coverage **2146/2146**, suite, claim,
switch and documentation checks passed locally. No real MTN request was made.

For `48c8417`, [CI 49368001858](https://github.com/oloyaisaac/skills-exchange/actions/runs/49368001858)
passed the **231 handler emulator tests**, including both cross-kind regressions, and six other jobs;
the backend job failed its documentation coverage guard because CI measured whole-codebase coverage
75.87% versus the documented 75.95% (±0.05 tolerance). [Android 49368002055](https://github.com/oloyaisaac/skills-exchange/actions/runs/49368002055)
passed. This continuation updates the coverage figure for the changed tree; the new CI result is pending.
The earlier Android run 49367343028 was cancelled when superseded, not passed.

## Continuation — fail-closed advance/release reservation boundary

**TASK 10 / 15: IN_PROGRESS — offset policy still unresolved.** `decideEscrowRelease` pays the
whole committed worker net, including materials, even if a material advance has been made. The
payout claim used to separate advance and release by kind, so neither deterministic claim protected
against the other. Both paths are disabled; no actual double payment was observed.

As an interim safety block, the payout reservation transaction now reads the canonical release
payout, `materialAdvances/{jobId}` and canonical advance payout in the same order for either kind.
It refuses a release when an advance slot or payout exists (including failed or malformed historical
rows), or when job-level advance markers are not clearly absent/zero; it refuses an advance when a
release payout exists. An existing canonical payout also blocks an alternate caller-provided payout
id. The current advance callable creates its slot before submitting to the payout core, so the release
transaction sees or conflicts with that slot; if release wins before slot creation, the advance payout
transaction sees the release claim. This deliberately sends uncertain records to reconciliation rather
than computing an offset, reopening a failed record, or changing worker entitlements.

Two Firestore emulator tests were added for legacy slot/status evidence, concurrent cross-kind claims,
and the real payout core with a stub provider; they await CI. Local build, 57 focused tests, backend
2463/2463, coverage 2146/2146 and claim/switch/contracts guards passed. This does not prove all
historical noncanonical payout records are found, repair the separate advance-slot state machine,
serialize with refunds/disputes, verify provider settlement or implement an offset. The pure
`decideEscrowRelease` arithmetic still shows the overpayment if a caller bypasses the transaction;
the disabled-switch tripwire remains. Historical and ambiguous cases need review.

The preceding payout-outcome change at `6f17be6` passed all eight jobs in
[CI 49367342995](https://github.com/oloyaisaac/skills-exchange/actions/runs/49367342995), including
its historical-record emulator assertion. Its Android run was still in progress at this check.

## Continuation — payout ambiguous outcomes and historical retries

**TASK 10 / 12 / 15: IN_PROGRESS.** In the disabled outbound path, `submitDisbursement` treated any
non-timeout Axios exception as proof that the provider had not accepted a request and treated every
non-202 response (including HTTP 500) as a definite failure. It deleted the claim and subsequently
wrote `PAYOUT_FAILED`. Apart from unverified outcome semantics, that delete/write interval allowed a
new claimant to reserve the same deterministic id before the old failure write. No provider call or
actual repeat payout was observed. Existing historical `PAYOUT_FAILED` records are not proof of no
payment, because the older code produced them for these responses.

Submission now retains the claim and records `PAYOUT_UNKNOWN` for all network errors and non-202
responses. It avoids promising no transfer. The reservation transaction refuses to overwrite **any**
existing payout record, including historical failed rows; this is conservative and may require manual
reconciliation before a safe retry. `PAYOUT_RESERVED` no longer claims a request was never sent: a
crash can occur after send and before the update. An ambiguous material-advance result is marked
`NEEDS_RECONCILIATION` instead of `FAILED` and rejected on a repeat attempt. This does not verify the
provider or solve cross-kind payout races; records from the former implementation still require review.

Local build and focused tests **63/63**, full backend **2463/2463**, pure coverage **2146/2146**
(97.24% lines / 90.32% branches / 96.88% functions), money-claim, switch, suite-count, contracts and
reachability guards passed. The updated Firestore emulator assertion checks historical records are not
overwritten; it awaits CI. The earlier documentation-only `7987083` passed
[CI 49362698179](https://github.com/oloyaisaac/skills-exchange/actions/runs/49362698179) and
[Android 49362698290](https://github.com/oloyaisaac/skills-exchange/actions/runs/49362698290).

## Continuation — strict snapshot component validation

**TASK 06 / 10: IN_PROGRESS.** An offline pure decision probe showed a synthetically constructed
zero-rate snapshot could treat `commissionUgx: null`, `maintenanceUgx: false`, or `platformFeeUgx: ""`
as numeric zero; numeric strings were also accepted for labour and net. This was not a live payout,
and the synthetic zero-rate fixture does not establish that zero-rate pricing was ever authorized.
Snapshot reconciliation now requires actual safe-integer numbers for labour, net, total and fee
components, and rejects malformed fields rather than coercing them. Legitimate numeric historical rates
are still checked at their recorded rate, not repriced; malformed historical snapshots will instead
need reconciliation, and historical type distribution is unknown. Legacy no-snapshot paths are unchanged.
Missing/null net currently selects the older fallback branch, so this is not a complete snapshot
provenance or partial-record fix. Local build, focused tests **43/43**, backend **2463/2463**, coverage
**2146/2146** (97.24% lines / 90.28% branches / 96.88% functions), and relevant guards passed.
The code at `26082d1` passed all jobs in [CI 49361947839](https://github.com/oloyaisaac/skills-exchange/actions/runs/49361947839)
and [Android 49361948211](https://github.com/oloyaisaac/skills-exchange/actions/runs/49361948211).

The ordered refund-lock change at `5d1fad6` passed all eight jobs in
[CI 49361018042](https://github.com/oloyaisaac/skills-exchange/actions/runs/49361018042), including
its previously failing concurrent refund emulator test, and both jobs in
[Android 49361018267](https://github.com/oloyaisaac/skills-exchange/actions/runs/49361018267). One
passing run does not prove the root cause of the earlier failures or guarantee contention cannot recur.

## Continuation — concurrent refund reservation CI failure

**TASK 08 / 09: IN_PROGRESS.** The backend handler emulator job failed in both
[CI 49358566651](https://github.com/oloyaisaac/skills-exchange/actions/runs/49358566651) and
[CI 49360108026](https://github.com/oloyaisaac/skills-exchange/actions/runs/49360108026), in the
unlike-amount concurrent refund test with `3 INVALID_ARGUMENT: Transaction is invalid or closed`
while reading refund history. The latter run passed the payout reservation emulator assertion and
all seven other CI jobs; its [Android run 49360107970](https://github.com/oloyaisaac/skills-exchange/actions/runs/49360107970) passed.
This is a reproducible CI failure across two runs, not evidence of an actual over-refund; its root cause
is not proven. The transaction started its lock-document and history-query reads concurrently, which
could cause lock ordering contention. It now awaits the lock-document read before reading the history,
while retaining all reads and the claim within one transaction. The concurrency assertion is unchanged.
Build and focused refund tests passed locally (13/13); emulator verification of the proposed ordering
change is still pending. Refund movement remains disabled.

## Continuation — payout decision snapshot and freeze

**TASK 10 / 12 / 13 / 15: IN_PROGRESS.** Source review found that the release wrapper computed its
amount and worker from an initial job read, but `initiatePayout` later reread the job and passed that
later document to the reservation. The reservation did not pin canonical `assignedProviderUid`,
freeze state, committed snapshot fields, or several other amount inputs. A change between the first
read and the reservation could therefore escape the stale-job check. Separately, the payout core
matched only legacy worker fields, and material advance did not check `moneyMovementFrozen`.
These are source-level races/gaps behind the disabled payout switch, not evidence of an actual transfer.

The release and advance wrappers now pass their **decision-time** job to the payout reservation.
The transaction compares canonical assignment, freeze state, escrow and snapshot/fee inputs, and
legacy phone/currency with that original record. The payout core gives the canonical worker UID
precedence and refuses frozen jobs; the advance decision also refuses a frozen job. A pure regression
checks that the original decision-time document reaches the claim and the provider stub is not called
on drift; the existing Firestore emulator test now tries changed assignment, freeze and financial
fields. Local build and focused tests passed **49/49**; backend tests **2462/2462**, pure-core coverage
**2145/2145** (97.21% lines / 90.21% branches / 96.88% functions), and payout/claim guards passed.
The expanded emulator assertion has not run locally and needs CI.

This is not a unified money lock. A refund, dispute, cancellation, hold, worker-profile update, or
other writer can still race with or follow a payout reservation, and advance offset remains unresolved.
No change enables live money movement or proves a second transfer occurred.

The preceding malformed snapshot input fix at `76b2240` passed all eight jobs in
[CI 49359049106](https://github.com/oloyaisaac/skills-exchange/actions/runs/49359049106) and both
jobs in [Android 49359049149](https://github.com/oloyaisaac/skills-exchange/actions/runs/49359049149).

## Continuation — invalid quote snapshot inputs

**TASK 07 / 15: IN_PROGRESS.** `decidePricingSnapshot` coerced values other than strings through
`Number`, so a boolean labour or materials field could become 1 or 0. Individually safe labour and
materials could also sum beyond the safe integer range; the calculator then threw instead of returning
a refusal, causing an invalid trigger event to be retried. The trigger decision now requires actual
numeric inputs and refuses an unsafe sum. Existing tests cover boolean/array inputs and overflow;
normal quotes remain unchanged. Local build and **2460/2460** backend tests passed; pure-core coverage
passed **2143/2143** (97.21% lines, 90.20% branches, 96.88% functions). No live event or payment was
involved. A refused snapshot still leaves the existing legacy path; this correction does not establish
that all such jobs can safely be paid or solve the integration issues below.

## Continuation — quote acceptance and collection writer trace

**TASK 07 / 16: IN_PROGRESS; source-level integration gap, not a claim of live loss.** The earlier
snapshot-only collection probe was synthetic. Tracing the actual Android writer narrows the finding:

- `SkillsExchangeRepository.addJobPost` constructs a Room job with `status = "Requested"`, budget,
  `grandTotal`, labour and materials, then invokes `FirebaseService.syncJobToFirestore`.
- That mirror's map includes budget and `grandTotal` but omits labour, materials and `platformFee`.
  It puts the mapped Firestore status in the payload yet calls `JobSyncPolicy.clientPayload` with the
  original `job.status`. For the new job's `"Requested"`, that policy's case-sensitive editable set
  (`REQUESTED`, `QUOTED`) does not match and therefore removes budget and `grandTotal`. A successful
  create via this exact source path is thus amountless unless another writer later supplies amounts.
  This conclusion is from source inspection; no device or production document was inspected.
- `respondToQuoteInternal` obtains a server price but writes acceptance, the selected price and worker
  assignment only inside a Room transaction. The UI expressly says the response was saved on this
  device. Neither that function nor its shown ViewModel/UI caller commits the acceptance to Firestore.
  Other workflows and historical documents may have different shapes; no universal claim is made.
- `JobStatusVocabulary.firestoreValue` maps `WORKER_SELECTED`/`ACCEPTED` to `ACCEPTED_FUNDED`, but
  `decidePricingSnapshot` accepts only `ACCEPTED` and `QUOTE_ACCEPTED`. An offline probe with valid
  labour/materials returned `SKIP/not-committed-status` for `ACCEPTED_FUNDED` and `WRITE` for the
  other two. A separate synthetic, otherwise collection-eligible amountless row returned
  `invalid_argument: Job has no valid positive amount to collect`. No provider call was made.

Simply allowing the client to mirror its numbers, adding the funded status to the trigger, or
trusting all snapshot-only historic jobs would not prove authorization or immutability: the client
write path, accepted quote, historical provenance and collection/payout reservations must be
reconciled together. No such workaround has been enabled. Correcting the integration needs a
server-authoritative acceptance and an explicit migration/reconciliation path for existing records.

The agreement-transaction commit `e509484` passed all eight jobs in
[CI 49357440962](https://github.com/oloyaisaac/skills-exchange/actions/runs/49357440962), including
its concurrent acceptance/amendment and atomic-binding emulator regression. Both jobs in
[Android 49357440957](https://github.com/oloyaisaac/skills-exchange/actions/runs/49357440957) passed.
The financial races and policy questions recorded below remain open.

## Continuation — agreement transaction boundaries

**TASK 07: IN_PROGRESS.** `proposeJobAgreement` and `acceptJobAgreement` previously read an agreement
and later replaced its arrays outside a transaction. Simultaneous party acceptances could lose one;
a simultaneous amendment could lose an acceptance or another amendment. Binding acceptance wrote
the agreement first and the job price separately, leaving a crash/failure window after the acceptance
was recorded. Both callables now use Firestore transactions over the agreement; proposals also read the
job in their transaction, and a new binding acceptance updates the agreement and job atomically.
The existing pricing/acceptance policy is unchanged. A new emulator test covers simultaneous
acceptances, concurrent amendments, and a missing job during binding. The build, backend suite
**2460/2460**, and pure-core coverage **2143/2143** passed locally. The new emulator test is not yet
verified locally; it requires CI.

This does not repair historical partially applied agreements. It does not prevent the agreement
writer from overwriting a pre-existing quote snapshot, settle which version may bind after amendments,
serialize with money reservations, or resolve historical snapshot provenance. These require further
work; no financial movement was enabled or performed.

The preceding delayed-event fix at `e9d917d` passed all eight jobs in
[CI 49356168010](https://github.com/oloyaisaac/skills-exchange/actions/runs/49356168010), including
its new Firestore handler regression, and both jobs in
[Android 49356168088](https://github.com/oloyaisaac/skills-exchange/actions/runs/49356168088).

## Continuation — delayed quote snapshot events

**TASK 06 / 07 / 16: IN_PROGRESS.** After PR #232 merged as `f5ecfd7`, source review found that
`onJobPricedByQuote` computed a price from an old Firestore event and unconditionally updated the
job. A delayed delivery could overwrite a newer agreement snapshot or newer quote inputs; two
concurrent deliveries could both write. This is a source-level race, not evidence that a live job was
repriced or paid incorrectly.

The trigger now delegates the write to `commitQuotePricingSnapshot`, which transactionally rereads
the job and compares the event's status, price-relevant inputs, and every field it would overwrite.
A missing or changed job is skipped, and transaction retries see the winner. A local fake-transaction
regression covers fresh, duplicate/stale, changed inputs and fields, deletion and errors. An added
Firestore emulator regression exercises concurrent deliveries and the exported trigger's stale-event
path. Build passed; backend unit tests passed **2460/2460**; pure-core coverage passed **2143/2143**
(97.21% lines, 90.19% branches, 96.88% functions). The emulator assertion has **not run locally**
because Java and Firebase CLI are absent; it needs CI.

This is not a complete immutable-pricing guarantee. `acceptJobAgreement` separately writes the
acceptance and then unconditionally writes the job snapshot, so it can overwrite an earlier quote
snapshot and a failure between those writes can leave a binding acceptance without the job update;
its existing-acceptance early return may prevent repair on retry. The trigger may also skip a stale
event after the job advances out of the acceptance states. `decidePricingSnapshot` ignores recorded
additional charges; whether the quote writer can encounter such a valid row needs investigation.
Historical snapshot provenance and the snapshot-only collection rejection remain unresolved. No
historical record was rewritten; money movement switches remain off in source.

## Continuation — refund and payout investigation (current branch)

Task titles 11–15 above are the prior ledger's descriptions; the original 30-task prompt was not
found in the checkout, so their original wording is **not verified**. Task 16 below is inferred.
Starting state: clean `arena/15535ed2-skills-exchange` at `a86c22b`; PR #231 was already merged as
`0df8f45` on `main`, with all 11 PR checks passing at `a86c22b`. No open PR. TASK 10 `4ee0373`
records the advance double-pay gap, not an implementation of an offset. Both `REFUNDS_ENABLED` and
`OUTBOUND_PAYOUTS_ENABLED` are `false` in source. No production configuration was inspected or changed.

### Trace and verified limits

- `refundEscrow` requires `payment.refund`; dispute refunds use the adjudication capability and the
  same `performEscrowRefund`. It queries `momo_transactions` for one successful job payment, reads
  `refunds` history, creates `refunds/REFUND-<jobId>-<amount>-<attempt>`, then calls the provider;
  after acceptance it updates refund and job separately. `refreshRefundStatus` queries the **original
  collection** reference stored in `providerReferenceId`, marks the refund SUCCESS, then separately
  calls `applyRefundEffect`. This is not proof that the refund provider itself confirmed settlement.
- Before this continuation, initiation overwrote `RELEASED_TO_WORKER` with `REFUND_PENDING`; a partial
  settlement then wrote `FUNDS_LOCKED_IN_ESCROW`. This is a confirmed source-level state regression,
  not a confirmed second transfer. A full refund also hid the released status. `releasePayoutRef`
  and `payouts/PAYOUT-<jobId>` are separate records and were not deleted; provider acceptance alone
  means pending, not worker payment confirmed. Fee rows `platform_fees/FEE-<jobId>` are not reversed.
- The release and alias call `performEscrowRelease`, which requires the actual `postedByUid` owner;
  an admin has no automatic owner override. `createMoMoMaterialAdvance` also requires the owner, uses
  `materialAdvances/<jobId>` and `payouts/ADVANCE-<jobId>`. Before correction a regressed job could
  pass the advance decision if no existing advance blocked it; this is a **decision-level bypass**,
  not proof a real transfer occurred. Both payout paths are disabled.
- `findPendingPayout` filters `payouts` by job, caller UID and kind, so a different UID can miss that
  lookup. The wrappers independently check ownership. `reservePayoutTransaction` then uses deterministic
  `payouts/PAYOUT-<jobId>` and refuses a non-failed existing record regardless of UID; failed attempts
  may be reclaimed. Legacy/missing records and interrupted operations are not covered by a universal
  guarantee. No second payout was proven. The payout core itself used to accept terminal states and
  not verify owner; it now independently enforces both checks.
- The correction preserves terminal release/refund status at initiation and settlement, re-reads the
  job in transactions, retains payout references, sets remaining escrow to **unknown** (`null`) and
  flags reconciliation after release instead of describing an unpaid balance. It does not claw back or
  reverse a fee. Nonterminal payouts and advances are refused if the recorded remaining balance cannot
  fund them; payout reservation pins that field and the release reference. Existing regressed jobs with a
  release reference are refused for another release or advance without rewriting their history. Excess
  actual refunds are recorded rather than clamped.
  This does **not** establish correct funding source, fee treatment, or a complete post-release ledger.
- New client-writable money fields would defeat the guard: `firestore.rules` now rejects creation or
  updates of release/refund accounting markers. Emulator assertions were extended but **not run here**.

### Remaining blockers and independent findings (historical at this investigation point)

Items 1, 2 and 5 include risks subsequently mitigated by the continuation sections; they are retained
as the original observations, not a statement that no fix was made. The provider, accounting and
noncanonical-history limitations remain open.

1. Different amounts produce different refund claim IDs after a nontransactional history read, so
   simultaneous requests can both pass the cap; the same-amount `create()` does not serialize them.
   Amounts 60,000 and 50,000 against 100,000 illustrate the source-level race, not a provider test.
2. A provider request timeout/network error is treated as failure, the claim is deleted and retry is
   allowed even though money may have moved. Token failure leaves RESERVED. `SUCCESS` is written before
   the job effect; a crash in between makes later polls return terminal without repairing the job.
   Concurrent SUCCESS updates and history queries can also race. These need atomic reservations and
   replayable reconciliation before refunds are enabled.
3. The status poll uses the original collection reference instead of a verified refund reference.
   Provider support/identity, callback semantics and sandbox verification remain open. Refund status
   amount/currency checks are not a substitute for confirming the correct provider endpoint.
4. Fee treatment, funding source and representation after payout, and advance/release offset
   (`D-2026-11-24-48`, `D-2026-11-24-51`) require owner decisions. The worker payout is not clawed back.
5. TASK 13: `customerTotalUgx` is a quoted price, not evidence a collection settled; cancellation reads
   it before checking escrow state. A priced but unfunded job can therefore be reported as owed a refund.
   The transaction rechecks status but not all ownership/money inputs. Needs transaction-level tests.
6. TASK 14: dispute query occurs before payout reservation and is not part of the reservation transaction;
   a dispute can arise between them. Admin/customer/worker views and full reconciliation remain unverified.
7. TASK 16 (inferred: collection preparation): executed `validateCollectionInput` offline with an
   eligible synthetic job: labour 100,000, materials 50,000, `customerTotalUgx` 150,000 and a snapshot
   version, with no `grandTotal` or `budget`, returns `amount_mismatch: Grand total mismatch: expected
   150000`. Adding `grandTotal: 150000` to the same fixture returns `ok: true` for 150,000. Whether
   real writers can produce the snapshot-only shape remains to be proved. No provider call was made.

### Current evidence and files

Inspected `prd.json`, `requirement_file.md`, `DECISIONS.md`, `docs/payments/REFUND_FEE_TREATMENT.md`,
`index.ts`, `refundStatus.ts`, `refund.ts`, `refundReservation.ts`, `escrowRelease.ts`,
`momoDisbursement.ts`, `payoutReservation.ts`, `materialAdvance.ts`, `cancellation.ts`, relevant unit,
handler and rules tests, and Android refund status tests. Changed the refund, payout and reservation
cores, handler wiring, Firestore rules and focused tests; exact files are in the commit diff.

Local evidence: build passed; focused refund/cancellation/dispute/payout suites **154/154 passed**;
`npm test` **2457/2457 passed** and `npm run test:coverage` **2140/2140 passed**, after the terminal-state, release-reference and over-refund accounting edits. Firestore emulator/rules tests
were **not run**: neither Java nor Firebase CLI is installed. No claim of live verification. New CI
and commit IDs are identified below.

### Commit and CI evidence

Implementation commit `050e5dc` was pushed to the active branch; it is not included in merged PR #231.
Push CI [49341619991](https://github.com/oloyaisaac/skills-exchange/actions/runs/49341619991) passed
all eight jobs, including the 225-handler Firestore emulator suite and Firestore rules emulator suite.
Android CI [49341620125](https://github.com/oloyaisaac/skills-exchange/actions/runs/49341620125)
passed compile/unit tests and the release build. The new tests extend existing emulator cases; they do
not run the disabled provider-facing refund callable. Local Java/Firebase CLI remained unavailable.
A later documentation-only commit records this evidence; its own CI status must be checked separately.

## Continuation — serialized refund reservations

**TASK 12 / 15: IN_PROGRESS.** The prior unlike-amount race and ambiguous-response issue are addressed
in commit `ad579f5`; Firestore reservation and rule tests passed in CI [49346856648](https://github.com/oloyaisaac/skills-exchange/actions/runs/49346856648):
`reserveRefundAgainstCollection` rereads the job, successful payment and complete bounded refund
history in a Firestore transaction and serializes all contenders on
`refund_reservation_locks/{jobId}`. Any unresolved prior refund blocks further attempts, malformed
amounts fail closed, and a terminal partial refund leaves only the unrefunded balance available. The
legacy `claimRefund` helper remains for historical tests, but is not used by the production refund path.

A failed token exchange is recorded FAILED only because no refund request was sent. Any non-accepting
refund HTTP response or network failure instead preserves the claim as NEEDS_RECONCILIATION and tells
operators not to retry. Accepted requests retain their original reservation and audit data. Status
polling has a separate hard-disabled verification guard: the refund endpoint/reference is not verified,
so it must not treat a successful collection status as proof of a successful refund. This guard does not
resolve provider integration or make refunds production-ready.

**Still open:** an operator retry after a terminal SUCCESS has no caller-supplied idempotency key and
cannot be distinguished from a deliberate second refund. Refund and payout requests do not share one
atomic reservation. The dormant success-effect sequence still marks SUCCESS before updating the job,
so enabling provider verification requires an atomic/replayable design; status verification remains
disabled. Provider references, full post-release accounting, funding source and fee treatment need
verification/owner decisions. No worker clawback was added. A crash can leave RESERVED, which blocks
new requests until reconciled.

Two Firestore emulator tests exercise unlike-amount concurrency, duplicate unresolved requests,
remaining-balance limits and malformed history; they and the lock-document security-rule assertion
passed in CI [49346856648](https://github.com/oloyaisaac/skills-exchange/actions/runs/49346856648).
They were not run locally (no Java/CLI). At `ad579f5`, `npm test` passed 2458/2458 and pure-core
coverage passed 2141/2141. Refund request classification and the money-claim and payout-enablement
guard self-tests passed. This does not verify a real provider request.

## Continuation — cancellation collection evidence

**TASK 11 / 13: IN_PROGRESS.** `cancelJob` used the snapshot price as if it were a settled payment:
a `QUOTE_PENDING` job with `customerTotalUgx: 420000` and `escrowAmount: 0` was reported as owing
420,000. The cancellation reader now returns zero for a quote with no collection evidence, and refuses
an in-flight or contradictory collection or released payout for review. Funded legacy orders keep
existing precedence. The write transaction also checks that the authorization and financial fields
used for its decision did not change since the initial read; a change is refused, not silently applied.
This does not solve the separate already-reserved payout race or establish settlement evidence for all
legacy escrow states.

Inspected/changed `functions/src/index.ts`, `functions/src/refundStatus.ts`, and the pure and handler
cancellation/refund-status tests. Focused tests passed 45/45; full `npm test` passed 2459/2459;
`npm run test:coverage` passed 2142/2142. The handler-emulator assertion for an unpaid snapshot and an
in-flight collection was extended but has not run locally; subsequent CI must verify it. No live
refund, payout, deployment or fee-policy change was made.

## Verified continuation CI

At `8f87868`, [CI 49348920672](https://github.com/oloyaisaac/skills-exchange/actions/runs/49348920672)
passed all eight jobs, including the corrected cancellation and partial-refund handler assertions and
the snapshot-create Firestore rules assertions. [Android 49348920661](https://github.com/oloyaisaac/skills-exchange/actions/runs/49348920661)
passed compile/unit tests and release build. These results supersede the cancelled intermediate runs;
they do not resolve the financial races, accounting-policy questions, historical snapshot provenance,
or prove safety of enabling real money movement. All affected tasks remain in progress.

## Snapshot-create CI follow-up

For `4ab7d84`, [CI 49348496215](https://github.com/oloyaisaac/skills-exchange/actions/runs/49348496215)
was cancelled after the next push. Before cancellation, Firestore rules emulator **passed** the new
create-time assertions; documentation checks **failed** because the self-test count rose from 113 to
114 and `TEST_STRATEGY.md` was not updated. That count is now corrected. Handler and backend jobs were
cancelled, so they do not verify the corrected cancellation fixture. Android runs 49347741702 and
49348496128 were cancelled by newer pushes; neither is a pass.

## Cancellation after a partial refund

**TASK 12–15: IN_PROGRESS.** Refund settlement can leave `escrowStatus` funded while recording a
positive `refundedUgx` and lower `remainingEscrowUgx`. The cancellation decision previously treated
the gross collected price as the amount newly owed, potentially recording the original amount again.
Cancellation now refuses refund-history or reconciliation evidence for operator review, and pins those
fields when it commits. It does not invent a partial-settlement policy, establish the completeness of
legacy refund evidence, or serialize with a refund/payout reservation. Build, 45 focused tests, all
2459 backend unit tests and money-claim/contract/count guards passed locally. The new handler emulator
assertion has not run locally; CI must execute it.

## Cancellation emulator follow-up

Commit `d1ffd7b`: [CI 49347741705](https://github.com/oloyaisaac/skills-exchange/actions/runs/49347741705)
failed the handler emulator suite (226/227; other seven jobs passed). The unfunded fixture inherited
`escrowLockedAt` from the funded base fixture, causing the new contradictory-evidence guard to refuse
it. The fixture now removes that timestamp and separately asserts refusal when it is present. The pure
regression suite passed 45/45 locally; the corrected emulator assertion still requires CI. Android
[49347741702](https://github.com/oloyaisaac/skills-exchange/actions/runs/49347741702) was in progress
when last checked. The earlier `ad579f5` Android run 49346856552 completed successfully.

## Continuation — snapshot provenance on job creation

**TASK 06 / 16: IN_PROGRESS.** The existing `serverOwnedJobFieldsTouched()` rule used a diff and
protected updates only. The `jobs` create branch had no equivalent check for the eleven committed
snapshot fields, despite later payout/collection code treating them as server-written. In source,
`decidePricingSnapshot` skips a document already carrying `pricingSnapshotVersion`, so a pre-seeded
snapshot could prevent the server's normal trigger from pricing it. This is a rules-level create gap;
no claim is made that an actual client forged a document or received a payout.

`firestore.rules` now refuses all eleven snapshot fields at job creation as well as update. The
existing valid-create emulator test was extended to deny each field independently. The
`check_snapshot_fields_are_server_owned.mjs` guard now checks both create and update and its self-test
rejects removing a field, the create-rule call, or the negation. Guard and mutation self-test passed
locally. Firestore emulator tests were **not run locally**; CI must execute them.

No historical job was changed. Existing snapshots could predate the corrected rules, so their
provenance must be reviewed before treating snapshot-only amounts as authoritative. The synthetic
snapshot-only collection rejection remains unresolved; changing collection logic before establishing
that provenance would broaden the trust placed in potentially client-seeded fields.

## Phase 4 — MTN MoMo & payment reliability (16–19)

TASK 16 (inferred title, collection preparation): **IN_PROGRESS**; quote/collection writer tracing,
reservation guards and the collection-status mismatch are recorded in continuations above. Real
provider integration and historical evidence remain unverified. TASKS 17–19: original task wording is
not recovered; no completion claimed. No real MoMo call was made in this continuation.

## Phase 5 — Security & Firebase (20–23)

TASK 20 (inferred security/Firebase scope): **IN_PROGRESS**; dispute-create rules and callable filing
were hardened and exercised in CI, with direct-write and payout-race gaps above. No completion is
claimed for TASKS 21–23, whose original wording was not recovered.

## Phase 6 — Android quality (24–26)

TASK 24 (inferred Android quality scope): **IN_PROGRESS**; local quote/mirror guards and their Android
CI evidence are above. No completion is claimed for TASKS 25–26. No instrumented test exists
(`app/src/androidTest` is the generated template).

## Phase 7 — Ops, observability, recovery (27–28)

TASKS 27–28 (inferred ops scope): **IN_PROGRESS**. The continuation above corrects unsafe rollback
and monitoring claims; provider verification, operator recovery and measured telemetry remain open.

## Phase 8 — Final regression & consolidated report (29–30)

**IN_PROGRESS:** targeted and full CI regressions have run, but the final consolidated verification
and report are not complete while the open boundaries and decisions above remain.

---

## Counts at the earlier investigation point (historical)

Backend unit 2459 (2142 pure-core + 317 callable); 227 handler emulator tests; pure-core coverage
97.21 % line / 90.18 % branch, whole-codebase 75.95 % (`lib/index.js` 15161 of 37753 compiled lines).
Every guard re-run green: single-source, orphaned exports, reachability, snapshot ownership,
pure-suite isolation, contracts-are-called, client/server parity, documented commands, doc links,
traceability, repo hygiene, readme claims, architecture guards, suite counts, coverage transparency,
document map.

## Blockers that are decisions, not defects

- **`D-2026-11-24-48` partial refunds** — undecided; no clawback implemented or to be implemented.
- **`D-2026-11-24-51` material advance vs release double-pay** — offset is an owner decision.
- **Refund after release** — terminal escrow must remain terminal; the funding source, fee treatment, and accounting of a refund after payout are undecided (`docs/payments/REFUND_FEE_TREATMENT.md`). No worker clawback is authorized.
- **GAP-001** nothing is deployed; **no MTN sandbox call** has ever run.
- **GAP-018 / GAP-019** no device build, no instrumented test.
