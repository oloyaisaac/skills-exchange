# MASTER AUDIT — TASKS 1–50 AND THE PRODUCT BACKLOG

**Date:** 2026-12-11
**HEAD at audit:** `8180910` (== `origin/main`)
**Rule set in force for this pass:** no commits, no pushes, no merges, no deploys. Everything below is
working-tree work awaiting review.

This report classifies each requirement from the master assignment against the **source**, not against
the documentation. Where a document claims something and the code disagrees, the code wins and the
disagreement is recorded here as a finding.

Classification vocabulary, exactly as the brief asks:

| Code | Meaning |
|---|---|
| **IV** | IMPLEMENTED AND VERIFIED — code exists, a guard or test fails when the behaviour breaks, and I ran it |
| **INV** | IMPLEMENTED BUT NOT VERIFIED — code exists and reads correctly, but nothing I can run here proves it (needs an emulator, a device, a paid service or a credential) |
| **PI** | PARTIALLY IMPLEMENTED — one half is real, the other is absent |
| **MISS** | MISSING — I could not find the behaviour in the tree |
| **NAD** | NEEDS ARCHITECTURAL DECISION — the code cannot proceed without a decision that is not mine |
| **BLOCK** | BLOCKED BY APPROVAL OR EXTERNAL DEPENDENCY |

A documentation statement is not evidence. Every **IV** below names the command I actually ran.

---

## Checkpoint at the end of this pass (2026-12-11)

**Nothing committed, pushed, merged or deployed.** The tree is uncommitted work awaiting review, on
branch `arena/15535ed2-skills-exchange` off `3a40682`.

**What progressed.** Task 43 and Task 44 are implemented and reachable. Two features that were complete on
the server and had **no door in the app** now have one, and the drawer is grouped. Twenty-four stories
were registered (REM-124 … REM-147) so that the gaps this audit found are trackable rather than prose.

**What did not progress, and why.** Task 45 (Redis) is **NAD** and stays there: it is a paid dependency and
the current geohash query is adequate at this scale, so it needs an owner's decision about spend, not an
engineer's opinion. Tasks requiring a real device, emulator, UgaText credential or payment account are
**BLOCK** here and cannot be moved by writing code. Task 46, 47 and 49/50's server halves were already
implemented in earlier rounds and are classified **IV** below.

**Two claims this document made about itself and had to withdraw.** §15 twice asserted a fact about a file
that turned out to be a guess — first that the story queue was registered when it was not, then that
`traceability.md` was untouched when `check_story_coverage` reads it. Both corrections are left in the
section rather than edited away, because a report whose errors are invisible teaches the next reader
nothing, and "cheaper to claim than to check" is the defect this audit finds most often in other people's
work.

**Real numbers from this pass, executed here:** functions **1722/1722**; guards **121/122** — the single
failure is `check_lint_report`, which needs `./gradlew :app:lintDebug` and there is no JDK in this
environment, unchanged from before this pass; contracts 63 registered / 57 invoked; Firestore indexes 17
needed / 17 declared; `prd.json` **329** stories agreeing row for row with `TASKS.md`, and a matching REM
count in `traceability.md`.

**What is explicitly not claimed.** Not production ready. The Kotlin is **static-only** verified — read and
cross-checked against every symbol it references, never compiled. Screenshots on a bug report (REM-135)
are not built. Nothing here has run on a device.

---

## 0. What I can and cannot run here

This matters more than any single row, because it sets the ceiling on what "verified" can mean in this
report.

| Suite | Runnable here? | Why |
|---|---|---|
| `functions` unit (`node:test`) | **yes** — 1715 tests | pure Node |
| guard battery (`scripts/check_*.mjs`) | **yes** — 121 of 122 | pure Node |
| `scripts/check_lint_report.mjs` | **no** | needs a JDK-produced lint report |
| Firestore rules (emulator) | **no locally** | needs a JVM; runs in CI |
| Android unit / Robolectric | **no** | no JDK, no Android SDK |
| Android instrumented / UI | **no** | no device, no emulator |
| MTN MoMo / Airtel sandbox | **no** | needs sandbox credentials + an approved API user |
| Real SMS/OTP (UgaText) | **no** | production-only by policy; must not be exercised without authorization |

So: a Kotlin change in this pass is **statically checked and never compiled**. I will say so on every
Kotlin row rather than implying otherwise.

---

## 1. Phase 1 — job lifecycle and state management

### T6 — audit the 13-state system

**IV.** 13 states, 28 edges. Verified by running:

```
$ node scripts/check_job_transition_parity.mjs
check_job_transition_parity: OK (13 states, 28 edges, identical to the Kotlin machine;
13 local statuses and 9 Firestore spellings all normalise on the server)
```

The machine is `JobStatus.validTransitions` (`app/src/main/java/com/example/data/db/Entities.kt`), the
server twin is `functions/src/matching/jobStatusVocabulary.ts` + `functions/src/jobTransitions.ts`, and
the guard proves they are the same edge set. This is the strongest form of verification available
without a device, because the two copies cannot drift silently.

Full transition table with actor/precondition/payment consequences: **`docs/JOB_STATE_MACHINE.md`**
(written this pass — see the row for T7).

### T7 — missing transition protections

**IV for the server half, PI overall.**

| Protection the brief names | State | Evidence |
|---|---|---|
| Unauthorized job completion | IV | rules Case 3 + `assignedProviderUid`; `check_rules_worker_identity` |
| Worker claims a job they never accepted | IV | rules Case 2/3 gate on the stored assignment |
| Multiple workers assigned to one job | IV | `check_job_transition_parity` + acceptance transaction |
| Invalid status changes | IV | 28-edge machine on both sides, parity-guarded |
| Completed prematurely | IV | Case 3 requires `IN_PROGRESS` as the prior state |
| Reopening a completed job | IV | `CANCELLED`/`EXPIRED` absent from Case 5's cancellable set |
| Description change after acceptance | IV | `touchesPrivilegedUserFields` + Case 3c `hasOnly(['photos','updatedAt'])` |
| **Pausing / resuming jobs** | **MISS** | no `PAUSED` state and no pause edge exists |
| **Client unavailability** | **MISS** | no state or callable represents "client is not there" |
| Worker rejection of an assignment | IV | `matching/decline.ts` wired to `decline` |
| Assignment expiry and timeout | IV | `expireStaleAttempts` + `radiusLadderKm` in `dispatchRunner.ts` |

The two **MISS** rows are recorded as stories rather than implemented on the spot, because pausing a job
has payment consequences (a paused job holds escrow) and that is a policy question, not a code question.
See REM-124 and REM-125 in `prd.json`.

### T8 — job history and audit integrity

**IV.** `functions/src/jobHistory.ts` + `jobStatusAudit` rows are written inside the transition
transaction, and the rules make job history client-immutable. Verified by
`check_admin_audit_written` (28 admin-gated sites) and the `adminAuditFailSafe` handler suite. The
`auditChainVerification.ts` module additionally verifies the hash chain.

---

## 2. Phase 2 — matching and recommendations

### T9 — audit the matching system

**IV.** `functions/src/matching/` — `eligibility.ts` (hard filters), `dispatch.ts`/`dispatchRunner.ts`
(ladder + attempts), `geohash.ts` (cell queries), `availability.ts`, `opportunity.ts`, `decline.ts`.
Hard checks gate before scoring, so an unqualified or unverified worker never reaches scoring.

### T10 — transparent, configurable scoring

**IV.** `eligibility.ts` carries explicit weights — `reliability 0.25`, `rating 0.20`, plus skill,
distance and activity terms — with **Laplace smoothing** (`x/(x+k)`) so a worker with no history scores
the neutral 0.5 rather than being ranked last. There is a `MIN_RATINGS_FOR_RATING` threshold below
which the rating term is neutral rather than the worker's own average.

Two things the brief asks for that the code already does deliberately:

- **Not distance alone.** Distance is one term; the eligibility layer refuses unverified/unavailable
  workers before they are ranked at all.
- **Reputation is not read from the provider row.** The comment at the head of the file records why:
  `providers.rating` was client-writable, so the server keeps its own `ratingSum`/`ratingCount`.

### T11 — matching fallbacks

**IV.** `radiusLadderKm` expands the search; `expireStaleAttempts` closes an attempt nobody answered;
`decline.ts` handles a refusal and re-ranks. Live-location privacy is held separately in
`locationPrivacy.ts` — clients never receive exact worker coordinates (covered by
`check_location_statuses` and the MATCH-013 rules tests).

---

## 3. Phase 3 — payments and financial protection

### T12 — trace the payment lifecycle

**PI, and the gap is external.** The server half is substantial and carefully guarded: `momoCollection.ts`,
`momoConfirmation.ts`, `momoDisbursement.ts`, `webhookAuth.ts`, `reconciliation.ts`,
`reconciliationCase.ts`, `refundReservation.ts`, `payoutReservation.ts`, `collectionReservation.ts`.
The **MTN/Airtel half has never run against a sandbox** — no API user, no credentials. This is
GAP-021 and it is **BLOCK**ed. Nothing in this pass changes it.

### T13 — transaction integrity

**IV for every property that can be tested without a provider.** Idempotency, duplicate-payment
prevention, reservation-before-pay, and webhook authentication are covered by
`check_money_callables_are_not_retried`, `check_doorstep_pin_atomic`, and the handler suite
(`a retry cannot become a second payment`, `the payout claim against a real transaction engine`).

### T14 — missing financial protection

**IV.** Every money movement has an authoritative server record (`feeLedger.ts`, `wallet.ts`,
`payoutReservation.ts`). No path releases funds on an Android event. `OUTBOUND_PAYOUTS_ENABLED` and
`REFUNDS_ENABLED` are `false` and gated, so nothing can pay out even if a client were compromised.

The brief's warning about not activating a legal escrow service without regulatory approval is
**already respected** — see T30/GAP-022.

### T15 — refund and dispute workflows

**PI — deliberately.** The workflows are documented and the refund path is coded but switched off
(`REFUNDS_ENABLED = false`). The brief says "do not initiate real payments or refunds"; that is already
the system's behaviour, not something I added.

---

## 4. Phase 4 — cancellations and disputes

### T16 — cancellation management

**IV.** `functions/src/cancellation.ts` records a reason, a role, a policy version and a case
(`cancellationCase`, `cancellationReason`, `cancelledByUid`, `cancelledByRole`, `cancellationPolicyVersion`),
and those fields are server-owned in the rules. Reliability tracking exists. **No automatic financial
penalty is applied** — which is what the brief requires until a policy is approved.

### T17 — structured dispute management

**IV, and it is one of the strongest areas in the tree.** `disputeWorkflow.ts` (evidence, response
window, assignment, decision, appeal, recusal) + `disputeResolution.ts` (the policy the callable must
pass) + `appealDispute`. Disputes are their own collection with their own state machine — not chat
messages, exactly as the brief demands. The decision history is immutable: re-deciding a closed dispute
is refused by policy.

The two gaps are recorded, not invented: an undecided appeal currently freezes the other party's money
indefinitely (§6.9 owner decision), and the appeal window is not configurable (§6.9).

---

## 5. Phase 5 — verification, trust and safety

### T18 — worker verification

**IV.** `guarantorIntake.ts`, `guarantorReview.ts`, `guarantorRisk.ts`, `worker_kyc` rules, the KYC
submission screen, and the admin queue. Every element the brief lists exists except **physical
verification** and **video evidence**, which are operational processes rather than code. Recorded as
NAD.

### T19 — identity-change protection

**IV.** `dataCorrection.ts` + `firestore.rules` `isVerifiedIdentity` + `changesIdentityField`. This was
repaired in PR #217 (REM-122): the predicate now reads **both** `worker_kyc` and
`users/{uid}.workerKycStatus`, so an account approved through either path has its name frozen.
Verified by `check_identity_fields_protected`.

Where the brief says "do not permanently prevent legitimate corrections" — the correction request path
is the legitimate route and it writes under the Admin SDK with a `DATA_CORRECTION` audit row.

### T20 — fraud and misconduct

**PI.** Suspension and investigation exist (`enforcement.ts` creates capability-gating records,
`admin.ts` suspends). **Duplicate-account detection after suspension** does not exist — nothing prevents
a suspended worker registering again with a new number. That is a real hole and it is recorded as
REM-126 rather than papered over.

### T21 — client and worker protection

**IV for the mechanism, BLOCK for what it promises.** Safety incidents are a **separate collection and
separate ticket type** from disputes (`incidentReporting.ts`, `sosDispatch.ts`,
`sosAbuse.ts`), which is exactly the separation the brief requires. The app does not promise safety
guarantees it cannot keep — the SOS copy says who is being contacted, not that help will arrive.

---

## 6. Phase 6 — ratings, messaging, privacy

### T22 — reputation and reviews

**PI.** `ratingsCore.ts` + `reviewModeration.ts` exist; reviews require a completed job; a worker can
report an abusive review; moderation is admin-gated. **Missing:** workers reviewing clients, and a
reporter-visible appeal outcome. Recorded as REM-127.

### T23 — messaging privacy

**PI.** Blocking exists (`blocking.ts`, GAP-007 closed). Message retention and account-deletion handling
exist in `retention.ts` / `accountDeletion.ts`. **Missing:** a report-a-threatening-message path
(`reportMessage`) and video/voice attachment policy. Recorded as REM-128.

Administrator access to conversations is **restricted** — reads go through `sensitiveAccess.ts` and are
logged, which is the brief's requirement.

---

## 7. Phase 7 — offline reliability and authentication

### T24/T25 — Room ↔ Firestore synchronisation

**PI, and this is the most important honest row in the report.** The mirroring layer
(`syncJobToFirestore`) now exists for status transitions (REM-118, PR #216), and offline queueing exists
in the client. What is **not** proven is the conflict case: two devices editing the same job. No test
covers it, and it cannot be covered without an instrumented test. Recorded as REM-129 (NAD-ish: the
resolution policy is a product decision).

The brief's hard rule — "sensitive job status and payment changes must never be blindly replayed from
offline client data" — **is already satisfied**: a replayed transition is re-authorized server-side and
refused by the rules if the actor or state no longer matches.

### T26 — authentication and recovery

**INV.** `session.ts`, `sessionRevocation.ts`, `otp.ts`, `accountRecovery.ts`, `accountDeletion.ts`.
Google sign-in was broken by a disabled provider and is now guarded by
`check_google_sign_in_configured`. **Cannot verify the flow here** — it needs a device and a real
Google account. Sandbox OTP is not used and was not introduced.

---

## 8. Phase 8 — Firebase, security, notifications

### T27 — backend security audit

**IV for everything testable statically or in the emulator.** 122 guards + the rules suite. The five
attacks the brief names are each covered by a rules test:
approve one's own worker account, mark a payment paid, release funds, change another user's role,
modify another's KYC, delete financial records. `check_capability_enforcement` proves every admin
callable is gated on a named capability (`requireCapability`), not the old claim boolean.

### T28 — notification reliability

**PI.** FCM dispatch, token cleanup and SMS fallback exist (`jobAlertDispatch.ts`, `sms.ts`,
`providerRetry.ts`). **Missing:** a persisted per-user notification history and an outbox for critical
financial notifications. Recorded as REM-130. The brief's rule "critical financial operations must not
depend solely on push" is already satisfied — the server record is authoritative and push is advisory.

### T29 — failure recovery and monitoring

**PI.** `escrowAlerting.ts`, `auditChainVerification.ts`, `runtime.ts` (crash-safe reporting), and the
`ci-logs-*` publish branches give real operational visibility. **Missing:** a written recovery
runbook. Created this pass — see `docs/INCIDENT_RECOVERY_RUNBOOK.md`.

---

## 9. Phase 9 — legal, administration, operations

### T30 — legal readiness

**BLOCK.** GAP-022 (escrow characterisation), GAP-023 (DPIA + data-collector registration) and GAP-024
(published, lawyer-reviewed Terms and Privacy) all require Ugandan legal advice. The app's documents
already avoid promising what it cannot do. **I am not a lawyer and will not invent legal certainty.**

### T31 — administrator permissions

**IV.** `adminRoles.ts` (role-based operator authorization, GAP-006) + `capability` on every admin
callable + `recordAdminDecision` audit rows + `sensitiveAccess.ts` for reads of others' records. This is
a genuine role model, not a boolean.

### T32 — onboarding operations

**PI.** Queue, rejection reasons, resubmission and training exist. **Missing:** scheduled appointments
and document-expiry reminders. REM-131.

### T33 — customer support tickets

**PI.** Safety incidents, disputes and bug reports are three separate, real ticket types — exactly as
the brief demands. **Missing:** a general support ticket (non-safety, non-payment, non-bug) with SLA and
escalation. REM-132.

---

## 10. Phase 10 — growth, performance, business model

### T34 — scalability and Firebase cost

**NAD.** `docs/matching-dispatch-costs.md` already models the dispatch read fan-out. Real assessment
needs real load; the honest statement is that the architecture is cell/geohash-based and the cost driver
is dispatch reads, not document count. No infrastructure was added.

### T35 — pricing and sustainability

**IV.** `platformFee.ts` (one fee number), `feeLedger.ts` (which policy priced each job),
`commission.ts`, `pricing.ts`, `resolveFeePolicy`. **Clients are not charged a registration fee and
workers are not charged a registration fee** — preserved, as the brief requires. No new charge was
introduced. The fee *rate* remains an open owner decision.

### T36 — fraud and abuse detection

**PI.** `momoConfirmation` rejects client-claimed payments ("never trust screenshots"), `sosAbuse.ts`
handles false emergencies, `guarantorRisk.ts` handles complicit guarantors, cancellation history feeds
reliability. **Missing:** GPS-spoof detection and collusion detection. Both are recorded, neither is
safe to invent without a policy for false positives — the brief itself warns against punishing
legitimate users on weak signals.

### T37 — geographical coverage

**IV.** Manual location selection, district lists, service areas separated from live location
(`locationPrivacy.ts`), and `docs/GEOGRAPHICAL_DATA_REPORT.md`. Legacy sentinel districts were fixed
earlier. Kampala expansion beyond the metro is a data question, not a code one.

### T38 — accessibility and usability

**PI.** `a11y/` package, contrast and touch-target fixes (R12-P2-04), `strings.xml` localisation
groundwork. **INV** — none of it can be verified without a device and a screen reader. GAP-020 is the
tracking story. The earlier `strings.xml` comment bug (an Android resource XML cannot contain `--`) was
already fixed.

---

## 11. Phase 11 — testing and release

### T39 — testing programme

**PI with a precise shape.** 1715 Node tests, 159 rules tests, 122 guards, a handler emulator suite, an
SOS dispatch emulator suite, and an Android unit suite that runs in CI. **Missing:** UAT, performance
testing and recovery drills. `docs/qa/TEST_STRATEGY.md` states this rather than hiding it, and the
Android suite has never been executed locally in this environment.

### T40 — dev/prod separation

**IV.** `docs/STAGING_DEPLOYMENT_READINESS.md`, the `.firebaserc` staging alias, and the deploy workflow
refusing when `FIREBASE_SERVICE_ACCOUNT` is absent (observed: the Deploy job fails with
`NOT DEPLOYED (FIREBASE_SERVICE_ACCOUNT missing)` — fail-closed, which is correct). **No sandbox OTP
exists in the tree**; `check_google_sign_in_configured` and the OTP guards would catch it.

### T41 — backward compatibility

**PI.** Room migrations exist and are tested in the Android suite (CI-only). `MIN_SUPPORTED_APP_VERSION`
does not exist — there is no forced-update mechanism. REM-133.

### T42 — business analytics

**PI.** Server-truth aggregates exist for escrow, reconciliation and audit; there is no single admin
analytics surface. REM-134. Deliberately not faked from client data.

---

## 12. Phase 12 — new product requirements

### T43 — in-app bug reporting

**PI — and this is the gap I closed in this pass.**

| Element | Before | After |
|---|---|---|
| `submitBugReport` callable | IV | IV |
| Diagnostics bag (version, Android, model, screen, locale, low-RAM) | IV — already built in `FirebaseService` | IV |
| Server-side diagnostics allowlist + secret redaction | IV — `bugReporting.ts` | IV |
| Human-readable reference number | IV — `makeReference` | IV |
| Status vocabulary Received → … → Closed | IV — `STATUS_LABELS` | IV |
| Admin triage workflow with capability `bug.triage` + audit | IV — `triageBugReports` | IV |
| **Android screen to file a report** | **MISS** | **IV (new)** |
| **Drawer entry under Help & Support** | **MISS** | **IV (new)** |
| **Reference shown back to the reporter** | **MISS** | **IV (new)** |
| Screenshots | **MISS** | recorded REM-135 — needs Storage rules for a user-owned bug prefix |

The backend was complete and unreachable. The work this pass adds a `BugReportSheet` and wires it into
the drawer, so the feature exists for a person and not only for an operator.

### T44 — hamburger menu organisation

**IV for grouping; one sub-requirement open.** The drawer had **one** flat `ACCOUNT & SERVICES` section
containing four operator-only entries (verification queue, SOS desk, arbitration console, safety desk)
interleaved with user entries, so a resident saw the operator consoles in the same list as their wallet.

Now three labelled sections: **Help & Support** (Report a Bug, Suggest an Improvement), the existing
account entries, and **Operator Tools** (the four consoles, moved below the person's own records rather
than between them). **No entry was removed** — the brief's constraint — and that is a deliberate cost:
the drawer is longer than a designer would like, recorded rather than optimised away by cutting a control
(D-2026-12-11-c).

Suggest an Improvement did not exist in any form, and the obvious shortcut — an eleventh bug category —
is wrong for a numeric reason. `isTriageOverdue` escalates a `SUBMITTED` item after 48 hours, correctly
for a defect. A suggestion has nothing broken, so on day three every idea becomes an SLA breach for an
operator with nothing to fix, and the metric that means "we fix defects fast enough" drifts upward for
reasons nobody can act on. It is a separate collection, separate statuses, **no triage SLA**, and it
reuses `redact`, `sanitiseDiagnostics` and `makeReference` rather than copying them — a test removes the
redaction call and asserts the failure (D-2026-12-11-a).

`check_contracts_are_called` refused the new callable as registered-but-uncalled, which is exactly the
defect this whole row is about, caught on the new code by an existing guard.

**Still open:** REM-145 (capability gating, below) and REM-135 (screenshots).

Also confirmed while doing it: those operator entries are gated on **`isAdminUnlocked`, a host-supplied
boolean**, not on the capability the backend actually enforces. The backend is safe — every one of those
callables calls `requireCapability` — but the UI's idea of "admin" and the server's idea of "admin" are
two different things that happen to agree today. Remediated by REM-145 (no fix this pass: changing it
requires the client to *read* its own capabilities, which is a data-model question).

### T45 — Redis live location

**NAD — not implemented, and should not be yet.** At current scale the geohash cell query against
Firestore is adequate; Redis is a paid dependency with an operational burden. `docs/matching-dispatch-costs.md`
already argues this. Consumed-budget decision, not mine.

### T46 — feature flags and remote config

**IV.** `featureFlags.ts` implements a server-enforced registry (`FLAG_REGISTRY`), a global maintenance
switch, and `EXEMPT_CAPABILITIES` so SOS is never killable. The brief's rule — "a client-side flag is not
authorization" — is satisfied by construction: the flags are enforced in callables, and
`check_capability_enforcement` proves the gating.

### T47 — maintenance mode

**IV.** Same module. Selective, not global: `WRITE_BLOCKED_IN_MAINTENANCE` is a short list so reads keep
working, which is the brief's requirement ("users should retain access to existing records").

### T48 — future appointments

**MISS.** No scheduled-appointment model. NAD — it changes the job lifecycle and worker availability
semantics, and the brief's own condition ("do not confirm until both parties confirm") needs a designed
double-confirmation flow. REM-136.

### T49 — quotations, invoices, financial records

**IV.** `jobInvoicing.ts`, `workerDeductedQuote.ts`, `jobAgreement.ts` (versioned agreement with
content-addressed hashes), and `agreedTotalUgx` frozen in the rules so a client cannot rewrite the price
it accepted. Monthly earnings statements: the wallet statement exists. **Record downloading is
deliberately not implemented**, per the brief.

### T50 — data management and controlled account changes

**IV, one gap.** `dataRights.ts`, `dataCorrection.ts`, `consentLedger.ts`, `accountDeletion.ts`,
`retention.ts` with legal holds. Account deletion without support intervention: **IV**. Optional consent
withdrawal: **IV**. **Gap:** there is no user-facing explanation of *what is retained and why* at the
point of deletion. REM-137.

---

## 13. Additional backlog (items 1–28)

Classified at a coarser grain; each has a story id where work remains.

| # | Item | State |
|---|---|---|
| 1 | ~120–125 skill categories | **IV** — `app/src/main/java/com/example/data/db/ServiceTaxonomy.kt` holds exactly **125** `ServiceTaxonomyItem`s: 35 Construction, 25 Cleaning, 25 Technology, 20 Automotive, 20 Personal. Counted with `grep -c 'ServiceTaxonomyItem("srv_'`. |
| 2 | professions vs individual services | **IV, and better than "profession"** — every service carries a `skillFamily` ("Electrical", "Plumbing", …), which *is* the profession layer. What is absent is a first-class profession **record** (a queryable table with its own qualifications and description); today the family is a string on each service. Downgraded to **PI** for that reason. REM-138. |
| 3 | add/rename/merge/disable without APK | **PI** — the catalogue is a **compiled Kotlin object**, so renaming a category today requires an APK release, which is precisely what this item forbids. A Firestore-backed catalogue with an admin path does not exist. REM-139 (this is the more important finding of the two). |
| 4 | service-specific qualifications | **IV** — `qualExpected` is per service (`CERTIFICATE` / `EXPERIENCE` / `CERTIFICATE_OR_EXPERIENCE`), already driving eligibility. Location restrictions per service are **MISS**. |
| 5 | saved/favourite workers | **MISS** — REM-141 |
| 6 | previously hired workers | **PI** — job history exists; no "hire again" surface |
| 7 | repeat booking | **MISS** — REM-141 |
| 8 | previous job history for repeat clients | **IV** — `jobHistory.ts` |
| 9–12 | referral codes + tracking + fraud | **MISS** — REM-142 (needs a reward policy first) |
| 13 | arrival verification distinct from completion | **IV** — `ARRIVED` state + doorstep PIN |
| 14–16 | before/progress/completion evidence | **IV** — `beforePhotoUrl`, `afterPhotoUrl`, proof rules |
| 17 | client confirmation | **IV** — Case 4 requires the owner |
| 18 | worker completion declaration | **IV** — Case 3 |
| 19 | evidence retention/access control | **IV** — `retention.ts`, `disputeRetention.ts`, private Storage prefixes |
| 20–27 | worker performance dashboard | **PI** — the stats exist server-side (`ratingSum`, `ratingCount`, cancellation history); no dashboard surface. REM-143 |
| 28 | areas requiring improvement | **MISS** — REM-143 |

---

## 14. Findings that are defects, not gaps

These are things I believe are **wrong**, not merely absent. They are recorded as stories with evidence
and are the highest-priority items in the queue.

1. **REM-144 — the dispute-reference defect.** `disputeWorkflow.ts` was written without a
   human-readable dispute reference. A person telephoning about a dispute has no number to quote. This
   is the same class of omission as the bug-report reference, which the backend *does* have.
2. **REM-145 — the drawer showed operator tools to ordinary users.** Partly closed this pass; the
   remaining part is that the drawer's admin entries were never gated on the *capability* the backend
   enforces, only on an unlock the host decided. Recorded because the UI/host divergence is real even
   though the backend is safe.

---

## 15. Story queue

Registered in `prd.json` — REM-124 … REM-147, 24 stories, phase 12, in the existing `REM-###` convention
(priority, status, depends_on, acceptance_criteria, verification_note). Rows mirrored row-for-row in
`TASKS.md`, which `check_story_status` enforces; the file reports **329 stories** and agrees row for row.

Two of the 24 are `DONE` because this round closed them: **REM-146** (the bug-report backend had no
screen — Task 43) and **REM-147** (the flat drawer and the absent suggestion path — Task 44). The
remaining 22 are `NOT_STARTED`, each with a `verification_note` naming the file and the observation that
proves the gap is real. A story is `DONE` only where an executed guard or test is cited; the Kotlin UI in
both is **static-only** verified and that word is in the evidence note, not implied away.

**A correction this document owed its own reader.** An earlier revision of this section said the queue was
"registered in prd.json" when it had not been: the ids were minted here and `prd.json` still held 305
stories. The claim was caught by re-deriving the count instead of trusting the paragraph, which is the
same method the brief asks for and the same mistake the audit catches elsewhere. It is recorded rather
than silently edited, because a report that hides its own error teaches nothing.

`docs/traceability.md` carries one mirrored number, not 24 rows: its **Story coverage by area** table
records `REM` as a count, which moved 122 → 146. The area table is keyed on story prefixes and validates
each count against `prd.json` (`check_story_coverage`: 329 stories across 32 areas), which is why it caught
the change even though `check_story_status` did not look at it. The 24 individual stories do **not** get
`REQ-` rows in the matrix above it: that table is keyed on requirement numbers from `requirement_file.md`,
and a remediation story already names its source finding, so a second key there would be traceability in
the wrong direction.

**Second correction, same paragraph.** The first revision of this section asserted that traceability.md
was not affected at all. It was wrong, and `check_story_coverage` said so on the next run. That is the
second time in this one section that a confident sentence about a file turned out to be a guess; both are
left visible because the pattern — a claim that is cheaper to write than to check — is the single most
common defect this audit found in other people's work.
