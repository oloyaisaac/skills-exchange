# Production SMS test — approval sheet

**Status: NOT SENT. Awaiting explicit approval.** Nothing in this repository has sent a real SMS, and
nothing will until the owner approves the four items in §2.

This document exists so the test is one word away rather than one round of design away. Everything
below was computed from the code as it stands, not estimated.

---

## 1. What the test proves, and what it does not

| Proves | Does not prove |
| --- | --- |
| That the production credentials work | That the worker experience is good |
| That a real handset receives the message | That delivery webhooks arrive (that needs a registered webhook) |
| That one segment is really one segment (the charge is evidence) | That OTP works (separate account permission) |
| That the URL resolves on a real device | That the app opens it (needs the installed build) |

The last column matters: a green result here is the **first** evidence, not the last. The classification
in `AGENT_STATE.md` stays "NOT READY FOR PRODUCTION" until the webhook round-trip is also observed.

---

## 2. The four things needing approval

### a. The destination number

| Field | Value |
| --- | --- |
| Format used by the code | `+2567XXXXXXXX` |
| Requested | **`+2567•••••••`** — the owner supplies the real digits |
| Whose number | Must be the owner's own, or a number whose holder has agreed |

The normaliser accepts `+2567…`, `2567…` and `07…` and rejects landlines; it does not guess a country
code for a bare local number, because a wrong `+256` prefix on a foreign number is a billable
mis-send.

### b. The exact message

```
Skills Exchange: new Plumbing job near Kawempe. You may be considered. Open: https://skills-exchange.app/j/Er5JcMinPDsR5lY2
```

- **123 characters**, GSM-7, **1 segment** — measured, not assumed.
- The reference is a real 16-character base64url value of the right shape. It is **not** indexed, so the
  link will refuse honestly rather than open a job that does not exist. That is the correct behaviour to
  observe on a real device.
- **Re-verified 2026-11-24 against the merged code**, so these are measurements of what will actually be
  sent rather than of an earlier draft:
  `segmentsFor(body) -> 1`, `smsWordingViolations(body) -> []`, `[...body].length -> 123`, and a
  GSM-7 ASCII check over every character. `buildReference("unit-test-secret","job_abc","uid_xyz",
  "2026-11-24")` returns `JsMwNN7teltlAyu4` — 16 characters, base64url-safe, deterministic, and
  different for a different uid — which is the shape this sample reference imitates.
- No client name, address, landmark, phone number or National ID. The area is a district (`Kawempe`), as
  the brief requires.
- Passes `smsWordingViolations` — the same guard the sender applies, so the test exercises the production
  text rather than a hand-written one that could pass while the real path fails.

### c. Estimated cost

**UGX 25.** One segment at the Starter rate, confirmed from the live docs on 2026-11-24. The response's
`cost_ugx` and `segments` fields are the evidence: if the provider reports `segments: 1` and
`cost_ugx: 25`, the message is what this document says it is.

### d. Confirmation that this uses the live API

- `POST https://ugatext.com/api/v1/sms/send`
- Authentication: `Client-ID` + `Client-Secret` headers, read from Secret Manager. Never logged.
- **No sandbox flag is set.** The provider reports `mode` in its response; `live` is the expected value
  and `sandbox` means the credentials are test credentials and the send proves nothing about production.
- One message, one recipient. No bulk call — a bulk request carries one idempotency key for 5,000
  recipients, which cannot be made idempotent per worker.

---

## 3. Prerequisites, in order

All four are account actions that cannot be performed from this environment.

1. `UGATEXT_CLIENT_ID` and `UGATEXT_CLIENT_SECRET` in Secret Manager.
2. Wallet funded — `GET /sms/balance` must report a usable `account_status`.
3. `UGATEXT_SENDER_ID` set to the **approved** sender ID. The code refuses to send without one; it will
   not borrow the documentation's default.
4. Deployment of the function that performs the send, separately authorised.

If any is missing the code fails closed with a specific error rather than sending from a borrowed
identity or an unconfigured account.

---

## 4. What happens after approval

1. Send **exactly one** SMS through the production path — not a `curl`, not a console test. The point is
   to exercise the code that will send every job alert.
2. Record the full provider response: `message_id`, `status`, `segments`, `encoding`, `cost_ugx`,
   `mode`, `network`, `created_at`.
3. Poll `GET /sms/status/{message_id}` until the status is terminal, and record how long it took. This
   distinguishes "accepted" from "delivered", which is the whole reason the status machine exists.
4. **Ask the owner to confirm the handset showed the message.** The provider's `delivered` is a network
   report; the owner's confirmation is the only direct evidence, and the brief requires not claiming
   delivery without it.
5. Compare `cost_ugx` against the balance change from `GET /sms/balance` taken immediately before and
   after. A charge that does not match the reported cost is a discrepancy worth knowing about before
   thousands of messages are sent.
6. Tap the link on the handset and record what happens. With the app not installed this is expected to
   open a browser; the important observation is that the URL is reachable and the reference is intact.

---

## 4A. The other three production tests

Test **A** is §2–§4 above. These are B, C and D. Each needs the same explicit approval as A, because each
spends money or touches a real person's phone. **None has been run.**

### Test B — one complete real OTP verification cycle

| | |
|---|---|
| **Proves** | UgaText Verify issues a code, the backend accepts it, and `verifyOtp` mints a working custom token. This is evidence level 6, the only level that proves sign-in works. |
| **Prerequisites** | Deployment (D-01), `UGATEXT_CLIENT_ID`/`_SECRET`, `UGATEXT_OTP_ENABLED=true`, `UGATEXT_OTP_SERVICE_ID` set, wallet funded, OTP permission on the account |
| **Destination** | Your own handset. **Not** a worker's, not a test number, not a sandbox number. |
| **Cost** | UGX 25 per code (6 segments or fewer). Expect 1 code; a resend doubles it. |
| **Approval needed** | The phone number, and confirmation that switching sign-in to UgaText is intended now |
| **Expected result** | `POST /verify/start` → `verification_id`, `expires_at`, `resend_after`. The handset receives a code from the approved sender. `verifyOtp` returns `{token, uid, isNewUser}`. `signInWithCustomToken` succeeds in the app. |
| **Negative half — do this too** | Submit a wrong code: expect `attempts_remaining` to decrement and the error to read as "incorrect", not as an operator fault. Do it 5 times: expect `attempts_exhausted` and the provider's own `MAX_ATTEMPTS_EXCEEDED` to agree. This is the half that proves the attempt limit is real rather than merely coded. |
| **What would falsify it** | A `200` from `/verify/start` with no SMS arriving (that is acceptance, not delivery); `verifyOtp` accepting an unapproved code; a code working twice. |
| **Record** | `verification_id`, timestamps, `attempts_remaining` after each wrong code, and whether the SMS arrived. Never record the code. |

### Test C — one real worker notification, end to end

| | |
|---|---|
| **Proves** | The dispatch chain reaches a real worker through UgaText: eligibility → reachability → quiet hours → dedupe → cost gate → `sendOne` → provider. |
| **Prerequisites** | Deployment, sender ID, credentials, funded wallet, **and a real job posting in a district with at least one eligible worker** |
| **Destination** | An eligible worker who has consented to alerts — or your own number registered as a worker profile, which is the safer first choice |
| **Cost** | 1 segment = UGX 25, unless the ladder expands to a second group (another UGX 25 per recipient) |
| **Approval needed** | The job, the district, and which worker may receive it |
| **Expected result** | `sweepDispatchWindows` fires within 60 s; `sms_messages/jobalert_{jobId}_{uid}_{attempt}` exists with `status: "queued"` and a `providerMessageId`; `sms_provider_index` has the reverse mapping; `sms_cost_daily/{day}` increments by 25; the handset shows a message from the approved sender, within 160 characters |
| **The check that matters** | If the worker's FCM token is present, the message is **not** sent — push is tried first and SMS is only for workers unreachable by push. A send to an app-installed, foregrounded worker would be a delivery bug. |
| **What would falsify it** | A message sent twice for one job+worker+stage; a send that bypassed the cost gate; a message with no `sms_messages` row (which is exactly the S-2 defect). |

### Test D — one delivery-status verification

| | |
|---|---|
| **Proves** | The status machine advances from `queued` toward `delivered` on real evidence, and the webhook signature verification accepts a genuine UgaText call. |
| **Prerequisites** | Test A or C already sent, **and** the webhook registered at the deployed `ugatextWebhook` URL with `UGATEXT_WEBHOOK_SECRET` matching the `whsec_…` |
| **Destination** | The same handset as A/C — reuse the message rather than sending a new one |
| **Cost** | **Zero.** This test observes; it must not send. |
| **Approval needed** | None beyond A/C, but do not proceed if the webhook is unregistered — a "success" would only prove the poll works |
| **Expected result** | `GET /sms/status/{message_id}` returns a terminal status, **or** a `sms.delivered` webhook arrives and `applyObservation` advances the record exactly once. `sms_webhook_events/{eventKey}` has one row per event, and a replayed event adds no second row. |
| **What would falsify it** | A record reaching `delivered` with no provider evidence; a duplicate event advancing the funnel twice; a webhook accepted with a tampered body. |
| **Why this is separate from A** | A proves the provider accepted. D proves the platform learned what happened afterwards. They fail independently: A can pass while D is dead, and that is the state a launch would most regret not noticing. |

---

## 5. Failure modes and what each means

| Symptom | Means | Next |
| --- | --- | --- |
| `401 INVALID_API_KEY` | Credentials wrong or not the production pair | Re-check Secret Manager; no retry |
| `402 INSUFFICIENT_BALANCE` | Wallet unfunded | Fund it; the code never auto-tops-up |
| `403 SENDER_ID_NOT_APPROVED` | Sender ID not approved for this account | Wait for approval; do not substitute |
| `422 INVALID_PHONE_NUMBER` | Destination not a reachable mobile number | Confirm the number with the owner |
| `429 RATE_LIMIT_EXCEEDED` | Provider throttle | Read `retry_after_seconds`; irrelevant for one message |
| `200` with `success:false` | **The trap.** The body, not the status, carries the failure | Already handled: the parser checks the body |
| `200` + `mode: "sandbox"` | Test credentials | The send proves nothing; stop and report |

---

## 6. What this test does not close

- **Webhook delivery.** Needs the endpoint registered with the provider, which needs a deployed URL.
  Until then `sweepSmsStatus` is the only status source, and this runbook's §4.3 exercises it.
- **OTP.** Covered separately as Test B in §4A; needs its own account permission, and sign-in stays on
  Africa's Talking until then, by design.
- **Test C and D.** Both need a deployed function and a real job/worker; neither is a unit test and
  neither can be simulated without claiming evidence that does not exist.
- **The app opening the link.** Needs an installed build; this environment has no device.
