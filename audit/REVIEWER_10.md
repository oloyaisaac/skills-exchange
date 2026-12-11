# REVIEWER 10 — Quotes and Bidding

**Status:** INVESTIGATION COMPLETE → REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `f2a18ca`
**Scope:** quote submission, quote comparison, acceptance/decline, price binding between an accepted quote and the job, job assignment, and quote-to-money coupling.

---

## 1. Files examined

| Path | Why |
|---|---|
| `app/src/main/java/com/example/data/db/Entities.kt:570-605` | `JobQuoteEntity`, `QuoteAmountRecoveryEntity` |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:1301-1400` | `submitQuote` / `submitQuoteInternal` |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:1405-1520` | `respondToQuote` / `respondToQuoteInternal` — the accept boundary |
| `app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt:999-1018` | `hireProviderForJob` |
| `app/src/main/java/com/example/data/db/Daos.kt:72-80, 106-107` | `getJobsVisibleTo`, `assignProvider` |
| `app/src/main/java/com/example/util/QuoteMoney.kt` | amount representability |
| `app/src/main/java/com/example/ui/screens/MainScreen.kt:780-800` | accept wiring |
| `app/src/main/java/com/example/ui/components/QuoteComparisonSheet.kt` | displayed terms snapshot |
| `app/src/main/java/com/example/ui/components/EscrowAndProofSheet.kt:125-130` | what amount the payment sheet charges |
| `app/src/test/java/com/example/data/QuoteAuthorizationSecurityTest.kt` | 8 acceptance tests |

---

## 2. What is actually implemented

### 2.1 Quote submission validates nine distinct preconditions

`submitQuoteInternal` (`:1312-1400`) refuses to persist unless: the uid is authoritative; the rate
is finite, positive and non-NaN; the hours are finite, positive and non-NaN; the job exists; the job
status is in `QUOTABLE_JOB_STATES`; the job has an owner and the caller is not that owner
(`SelfQuoteForbidden`); no pending duplicate exists for this worker+job; and the total is exactly
representable in minor units, refusing otherwise. Only then is the row written.

**Status: Implemented and verified by inspection.**

### 2.2 Acceptance is a genuine compare-and-swap against the displayed terms

This is the strongest money-safety code in the client. `respondToQuoteInternal` (`:1410-1500`):

1. resolves the authoritative actor and returns `NotAuthenticated` otherwise;
2. loads the job and **refuses unless `job.postedByUid == uid`** (`:1426-1428`);
3. refuses a quote whose `jobId` differs from the request;
4. refuses a non-`PENDING` quote (`QuoteAlreadyTerminal`);
5. refuses jobs in `CANCELLED`/`COMPLETED`/`EXPIRED`/`PAYMENT_RELEASED`;
6. refuses acceptance when `QuoteMoney.isUsable(...)` is false (`QuoteAmountNeedsReview`);
7. **refuses acceptance when the displayed `QuoteApproval` snapshot differs from the stored row**
   (`QuoteChanged`) — explicitly *"accept only the terms the user actually selected, not a newer row
   fetched after the tap"*;
8. performs the status update **with every displayed field as an expected-value guard** and requires
   the affected-row count to be exactly 1.

**Status: Implemented and verified by inspection** — `QuoteAuthorizationSecurityTest` has 8 cases.

### 2.3 Quote amounts are stored in minor units with a lossless recovery side table

`totalQuoteMinor` is the authoritative amount, and `QuoteAmountRecoveryEntity` retains the original
value when it cannot be expressed in minor units rather than silently rounding.

### 2.4 The worker gate is applied at the ViewModel

`VM.submitQuote` (`:2639-2642`) refuses with "Only verified and activated workers can submit quotes."
unless `canAccessWorkerFeatures()`.

---

## 3. Findings

| ID | Finding | Severity | Blocks release? |
|---|---|---|---|
| **F-10.1** | **An accepted quote never reaches the job, so the resident pays their own original budget and no worker is assigned.** `respondToQuoteInternal` sets `JobQuoteEntity.status = "ACCEPTED"` and stops. Verified by enumeration: `grandTotal` is written **only** in `addJobPost` (`:654`) and in the seed rows (`:2022-2161`); no code path copies `quote.totalQuoteMinor`, `quote.proposedRate` or `quote.proposedHours` onto the job. Meanwhile `EscrowAndProofSheet.kt:125-130` charges `job.grandTotal + emergencyAddonAmount`. So after a worker quotes UGX 400,000 for a job the resident budgeted at UGX 250,000, and the resident accepts, the payment sheet still asks for **250,000** — the quote has no financial effect whatsoever. The comparison sheet's own success message is honest about it: *"Quote response saved on this device."* (`MainScreen.kt:787`). | **Critical** | **Yes** |
| **F-10.2** | **The hire path never writes `assignedProviderUid`, so a hired worker cannot see their own job.** `hireProviderForJob` (`:1005`) calls `assignProvider`, whose SQL (`Daos.kt:106`) sets `assignedProviderId`, `assignedProviderName`, `status='Accepted'`, `escrowStatus='DEPOSIT_PROMPTED'` — and **not** `assignedProviderUid`. But the worker's job feed is `getJobsVisibleTo(viewerUid)` (`Daos.kt:72-74`), which admits a non-open job only via `postedByUid = :viewerUid OR assignedProviderUid = :viewerUid`. Grep for any writer of `assignedProviderUid` returns **only** `Repo:2320` (a copy of an existing value) — there is no assignment anywhere. **Consequence:** the moment a job leaves `POSTED`/`QUOTING`, its own hired worker loses visibility of it. The assignment simultaneously sets `status='Accepted'`, which is the transition that removes it from the open-work branch. | **Critical** | **Yes** |
| **F-10.3** | **`assignProvider` writes a status string the state machine does not use.** It sets `status = 'Accepted'` (`Daos.kt:106`), but the entity documents the vocabulary as `Requested, Accepted, In Progress, Review, Completed` (`Entities.kt:233`) while `JobStatus.fromValue` and the rules use `REQUESTED`/`QUOTED`/`ACCEPTED_FUNDED`/`IN_PROGRESS`/`COMPLETED`/`RELEASED`. Whatever `JobStatus.fromValue('Accepted')` returns determines whether the next transition is legal; `respondToQuoteInternal` itself treats a `null` `JobStatus` as *"not terminal"* and lets the action proceed (`:1445-1446`), so an unrecognised status silently disables the terminal-state guard. | **High** | **Yes** |
| **F-10.4** | **`hireProviderForJob` sets `escrowStatus = 'DEPOSIT_PROMPTED'` by direct SQL, bypassing the escrow state machine.** The rules' `escrowTransitionAllowed()` defines the legal escrow ladder; a client-side `UPDATE` that jumps to `DEPOSIT_PROMPTED` is not one of the transitions the rules model, and the job is synced to Firestore afterwards (`VM:842` for creation; assignment syncs on the next refresh). Whether this is rejected by rules or accepted as a lie is untested here — routed to R18. | **High** | **Yes** |
| **F-10.5** | **Hiring does not bind the quote that was supposedly accepted.** `hireProviderForJob(jobId, providerId, providerName)` takes no `quoteId` and reads no quote. Any provider can be hired regardless of whether they ever quoted, and an accepted quote and the assigned worker are independent facts that nothing reconciles. | **High** | **Yes** |
| **F-10.6** | **`submitQuoteInternal` has no worker-authorization check** — restated from R4 (F-4.7) because this reviewer owns bidding integrity. The gate exists only in `VM.submitQuote`; the repository accepts a quote from any authenticated uid, including one with no KYC, no training and no activation, as long as it is not the job's owner. | **High** | **Yes** |
| **F-10.7** | **The synthetic chat message impersonates the worker.** `hireProviderForJob` inserts a message with `senderName = providerName` and the text *"Hi! Thanks for accepting my estimate…"* (`:1012`), authored by the resident's action. The hired worker never said this. In a dispute, the transcript shows the worker making a statement they never made. | Medium | No |
| **F-10.8** | **Declining a quote returns `QuoteAlreadyTerminal` on a lost race** (`:1468`), which is a misleading result code for a failed decline but not a safety issue. | Low | No |

---

## 4. Tests performed

```
$ cd functions && npm test        -> 349/349 pass
$ cd rules-test && npm test       -> 31 fail, all "emulator must be specified" (no Java)
$ node scripts/check_*.mjs        -> 17 pass, 1 fail (check_lint_report: needs Gradle artefact)
```

**Static checks run:**

```
grep -rn "grandTotal = " app/src/main        -> creation + seeds only (no accept path)  F-10.1
grep -rn "totalQuoteMinor" in 1449-1520      -> 0 writes to job                          F-10.1
grep -rn "assignedProviderUid = " app/src/main -> only Repo:2320 (a copy)               F-10.2
sed -n '106p' Daos.kt                        -> assignProvider SQL omits assignedProviderUid
grep -n "getJobsVisibleTo" Daos.kt:72-74     -> visibility requires assignedProviderUid
grep -rn "hireProviderForJob" callers        -> VM:852 only, signature has no quoteId     F-10.5
```

**Existing coverage:** `QuoteAuthorizationSecurityTest` — 8 tests covering the authority, binding,
terminal-state and shown-terms guards. They test `respondToQuoteInternal`'s **refusals**, and are
thorough. **No test asserts that accepting a quote changes the job**, because it does not. That is
the gap that let F-10.1 survive a test file named for quote authorization.

**Not executed:** Android unit tests (no JDK). CI run `45471376010` is the evidence base.

---

## 5. Cross-references

| Belongs to | Observation |
|---|---|
| R4 | F-10.6 restates F-4.7 from the bidding side. |
| R11 | F-10.3 is a status-vocabulary defect in the lifecycle machine. |
| R17 | F-10.1 is the largest money defect found so far: the accepted price never becomes the payable amount. |
| R18 | F-10.4's direct escrow SQL bypass. |
| R12 | Assignment and scheduling interplay. |
| R8 | The job's `grandTotal` is set once at creation and never revised by any downstream fact. |

---

## 6. Section 6 evidence block

| Field | Value |
|---|---|
| Reviewer | 10 — Quotes and Bidding |
| Quote submission validation | **Implemented and verified by inspection** — 9 preconditions |
| Quote acceptance authorization | **Implemented and verified by inspection** — compare-and-swap on all displayed fields |
| Quote amount representation | **Implemented** — minor units + lossless recovery table |
| Quote → job price binding | **Missing entirely** — F-10.1, the accepted price is never applied |
| Job assignment | **Implemented incorrectly** — `assignedProviderUid` never written (F-10.2) |
| Escrow coupling | **Implemented incorrectly** — direct SQL bypass (F-10.4) |
| Worker authorization on bid | **Missing entirely** — F-10.6 |
| Blocks production | **Yes — F-10.1, F-10.2, F-10.3, F-10.4, F-10.5, F-10.6** |

---

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Relevant files identified with line numbers
- [x] Implementation examined from source, not documentation
- [x] Path traced: submit → compare → accept → assign → pay
- [x] Verified vs unverified separated; F-10.4 explicitly routed rather than guessed
- [x] Every Critical finding evidenced by an enumerated set of writers
- [x] Tests recorded, including why the existing test file did not catch F-10.1
- [x] Cross-references recorded, not chased

**REPORT VERIFIED.** Reviewer 11 (Job Lifecycle and Status Management) is next and has not begun.
