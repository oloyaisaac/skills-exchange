# REVIEWER 22 — Firebase and Backend Architecture

**Status:** REPORT VERIFIED
**Date:** 2026-11-24
**Target:** `main` at `75234ee`, reviewed on `arena/15535ed2-skills-exchange`
**Scope:** the Cloud Functions surface — how many there are, how each is protected, and whether the
infrastructure files that describe them agree with what the code actually runs.

---

## 1. Files examined

| Path | Why |
| --- | --- |
| `functions/src/index.ts` (5217 lines) | 46 callables, 1 HTTP webhook, 2 scheduled jobs, 2 Firestore triggers |
| `functions/src/runtime.ts` | `CALLABLE_RUNTIME`, `PROVIDER_CALL`, `callable()`, `providerCallable()` |
| `functions/src/appCheck.ts` | `APP_CHECK`, `withAppCheck` |
| `firestore.indexes.json` | **the finding** |
| `firebase.json` | emulator block, `firestore.indexes` wiring |
| `.github/workflows/deploy.yml` | the step that deploys rules, indexes, storage and functions |
| `functions/test/handlers.emulator.mjs` | 50 handler tests against the Firestore emulator |
| `scripts/check_function_runtime.mjs` | the guard that every callable declares a runtime + App Check |

---

## 2. F-22.1 — the index file describes queries that do not exist, and omits the ones that do (HIGH)

`firestore.indexes.json` declared four composite indexes and was missing every index the backend
actually needs. Both halves are wrong in opposite directions, and the two failures have different
symptoms:

| Declared | Needed by any query? | Consequence |
| --- | --- | --- |
| `momo_transactions(jobId, clientUid, status)` | no | all-equality — Firestore serves it from merged single-field indexes and **refuses to create it** |
| `momo_transactions(jobId, status)` | no | same |
| `service_providers(neighborhood, kycStatus)` | no | same, and `kycStatus` is a field the N10 fix established is *never written* |
| `momo_payouts(workerId, status)` | no | the only `momo_payouts` query filters on `workerId` alone |

And seven queries filter on one field while ordering by another, which requires a composite index:

| Query | Function | Needed index |
| --- | --- | --- |
| `wallet_entries` `.where("uid").orderBy("createdAt","desc")` | `getWallet` | `uid + createdAt DESC` |
| `refunds` `.where("status","==","PENDING").orderBy("createdAt","asc")` | `reconcileRefunds` (scheduled hourly) | `status + createdAt ASC` |
| `worker_kyc` `.where("status","in",…)`.orderBy("submittedAt","asc") | `getPendingVerificationQueue` | `status + submittedAt ASC` |
| `disputes` `.where("status").orderBy("createdAt","desc")` | `getDisputesQueue` | `status + createdAt DESC` |
| `reports` `.where("status").orderBy("createdAt","desc")` | `getReportsQueue` | `status + createdAt DESC` |
| `sosIncidents` `.where("status").orderBy("raisedAt","desc")` | `getSosQueue` | `status + raisedAt DESC` |
| `guarantors` `.where("workerKycId").where("submittedAt",">")` | `submitGuarantorVerification` | `workerKycId + submittedAt ASC` |

**What actually happens in production.** A query with an equality filter and an `orderBy` on a
different field fails with `FAILED_PRECONDITION` until the index exists — that is the documented
Firestore rule, and it is not satisfied by index merging (merging only covers all-equality queries).
So:

- every queue read that passes a status filter returns an error to the caller;
- `getWallet` fails outright — its `wallet_entries` read is equality + `orderBy`, unconditional;
- `reconcileRefunds` is a **scheduled** job, so its failure is silent: the hourly sweep throws, the
  scheduler logs it, and pending refunds are never reconciled. Nothing surfaces this to a user.

On the other side, `firebase deploy --only firestore:indexes` is refused with HTTP 400
(`this index is not necessary, configure using single field index controls`) while the file
contains those four unreachable entries. In `deploy.yml` the indexes step is the *first* deploy step
(`firestore:rules,firestore:indexes,storage` on one line, functions after), so a rejected index
aborts the run before rules and functions are released.

Note the trigger condition: this is only visible once a deploy succeeds far enough to reach the
indexes API. Until then the file is inert and the queries fail at runtime instead. Either way the
system is not in the state the file claims.

### Why every test stayed green

The emulator **creates indexes on demand** and accepts any query shape. `handlers.emulator.mjs` runs
50 tests against it, including `getReportsQueue` with a status filter (`:807-815`) and `getWallet`
(`:1099` query) — and they pass, because the emulator does not enforce the composite-index
requirement a real Firestore does. No unit or emulator test can see this class of defect. It needs
a static check over the query shapes, which is what now exists.

---

## 3. What is otherwise implemented well

- **App Check is universal, and it is not by accident.** All 46 callables go through `callable()` or
  `providerCallable()`, both of which spread `withAppCheck({...})`. A callable written the other way
  is caught by `check_function_runtime.mjs`. My first pass at this counted 1 of 46 and was wrong —
  it grepped for `appCheck` in each declaration instead of reading the shared helper. The lesson
  repeats from area 21: read the indirection before reporting on the surface.
- **Runtime is a decision, not a default.** `CALLABLE_RUNTIME` (60 s / 256 MB) and `PROVIDER_CALL`
  (120 s / 512 MB) are two named presets with a stated reason: a handler that makes a payout call
  mid-transaction must not time out after the money moved.
- **The one HTTP endpoint is the strongest code in the file.** `processMoMoWebhook` checks the
  method, then authenticates with a signature, a freshness window and a rate limit *before* any
  lookup; it rejects unknown references outright so a callback can never create or adopt a
  transaction; and it fails closed with 502 so the provider retries rather than the system
  fabricating a confirmation. That is the correct order and the correct failure direction.
- **No undeclared triggers.** Every trigger and scheduled job in `functions/src` is exported from
  the entry point; there is no function that exists but never deploys.

---

## 4. Fix applied

**F-22.1, fixed.** `firestore.indexes.json` now declares exactly the seven indexes the seven
queries need, and nothing else. Two of the removed entries were not merely unnecessary: Firestore
would have refused them, so their presence was also a deploy-time abort waiting for the first
successful rules deploy.

**New guard: `scripts/check_firestore_indexes.mjs`** (37th → 38th). It parses the query chains in
`functions/src/*.ts` and enforces both directions:

- every query that needs a composite index must be covered by a declared one;
- every declared index must be needed by a query, and must not be a shape Firestore rejects
  (single field, trailing `__name__`, or a pure equality composite).

Its extractor is intentionally partial and says so: where a `.where` field is not a string literal
it skips the query rather than guessing, so it cannot invent a requirement it cannot justify. What
it will not do is accept the drift that shipped.

Proven against the old file, not just the new one: running it with `HEAD`'s `firestore.indexes.json`
restored exits 1 with 11 problems; against the fix it exits 0 with
`7 queries need a composite index, all covered; 7 declared, all needed`.

`check_guard_wiring.mjs` confirms the new script is invoked by CI, and `check_onboarding_docs.mjs`
caught the guard-count line in `TEST_STRATEGY.md` and is now satisfied at 38 / 19.

Also corrected: `docs/ops/DEPLOY_AND_ROLLBACK.md` and `docs/ops/RELEASE_AND_SUPPLY_CHAIN.md` both
asserted "four composite indexes" as though that were a virtue. Both now state seven and name the
guard, because "how many indexes exist" is not the claim that matters — "every declared index is
needed by a query" is.

---

## 5. Recorded, not fixed

- **`firestore.indexes.json` is deployed by `deploy.yml` under a service account that may not
  exist.** The workflow warns loudly and deploys nothing when `FIREBASE_SERVICE_ACCOUNT` is unset,
  which is the right behaviour, but it means this file's correctness cannot be confirmed by a green
  deploy here — hence the static guard.
- **`service_providers` has no writer and no reader in `functions/src`.** Its index is gone; the
  collection itself is referenced only in a comment in `workerMsisdn.ts` explaining it is *not* the
  collection being used. If it is a real collection it is now unindexed and unqueried; if it is
  dead, nothing deletes it.
- **Two scheduled jobs exist (`reconcileRefunds`, a retention sweep) and neither has an alert.**
  `reconcileRefunds` failing is invisible; that is now the more consequential half of F-22.1,
  because removing the index problem restores a sweep that was never observed to run.

---

## 6. Evidence block

| Claim | Evidence |
| --- | --- |
| 46 callables, all App Check enforced | `runtime.ts` `callable()`/`providerCallable()` spread `withAppCheck` |
| Four declared indexes, none needed | guard against `HEAD` file: 11 problems |
| Seven queries need composites | guard: `7 queries need a composite index` |
| The emulator cannot see this | emulator creates indexes on demand; `reportsQueue` test passes at `:813` |
| A rejected index aborts the deploy before functions | `deploy.yml:158` deploys `firestore:indexes` before `functions` at `:161` |
| The webhook authenticates before lookup | `processMoMoWebhook`, `authorizeWebhook` called before `loadStoredTransactionByRef` |
| Guard is wired | `check_guard_wiring.mjs` OK at 37→38 scripts |

## 7. Completeness check

- [x] Reviewer number and title stated
- [x] Files examined with line numbers
- [x] Counted from the shared helper, not from each declaration
- [x] Every claimed missing index named with its query and function
- [x] Fix proven to fail on the old file and pass on the new
- [x] Why no existing test caught it — stated
- [x] Docs corrected where they asserted the old count

**REPORT VERIFIED.** Reviewer 23 (Security and Privacy) is next and has not begun.
