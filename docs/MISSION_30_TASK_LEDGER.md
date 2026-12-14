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
| 06 | Fee/policy fields are server-owned and immutable; release-time validation | **DONE** | `firestore.rules` lists all 11 snapshot fields + `platformFeePolicyVersion`/`platformFeeBps` as server-owned; `check_snapshot_fields_are_server_owned` passes (11 snapshot fields, 44 server-owned). Rules tests deny every field for owner and worker and assert a positive control. Executed `decideEscrowRelease`: snapshot net paid verbatim, corrupt net refused, net > collected refused, no-snapshot labour path computes, legacy path pays in full. |
| 07 | Server pricing is authoritative; client cannot supply a fee; re-pricing prevented | **DONE** | `priceJobQuote` prices server-side (ignores caller-supplied fee, type-checks before coercion); `onJobPricedByQuote` writes a snapshot once and skips an already-snapshotted job; `decidePricingSnapshot` refuses unusable figures. Client `ServerPricing.isSelfConsistent` refuses an inconsistent response and `PriceUnavailable` has no local fallback. |
| 08 | Pricing snapshot completeness — and it must be internally consistent | **DONE (defect fixed, commit `dfa1bdc`)** | The snapshot has 11 fields; it carries no `currency` and no timestamp (the job carries currency and Firestore its own update time) — noted, not a defect. **Real defect found and fixed:** `decideEscrowRelease` paid `workerNetEarningsUgx` verbatim and bounded it only by `customerTotalUgx`, so a snapshot whose fee was never applied released the full customer total. Reproduced: labour 100,000, fee 0, net 100,000 → **RELEASE 100,000**. Guard `reconcileSnapshotPayout` reconciles at the snapshot's OWN stamped rates (a job priced at an earlier rate still pays what it agreed; an unstamped snapshot is refused). 7 tests, 5 of them red with the guard disabled; honest lifecycle shapes all still pay. |
| 09 | The fee ledger records what was committed; no revenue loss | **DONE (2 defects fixed, commit `9bd0f40`)** | **Defect 1:** `recordPlatformFee` recomputed the ledger from `labour + materials` and ignored the committed snapshot — on 100,000 labour + 7,500 agreed extras the release paid 97,500 while the ledger recorded payout 90,000 / customer total 100,000 and *validated ok*. A historic 800-bps job was re-priced at 1,000 the same way. Fixed: the ledger takes the snapshot, gains `additionalChargesUgx`, and `validateFeeLedger`'s identity includes it. **Defect 2:** any job with `additionalCharges` could not be collected at all (expected total was `labour + materials`, refused the committed `customerTotalUgx`, and the alternative was refused against the snapshot). Fixed: extras are part of the expected total. Verified all four stages agree (collect 107,500, release 97,500, ledger 97,500, grandTotal 107,500). 5 tests, 3 red with the fixes disabled. |
| 10 | Reconciliation and drift — advance, release, refunds interact correctly | **IN_PROGRESS — gap found, decision required** | **Real gap found (not fixed):** a material advance pays 50% of materials, then the release pays the full snapshot net which includes all materials — 100,000 labour + 50,000 materials pays an advance 25,000 and a release 140,000 = **165,000 against an entitlement of 140,000**. Latent today: both paths sit behind `OUTBOUND_PAYOUTS_ENABLED = false` and nothing is deployed. `DECISIONS.md` `D-2026-11-24-48` says advances reduce the worker's receipt — no code does it. Recorded as **`D-2026-11-24-51`**; pinned by a test that trips when the switch becomes `true` (verified: flipping it turns 42/42 to 41/42). Offset mechanics = owner decision. |

## Phase 3 — Refunds, cancellations, edge cases (11–15)

| # | Task | Status | Evidence |
|---|---|---|---|
| 11 | Every reader of "what the customer paid" reads the field the policy writes | **DONE (5 readers fixed, commits `6fea75f` + `549ad20`)** | A job priced under `D-2026-11-24-48` carries `customerTotalUgx` and NEITHER `grandTotal` nor `escrowAmount`. Five readers each wrote their own chain and each omitted it. Measured on 100,000 labour + 50,000 materials (customer paid 150,000): (1) `cancelJob` → `collectedUgx` 0, so `refundOwedUgx` 0 for a paying resident; (2) the refund path → funded 100,000, so a 100,000 partial refund recorded `fullyRefunded: true` with 50,000 still owed; (3) `escrowAlerting` → undefined, a funded 240-hour job graded `UNREADABLE` and the sweep reported `atRiskUgx: 0`; (4) + (5) both invoice readers → invoice of 0. Fixed with one shared pure `customerPaidUgx(job, legacyOrder)` (`customerTotalUgx` first; each caller then keeps its OWN legacy order — `cancelJob` `escrowAmount` first because a legacy `escrowAmount: 0` means never funded, the refund path `grandTotal, laborTotal, budget`, the invoice readers `grandTotal, budget`; zero is an answer, `undefined` only when nothing is readable) and the monitor's own `escrowHeldUgx`. The sweep's Firestore projection now passes the field through. **`549ad20` is the correction of `6fea75f`**, which had flattened the three chains into one order and skipped a zero: that made the never-funded cancellation fixture (`escrowAmount: 0, grandTotal: 400_000`) report a 400,000 refund and turned the handler emulator job red. Sabotage-verified: flattened order → 3 red (13/16 → 16/16); dropping the projection field → 1 red. |
| 12 | Refund flow: authorization, idempotency, partial refunds, provider failure | **IN_PROGRESS — 1 defect fixed, 1 open finding** | **Fixed (`2284f0e`):** `resolveDispute` validated the request with `decideResolution` (which trims and upper-cases `resolutionType`) and then compared the RAW request in three places. A lower-case `worker_suspended` request was permitted, the dispute document and audit trail recorded `WORKER_SUSPENDED`, and the suspension branch never ran — the record said the worker was suspended while the provider account stayed activated. Also fixed: the external-effect flag, the trail reason and the returned payload now read the decision. 2 tests + an emulator test (not run here — no firebase CLI or Java); sabotage: restoring the raw comparison → 1 red. **Verified good as-is:** `decideRefund` caps at remaining (settled minus committed), the claim is `create()` on a deterministic id with `attempt`, a provider failure releases the claim and records `FAILED`, history cap refuses at 500 (over-refund direction). **OPEN FINDING (not fixed):** `applyRefundEffect` sets `escrowStatus: "FUNDS_LOCKED_IN_ESCROW"` for any partial refund — including a job already `RELEASED_TO_WORKER`. A released job would be reset to a fundable state (`decideEscrowRelease` then returns RELEASE for the full snapshot net). A second payout is blocked in practice by the terminal `payouts/PAYOUT-<jobId>` record, and the path is latent behind `REFUNDS_ENABLED = false`, but the status write is wrong on its face. Needs a decision about what a refund-after-release does to `escrowStatus` (see `docs/payments/REFUND_FEE_TREATMENT.md`, which leaves refund-after-release to the owner). |
| 13 | Cancellation flow: cases A–G, who may cancel, what is owed | NOT_STARTED | |
| 14 | Disputes blocking money movement; appeal | NOT_STARTED | |
| 15 | Edge cases: zero amounts, rounding, concurrency | NOT_STARTED |

## Phase 4 — MTN MoMo & payment reliability (16–19)

Not started. **No real MoMo call has ever run** (provider-UNVERIFIED).

## Phase 5 — Security & Firebase (20–23)

Not started.

## Phase 6 — Android quality (24–26)

Not started. No instrumented test exists (`app/src/androidTest` is the generated template).

## Phase 7 — Ops, observability, recovery (27–28)

Not started.

## Phase 8 — Final regression & consolidated report (29–30)

Not started.

---

## Counts at this point

Backend unit 2449 (2132 pure-core + 317 callable); 225 handler emulator tests; pure-core coverage
97.18 % line / 90.05 % branch, whole-codebase 75.97 % (`lib/index.js` 15187 of 37645 compiled lines).
Every guard re-run green: single-source, orphaned exports, reachability, snapshot ownership,
pure-suite isolation, contracts-are-called, client/server parity, documented commands, doc links,
traceability, repo hygiene, readme claims, architecture guards, suite counts, coverage transparency,
document map.

## Blockers that are decisions, not defects

- **`D-2026-11-24-48` partial refunds** — undecided; no clawback implemented or to be implemented.
- **`D-2026-11-24-51` material advance vs release double-pay** — offset is an owner decision.
- **Refund after release** — what a refund after the worker was paid does to `escrowStatus` and the
  platform fee is undecided (`docs/payments/REFUND_FEE_TREATMENT.md`); see TASK 12's open finding.
- **GAP-001** nothing is deployed; **no MTN sandbox call** has ever run.
- **GAP-018 / GAP-019** no device build, no instrumented test.
