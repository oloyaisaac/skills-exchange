# UgaText Messaging Architecture

Status: implemented, sandbox-tested; **not** production-deployed.
Last verified against the live provider: **2026-11-24**.

This document describes the SMS and OTP layer after the migration from Africa's Talking. It records
what was rebuilt, what was deliberately *not* rebuilt, and why. Every provider fact quoted here was
read from the live specification rather than from an introductory example:

| Source | What it established |
| --- | --- |
| `GET https://ugatext.com/api/v1/openapi.json` (OpenAPI 3.0.3) | Endpoint shapes, schemas, error codes, status enums |
| `GET https://ugatext.com/api/v1/health` | Mounted route index, gateway URL, concurrency |
| `https://docs.ugatext.com/` | Pricing, rate limits, sandbox numbers, segment rules |
| `https://docs.ugatext.com/sms/webhooks` | HMAC construction, header names, replay window |
| `https://docs.ugatext.com/sms/otp-verification` | Verify API, anti-abuse limits, sandbox behaviour |
| `https://docs.ugatext.com/known-limitations` | Provider's own documented gaps |

---

## 1. Why an abstraction at all

The brief warned against over-engineering "if a messaging service already exists". One did:
`functions/src/sms.ts`, already built around an injectable `SmsTransport`. So nothing was thrown away.
What was missing was not architecture but **vocabulary** — `parseSmsResponse` collapsed every failure
into `ok: false`, so a caller could not distinguish:

- *wrong credentials* — stop everything, page an operator;
- *out of credit* — stop everything, top up;
- *this number is unreachable* — skip one recipient and keep going;
- *the provider is throttling us* — wait the advertised delay and retry;
- *the request timed out, but it may have been sent* — retry **only** because an idempotency key makes
  it safe.

Those five need five reactions. That distinction is the entire justification for `SmsProvider`.

## 2. The layering

```
        ┌──────────────────────────────────────────────────────────────┐
        │ triggers and sweeps in functions/src/index.ts                │
        │   sweepDispatchWindows → notifyCandidates → SMS fallback     │
        │   ugatextWebhook (inbound receipts)                          │
        │   sweepSmsStatus (polls unresolved messages)                 │
        │   getSmsMessagingOverview (admin, admin-gated)               │
        └───────────────────────────┬──────────────────────────────────┘
                                    │
        ┌───────────────────────────▼──────────────────────────────────┐
        │ PURE DECISION LAYER  (no I/O — the whole thing is testable)  │
        │  notificationPolicy.ts   who is told, on what channel, when  │
        │  batching.ts             group size, expansion, stop rules   │
        │  deliveryTracking.ts     status advance, de-dupe, cost       │
        │  webhookSignature.ts     HMAC verify, replay window          │
        └───────────────────────────┬──────────────────────────────────┘
                                    │
        ┌───────────────────────────▼──────────────────────────────────┐
        │ smsProvider.ts — the seam                                    │
        │  SmsProvider · SmsErrorKind · SmsDeliveryStatus · E.164      │
        └───────────────────────────┬──────────────────────────────────┘
                                    │
        ┌───────────────────────────▼──────────────────────────────────┐
        │ ugatextProvider.ts — the only file that knows a vendor URL   │
        │  POST /sms/send · GET /sms/status/{id} · GET /sms/balance    │
        └───────────────────────────┬──────────────────────────────────┘
                                    │
                     SmsTransport (injected; fetch in production)
```

`service.ts` is the Firestore-bound half. It owns every read and write so there is exactly one place a
message document is created and one place a cost is recorded. `index.ts` calls into it and stays thin.

## 3. Authentication and secrets

UgaText authenticates with two headers, not a body field:

```
Client-ID:     uga_...
Client-Secret: sk_live_...
```

Both live in **Secret Manager only**, declared in `functions/src/index.ts` as
`defineSecret("UGATEXT_CLIENT_ID")` / `defineSecret("UGATEXT_CLIENT_SECRET")`, with the same
`secretOrEnv` fallback the existing Africa's Talking pair uses so emulator and CI runs keep working.

**Verified absent from the client:** `grep -rn "ugatext|UgaText|UGATEXT" app/` returns nothing, and a
scan for `client_secret|sk_live|sk_test|whsec_` under `app/src/main/` returns nothing. The Android app
never holds a provider credential and never sends an SMS; there is no code path from `app/` to a UgaText
endpoint.

The **webhook signing secret** (`UGATEXT_WEBHOOK_SECRET`) is separate from the API pair on purpose:
it authenticates *inbound* traffic, and rotating it must not require rotating outbound credentials.

## 4. The send path

```
job posted
  → sweepDispatchWindows (every minute)
  → runDispatchTick       ← existing matching engine, unchanged
  → notifyCandidates      ← existing push path, unchanged
  → sendJobAlertFallbackSms
        ├ eligibility already decided upstream (matching/eligibility.ts)
        ├ decideChannel       → push_only | push_then_sms | sms_immediate | suppress
        ├ canContact          → consults sms_suppressions at send time
        ├ costRefusal         → budget, wallet, per-worker/job/client/day caps
        └ sendOne             → SmsProvider.send
```

### 4.1 Idempotency, and why it is the storage key

Each message's document id is `jobalert_{jobId}_{uid}_{attempt}`, and **the same string is the
`Idempotency-Key`**. Three separate problems collapse onto one mechanism:

| Situation | Why nothing is duplicated |
| --- | --- |
| A tick is retried by Cloud Functions | The document already exists, so the loop skips the worker |
| A timeout on a send that actually succeeded | The provider replays its cached 200 with `X-Cache-Lookup: HIT` for 24 h |
| Two ticks run concurrently | Both compute the same document id; the second `get` sees the first |

The provider documents the cache window as **24 hours per account**. A retry further out than that
would be a genuine second send, which is why retries are bounded to a few seconds, not hours.

### 4.2 Queued is not delivered

`POST /sms/send` returns HTTP 200 with `status: "queued"`. The docs say this plainly: "A `200` response
means the message is accepted and queued, not yet delivered."

So `SmsDeliveryStatus` has five members, and `queued` is not success:

```ts
type SmsDeliveryStatus = "queued" | "sent" | "delivered" | "failed" | "unknown";
```

`advanceStatus` is **monotonic**: statuses only move forward, and `delivered`/`failed` are terminal.
This exists because webhooks and status polls arrive out of order — a `delivered` webhook routinely
lands before the `sent` poll returns. Taking the later-arriving value would walk a delivered message
backwards, and a stale `queued` could overwrite `failed`, erasing the failure reason.

`isDelivered()` is the only function that answers "did the worker's handset show this", and
`countsAsReached()` uses it. Nothing else does.

### 4.3 Error taxonomy

| Kind | HTTP / code | Retry? | Batch fatal? |
| --- | --- | --- | --- |
| `AUTH` | 401 `INVALID_API_KEY` | no | **yes** |
| `BALANCE` | 402 `INSUFFICIENT_BALANCE` | no | **yes** |
| `INVALID_SENDER` | 403 `SENDER_ID_NOT_APPROVED` | no | **yes** |
| `NOT_CONFIGURED` | *(local)* | no | **yes** |
| `INVALID_NUMBER` | 422 `INVALID_PHONE_NUMBER` | no | no |
| `REJECTED` | 403 / policy | no | no |
| `RATE_LIMIT` | 429 `RATE_LIMIT_EXCEEDED` | **yes** | no |
| `TIMEOUT` | `ETIMEDOUT` / `ABORT_ERR` | **yes** | no |
| `NETWORK` | `ECONNREFUSED` etc. | **yes** | no |
| `SERVER` | 5xx | **yes** | no |

`TRANSIENT_ERRORS` is exactly `{RATE_LIMIT, TIMEOUT, NETWORK, SERVER}` and a test asserts that set
literally, so adding a retryable kind requires editing a test that says why.

The "batch fatal" column is what stops a loop: on `AUTH` or `BALANCE` the job-alert loop `break`s
rather than making twenty-five more API calls that will all fail identically.

When the provider states a delay (`error.retry_after_seconds` on a 429), that value is used. Inventing
an exponential backoff when the provider was explicit is how a client gets throttled harder.

## 5. Webhooks

The provider's contract, verbatim from the docs:

```
X-UgaText-Signature: t=1760425200,v1=5d41402abc4b2a76...
signed payload:      <timestamp>.<raw_json_body>
digest:              HMAC-SHA256(secret, signed payload), lowercase hex
```

And the trap: *"Use the raw request body. Parsing and re-serializing the JSON changes the bytes and
breaks verification."*

### 5.1 The raw-body requirement

This is why the handler reads `req.rawBody` (the Buffer Firebase preserves) and never
`JSON.stringify(req.body)`. A verifier fed a re-serialised body passes in a unit test and fails in
production for any payload whose bytes change on round-trip — which is a subset defined by escaping,
number formatting and key order. A test asserts exactly this: re-serialising the documented envelope
with `JSON.stringify(JSON.parse(raw), null, 2)` fails verification.

### 5.2 Verification order

1. **Signature first, parse second.** A forged body never reaches the JSON parser.
2. **Constant-time compare** (`timingSafeEqual`). A byte-by-byte `===` on a hex digest leaks the prefix
   through timing.
3. **Replay window last.** A test asserts that a *wrong signature with an old timestamp* reports
   `invalid_signature`, not `timestamp_too_old` — otherwise the clock check is a free oracle.
4. **Fails closed.** An unconfigured secret returns `missing_secret`; there is no
   "skip verification when no secret is configured" branch, which is how a webhook becomes an
   unauthenticated write endpoint.

### 5.3 Exactly-once processing

The event key is claimed with a **create-if-absent** write to `sms_webhook_events/{key}`, keyed on
`X-UgaText-Event`'s `event_id` (`evt_...`), falling back to a deterministic composite when the provider
omits it. `create` fails when the document exists, so a provider retry returns `{duplicate: true}`
without touching the message. `set` would have been wrong here — overwriting is precisely the operation
that turns exactly-once into at-least-once.

A bounded `ReplayCache` (2,000 ids, 2× the 5-minute window) closes the gap the timestamp alone leaves:
within the window a captured request is otherwise replayable without limit.

### 5.4 What is acknowledged, and what is not

| Event | Action |
| --- | --- |
| `sms.sent` / `sms.delivered` / `sms.failed` | Verified, de-duplicated, applied to the message |
| `payment.completed` / `balance.low` / `wallet.topup` | Verified and acknowledged with `{ignored}`, **not** applied — not a delivery observation |

A 200 is returned only after processing. A database failure returns 500 so the provider retries, which
is correct for a transient failure and wrong for a malformed permanent one (that returns 400).

## 6. The honest online model

The brief's requirement is that an FCM token is not evidence that a worker is online. A token survives
reinstall, persists while the phone is off, and is never revoked when a worker ignores push for a month.

```ts
type Reachability = "push_reliable" | "push_uncertain" | "push_stale" | "unknown";
```

| Input | Result |
| --- | --- |
| No token | `unknown` — **not** offline |
| Token, no `lastAppOpenAt` | `unknown` |
| Opened app < 2 h ago | `push_reliable` |
| Opened 2 h – 72 h ago | `push_uncertain` |
| Opened > 72 h ago | `push_stale` |
| `lastAppOpenAt` in the future (clock skew) | `unknown` |

`unknown` triggers the SMS fallback. It is never read optimistically as "present".

Location freshness is separate: `fresh` (< 24 h) permits distance matching; `stale` and `missing` fall
back to district matching, and the UI must show a district rather than a fabricated kilometre figure.

## 7. Channel decision

| # | Situation | Decision |
| --- | --- | --- |
| 1 | Reachable by push | `push_only` |
| 2 | Uncertain push | `push_then_sms` (SMS **queued** for the fallback delay) |
| 3 | Stale push | `push_then_sms` |
| 4 | No push token | `sms_immediate` |
| 5 | Push disabled, SMS allowed | `sms_immediate` |
| 6 | Push and SMS disabled | `suppress: alerts_disabled` |
| 7 | SMS off, push on | `push_only` |
| 8 | No phone number | `push_only` (never `sms_immediate`) |
| 9 | Per-job SMS cap reached | `push_only` — the cap refuses the fallback, not the notification |

`push_then_sms` means **"send push now, queue SMS for later"**, never "send both now". The fallback is
suppressed if the worker acknowledges, and re-checks the job lifecycle at dispatch time:

```ts
shouldSendFallback({ acknowledged, job, decidedAt, delayMs, now })
```

A job cancelled during the 90-second delay therefore never sends the queued SMS. This is the brief's
"stopping rules applied even to already-queued SMS", expressed as one function called in two places —
once when the batch is built, again immediately before the send.

## 8. Suppression and preferences

Every suppression carries a distinct reason, because "we never sent it" and "the worker said stop" must
be distinguishable in an audit:

| Reason | Trigger |
| --- | --- |
| `job_not_open` / `job_cancelled` / `job_expired` / `job_assigned` / `job_closed` | Job lifecycle |
| `worker_opted_out` | `sms_suppressions` row is active (checked at send time) |
| `alerts_disabled` | `prefs.jobAlerts === false`, or both channels off |
| `category_not_wanted` | Job category not in `prefs.categories` (empty list = all) |
| `outside_max_distance` | `distanceKm > prefs.maxDistanceKm` |
| `already_notified` | Same worker, same attempt number |
| `quiet_hours` | Inside the worker's window, evaluated in **Africa/Kampala (UTC+3)** |

Duplicate suppression is keyed on **job + worker + stage**, where stage is the dispatch attempt number.
A worker legitimately hears about a job once per group they belong to; a second attempt at a wider
radius is a genuinely new opportunity, not a duplicate. A test asserts that attempt 2 is *not*
suppressed by attempt 1 and that one worker's send does not suppress another's.

Marketing consent is a separate flag from security/transactional messages and defaults to **off**.
OTP is always deliverable to a registered phone: a worker cannot opt out of receiving a code they
themselves requested.

## 9. Message wording

The SMS says *general area*, never an address:

> `Skills Exchange: new Plumbing job near Kawempe. You may be considered. Open: https://…/j/xxxxxxxxxxxxxxxx`

`buildOpportunitySms` never receives the client's address or phone number, so it cannot leak them.
`smsWordingViolations()` is the automated half, checked in tests, flagging:

- `promises_selection` — "you have been selected" / "you were chosen" / "you are hired"
- `contains_phone_number` — `+2567…` or `07…`
- `contains_street_address` — "Plot 42", "House number 7"
- `contains_national_id` — "NIN", `CM…` forms
- `multi_segment` — more than one segment

### 9.1 A cost defect found by this work

The first implementation truncated long service names with `…` (U+2026). That character is **not in the
GSM 03.38 default alphabet**, so a single ellipsis flips the whole message to UCS-2: the per-segment
budget drops from 160 characters to 70 and the message **costs twice as much** (UGX 25 → UGX 50). It
looked correct in every test that did not count segments.

The fix uses an ASCII `...`, and a regression test asserts the rendered text contains no `U+2026`, is
GSM-7, and is one segment. `segmentsFor()` implements the real rule (160/153 GSM-7, 70/67 UCS-2) so
templates are measured rather than eyeballed.

## 10. Cost control

`costRefusal` is checked before every send, and in this order — the first two stop *everything*:

| Order | Limit | Env var | Default |
| --- | --- | --- | --- |
| 1 | Monthly budget (UGX) | `SMS_MONTHLY_BUDGET_UGX` | 300,000 |
| 2 | Minimum wallet balance | `SMS_MIN_WALLET_BALANCE_UGX` | 5,000 |
| 3 | Platform/day | `SMS_MAX_PER_DAY` | 1,000 |
| 4 | Per worker/day | `SMS_MAX_PER_WORKER_DAY` | 4 |
| 5 | Per client/day | `SMS_MAX_PER_CLIENT_DAY` | 200 |
| 6 | Per job | `SMS_MAX_PER_JOB` | 60 |

Two deliberate details:

- **Zero means unlimited**, not disabled. A zero cap must never silently silence every alert.
- **An unknown wallet balance does not block sending.** The balance endpoint is one API call per sweep,
  not per message; a transient failure there must not stop job alerts. A test asserts this.

Cost is recorded per message from the provider's own `cost_ugx`, rolled into `sms_cost_daily/{UTC day}`
and `sms_cost_month/{YYYY-MM}`. **Sandbox sends cost zero and are recorded as a separate counter**, so a
test run cannot appear as spend or drift the monthly budget.

Real rates, from the docs (2026-11-24): **UGX 25 per segment on Starter**, UGX 23 from a UGX 250,000
deposit (Business), UGX 22 from UGX 2,200,000 (Enterprise), per segment. Uganda is the platform's only
market, so the cost model does not need multi-currency conversion.

## 11. Batching and stop rules

`BatchPolicy` is configurable and **validated at startup**:

```ts
{ pushGroupSize, smsGroupSize, radiusLadderKm, maxRadiusKm, minResponseRate, maxWorkersPerJob }
```

Validation throws on a descending radius ladder or a zero group size, because
`matching/dispatch.ts` learned the hard way that those fail as *"nobody nearby"* — indistinguishable
from a quiet city, and debugged for days.

Expansion stops on the first of:

1. `max_workers_reached` — the total ceiling, checked **before** the radius so spend is actually capped;
2. `radius_exhausted` — no next rung, or beyond `maxRadiusKm`;
3. `response_below_threshold` — the last group's response rate fell under `minResponseRate`. A wider
   ring is a weaker audience by construction; paying for it after the first ring was ignored is not
   justified.

An empty ring at the current radius still allows a wider one (`no_candidates_at_this_radius`).

## 12. Persistence

| Collection | Writer | Reader | Client access |
| --- | --- | --- | --- |
| `sms_messages/{id}` | `sendOne` | status sweep, admin callable, cost ledger | **none** |
| `sms_provider_index/{providerMessageId}` | `indexProviderMessage` | webhook, sweep | **none** |
| `sms_webhook_events/{eventKey}` | webhook | webhook (de-dupe) | **none** |
| `sms_cost_daily/{YYYY-MM-DD}` | `recordCost` | admin callable | **none** |
| `sms_cost_month/{YYYY-MM}` | `incrementMonthSpend` | budget check | **none** |
| `sms_suppressions/{msisdn}` | opt-out handler, admin | `canContact` | **none** |
| `users/{uid}/notification_prefs/**` | server only | settings screen | owner **read** |
| `sms_pending/{pending_{id}}` | `sendJobAlertFallbackSms` | `sendPendingSms` | **none** |

Every one of these is `allow read, write: if false` (except the preferences read) and each is proven by
an executed emulator test, not asserted in prose. `check_rules_test_coverage.mjs` enforces that
mechanically: a collection in `firestore.rules` that the rules suite never names is a failure, because
"an unexercised rule and a missing rule look the same from here".

## 13. OTP

| Africa's Talking | UgaText | Shape change |
| --- | --- | --- |
| `POST /version1/otps` | `POST /verify/start` | `requestId` → `verification_id` |
| `POST /version1/otps/{requestId}/verify` | `POST /verify/check` | Same idea; returns `attempts_remaining` |

The migration is a **swap of two calls**, not a rewrite, because everything hard was already provider
independent in `functions/src/otp.ts` and `index.ts`:

- per-phone send cooldown and hourly cap (`evaluateSendRate`)
- attempt accounting *before* the provider call, so a hung request cannot be retried freely
- per-IP throttle (20/hour)
- a hashed challenge document keyed by phone
- `findOrCreateUserByPhone`, custom token issuance, `verifyOtpDestinationFields`

UgaText additionally offers CSPRNG codes hashed with HMAC-SHA256 and a per-session salt, constant-time
comparison, and automatic refund of reserved units on `SMS_DELIVERY_FAILED` (documented). Its own
anti-abuse limits — 60 s resend cooldown, 5 OTPs/hour/phone, 30/min/IP, 300/min/account — are defence in
depth, **not** a replacement for ours: theirs are per provider-account, ours are per our endpoint, and
neither sees the other's counters.

### 13.1 The isolation guarantee

`loadOtpConfig` returns `null` unless `UGATEXT_OTP_ENABLED` is literally `"true"` **and** credentials are
present. `selectOtpProvider` returns `null` rather than throwing.

> **`null` means "stay on the current path", never "fail registration".**

That is the brief's blocker rule made structural. Until UgaText OTP approval is confirmed on the live
account, registration and login behave exactly as they do today. A test asserts each of these.

### 13.2 Sandbox caveat

In sandbox or test mode the provider approves `123456` unconditionally. A sandbox approval therefore
proves the integration, **never** a real phone number, and must not be used as evidence that a worker's
phone is verified.

## 14. Failed sends are recorded too

`sendOne` writes the message document **before** calling the provider, then updates it. A timeout
therefore leaves a record with status `unknown` rather than no record at all — and that population is
exactly what an operator needs to see. A send refused on cost is recorded with `COST_REFUSED` and the
reason, so "why was this worker not told" is answerable from data.

## 15. What is deliberately absent

- **No unrestricted SMS callable.** The cheapest way to be certain one does not exist is not to write
  one. Every message originates from a trigger or a sweep, carries its own idempotency key, and passes
  the cost gate.
- **No `bulk` request.** The provider accepts 5,000 recipients per call, but a single bulk request
  cannot carry a per-worker idempotency key, so one worker's retry could duplicate another's message.
  "Bulk" here is a bounded loop of single sends, chunked only to stay inside the function deadline.
- **No client-side SMS.** Verified by scan (§3).
- **No marketing/broadcast path.** That requires separate UCC consent records and is out of scope.

## 16. Known gaps and open items

| Item | State |
| --- | --- |
| Provider sender ID `SKILLSX` | **Not registered.** `loadUgaTextConfig` refuses to build without an approved ID rather than defaulting to a plausible brand string |
| Live sender-ID approval | Pending UCC/telecom process; see the migration report |
| Real delivery receipt | Not yet observed end-to-end — no live send has been authorised |
| Deep-link reference secret | `OPPORTUNITY_REF_SECRET` must be provisioned; the code falls back to the webhook secret so a missing value degrades rather than breaking, but the dedicated secret is what production should use |
| `POST /sms/dlr` | Provider's carrier ingestion endpoint; unused. We consume outbound webhooks instead |
| Scheduled sends | Provider documents no endpoint listing scheduled messages; we do not use `/sms/schedule` |
| Push `lastAppOpenAt` | Written today by `lastPushTokenAt` heuristics; an explicit app-open beacon would be more honest. It only refines the model — `unknown` already triggers the right fallback |
| Stale-location UI | Backend distinguishes `stale`; the opportunity screen still shows a distance rather than a district when location is stale |

## 17. Evidence

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` (functions) | clean |
| Backend pure-core suite | **1095 / 1095** |
| Backend callable suite | **85 / 85** |
| New messaging tests | 31 provider + 45 delivery/cost/batching + 47 policy + 23 OTP = **146** |
| Firestore rules suite | 132 declared (122 executed, 10 gated) — 10 new messaging tests |
| Guard sweep | **84 / 85** (`check_lint_report` needs a Gradle artefact) |
| Credentials in `app/` | none (scanned) |

Every count above is pinned in CI. A stale count is treated as a failing check, not a stale comment.
