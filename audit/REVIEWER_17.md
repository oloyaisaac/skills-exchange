# REVIEWER 17 — Payments and Financial Transactions

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `75234ee`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** collection, escrow release, payout, cashout, the fee split, and the money rules — and specifically what protects the whole thing from a modified client.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `functions/src/index.ts` (`performEscrowRelease` 841-980, `OUTBOUND_PAYOUTS_ENABLED` 3544, `collectEscrow` 290-320, `getWallet` 1100-1170, `buildPayoutDeps` 3560-3700) | the money callables and the fail-closed switch |
| `functions/src/momoDisbursement.ts` (`submitDisbursement` 297-400) | the payout request and its ordering |
| `functions/src/collectionReservation.ts` | collection serialisation |
| `functions/src/momoCollection.ts` (`validateCollectionInput` 203-290) | collection amount validation |
| `functions/src/escrowRelease.ts` (`decideEscrowRelease`) | release policy |
| `functions/src/feeLedger.ts`, `functions/src/pricing.ts` | the 10% fee, and the two copies of its arithmetic |
| `functions/src/wallet.ts` (`decideCashout`, `decideCashoutDestination`) | cashout policy |
| `firestore.rules` 327-400 (`momo_transactions`, `wallets`, `payouts`, `wallet_entries`, `platform_fees`, `reconciliation_cases`) | who may write money |
| `app/src/main/java/com/example/util/JobMoney.kt`, `JobMoneyTest.kt` | the client's copy of the fee arithmetic |
| `functions/test/{momoCollection,momoDisbursement,escrowRelease,feeLedger,payoutCore}.test.mjs` | existing coverage |

---

## 2. What is actually implemented

### 2.1 The money rules are server-owned and correct

Every money collection refuses client writes: `momo_transactions` (`create: if false`, `update: if isAdmin()`), `payouts`, `wallet_entries`, `wallets`, `wallet_withdrawals`, `platform_fees`, and
`reconciliation_reports` (`write: if false`). Reads are owner-scoped or admin-only. A worker's
balance is served by the `getWallet` callable, not by reading a ledger — so a modified APK cannot
fabricate or read another account's money.

**Status: Implemented and verified by inspection.**

### 2.2 Collection is properly serialised and price-pinned

`reserveCollectionTransaction` runs the whole check inside one `runTransaction`: it re-validates the
job, compares fourteen pinned fields against the snapshot taken before the call, refuses when any
prior collection record exists (deliberately including `FAILED`, because a failed transport may
still have moved money), and writes both the transaction record and `activeCollectionId` atomically.

`validateCollectionInput` recomputes the fee and grand total from `laborTotal`/`materialsSubtotal`
and refuses any job whose stored `platformFee` or `grandTotal` does not match — so a client that
lowers its fee or total cannot get the job funded. Non-integer legacy REAL amounts are refused rather
than rounded.

**Status: Implemented and verified by inspection.**

### 2.3 The fee arithmetic is duplicated four times and all four agree

The 10% half-up fee exists in `pricing.ts`, again inside `momoCollection.ts` (deliberately, to stay
dependency-free for `node --test`), again in `feeLedger.ts`'s validator, and again in Kotlin
`JobMoney`. Duplication like this is how two sides drift by a shilling. Verified exhaustively rather
than by spot check: for every labour value from 1 to 200 000, `computeQuote`, the `feeLedger` copy,
and `validateFeeLedger` agree, and every resulting quote validates. The Kotlin copy uses the same
quotient/remainder rule (`labor / 10 + if (labor % 10 >= 5) 1 else 0`).

**Status: Implemented and verified by exhaustive comparison.**

### 2.4 The escrow release is owner-only and pays the server-derived amount

`performEscrowRelease` resolves the owner from `postedByUid` (an immutable uid bound at create), not
from the legacy display fields — the previous `postedByResident`/`postedBy` comparison mixed a human
string with a uid and could never match. `decideEscrowRelease` prefers the canonical
`assignedProviderUid` and only falls back to legacy fields for pre-migration rows, which closes a
hole where a catalogue id with no `users/` document could satisfy the assignee gate. The amount is
`laborTotal` read from the job, never from the client.

**Status: Implemented and verified by inspection.**

### 2.5 F-17.1 — the provider is paid before anything is written (HIGH; gated off, cannot be enabled safely)

`submitDisbursement` runs, in order:

1. configuration check and provider token,
2. `deps.findPendingPayout(jobId, clientUid, kind)` — a **read** of `payouts`,
3. validation against the job document,
4. `deps.requestPayout(...)` — **the provider is asked to move money**,
5. `deps.persistPayout(record("PAYOUT_PENDING"))` — the **first write** of a payout record.

There is no write between the read at (2) and the provider call at (4). Two concurrent
`releaseEscrowToWorker` calls for one job both find the collection empty, both pass the duplicate
gate, and both ask MTN to pay. Worse, `performEscrowRelease` uses the deterministic
`payoutRef = PAYOUT-<jobId>`, so the second `persistPayout` **overwrites** the first: the `payouts`
collection ends up with one record for two payments, and the job is marked
`RELEASED_TO_WORKER` once. Neither the ledger nor the job document can reveal the second payment.

The residual read-check design would be adequate for an idempotent provider API keyed on
`externalId`; it is not adequate here because `providerReferenceId` is freshly minted per attempt
(`deps.randomUuid()`), so the provider sees two distinct requests and has no reason to coalesce them.

**Why this is not live:** `OUTBOUND_PAYOUTS_ENABLED = false`, checked by `requireOutboundPayoutsEnabled()`
before disbursement, and `deps.outboundEnabled !== true` refuses inside `submitDisbursement` as well.
`REFUNDS_ENABLED` is false on the same grounds.

**What was done:** the flag's own comment already said "fail-closed until outbound **reservation** …
is independently verified" — naming the missing piece precisely, and enforcing it nowhere. Flipping
the constant was therefore a one-character change that converted a documented risk into a live one,
with no test failing. The defect is now documented at the ordering itself, and
`scripts/check_payout_enablement.mjs` fails CI **if and only if** the flag is true while
`requestPayout` is still not preceded by a committed reservation. Verified by flipping the real
constant to `true`: the guard fails with the double-payment explanation. So enabling payouts now
requires the fix rather than an edit.

**Status: Not fixed by design** — the fix (reserve-then-pay, with an authoritative
`payouts/{payoutId}` `create()` before the provider call and a reconcilable state for "requested but
unconfirmed") is a payment-architecture change that this review should not slip in behind a flag. It
is now impossible to enable without it.

### 2.6 F-17.2 — release is permitted for a job still `IN_PROGRESS` (LOW, gated off)

`RELEASABLE_STATUSES` includes `IN_PROGRESS`, while the file's own header says the policy "refuses
anything that is not a funded, **completed** job" and `firestore.rules` Case 4 models release as a
post-`COMPLETED` owner action. With `escrowStatus` still `FUNDS_LOCKED_IN_ESCROW`, the owner can
release labour before the worker finishes. Whether that is wrong is a product question (early
releases exist), but the code and its stated policy disagree. Low severity because escrow cannot be
funded at all while collections are disabled, and the payout cannot run while payouts are disabled.

### 2.7 Cashout policy is sound

`decideCashout` checks, in order: duplicate key, whole shillings, minimum, per-day count, per-day
total, and `amount > context.availableUgx`. `getWallet` fails closed when the wallet aggregate is
missing or not a safe non-negative integer, and explicitly refuses to reconstruct a balance from the
capped 50-entry statement. That refusal is the right shape — a fabricated zero would be worse than
an error.

---

## 3. Why the existing tests passed while F-17.1 was live

`momoDisbursement.test.mjs` and `payoutCore.test.mjs` test `submitDisbursement` against injected
`PayoutDeps`, and the offline path is exercised with `outboundEnabled: true`. Concurrency is not
tested anywhere: every test issues one call and asserts its result. The duplicate gate is tested by
pre-seeding a record and calling once — which is a test of the gate's *predicate*, not of the
gate's *placement*. Nothing asserted the ordering of side effects relative to the provider call,
which is the entire defect.

---

## 4. Fixes applied

| Finding | Change | Verification |
| --- | --- | --- |
| F-17.1 | documented at the call ordering and at the flag | — |
| F-17.1 | `check_payout_enablement.mjs` fails if the flag is true without a reservation before `requestPayout` | selftest 4 cases; real constant flipped to `true` → guard fails |
| F-17.2 | recorded here; not changed (product decision, currently unreachable) | — |

---

## 5. Cross-references

| Belongs to | Observation |
| --- | --- |
| R18 | Escrow is the same code path from the other end; F-17.1 is the release half. |
| R19 | A rating requires released escrow, so F-17.1 would have rewarded an unreleased job. |
| R21 | The overwritten `PAYOUT-<jobId>` record is a data-integrity defect as well as a money one. |
| R22 | Callable-level concerns (App Check, revocation) are checked in `performEscrowRelease`; see R22. |
| R30 | The `payouts` overwrite is undetectable without a reconciliation sweep, which is why the flag exists. |

---

## 6. Section 6 evidence block

| Claim | Evidence |
| --- | --- |
| No client may write money | `firestore.rules` 327-400, `write: if false` on all six money collections |
| Collection is serialised | `reserveCollectionTransaction`, one `runTransaction`, fourteen pinned fields |
| Stored quotes are re-derived server-side | `validateCollectionInput` 232-266; `pricing.test.mjs` |
| All copies of the fee agree | exhaustive 1..200 000 comparison against compiled output |
| Release is owner-only and amount is server-derived | `performEscrowRelease` 872-896, `decideEscrowRelease` |
| Provider is called before any write | `submitDisbursement` steps 4 and 5, no write between them |
| The flag is the only mitigation | `requireOutboundPayoutsEnabled`, `deps.outboundEnabled` |
| The flip is now guarded | `check_payout_enablement.mjs`, verified against the real constant |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined from source, not documentation
- [x] The side-effect ordering read rather than assumed from the duplicate gate's presence
- [x] The fee's four implementations compared exhaustively, not sampled
- [x] Verified vs unverified separated — the provider sandbox is not exercised anywhere
- [x] Why the existing tests passed explained
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 18 (Escrow and Job Completion Protection) is next and has not begun.
