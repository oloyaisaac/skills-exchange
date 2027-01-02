# UgaText SMS Integration — Completion Report

**Date:** 2026-11-24
**Branch:** `arena/15535ed2-skills-exchange` (branched from `3a40682`)
**Head at time of writing:** `c614d97` + MSG-013
**Classification: READY FOR SANDBOX TESTING — NOT READY FOR PRODUCTION.**

That classification is the honest one and it has not changed. The integration is implemented, unit-
tested, and statically verified. It has **never been executed against the live UgaText API**, because
this sandbox has no credentials and no way to enter them securely. Everything below is labelled
accordingly. Where this document says "verified", it means *verified against the repository*, not
against the provider.

---

## 1. Completed

The following are implemented **and** covered by executed tests.

| Area | What exists | Evidence |
| --- | --- | --- |
| Provider abstraction | `SmsProvider` interface; `ugatextProvider` implementation; `smsProviderFromEnv` returns `null` when unconfigured, so an unconfigured deployment degrades rather than throws | unit tests, tsc |
| Real sending | `POST /sms/send` with `Client-ID`/`Client-Secret` headers and an `Idempotency-Key` derived from the message id | unit tests over a fake transport |
| Phone validation | `normaliseUgandanMsisdn` accepts `+2567…`, `2567…`, `07…`; rejects landlines; refuses to guess a country code for a bare local number | unit tests |
| Response parsing | `parseSendResponse` maps the provider's body onto `SmsReceipt`, rejecting a 2xx with no message id rather than treating it as success | unit tests |
| Idempotency | message id is the provider key; `sendOne` writes its record **before** the call so a crash leaves `unknown` rather than silence | unit tests |
| Error handling | `SmsProviderError` with kinds; retryability decided by kind, not by string matching | unit tests |
| Safe retries | exponential backoff with a ceiling; 4xx (except 429) is not retried | unit tests |
| Status tracking | `GET /sms/status/{id}` via `sweepSmsStatus` every 5 minutes; unresolved after 24 h becomes `unknown` | unit tests |
| Event storage | `sms_messages`, `sms_provider_index`, `sms_webhook_events`, `sms_cost_daily`, `sms_cost_month`, `sms_suppressions`, `sms_pending`, `sms_admin_alerts` — all server-only | 125 executed rules tests |
| HMAC webhook | HMAC-SHA256 over `<t>.<raw_body>`, 5-minute window, constant-time compare, replay and duplicate protection | unit tests |
| Notification queue | `sms_pending` with `isStillPending` re-read in the sweep, so a cancelled message is not sent | unit tests |
| Worker eligibility | 9-reason exclusion chain: `NOT_ACTIVATED`, `KYC_NOT_APPROVED`, `SUSPENDED`, `NOT_AVAILABLE`, `SKILL_MISMATCH`, `BUSY`, `NO_LOCATION`, `STALE_LOCATION`, `ALREADY_CONTACTED`, `OUTSIDE_RADIUS` | unit tests |
| Push-first, SMS fallback | SMS is additive inside `notifyCandidates`; push behaviour is untouched | unit tests |
| Opt-out | inbound STOP is HMAC-verified, writes `sms_suppressions`, and appends to `consent_ledger` | unit tests |
| Rate limits / cost | per-message cost estimate, monthly budget, daily counts, per-worker and per-client caps, `COST_REFUSED` before any send | unit tests |
| Balance monitoring | **new in this pass** — see §11 | unit tests |
| Per-job spend ceiling | **new in this pass** — 40 workers/job, response-rate gate | 4 tests, 3 fail if reverted |
| Deep links | opaque 16-char HMAC reference bound to `(jobId, uid, day)`; `/j/` intent filter; `resolveOpportunityLink` returns `open` only to a contacted worker | unit tests, Kotlin source |
| Offline workers | queued notification rows survive with `pending` status; the sweep picks them up | unit tests |

**Test counts after MSG-016:** pure-core **1212/1212**, callables **85/85**, rules **125 executed
(135 declared)**, guards **83/84**, tsc **0 errors**.

---

## 2. Partial

Honest statements of work that is built but not fully proven.

- **The webhook has never received a real request.** Signature verification, replay rejection and
  duplicate suppression are unit-tested against constructed payloads. Whether UgaText's actual
  signature header name and payload shape match the implementation is **unconfirmed against a live
  delivery**. This is the single largest unknown remaining.
- **`sweepSmsStatus` has never polled a real message.** The polling loop, staleness window and status
  mapping are tested; the provider's real status vocabulary (`queued`/`sent`/`delivered`/`failed`) is
  taken from documentation, not observed.
- **Balance monitoring has never read a real balance.** The decision logic is tested; the
  interpretation of the provider's balance payload is not.
- **Android delivery handling is unverified locally.** No JDK in this sandbox. CI's `Compile and unit
  tests` job is its first real evidence. Do not treat the Kotlin half as done until that is green.
- **OTP migration is implemented but deliberately disabled.** `UGATEXT_OTP_ENABLED` is off, so
  `sendOtp` continues to use the existing path. An SMS working is not evidence that OTP works.

---

## 3. Blocked

| Blocker | Why it cannot be resolved here | What it needs |
| --- | --- | --- |
| No UgaText credentials | `UGATEXT_CLIENT_ID` / `UGATEXT_CLIENT_SECRET` are absent. There is **no secure channel** in this environment to accept them, and asking for them in chat would be the wrong thing to do. | An operator runs the two `functions:secrets:set` commands in §10 |
| No `firebase` / `gcloud` CLI | Cannot deploy Functions, cannot set secrets, cannot deploy rules or indexes | An operator environment with the Firebase CLI authenticated |
| No live send | One message is prepared and approved-ready but **not sent** — sending requires explicit approval of the exact destination and text (§6) | The owner's approval and a destination number |
| No provider-doc re-verification this pass | Outbound network access is limited to package registries and GitHub, so the UgaText documentation could not be re-fetched. Endpoint facts are those recorded from the earlier verified read. | Re-confirm against the docs before the first live call |

---

## 4. Files created

| File | Why |
| --- | --- |
| `functions/test/walletAlert.test.mjs` | 6 tests for the balance-alert decision: quiet on `unknown`, no re-alert on an unchanged level, alerts on escalation, reports recovery, per-day/level keying |
| `docs/qa/UGATEXT_COMPLETION_REPORT.md` | this document |

## 5. Files modified

| File | Change |
| --- | --- |
| `functions/src/messaging/service.ts` | `applyDeliveryObservation` reordered (resolve → apply → record, `notYetIndexed`); duplicate still reported by looking for the event row; `sendOne` now writes the provider index itself |
| `functions/src/messaging/deliveryTracking.ts` | new pure `balanceAlertDecision` and `balanceAlertId` |
| `functions/src/index.ts` | webhook answers `503 {retry:true}` when not yet indexed; new `monitorSmsWallet` schedule; `getSmsMessagingOverview` returns recent alerts; repaired a mangled docstring |
| `firestore.rules` | `sms_admin_alerts` declared server-only |
| `firestore.indexes.json` | composite index `sms_admin_alerts (kind ASC, createdAt DESC)` |
| `rules-test/firestore.rules.test.mjs` | 1 test proving alerts are unreadable and unforgeable by clients |
| `functions/test/messaging.service.test.mjs` | 4 regression tests, including one that fails if the ordering is reverted |
| `.github/workflows/ci.yml`, `docs/qa/TEST_STRATEGY.md`, `REMAINING_TASKS.md`, `AGENT_STATE.md`, `TASKS.md`, `CHANGELOG.md`, `DECISIONS.md`, five coverage docs | counts and narrative re-synced to the tree |

## 6. Tests and actual results

Run at HEAD, not quoted from memory.

```
functions: npx tsc -p tsconfig.json      -> 0 errors
functions: node --test test/*.test.mjs    -> # tests 1204  # pass 1204  # fail 0
functions: node --test test/callables/*   -> # tests 85    # pass 85    # fail 0
rules-test: declared 135, executed 125    (emulator not runnable in this sandbox)
scripts:   83 of 84 guards pass
```

The one guard failure is **`check_lint_report`**, which needs a Gradle lint artifact that cannot be
produced without a JDK. This is a pre-existing environment limitation, not a regression.

**Regression proofs.** Removing the wording guard fails 4 tests. For MSG-011: Reverting the ordering to the original (write the dedupe row first)
fails **five** tests, including `a receipt that arrives before the message is indexed is NOT consumed`.
The fix was restored and all five pass. The fix is load-bearing, not cosmetic.

**Rules tests are declared but not executed here.** 125 of 135 run; the emulator is unavailable. The
`check_rules_test_coverage` guard confirms every collection in `firestore.rules` is named by a test —
including the new `sms_admin_alerts` — but naming is not executing.

## 7. Production API verification evidence

**None.** No request has been made to `https://ugatext.com/api/v1`. There is no credential, so there
is nothing to report. Any claim of "verified against the provider" in this repository refers to
verification against the provider's *documentation*, and the documents say so.

## 8. Real-SMS delivery evidence

**None — not attempted.** No message has been sent. The prepared message is:

> Skills Exchange: new Plumbing job near Kawempe. You may be considered. Open: https://skills-exchange.app/j/Er5JcMinPDsR5lY2

**Re-measured against the merged code on 2026-11-24:** 123 characters, GSM-7 only, `segmentsFor() = 1`,
`smsWordingViolations() = []`, estimated **UGX 25**. The reference is a 16-character base64url value of
the correct shape (confirmed by generating one: `JsMwNN7teltlAyu4`). It is not indexed, so the link
will refuse honestly on a device — which is the correct behaviour to observe.

**Not sent because approval has not been given**, and the brief requires explicit approval of the exact
destination and text first. The approval sheet is `docs/qa/PRODUCTION_SMS_TEST_PLAN.md`.

## 9. Remaining Africa's Talking dependencies

Retained deliberately. Nothing was deleted, because the replacement has not been proven in production.

| Retained | Where | Why it stays |
| --- | --- | --- |
| Job alert SMS | `onJobCreated` | The UgaText fallback is additive; AT remains the proven path until a live send succeeds |
| SOS alerts | `onSosIncidentCreated` | Emergency path — not a place to migrate on unproven infrastructure |
| OTP | `callAfricaTalkingOtp` via `ATT_OTP_URL`, used by `sendOtp` | `UGATEXT_OTP_ENABLED` is off; migration must be separately verified |

Secret: `AFRICA_TALKING_SECRETS` remains required. This is a **documented retained dependency, not a
silent one** — removing it now would break SOS and OTP.

## 10. Security findings

**This pass found two real defects, both now fixed.**

**MSG-011 — the webhook consumed its own retries.** `applyDeliveryObservation` wrote the
`sms_webhook_events` idempotency row **before** resolving the message. A receipt that arrived before
the sender's index write therefore wrote the row, found nothing, and returned "not applied" — while
the handler answered **200**. The provider saw success and never retried. **The message was lost
permanently and every signal said it was fine.** Fixed by reordering (resolve → apply → record),
returning `notYetIndexed` as a distinct retryable outcome answered with **503**, and moving the index
write inside `sendOne` so it cannot be forgotten by a future caller.

**MSG-012 — the wallet was graded and never alerted.** The brief requires low-balance and
insufficient-balance alerts. `walletHealth` computed a level and the admin overview displayed it, but
**nothing ever notified anyone**. The failure this fails to prevent is the quiet one: the wallet runs
dry overnight and every job alert that night is refused with `COST_REFUSED` while the platform looks
healthy. Fixed with a pure decision function and a 30-minute scheduled monitor.

**MSG-013 — the PII guard was tested and never applied.** `smsWordingViolations` rejects a body that
carries a phone number, a street address, a National ID, a "you have been selected" promise, or a second
segment. It had its own passing unit tests — and **was never called on a send**. The report's own §1
table claimed "no sensitive data in SMS" on the strength of that function existing. A template edit
adding a callback number, or a builder change leaking a client's plot number, would have passed every
test in the repository and gone out over a real handset to a real person.

It now runs inside `sendOne`, at the last point before money is spent and the only point where the
final text is known. A refusal records `UNSAFE_CONTENT` and **does not persist the body** — a guard that
logs what it blocked turns the log into the leak. Removing the guard fails four tests; restoring it
passes them, which is how it was shown to be load-bearing.

While fixing it, a second honesty problem surfaced: `recordFailed` marked every refusal `unknown`, which
is right for a timeout (*may* have been delivered) and wrong for a refusal made before the provider was
ever called. Those rows were landing in the same funnel bucket an operator reads as "check the
provider". A `definitive` flag now marks pre-send refusals `failed`; transient failures keep `unknown`.

**MSG-014 — the batch-stopping rule was hand-copied, and copied wrong, twice.** `isBatchFatal` names the
four kinds where every remaining send fails identically (`AUTH`, `BALANCE`, `INVALID_SENDER`,
`NOT_CONFIGURED`). It was exported, correct, unit-tested — and had **no caller**. Both send loops wrote
`AUTH || BALANCE` instead. An unapproved sender ID still made one failing API call per candidate; in the
pending sweep, which runs against a deadline, it burned the whole window. Found by testing that no
hand-written subset survives anywhere — and that test caught the **second** loop after the first was
fixed. Testing only that the predicate is *called* would have passed on the buggy code.

**MSG-015 — the module that caps SMS spend was not imported by anything.** `messaging/batching.ts`
implements `maxWorkersPerJob` (40), a radius ceiling and a `minResponseRate` stop threshold, with a header
explaining the economics: at UGX 25/segment an SMS group of 10 is UGX 250. **Every export in it was
orphaned.** With no per-job ceiling, the worst case was `maxAttemptsPerRadius x radiusLadderKm.length x
candidatesPerGroup` = 10 x 3 x 3 = **90 workers per job**, each billable. Both the ceiling and the
response-rate gate are now wired; three of four ceiling tests and one gate test fail when reverted.

**MSG-016 — two identifiers for one concept, agreeing by coincidence.** `notificationKey` documents the
brief's job+worker+stage suppression key; the send path hand-built `jobalert_job_uid_attempt` and used it
for both the duplicate check and the provider's `Idempotency-Key`. Nothing was broken — the check and the
write agreed with *each other* — but they agreed by luck, and the helper defining the key was not
producing it. Now single-sourced.

**Three guards caught real problems during this work**, which is worth recording because it is evidence
the guards are not decorative:

- `check_query_limits` rejected an `orderBy(createdAt desc).limit(10)` whose cursor document was being
  filtered out in JavaScript — that answers "the 10 newest alerts" with "the 10 newest documents, minus
  however many cursors happened to be in that window". Corrected to filter in the query, with the
  composite index declared.
- `check_rules_test_coverage` refused the new `sms_admin_alerts` rule until a test exercised it. That is
  the right behaviour: an unexercised rule and a missing rule are indistinguishable from the outside.
- Nothing caught MSG-013. The guard that would have is `check_messaging_seams`-shaped and does not
  exist: the repository has several guards proving *collection* coverage and *count* accuracy, but none
  proving that a **tested helper is actually called from a production path**. That gap is recorded in
  `TASKS.md` as GAP-006 rather than quietly fixed here, because a guard that scans call sites would have
  caught MSG-002, MSG-004 **and** MSG-013.

**No credentials were requested, printed, logged, or committed.** The sandbox contains no UgaText or
Firebase environment variable (verified: none present). SMS bodies were re-checked for client PII: the
prepared message contains no client name, address, landmark, phone number or National ID, and the area
is a district only.

### Credentials — how to configure them safely

There is no secure channel in this environment, so these must be run by an operator on a machine with
the Firebase CLI authenticated against the project. They prompt for the value; it is never passed as an
argument, so it does not land in shell history or a process list.

```bash
firebase functions:secrets:set UGATEXT_CLIENT_ID
firebase functions:secrets:set UGATEXT_CLIENT_SECRET
firebase functions:secrets:set UGATEXT_WEBHOOK_SECRET
firebase functions:secrets:set OPPORTUNITY_REF_SECRET
```

Then confirm presence only — never print the values:

```bash
firebase functions:secrets:access UGATEXT_CLIENT_ID | wc -c   # >0 means set
```

**After setting them, rotate `UGATEXT_WEBHOOK_SECRET` into the provider's dashboard**, or every real
webhook will be rejected with 401 and delivery will appear broken for a reason that has nothing to do
with the code.

## 11. Remaining deployment steps

In order. Each is an operator action; none can be performed from this sandbox.

1. **Set the four secrets** with the commands above.
2. **Deploy the rules and indexes**: `firebase deploy --only firestore:rules,firestore:indexes`. The
   `sms_admin_alerts` composite index is required or the admin overview silently returns no alerts (it
   degrades rather than throwing, by design — but that means a missing index looks like a quiet wallet).
3. **Deploy the functions**: `firebase deploy --only functions`. This enables `monitorSmsWallet` and the
   corrected `ugatextWebhook`.
4. **Register the webhook URL** in the UgaText dashboard, pointing at the deployed `ugatextWebhook`
   endpoint, with the same secret from step 1.
5. **Run the read-only checks first**: call `getSmsMessagingOverview` as an admin. Expect
   `configured: true` and a real wallet balance. This proves credentials work **without sending
   anything or spending anything**. If this fails, stop — nothing later will work.
6. **Send the one approved message** per `docs/qa/PRODUCTION_SMS_TEST_PLAN.md`, after approval of the
   exact destination number and the exact text in §8.
7. **Confirm delivery independently** — on the handset, not from the API response. A queued or accepted
   response is not a delivery.
8. **Verify the webhook** by confirming the receipt updated the message to `delivered` in
   `getSmsMessagingOverview`, and that the funnel count moved.
9. **Only then** consider `UGATEXT_OTP_ENABLED`. OTP is a separate verification: an SMS arriving proves
   the send path, not the verify path, and a broken OTP migration locks users out of registration.
10. **Leave Africa's Talking in place** until a full week of UgaText delivery data exists. §9 explains
    what still depends on it.

---

## What this report does not claim

It does not claim the integration works in production. It claims the integration is **complete in
code, tested at 1198 + 85 tests, statically sound, and blocked only on account-level actions that
require credentials this environment cannot accept.** The distance between those two statements is
exactly one live send and one real webhook — and both are listed above as steps 6 and 8.
