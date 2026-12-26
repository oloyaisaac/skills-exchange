# Refund treatment of the worker deduction — what is decided, what is not

**Status: ANALYSIS, NOT POLICY.** Nothing here is implemented. `D-2026-11-24-48` explicitly leaves
partial-refund treatment of the worker deduction undecided, and a refund rule with legal consequence
must not be inferred by an engineer. This document establishes what the code does today, what the
decisions already authorize, and the concrete options an owner must choose between.

Measured against `main` at `6cfa700`. No financial source code was changed to produce it.

## The question

Under `D-2026-11-24-48` the worker bears 5% commission + 5% maintenance on labour; the customer pays
labour + materials and no platform fee. The fee is written to the ledger **at release**, after the
payout. Refunds move money back to the customer. What is supposed to happen to the fee when a job is
refunded?

## What the code does today

| Path | Reads | Writes | Touches `platform_fees`? |
|---|---|---|---|
| `refund.ts` `decideRefund` | settled amount, prior refunds | nothing (a decision) | **no** |
| `applyRefundEffect` (`index.ts:3747`) | `refunds` history, `momo_transactions`, job | `escrowStatus`, `refundedUgx`, `remainingEscrowUgx`, `lastRefundRef` | **no** |
| `recordPlatformFee` (`index.ts:2727`) | job, payout result | `platform_fees/{FEE-<jobId>}` | **yes — creates** |
| `getPlatformRevenueReport` (`index.ts:4016`) | every `platform_fees` row in the window | nothing | **yes — sums all** |

Three consequences follow directly from that table, and each was confirmed by reading the code rather
than inferred:

1. **A full refund after release does not reverse the fee.** `platform_fees/{FEE-<jobId>}` keeps its
   commission and maintenance, and `getPlatformRevenueReport` keeps counting it. The report has no
   notion of a refunded job — it sums rows.
2. **A refund before release books nothing, which is correct.** `recordPlatformFee` runs only on the
   release path, so a job refunded while still `FUNDS_LOCKED_IN_ESCROW` never creates a fee row.
   `DECISIONS.md` states this and the code agrees.
3. **There is no reversal concept anywhere in the ledger.** `feeLedger.ts` validates that every amount
   is a *nonnegative* whole shilling, so a negative "reversal" entry cannot even be represented today.
   Any reversal design has to either add a reversal field or a separate entry kind.

The asymmetry in (1) versus (2) is the actual defect: **whether the platform keeps its fee depends on
when the refund happens relative to the payout**, and nothing in the code or the decisions says that
is intended.

## What the existing decisions authorize

- `D-2026-11-24-48` says, in its own words, that partial-refund treatment is **an ambiguity the
  decision does not resolve**, and that the implementation therefore reverses "proportionally only
  through the snapshot mechanism … no code invents a new partial-reversal rule".
- `D-2026-11-24-48` §2 states that a job fully refunded **before any work** earns no fee and none is
  recorded — matching consequence (2) above.
- Nothing in `DECISIONS.md` addresses a refund **after** release.

So: the pre-release case is decided and implemented correctly. The post-release case is **undecided**.

## Recommended treatment (for owner approval — not implemented)

The recommendation below is derived from the policy already approved, not from a new one, and it is
deliberately conservative:

| Scenario | Recommended treatment | Why |
|---|---|---|
| Full refund, before release | No fee. Already true — nothing to build. | No work was done; no revenue was earned. |
| Full refund **after** release | **Reverse the whole fee** (commission and maintenance) via a reversal entry, and exclude the job from revenue reporting. | The customer's money went back; the platform performed no transaction that earned a commission. Keeping it means revenue for a job that did not happen. |
| Partial refund, after release | **Reverse proportionally to the labour refunded**, rounded half-up once on the combined 10% with the odd shilling to maintenance — the same rounding rule the forward direction uses. | Reuses `D-2026-11-19-3`'s rounding rather than inventing a second one, so a reversal and a charge of the same amount always agree. |
| Refund after the worker was paid | The fee is reversed; the **worker's payout is not clawed back**. Recovery is an operator process. | `escrowRelease` pays `workerNetEarningsUgx` non-reversibly; auto-clawback would be a new financial product. |
| Disputes | Out of scope of this recommendation. | No decision covers dispute outcomes; inventing one here would pre-empt the arbitration rules. |

**What is needed from the owner:** a decision recorded in `DECISIONS.md` covering the two rows that
are currently undecided (full refund after release, partial refund after release). Until that exists,
any implementation would be an engineer choosing a financial policy.

## Technical safeguards that do NOT need the decision

These are safe to build regardless of which treatment is approved, because they only remove
ambiguity rather than decide an outcome:

1. **Record the refund against the fee row.** `platform_fees` entries should carry enough to identify
   the job (they already do — the id is `FEE-<jobId>`), so a reversal can be attributed later without
   a schema change. *Already true; no work.*
2. **Make the report able to express "reversed".** `getPlatformRevenueReport` currently has no way to
   exclude or net a reversed job. Adding a *read-only* field that reports how many fee rows belong to
   refunded jobs — currently always zero because nothing writes it — would make the gap visible in the
   admin surface without deciding anything. **Recommended, not implemented.**
3. **A guard that refuses a reversal entry the ledger cannot represent.** `feeLedger.ts` already
   refuses negative amounts, which is the correct fail-closed behaviour; a future reversal design must
   add its representation deliberately rather than by relaxing that check. **A regression test pinning
   that refusal would be worthwhile; not added here.**

## Why nothing was implemented

Per the task instruction — *"Do not invent a new financial policy"* and *"If the existing decisions do
not authorize the treatment, clearly identify the unresolved owner decision"* — the analysis is the
deliverable. `D-2026-11-24-48` explicitly records post-release refunds as undecided, so implementing
the recommendation above would be an engineer making a money decision on the owner's behalf.

**The concrete risk of leaving it:** a job released and then fully refunded leaves the platform
counting revenue it returned, with no field any report could use to notice. That is a reporting
defect, not a money-losing one — the customer was made whole and the worker was paid — but it will
misstate revenue until a decision lands.
