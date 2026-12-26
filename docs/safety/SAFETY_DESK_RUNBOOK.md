# Safety desk — triage, SLA and escalation runbook

**Owner:** Trust & Safety lead · **Status:** implemented in code, **never operated** · **SOS queue reviewed:** 2026-11-24

This is the operating procedure for the safety desk the code now supports. It is written from the
implementation, not from an intention: every number below is a constant in
`functions/src/reports.ts` or `functions/src/sosStatus.ts`, and every queue below is a callable that
exists in `functions/src/index.ts`.

> **Read this before relying on it.** No part of this runbook has been executed in production. There is
> no on-call rota, no paging provider and no second operator. The platform records what happened; who
> answers is an organisational commitment this repository cannot make.

## 1. What reaches the desk

| Source | Record | Written by | Who can see it |
|---|---|---|---|
| Emergency alert (SOS) | `sosIncidents/{id}` + `dispatch` | `onSosIncidentCreated` (Firestore trigger) | participants, admins (`getSosQueue`) |
| Report about a person | `reports/{id}` | `fileReport` callable | reporter, admins |
| Guarantor intake refusal | `guarantor_intake_audit/{id}` | `submitGuarantorVerification` callable | admins |
| Dispute over money | `disputes/{id}` | client create (authorship bound) + `resolveDispute` | participants, admins |

A `SAFETY` report is also paged: `fileReport` writes a `notifications/safety_desk` document so a P0
report is visible on the same channel an SOS uses. That document is a hand-off signal, not a delivery
guarantee — nothing in this repository proves a human saw it.

## 2. Priority and response targets

Priority is decided on the server from the category and the number of open reports against the same
account (`reportPriority`). The first-response target follows from the category
(`FIRST_RESPONSE_HOURS`):

| Category | Priority | Target |
|---|---|---|
| `SAFETY` | P0 always | 1 hour |
| `FRAUD`, `HARASSMENT` | P1, escalates to P0 at ≥1 existing open report | 4 hours |
| `NO_SHOW`, `PAYMENT_ABUSE` | P2, escalates to P1 at ≥2 open reports | 24 hours |
| `OTHER` | P2, escalates to P1 at ≥2 open reports | 48 hours |

`slaDueAt = createdAt + target`, and `getReportsQueue` marks a row `breachingSla` when the deadline has
passed and the report is still `OPEN`. The app never computes a breach itself.

A reporter cannot hold more than `MAX_OPEN_REPORTS_PER_SUBJECT` (5) open reports against one account;
the sixth is refused with a sentence that tells them to contact support instead.

## 3. Triage states

`OPEN → TRIAGING → ACTIONED | DISMISSED`, forward only (`decideTriage`):

- `resolveReport` refuses `OPEN` as a decision and refuses to reopen a closed report. A new report is
  filed rather than an old one revived.
- `ACTIONED` and `DISMISSED` require an `outcome` of at least 5 characters — what an auditor reads.
  The check exists in the callable *and* in the client button state, so the refusal is visible before
  the tap.
- Every decision records `triagedBy`, `triagedAt` and appends `adminNotes`; the record is written by
  the server and cannot be rewritten by a client (`firestore.rules` allows no writes to `reports`).
- The console shows the sentence `triageMessage()` composes, including whether the first response was
  **within** or **past** the category target. If that sentence is missing, the console says only what
  the status is.

## 4. Emergency alerts

1. The device raises the alert; the app records `sosIncidents` and mirrors it to Firestore.
2. `onSosIncidentCreated` attempts SMS dispatch to `SOS_DISPATCH_NUMBERS` and the selected profile's
   backup/emergency contact, records `dispatch.status`, recipient/accepted counts, `contactSubjectUid`,
   `raiserAttribution`, and `emergencyContactOnFile`, and pushes to the `sos_dispatch` topic. Provider
   acceptance is not handset delivery or an operator response.

   **Two honest caveats, verified in source:**

   - **A profile contact is attempted, but ownership and delivery are not guaranteed.** The trigger
     looks up `backupContactPhone` first and uses `emergencyContactPhone` only as a legacy fallback.
     `contactSubjectUid` is selected as `verifiedRaiserUid` when present, otherwise
     `assignedProviderUid`, otherwise the job owner (`postedByUid`). The selected profile's contact may
     not be the person who pressed SOS. `emergencyContactOnFile` means a non-empty string was present;
     it does not prove freshness, validity, ownership or handset delivery. Keep `SOS_DISPATCH_NUMBERS`
     configured; with no valid recipient the incident resolves to `NO_RECIPIENTS`.
   - **The actor attribution is not an authorization decision.** Dispatch records
     `raiserAttribution` (`authenticated_callable` only when `verifiedRaiserUid` is present, otherwise
     `not_recorded_legacy_client`) and the chosen `contactSubjectUid`. A participant fallback is not
     evidence of who pressed SOS; only server-side capability checks authorize operator actions.
3. The app asks `getSosDispatchStatus`, which returns the sentence from `describeSosDispatch()`:
   - `SENT` — names how many SMS submissions the provider accepted; handset delivery and operator response are unconfirmed;
   - `NO_RECIPIENTS`, `FAILED`, `PENDING`, `STALE`, `UNKNOWN` — says plainly that delivery was **not**
     confirmed and appends *"call the police or an ambulance yourself now."*
4. The outcome is recorded in the job's chat as a system line so it survives the screen.

**If the mirror write fails, the trigger never runs.** The alert exists on the device and in Room; the
platform never sees it. No operator action can recover that. This is a known limitation, not a
behaviour to rely on: treat "no incident in `sosIncidents`" as *unknown*, never as *nothing happened*.

The Android operator desk reads the server queue through `getSosQueue` with purpose reference
`operator_sos_queue_refresh` and merges it with locally retained ACTIVE/ACKNOWLEDGED Room rows. Server
copies win for duplicate IDs; a server-confirmed CLEARED row removes a stale local alert. Queue visibility
requires the `incident.read` capability; acknowledge/resolve actions separately require
`incident.investigate`. The callable returns at most 50 rows, so the desk warns when that page may be
incomplete and distinguishes an unavailable server from a confirmed empty response. Android unit tests
cover the merge, purpose, server-only queue path and response failures, but are not yet executed because
this environment has no JDK; no device or live service operation is claimed.

Operators acknowledge with `acknowledgeSos` and close with `resolveSosIncident`; both record the actor
uid and the timestamp. The desk presents the server queue plus local rows, but still does not establish
that an on-call person saw or acted on an incident.

## 5. Guarantor fraud signals

`submitGuarantorVerification` computes fingerprints server-side and refuses or flags before writing:

| Code | Meaning |
|---|---|
| `WRONG_COUNT` | not exactly two guarantors |
| `SELF_GUARANTOR` | the worker is one of their own guarantors |
| `DUPLICATE_GUARANTOR` | the same person twice in one submission |
| `GUARANTOR_ALREADY_USED` | the NIN or phone already backs another submission |
| `NO_CONSENT` / `MISSING_EVIDENCE` / `INCOMPLETE` | a grant, a photograph or a field is missing |
| `RESUBMISSION_LIMIT` | more than 3 submissions in 24 hours |

Flags (`SAME_NAME_AND_DISTRICT`, `RESUBMISSION`) are review signals, not refusals. Each refusal writes
a `guarantor_intake_audit` row with the codes and counts — never the name or the NIN — so a pattern
across accounts can be read later without keeping a second copy of the identity.

## 6. Metrics

`getSafetyMetrics` returns, for a window (default 30 days, maximum 365):

| Field | Reading |
|---|---|
| `sosRaised` | emergencies raised in the window |
| `sosAcknowledged`, `medianAckSeconds` | how fast an operator answered, over acknowledged incidents only |
| `sosUnacknowledged`, `oldestUnacknowledgedSeconds` | emergencies nobody answered — **the number that matters most** |
| `sosDispatchFailed` | SMS that never reached anyone (FAILED or NO_RECIPIENTS) |
| `reportsOpen`, `reportsBreachingSla`, `reportsClosed` | report backlog against the targets above |
| `medianReportFirstResponseSeconds` | time to first response, over closed reports only |
| `byCategory` | where reports come from |

The callable also returns a one-line `summary` (the same string it logs) and the console displays it
verbatim. When the call fails the console says the numbers are **unavailable** and that the queue may
be incomplete — it never shows zeros it did not receive.

## 7. Escalation

1. **P0 (`SAFETY`, or an escalated repeat):** if it is an SOS, review it in `AdminSosDeskSheet` and
   acknowledge through the server action (the queue read itself is `getSosQueue`); otherwise triage the
   report, contact the reporter through the app, and record the outcome. If the
   dispatch state is anything other than `SENT`, tell the person to call emergency services directly —
   the app already says so; repeating it is not redundant.
2. **A report about a worker with open reports already:** the priority has already escalated; check
   `guarantor_intake_audit` and `worker_stats` for the same fingerprint pattern before deciding.
3. **Money involved (fraud, payment abuse):** the report is a safety record, not a refund. A refund or
   reversal goes through `resolveDispute` / the refund path, which has its own evidence trail.

## 8. Known gaps — read before promising a service level

- **Single operator.** Every decision is attributed to one admin uid. There is no dual control for a
  suspension, a refund or a dismissal. Nothing in the code prevents one admin from closing every
  report; the only safeguard is the audit trail.
- **No on-call, no paging provider.** `notifications/safety_desk` and the `sos_dispatch` topic are
  Firestore/FCM surfaces; whether a human is woken by them is an operational fact, not a code fact.
- **The SOS operator UI is source-implemented but not Android-verified or operated.** `MainScreen`
  opens `AdminSosDeskSheet`, whose queue now combines the audited server read and Room. Static guards
  pass and Android unit tests are written, but they have not run in this environment (no JDK); a physical
  device, deployed service and staffed response have not been verified. The server page is capped at 50
  and the UI surfaces that it may be incomplete.
- **`reports` reads are limited to 50 rows per call** and `getSafetyMetrics` to 500 documents per
  collection. Beyond that the numbers are a recent sample, not a census.
- **No decisions have been executed against a real project.** The callables have never run outside
  tests.

## 9. Where the code lives

| Concern | File |
|---|---|
| Report shape, priority ladder, triage state machine, metrics, operator sentence | `functions/src/reports.ts` |
| Guarantor intake review (duplicates, velocity, consent) | `functions/src/guarantorIntake.ts` |
| Dispatch description and chat line | `functions/src/sosStatus.ts` |
| Rating and reputation aggregate | `functions/src/ratingsCore.ts` |
| Callables | `functions/src/index.ts` |
| Rules (reports, ratings, worker_stats, intake audit, server-only guarantors) | `firestore.rules` |
| Report operator console | `app/src/main/java/com/example/ui/components/SafetyReportQueueSheet.kt` |
| SOS operator desk | `app/src/main/java/com/example/ui/components/AdminSosDeskSheet.kt` |
| Reporter-facing outcome | `app/src/main/java/com/example/data/remote/SafetyOutcomes.kt` |
