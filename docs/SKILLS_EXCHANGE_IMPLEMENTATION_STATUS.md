# Skills Exchange — Complete Implementation Status Audit

**Date:** 2026-11-24
**Audited at:** branch `arena/15535ed2-skills-exchange`, HEAD `09c1c77`; `main` @ `517a19c`
**Mode:** AUDIT ONLY. No feature implemented, no behaviour changed, no rules or payment logic edited,
no database migrated, nothing deployed, no transaction made, no PR created or merged.

Every finding below cites a file and line, or a command and its output. Where I could not run
something, it says so.

---

# PART 1 — THE FIVE ANSWERS

## 1. How much of Skills Exchange is genuinely implemented and verified?

**No honest percentage exists, and any single number would mislead you.** The reason is structural: the
repository contains ~229 PRD stories, 58 Cloud Functions and 113 Kotlin files, and the parts have very
different degrees of readiness. A weighted percentage would require me to invent weights.

What I can state as measured fact:

| Layer | State | Evidence |
|---|---|---|
| Backend logic (pure cores) | **Strong** | 944 pure-core tests + 19 callable tests pass locally, now |
| Security rules | **Strong, never deployed** | 112 rules declarations pass in the emulator (CI only) |
| Android app | **Compiles and tests in CI; never run on a device by me** | 803 `@Test` declarations; 11/11 CI checks pass |
| Deployed system | **Zero** | 122 deploy runs, **every one skipped the deploy step** |
| End-to-end user flows | **No evidence for any of them** | No device test, no Firebase project, no sandbox call |

So: **the code is far more complete than the product is.** Two-thirds of the way through this audit I
found that a documented "blocker" (KYC submission) is real, and that roughly 1 in 4 backend modules is
reachable from the app. The honest answer is closer to "about half the *engineering* is done and almost
none of the *operation* is" — but that sentence is a judgement, not a measurement, and I have labelled
it as such.

## 2. The 10 most important things still missing

1. **Nothing has ever been deployed.** Rules that were never applied protect nothing. (§M)
2. **Workers cannot submit KYC from the app**, so approval targets a document that never exists. (§B)
3. **The matching engine cannot fire** — status mismatch + `dispatchEnabled` never written. (§C)
4. **Nine admin callables bypass the audit guard**, including money-moving `refundEscrow`. (§L)
5. **An audit write is swallowed on failure**, so a money decision can succeed unaudited. (§L)
6. **No user blocking** anywhere in the product. (§G/I)
7. **No age confirmation and no arbitration for prohibited services.** (§J)
8. **The hardcoded 10 % commission is still what charges**, and it is unversioned. (§F)
9. **No receipts** for payments. (§F)
10. **A legal document is not legal compliance** — ToS/Privacy/consent exist as copy, none reviewed. (§J)

## 3. What must be fixed before inviting real clients and workers?

Deploy the backend and rules (item 1); fix KYC submission (2); fix the audit bypasses (4, 5); add
blocking (6); add age confirmation (7); then run one supervised pilot job end to end on a device.
Until 1 and 2 are done, **a real worker cannot complete verification and no money can be charged
against deployed rules** — so the app is not invitable.

## 4. What must be resolved before accepting real payments?

Four things, in order: (a) **UGA/BoU escrow characterisation** — see `docs/legal/UGANDA_COMPLIANCE_REGISTER.md`
Q1–Q3; (b) **a versioned commission policy** replacing `pricing.ts:6`; (c) **audited, admin-gated refunds**
(§L); (d) **MTN sandbox verification** of collection → confirmation → release → refund. Real money must
not move until (a) is answered in writing.

## 5. The exact next task we should start with

**`REM-001`-successor: deploy `firestore.rules`, indexes and functions to a real Firebase project.**
It is one workflow run, blocked only on a service-account secret you must provide, and **every other
fix is unverifiable until it is done** — you cannot test KYC approval, matching or payments against
rules that were never applied.

---

# PART 2 — PROJECT STATE ESTABLISHED

| Fact | Value | How verified |
|---|---|---|
| Branch | `arena/15535ed2-skills-exchange` @ `09c1c77` | `git log` |
| `main` | `517a19c` (PR #183 merged) | `git log origin/main` |
| Uncommitted changes | **none**; 0 untracked | `git status --porcelain` |
| My audit commits ahead of main | 1 (`09c1c77`) | `git log origin/main..HEAD` |
| `prd.json` | 229 stories: 157 DONE, 26 IN_PROGRESS, 21 VERIFICATION_PENDING, 9 UNVERIFIED, 16 NOT_STARTED | python load |
| Docs preserved | `prd.json`, `requirement_file.md` (990 lines), `AGENT_STATE.md`, `TASKS.md`, `CHANGELOG.md`, `DECISIONS.md` — **read only, not modified this pass except PRD additions noted in §3** | `wc -l` |

**Note on my own prior claims.** An earlier report said "nothing ever deployed" — I have now *proved*
it rather than inferred it (§M.1), and the proof is stronger than what I had.

---

# PART 3 — AREA-BY-AREA AUDIT (A–M)

Status vocabulary used exactly as requested.

## A. Accounts and authentication

| Item | Status | Evidence |
|---|---|---|
| Google sign-in | **IMPLEMENTED AND VERIFIED** (unit) | `FirebaseService.kt:1002,1058` `GoogleAuthProvider.getCredential`; Android tests in CI |
| Phone auth + OTP | **IMPLEMENTED BUT NOT FULLY VERIFIED** | `sendOtp`/`verifyOtp` callables; `FirebaseService.kt:1032`. Emulator has an "Auth emulator (OTP → real UID)" CI job that **passes**. No real SMS sent |
| Registration/login | **IMPLEMENTED BUT NOT FULLY VERIFIED** | Compose tests; CI green |
| Client/worker roles | **IMPLEMENTED BUT NOT FULLY VERIFIED** | `SkillsExchangeViewModel.kt:212` `userRoleMode`; `:500` derives `WORKER`/`CLIENT` |
| Role switching | **IMPLEMENTED AND VERIFIED** (unit) | `WorkerAuthorizationSecurityTest.kt` in CI |
| Account recovery | **PARTIALLY IMPLEMENTED** | Firebase password reset only; no in-app recovery flow found |
| Logout | **IMPLEMENTED** | `revokeMyTokens` + `clearMyPushTokens`; `check_logout_clears_account_tables.mjs` passes |
| Suspension | **BROKEN (§L.4)** | `setWorkerActivationStatus` is a boolean flip with a swallowed audit; no enforcement record survives an appeal |
| Deletion | **IMPLEMENTED BUT NOT FULLY VERIFIED** | `deleteMyAccount`; `accountDeletion` tests; Storage purge never run against a real bucket |

## B. Worker registration and verification — **the most serious functional gap**

| Item | Status | Evidence |
|---|---|---|
| Worker profile creation | **IMPLEMENTED** | provider catalogue rows; rules `allow create` |
| Skill/category selection | **IMPLEMENTED** | 125-service taxonomy, `ServiceTaxonomyValidationTest` |
| **Identity verification submission** | **BROKEN — no client writes it** | `uploadKycDocument` is **defined and never called** from any production file |
| Guarantor information | **IMPLEMENTED AND VERIFIED** (core) | `guarantorIntake`/`guarantorRisk` tests; consent receipt enforced (`index.ts:3205`) |
| Documents/certificates | **PARTIALLY IMPLEMENTED** | `uploadQualificationEvidence` **is** called (`AccountComplianceDialog.kt:852`); KYC photos are not |
| Admin verification/approval | **BROKEN in practice** | `reviewWorkerApplication` (`index.ts:2541`) calls `.update()` on `worker_kyc/{uid}`. Since nothing creates that document, `update()` throws in production. Field names also differ (`status` written vs `kycStatus` allowed by rules) — but **this specific mismatch is handled**: `isWorkerKycApproved()` reads both spellings and `check_kyc_vocabulary.mjs` pins it |
| Rejection reasons | **PARTIALLY IMPLEMENTED** | `reviewFeedback` written; notification sent; no appeal path |
| Appeals | **BUILT BUT NOT INTEGRATED** | `enforcement.ts` models appeals; nothing calls it |
| Verified-status enforcement | **IMPLEMENTED — and load-bearing** | `firestore.rules:259-264`: a quote cannot be created unless `isWorkerKycApproved()`. Combined with the gap above, **a worker can never legitimately quote** |

> **This is the single most important finding in the audit.** Verification is the gate for quoting,
> and the submission half of it is missing. That is why I place it second only to "nothing is deployed".

## C. Job creation and matching — **the engine is real; the loop is dead**

Traced end to end. The requested chain, with what I actually found at each hop:

| Hop | State | Evidence |
|---|---|---|
| Client creates job | **WORKS** (writes `REQUESTED`) | `JobStatusVocabulary.kt:98` maps `POSTED → "REQUESTED"`; `firestore.rules:664` requires `status == 'REQUESTED'` on create |
| Job status reaches the dispatcher | **BROKEN** | Sweep queries `where("status","==","POSTED")` (`index.ts:6138`); runner accepts only `{POSTED, QUOTING}` (`dispatchRunner.ts:105`). **No code maps REQUESTED→POSTED** |
| `dispatchEnabled` written | **NOT IMPLEMENTED** | Android only **reads** it (`FirebaseService.kt:567`); no server writer. Sweep requires `dispatchEnabled == true` |
| Matching finds workers | **WORKS** (when reached) | `matching/` 204/204 tests |
| Notification sent | **IMPLEMENTED** | `buildOpportunityNotice` + push helper; FCM delivery unverified (no project) |
| Worker responds | **IMPLEMENTED** | `acceptDispatch`/`declineDispatch` transactional callables |
| Client sees response | **IMPLEMENTED** | `CustomerMatchingState.kt` reads server-written values |

Specifically requested checks:

| Question | Answer | Evidence |
|---|---|---|
| Electrician job → only electricians? | **The filter is correct but is never reached** | `eligibility.ts:132-143`; test asserts an electrician is excluded from a plumbing job (`matchingEligibility.test.mjs:97-102`) |
| Can plumbers/mechanics receive it? | **Not via dispatch** — it never runs. Via the quote feed, skill filtering happens **client-side**, not in the query | no `whereEqualTo("category")` in `FirebaseService.kt` |
| Skills checked server-side? | **Yes in the engine** (`hasSkill`), **not in the feed query** | as above |
| Suspended/unverified/unavailable excluded? | **Yes in eligibility** (11 exclusion reasons incl. `SUSPENDED`, `STALE_LOCATION`), **but suspension data is not produced** because `enforcement` is unwired | `matching/eligibility.ts` |
| District/distance/GPS/availability? | **Yes** — geohash + radius ladder + `isAvailable` | `geohash.ts`, `dispatch.ts`, candidate query at `index.ts:~5966` |
| Scheduled dispatch executes? | **The schedule exists** (`sweepDispatchWindows`, every 1 min) but matches nothing | `index.ts:6113` |
| `dispatchEnabled` written by a real flow? | **No** | §C above |
| REQUESTED vs POSTED fixed? | **No** | §C above |
| Jobs without coordinates? | **Not handled** — `hasPinnedJobLocation()` accepts their absence, so such a job cannot be radius-dispatched and nothing reports why | `firestore.rules:636` |
| Duplicate notifications prevented? | **Yes** | attempt records + `shouldNotifyWorker`; `dispatchRunner` tests |
| Failed notifications retried? | **PARTIALLY** — bounded provider retry exists; no dead-letter for opportunity push | `providerRetry.ts` |
| Reliable record of who was targeted and why? | **Yes** — `dispatch_attempts` with exclusion reasons | `matching/persistence.ts` |

## D. Location and privacy

| Item | Status | Evidence |
|---|---|---|
| Permission requests | **IMPLEMENTED** | `LocationHelper.hasLocationPermission` used at `MainScreen.kt:143,172`, `OnboardingScreen.kt:170` |
| Denial handling | **IMPLEMENTED (degrades)** | permission check precedes every location read; map falls back to list |
| Manual location entry | **PARTIALLY** | `searchLocalPlaces` exists; district vocabulary |
| Worker location publishing | **IMPLEMENTED AND WIRED** | `publishWorkerLocation` called at `FirebaseService.kt:522`; writes geohash `index.ts:5793` |
| Geohash + radius | **IMPLEMENTED** | `matching/geohash.ts`, 204 tests |
| Update frequency | **IMPLEMENTED** | `publishIntervalMs` returned by server |
| Exact-location visibility gate | **BUILT BUT NOT INTEGRATED** | `locationPrivacy.maySeeExactLocation` imported by **nothing** |
| Home address protection | **IMPLEMENTED (rules)** | `REM-010`: job reads limited to owner/assigned/admin (`firestore.rules:647`) |
| Location access authorization | **PARTIALLY** | rules gate job reads; no per-field gate for coordinates |
| Deny permission | **Handled** | as above |

## E. Quotes, agreements, job management

| Item | Status | Evidence |
|---|---|---|
| Worker quotes | **IMPLEMENTED** | `job_quotes` create rule requires KYC approval (`firestore.rules:259`) |
| Client accepts quote | **IMPLEMENTED (client-side)** | `respondToQuote` (`SkillsExchangeRepository.kt:1492`); **no server callable validates acceptance** |
| Agreed price becomes charge | **PARTIALLY — proven once** | PR #60 item N1 fixed it (`c2a8f1e`); `pricing.ts` validates stored `laborTotal`/`grandTotal` |
| Materials/extra charges | **IMPLEMENTED** | material advance callables |
| Descriptions/deadlines | **IMPLEMENTED** | job fields |
| **Digital job agreements** | **NOT IMPLEMENTED** | `jobAgreement.ts` exists, imported by nothing, no collection, no screen |
| Amendment history | **NOT IMPLEMENTED** | as above |
| Status transitions | **IMPLEMENTED (rules-enforced)** | state machine branches in `firestore.rules`; `check_job_status` guards |
| Completion confirmation | **IMPLEMENTED** | proof photo + server-confirmed release |
| Arrival / doorstep PIN | **IMPLEMENTED** | `registerDoorstepPin`/`verifyDoorstepPin`; salted hash, constant-time compare |
| Job history | **IMPLEMENTED** | Room + Firestore |

## F. Payments and commissions

| Item | Status | Evidence |
|---|---|---|
| MTN MoMo integration | **IMPLEMENTED, NEVER EXERCISED** | `momoCollection.ts`, `momoDisbursement.ts`, `momoConfirmation.ts` |
| Sandbox vs production | **UNVERIFIED** | config exists; no credential; no call ever made |
| Collection request | **IMPLEMENTED** | `createMoMoCollection` (`index.ts:309`) |
| Payment verification | **IMPLEMENTED — well designed** | pull-to-verify; webhook body untrusted; `NEEDS_RECONCILIATION` first-class |
| Transaction references | **IMPLEMENTED** | `externalId` |
| Duplicate payment protection | **IMPLEMENTED** | idempotency checked **before** any provider call (`momoCollection.ts:22`); duplicate → refund-only path |
| Failed payment handling | **IMPLEMENTED** | `FAILED`/`NEEDS_RECONCILIATION`; `reconcilePayments` |
| **Receipts** | **NOT IMPLEMENTED** | no receipt document type; only *consent* receipts exist |
| Refunds | **IMPLEMENTED** | `refundEscrow`, `getRefundStatus`, `reconcileRefunds` (scheduled) |
| Escrow/holding funds | **IMPLEMENTED technically, LEGALLY UNRESOLVED** | see §5 of `PR183_INTEGRATION_AUDIT.md` |
| **Commission calculation** | **BROKEN (hardcoded)** | `pricing.ts:6` `PLATFORM_FEE_RATE = 0.1`; `:43` `Math.floor(labor / 10)`. `commission.ts` imported by **nothing** |
| Actual production rate | **10 % of labour, hardcoded** | as above |
| Reconciliation | **IMPLEMENTED** | `reconcilePayments`, `reconcileRefunds`, `openReconciliationCase` |
| **Admin refund authorization + audit** | **PARTIALLY BROKEN** | `refundEscrow` requires `hasAdminClaim` (correct) but writes **no** `admin_audit` record (§L) |

**Requires MTN/BoU confirmation before implementation:** per-transaction limits, whether the merchant
agreement permits third-party payout, refund/deposit semantics, and whether holding customer funds is
custody. Not answerable from code.

## G. Messaging and notifications

| Item | Status | Evidence |
|---|---|---|
| Client↔worker messaging | **IMPLEMENTED** | `jobs/{id}/messages`; rules at `firestore.rules:774` |
| Correct participants | **ENFORCED** | `isJobParticipant(jobId)` read gate; sender bound to `senderId` |
| Delivery | **IMPLEMENTED** (Firestore) | snapshot listener, bounded to last 200 |
| Push notifications | **IMPLEMENTED** | `registerPushToken`; FCM unverified (no project) |
| Unread indicators | **PARTIALLY** | `check_notification_read_state` guard exists; UI partial |
| **Blocking** | **NOT IMPLEMENTED** | `grep "blockUser\|blockedUsers\|fun block"` → **nothing** |
| Reporting abusive messages | **PARTIALLY** | `fileReport` exists; no message-level action |
| Evidence preservation | **PARTIALLY** | `dataRights`/legal holds exist, unwired; no hold is ever created |
| Permission/failure handling | **IMPLEMENTED** | `clearMyPushTokens`, suppressed-permission reporting |

## H. Disputes, cancellations, refunds

| Item | Status | Evidence |
|---|---|---|
| Dispute submission | **IMPLEMENTED** | `syncDisputeToFirestore` (`FirebaseService.kt:1366`); rules require `reportedBy == auth.uid` |
| Evidence uploads | **IMPLEMENTED** | `evidenceUrlsCsv` |
| Notify both parties | **IMPLEMENTED** | notifications on resolve |
| Admin investigation | **IMPLEMENTED** | `getDisputesQueue`, `AdminDisputeArbitrationSheet` |
| Decisions | **IMPLEMENTED** | `resolveDispute`; `validResolutions = ["RESOLVED","REJECTED","ESCALATED"]` (`index.ts:2932`) |
| **Appeals** | **BUILT BUT NOT INTEGRATED** | `disputeWorkflow` models `APPEALED`; live path has none |
| Partial completion disputes | **PARTIALLY** | `REFUND_PARTIAL` supported in resolve |
| Disputed payment handling | **PARTIALLY** | refund path exists; no automatic freeze of release |
| Cancellation by client/worker | **PARTIALLY** | `CANCELLED` status; **no policy, no fee logic** |
| Refund eligibility/processing | **PARTIALLY** | `refundEscrow` works; eligibility is an admin judgement, undocumented |
| **`disputeWorkflow` integrated?** | **NO — and it must not be swapped in naively** | live uses `reportedBy`/`RESOLVED|REJECTED|ESCALATED`; module uses `raisedBy`/7 statuses. `ESCALATED` has no counterpart. Migration required (INT-008) |

**I did not rename or overwrite any field or status.** This document is the only artifact.

## I. Safety and user protection

| Item | Status | Evidence |
|---|---|---|
| Report a user | **IMPLEMENTED** | `fileReport` |
| Report an incident | **PARTIALLY** | `reports.ts` triage; `incidentReporting.ts` unwired |
| **Block a user** | **NOT IMPLEMENTED** | zero matches in 113 Kotlin files |
| Emergency assistance (SOS) | **IMPLEMENTED** | `triggerSosAlert` (`SkillsExchangeRepository.kt:2448`); dispatch trigger + emulator tests in CI |
| Client protection | **PARTIALLY** | evidence + PIN + report |
| Worker protection | **PARTIALLY** | same, weaker (no blocking) |
| Fraud reporting | **PARTIALLY** | generic report only |
| Harassment reporting | **PARTIALLY** | generic report only |
| Suspension | **PARTIALLY** | boolean; no enforcement record, no expiry |
| **Appeals** | **NOT IMPLEMENTED in the live path** | module only |
| Evidence retention | **PARTIALLY** | retention sweep runs; no legal holds |

## J. Legal, privacy and consent

| Item | Status | Evidence |
|---|---|---|
| Terms & Conditions | **DOCUMENTATION ONLY (in-app copy)** | `strings.xml:73` `legal_body_consent_here`; no reviewed legal text in repo |
| Privacy Policy | **DOCUMENTATION ONLY** | via `ROPA.md`; not a published notice |
| Liability limitation / disclaimers | **DOCUMENTATION ONLY** | copy only |
| Acceptance before collection | **IMPLEMENTED** | `recordConsent`; `index.ts:3215` rejects a superseded version |
| Consent timestamp + version | **IMPLEMENTED AND ENFORCED** | `CONSENT_VERSION` compared server-side; `check_consent_version.mjs` |
| Optional marketing consent | **IMPLEMENTED (2026-11-24, REM-098)** | `OPTIONAL_CONSENT_KEYS` in `compliance.ts` is a set separate from `REQUIRED_CONSENT_KEYS`, and `buildConsentRecord` accepts an `optional` map validated against it. `recordConsent` records a grant **or a refusal** (`{granted, decidedAt}` — a refusal is a decision, not an absence, and the two are stored differently). An unknown purpose is **refused**, never silently dropped: a consent the client believes it recorded and the server did not is the worst failure mode in a consent system. `optionalGranted()` is the only way to consult a grant and returns false for refused, absent and never-asked alike, so nothing can be sent on the strength of "not asked". Each purpose is written on its own dotted path, because `{merge: true}` merges at the top level and would otherwise erase a second decision; that is proven by a probe, not asserted. Withdrawal is purpose-scoped: `withdrawOptionalConsent` stops marketing and **leaves the required consent and the account intact**, because making someone give up their standing to stop a category of message is the bundling §7 forbids — and a required purpose through that path is refused. Reachable: the privacy sheet has a "Stop marketing messages" control beside (not instead of) "Withdraw my consent". Evidence: 12 pure-core tests (`compliance.test.mjs`), 10 callable tests (`callables/optionalConsent.test.mjs`), and `scripts/check_consent_claims.mjs`, which fails if this row overstates the code either way. Not yet exercised end to end: no marketing message is sent by any code, so nothing reads `optionalGranted()` in production yet. |
| Data access/export | **IMPLEMENTED** | `exportMyData` |
| **Data correction** | **NOT IMPLEMENTED** | no callable to correct stored personal data |
| Account deletion | **IMPLEMENTED** | `deleteMyAccount` + Storage purge |
| Data retention | **IMPLEMENTED (sweep runs)** | `applyRetentionPolicy` scheduled; periods are **placeholders** |
| Privacy controls | **PARTIALLY** | consent + export + delete; no granular toggles |
| **Age confirmation** | **NOT IMPLEMENTED** | zero matches for `ageConfirmed`/`isAdult`/`over18` |
| **Prohibited services** | **NOT IMPLEMENTED** | no policy list, no enforcement |
| Professional licensing requirement | **NOT IMPLEMENTED** | no licence field or check |

> **Requires a Ugandan lawyer:** DPIA, registration as a data collector, breach-notification period,
> cross-border transfer basis, ToS enforceability, worker classification, and whether prohibited-service
> and age gates are legally required as implemented. A consent checkbox is not a lawful basis.

## K. Reviews and ratings

| Item | Status | Evidence |
|---|---|---|
| Only participants can review | **IMPLEMENTED** | `submitRating` reads `postedByUid`/`assignedProviderUid` (`index.ts:3530-3535`) |
| One review per participant per job | **IMPLEMENTED — well built** | `ratingDocumentId = ${jobId}_${raterUid}`; `create()` prevents duplicates at storage layer |
| **Review moderation** | **NOT IMPLEMENTED** | `reviewModeration.ts` unwired; no hide/restore path |
| Reporting abusive reviews | **NOT IMPLEMENTED** | no report type for a review |
| Provider responses | **NOT IMPLEMENTED** | no response field |
| Fake-rating protection | **PARTIALLY** | participant check + create(); no velocity/anomaly check |

## L. Admin dashboard and security

### L.1 The gated-callable verification you specifically asked for

I wrote a probe that maps each gate to its enclosing callable, then checked each body for Firestore
writes and for an audit record. **15 gated callables** — and I am correcting my own earlier report,
which said 16. The corrected figure comes from the probe below, not from counting by hand:

```
gated callables: 15
```

(An earlier count of 16 included a line where `isAdmin(context)` appears as part of an *authorization
condition* inside `getSosDispatchStatus` rather than as a gate on the callable itself. 15 is the number
the closing-brace-aware probe produces and the one I trust.)

| Callable | Gate form | Writes? | Audit record? |
|---|---|---|---|
| `getDisputesQueue` | `isAdmin()` | — | no (read) |
| `getGuarantorSubmission` | `authorizeAdmin` | — | no (read) |
| `getPendingVerificationQueue` | `isAdmin()` | — | no (read) |
| `getRefundStatus` | claim | — | no (read) |
| `getReportsQueue` | `authorizeAdmin` | — | no (read) |
| `getSafetyMetrics` | `authorizeAdmin` | — | no (read) |
| `getSosQueue` | `isAdmin()` | — | **yes** |
| `openReconciliationCase` | `authorizeAdmin` | **yes** | self-attributed (`openedBy`) *(REM-078)* |
| `recordReconciliationEvidenceFingerprint` | `authorizeAdmin` | **yes** | self-attributed (`recordedBy`) *(REM-078)* |
| **`refundEscrow`** | claim | **yes — moves money** | **yes** *(REM-078)* |
| `resolveDispute` | `isAdmin()` | yes | yes |
| `resolveReport` | `authorizeAdmin` | yes | **no** |
| `reviewGuarantorSubmission` | `authorizeAdmin` | yes | yes *(REM-077)* |
| `reviewWorkerApplication` | `isAdmin()` | yes | yes |
| `setWorkerActivationStatus` | `isAdmin()` | yes | yes |

**Mutating and unaudited: 0.** `resolveReport` was the last, until 2026-11-24 (REM-080): it stored the
operator on the report itself as `triagedBy`, which `decideTriage` refuses to build without, so the
decision was attributed — but the only copy of that uid outside the report was a `console.info` line.
It is now a checked `SELF_ATTRIBUTED` entry.

`applyRetentionPolicy` was the last name in `KNOWN_UNAUDITED`, on the argument that a scheduled
anonymisation sweep has no operator to name. That argument was half right and the half it missed is the
one that matters: no human ordered the erasure, but an auditor asking about one is asking WHICH record and
under which policy row, and both existed (`sensitiveAccess.AUDIT_ACTIONS` had declared `RETENTION_DELETE`
since it was written, called by nothing). It now writes one immutable line per destroyed document to
`retention_deletions` (REM-085), and `KNOWN_UNAUDITED` is empty.

Five became one on 2026-11-24:

- `reviewGuarantorSubmission` (REM-077) approved or rejected a worker's guarantors, wrote NIN
  fingerprints and notified the worker with no `admin_audit` row, while the vocabulary already held
  `KYC_APPROVE`/`KYC_REJECT`/`KYC_RESUBMIT`. It now writes conditionally on the version read, attributes
  the decision, and rolls it back -- recording the failed attempt -- if the audit cannot be written.
- `refundEscrow` (REM-078) moved money and was **invisible to the guard entirely**: it gates with
  `requireCapability(context, "payment.refund")`, a spelling the guard did not match, so it fell outside
  every category. There was also no `REFUND` action to record. Both are fixed; the refund is audited
  after the provider claim (which is what prevents a duplicate refund) and fails loudly saying the
  refund stands if the record cannot be written.
- `openReconciliationCase` and `recordReconciliationEvidenceFingerprint` (REM-078) write new records that
  name their own author (`openedBy` / `recordedBy`). They are now in a checked category rather than an
  unchecked gap.

The guard moved all of them out of `KNOWN_UNAUDITED`, which is now **empty**, and
`check_admin_audit_written.mjs` enforces each category.

A sixth apparent hit — `getDisputesQueue` — was a **false positive in my own probe**: the match was
`seen.add(doc.id)` on a JavaScript `Set`, not a Firestore write. I checked it rather than reporting it.

**`refundEscrow` was the worst of the five: it moved money and left no attribution.** Closed by REM-078.

Separately, the six **read-only** callables (`getPendingVerificationQueue`, `getGuarantorSubmission`,
`getRefundStatus`, `getReportsQueue`, `getSafetyMetrics`, `getDisputesQueue`) read KYC documents,
guarantor identity data, refund state and dispute evidence and left **no read record at all**. That was
true when written; `getDisputesQueue` now records its reads through `recordSensitiveRead` and is the one
entry in `MUST_AUDIT_READ`. The other five still disclose private data without a read record, and are
listed as `READ_ONLY` on the argument that they disclose counts or single documents rather than the
bulk statements `getDisputesQueue` returns -- an argument a reviewer should test, not accept.

### L.2 Why the guard did not catch them — the mechanism

*This subsection describes the guard as it was when the audit was written. The mechanism was worse than
the sentence below, and it has since been fixed -- read REM-078 before relying on any number here.*

`scripts/check_admin_audit_written.mjs` detected a gated callable only by matching the literal string
`isAdmin(context)` inside the body. Callables gated by `authorizeAdmin(context)` were invisible; so were
callables gated by `requireCapability(context, ...)`, which is how `refundEscrow` escaped. A later pass
added `authorizeAdmin` and then `requireCapability`, and also found that the matcher's `[\s\S]*?` was
unbounded, so a scheduled function was classified against the body of the next `onCall` -- `reconcilePayments`,
a pubsub stub returning `null`, was reported as admin-gated this way.

**Current fact:** the guard sees **22** gated callables -- it recognised four gate spellings, not the two
this subsection names, and `checkAdminCaller(context)` was still invisible. It checks **7 mutating** and
**1 disclosing**, classifies **9 read-only**, **3 self-attributed** and **2 with a dedicated audit
writer**, and leaves **0** in `KNOWN_UNAUDITED`.

The detected total is now **pinned**, because a detection regression is silent: dropping one recognition
line took the total from 22 to 19 while the guard still printed OK. Every earlier check tested what the
guard could already find, so a smaller set could never fail.

### L.3 The audit write can silently fail

*Fixed since this section was written. Recorded here because the mechanism is worth understanding, and
because the tests that now enforce the fix are named in `functions/test/callables/adminAuditFailSafe.test.mjs`.*

`recordAdminDecision` wrapped its write in `try { ... } catch { console.error(...) }`. **A failed audit
write did not fail the operation.** An administrator could refund money and the audit line's insert
failure was a console message. For an attribution control, that is backwards.

### L.4 Remaining L items

| Item | Status | Evidence |
|---|---|---|
| Admin authentication | **IMPLEMENTED, MFA-GATED** | `getAdminAccess` and privileged callable checks require Firebase's signed second-factor claim |
| **Role-based access** | **WIRED; LIVE CLAIM ROLLOUT UNVERIFIED** | 47 callable surfaces use 22 capabilities; zero administrative callables remain on the flat claim; five party-scoped reads keep ordinary party paths and gate the administrative alternative through `adminCan` |
| Admin permissions | **PARTIAL COVERAGE** | backend defines 28 capabilities; 22 are used by callable gates; role assignments in a live project are not verified |
| Worker verification | **BROKEN** | see §B |
| Dispute management | **IMPLEMENTED** | queue + resolve |
| Refund management | **CAPABILITY-GATED; ACTIONS AUDITED** | `payment.refund` gate and mutation attribution are enforced; provider/production operation remains unverified |
| User suspension | **PARTIALLY** | boolean |
| Incident investigation | **PARTIALLY** | reports queue exists |
| Audit logs | **PARTIAL AND BYPASSABLE** | §L.1–L.3 |
| Sensitive data access | **AUDIT CLASSIFICATION ENFORCED; OPERATIONAL REVIEW OPEN** | guard requires sensitive-read records for 18 disclosing callables, pins four fail-closed queue branches, and explicitly classifies 12 read-only callables |
| Admin action history | **AUDIT ATTRIBUTION ENFORCED** | 17 mutating admin callables are classified with required audit records |
| Security monitoring | **NOT IMPLEMENTED** | no anomaly detection, no alerting |
| **Admin web dashboard** | **LIMITED ENGINEERING PROTOTYPE; OPERATIONAL GAP OPEN** | read-only prototype and scoped queue callables only; no approved operational architecture/access model, named operator authorization, or deployment |

The backend authorization model recognizes eight roles. The dashboard independently allows only its five
initial roles; that allowlist does not replace the server's full role model. Keep `ADMIN-001`
**UNVERIFIED**, `AUDIT-ADMIN-WEB` **BLOCKED**, and `REM-132` **IN_PROGRESS**. No emulator acceptance,
deployment, or live role provisioning is established by this audit.

## M. Android application and production readiness

| Item | Status | Evidence |
|---|---|---|
| Screens/navigation | **IMPLEMENTED** | typed navigation; `check_typed_navigation` |
| UI functionality | **IMPLEMENTED (CI-verified compile + tests)** | 11/11 CI checks; **never run on a device by me** |
| Loading/error states | **IMPLEMENTED** | `ErrorStateView.kt`; TASK-005 fix |
| Offline handling | **IMPLEMENTED** | `PendingAction` queue + dead-letter |
| Permissions | **IMPLEMENTED** | `CALL_PHONE` removed; `check_call_permission` |
| Accessibility | **PARTIALLY** | contrast + semantics tests; **no TalkBack pass on a device** |
| Crashes | **UNKNOWN** | no crash reporting enabled; `CrashSafeReporting` scrubs only |
| Android compatibility | **CI-verified** | minSdk/targetSdk compiled |
| Build configuration | **IMPLEMENTED** | R8 release build passes in CI |
| Release signing | **IMPLEMENTED (key absent)** | `app/build.gradle.kts:49-73`; refuses to build a release without a key |
| **Firebase production configuration** | **NOT DONE** | no project; `google-services.json` absent by design |
| API keys/secrets | **CLEAN** | `secret_scan.mjs` passes; keys via Secret Manager |
| Firestore/Storage security | **IMPLEMENTED — NEVER DEPLOYED** | §M.1 |
| Production logging/monitoring | **PARTIALLY** | structured logs + PII scrubbing; no crash/APM |
| Distribution/installation | **NOT DONE** | no Play artifact, no signed AAB |

### M.1 Proof that nothing has been deployed

```
gh api .../workflows/deploy.yml/runs  -> total_count: 122
latest run steps:
  success   Refuse to deploy anything not reachable from main
  success   Check the deploy credential is configured
  skipped   Install firebase-tools
  skipped   Prepare functions and secrets
  skipped   Deploy
  success   Report that nothing was deployed
```

All 122 runs are green **because the deploy step is skipped**, not because it succeeded.

---

# PART 4 — THE 12 MODULES FROM PR #183

All 12: source exists, tests pass (263 total), **none imported by production code**.

| Module | File exists | Tests | Imported by prod? | Real callable/screen/rule? | Safe to integrate without migration? |
|---|---|---|---|---|---|
| `commission` | yes | 20 ✓ | **No** | No | **No** — jobs must first carry a policy version |
| `adminRoles` | yes | 21 ✓ | No (only `sensitiveAccess`) | No | **Yes** — additive; replaces a boolean |
| `enforcement` | yes | 26 ✓ | No (only `incidentReporting`) | No | **Yes** — additive, but must not delete data |
| `consentLedger` | yes | 19 ✓ | **No** | No | **No** — must extend existing `consents` docs, not add a store |
| `jobAgreement` | yes | 21 ✓ | **No** | No | **Yes** — new collection |
| `locationPrivacy` | yes | 26 ✓ | **No** | No | **Yes** — read-side gate |
| `disputeWorkflow` | yes | 31 ✓ | **No** | No | **NO** — field/status collision (`ESCALATED` unmapped) |
| `cancellation` | yes | 22 ✓ | **No** | No | **Yes** — additive; no policy exists today |
| `dataRights` | yes | 18 ✓ | **No** | No | **No** — must join the existing retention sweep |
| `incidentReporting` | yes | 21 ✓ | **No** | No | **No** — would create a second incident store |
| `reviewModeration` | yes | 19 ✓ | **No** | No | **Yes** — additive |
| `sensitiveAccess` | yes | 19 ✓ | **No** | No | **Yes** — verified to survive a Firestore round trip |

**4 of 12 are unsafe to integrate naively** (commission, consentLedger, disputeWorkflow, dataRights,
incidentReporting = 5 counting the incident store). Each needs a migration or an extension, not a swap.

---

# PART 5 — EVIDENCE SEPARATION

| Evidence type | What it covers | What it does **not** cover |
|---|---|---|
| **Code inspection** | every claim above with a file:line | runtime behaviour |
| **Unit tests (local, executed now)** | 944 pure-core, 19 callables — `tsc` 0 errors | anything touching Firestore, Auth, FCM, MoMo |
| **Emulator tests (CI only)** | 219 declarations: 89 handlers, 5 SOS, 112 rules, 10 storage, 3 auth | — **I cannot run these** (`java: command not found`) |
| **Android tests (CI only)** | 803 `@Test` declarations | device rendering, TalkBack, real GPS |
| **CI evidence** | 11/11 checks on PR #183; 122 deploy runs | that anything was deployed |
| **Device testing** | **NONE** | the entire user journey |
| **External provider confirmation** | **NONE** — no MTN, no BoU, no lawyer | payments, legality |

**I could not run:** emulator suites, Gradle/Android tests, any provider call, any deployment.

---

# PART 6 — CHANGES MADE BY THIS AUDIT

Two new documents plus PRD/traceability rows only:

- `docs/SKILLS_EXCHANGE_IMPLEMENTATION_STATUS.md` (this file)
- `docs/SKILLS_EXCHANGE_REMAINING_WORK.md`
- `prd.json`: **12 new stories added as NOT_STARTED/VISIBLE gaps** (see the remaining-work doc); no
  existing story's status was changed, none promoted, none deleted.
- `docs/traceability.md`: rows for those stories, `docs/DOCUMENT_MAP.md`: the two new docs.

**No functional source file was modified.** Verified by `git diff --stat` in the remaining-work
document's final section.

---

# FOLLOW-UP — INT-008 on the current working tree (2026-11-24)

The audit above is a historical snapshot, not a description of the current working tree. The limited
INT-008 integration now writes `jobRef`/`raisedBy`/`respondentUid` alongside the live fields, reads either
shape with legacy fallback, maps `ESCALATED` to `APPEALED`, and includes legacy active statuses in
filing-duplicate and retention-hold guards. This supersedes the earlier dispute-integration baseline only
for those adapter and callable paths; it does **not** establish that the full workflow/appeals feature is
complete. Owner decision D-2026-11-24-85 confirms the alias list and scopes the no-deletion criterion to
migration/backfill preservation of existing collections and legacy/schema fields; targeted appeal-overturn
cleanup of transient resolution fields remains allowed.

The Functions build and full Node unit/callable suite pass (2,949/2,949), including 43 focused
adapter/resolution/retention tests and 14 dispute-client boundary-flow cases. Firestore handler/emulator
tests were not run locally because the Firebase CLI and emulator were unavailable; PR #280 CI executed the
handler suite against the Firestore emulator and all required checks passed. INT-008 is `DONE` in `prd.json`.
No historical backfill, payout change, deployment, or financial action occurred.
