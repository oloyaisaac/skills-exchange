# Top 10 Critical Gaps — Implementation Status

**Snapshot verified:** 2026-11-24 against branch `arena/15535ed2-skills-exchange` @ `7f9c7c3`
**GAP 9 source-only recheck:** 2026-12-26; the other gap rows remain the 2026-11-24 snapshot and were not re-audited in this pass.
**Method:** the 2026-11-24 snapshot used source inspection + test execution; the 2026-12-26 GAP 9 recheck used current source inspection only. No payment-flow/app/backend/rules change, deploy or production write was made for that recheck.
**Rule applied:** a gap is only *FIXED AND VERIFIED* if the real workflow works **and** test evidence exists.
Modules that exist but are imported by nothing are recorded as **NOT INTEGRATED**, never as fixed.

> **Honest summary up front: of the ten, none is fixed and verified. One is in good shape
> (GAP 10 consent recording). Six are built-but-unwired or broken. Three have essentially no
> implementation at all.** The pattern across this codebase is consistent and important: **the
> backend is far more complete than the app that is supposed to use it.** Ten of the last twelve
> PRs added tested modules that nothing calls.

---

## 1. The table

| ID | Problem | Current status | Evidence | What remains | Priority |
|---|---|---|---|---|---|
| **GAP 1** | Deployment environment | **NOT IMPLEMENTED** | `.firebaserc` has only `default → skills-exchange-f9189`; no staging alias. `deploy.yml:180,183` reads `projects.default`. 122 deploy runs, every one `Deploy: skipped`. No `FIREBASE_SERVICE_ACCOUNT`. | Create staging project; make workflow target-aware; add Android flavour; provision secrets; register App Check | **P0** |
| **GAP 2** | Worker KYC submission | **BROKEN** | `uploadKycDocument` (FirebaseService.kt:1458) has **0 callers**. No `.set/.add` to `worker_kyc` anywhere in `app/`. `reviewWorkerApplication:2541` calls `.update()` on a document nothing ever creates. | Build the submission callable + UI; reconcile the two field vocabularies | **P0** |
| **GAP 3** | Job dispatch & matching | **BROKEN** | App writes status `"Requested"`; sweep queries `status == "POSTED"`; `dispatchEnabled` is **read-only — written nowhere** in app, functions or rules. Quoting needs `QUOTE_PENDING`, app writes `REQUESTED`. | Bridge the three vocabularies; write `dispatchEnabled` on post | **P0** |
| **GAP 4** | Unaudited admin operations | **PARTIALLY IMPLEMENTED** | **Recalculated: 7, not 5.** 14 admin-only callables; 5 write no audit; 2 SOS callables (`acknowledgeSos`, `resolveSosIncident`) are admin-only, mutate, and were missed by the earlier count. | Add audit to 7; harden the guard | **P0** |
| **GAP 5** | Audit failures swallowed | **BROKEN** | `recordAdminDecision:5110-5143` wraps `admin_audit.add` in `try/catch` → `console.error` only. All 4 call sites correctly `await` it, so the swallow is the sole defect. | Re-throw; make the operation fail when its audit cannot be written | **P0** |
| **GAP 6** | User blocking | **NOT IMPLEMENTED** | Zero matches for blocking in `app/`, `functions/`, or `firestore.rules`. `fileReport` callable **exists** but has **0 UI references**. | Build block/unblock end-to-end; wire reporting UI | **P1** |
| **GAP 7** | Age gate | **NOT IMPLEMENTED** | Zero matches for age confirmation in Android or functions. Not in Terms (no Terms exist). | Add confirmation at registration; enforce server-side | **P1** |
| **GAP 8** | Commission hardcoded 10% | **BUILT BUT NOT INTEGRATED** | `pricing.ts:6` `PLATFORM_FEE_RATE = 0.1`; `JobMoney.kt:16` `PLATFORM_FEE_RATE = 0.10` — **the rate lives in three places**. `commission.ts` exists, is tested, and is **imported by nothing**. | Import `commission.ts` into the real price path; retire the duplicates | **P1** |
| **GAP 9** | Payment receipts | **NOT IMPLEMENTED** | Rechecked 2026-12-26 (source only): no dedicated payment-receipt collection/writer/history UI. Owner reads exist for payer `momo_transactions` and worker `momo_payouts`; `getWallet` returns an authenticated worker's bounded recent statement, but its Android UI call site was not found. Direct reads of the raw wallet/payment books remain `canReadPayments()`-gated. | Build a complete owner-scoped payment receipt/history and detail UI; keep raw ledgers restricted | **P1** |
| **GAP 10** | Legal review & documents | **PARTIALLY IMPLEMENTED** | Consent **is** recorded server-side (`recordConsent:4916`, versioned, server-written, non-forgeable) and withdrawal exists. But **no Terms or Privacy document exists** — `docs/legal/` holds only `UGANDA_COMPLIANCE_REGISTER.md`. | Draft + lawyer review; display; record acceptance of the real document | **P1** |

### Counts

| Status | Count | Items |
|---|---|---|
| **FIXED AND VERIFIED** | **0** | — |
| IMPLEMENTED BUT NOT FULLY TESTED | **1** | GAP 10 (consent half only) |
| PARTIALLY IMPLEMENTED | **2** | GAP 4, GAP 10 |
| BUILT BUT NOT INTEGRATED | **1** | GAP 8 |
| NOT IMPLEMENTED | **4** | GAP 1, GAP 6, GAP 7, GAP 9 |
| **BROKEN** | **3** | GAP 2, GAP 3, GAP 5 |
| BLOCKED | **0** | none blocked — 4 need external decisions but are not blocked from *starting* |

*(GAP 10 appears in two rows because its consent half and its documents half are in genuinely
different states; it is counted once, as PARTIALLY IMPLEMENTED.)*

**I am not giving a completion percentage.** These ten are not equal units of work — GAP 1 is a
credential and a project, GAP 3 is a three-vocabulary data bug. Averaging them would produce a number
that tells you nothing true.

---

## 2. Evidence: the tests I actually ran

| # | Command | Result |
|---|---|---|
| 1 | `cd functions && npx tsc --noEmit` | **exit 0**, no errors |
| 2 | `cd functions && npm run build` | **exit 0** |
| 3 | `cd functions && node --test test/*.test.mjs test/callables/*.test.mjs` | **963 pass, 0 fail** (`# pass 963 / # fail 0`) |
| 4 | all `scripts/check_*.mjs` guards | **74 pass, 1 fail** — `check_lint_report.mjs` fails because it reads `app/build/reports/lint-results-debug.xml`, which only `./gradlew :app:lintDebug` produces. No JDK/Android SDK here. **Not a code defect.** |

### Tests I could NOT run, and why

| Suite | Why not | Consequence |
|---|---|---|
| Firebase **emulator** tests (rules + handlers) | no `firebase-tools`, no emulator binary | rules behaviour below is **read from source**, not executed |
| **Android** unit tests (803 `@Test`) | no JDK / Android SDK in this sandbox | Android claims are static-inspection only |
| **Storage rules** tests | no Storage emulator exists | `storage.rules` remains the least-proven surface |
| **Staging E2E** | staging does not exist | **zero** end-to-end evidence for any of the ten |
| **Production verification** | nothing deployed, no credentials | none possible |

**So: all 963 passing tests are backend unit tests. Not one of them exercises a real user workflow.**
That is exactly the evidence gap this report is about — a green test run here does not move any gap to
FIXED AND VERIFIED.

---

## 3. Each gap in detail

### GAP 1 — Deployment environment
**Status: NOT IMPLEMENTED.**

Checked and unchanged: staging still does not exist (`.firebaserc` → `{"default": "skills-exchange-f9189"}`,
`"staging" in projects` → `false`); the workflow still resolves its target from `projects.default`
(lines 180, 183); four services are configured and **none has ever been deployed**.

The one thing that *is* safe: outbound payouts and refunds are compiled shut
(`OUTBOUND_PAYOUTS_ENABLED = false`, `REFUNDS_ENABLED = false`), and I verified **all five** money
call sites gate through `requireOutboundPayoutsEnabled()` / `requireRefundsEnabled()` **inside the
core**, not just the handler (lines 970, 1251, 1467, 2952, 4199). A wrapper cannot bypass them. **A
staging deploy cannot move money.**

**What remains:** the five-step plan in `docs/STAGING_DEPLOYMENT_READINESS.md`. Blocked only on you
creating the project and authorising a workflow change.

---

### GAP 2 — Worker KYC submission
**Status: BROKEN.** This is the most serious finding in the report.

The chain fails at step one. For each link:

| Link | Finding |
|---|---|
| Worker submits identity | `submitWorkerKycVerification` (ViewModel:2664) writes only the **local Room** mirror. Its own comment says the real path is `worker_kyc` — **it has no UI caller**. |
| `uploadKycDocument` | exists at `FirebaseService.kt:1458`, **0 callers**. |
| `worker_kyc` document created | **never** — grep for any write finds only a *read* at `FirebaseService.kt:2339`. |
| Admin reviews | `getPendingVerificationQueue` reads the collection. |
| Admin approves | `reviewWorkerApplication:2541` calls `.update()` — **on a document that does not exist**. Firestore `update()` on a missing document **rejects** in production, so approval throws. |
| Worker can quote | `firestore.rules` `/job_quotes` create requires `isWorkerKycApproved()` → impossible. |

**Field-vocabulary split (a second, independent bug):** the rules permit a client `create` of
`worker_kyc` — but only with fields `['kycStatus','workerId','submissionTimestamp','photos']`
(`firestore.rules:157-176`). The admin callable writes `status`, `reviewFeedback`, `reviewedAt`,
`reviewedBy` (`index.ts:2541-2546`). The photo-key the rules call `photos` is called
`groupPhotoStoragePath` everywhere else. `isWorkerKycApproved()` reads **both** `status` and `kycStatus`
— a deliberate band-aid over a split the code never settled.

**What remains:** one submission callable that creates `worker_kyc` with the canonical field set; UI
wiring from a real screen; migrate `reviewWorkerApplication` to upsert; unify the vocabulary; then
prove the whole chain on a device.

---

### GAP 3 — Job dispatch and matching
**Status: BROKEN.** Three mutually incompatible status vocabularies on one field.

| Source | Value written / expected |
|---|---|
| Android creates job | `status = "Requested"` (`SkillsExchangeRepository.kt:672`) |
| `JobStatusVocabulary.firestoreValue()` | maps `POSTED`/`DRAFT` → `"REQUESTED"`, `QUOTING` → `"QUOTED"` |
| `firestore.rules` job updates | expect `REQUESTED` / `QUOTED` / `ACCEPTED_FUNDED` |
| `sweepDispatchWindows` query | `where("status", "==", "POSTED")` **and** `where("dispatchEnabled","==",true)` |
| `dispatchRunner` / `acceptance` / `decline` | accept only `{POSTED, QUOTING}` |
| Job creation path | writes `"Requested"` — **not** mapped through `firestoreValue` |

And critically: **`dispatchEnabled` is written by nothing.** The sweep can therefore never select a job:
it requires `status == "POSTED"` (never written outside tests) **and** `dispatchEnabled == true` (never
written at all). The matching engine, the runner, the acceptance transaction and the tests are all real
and all unreachable.

**Consequently none of the ten sub-tests can pass** — including "plumbers do not receive electrician
jobs", which is correct in the unit-tested engine but never executed in production.

**What remains:** decide the canonical vocabulary; write `dispatchEnabled` when the client opts in; map
`"Requested"` through `firestoreValue`; add an integration test from job creation to notification.

---

### GAP 4 — Unaudited admin operations
**Status: PARTIALLY IMPLEMENTED. The earlier count of five is wrong — it is seven.**

I recalculated from source rather than trusting the previous number. Method: for every `https.onCall`
in `functions/src/index.ts`, require a gate that **throws** (`authorizeAdmin(context)` or
`if (!isAdmin(context)) throw` or `checkAdminCaller`), then exclude read-only bodies.

| Admin-only callable | Mutates | Audit? |
|---|---|---|
| `refundEscrow` | yes (refunds, jobs, notifications) | **NO** |
| `openReconciliationCase` | yes (transaction) | **NO** |
| `recordReconciliationEvidenceFingerprint` | yes (transaction) | **NO** |
| `reviewGuarantorSubmission` | yes (5 writes incl. `worker_kyc`) | **YES** *(REM-077)* |
| `resolveReport` | yes | **NO** |
| `acknowledgeSos` | yes (`sosIncidents`) | **NO — newly found** |
| `resolveSosIncident` | yes (incident + payouts) | **NO — newly found** |
| `reviewWorkerApplication` | yes | yes ×1 |
| `setWorkerActivationStatus` | yes | yes ×1 |
| `resolveDispute` | yes | yes ×3 |

`getRefundStatus` was previously counted as unaudited-admins; that was a **false positive** — it is a
*user* callable that admins may also use, and its writes are status refreshes, not decisions.

**The guard is the deeper problem.** `check_admin_audit_written.mjs:73` matches only the literal string
`isAdmin(context)`. It therefore reports *"7 admin-gated total"* when there are **14**, and it cannot
see `checkAdminCaller`, `authorizeAdmin`, or `hasAdminClaim` gates. Its OK is a false comfort:
`acknowledgeSos` and `resolveSosIncident` are invisible to it and unaudited.

**What remains:** add `recordAdminDecision` to all seven; rewrite the guard to detect the three
authorization forms and to require every admin callable to be classified.

---

### GAP 5 — Audit failures swallowed
**Status: BROKEN — unchanged.**

`recordAdminDecision` (`index.ts:5110-5143`) builds the record, `await`s `admin_audit.add`, and catches
everything:
```js
} catch (error) {
  console.error("ADMIN AUDIT FAILED", { action, targetUid, error });
}
```
The operation then returns success. **A KYC approval, a dispute resolution or a worker suspension can
complete with no audit row and no failure to the caller.**

Two things are already right, which narrows the fix: all four call sites **do** `await` the helper, and
`buildAdminAuditRecord` records action, actor, target, before/after and time. The only defect is the
`catch`.

**What remains:** delete the swallow (log *and* re-throw, or throw a `failed-precondition`). Consider a
transaction so a decision and its audit row commit atomically. This is a small, contained change and I
recommend it as the first fix after GAP 3.

---

### GAP 6 — User blocking
**Status: NOT IMPLEMENTED.**

`blockUser|blockedUser|isBlocked` → **zero matches** in `app/`, `functions/`, `firestore.rules`. There is
no block feature to enforce, client-side or backend.

Reporting is further along but unwired: `fileReport` exists (`index.ts:3388`), the Android service
wraps it (`FirebaseService.kt:803`), the repository calls it — but **`fileReport` has 0 references in
`com/example/ui/`**. A user cannot reach the reporting feature from any screen. `/reports` rules deny
all client writes (`allow write: if false`), correctly forcing the callable, but read access is limited
to the reporter and admins, so "report history" for a user is not built.

**What remains:** a `blocked_users` model + rules + callable; enforcement in messaging and job
visibility; wire the existing report feature to a UI surface; a user report-history view.

---

### GAP 7 — Age gate
**Status: NOT IMPLEMENTED.**

Zero matches for `ageConfirmed`, `ageGate`, `minimumAge`, `isOfLegalAge` in Android or functions. There
is no prompt, no stored flag, and no server-side enforcement — so a direct call to any callable is not
gated by age. There is also no Terms document in which to state the policy (see GAP 10).

**What remains:** a single boolean confirmation at registration (no ID collection), persisted
server-side, checked in the callables that create accounts/jobs, and a clause in the Terms.

---

### GAP 8 — Commission hardcoded at 10%
**Status: BUILT BUT NOT INTEGRATED.**

`commission.ts` is a genuine improvement — bps instead of a float, `policyVersion` on every resolved
rate, `validateFeePolicy`, `platformFeeUgx`, `commissionDisclosure`. It is unit-tested. **And it is
imported by nothing**: grep for `from "./commission"` in `functions/src/` returns no production import.

The live rate is still hardcoded **three times**:
- `functions/src/pricing.ts:6` → `PLATFORM_FEE_RATE = 0.1`
- `functions/src/pricing.ts:43` → `Math.floor(labor/10) + (labor % 10 >= 5 ? 1 : 0)`
- `app/src/main/java/com/example/util/JobMoney.kt:16,61` → `PLATFORM_FEE_RATE = 0.10` and the same formula

The formulas agree (quotient/remainder rounding, halves up), so today's arithmetic is consistent by
coincidence of duplication, not by design. Nothing version-stamps the rate onto a job, so a future change
would silently re-price history.

**Fee disclosure does exist in the UI** (`QuickRequestDrawer.kt:822`, `EscrowAndProofSheet.kt:409`) —
so "users see the fee" is partly satisfied.

**What remains:** import `commission.ts` into the real pricing path; delete the duplicate constants;
stamp `policyVersion` onto each job; keep the rate at **10 %** until you explicitly decide otherwise.
Do **not** add escrow/holding until the Uganda regulatory questions are answered.

---

### GAP 9 — Receipts
**Status: NOT IMPLEMENTED.**

**Source-only recheck (2026-12-26; no rules emulator or device run):** No dedicated payment-receipt
collection or payment-receipt document writer was found. `functions/src/commission.ts` describes a
possible receipt but has no production import. Firestore rules permit authenticated owner reads for
payer-bound `momo_transactions` and worker-bound `momo_payouts`. The authenticated `getWallet` callable
returns the caller's wallet aggregate and up to 50 newest `wallet_entries`; the Kotlin service/parser
and repository wrapper exist, but no UI call site for `getServerWallet` was found. Direct client reads
of `wallet_entries`, `wallets`, `wallet_withdrawals`, `platform_fees`, `payouts`, and `refunds` remain
restricted to `canReadPayments()` (`super_admin` or `payment_administrator`). Thus the current system
has limited owner-scoped transaction/statement paths, but not a complete payment-receipt history/detail
experience. This corrects older wording that implied all user wallet-history reads were blocked.

Source pointers checked: `firestore.rules:1027-1102,1359`; `functions/src/index.ts:getWallet`; the
`ServerWalletService` and `SkillsExchangeRepository.getServerWallet` client wrapper. This was static
inspection only; rules-emulator, Android, device, and production behavior were not tested here.

**What remains:** define a complete owner-scoped payment-receipt contract across applicable transaction
and payout records; build an authenticated history + detail UI with the fields listed in the brief; keep
raw wallet/payment ledgers capability-gated. The existing 50-row `getWallet` statement is not complete
receipt history.

---

### GAP 10 — Legal review and user-facing documents
**Status: PARTIALLY IMPLEMENTED.** The consent *machinery* is real; the *documents* are absent.

| Layer | State |
|---|---|
| 1. Legal documents exist | **NO.** `docs/legal/` contains only `UGANDA_COMPLIANCE_REGISTER.md`. No Terms, no Privacy Notice, no liability/disclaimer text, no aged/services policy. |
| 2. Displayed to users | **NO.** No terms/privacy asset or string resource in `app/src/main`. A privacy *sheet* exists (`MainScreen.kt:1136`) but it displays consent toggles, not a policy document. |
| 3. Consent recorded by the app | **YES — and well built.** `recordConsent` (index.ts:4916) writes `users/{uid}/consents/{version}`, **server-written**, `merge:false` so the client can never forge or delete it; version datestamp `2026-11-19`; withdrawal supported (`ViewModel:2204`); guarantor third-party consent is separate (`recordGuarantorConsent`, its own collection). |
| 4. Provisions needing a Ugandan lawyer | **ALL of them.** Every substantive clause, plus data protection (DPIA, registration), retention periods, and escrow characterisation. |

`consentLedger.ts` (a fuller versioned-acceptance module with `withdrawConsent`, `outstandingDocuments`,
`currentDocuments`) **is not imported by production**, so the live path is the simpler `recordConsent`
above.

**What remains:** draft the documents (GAP-024), have them reviewed, display them, then record
acceptance *of those documents* — the current `terms`/`privacy` grants record a checkbox against a
version that has no published text behind it. That is a real gap a lawyer will notice.

---

## 4. Which previous findings are now resolved, and which stand

| Previous finding | Now |
|---|---|
| Staging absent; workflow hardcodes project; nothing deployed | **STANDS** (unchanged) |
| `uploadKycDocument` unwired | **STANDS** — 0 callers |
| App does not create `worker_kyc` | **STANDS and is worse** — approval `.update()`s a non-existent doc |
| `REQUESTED` vs `POSTED` mismatch | **STANDS** — and there is a *third* value, `"Requested"` |
| `dispatchEnabled` never written | **STANDS** — confirmed read-only |
| 5 unaudited admin operations | **CORRECTED TO 7** — `acknowledgeSos`, `resolveSosIncident` added |
| Audit guard misses gate forms | **STANDS** — sees 7 of 14 admin callables |
| `recordAdminDecision` swallows errors | **STANDS** — unchanged |
| `commission.ts` not imported | **STANDS** |
| "Three-way `kycStatus` inconsistency" (earlier retraction) | **Partially re-instated** — `isWorkerKycApproved()` does read both, but the *rules* and the admin callable genuinely use different field sets |
| `getRefundStatus` unaudited (earlier count) | **RETRACTED** — user callable, false positive |
| `app/google-services.json` treated as a leak | **RETRACTED** — client config, deliberately tracked; needs key restriction, not removal |

---

## 5. Answers to your seven questions

**1. Completely fixed?** **None.** Zero of the ten is FIXED AND VERIFIED.

**2. Partially implemented?** Three: GAP 10 (consent works, documents missing), GAP 4 (10 of 14 callables
audited, guard blind), GAP 8 (better module built, still unimported; current 10 % works but is hardcoded
three times).

**3. Not started?** Four: GAP 1 (deployment), GAP 6 (blocking), GAP 7 (age gate), GAP 9 (receipts).

**4. Broken?** Three: GAP 2 (KYC — a worker can never be approved or quote), GAP 3 (dispatch can never
select a job), GAP 5 (audit failures silently ignored).

**5. External decisions, credentials or approvals needed?**
- Create the staging Firebase project (yours — billing access).
- Authorise the deploy-workflow change and an Android `staging` flavour.
- `FIREBASE_SERVICE_ACCOUNT` in GitHub secrets; `GEMINI_API_KEY`, `PII_SALT`, `SOS_DISPATCH_NUMBERS`
  in Secret Manager / function env. Never send these to me.
- App Check registration for staging test devices.
- The canonical job-status vocabulary (a product decision, not a code one).
- A Ugandan lawyer for the Terms/Privacy text and the escrow questions (custody, MTN merchant terms,
  licensing).
- Your decision on whether commission stays at 10 %.

**6. Most important next task?** **Make the job status and `dispatchEnabled` consistent (GAP 3).**
It is a small, contained change with the largest reach: it is the only thing standing between a working
matching engine and a real dispatch, and it blocks your ability to demonstrate the product at all.
GAP 2 is more *damaging* but larger; GAP 5 is smaller but lower visibility.

**7. Recommended order:**

1. **GAP 5** — delete the swallow. Smallest change, restores auditability, makes every later test
   trustworthy. Nothing else should be measured until decisions are recorded.
2. **GAP 3** — unify vocabulary, write `dispatchEnabled`. Unlocks the dispatch engine.
3. **GAP 2** — KYC submission → approval → quote. Unlocks the worker economy.
4. **GAP 4** — audit the 7; fix the guard so it cannot regress.
5. **GAP 1** — staging *after* 2–4, so staging is used to verify a working system rather than to
   discover these three bugs for the first time.
6. **GAP 9** — receipts, once money paths are auditable and KYC-gated.
7. **GAP 8** — commission integration (rate unchanged at 10 %).
8. **GAP 10** — documents + lawyer, then acceptance of real text.
9. **GAP 6** — blocking and reporting UI.
10. **GAP 7** — age gate (cheap, but depends on Terms wording from GAP 10).

---

## 6. Verification that nothing functional changed

```
git diff --stat -- functions/ app/ firestore.rules storage.rules firebase.json .firebaserc .github/
   -> (empty)
```
Only `docs/TOP_10_GAPS_IMPLEMENTATION_STATUS.md` and additive entries in `prd.json` /
`docs/DOCUMENT_MAP.md` are written. `prd.json` and `requirement_file.md` are preserved, not replaced.
