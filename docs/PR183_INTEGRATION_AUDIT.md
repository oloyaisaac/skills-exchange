# PR #183 Integration and Production Readiness Audit

**Date:** 2026-11-24
**Audited against:** `main` @ `517a19c` (PR #183 merged), branch `arena/15535ed2-skills-exchange`
**Mode:** read-only audit + plan. **Nothing was merged, deployed, or transacted. No database or rules
change was made.**

---

## 0. State of the world, corrected before anything else

### 0.1 PR #183 is already merged

The assignment begins "PR #183 has been opened with 11/11 CI checks passing." **It is merged.**

```
state=MERGED  mergedAt=2026-12-06T11:59:28Z  mergedBy=oloyaisaac  mergeCommit=517a19c
origin/main = 517a19c  "feat(trust): 12 tested trust, safety and privacy cores (implemented, unwired) (#183)"
```

That merge was performed by the repository owner's account, not by me. I am recording it because the
audit brief and the actual state disagree, and every number below is measured against the *merged*
`main`, not against a branch.

**Consequence for this audit:** the 12 modules are now on `main` and on a release path. They are inert
(§3), so this is not a production incident — but any future deploy of `main` ships dead code and five
data-collection documents whose retention catalogue has never run.

### 0.2 What I re-verified rather than assuming

Per instruction, I did not trust the previous report. Findings that *corrected* it:

| Previous claim | Verified reality |
|---|---|
| "12 modules, none reachable" | **Correct.** Only two intra-module imports exist (`sensitiveAccess→adminRoles`, `incidentReporting→enforcement`). `index.ts` imports **none** of the 12. |
| "No callable invokes them" | **Correct**, and now stated more sharply: `index.ts` already has **58 callables**, including dispute, report, consent, export, erasure and refund paths. The gap is not "no backend" — it is **two parallel implementations**. |
| "263 new / 944 / 963" | **All three reproduce exactly.** See §2. |
| "matching (§4) already implemented and proven — do not rebuild" | **Partly misleading.** The *pure core* is proven (204 tests) and the sweep **is** scheduled. But the end-to-end flow cannot fire. See §4.1 — this is the most important finding in the document. |
| "`publishProviderLocation` is never called by Android" (my own draft claim) | **False. I retracted it.** The callable is `publishWorkerLocation` and Android calls it at `FirebaseService.kt:522`. Location publication **is** wired. |
| "`consents` may be written to two different paths" (my own draft claim) | **False. I retracted it.** Both writes use `users/{uid}/consents/{version}`, which `exportMyData` reads consistently. |

Two false findings were discarded by checking rather than by reasoning. They are listed so a reader can
see the audit was adversarial toward its own conclusions.

---

## 1. Scope and method

Read: `functions/src/index.ts` (58 callables, 6,500+ lines), all 12 new modules, `matching/` (10
modules), `pricing.ts`, `momoCollection.ts`, `momoConfirmation.ts`, `escrowRelease.ts`, `refund.ts`,
`webhookAuth.ts`, `admin.ts`, `guarantorReview.ts`, `firestore.rules` (1,800+ lines), `storage.rules`,
and the Android tree (113 Kotlin files, 101 test files).

Commands run: `npm --prefix functions run build`, `node --test test/*.test.mjs`,
`node --test test/callables/*.test.mjs`, `npm test`, `node --test test/matching*.test.mjs`,
`report_coverage_transparency.mjs`, and the guard suite. Every number below is pasted from a run.

---

## 2. Test-count reconciliation

### 2.1 The exact commands and outputs

```bash
cd functions
npm run build                      # tsc -p tsconfig.json   -> exit 0, no diagnostics

node --test test/*.test.mjs        # A. pure-core only
  # tests 944   # pass 944   # fail 0

node --test test/callables/*.test.mjs   # B. callable regression only
  # tests 19    # pass 19    # fail 0

npm test                           # C. A + B, what CI pins
  # tests 963   # pass 963   # fail 0
```

### 2.2 What each number means

| Number | Meaning | Composition |
|---|---|---|
| **944** | Every `test/*.test.mjs` file. These are **pure-core** tests: no emulator, no network, no clock, no randomness. Each imports a module from `lib/` and asserts on a return value. | 681 pre-existing + 263 from PR #183 |
| **19** | `test/callables/*.test.mjs` — a separate registered suite that drives `lib/index.js` with fake ports. **These load the entry point but do not run it on Firebase.** They are *not* integration tests. | 19 pre-existing |
| **963** | `npm test` = 944 + 19. **This is the number CI pins**, and the reason `check_suite_counts.mjs` failed when PR #183 first pushed (it still pinned 700). | 944 + 19 |
| **263** | The 12 new modules only. Verified per file, not by subtraction: | see below |

```
commission 20   adminRoles 21   enforcement 26   consentLedger 19
jobAgreement 21 locationPrivacy 26 disputeWorkflow 31 cancellation 22
dataRights 18   incidentReporting 21 reviewModeration 19 sensitiveAccess 19
                                              SUM = 263
```

**No test is counted twice.** 944 − 263 = 681, which equals the pre-existing pure-core count.

### 2.3 The four test *types* the question asks for

The three commands above cover only two of them. The other two are separate executables:

| Type | Where | Count | How it runs | Runs locally? |
|---|---|---|---|---|
| **Pure-core** | `functions/test/*.test.mjs` | **944** (263 new) | `node --test test/*.test.mjs` | **Yes** |
| **Callable/subprocess** | `functions/test/callables/*.test.mjs` | **19** | `npm run test:callables` | **Yes** |
| **Integration (emulator)** | `functions/test/handlers.emulator.mjs` (89), `test/sosDispatchTrigger.emulator.mjs` (5), `rules-test/firestore.rules.test.mjs` (112), `rules-test/storage.rules.test.mjs` (10), `rules-test/rem022.auth.mjs` (3) | **219** | CI only: needs the Firestore emulator + **Java** | **No — `java: command not found`** |
| **Android (JVM/Robolectric)** | `app/src/test/**` — 101 files, **803 `@Test`** | **803 declared** | `./gradlew testDebugUnitTest` in CI | **No — no JDK** |

**The honest summary:** 963 backend tests execute here. **1,022 further tests (219 integration +
803 Android) execute only in CI**, and the "11/11 checks pass" result is the only evidence they ran.

**What none of this proves:** self-driving, so 12 pure tests on a module with 31 cases is real evidence
of *logic* and zero evidence of *integration*. A module can be 100 % covered and 0 % reachable.

---

## 3. Module-to-application integration matrix

Legend — **Invoked?** = does any production file import it · **DB effect?** = can its output change a
document · **Android?** = can a user reach it · **Authz?** = is a server gate applied to it.

| # | Module (source) | The existing code that *should* invoke it | Invoked? | DB effect? | Android? | Authz? | Remaining implementation |
|---|---|---|---|---|---|---|---|
| 1 | `commission.ts` | `pricing.ts:PLATFORM_FEE_RATE = 0.1`, `createMoMoCollection`, `momoCollection.ts:255`, `feeLedger` | **No** | **No** | No | n/a | Replace the constant with `resolveFeePolicy`; stamp `policyVersion` on each job; migrate historical jobs |
| 2 | `adminRoles.ts` | `index.ts:isAdmin()` → `guarantorReview.checkAdminCaller`; **16 admin-gated callables** | **No** (only `sensitiveAccess`) | **No** | No | No | Replace claim-boolean gate with role lookup; keep claim as *authentication*, not authority |
| 3 | `enforcement.ts` | `setWorkerActivationStatus`, `resolveReport`, `users/{uid}.isActive` | **No** (only `incidentReporting`) | **No** | No | No | One `users/{uid}/enforcement` collection; every capability check reads `isRestrictedAt` |
| 4 | `consentLedger.ts` | `recordConsent` / `withdrawConsent` / `exportMyData` (which already store `users/{uid}/consents/{version}`) | **No** | **No** | No | No | Extend existing consent docs with `contentHash` + `purposes`; **do not add a second store** |
| 5 | `jobAgreement.ts` | No agreement concept exists anywhere | **No** | **No** | No | No | New `job_agreements` collection + render on job accept + both-party accept |
| 6 | `locationPrivacy.ts` | `publishWorkerLocation`, `jobs.latitude/longitude`, map screen | **No** | **No** | No | No | Gate `publicProviderCard`; replace raw-coordinate reads on the map |
| 7 | `disputeWorkflow.ts` | `resolveDispute` (`RESOLVED/REJECTED/ESCALATED`), `disputes` rules, `AdminDisputeArbitrationSheet` | **No** | **No** | No | No | **Field + status migration** (§5.1) — cannot simply be dropped in |
| 8 | `cancellation.ts` | No cancellation policy; `CANCELLED` status exists; `refundEscrow` exists | **No** | **No** | No | No | Policy record + callable + `refundEscrow` wiring |
| 9 | `dataRights.ts` | `applyRetentionPolicy` (sweep exists, **scheduled**), `deleteMyAccount`, `exportMyData` | **No** | **No** | No | No | Legal-hold collection consulted by the existing sweep; per-category plan in `deleteMyAccount` |
| 10 | `incidentReporting.ts` | `fileReport`, `getReportsQueue`, `resolveReport`, `getSafetyMetrics`, `SafetyReportQueueSheet` | **No** | **No** | No | No | Merge with the existing `reports` path, or two incident stores will drift |
| 11 | `reviewModeration.ts` | `submitRating`, `ratings/{id}`, aggregate | **No** | **No** | No | No | Visibility flag + `recomputeAggregate` on hide; there is no moderation path at all |
| 12 | `sensitiveAccess.ts` | `reviewWorkerApplication`, `resolveDispute`, `getDisputesQueue` (all read KYC/evidence) | **No** | **No** | No | No | Wrap each sensitive read in `readSensitive`; persist chain to `admin_audit` |

**Every row answers "No" to "does it affect the database".** That is the finding: the 12 modules are a
parallel universe beside a working system, not an extension of it. Integration is therefore mostly
*wiring and unification*, not new capability — with two exceptions where the shapes actively conflict
(§5.1, §5.2).

---

## 4. Priority findings, worst first

### 4.1 PRIORITY 1 — Marketplace matching: **the dispatch loop cannot fire**

**Question asked:** does an electrician job reach eligible electricians only, not every worker?

**Answer in three parts.**

**(a) The skill filter itself is correct and proven.** `matching/eligibility.ts:hasSkill` matches
`job.skill` against the worker's `category` or any entry in `skillsCsv`. The suite asserts the exact
case in the brief:

```js
// matchingEligibility.test.mjs:97
assert.ok( hasSkill(worker{category:"Plumbing"}, JOB));
assert.ok(!hasSkill(worker{category:"Electrical", skillsCsv:"wiring"}, JOB));  // an electrician is NOT eligible
assert.equal(exclusionReason(...), "SKILL_MISMATCH");
```

204/204 matching tests pass. **So the answer to "does every worker get it?" is no — the filter excludes
by skill, category, radius, availability, suspension and stale location (11 exclusion reasons).**

**(b) But the dispatch loop cannot fire, for two independent reasons.**

| Blocker | Evidence | Effect |
|---|---|---|
| **B1 — status vocabulary is disjoint** | The app writes `"REQUESTED"` (`JobStatusVocabulary.kt:98`: `POSTED -> "REQUESTED"`, matching `firestore.rules:664` which *requires* `status == 'REQUESTED'` on create). The sweep queries `where("status","==","POSTED")` (`index.ts:6138`) and the runner only accepts `DISPATCHABLE_STATUSES = {POSTED, QUOTING}` (`dispatchRunner.ts:105`). **No code anywhere maps REQUESTED→POSTED** (verified by grep across `functions/src`). | Every job the app creates is invisible to the sweep. |
| **B2 — `dispatchEnabled` is never written** | Android only *reads* it (`FirebaseService.kt:567`, `CustomerMatchingState.kt:135`). No server callable writes it. `grep -rn dispatchEnabled functions/src` returns only a *read* at `index.ts:5937` and the sweep's `where`. | Even if a job were `POSTED`, the sweep's `where("dispatchEnabled","==",true)` matches nothing. |

So the accurate statement is: **the matching engine is built, tested, scheduled, and unreachable.**
Today a job is surfaced to workers through the pre-existing quote/opportunity UI, not through dispatch.

**(c) The whole chain, as it actually stands** (requested trace, client creation → notification):

```
Android  addJobPost() ──► Room ──► syncJobToFirestore()      status="REQUESTED", category=… ✓
                                        │
                                        ├─ dispatchEnabled?          ✗ never written      [B2]
                                        │
Firestore jobs/{id} ────────────────────┘
        │
        ├─ sweepDispatchWindows (every 1 min)  where status=="POSTED"  ✗ never matches  [B1]
        │
        └─ (unreachable) dispatchPorts.loadCandidates
                 providers where isAvailable==true AND geohash in cells   ✓ wired
                 (setWorkerAvailability + publishWorkerLocation are both called by Android)
                        │
                        └─ discovery → eligibility(hasSkill, radius, suspension) ✓ 204 tests
                                 └─ attempt + FCM opportunity → acceptDispatch ✓ wired
```

The candidate half of the chain — availability, geohash publication, opportunity push, atomic
acceptance — **is wired and tested**. The job half is not. Two one-line-shaped fixes unlock the engine:
a status bridge and an opt-in writer. Both are small; neither exists.

**Why this is Priority 1:** every other feature in the brief (agreements, disputes, cancellations,
reviews) is downstream of a job actually reaching a provider. Matching is the product's core loop, and
it is inert.

### 4.2 PRIORITY 2 — Payment: **the 10 % is still live; the new module is not in the path**

```
pricing.ts:6     export const PLATFORM_FEE_RATE = 0.1;
pricing.ts:43    const platformFee = Math.floor(labor / 10) + (labor % 10 >= 5 ? 1 : 0);
```

`commission.ts` is imported by **nothing**. The old hardcoded 10 % governs every payment today. **I am
not claiming the new module replaced it — it has not.**

The rest of the path is real and better than I expected:

| Stage | Implementation | Status |
|---|---|---|
| Initiation | `createMoMoCollection` (`index.ts:309`) → `momoCollection.ts` | wired; validates the stored `platformFee` against the server-computed one |
| Provider verification | `momoConfirmation.ts` — **pull-to-verify**; the webhook body is treated as untrusted, only a provider 200 with `SUCCESSFUL` + matching amount/currency confirms | wired, well designed |
| Webhook authenticity | `webhookAuth.timingSafeEquals` (HMAC, constant-time) | wired |
| Settlement | `releaseEscrowToWorker` (`index.ts:1052`) → `escrowRelease.performEscrowRelease`, fresh-auth required | wired |
| Refunds | `refundEscrow` (1555), `getRefundStatus` (1723), `reconcileRefunds` (scheduled, 1871) | wired |
| Receipts | No receipt document type exists | **gap** |

**The commission swap is a one-file change with one hard part:** `pricing.ts` is validated against
*stored* values on every collection (`momoCollection.ts:255`). Introducing a versioned policy means a
job must remember **which** policy priced it, or a rate change retroactively invalidates every
in-flight job's fee check. That is a data-migration story, not a refactor.

### 4.3 PRIORITY 3 — Digital job agreements: **no concept exists**

There is no agreement document, no template, no acceptance step. `jobAgreement.ts` (21 tests) is the
only implementation in the repo. This is genuinely new work on both sides, not wiring.

### 4.4 PRIORITY 4 — Disputes and cancellations: **two incompatible vocabularies**

| | Live system | PR #183 module |
|---|---|---|
| Filer field | `reportedBy` (`FirebaseService.kt:1376`, enforced by `firestore.rules:349`) | `raisedBy` |
| Counterparty | `reportedUserId` | `respondentUid` |
| Statuses written | `RESOLVED` / `REJECTED` / `ESCALATED` (`index.ts:2932`) | `SUBMITTED` → `AWAITING_RESPONSE` → `UNDER_INVESTIGATION` → `DECIDED` → `APPEALED` → `RESOLVED` → `WITHDRAWN` |
| Rules | `allow create: reportedBy == auth.uid`, `update: isAdmin()` | no rules |

`ESCALATED` exists in production and **not** in the module; `APPEALED` exists in the module and not in
production. Dropping the module in would strand live rows. Cancellations are simpler: no policy exists
today at all, so `cancellation.ts` is additive — but it must call `refundEscrow`, not invent a second
money path.

### 4.5 PRIORITY 5 — Consent and privacy: **duplicate, not absent**

`recordConsent`, `withdrawConsent`, `exportMyData`, `deleteMyAccount` and a **scheduled**
`applyRetentionPolicy` all exist and write `users/{uid}/consents/{version}`. `consentLedger.ts` and
`dataRights.ts` would be a **second** consent store and a **second** retention engine. The integration
here is to *extend the existing documents* with `contentHash` and purpose lists, and to teach the
existing sweep about legal holds — not to add a parallel system. "Real data export, correction and
deletion workflows": export and deletion exist; **correction does not** (there is no callable to fix
stored personal data).

### 4.6 PRIORITY 6 — Safety and enforcement: **reports exist, enforcement does not**

`fileReport`, `getReportsQueue`, `resolveReport`, `getSafetyMetrics`, `getSosQueue` and the
`SafetyReportQueueSheet` all exist. What does not exist: an enforcement record, a suspension that
survives an appeal, or any binding of a report's outcome to a user's capabilities.
`setWorkerActivationStatus` flips a boolean. `incidentReporting.ts` and `enforcement.ts` are the only
implementations of real enforcement in the repo.

### 4.7 PRIORITY 7 — Administrative access: **one boolean, 16 gated callables, and 9 of them unclassified**

```
index.ts:2302  function isAdmin(context) { return checkAdminCaller(context).ok; }
               -> hasAdminClaim(token) === token.admin === true
```

**16** callables authorize through that single boolean (mapped by enclosing function, not estimated):

```
refundEscrow                (1559)   getPendingVerificationQueue  (2400)   resolveDispute            (2917)
getRefundStatus             (1735)   reviewWorkerApplication      (2506)   getDisputesQueue          (3090)
openReconciliationCase      (2326)   setWorkerActivationStatus    (2585)   getReportsQueue           (3448)
recordReconciliationEvidence(2355)   getGuarantorSubmission       (2726)   resolveReport             (3469)
                                     reviewGuarantorSubmission    (2792)   getSosDispatchStatus      (3655)
                                                                           getSafetyMetrics          (3670)
                                                                           getSosQueue               (3735)
```

Every administrator is equivalent: the KYC reviewer can also decide disputes and move money. The
`admin` claim is authentication, not authority — which is exactly what `adminRoles.ts` models and
nothing reads.

**New finding, worse than the read-audit gap.** `check_admin_audit_written.mjs` passes while classifying
only **7** of these **16**. I mapped every gate to its callable and diffed against the guard's own
lists; **nine gated callables are unclassified**:

| Unclassified | Mutates? | Writes `admin_audit`? |
|---|---|---|
| `refundEscrow` | **yes — moves money** | **no** |
| `resolveReport` | yes — closes a safety report | **no** |
| `reviewGuarantorSubmission` | yes — decides a guarantor | **yes** *(REM-077, 2026-11-24)* |
| `openReconciliationCase` | yes | **no** |
| `recordReconciliationEvidenceFingerprint` | yes | **no** |
| `getRefundStatus`, `getGuarantorSubmission`, `getReportsQueue`, `getSafetyMetrics` | read | n/a (would be legitimate if classified) |

Verified by grepping each callable's body for `admin_audit` / `buildAdminAuditRecord`: **all five
mutating ones return NO for both.** So an administrator can refund a settled escrow to themselves, or
dismiss a safety report, with nothing recording who did it.

The guard is not lying — it checks the callables it knows about. Its header says "A new admin callable
that is not listed fails the build", but these nine *predate* the guard's lists, so no build failed.
This is a **pre-existing defect on `main`**, not introduced by PR #183; it is recorded here because
INT-16 cannot honestly be called complete while it stands.

**Read-audit is the sharpest gap.** `check_admin_audit_written.mjs` requires *mutating* admin callables
to write `admin_audit` and explicitly exempts *read-only* ones:

```
check_admin_audit_written: OK (3 mutating admin callable(s) write an audit record;
                               4 read-only callable(s) classified; 7 admin-gated total)
```

The four exempted callables are `getPendingVerificationQueue`, `getDisputesQueue`, `getSosQueue`,
`getSosDispatchStatus` — i.e. **the ones that read KYC documents, dispute evidence and SOS location.**
An administrator browsing identity documents leaves no trace. `sensitiveAccess.ts` fixes this and is
called by nothing.

### 4.8 Cross-cutting: two "capability" vocabularies that are unrelated

`adminRoles.ADMIN_CAPABILITIES` = *what an administrator may do* (`kyc.document.read`,
`payment.refund`). `enforcement.RESTRICTABLE_CAPABILITIES` = *what a user may do* (`sign_in`,
`accept_job`). Both are called "capability" and they share no values. A future reader will conflate
them. The plan renames the first to `operatorCapability` and the second to `userCapability` in the
integration PR, and states the rule: **operator capabilities are granted by role; user capabilities are
revoked by enforcement.**

---

## 5. Two integration traps that must be designed before code

### 5.1 Dispute migration is a data problem, not a schema problem

Live rows carry `reportedBy`/`reportedUserId` and statuses `RESOLVED|REJECTED|ESCALATED`. The module
uses `raisedBy`/`respondentUid` and seven statuses. A migration must (a) add the new fields **without
removing** the old ones, (b) map `ESCALATED` explicitly — it has no counterpart and cannot be silently
dropped, and (c) keep `firestore.rules:349` (`reportedBy == auth.uid`) valid during the transition, or
every in-flight dispute becomes unwritable. **This is the one place where "just wire it up" would
destroy data.**

### 5.2 The audit chain: persistence was verified, but one caveat remains

I probed whether `verifyChain` survives a Firestore-style round trip (reversed key order, `undefined`
fields stripped):

```
original chain ok: true
after round trip : true
```

It survives — the canonical form is order-independent and treats absent as empty. **The ledger is
therefore persistable.** The caveat: the chain is only tamper-*evident* while some reader verifies it.
A chain nobody checks is a log. A scheduled `verifyChain` job that alerts on breakage is part of the
plan, not an optional extra.

One further unresolved question: **`jobs.latitude/longitude` is optional** (`hasPinnedJobLocation()`
accepts their absence, `firestore.rules:636`). Dispatch needs a centre. So even after B1 and B2 are
fixed, a job without coordinates cannot be dispatched by radius. This is a third, smaller blocker — a
UX decision (require a location at post time) plus a rules tightening.

---

## 6. Payment regulatory blocker — escrow in Uganda

**This section is a legal triage, not legal advice, and nothing here authorises an escrow design.**

### 6.1 The distinction the brief warns about

Ordinary **mobile-money collection** (a customer authorises a debit to a merchant) is *not* the same
activity as **holding customer funds before releasing them to a third party**. The first is a merchant
payment. The second may be characterised as taking money on deposit, providing a payment service, or
operating escrow — each of which is a regulated activity in most jurisdictions, and none of which is
permitted merely because the collection step was.

In this codebase the platform holds an **escrow record**, not a bank balance: funds are collected into
the platform's merchant account and a `jobs.escrowStatus` field tracks what is owed. That is
economically equivalent to custody from the customer's point of view, whatever the ledger says.

### 6.2 Questions that must be answered, by whom

| # | Question | Who can answer | Why it blocks |
|---|---|---|---|
| Q1 | Is a marketplace that receives customer funds and later pays a provider "holding funds in custody"? | **Bank of Uganda** (written confirmation via counsel) | If yes, the model needs a licence or a partner. This can invalidate the architecture |
| Q2 | Does the MTN/Airtel merchant agreement permit *collect-on-behalf-of* and *pay-out to a third party*, or only collect-for-own-services? | **MTN MoMo** (and Airtel) commercial terms | Many merchant T&Cs forbid third-party disbursement; breaching them can freeze the merchant account |
| Q3 | Is a split/payout from the platform's float a "payment service" under the National Payment Systems Act? | **Bank of Uganda / counsel** | Determines whether the platform may hold the 10 % and disburse the balance |
| Q4 | What is the AML/KYC standard for an "accountable person" here, and does it apply? | **Financial Intelligence Authority / counsel** | Determines whether the platform must file suspicious-transaction reports |
| Q5 | Can customer funds be separated (an escrow/settlement account) rather than commingled with platform revenue? | **Provider + counsel** | Commingling is the single most cited failure mode in marketplace insolvency |
| Q6 | What is the tax treatment of funds in transit (VAT point, withholding)? | **URA / counsel** | Affects receipts and reporting |

### 6.3 What the code must **not** do until Q1–Q3 are answered

- Must not describe the model as "escrow", "held in trust", or "regulated" in UI copy.
- Must not add an automatic release timer that pays a provider from collected funds.
- Must not claim compliance on the strength of this document.

**What the code already does right:** `momoConfirmation` pull-to-verify, HMAC on the webhook,
`NEEDS_RECONCILIATION` as a first-class state, and no fabricated success. Those are the right
foundations for whichever model is approved.

**Recommended sequencing:** obtain Q1/Q2 answers **before** Priority 2 integration. A commission
migration that assumes custody is wasted if the model changes.

---

## 7. Delivery plan

Each story: id · depends on · acceptance criteria. **No story is marked DONE for having a pure core.**

### Phase A — make matching real (Priority 1, unblocks everything)

**INT-01 · Job status bridge** — bring a posted job into the dispatch vocabulary.
- *Deps:* none. *Files:* `functions/src/index.ts`, `JobStatusVocabulary.kt`, `firestore.rules`.
- *AC:* a job created by the app reaches status `POSTED` (or the runner accepts `REQUESTED`); a job in a
  terminal status is never dispatched; the rules still authorise the app's create path; a test proves
  `REQUESTED` jobs are either dispatched or explicitly excluded, and the choice is documented.

**INT-02 · Dispatch opt-in writer** — something must write `dispatchEnabled`.
- *Deps:* INT-01. *Files:* job-create callable or `firestore.rules` default.
- *AC:* a job from the app has `dispatchEnabled === true` (or the default is server-set); existing jobs
  with the field absent are **not** retroactively dispatched; a test asserts pre-existing rows are
  untouched.

**INT-03 · Require a dispatch centre** — decide what happens to a job with no coordinates.
- *Deps:* INT-01/02. *AC:* either posting requires a location, or the scheduler skips such jobs with a
  visible reason; `sweepDispatchWindows` reports the skipped count. *Business decision required.*

**INT-04 · End-to-end matching proof** — the thing that does not exist today.
- *Deps:* INT-01..03. *AC:* an emulator test creates an electrician job and a plumber + electrician
  worker, runs one sweep tick, and asserts **only** the electrician receives an opportunity, with an
  assertion that the plumber's UID appears in no attempt document. *This is the acceptance test for the
  entire priority.*

### Phase B — commission (Priority 2, gated on legal)

**INT-05 · Policy version stamped on jobs** *(no behaviour change)*
- *AC:* every new job records `pricingPolicyVersion`; historical jobs keep `null`; no fee changes yet.

**INT-06 · Swap `PLATFORM_FEE_RATE` for `resolveFeePolicy`**
- *Deps:* INT-05 **and Q1/Q2 answered**. *AC:* a job priced under a 10 % policy still validates after a
  new policy is published; a mismatched stored fee is still rejected by `momoCollection`; the existing
  pricing tests pass unchanged; **a test proves the effective rate for a legacy job is its original
  rate, not the current one.**

### Phase C — agreements (Priority 3)

**INT-07 · `job_agreements` collection + both-party acceptance**
- *Deps:* INT-01 (a job must exist in a stable state). *AC:* an agreement is created on provider
  selection with a content hash; a provider cannot start work without both acceptances; amending after
  acceptance creates a new version and never mutates the old; a test asserts the original hash is
  unchanged after an amendment.

### Phase D — disputes and cancellations (Priority 4, highest data risk)

**INT-08 · Dispute field migration** *(additive only)*
- *AC:* new fields written alongside `reportedBy`/`reportedUserId`; `ESCALATED` mapped explicitly and
  documented; every existing dispute remains readable and updatable; a test loads a legacy-shaped
  dispute and proves it still resolves.

**INT-09 · Cancellation policy + `refundEscrow` wiring**
- *Deps:* legal review of fee terms. *AC:* a cancellation produces a balanced split; money moves only
  through the existing `refundEscrow`; with the policy unapproved, **no fee is charged** and the UI says
  so.

### Phase E — consent, privacy, safety, admin (Priorities 5–7)

**INT-10 · Extend the existing consent documents** (no second store) — add `contentHash` + purposes.
**INT-11 · Legal holds in the existing retention sweep** — an open dispute freezes deletion.
**INT-12 · Data correction callable** — the missing right. *AC:* a user can correct profile fields;
every correction is audited; identity documents are not self-editable.
**INT-13 · Enforcement records** — one `users/{uid}/enforcement`; capability checks consult
`isRestrictedAt`; suspension keeps `sign_in`.
**INT-14 · Merge incident reporting into the existing reports path** — one incident store, not two.
**INT-15 · Operator roles replace the claim boolean** — `isAdmin()` becomes an `authorize(actor, cap)`
call; the claim stays as authentication only.
**INT-16 · Read-audit for sensitive access** — wrap the four exempted read callables in `readSensitive`,
persist the chain to `admin_audit`, schedule `verifyChain`.

### Phase F — required changes by layer

| Layer | Required |
|---|---|
| **Android** | status bridge (INT-01), agreement screen (INT-07), correction screen (INT-12), cancellation UI (INT-09), operator role UI (INT-15) — **all blocked locally, no JDK; validated only in CI** |
| **Backend** | 2 new collections (`job_agreements`, `enforcement`), 1 extended (`disputes`), 4 read callables wrapped, 1 policy resolver, 1 verify job |
| **Database** | additive fields + `pricingPolicyVersion`; **no destructive migration, no collection deletion** |
| **Rules** | assertions for 2 new collections; `disputes` rules updated *with* INT-08; `jobs` create tightened if INT-03 requires location — **cannot be tested here (no emulator)** |
| **Admin dashboard** | **does not exist** (§16 gap, pre-existing). Operator role model must be designed before any dashboard is built |
| **External** | MTN sandbox for INT-06 verification; Bank of Uganda answer for Q1–Q3 |
| **Legal** | cancellation terms; retention periods; escrow characterisation; consent wording |

---

## 8. Recommended sequence, and why

```
INT-01 → INT-02 → INT-03 → INT-04          ← unlocks the core loop; no legal dependency
        ↓
INT-05 → (Q1/Q2 legal gate) → INT-06       ← commission; blocked on law, not code
        ↓
INT-07 (agreements)  INT-08 → INT-09       ← INT-08 before INT-09: disputes are the data risk
        ↓
INT-10..INT-12 (privacy)   INT-13..INT-14 (safety)   INT-15..INT-16 (admin)
```

**Matching first, three reasons.** (1) It is the product. (2) It needs no legal approval. (3) Every
downstream feature is untestable without jobs that actually reach providers — an agreement on a job
nobody receives is a document about nothing.

**Commission second and gated.** The 10 % is live and wrong-but-harmless; changing it without the
legal answer risks rebuilding it twice.

**Disputes last among the money-adjacent work**, because INT-08 is the only story that can corrupt
existing rows if done carelessly.

---

## 9. What is genuinely ready vs. what must happen before launch

**Ready now (verified this audit):** the matching *engine* (204 tests), availability + geohash
publication (wired), opportunity push and atomic acceptance (wired), the payment collection/verify/
release/refund path with HMAC and pull-to-verify, consent capture + export + erasure, the retention
sweep, the reports queue, and the 12 policy cores as reviewed logic.

**Must happen before launch:**
1. INT-01/02 — otherwise matching never fires (functional blocker, not a nice-to-have).
2. Q1–Q3 legal answers — otherwise the payment model may be unlawful.
3. INT-08 — otherwise dispute integration corrupts live data.
4. INT-15/16 — otherwise every administrator is omnipotent and unlogged.
5. An admin dashboard — does not exist.

**Nothing in this audit was merged, deployed, transacted, or written to a database.** PR #183 requires
no action from me; it is already merged, and this plan is how its contents stop being inert.

---

*Every claim above cites a file and line, or a command and its output. The two claims I could not
verify positively — the 219 integration tests and the 803 Android tests — are marked as running only
in CI, because they do not run here.*

## Follow-up — INT-008 on the current working tree (2026-11-24)

The audit above is a historical snapshot; the current branch now dual-writes `jobRef`/`raisedBy`/
`respondentUid` beside `jobId`/`reportedBy`/`reportedUserId`, reads either shape with fail-closed handling
for contradictory job bindings, and maps `ESCALATED` to `APPEALED`. Filing-duplicate and retention-hold
queries include the legacy active statuses. The Functions build and full Node unit/callable suite
(2,949/2,949) pass, including 43 focused adapter/resolution/retention tests and 14 dispute-client boundary
cases. The Firestore handler/emulator assertions were not run locally because the Firebase CLI was absent,
but PR #280 CI executed them successfully, along with the other required checks; the PR is merged and
`prd.json` records INT-008 as DONE. Owner decision D-2026-11-24-85 confirms the alias names and scopes
“no field is deleted” to migration/backfill preservation of existing collections and legacy/schema fields;
targeted appeal-overturn cleanup of transient resolution fields remains allowed. No historic row backfill,
payout behavior, deployment, or financial action was performed in this follow-up.

## Follow-up — limited admin web integration on the active branch (2026-11-24)

The original audit's statement that an admin dashboard “does not exist” describes its earlier baseline. The
current tree contains a limited, read-only web prototype and scoped queue callables for engineering review;
this supersedes that statement only as to source existence. It is not an approved or deployed operational
portal. The approved technical architecture/access model and named operator authorization remain pending;
no live operator claims were provisioned. Preserve `ADMIN-001` as **UNVERIFIED**, `AUDIT-ADMIN-WEB` as
**BLOCKED**, and `REM-132` as **IN_PROGRESS**.

Backend authorization recognizes eight roles; the separate dashboard callable allowlist accepts five. The
queue callable is read-only, applies Firestore field masks and response projections, requires an approved
purpose for dispute reads, and records sensitive reads fail-closed before returning data. The five pinned
party-scoped reads retain requester/job-owner/payer/SOS-party access; their administrative alternatives run
`checkAdminCaller` (including the signed Firebase MFA claim) before `actorCan` evaluates the capability.

Current static results: the capability guard finds 47 callable surfaces across 22 capabilities, zero flat-
claim administrative gates, and five party-scoped callables; the audit guard reports 17 mutating callables,
18 disclosing reads, 12 classified read-only callables, and 53 admin-gated callables. Both self-test suites
pass. The PRD parses and the documentation/status/traceability/index/rules-admin-gating checks pass.
Emulator verification and deployment were not performed; these results do not establish operational or
production acceptance.
