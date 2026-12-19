# Offline Worker Notification System

Status: implemented (backend), not production-deployed.
Related: [`UGATEXT_MESSAGING_ARCHITECTURE.md`](./UGATEXT_MESSAGING_ARCHITECTURE.md)

---

## 1. The problem this solves

A job is posted. The workers nearest it are the right people, and most of them are not looking at the
app. They have Android phones, intermittent data, and a habit of closing apps to save battery. A
notification that only exists inside the app reaches the workers who need it least.

So the system has one goal: **reach the nearest eligible worker on the channel that will actually reach
them, without spamming them and without promising them the job.**

That decomposes into five hard parts:

1. **Who** — eligibility, decided by verified skills and real proximity, not keywords.
2. **How** — push first, SMS as a fallback, chosen per worker from an honest model of reachability.
3. **When not to** — stopping rules that outlive the notification (cancelled, filled, expired, opted out).
4. **What it says** — a general area, a secure link, no promise of selection, no client PII.
5. **What it costs** — every message has a price, so every decision has a budget.

## 2. What already existed, and what was added

This is a **completion**, not a new system. The matching engine was already strong:

| Module | Existed | Role |
| --- | --- | --- |
| `matching/geohash.ts` | ✅ | Cell encoding, `coveringCells`, `haversineKm` |
| `matching/discovery.ts` | ✅ | Candidates in range, with a cell budget |
| `matching/eligibility.ts` | ✅ | Hard gate: verified skill, availability, not suspended, fresh location, distance |
| `matching/dispatch.ts` | ✅ | Sequential attempts, one ACTIVE at a time, radius ladder |
| `matching/dispatchRunner.ts` | ✅ | The tick, with `DispatchPorts` as its I/O seam |
| `matching/opportunity.ts` | ✅ | Notice wording, closing plan |
| **SMS fallback** | ❌ | **Added: `messaging/notificationPolicy.ts` + `sendJobAlertFallbackSms`** |
| **Cost control** | ❌ | **Added: `messaging/deliveryTracking.ts`** |
| **Delivery tracking** | ❌ | **Added: webhook + sweep + monotonic status** |
| **Webhook security** | ❌ | **Added: `messaging/webhookSignature.ts`** |

The important consequence: eligibility was **not** re-implemented. `decideChannel` consumes the
dispatcher's already-decided candidate list and answers only the adjacent questions the dispatcher does
not ask — duplicate suppression, channel selection, suppression reasons. Two answers to "may this
worker be contacted" is exactly the bug class that made the original `onJobCreated` dispatch silently
empty: it filtered `providers` on a field `syncProviderToFirestore` never wrote, and a missing-field
equality in Firestore returns zero documents without failing.

## 3. Eligibility

Decided entirely by `matching/eligibility.ts`, which is already executed by its own suite. The gate is
a gate, not a score term: a worker who fails any hard check never reaches ranking.

| Check | Rule |
| --- | --- |
| Exists and activated | `isActivated` |
| Verified skill | Match against the **verified skill record**, never free text or `skillsCsv` substring |
| Availability | `isAvailable` — filtered in the Firestore query, not after the read (a dense area spends its whole budget on opted-out workers otherwise) |
| Not suspended | `suspended !== true` |
| Location fresh | `lastLocationAt` inside 24 h, else district-only matching |
| Distance | `haversineKm` on every candidate returned by a cell query — a geohash cell is not a radius |
| Valid phone | Normalises to `+2567XXXXXXXX` |
| Job open | `status === "POSTED"`, not assigned, not past expiry |

The nine fixture cases the brief lists are covered where they live, in the eligibility suite. What the
messaging layer adds is the proof that an *ineligible* worker cannot reach a send: `decideChannel`
returns `suppress` for every stopping condition, and the loop skips anyone suppressed.

## 4. The online model, stated honestly

Three separate signals, never conflated:

| Signal | Means | Does **not** mean |
| --- | --- | --- |
| An FCM token exists | We may be able to reach this device | The worker is online |
| The app was opened recently | The token is probably still live | The worker is looking at it |
| A push was acknowledged | The worker has seen this opportunity | The worker is available now |

```ts
assessReachability({ hasPushToken, lastAppOpenAt, now })
  → "push_reliable"   (opened < 2 h ago)
  | "push_uncertain"  (2 h – 72 h)
  | "push_stale"      (> 72 h)
  | "unknown"         (no token, no timestamp, or clock skew)
```

`unknown` is a first-class answer and it triggers SMS. It is never read as "offline" (which would
justify a blanket SMS) and never as "online" (which would justify none).

Thresholds live in `DEFAULT_FRESHNESS` and are configurable. They are policy, not constants: they
depend on the audience's handsets and data habits.

## 5. The channel decision

Full table in the architecture doc §7. The three properties that matter:

1. **Push is free per message; SMS is UGX 25.** So push always goes first where it can work, and SMS is
   the fallback rather than the default.
2. **`push_then_sms` queues the SMS, it does not send it.** The fallback waits `DEFAULT_FALLBACK_DELAY_MS`
   (90 s) and is cancelled by an acknowledgement.
3. **The per-job SMS cap refuses the fallback, not the notification.** A capped job still gets push.

```ts
shouldSendFallback({ acknowledged, job, decidedAt, delayMs, now })
```

Returns false if acknowledged, if the delay has not elapsed, or if the job died in between. That last
clause is the "stopping rules for already-queued SMS" requirement, and it is why this is called at
build time *and* immediately before the send.

## 6. Duplicate suppression

Keyed on **job + worker + stage**:

```ts
notificationKey(jobId, uid, attemptNumber) // "job1:uid1:2"
```

- Two workers on the same job → two keys.
- One worker, two attempts (wider radius) → two keys: a genuinely new opportunity.
- One worker, same attempt, ticked twice → **one** key, and the second tick is suppressed.

And underneath it, a storage-level guarantee that does not depend on the check: the message document id
is `jobalert_{jobId}_{uid}_{attempt}`, and that same string is the provider's `Idempotency-Key`. Two
concurrent ticks, a retried invocation and a manual re-run all collapse onto one message.

## 7. Stopping rules

| Rule | Where applied |
| --- | --- |
| Job cancelled | `jobStopReason` at build **and** at send |
| Job expired (status or `expiresAt`) | same |
| Job closed / completed / filled | same |
| Job assigned | same |
| Worker opted out | `canContact` at send time (not only at preference-save time) |
| Worker suspended / inactive | eligibility gate |
| Daily or monthly SMS limit | `costRefusal` |
| Per-job SMS cap | `decideChannel` |

"Applied even to already-queued SMS" is the clause that makes this a two-place check rather than one.
An opt-out that arrives thirty seconds after the batch was built still stops the message.

## 8. Preferences and consent

```ts
interface NotificationPrefs {
  jobAlerts: boolean;      // master switch
  smsEnabled: boolean;     // separate from jobAlerts: one is volume, one is channel
  pushEnabled: boolean;
  categories: string[];    // empty = all categories, NOT none
  maxDistanceKm?: number;
  quietHours?: { startHour: number; endHour: number };
}
```

- **Job alerts default ON.** A new account has not been told to stay quiet.
- **Marketing consent is separate and defaults OFF.** It is recorded on its own path with its own audit
  trail; registration is not consent (`docs` and the compliance section below).
- **Quiet hours are evaluated in Africa/Kampala (UTC+3)**, not UTC, and a window may wrap midnight
  (22 → 06 works). A test asserts 22:00 UTC — 01:00 Kampala — is inside a 22–06 window.
- **OTP is exempt** from all of the above: a worker cannot opt out of a code they requested.

## 9. Message content rules

The SMS is one GSM-7 segment (160 characters) and contains:

| Contains | Never contains |
| --- | --- |
| Service category ("Plumbing") | The client's address |
| General area ("Kawempe") | The client's phone number |
| "You may be considered" | Any promise of selection |
| A token-only deep link | The worker's NIN or any national ID |
| The platform name | A raw job id in clear |

`smsWordingViolations()` enforces the "never" column as an executed test. The deep link carries an
opaque 16-character HMAC reference (`/j/{ref}`), not a job id: a sequential id invites enumeration, and
an id alone leaks the existence of a posting to anyone who guesses it.

## 10. Cost model

At UGX 25/segment (Starter), one SMS group of 10 = UGX 250. Per job, capped at 60 messages = UGX 1,500
worst case; 20 such jobs/day = UGX 30,000/day. Hence `SMS_MAX_PER_DAY` and `SMS_MONTHLY_BUDGET_UGX`.

The full limit table and its ordering are in the architecture doc §10. The two rules that are easy to
get wrong and are therefore tested:

- **A zero limit means unlimited.** A zero that silently disabled alerts would be a silent outage.
- **An unknown wallet balance does not block.** The balance endpoint is read on the sweep, not per
  message; a transient failure there must not stop job alerts.

Sandbox sends are free and are counted **separately**, so a test run can never be mistaken for spend or
drift the monthly budget.

## 11. Lifecycle states

```
queued ──► sent ──► delivered        (terminal)
   │         │
   └─────────┴────► failed           (terminal, with the provider's reason)
   │
   └──► unknown                      (resolvable no further: honest, not a failure)
```

`unknown` is used for two different situations, both honest:

1. The send threw (timeout, network) — we do not know whether the provider received it.
2. The message sat in `queued`/`sent` past the 24-hour staleness window with no confirmation.

Status advances **monotonically**. A late `queued` poll cannot overwrite `failed`, and a `sent` poll
cannot un-deliver a `delivered` message. Out-of-order arrivals are the normal case, not an edge case.

## 12. Monitoring

`getSmsMessagingOverview` is an admin-gated callable (reuses `checkAdminCaller`, so there is one
definition of "admin"). It reports:

- whether the provider is configured
- wallet health: `ok` / `low` / `critical` / `unknown`, with an estimated message count
- month spend against budget
- today's messages, delivered, failed, segments, and sandbox count

**Delivered and failed are reported separately from messages sent**, so a dashboard showing traffic
cannot be mistaken for a dashboard showing reach. `unknown` for wallet health is displayed as unknown,
not as zero — a fabricated zero would fire a critical alert on every transient outage.

## 13. What is still missing

Only two items remain, and neither is a design gap:

| Gap | Why it matters | Next step |
| --- | --- | --- |
| No live end-to-end delivery has been observed | Acceptance ≠ delivery has never been proven against a real handset | An authorised sandbox send, then one authorised live send to an internal number |
| `lastAppOpenAt` is approximated | Reachability is honest but coarse | Add an explicit app-open beacon. Note this only *refines* the model: `unknown` already triggers the correct fallback |
| **The SMS link is not handled by the app yet** | Every job alert carries `/j/{reference}`, and the server resolves it — but nothing in the Android app registers that route. Tapping the link opens a browser, not the job. The link is not broken at the server end; the client end does not exist | Add the intent filter and the resolution flow. This needs a Gradle build to verify, which cannot run in this environment, so it is recorded as the next client task rather than attempted blind |
| Link behaviour when the app is absent | Not deployed, so the "not installed" case does not arise yet | There is deliberately **no** Play Store fallback URL: the app is not published, and a link that sends a worker to a store listing that does not exist is worse than one that does nothing |

## 14. The pending queue

`sms_pending/{pending_{messageId}}`, written when the channel decision is `push_then_sms`.

A queued SMS is **never** sent in the same pass as the push. The row records the decision, and
`sendPendingSms` — every minute — re-decides it. That re-decision is the whole point: between the push
and the fallback the worker may have declined, the job may have been cancelled, or they may have texted
STOP, and a message that only ever existed in a local variable could not be cancelled.

| Outcome | Cause |
| --- | --- |
| `send` | Due, unacknowledged, job open, not opted out |
| `defer` | Not yet due |
| `drop: acknowledged` | The worker declined the opportunity |
| `drop: job_*` | Cancelled, expired, assigned or closed |
| `drop: opted_out` | A STOP arrived after the row was written |
| `expire` | The window elapsed unused — distinct from `drop` so a low delivery rate can be diagnosed |

**Acknowledgement is read, not assumed.** It comes from `declinedUids` on the attempt document, which
the decline path writes. A delivered push, an opened app, or a registered token are all weaker signals;
treating any of them as acknowledgement would silently withhold the fallback from exactly the workers
the feature exists for.

Ordering is deliberate: acknowledgement is checked **before** the job state. A worker who just declined
must never receive a follow-up SMS about the job they declined.

## 15. Inbound opt-out

`ugatextInbound` is a separate endpoint from the delivery webhook, because it is a different trust
direction: receipts are our own state coming back, while an inbound message is untrusted text from a
stranger claiming to be a number. Keeping them apart lets the opt-out path be reviewed on its own terms.

| Step | Detail |
| --- | --- |
| Verify | The same HMAC check, non-negotiable. Without it, anyone who learned the URL could opt out every worker on the platform one request at a time — a denial of service delivered as a compliance action |
| Classify | First token, case-insensitive: STOP / STOPALL / UNSUBSCRIBE / CANCEL → out; START / UNSTOP / SUBSCRIBE / YES → in |
| Record | `sms_suppressions/{msisdn}` with `source`, `triggerText` and an `adjustments` count |
| Audit | A `consent_ledger` entry, so opt-outs appear wherever other consent changes are reviewed |
| Reply | **Nothing.** The provider's own `sendAutoReply` handles the confirmation; a second reply would double-charge and read as spam |

**A marketing opt-out does not block a requested code.** `optOutBlocks` exempts `otp`, `verification`,
`password_reset`, `security_alert` and `account_recovery`. A worker who texted STOP to job alerts must
still be able to sign in, and the brief requires marketing consent to be separate from security
messages.

## 16. Deep links

The SMS carries `/j/{reference}`, where

```
reference = base64url(HMAC-SHA256(secret, jobId:uid:day))[:16]
```

The `OPPORTUNITY_REF_SECRET` is **separate from the webhook signing secret**, so rotating the webhook
does not invalidate every link already in an inbox.

| Property | Why |
| --- | --- |
| Opaque | Reveals neither the job nor the worker; a forwarded SMS is not a job leak |
| **Resolvable** | `opportunity_refs/{reference}` records the `(jobId, uid, day)` the link was issued for. Without it the URL is checkable but unopenable — see below |
| Verifiable | The stored row is re-derived and compared, so a hand-written row cannot mint access |
| Day-scoped | The row carries the issue day. An SMS link is not a permanent bearer credential |
| Revocable | Deleting the row when a job closes ends the link before its window would have |
| Not sufficient alone | `resolveOpportunityLink` requires authentication **and** that the caller is the worker the row names |

**This section described an unopenable link for a round.** The reference is a truncated HMAC, so nothing
can be recovered from it; the resolver originally demanded a `jobId` the SMS never carried, and no app
route existed for `/j/` either. Found by following the link rather than by reading the code that built
it. The index is what makes the URL both opaque and usable, and it is written by
`issueOpportunityLink` — a link cannot be obtained without its row.

The resolver's refusals are distinct on purpose: `not-found` for a forged or expired reference (never
`permission-denied`, which would confirm the job exists), `job_closed` for a job that died, and
`not_eligible` for a worker who was never told. The projection returns service, district-level area and
budget — and deliberately omits `address`, `landmark`, coordinates and `clientPhone`, because the brief
forbids client PII at this stage.

| Gap | Why it matters | Next step |
| --- | --- | --- |
| No live end-to-end delivery has been observed | Acceptance ≠ delivery has never been proven against a real handset | Authorised sandbox send, then one authorised live send to an internal number |
| `lastAppOpenAt` is approximated | Reachability is honest but coarse | Add an explicit app-open beacon |
| Stale-location UI | Backend distinguishes `stale`; the opportunity screen still shows a distance | Render district-only when `locationState !== "fresh"` |
| Quiet hours default | Absent by default, so an alert at 02:00 is allowed | Decide a default window (e.g. 22–06) and document it |
| ~~Fallback scheduling~~ | **Closed.** `sendJobAlertFallbackSms` now writes `sms_pending/{messageId}` for any `push_then_sms` decision instead of sending immediately, and `sendPendingSms` (every minute) re-decides and discharges it. Read §14 |
| ~~Inbound STOP handling~~ | **Closed.** `ugatextInbound` verifies the signature, classifies the keyword, writes `sms_suppressions` and appends to the consent ledger. Read §15 |
| ~~Deep link without a resolver~~ | **Closed.** `resolveOpportunityLink` exchanges a reference for the job, after authentication. Read §16 |

The last two are the honest gap between "the decision logic is proven" and "the production loop is
wired". They are listed here rather than described as done.
