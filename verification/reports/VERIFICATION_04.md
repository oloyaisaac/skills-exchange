# VERIFICATION_04 — R04: Data & Persistence Integrity Engineer

**Independent verification** of the R04 assignment against `028cf8e` (`main`), executed on
`arena/548c1374-skills-exchange`. **Date:** 2026-11-20.
**Verdict: PARTIALLY VERIFIED — not approved.** Five of six passing conditions are met and were re-tested;
**one fails, and it is the finding the round claimed closed.** The reviewer's instruction file is
**retained** (Phase 5), the sequence stops here, and R05 is not opened.

Sources read first: `reviewers/DATA_REVIEWER.md` (77 lines), `review_results/prompt2/REVIEW_04.md`
(95 lines), the one-sentence completion declaration, `REVIEWER_IMPLEMENTATION_STATE.md` §R04.

## 1. Passing conditions, one by one

| # | Condition (quoted from the assignment) | Verdict | Evidence |
|---|---|---|---|
| 1 | "schema exported" | **PASS** | `AppDatabase.kt:32` → `exportSchema = true`; `app/schemas/com.example.data.db.AppDatabase/` holds `27.json`, `28.json`, `29.json`. Versions 11–26 have no JSON because the flag was off then — retroactive export is impossible, and the chain test covers them by execution instead (see §2). |
| 2 | "every retained migration tested" | **PASS** | `DatabaseMigrationChainTest` builds a real **version-11 SQLite file** from `src/test/resources/migration/v11_baseline.sql`, seeds two rows, and opens it through production `AppDatabase` so Room runs 11 → 29 and validates the result against the entity contract. Five tests: consecutive-pair coverage (`11..29`), data preserved, migrated DB accepts rows and viewer-scoped queries, 27→28 money conversion, 28→29 PIN clear. This executes in CI (the Android suite is green). |
| 3 | "no data-loss migration" | **PASS** | The chain test's data assertions cover the whole path; the round also fixed a real defect it found — `MIGRATION_13_14` recreating `job_posts` without `photos`/`scheduledAt`. |
| 4 | "atomic and idempotent cashout verified" | **PASS** | `requestWorkerCashoutInternal` wraps the PENDING withdrawal and its RESERVE ledger entry in one `db.runInTransaction`, keyed by an idempotency key; transitions centralised in `WorkerCashoutSecurityCore`; **27** tests in `WorkerCashoutSecurityTest`, including fail-closed identity paths. |
| 5 | "no default PIN in schema" | **PASS** | `Entities.kt:266` → `var doorstepPin: String = ""`; `MIGRATION_28_29` clears the legacy `'4829'` rows; `DoorstepPinAndScopeTest` and the chain test both pin it. |
| 6 | "**a documented single representation for money/time**" | **FAIL** | See §3. The tree documents a single representation and then stores two. |

## 2. Why the chain test counts as "tested"

The assignment asked for `MigrationTestHelper`-style per-hop tests. The implementation instead executes
the entire chain from a real v11 database and lets Room validate the migrated schema, which fails the
build on a missing column, index or foreign key. That is stronger than five isolated hop fixtures for the
data-loss question, so the condition is satisfied by a different and better means. A per-hop fixture
(value-level assertions on every version) is still absent — noted, not blocking.

## 3. The failure

**`Money.kt` states one representation; the schema stores two.** `app/src/main/java/com/example/util/Money.kt`
opens with "R04-P2-04: the one money representation" and states the rule:

> storage and every balance computation use `toMinorUnits` results and `Long` arithmetic;
> `Double` only appears at the edges: user input … and display.

The exported schema for **version 29** — read from `app/schemas/com.example.data.db.AppDatabase/29.json`,
not from prose — contains:

| Table | Money columns | Affinity |
|---|---|---|
| `wallet_ledger` | `amountMinor` | **INTEGER** ✓ |
| `wallet_withdrawals` | `amountMinor` | **INTEGER** ✓ |
| `job_posts` | `budget`, `materialsCost`, `safetyFee`, `laborRate`, `laborTotal`, `materialsSubtotal`, `platformFee`, `grandTotal`, `emergencyAddonAmount`, `materialAdvanceAmount`, `calloutFee`, `recurringNegotiatedRate` | **REAL** |
| `job_quotes` | `proposedRate`, `totalQuote` | **REAL** |
| `disputes` | `resolutionAmount` | **REAL** |
| `service_providers` | `hourlyRate`, **`walletBalance`** | **REAL** |
| `user_profiles` | **`walletBalance`** | **REAL** |

**18 money columns are REAL against 2 INTEGER.** Two of them are *balances*, the exact category the
document says is stored in minor units. `user_profiles.walletBalance` even carries a default of `185.0`,
and `Daos.kt:358` writes it with arithmetic.

This is not a cosmetic doc mismatch. The requirement was "a documented single representation", the
implementation wrote a document asserting one, and the schema contradicts it. That is the "claim exceeding
evidence" pattern this programme exists to remove, in its subtlest form — the claim is technically a
design intent, but nothing enforces it, so the next migration that touches `grandTotal` will treat a
`Double` as authoritative.

Supporting gaps under the same failure:

- **No decision record.** `DECISIONS.md` has entries for R01 and R15 and none for the money
  representation, even though the round made a storage decision (27→28) that every future writer must
  honour.
- **No guard.** Nothing fails the build if another REAL money column is added, or if balance code starts
  summing `Double` again. Every other invariant in this programme has a script; this one has a comment.
- Time is consistently `Long` epoch millis (checked across `Entities.kt`), but only money has a written
  rule, so "money/time" is half-documented.

## 4. Findings re-test

| Finding | Status | Evidence |
|---|---|---|
| R04-P2-01 **HIGH** `exportSchema = false` | **CLOSED** | `exportSchema = true`; schemas 27/28/29 committed; the chain test reads the committed JSON. |
| R04-P2-02 **HIGH** 15 of 16 migrations untested | **CLOSED** | Whole chain 11→29 executed from a real v11 database, with data assertions. |
| R04-P2-03 **HIGH** default PIN `"4829"` | **CLOSED** | Default is `""`; `MIGRATION_28_29` clears legacy rows; two tests pin it. |
| R04-P2-04 **MEDIUM** money is `Double`, no minor-unit representation | **NOT CLOSED** | Ledger and withdrawals converted; **18 money columns remain REAL**, including two balances (§3). The `Money.kt` rule is asserted, not enforced. |
| R04-P2-05 **MEDIUM** Room↔Firestore divergence with no reconciliation | **CLOSED** | `reconcilePendingMirrors` returns a counted report; the SOS mirror now has an unaccepted-incident query (`Daos.kt:612`). |
| R04-P2-06 **LOW** unscoped `getAllJobs`/`getAllProviders` | **CLOSED** | `getJobsVisibleTo(viewerUid)` is the path; `getAllJobs()` is `@Deprecated` with a written reason, and the build prints that warning on every use. |

## 5. Failed tests

**None.** No test failed: the Android suite is green in CI (494 tests). The failure is a *condition*
verified by reading the exported schema and the document that claims otherwise — the case where "all tests
pass" and the requirement is still unmet, which is precisely why this phase does not accept a green run as
approval.

## 6. Corrections required before R04 can be re-verified

| ID | Severity | Correction | Files |
|---|---|---|---|
| **VC-05** | **blocking R04** | Make the representation true, one way or the other. **(a) Complete it:** migration 30 converts the 18 REAL money columns to minor-unit INTEGERs (STARTING with `job_posts.grandTotal`, `platformFee`, `totalQuote` and `disputes.resolutionAmount`, which feed money arithmetic), deriving display values at the edge. **(b) Or narrow it honestly:** rename the two `walletBalance` columns to display mirrors (e.g. `walletBalanceDisplay`), state in `Money.kt` exactly which fields are legacy REAL and that they are never summed or compared for authorization, and list the migration that will convert them. Either way, **add `DECISIONS.md` D-2026-11-20-xx recording the choice**. | `AppDatabase.kt`, `Entities.kt`, `Money.kt`, `DECISIONS.md`, `app/schemas/` |
| **VC-06** | HIGH | Add a guard (`scripts/check_money_representation.mjs`, with `--selftest`) that parses the newest exported schema and fails when a column whose name matches a money pattern has REAL affinity outside an explicit, reasoned allowlist — so the rule survives the next contributor. | `scripts/`, CI documentation job |
| **VC-07** | LOW | `DatabaseMigrationChainTest`'s docstring says Room runs "11 → 28" while the chain and its assertion cover 11 → 29; and `app/schemas` starts at 27 with no note saying why earlier versions cannot be exported. | `DatabaseMigrationChainTest.kt`, `app/schemas/README` or the report |

Re-verification will re-run exactly this report's checks: schema JSON inspection, the condition table, and
the new guard's selftest.

## 7. Approval

**NOT APPROVED.** Condition 6 is unmet and R04-P2-04 is open, so this reviewer stays at the front of the
queue. Per Phase 5:

- instruction file `reviewers/DATA_REVIEWER.md` — **retained, not deleted**;
- `reviewer_completions/REVIEWER_04_DONE.md` — preserved as historical evidence (it remains a single
  sentence, "I finished the work for this reviewer.");
- verification stops here; **R05 is not opened.**

What is genuinely good and should not be lost: the migration chain test, the exported schemas, the PIN
removal with its data migration, the transactional cashout, and the mirror reconciliation are all real and
executed. Four of the six findings are closed outright; the round is one honest column-type decision away
from passing.

## 8. Re-check after proposed corrections — NOT APPROVED

PR #34 merged commit `9a1892f`, containing proposed corrections produced during this verification
session, not by a separate implementation agent. It does not establish independent approval. The
following remaining problems were independently rechecked on the merged code:

- **VC-05 remains open.** Both schema properties remain named `walletBalance`, and no specific
  conversion migration is identified. The statement in `Money.kt` and `DECISIONS.md` that quoted
  money is produced only by `JobMoney.split` is contradicted by
  `SkillsExchangeRepository.kt:1330–1338`, which directly multiplies `proposedRate * proposedHours`
  and stores `totalQuote`. Demo catalogue values are also hand-coded. The claim that the balance
  columns mirror the ledger is not established by an absence of reads: both default to 185.0 and a
  separate DAO setter exists. Document actual behavior and the time representation with evidence.
- **VC-06 needs qualification and further evidence.** The new guard, its selftest, and CI wiring
  exist; the normal check and selftest passed. A synthetic data-layer read of `walletBalance` was
  ignored because the guard explicitly skips the data layer, so it cannot establish that those fields
  never influence authorization or balance calculations. A synthetic unclassified TEXT `grandTotal`
  also went undetected; TEXT detection was not part of the original REAL-affinity requirement, but
  this demonstrates that the guard's broader claim to classify every money-shaped column is false.
  It does not enforce `JobMoney.split` provenance. Correct the claims and add targeted tests or other
  evidence for actual invariants, including the legacy-field authorization constraint.
- **VC-07 partially addressed:** the chain-test docstring says 11→29 and a schema README exists.
  The README's assertion that any missing new JSON is reported by the chain test is not established:
  Room validates against its generated current schema and the test explicitly reads particular versions.
  Correct or prove that assertion.

**Tests:** guard normal mode and `--selftest` passed; both synthetic probes above returned no problems.
CI run 44897144012 and Android run 44897144006 succeeded on commit `9a1892f`. Android tests were not
run locally (Android SDK/JDK unavailable). No deployment or local Firebase emulator verification was
performed. The prior uncommitted re-check report was not included in PR #34; this section restores
its findings on the new branch. The reviewer instruction and declaration remain retained. A separate
implementation agent must address the findings before R04 is independently re-verified. R05 stays closed.

## 9. Implementation discovery: wallet migration needs an explicit recovery policy

The earlier §2/§4 conclusion that the migration chain met the no-data-loss condition is **not
established for malformed, fractional-minor-unit or oversized legacy wallet amounts**. The v27→28
migration at `AppDatabase.kt` applies `CAST(ROUND(amount * 100) AS INTEGER)` directly to both
`wallet_ledger` and `wallet_withdrawals`, with no per-value representability check. Its existing
migration test covers 100.50 and 250.25 but not these cases.

An in-memory SQLite 3.40.1 reproduction using the same SQL returned:

| Legacy value | Storage type | Result in minor units |
|---|---|---|
| 1.125 | REAL | 113 (rounded) |
| 0.29 | REAL | 29 |
| 1e300 | REAL | 9223372036854775807 (clamped) |
| `not-a-number` | TEXT | 0 |

SQLite REAL affinity can retain nonnumeric TEXT. This is a demonstrated conversion risk for such
legacy inputs, not evidence that any real device contains them. It means the earlier unconditional
no-data-loss PASS should be re-evaluated independently. **VC-08 (blocks R04):** decide and implement a
safe recovery policy for legacy ledger and withdrawal values that cannot be represented without change;
retain original values/types, prevent affected balances or payouts from being used as authoritative,
and test atomic upgrade, all transaction types, idempotency and an explicit reconciliation path. Do not
silently substitute zero, clamp, or round without an approved financial policy. The schema version,
current representations and server-authoritative balances must be considered together.

This was discovered during implementation, not independent verification. R04 remains unapproved and
R05 remains closed.

### VC-08 implementation in progress (not independently verified)

The v34 work quarantines local wallets when v27→v28 encounters an amount that cannot be converted exactly, retaining its SQLite storage type and original value separately. For databases already upgraded by older releases, those original values cannot be reconstructed; the proposed migration conservatively quarantines wallets with existing local ledger or withdrawal activity when conversion provenance is absent. It does not identify which historical rows were affected. Local balance, statement and withdrawal actions are gated, but there is not yet a verified reconciliation/unquarantine workflow. These changes and their migration tests require CI and independent review; this is not a pass of VC-08 or R04.

### VC-08 reconciliation blocker — authoritative history

`getWallet` provides at most 50 recent server entries and a balance, not a complete transaction-level
mapping to the pre-server Room ledger and withdrawals. Nor can v28–v33 reconstruct original values
already overwritten by older migration code. Neither a successful server request nor matching aggregate
balances proves that every affected row has been reconciled. A trusted historical record/source and an
authorized review process must be identified before designing an unquarantine operation. Until then,
affected local wallets remain disabled and recovery records must not be treated as payment authority.

### Additional implementation discovery — bounded local wallet reads

The historical §1 cashout PASS needs independent re-evaluation. Local cashout previously read at most
500 oldest ledger rows and 200 newest withdrawals, but treated those bounded results as complete. A
501st debit could be omitted from the balance, and an older active withdrawal or retry key could be
omitted from the idempotency gate. The legacy unchecked `Long` sum could also overflow or ignore an
unknown entry type. These are code-level counterexamples, not evidence of affected production accounts.

The proposed remediation fails local cashout closed when history exceeds either bound, or when ledger
amounts/types cannot be safely summed; it rechecks the complete bounded balance and limits in the
write transaction. Local balance reads return unavailable for incomplete or invalid history. This
conservatively limits local-wallet availability rather than claiming a partial history is authoritative;
server-wallet operations remain separate. Tests are added but need CI and independent review. VC-08's
historical reconciliation blocker is not solved by this change.

A second local-cashout concurrency gap was found during the same implementation work: two requests
passing the pre-check could reach the transaction together, where the loser threw a cancellation
exception instead of returning the existing idempotent result; row IDs derived solely from a caller's
key also collided across workers. The proposed change makes completeness, idempotency and balance
checks and both writes one transaction, and gives new withdrawal rows independent UUIDs. New tests
exercise concurrent same-key retries and reuse of a key by two workers. This requires CI and separate
verification; it does not establish end-to-end server payment behavior.

### VC-05 implementation continuation — new-job quote arithmetic

`JobMoney.split` previously converted non-finite inputs to zero through the display rounding helper,
used floating-point multiplication for a fee that the server now computes as integer quotient/remainder,
and added `Long` components without checking overflow. The proposed change rejects non-finite,
negative or out-of-range inputs and zero labour; it rounds nonnegative input values without adding 0.5
to large integral doubles, calculates the fee in integers matching the server's whole-UGX rule, and
rejects totals above the JavaScript safe-integer limit. Job creation returns no job when the split is
invalid; it currently does not present a specific pricing error to the user. Regression tests include
large odd values and non-finite or oversized inputs. This applies only to new local job creation;
legacy job REAL columns, floating-point input multiplication, Firestore data and other payment paths
remain and VC-05 is not closed. Android CI and independent verification are required.

The quick-request review now reports invalid price inputs before submission and shows the entered
budget rather than converting it to an `Int` (which could clamp large values). The repository retains
its own validation; UI validation is not an authorization boundary. CI must verify this UI change.

### VC-05 continuation — job mirror and remote money boundaries

A code inspection found that newly-created local jobs use `Requested` while Firestore create rules
and collection expect `REQUESTED`; the old mirror sent the local spelling, withheld both price fields,
and omitted labour/materials/fee. Thus the intended new-job path was not demonstrated to create a
collectible Firestore job. The proposed mirror maps **only** the known `Requested` spelling, sends a
complete split only when the local pre-funding state and exact whole-UGX values pass validation, and
sends those prices as integers. Invalid editable prices stop that mirror attempt; the existing sync
API still reports failures only in logs. For later or unknown states, price fields remain withheld.
Providing the components changes which existing server payout/fee branches are reached: server release
prefers labour over the legacy aggregate fallback. This is a behavior change and requires independent
financial review, not merely a formatting change.

The Firestore rule now additionally requires the **server-held** escrow state to be `QUOTE_PENDING`
when modifying price fields, closing the stale-`REQUESTED` case after a prompt or funding. The release
policy also refuses fractional or unsafe-integer payout amounts. New unit and emulator tests cover
these boundaries; local backend build and 322 tests passed. The rules, Android and handler tests need
CI, and no rules/functions have been deployed. These changes do not establish atomic protection
between reading prices and provider collection, repair legacy jobs, remove all REAL columns, or resolve
wallet reconciliation. R04 remains unapproved and R05 remains closed.

**Safety correction before review:** The proposed status mapping and split mirror above were reverted
on the same branch after tracing the collection path. `initiateCollection` checks for pending records,
reads the job, calls the provider, and only then persists a transaction. These operations are not an
atomic reservation: concurrent calls can pass the pending check, and price or job state can change
between validation and the provider call. A provider timeout is also recorded as FAILED and reported
as "Nothing was collected" even though the outcome may be unknown. Enabling a previously rejected
new-job mirror would broaden exposure before these payment races are resolved. The `Requested` /
`REQUESTED` mismatch and missing components remain open. The client/server price-pin and payout
range hardening remain proposed; they do not solve initiation idempotency or unknown provider outcomes.

**Reproduction (Node 22, injected fakes):** `node verification/probes/collection_concurrency.mjs`
currently fails its one-provider-call assertion: two concurrent attempts produced two provider calls
and both persisted the same timestamp-derived `MOMO-1000` ID in the fake store. This is an executable
counterexample to a single-flight claim, not evidence that a real provider was called. The probe is
intentionally not a green CI test while the vulnerability remains open. A fix needs a durable atomic
reservation and explicit handling of unknown provider outcomes; simply retrying is unsafe.

### Collection uncertainty mitigation (implementation, not closure)

On `arena/2bd9c6db-skills-exchange`, the proposed collection path persists a UUID-derived PENDING
record **before** contacting the provider; a persistence failure therefore prevents that call. A
non-202 or transport error no longer claims nothing was collected or writes a terminal FAILED record;
it returns the stored reference so status can be queried. Sequential duplicate checks include UNKNOWN
and NEEDS_RECONCILIATION as well as PENDING. Provider status-check timeouts become UNKNOWN, and the
Android flow presents initiation errors as needing attention rather than enabling an immediate retry.
A provider-confirmed FAILED remains a different state. These changes trade availability for safety:
a crash before the provider call can leave a record requiring review, and the client clears its
in-memory state when the sheet closes. They do not repair earlier incorrectly FAILED records.

**Critical:** The pending lookup and pre-write are still not atomic. The offline concurrency probe
still fails with **two provider calls** (now with distinct UUID-derived record IDs). This is not an
idempotency fix; durable atomic per-job reservation, price consistency through provider initiation,
unknown-outcome reconciliation and end-to-end tests remain necessary. R04 is not approved.

### Collection single-flight implementation in progress

A proposed Firestore transaction now re-reads and validates the job, checks for unresolved legacy
collection records, writes a PENDING transaction and sets `activeCollectionId` on the job in the same
transaction before the provider call. Competing new attempts serialize on that job. Proposed rules
prevent clients creating or changing the marker and freeze price, payer, assignment and state changes
while it is set. The injected-fake concurrency probe now passes, and Firestore emulator tests exercise
competing real reservations and a legacy UNKNOWN record. Emulator and Android CI must verify these
changes; the fake probe alone does not establish production behavior.

**Availability and historical limits:** There is deliberately no automatic clearing or expiry of the
marker, even after a provider-confirmed FAILED response. Affected jobs require an authorized resolution
process that does not yet exist; the payment button does not offer immediate retry for a recorded
attempt. Older attempts incorrectly recorded FAILED and jobs with incomplete historical records cannot
be reliably reconstructed by this change. Confirmation-update races and reconciliation are not proved
fixed. A real rollout would require the protective rules to be deployed before the function starts
writing markers, and careful coordination with existing clients; no deployment has been made. This is
not R04 approval, a production-readiness claim, or completion of wallet reconciliation.

### Confirmation presentation correction — implementation, not review

The confirmation core wrote `SUCCESSFUL` before attempting escrow locking and previously returned a
"funds are locked" message regardless of whether locking succeeded; a later terminal replay also
returned `escrowLocked=false` even when a prior lock was recorded. The response now distinguishes
provider success from a recorded lock, and Android maps success without that evidence to
needs-attention and overrides misleading older-server messages. `escrowLocked` denotes a lock by
this transaction now or previously, not proof that funds remain locked after release or refund.
Unit tests cover failed lock, terminal replay and already-locked results. This presentation correction
is not a transaction-race fix: status writes can still race and success can persist without a lock;
reconciliation/recovery and independent R04 verification remain open.

### Confirmation stale-write guard — implementation in progress

Confirmation previously loaded a transaction, queried the provider, then unconditionally updated the
transaction. A slower PENDING/UNKNOWN/FAILED response could overwrite a terminal success while a
second caller was locking escrow, and a result could be applied after the payment binding changed.
The proposed guard carries the Firestore document update-time revision from the internal read and
conditionally updates inside a Firestore transaction only if that exact revision still exists and is
non-terminal. A losing check returns an error and never reports or locks based on its stale response;
a subsequent status check must reload. Emulator tests cover concurrent distinct results, changed
binding, missing records and terminal preservation. This does not make status-and-escrow a single
transaction: a crash after SUCCESSFUL persists but before lock still requires recovery. It does not
repair historical corruption, resolve conflicting authoritative provider observations, release
collection reservations, or establish independent R04 approval. Rollout must avoid old writers
running concurrently; no deployment has been made.

### Proposed atomic confirmation and escrow lock

The proposed confirmation path commits a provider-success record and an eligible job escrow lock in
one Firestore transaction with the existing revision guard. If the job, reservation, owner, amount,
currency, status or legacy payout fallback cannot be validated, it records the provider success and a
lock-failure reason but does not lock escrow; the UI remains needs-attention. Legacy transactions
without a matching server reservation are intentionally not auto-locked. Previously recorded success
without a lock is not repaired by this change. Reservation clearing, authoritative reconciliation,
conflicting historical provider observations and coordinated rollout remain open.

During this work the reservation rules were found to freeze job status even after successful escrow
locking. The proposed rules permit otherwise-authorized transitions only after the job has a
server-written lock reference matching the active reservation, while continuing to freeze pricing,
payout fallback and all assignment aliases. The lock reference is server-owned. The legacy payout
fallback is bounded before collection and confirmation. Backend tests pass locally; new Firestore
emulator and rules tests must pass before this implementation is considered verified. This does not
constitute independent R04 approval or a deployment.

### Additional R04 money-safety blocker: outbound payout uncertainty

Review of `momoDisbursement.ts:submitDisbursement` and `index.ts` found a separate outbound money
hazard not fixed by the collection reservation: the provider is contacted before the payout record is
persisted, and duplicate lookup is not atomic. The offline injected-fake diagnostic
`node verification/probes/payout_concurrency.mjs` produced two provider calls with distinct references
for one deterministic payout document ID. The Admin persistence uses `.set`, so these outcomes can
replace the same record. This diagnostic is not a live-provider or Firestore integration test.

A simulated provider initiation timeout is persisted as terminal `PAYOUT_FAILED`; a status-query
transport error or unrecognized status is also classified `PAYOUT_FAILED`. In the server wallet path,
`requestWalletCashout` compensates its reservation on an initiation error, while status polling and
the reconciliation sweep can compensate a cashout classified failed. A timeout or unreachable status
is not authoritative proof that no payout happened, so that compensation can restore spendable value
while an external transfer may still occur. `cancelWalletCashout` also treats `PROCESSING` without a
payout reference as cancellable although the provider request can already be in flight. The current
sweep only selects `PAYOUT_PENDING`, not these erroneously terminal cases. This is a material open
money-safety blocker; no payout safety or production-readiness claim is justified. Resolving it needs
atomic durable reservations across payout paths, uncertainty-preserving state and compensation rules,
provider-confirmed failure evidence, concurrency tests and reconciliation of historical records.

PR #43 additionally validates the exact legacy payout fallback (`escrowAmount` then `budget`) before
collection and confirmation. That bound covers newly validated collection jobs only; it does not repair
historical funded jobs or fix the outbound payout behavior above.

### Outbound payout fail-closed containment — proposed implementation

The old payout algorithm remains unsafe (the offline probe opts in to it deliberately and still
reproduces two provider calls). This branch proposes a hard-coded, non-environment-switchable off
state in the real backend and a shared core guard. It rejects new escrow-release payouts, material
advance payouts and server-wallet cashouts before provider contact; cashouts are rejected before
reserving wallet funds and advances before claiming an advance slot. Existing PROCESSING withdrawal
cancellation is refused even without a payout reference. Cashout status checks and the scheduled sweep
no longer automatically reverse historical reservations; uncertain/unknown status results are flagged
NEEDS_RECONCILIATION rather than terminal FAILED. Historic FAILED messages no longer claim that no
funds moved. This is a deliberate loss of payout/cashout/cancellation availability, not a repaired
payout workflow. Local-wallet withdrawal behavior is separate.

No deployed system has been changed. Mixed-version deployments and already in-flight calls can still
execute the older behavior; rollout and operation must prevent that. Historical misclassified payouts,
manual handling of reserved funds, terminal-state/status writer races, atomic provider reservation and
an authorized recovery process remain open. The gate must not be enabled until those are fixed and
independently verified. Backend unit tests pass locally; handler emulator and CI remain required.

### Collection and refund containment while payouts are unavailable

Blocking only outbound payouts would still allow new collections whose funds cannot be paid out, so
this branch also proposes blocking new collection initiation until both outbound payout and refund
paths are safe. Existing collection confirmation/status remains available to inspect earlier attempts.

Separate inspection found that refund initiation also calls the provider before persisting its record,
uses a non-atomic duplicate lookup, and treats network errors as FAILED. More critically, refund
records store the *original collection reference* as `providerReferenceId`; `refreshRefundStatus`
then queries the collection status endpoint with that reference. A successful original collection can
therefore be mistaken for a successful refund and used to adjust escrow. This is a code-path finding,
not a claim of a live provider response. This branch proposes disabling new refunds and returning
NEEDS_RECONCILIATION for all historical refund statuses without mutating the refund or escrow. A
dispute requesting a refund is blocked before its resolution is written. These restrictions deliberately
remove normal collection and refund functionality; they do not repair past refund records or provide
manual reconciliation. Existing deployments and in-flight calls remain unaffected until a coordinated
deployment, which has not occurred. New emulator tests and CI remain required; R04 is not approved.

### Historical payout status containment and authorization

The legacy `momo_payouts` fallback in `getMoMoPayoutStatus` returned data before checking whether the
caller owned the payout or job. This branch adds an owner/requester check and rejects unbound legacy
records. While outbound payouts are disabled, both current and legacy status reads return
NEEDS_RECONCILIATION without changing the records or claiming success/failure, and the automatic
payout sweep does not query providers or mutate historical payouts/wallets. This deliberately pauses
routine status updates for existing payouts; it does not establish their actual outcome or repair
unrecorded provider references. Prior in-flight or old-version writers remain a rollout risk. New
emulator tests exercise the authorization, no-write status path and disabled sweep. Local backend
unit/coverage passed; emulator CI and independent R04 review are required.

### Historical collection failures are not proof of non-payment

Older initiation code recorded transport failures as terminal FAILED. Confirmation previously
returned every stored FAILED with the message "Nothing was collected," without distinguishing those
historical failures. The proposed change preserves the stored record but returns
NEEDS_RECONCILIATION and warns against retrying. Fresh provider-reported failures no longer claim
that no collection occurred; discrepancy messages no longer claim no funds were locked. Android maps
FAILED from even an older server to needs-attention and replaces misleading failure text. Tests cover
unchanged historical evidence, authorization and older-server UI text. This is conservative display
and containment, not a determination of whether funds moved, a provider reconciliation procedure, or
an R04 pass. Backend unit tests passed locally; emulator and Android CI remain required.

### Server-wallet aggregate and parser hardening — implementation in progress

The server `getWallet` fallback previously derived a missing balance and lifetime earnings from at
most 50 recent entries. That subset cannot establish complete history, and a missing aggregate did not
mean a zero balance. The proposed handler instead requires present, nonnegative safe-integer server
aggregates and valid returned statement rows; absent or malformed data is unavailable pending review,
not replaced with a partial sum. It explicitly labels the statement `recent_only`. Android's wallet
parser likewise rejects missing, fractional, non-finite, unsafe or malformed values instead of
fabricating zero, truncating values, dropping invalid rows or assuming an omitted spendable flag.
Conversion to local hundredths is checked for overflow. Old or incomplete server records may therefore
make the server wallet unavailable; local quarantine remains separate. These checks do not establish
that the server aggregate is correct, that ordered/limited statements contain all rows, or that a
server snapshot reconstructs pre-server local history. No quarantine is cleared. Emulator and Android
CI plus independent R04 review remain required.

### Collection reservation: historical records require review

Further implementation inspection found that the reservation transaction queried only PENDING,
UNKNOWN and NEEDS_RECONCILIATION records. A legacy FAILED record can represent a provider timeout,
while a SUCCESSFUL record may not have a corresponding escrow lock; excluding either could permit a
second collection if the job marker is absent. The reservation now conservatively blocks on any
`momo_transactions` record with the same `jobId`, regardless of status, and rejects malformed
non-null reservation markers. A null or absent marker remains compatible with legacy jobs. This
sacrifices retries even for genuinely failed attempts; there is no implemented reconciliation or
release procedure. The expanded emulator test covers historical statuses, absent status, malformed
markers, authorization and unchanged records. Local functions build and unit/coverage tests passed
(332/332); the modified Firestore emulator test has not been run locally because Java is unavailable.

This is defense in depth for currently disabled collection initiation, not a safe re-enablement. It
cannot find historical attempts whose job binding is missing or wrong, prevent old-version writers
from bypassing the reservation, establish provider outcomes, or resolve existing reservations. R04
remains unapproved and independent review and CI are required.

### Legacy fee-ledger validation and product-policy mismatch

The existing legacy `JobMoney.split`, backend quote validation and fee ledger add 10% of labour to
the customer's total; the legacy fee ledger also treats the worker payout as the entire labour
component. This conflicts with the owner's later product decision: deduct a 10% platform fee from
labour (5% commission and 5% app/maintenance), not from materials or as a customer surcharge.
For example, labour 100,000 and worker-supplied materials 40,000 should produce a customer total of
140,000, a platform fee of 10,000 and a worker entitlement of 130,000 before separately accounted
provider charges, subject to the final payment arrangement. The existing implementation does not
implement this policy. Do not re-enable payments until quotes, UI, stored records, server validation,
ledger, cash-job fee handling and payouts agree and are independently tested. Rounding and the split
of a fee that cannot be divided into equal whole-shilling parts need an explicit decision.

This continuation hardens only the *legacy* fee-ledger validator: it rejects negative or unsafe
integer amounts, invalid currency and overflowing totals, and computes the legacy 10% fee using
integer quotient/remainder rounding consistently with backend pricing. It corrects an overstatement
in the source comment: validation is not proof of a collection or payout, and the fee record is not
atomic with the provider operation. Local functions build and coverage suite passed (334/334),
including boundary and invalid-input unit tests. This is not implementation of the new product policy,
historical reconciliation, provider testing, safe payment re-enablement or independent approval.

### Incomplete legacy quote no longer fabricates a fee record

The legacy `validateStoredQuote` previously returned a fabricated successful 1 UGX labour quote when
no labour field existed. `recordPlatformFee` could therefore build a fee record from invented values
rather than the actual job. The legacy validator now fails closed when any quoted component is
missing or null, and rejects nonnumeric component types instead of coercing strings, booleans or
arrays into money. The fee writer skips such records and logs the incomplete quote; this is an
availability/evidence-preservation measure, not an automated reconciliation workflow. A source
comment was corrected: the fee entry is not atomic with the provider request and is not proof of
settlement. The writer's legacy collection lookup also queries `SUCCESS`, while collection confirmation
uses `SUCCESSFUL`; the lookup is not reliable provider evidence and requires redesign. This change
does not fix that lookup or re-enable payout/collection, and it does not implement the new
deduct-from-worker policy. Local backend build and coverage passed 336/336; emulator and independent
review remain open. R04 stays unapproved.

### Draft worker-deducted quote arithmetic — not integrated

`functions/src/workerDeductedQuote.ts` contains an isolated, tested calculation for agreed whole-UGX
labour and materials payable to the worker: customer total is labour plus those materials, the
platform fee is 10% of labour, and worker entitlement is the customer total less that fee. It
rejects malformed, negative, fractional and unsafe inputs and addition overflow. Tests cover the
owner's 100,000/40,000 example, boundary rounding, invariants and large integer values. The total
fee's half-up rounding follows the old whole-UGX convention provisionally; the owner has not yet
approved rounding or allocation of an odd shilling between the two 5% fee components.

This is a pure function only, not wired into Android, server job validation, fee ledger, cash jobs,
collections, payouts or provider calls. It does not decide who supplies materials, calculate inspection
credits, model provider charges, handle revisions, disputes or refunds, migrate records, validate
actual agreements or authorize any payment. Legacy customer-surcharge code remains active for quote
display; payment initiation remains disabled. Backend build and coverage passed locally (340/340).
A coordinated versioned design, UI and backend integration, provider/legal decisions, CI and separate
review remain necessary; R04 is not approved.

### Payment screen PIN and misleading status containment

The mobile-money dialog previously said a provider prompt had been dispatched before the request,
and required a four-digit MoMo PIN entered into the app before invoking collection. The local code
only used the PIN length and did not pass the PIN to the callback, but asking for it was unsafe and
falsely implied a provider prompt existed. The proposed Android change removes that input entirely,
says to enter a provider PIN only in the provider's prompt, and disables and disconnects collection
initiation in this dialog while the server-side gate remains necessary. It distinguishes the separate
job doorstep PIN from a mobile-money PIN. It also removes an unsupported insurance/discount claim,
a nonfunctional milestone option, a fabricated fee/payout/tax breakdown and selected overconfident
escrow/payout wording. This is targeted UI containment, not a full audit of all screens or proof that
cash settlement or the new quote policy works. Existing clients and deployments are unaffected.

A Compose regression test and a source-shape check were added; neither Android test has run locally
because Java/Android tooling is unavailable, and Android CI is required. R04 remains unapproved;
payment initiation must not be re-enabled based on these changes.

### Incomplete provider success evidence cannot establish an escrow lock

The collection confirmation decision formerly accepted SUCCESSFUL with omitted provider amount or
currency, despite claiming to check consistency. This could record a successful collection and lock
an eligible job without evidence of the monetary values. The proposed change returns UNKNOWN and
does not lock if either field is absent, rejects malformed/unsafe provider amounts, refuses invalid
stored UGX values, and marks a conflicting supplied external job ID for reconciliation. UNKNOWN
allows a later status check; it is not proof that funds did or did not move. This may make legitimate
responses with omitted fields unavailable for automatic locking until the provider contract and a
safe recovery process are established. It does not require externalId when the provider omits it.

Unit tests include missing fields, type coercion, unsafe values, conflicting job ID and a fake-driven
end-to-end no-lock check. Local functions build and coverage passed 345/345. These are injected fakes,
not live-provider or Firestore proof; emulator/CI and independent review are required. Historical
terminal SUCCESSFUL records may have been accepted under the old weaker check and are not repaired or
re-verified by this change. Existing deployments and in-flight old-version writers are unaffected; new
collections remain suspended. R04 remains unapproved.

For the prior merged PR #46, backend and Firestore emulator CI run 45126427876 and Android CI run
45126427798 passed, including the added payment-dialog tests. This is implementation test evidence,
not an independent R04 approval or proof of provider settlement.

### Historical successful collections are not automatically certified

Older confirmations could record SUCCESSFUL without provider amount/currency evidence. A stored
success or lock timestamp therefore does not show that the stronger checks ran. This continuation
returns NEEDS_RECONCILIATION for terminal SUCCESSFUL records lacking the new exact
`successEvidenceVersion = 1` marker, without querying the provider, changing the transaction or
unlocking the job. Fresh checks write that version only alongside the successful decision; the
Firestore success/lock transaction persists the patch atomically. This is a version marker for code
checks, not independent proof of provider settlement or a replacement for reconciliation. The loader
also preserves the original stored amount type instead of coercing strings or booleans into numbers.

Unit tests cover legacy marker variants, unchanged evidence, replay behavior and the marker on fresh
success; expanded handler-emulator tests cover owner authorization, unchanged records and marker
atomicity. The local backend build and coverage suite passed 346/346. The emulator tests have not run
locally (no Java); CI and independent review are required. Old-version and in-flight writers remain a
rollout hazard, and previously locked jobs are not repaired, reconciled or automatically unlocked.
Collections remain disabled; R04 is not approved.

### Android containment for old cashout and refund handlers

The client previously continued to call cashout, cancellation and refund-status endpoints. A user on
an old backend could therefore reach the unsafe provider-before-persistence cashout, unsafe
cancellation, or refund-status path that may query the original collection reference and mutate
escrow. The proposed client now refuses all three operations locally, even when connected to an old
backend. This deliberately makes refund-status lookup unavailable; it does not establish historical
outcomes or prevent old app versions and other callers from reaching old servers. The server-side
restrictions remain essential. Firebase initialization is lazy so the refusal can be tested without a
Firebase project. A defensive checked conversion also prevents a future cashout mirror from wrapping
UGX-to-minor arithmetic. No reconciliation, provider integration or re-enablement is implemented.

Added Android tests exercise the three local refusals and a source-shape guard; they have not run
locally because Java/Android tooling is unavailable. Android CI, coordinated rollout and independent
review are required. R04 remains unapproved.

### Additional client-side payment entry-point containment

The app still had direct service entry points for collection initiation, collection-status polling
and escrow payout release, including an automatic release after job completion. If pointed at an old
server, those paths could bypass the newer server-side payment suspension; old status checks could
also mutate stale payment or lock state. The updated `FirebaseService` now refuses collection and
release locally, returns a local NEEDS_RECONCILIATION warning for collection-status requests without
calling the backend, and refuses refund-type dispute resolutions before contacting old servers.
Non-refund dispute operations are unchanged. This is an intentional loss of functionality and does
not verify that a named transaction exists or whether funds moved. Previous app versions, other
clients, deployed servers and in-flight calls remain unaffected; the server restrictions remain
necessary. No payment is re-enabled or historical record repaired.

Robolectric tests for the real service methods and a source-shape check were added, but Android tools
are unavailable locally and CI remains required. R04 is not independently approved.

### Local withdrawal cancellation requires a matching reservation

Inspection found that the local withdrawal table can also contain a server-cashout mirror without a
local RESERVE entry. The local cancellation code previously added a RELEASE for any owned PENDING
row, potentially creating a local credit without a reservation; this is a code-path finding, not
proof of a real-money incident. The proposed cancellation re-reads the withdrawal in the database
transaction and requires exactly one matching, positive, same-owner local reservation with the
expected ID and amount before changing status and writing RELEASE. Missing, mismatched, duplicate,
foreign-owner or already-released lifecycle entries return NeedsReconciliation without a write.

The bounded checked local-balance calculation also rejects orphaned, mismatched or duplicate
reservation/release pairs instead of adding orphan RELEASE rows to an available balance. This can
make inconsistent local wallets unavailable; it is not proof of complete history, provider outcome
or provenance, and it does not automatically repair prior records. The separate server cashout
remains disabled. Added Room/repository and pure-logic tests for these cases have not been run locally
(no Java/Android SDK); CI and independent review are required. No migration or reconciliation is
claimed, and R04 remains unapproved.

### PR #47 implementation test evidence

At implementation commit `8d3b3a6`, backend CI 45132418004 passed, including the expanded Firestore
handler emulator tests and rules tests. Android CI 45132418073 passed compilation, JVM unit tests,
lint/coverage and the release build, including the new local wallet and client-containment tests.
This evidence concerns the tested commit only. It does not establish provider settlement, safe
mixed-version rollout, reconciliation or independent R04 approval.

### Local cashout retry identity

The local cashout path previously reused a withdrawal based solely on the idempotency key, before
checking whether the retried amount or destination matched. It could report an earlier request as
recorded for a different request, including an invalid one. It now rejects changed amounts or
normalized destinations, refuses invalid retry inputs, and treats duplicate stored keys as
inconsistent history. Matching retries still return the same local row without a second reservation.
This is a local-record integrity check only: it does not authorize or prove provider disbursement and
does not resolve old server cashouts. Added Room tests need Android CI and independent review.

At commit `d174757`, Android CI 45134684785 and backend CI 45134684734 passed, including the
retry-identity tests, Android release build and Firestore emulators. This is not independent approval.

A subsequent local-wallet change checks the bounded ledger before returning an idempotent retry.
A PENDING or PROCESSING retry must have exactly one matching local RESERVE and no RELEASE; a
server-mirrored or inconsistent active row without that evidence is unavailable rather than
reported as a locally reserved request. Terminal retries retain their stored status, not a new
reservation. Added tests cover absent, mismatched and released reservations and terminal retries;
CI is needed. These checks do not verify ledger provenance, establish provider settlement or repair
historical records. Other inconsistencies remain possible, and local/server wallets are separate.

PR #47 commit `ce4f3b1` passed Android CI 45138354381 (including the active retry tests) and
backend CI 45138354254. This is implementation evidence, not independent review.

Follow-up: the active retry check now examines lifecycle entries across owners and requires the
same deterministic reserve row and single-entry lifecycle used by cancellation. More than one
active withdrawal in a wallet also fails closed before retry or creation. Tests cover a foreign
lifecycle entry, unexpected reserve ID and multiple active withdrawals. These conservative checks
can make historical or mirrored rows unavailable; they do not validate provenance or repair records.
The new tests require CI.

PR #47 merge head `80a9bc6` passed Android CI 45154619426 and backend CI 45154619648, including
Firestore emulators. PR #47 was merged as `3aebe60d`; this is not an independent R04 pass.

### Local cancellation and bounded ledger integrity

Cancellation previously verified the particular reserve but could add a RELEASE even when the
rest of that wallet's bounded ledger was already inconsistent, or the resulting balance overflowed.
The local transaction now checks the complete bounded wallet ledger before and after release, and
requires room for the extra entry within the 500-row bound. It still checks the globally linked
withdrawal lifecycle and preserves ownership, quarantine and PENDING-state gates. New tests cover
orphaned releases, post-release overflow, the 499/500 boundary and concurrent cancellation; Android
CI is required. Refusal makes some wallets unavailable until authoritative reconciliation and does
not prove ledger provenance, reconcile old data, enable payments or protect old clients.

### Payout reconciliation: remove dormant automatic settlement

The disabled payout sweep still contained an implementation that could infer missing provider
amount/currency, report settlement in an offline decision table and then execute a different status
rule and wallet credit. Those assumptions are unsafe for uncertain historical references. The
scheduled function is now inert independently of the outbound-payout switch: it performs no provider
query or Firestore read/write. The standalone triage helper no longer returns any settlement/credit
action; it checks exact reference, integer amount and UGX currency without defaulting missing values,
and even a matching terminal observation is flagged for authorized review. Its inputs are synthetic,
and it is not wired to a real provider or operational review workflow. No old records are changed.

Local TypeScript build and coverage passed 345/345 tests; the emulator test was expanded and requires
CI. This is containment and offline triage, not a reconciliation solution, evidence of settlement,
provider contract validation or independent R04 approval. Old deployments and callers are unaffected
until a coordinated deployment, which has not occurred. An authorized recovery design, immutable
audit, trustworthy evidence, concurrency controls and independent review remain required.

### Guard coverage: named literal Room SQL references

The schema guard now inspects literal Room `@Query` strings in scanned Kotlin files and flags named
legacy balance columns, except the exact existing profile setter. Its selftest covers projection,
WHERE, arithmetic update, triple-quoted SQL, commented queries and a second query in the setter's
file. This strengthens the earlier member-access heuristic but does not detect `SELECT *`, raw or
dynamic SQL, reflection, aliases or indirect use of hydrated entities. The existing setter remains
present and is not proof the legacy value mirrors the ledger. Normal guard and selftest pass locally;
CI and independent verification remain necessary. This is not proof of the legacy-field authorization
constraint and does not close VC-05/06.

PR #49 head `7bc2ed2` passed backend CI 45162566803 and Android CI 45162566827. The payout sweep
and triage changes remain unmerged and are not an operational reconciliation process.

### Worker-deducted fee rounding and split (draft only)

The owner selected recommended rounding and assigned an odd shilling to maintenance. We interpret
"recommended" as the draft's existing half-up rounding of the total 10% labour fee. The isolated
`worker-deducted-v1` calculation now divides that rounded total, assigning the extra shilling to
maintenance (UGX 105 labour → UGX 11 fee → UGX 5 commission + UGX 6 maintenance). Tests cover
boundaries, 10,000 labour amounts, materials exclusion and integer limits. Decision D-2026-11-19-3
records the interpretation. It is still not integrated or persisted and existing customer-surcharge
paths remain unchanged. This does not authorize payment or establish provider/legal suitability.

The owner did not identify a trusted historical source when asked. No records have been inspected
outside the repository, changed, reset or unquarantined. A safe recovery process cannot infer historical
balances from a user report or the limited server statement; it remains blocked on reliable evidence.

### Authorized reconciliation intake (investigation only)

An `openReconciliationCase` callable now creates an AWAITING_EVIDENCE investigation placeholder
for a wallet, collection, payout or refund. A verified admin claim and recent authentication are
required; a constrained UUID retry token, exact validated envelope, server-derived actor and server
timestamp are recorded transactionally. Concurrent identical retries by the same actor reuse one
case; changed payload or actor fails. Firestore rules allow admin reads but deny all client writes.
The callable does not verify subject existence, receive or certify evidence, contact a provider,
change any money record or touch device-local quarantine. A case is not approval or proof of funds.
The case subject ID can be sensitive, admin reads do not require fresh auth, and Admin SDK writers are
not constrained by client rules. Retention/privacy controls, evidence provenance, investigator UI,
authorized review and resolution, reliable audit controls, migration/unquarantine safeguards and
provider reconciliation remain unimplemented. No deployed behavior is claimed.

Local backend build and 348/348 coverage tests passed. Added handler emulator tests cover auth,
freshness, changed retries, concurrent creation and unchanged money; rules tests cover read/write
isolation. They require CI. R04 remains open and must be independently reviewed; these tests are not
real-provider or historical-wallet evidence.

### Evidence fingerprint intake (not evidence verification)

The draft adds an admin/fresh-auth callable for a SHA-256 fingerprint and a declared source category
under an AWAITING_EVIDENCE case. A transaction creates one immutable-to-clients record per UUID;
identical retries by the same actor are idempotent, and conflicting retries fail. The case and money
records are not changed, and no original document is uploaded, fetched or stored by this endpoint.
Firestore rules restrict reads to admins and deny all client writes. Backend tests exercise validation,
concurrent retries, missing cases, authorization and unchanged money; rules tests cover the nested
records. Local backend build/coverage passed 349/349. Emulator and rules tests need CI.

A hash and caller-declared source type do not establish authenticity, completeness, ownership or
settlement, and the system cannot independently reproduce the hash without the original document.
Hashes and case identifiers may themselves be sensitive. Retention, secure source custody, trusted
provenance, admin read auditing, malicious Admin SDK writes, authorized adjudication, transaction
reconciliation and local unquarantine remain unresolved. This records an assertion only and is not
an approved or complete recovery workflow. No real records were examined or modified.

### Investigation read freshness

The draft Firestore rules now require both the admin claim and recent authentication for direct case
and fingerprint reads, including list queries. The window matches the callable's five-minute age and
60-second future-skew bound. New rules tests cover anonymous, non-admin, missing, stale, malformed and
future authentication as well as fresh admin access and client write denial. Emulator CI is required.
This does not audit reads, constrain Admin SDK access or settle privacy, retention and evidence custody.

### Local job totals are not verified balances or payout evidence

The worker dashboard previously summed `job.grandTotal` for completed and in-progress jobs and
labeled those totals released earnings and pending escrow. The wallet sheet and navigation drawer
also presented local job totals/statuses as held or paid funds and claimed settlement to a registered
number. These Room fields do not establish provider settlement, verified balance, or worker net pay.
The affected dashboard and wallet surfaces now show amounts unavailable pending reconciliation; the
history sheet labels stored totals as not verified payments or earnings. Tests cover these surfaces,
with Android CI required. This is targeted display containment, not a complete audit of every payment
claim, a wallet recovery, a fee-policy integration or independent R04 approval. Old installed clients
remain unchanged until a coordinated release, which has not occurred.

### Legacy wallet migration interruption and reopen evidence

A new Room migration test injects a failure after the real 27→28 wallet conversion has rebuilt both
wallet tables and written recovery rows. It checks that Room rolls the upgrade back to v27 with the
original BLOB and REAL values and withdrawal status intact and without partial recovery tables. It
then performs the normal upgrade and reopens v34 twice, checking that originals and SQLite value types
remain in recovery, quarantine remains and no duplicate records appear. The existing all-entry-type
test now explicitly checks stored SQLite recovery types. Android CI is required; no local Android SDK
is available. These tests do not reconstruct values already overwritten by historical versions or
implement trusted evidence and authorized unquarantine. R04 remains unapproved.

### Wallet evidence could be deleted by profile replacement or logout

A new implementation review found that `INSERT OR REPLACE` on `user_profiles` deletes the old
profile row under SQLite, cascading into local wallet, quarantine and typed-recovery rows. Logout's
`clearAllUserData` also deleted all profile rows and therefore the same evidence. This is a source
code finding, not evidence that a real device lost records. The profile DAO now inserts or updates by
primary key transactionally without `REPLACE`, refuses unique-phone collisions, and skips deletion
of profiles with any local wallet/recovery activity during logout cache clearing. A local preflight
also refuses to start client account deletion when the current UID has local wallet history or the
check fails. Added tests cover profile changes, cross-profile unique conflicts, logout preservation,
quarantine gating and all four local evidence categories; Android CI is required.

**Limits:** retaining parent profiles also retains personal data on the device, including after logout;
privacy, secure storage and an authorized retention/deletion policy remain unresolved. The account
check is device-local and not atomic with remote deletion. Other devices, old clients, direct server
callers, races, app-data clearing/uninstall, privileged writers and earlier data loss are not protected.
Other tables' recovery data and global cache clearing require separate investigation. No recovery or
unquarantine is implemented, and R04 remains unapproved.

### Quote and dispute recovery parent cascades

Implementation review found that replacing or deleting jobs, providers, quotes or disputes could
cascade-delete typed quote/dispute recovery rows. DAO parent writes now use Room upsert instead of
SQLite REPLACE; cache clearing preserves recovery-bearing quotes/disputes and necessary job/provider
parents. Quote and dispute inserts reject existing recovery records and status updates cannot mutate
those records. Quote response checks the conditional update before notifying success. Migration tests
exercise parent re-caching, blocked updates and clearing while preserving REAL/BLOB originals. Android
CI is required. These measures retain personal/job data after logout, do not establish a retention
policy, and do not protect raw SQL, privileged callers, uninstall, older clients or earlier losses.
The DAO helper upserts remain callable internally and are not an authorization boundary. Account
 deletion preflight still checks only local wallet history, not these records, and is not a server-side
retention safeguard. No reconciliation or independent R04 approval is implied.

### Device-local deletion preflight extension

The client preflight now also blocks when *any* quote or dispute recovery row exists on the device.
Legacy ownership links may be incomplete, so this deliberately errs on the side of preserving evidence,
including evidence belonging to another account on a shared device. The user sees a request to contact
support. Tests cover empty and migrated quote-only/dispute-only databases and the ordering before purge;
Android CI is required. This replaces the wallet-only client preflight described above; it is still not
atomic with the purge and is not enforced by the server, old clients, other devices or uninstall. It may
block a legitimate deletion without providing an operational resolution path. A lawful retention and
privacy policy, server-wide safeguards and authoritative reconciliation remain unresolved; no data is
recovered and R04 is not approved.

### R04-only continuation: guarded quote/dispute writes and REAL conversion inventory

The ordinary quote/dispute insertion wrappers previously checked recovery before calling public DAO
upsert primitives, but those primitives themselves could overwrite the quarantined parent if called
directly. The primitives now use insert-if-absent plus conditional SQL updates which refuse rows with
recovery, including direct calls. Migration tests exercise the direct primitives, the wrappers and
ordinary non-quarantined updates; Android CI is required. This does not guard raw SQL, parent updates
or privileged code and does not implement a resolution workflow.

D-2026-11-20-15 now inventories the remaining v34 REAL fields by role, documents a proposed staged
conversion and its evidence requirements, and corrects the stale v33 and cascade descriptions. This
is a plan, not a conversion or a waiver of the single-representation condition. Legacy payment-facing
REAL values and authorized wallet reconciliation remain unresolved. R04 remains unapproved; the
independent verifier must assess the corrections and R05 remains closed.

### Wallet recovery marker and DAO preservation

R04 implementation inspection found that local wallet gates checked the quarantine marker alone:
if typed recovery rows existed without the marker, the local balance, withdrawal statement and
cashout/cancellation paths could treat the wallet as usable. This is a defensive inconsistent-state
case, not a claim that a production marker was lost. The local gates now check for either marker or
recovery rows. Wallet withdrawal transition queries likewise refuse both states, and DAO cache-clear
queries retain the complete ledger and withdrawal history for affected workers. Added Room tests
exercise a marker-only wallet and recovery-without-marker, both DAO transition variants, history
preservation and unaffected workers. Android CI is required. Direct SQL, old clients, uninstall,
other devices and server-side operations are not protected, and retaining history has privacy and
retention implications. No data was reconciled or unquarantined; trusted historical evidence and an
authorized resolution process remain needed. R04 remains unapproved pending independent review.

### Bounded wallet recovery reads

The wallet recovery DAO previously returned at most 500 original records without telling callers
whether more existed. Although it currently has no production reconciliation consumer, a future
consumer could mistake the truncated list for complete evidence. Its complete-read wrapper now counts
and reads in one Room transaction, rejects more than 500 records or a count mismatch, and exposes its
bounded primitive as explicitly a first page. Tests cover the 500/501 boundary and per-worker isolation;
Android CI is required. The limit deliberately makes larger cases unavailable rather than truncating
them. It does not reconstruct history, authenticate evidence, authorize a correction, or prove that
an empty recovery table means no historical data was lost. A separately designed scalable, authorized
reconciliation workflow remains open. R04 has not been independently approved.

### Exported-version migration entry coverage and formatting edge

An R04 test now creates representative databases from each exported legacy schema v27 through v33,
opens them through the complete remaining production migration chain and checks parent relationships,
wallet quarantine, quote/dispute typed recovery and foreign-key integrity. It covers representative
REAL and BLOB originals, not every possible record or earlier unexported version. Android CI is
required. This adds migration evidence without fabricating already lost amounts or claiming a real
device was examined.

`Money.format` previously applied `abs` to the full `Long`, which overflows on `Long.MIN_VALUE`.
It now takes the absolute value only after dividing into whole and fractional units, with tests for
both Long extremes. This is a display correction, not authorization or settlement evidence. The
remaining REAL fields and authorized recovery remain open, and R04 still requires independent review.

### Quote and dispute conversion interruption tests

R04 implementation adds failure injection immediately after the real v30→31 quote conversion and
v32→33 dispute conversion. The test checks that an aborted upgrade restores the original database
version, BLOB/REAL values, statuses and absence of a partially-created recovery table. It then retries
the full chain and reopens twice, checking preserved typed originals, quarantine/null placeholders,
record counts and foreign keys. Android CI is required. These are transactional failure tests, not
power-loss/device testing, proof about every legacy value, an authorized reconciliation process or
independent R04 approval. Previously coerced originals remain unrecoverable locally.

### Fail closed on unusable stored quote amounts

A representable legacy quote total can be zero or negative and remain PENDING after migration; exact
conversion alone does not make it a valid price. The local acceptance path now rejects non-positive,
out-of-range or non-round-trippable totals and non-positive/non-finite rate or hours, without changing
or recomputing the historical values. The conditional status update also binds the amount, rate and
hours observed during validation so a concurrent change cannot be accepted on stale values. The quote
sheet labels unusable amounts for review and disables accept. Rejection remains available at the
repository boundary. Unit, migration, conditional-write and Compose tests require Android CI.

This check does not prove a quote is agreed, that its rate times hours matches its historical total,
that the user saw the latest version, or that a payment occurred. Other DAO primitives, old clients,
raw SQL and server writers are not authorization boundaries. The REAL fields and the separate
historical reconciliation problem remain unresolved. No R04 approval or R05 advancement is implied.

### Legacy dispute amounts that are exact but not usable

A representable negative legacy dispute resolution could survive conversion as a negative INTEGER,
be silently hidden in the local resolution display and be mirrored to Firestore. Exact conversion is
not proof that such an amount is a valid refund. The local conversion boundary now rejects negative
inputs before rounding and refuses to mirror negative or unsafe amounts. The dispute sheet labels an
invalid amount as needing review. DAO status/update and cache-clear predicates preserve the affected
row and its job parent, including null, negative, out-of-range and amounts that do not round-trip
through the existing Double boundary; the device-local deletion preflight also conservatively sees
such rows. New migration, DAO, unit and Compose tests require Android CI.

These changes preserve the stored integer; they do not reconstruct its source or determine a refund.
The SQL round-trip check is a targeted guard, not a proof of all money representations. Local data
retention after logout and shared-device deletion blocking have privacy/availability implications;
raw SQL, old clients, uninstall, other devices and server deletion remain outside these safeguards.
REAL-field conversion, authoritative reconciliation and independent R04 review remain open.

### Additional VC-06 wildcard-query guard

The heuristic money guard now inventories the six existing literal Room wildcard queries on
`user_profiles` and `service_providers` and rejects new simple `SELECT *` or qualified-wildcard
projections on those tables, including duplicate uses of an existing exception. Its selftest covers
qualified and mixed projections, exact exceptions, comments and `COUNT(*)`. This does not remove or
approve the existing whole-entity reads and is not a SQL parser: complex projections, nested queries,
CTEs, raw/dynamic SQL and indirect flows can evade it. Local selftest and normal check passed; CI is
required. R04 remains unapproved; the guard does not establish a single representation or replace
independent review of data flow.

### Bind local quote acceptance to the displayed terms

The earlier conditional update protected the repository's read from a later database change, but it
still loaded that read after the customer's tap; a changed quote could therefore be accepted even
though the user had seen older terms. The local quote sheet now renders an immutable snapshot,
shows minor-unit totals without rounding them to whole UGX, and passes the selected snapshot to the
repository. Acceptance fails when it is missing or differs from the current row; the conditional SQL
also compares the selected quote's job, worker, name, amount, rate, hours, notes and submission time
before changing status. The sheet reports that changed terms need review. Tests cover stale fields,
missing snapshots, SQL comparisons and exact display; Android CI is required.

This is a local stale-data safeguard, not proof that a user read or agreed to every term, not a
server-side quote revision protocol, and not a payment or settlement guarantee. Other clients, old
versions and privileged DAO/raw writes are not covered. It neither converts remaining REAL columns
nor implements wallet reconciliation; R04 remains unapproved pending an independent verifier.

### Quote submission message precision (implementation, not approval)

The local submission chat message used whole-UGX formatting for both the rounded integer quote total
and the REAL rate. For example, a stored 113-minor-unit total and rate 1.125 were presented as UGX 1
and UGX 1/hour. New submission messages now format the actual stored total with `Money.formatUgx`
and show the same decimal representation of the rate as the quote sheet. The local acceptance message
also no longer claims that the worker was assigned: that path updates quote status but does not update
job assignment. Regression tests cover fractional amounts and the unassigned job. Existing messages are
not rewritten, and neither message is proof of server-side agreement, assignment or payment. Android CI
and independent R04 verification remain necessary; the REAL rate and reconciliation blockers remain open.

### Quote preview, identifier and export precision (implementation, not approval)

Four defects found by reading the quote and export write paths, each a case where a displayed or
exported number could differ from the one stored:

1. **The quote sheet preview truncated.** `QuoteProposalValidators.formatUgxTotal` called
   `total.toLong()` on the rate×hours product. 1.125 UGX/h × 1 h previewed as **UGX 1**, while
   `submitQuoteInternal` stored 113 minor units and announced **UGX 1.13**. The preview now converts
   with `Money.toMinorUnits` — the same half-away-from-zero rule as the storage path and migration
   27→28 — and formats from minor units. `previewMinor` returns null where the pair is not
   representable, and in that case the sheet shows `UGX —`, states that the total cannot be stored,
   and disables Submit instead of showing a plausible number. Tests compare the preview against the
   stored conversion over 7 rates × 6 hour values.
2. **The quote id was a millisecond timestamp.** `quote_${System.currentTimeMillis()}` collided for
   two submissions in the same millisecond, and `JobQuoteDao.insertQuote` resolves a duplicate id by
   `UPDATE` — so the second quote silently replaced the first and the job owner saw one. The quote id
   and the notification id are now UUID-based, as withdrawal ids already were; the chat row id keeps
   its millisecond prefix and gains a UUID suffix, because `chat_messages` is read `ORDER BY id ASC`
   and a pure UUID would reorder the transcript. A new test submits two quotes back to back, asserts
   both survive with their own amounts, and asserts the message id stays time-ordered.
3. **Provider rates and shares were rendered differently across surfaces.** `SearchModal` used
   `hourlyRate.toInt()` (1,299.9 → `1299/hr`, no currency), `ShareHelper.shareJob` rendered
   `$$budget` (a dollar sign on a shilling amount, with the raw Double), the recurring-proposal
   message interpolated a raw Double, and `QuickRequestDrawer`'s review step echoed the typed string
   (`UGX 12.`) rather than the amount. All now go through `CurrencyRegion.format`, or through
   `Money.legacyMajorUnitsText`, which renders a legacy REAL exactly as stored and refuses NaN/±Inf.
   `submitRecurringProposal` now refuses a rate `Money.toMinorUnits` rejects and returns `false`
   instead of writing an unrepresentable value into `recurringNegotiatedRate`.
4. **The local catalogue export overstated itself.** The `DataBackupDialog` described two tables
   (providers, jobs) as the user's *full on-device database* and cited GDPR Art. 20. It is not the
   subject-access export (that is server-built, via `exportMyData`) and it omits chat, wallet,
   withdrawals, quotes, disputes and every recovery/quarantine table. The caption now says what the
   file contains. Money fields are exported as `budgetLegacyReal`/`hourlyRateLegacyReal` **strings**
   (`Money.legacyMajorUnitsText`) so no consumer reads them as settled amounts, and a seeded
   placeholder MoMo number is emitted as JSON null rather than as a phone number.

**Still open, unchanged:** VC-05 (fourteen REAL money columns plus two `walletBalanceDisplay`
columns), VC-06 (the guard remains a lexical heuristic), VC-07, and VC-08 (no authoritative
historical evidence or authorized reconciliation). No input to the real ledger, no server call and
no quarantine state changed in this round; the legacy REAL columns remain REAL. Android compile and
unit tests were not run locally — there is no JDK or Android SDK in this environment — so the
evidence for these changes is a CI run on the branch, not a local test run. R04 is not approved;
R05 remains closed.

## 10. Independent re-verification against `4afb8f2` — 2026-11-24 — NOT APPROVED

**Verifier:** independent verification pass, separate from the implementation agent that produced PR #54.
**Target:** `main` at `4afb8f2` ("Merge pull request #54"), which merged all eight R04 correction commits
(`28ff355` … `38e546e`). Working tree independently confirmed byte-identical to that commit before testing.
**Instruction file:** `reviewers/DATA_REVIEWER.md` — **retained** (Phase 5: R04 has not passed).

### Method

Every condition was re-derived from the code and committed artefacts, not from the implementation's
statements or from this report's earlier sections. Where an implementation claim was checkable against the
schema or source, it was checked mechanically.

### Conditions, re-tested

| # | Condition | Verdict this round | Evidence |
|---|---|---|---|
| 1 | Schema exported | **PASS** | `AppDatabase.kt:36` → `exportSchema = true`; `app/schemas/.../` holds eight schemas, v27–v34, contiguous |
| 2 | Every retained migration tested | **PASS** | 23 hops expected (11→34) and 23 defined, none missing. `DatabaseMigrationChainTest` asserts the exact ordered pair list `(11 until 34)` and upgrades a real v11 file through production `AppDatabase` |
| 3 | No data-loss migration | **PASS** | 11 `DROP TABLE` sites: 10 are table rebuilds that recreate and `INSERT INTO … SELECT`; the eleventh drops `neighborhood_posts` in `MIGRATION_16_17`, a removed feature (`COMM-002`) with no surviving entity. Three `*_amount_recovery` tables preserve original values and their SQLite type |
| 4 | Atomic and idempotent cashout | **PASS** | `requestWorkerCashoutInternal` runs inside `db.withTransaction`; idempotency key validated (`ReuseExisting` / `IdempotencyConflict` / duplicate-key ambiguity rejected); 51 tests in `WorkerCashoutSecurityTest` |
| 5 | No default PIN in schema | **PASS** | `Entities.kt:286` → `var doorstepPin: String = ""`; the literal `"4829"` survives only in a comment and in `MIGRATION_28_29`, which blanks existing rows |
| 6 | **A documented single representation for money/time** | **FAIL** | See below |

### Condition 6 — why it still fails

The documentation half of this condition has been **substantially corrected** since the last round, and that
correction is real. `Money.kt` no longer claims one representation. It now enumerates the two, and
`DECISIONS.md` `D-2026-11-20-15` records the limitation, the migration plan and the guard's scope. The
previous failure mode — a doc asserting one representation over a schema with two — is **gone**.

What remains is the storage half. Measured on `34.json`:

- **14 REAL money columns**, exactly the set the docs list: `job_posts` × 12 (`budget`, `materialsCost`,
  `safetyFee`, `laborRate`, `laborTotal`, `materialsSubtotal`, `platformFee`, `grandTotal`,
  `emergencyAddonAmount`, `materialAdvanceAmount`, `calloutFee`, `recurringNegotiatedRate`),
  `job_quotes.proposedRate`, `service_providers.hourlyRate`.
- **2 REAL balances**: `service_providers.walletBalanceDisplay`, `user_profiles.walletBalanceDisplay`
  (both default `185.0`; a DAO setter exists — both facts verified in source).
- **4 INTEGER minor-unit columns**: `wallet_ledger.amountMinor`, `wallet_withdrawals.amountMinor`,
  `job_quotes.totalQuoteMinor`, `disputes.resolutionAmountMinor`.

The condition asks for a *single* representation. The project now honestly documents that it has **two**, and
the second one is not inert: `FirebaseService.kt:905` sends `job.grandTotal` to Firestore, and
`functions/src/momoCollection.ts` reads `grandTotal`/`materialsSubtotal` for payment validation. The
decision record states this plainly rather than claiming those fields are display-only.

Honest documentation of a dual representation satisfies the *documentation* requirement but not the
condition, which requires **one** representation. Choosing to fully convert was explicitly deferred, not
performed: `D-2026-11-20-15` describes `MIGRATION_30_31` as conversion work still outstanding.

A second, sharper instance sits on the quote path. `SkillsExchangeRepository.kt:1359` computes
`Money.toMinorUnits(proposedRate * proposedHours)` and stores the result as `totalQuoteMinor` INTEGER, while
`job_quotes.proposedRate` REAL NOT NULL and `proposedHours` REAL NOT NULL remain in the same row. The
rounding rule is applied once to produce one column, but the two columns it is derived from stay binary
floating point.

### Findings re-check

| Finding | Severity | Verdict |
|---|---|---|
| R04-P2-04 money is `Double`, no minor-unit representation | MEDIUM | **NOT CLOSED** — 14 money columns + 2 balances remain REAL; ledger/withdrawals/quote-totals/dispute-resolutions converted |

### Tests executed by this verifier

- Committed schema inventory and affinity audit over all eight exported schemas (mechanical, count = 14 / 2 / 4 above).
- Migration registry completeness: expected vs defined hop sets (23 / 23).
- Static review of all 11 `DROP TABLE` sites for recreate-and-copy.
- Static review of the cashout transaction and idempotency branches.
- `scripts/check_money_representation.mjs` and `--selftest`: both pass. Confirmed the guard's own limits — it
  contains **zero** references to `JobMoney.split`/`splitProbe`, so it does **not** enforce provenance, and it
  states it misses complex/raw/dynamic SQL and cascades. Green on this guard is therefore not evidence for
  condition 6.
- Android CI on the merge commit `45376523713`: **failed first, passed on rerun**. The failure was 8 Robolectric
  suites reporting `Failed to fetch maven artifact org.robolectric:android-all-instrumented:14-…`, the same
  pre-existing artifact-download flake documented in §CI evidence; `CI 45376523483` passed on the first attempt.
  After the rerun, `main` at `4afb8f2` is green overall. This is recorded because it is a real weakness in the
  evidence chain: the JVM suite's green depends on Maven Central at run time.

### Corrections required before R04 can pass

1. **VC-05 (blocks).** Either convert the 14 REAL money columns and 2 mirror columns to minor units in a
   migration with round-trip-or-quarantine semantics as described in `D-2026-11-20-15`, **or** obtain an
   explicit owner decision that a dual representation is accepted permanently — in which case this condition
   cannot be reported as PASS and the register must record a documented exception rather than a green gate.
2. **VC-08 (blocks).** Authorized recovery policy for unrepresentable v27 wallet amounts. No unquarantine path
   exists; server `getWallet` returns ≤50 entries plus an aggregate that does not map to device rows. This needs
   an owner decision before any financial behaviour changes.
3. **VC-07 (does not block).** Chain-test/story text still describes 11→28 in places while the chain covers
   11→34, and `app/schemas` starting at 27 is not explained in the schema README.

### Required evidence that was not produced

- No independent re-verification had been performed on `4afb8f2` before this section. The register's R04 row
  and totals were unchanged since `2026-11-20`.
- The Android unit suite has never been executed locally in this environment (no JDK/SDK); every Android claim
  in this section rests on a CI run id, cited above.

### Verdict

**PARTIALLY VERIFIED — NOT APPROVED.** Five of six conditions pass and were re-tested. Condition 6 fails on
storage, while its documentation half has genuinely improved. R04-P2-04 remains open. `reviewers/DATA_REVIEWER.md`
is **retained**. **R05 is not opened.** The sequence stops here, per Phase 5, until VC-05 and VC-08 are resolved
and this reviewer is independently verified again.

### 10.1 Follow-up check on the non-blocking items — 2026-11-24

Two of the three non-blocking correction items turned out to be **already resolved in code**, and the record
was what was wrong. Verified directly:

- **VC-07 — CLOSED, already fixed in code.** `DatabaseMigrationChainTest` asserts the exact ordered pair list
  `(11 until 34)`, and `app/schemas/com.example.data.db.AppDatabase/README.md` explains that `exportSchema`
  was off for v11–26, that a JSON for those versions cannot be reconstructed retroactively, and that they are
  covered by execution via the v11 baseline file. The "11→28" wording survived only in this report, in
  `VERIFICATION_EXECUTION_STATE.md` and in the handoff brief. Corrected here; no code change was needed.
- **VC-06 — partly closed.** §8's specific criticism was that a synthetic unclassified **TEXT** `grandTotal`
  went undetected. The guard now has that exact regression test (`check_money_representation.mjs:272`) and
  `--selftest` passes, so that evasion is closed. The guard remains a **lexical heuristic** and still has no
  `JobMoney.splitProbe` provenance check; a green run is not evidence for condition 6.

**VC-05 and VC-08 are unchanged and cannot be closed by the verifier.** Condition 6 requires one
representation; the conversion is not a documentation task.

### 10.2 Scope of the remaining work, measured

Converting the 14 REAL money fields to minor units is not a local edit. Reference counts on `main` at
`4afb8f2`:

| Field group | Kotlin references | `functions/src` references |
|---|---|---|
| `budget` | 78 | 19 |
| `proposedRate` | 52 | 0 |
| `grandTotal` | 35 | 20 |
| `materialsSubtotal` | 32 | 26 |
| `laborTotal` | 30 | 25 |
| `laborRate` / `materialsCost` / `safetyFee` | ~31 / 30 / 30 | 0 |
| `hourlyRate` | 29 | 0 |
| `platformFee` | 25 | 16 |
| `walletBalanceDisplay` | 12 | 0 |
| others (`emergencyAddonAmount`, `materialAdvanceAmount`, `calloutFee`, `recurringNegotiatedRate`) | 4–8 each | 0–1 |

Roughly **500 reference sites** across an Android client and a TypeScript backend, plus a migration over live
money data and a Firestore contract change (`FirebaseService.kt:905` sends `job.grandTotal`;
`momoCollection.ts` validates and uses it). Doing this as a verifier would also violate the programme's own
rule that a verifier does not implement what it verifies.

Beyond code volume, it needs two owner decisions:

1. **VC-05 policy** — do a real conversion, or record a permanent accepted exception. Only the first can make
   condition 6 pass.
2. **VC-08 policy** — see below.

### 10.3 VC-08 blocks any automated money migration anyway

`wallet_quarantine` and `wallet_amount_recovery` have **no unquarantine path**: verified by grep, no
`unquarantine`/`reconcileWallet`/`clearRecovery` call exists anywhere in `app/src/main`. Any worker with a
quarantined v27 amount is therefore blocked from cashout **permanently**, with no supported way to clear it.
Whether to keep that (fail-closed forever), or to add an authorised reconciliation path, is a **financial
policy decision for the owner**, not an implementation detail. `VERIFICATION_EXECUTION_STATE.md` already
records the standing rule: "Await the user's policy decision before changing financial outcomes."

### 10.4 VC-05 documentation path implemented; R04 gate remains unresolved

VC-05 allowed either a full conversion or a narrower, accurate description of the dual representation,
plus a `DECISIONS.md` record. The implementation on `4afb8f2` completed the documentation-narrowing path:

| VC-05 clause | Implementation evidence on `4afb8f2` | Evidence |
|---|---|---|
| Rename display mirrors | **DONE** | Both are `walletBalanceDisplay`; the guard's `DISPLAY_MIRRORS` list covers the historical v29 `walletBalance` names and the v30 rename |
| Document legacy REAL fields | **DONE** | All **16** money-shaped REAL columns appear in `Money.kt`, `DECISIONS.md` or both — cross-checked mechanically, zero undocumented |
| Add the `DECISIONS.md` record | **DONE** | `D-2026-11-20-15` |

This confirms implementation of the documentation-narrowing path, **not closure of R04 condition 6**. Condition 6
requires a **single** representation, while the documented schema still contains both REAL and INTEGER
money representations. No owner decision amending that condition or accepting an exception is recorded.
Therefore VC-05 remains unresolved for R04 approval; the earlier "complete as worded" label is not a gate
verdict. The conflict must be resolved by the owner, not assumed by an agent:

- **Option A — enforce singularity.** Keep condition 6; a coordinated conversion is required, with the
  migration, recovery semantics, Firestore/provider contract changes and independent review. R04 stays open.
  The measured conversion scope is roughly 500 reference sites (§10.2).
- **Option B — amend the criterion.** Explicitly revise condition 6 to accept a documented and guarded dual
  representation, update the reviewer/register wording, then re-verify against that amended criterion. No
  such decision or amendment is recorded, so no exception or pass can currently be claimed.

**What the 4afb8f2 verifier confirmed:** the narrowed documentation was accurate, not merely present. Every
REAL money column was enumerated; the record states that these values reach payment decisions rather than
calling them display-only; the guard's limits were stated; and the two mirrors' defaults and DAO setter were
documented. This verifies the documentation facts, not end-to-end money flow correctness or condition 6.

The same verification found `hasUnresolvedWalletRecovery` gates cashout request, cashout cancel and the local
mirror of server withdrawals, but **no authorized clearing path** exists in `app/src/main`. Quarantine is
fail-closed; whether to retain it permanently or add an authorized reconciliation path is a financial policy
decision. The server wallet history is not a complete transaction-level mapping of legacy local rows, so do
not clear quarantine or enable affected payouts without trusted historical evidence and an explicit policy.

## 11. Focused current-source review — schema v35 — 2026-11-24

This is a targeted source-and-schema inspection, not a complete independent R04 re-verification or a gate
approval. No Android/Gradle tests were executed in this pass.

### 11.1 v34 → v35 schema delta

Parsed the exported v34 and v35 JSON. Both contain 22 entities; the only schema delta is nullable
`job_posts.latitude` and `job_posts.longitude`. `MIGRATION_34_35` adds those two columns without a default
or backfill, and the new migration test seeds a v34 job and asserts both values remain NULL after opening
at v35. The chain assertion now covers exactly one migration for every consecutive version 11→35. This
supports the location-migration claim only; it does not verify monetary representation or payment flows.

The v35 money inventory remains mixed:

| Affinity | Current money-shaped fields |
|---|---|
| **REAL (16)** | `job_posts.budget`, `materialsCost`, `safetyFee`, `laborRate`, `laborTotal`, `materialsSubtotal`, `platformFee`, `grandTotal`, `emergencyAddonAmount`, `materialAdvanceAmount`, `calloutFee`, `recurringNegotiatedRate`; `job_quotes.proposedRate`; `service_providers.hourlyRate`, `walletBalanceDisplay`; `user_profiles.walletBalanceDisplay` |
| **INTEGER (4)** | `wallet_ledger.amountMinor`, `wallet_withdrawals.amountMinor`, `job_quotes.totalQuoteMinor`, `disputes.resolutionAmountMinor` |

No 34→35 money conversion exists. Accordingly, condition 6's single-representation requirement remains unmet; documentation and passing lexical guards do not amend it.

### 11.2 Representative money-flow evidence

`JobPostEntity` still types the pricing fields as `Double`; `JobPostDao.applyAcceptedQuotePrice` writes
`grandTotal`, `budget`, `laborTotal`, `materialsSubtotal`, `platformFee`, `laborRate` and `laborHours` as
`Double` values. `FirebaseService` sends `job.grandTotal` to Firestore, and `functions/src/momoCollection.ts`
validates the stored `grandTotal` against the expected charge and rejects a non-zero stored `platformFee`.
`job_quotes.proposedRate` is also REAL and participates in quote pricing before `totalQuoteMinor` is stored.
These are payment/pricing inputs, not merely display mirrors; a single-representation claim cannot be based
on the ledger's INTEGER fields alone.

### 11.3 VC-08: retention is fail-closed, not recovery

Current `WalletRecoveryDao.hasUnresolvedWalletRecovery` treats either a quarantine marker or any recovery
record as unresolved. Local cashout request and cancellation return `NeedsReconciliation`; local available
balance returns null; the local withdrawal statement reports reconciliation-needed. `UserProfileDao.clearAll`
excludes profiles with wallet ledger, withdrawal, quarantine or recovery rows, and `clearAllUserData` calls
that guarded deletion rather than clearing those wallet tables. Recovery history is explicitly bounded and
fails closed above 500 rows. These measures protect evidence and block affected local wallets; they do not
reconcile transactions or authorize unquarantine.

A broad source search found no wallet unquarantine, recovery-clear, or wallet-reconciliation implementation
under `app/src/main`. The server wallet aggregate is documented separately and is not a complete
transaction-level map of the legacy local rows. VC-08 therefore remains open: no complete authoritative
reconciliation and no authorized recovery/unquarantine path were evidenced. The existing tests assert the
fail-closed and retention behavior, but source presence is not a test run or proof of historical recoverability.

### 11.4 Documentation drift observed

Two current statements need careful scoping before they are reused as evidence:

- `DatabaseMigrationChainTest` says “v34 stores money as minor units.” The wallet-ledger amount, quote
  total and dispute-resolution columns exercised by that test are INTEGER minor units, but the v34 schema
  as a whole also has the 16 REAL fields listed above. The comment must not be read as a schema-wide claim.
- D-2026-11-20-15 says the two `walletBalanceDisplay` fields “default to 185.0” in current v35. Both
  current entity constructor defaults are `0.0`; the exported table columns are REAL/NOT NULL and do not
  encode a Kotlin constructor default as a SQL default. Migration 29→30 preserves existing stored values,
  so this observation does **not** establish that old persisted rows became zero or that their historical
  values were 185.0. No wallet values were read or changed in this pass. Preserve the historical rationale,
  but correct the current-source wording before relying on it.

The Room schema-export selftest (12 cases) and normal v35 check, money-representation check and its selftest,
and migration-safety check all passed. These are static checks. Local Android tests remain unavailable because
Java is not installed and `ANDROID_HOME` is unset. No financial behavior, wallet values, quarantine behavior,
or deployment state was changed in this review.

**Status when this focused review was written:** VC-05 and VC-08 remained unresolved; condition 6 remained unmet; R04 was **PARTIALLY VERIFIED — NOT APPROVED**; R05 remained closed. The owner has since made an explicit policy selection, recorded below.

## 12. Owner policy authorization — conversion selected; wallet quarantine retained — 2026-11-24

The owner selected full conversion of the 16 Room v35 money-shaped REAL fields to the existing integer
minor-unit representation and kept condition 6 unchanged. Values must convert exactly; incompatible
legacy SQLite values must retain their original storage type/value in typed recovery and remain
unavailable for money-sensitive operations. Silent rounding, clamping, zero substitution, and
historical repricing are not authorized.

Existing wallet quarantine/recovery records must remain intact. No balances are to be adjusted and no
wallet is to be unquarantined or enabled for cashout by this work. Resolution would require trusted
transaction-level evidence and authorized review; the partial server wallet statement is insufficient
by itself. Collection, payout, refund and cashout paths remain gated while the Android/Firestore
contract and migrations are changed and verified.

This owner authorization supersedes the earlier conservative interpretation of “do the recommended”
as a no-change deferral. It is **not** implementation evidence, does not amend condition 6, and does
not approve R04. The v35 schema still contains 16 REAL and four INTEGER money-shaped fields; migration
35→36 and complete Android/Firestore field conversion, rollback/migration tests, CI, and independent
re-verification are still required. R05 remains closed.

## 13. Implementation checkpoint — exact-only money conversion — 2026-11-24

This section records implementation and CI evidence added after the independent review. It is not an
independent R04 re-verification or approval; condition 6 remains open pending independent evidence
review against the original requirements.

### Source delta recorded

- `AppDatabase` now declares version 36 and registers `MoneySchemaMigration.MIGRATION_35_36`.
  `MoneySchemaMigration` rebuilds the four tables whose money columns change, snapshots/restores their
  v35 foreign-key descendants, exact-converts the 16 legacy REAL money columns, leaves unrepresentable
  targets NULL, and records original SQLite storage class/value in `money_amount_recovery`. An
  unrepresentable quote rate is marked `AMOUNT_REVIEW_REQUIRED`.
- Entity properties and primary DAO writers/readers have been renamed to nullable `Long` minor units.
  Source updates add recovery-aware quote/job/provider/profile upsert protections and SQL-side null/recovery
  guards on job money writes. Remote major-unit quote/pricing contracts convert at explicit edges with exact
  round-trip validation. The client and quote callable share the quote constraints: an hourly rate must be
  exactly representable in minor units and rate × hours must be a positive whole-UGX total; previews and
  legacy Room paths reject fractional totals, and readback marks mismatched terms for review. These are
  implementation and test results; a complete independent writer/reader/server-contract audit remains
  outstanding for R04 condition 6.
- Emergency add-on and material-advance request inputs now reject non-exact minor-unit values instead
  of first rounding to whole shillings. Decision/status writes preserve the requested amount and reason.
  Material-advance responses carry minor units; malformed or ambiguous server responses are
  `Unconfirmed` rather than fabricated zero or assumed failure.
- A v35→v36 chain test was added for representative exact/unrepresentable money values, typed recovery,
  quote review state, preservation of the listed dependent rows, foreign-key integrity, and existing
  wallet quarantine. Other quote/UI fixture assertions were moved to minor units.

### Build, schema and migration evidence now available

- `app/schemas/com.example.data.db.AppDatabase/36.json` is tracked. `check_room_schema_export.mjs`
  confirms Room schema export is enabled, the declared v36 file exists and is tracked, and the live
  version documentation agrees. The migration-chain test opens v11→v36 and separately exercises the
  direct v35→v36 conversion.
- At PR HEAD `3b17a0b2d46c3f5abbd12cd9b275bec7d71edacd`, Android build run **50374427579** passed
  Kotlin compilation, debug assembly, JVM unit tests, lint, JaCoCo coverage, and release R8 assembly.
  The executed `DatabaseMigrationChainTest` includes the v35→v36 exact-conversion case: exact minor-unit
  values, typed recovery for unrepresentable REAL/TEXT data, quote review state, dependent-row and
  foreign-key preservation, and retained wallet quarantine.
- CI run **50374427491** on the same HEAD passed backend build/unit/handler tests, Firestore rules,
  Auth and SOS emulator tests, documentation checks, supply-chain checks, and secret scanning. An
  earlier documentation failure found a duplicate decision ID; the money authorization heading and
  references were disambiguated as D-2026-11-24-79, and the current documentation job passes.

Local Gradle remains unavailable because this workspace has no Java installation; the Android CI run
provides the compile and test execution evidence above. These automated results establish that the
tracked schema, migration tests, and dependent builds pass, but they do not replace an independent
review of every money writer, reader, DAO query, remote contract, and end-to-end flow. The static
money-representation check is explicitly heuristic, not a proof of condition 6.

Wallet quarantine remains fail-closed; no wallet balance, cashout authority, or quarantine record was
cleared or enabled. No rounding, clamping, zero substitution, or historical repricing was authorized.
The separate time representation was not changed. **R04 remains PARTIALLY VERIFIED — NOT APPROVED;
condition 6 remains open pending independent re-verification. R05 remains closed.**
