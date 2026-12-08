# Skills Exchange — Production Readiness Investigation

**Date:** 2026-11-24
**Scope:** Read-only investigation of the UgaText messaging/OTP migration, worker notifications, Android integration and production readiness.
**Branch:** `arena/15535ed2-skills-exchange` @ `89e4a69`
**Nature of this document:** Investigation only. No code was modified, nothing merged or pushed, no SMS sent, no payment initiated.

> **Update, same day — implementation round (MSG-028..033).** This document is retained as the record of
> what the investigation found. Three of its findings have since been *addressed in code*, and all three
> were closed rather than merely re-documented:
>
> | Finding | Status after MSG-028..033 |
> | --- | --- |
> | **S-1** `UGATEXT_SENDER_ID` unconfigured | **FIXED** — `defineString` parameter, written into `functions/.env` by the Deploy workflow, deploy step fails when absent, `sms_admin_alerts` fault when declared-intent-but-cannot-send |
> | **S-2** fallback spend untracked | **FIXED** — Africa's Talking is a first-class `SmsProvider`; both legs of `sendSmsAlert` go through `sendOne` |
> | **S-3** rules not deployed | **WORKFLOW FIXED, DEPLOYMENT STILL ABSENT** — the Deploy job can no longer *name* itself a deployment when it skipped, and a `preflight` job reports exactly which input is missing. The rules are still not live. |
> | **S-4/S-5** | Unchanged — both were clear |
>
> **Everything in §12 still applies.** No credential exists, nothing is deployed, and evidence levels 3-6
> remain untested. The fixes below remove reasons the deployment *could not have worked*; they do not
> deploy anything, and they do not constitute production verification.

---

## 1. Executive summary

**The code is complete and well-tested. The deployment is not live. Nothing has ever sent a real SMS through UgaText, and nothing will until five account-level actions are taken by you.**

The single most important finding is not a bug — it is a **configuration fact**:

> The `Deploy` workflow ran on `main` at commit `f72eee5` and **succeeded**, but steps 6–8 were **skipped** and step 9 — *"Report that nothing was deployed"* — **ran**. The repository secret `FIREBASE_SERVICE_ACCOUNT` is not set.

Consequences, stated precisely:

| Thing | Reality |
|---|---|
| Security rules in `firestore.rules` | **Not deployed.** The hardened rules exist only in the repository. |
| Cloud Functions in `functions/src` | **Not deployed.** None of the messaging code runs anywhere. |
| UgaText credentials | **Not in Secret Manager** (unverifiable from here, but the deploy gate proves no deploy credential exists). |
| Any SMS ever sent via UgaText | **Zero.** No receipt, no webhook, no delivery. |
| Any OTP verified via UgaText | **Zero.** |
| Android APK built | **Yes** — CI `Release build (R8 + shrink)` is green. |

The good news is substantial: the UgaText integration is genuinely complete at the code level. 1328 backend unit tests pass locally, 11/11 checks passed on PR #194, and the OTP contract matches UgaText's published production API field-for-field. There is **no invention** in the integration — I verified `/verify/start`, `/verify/check`, `/sms/send`, `/sms/balance` and `/sms/status/{id}` against UgaText's own documentation.

**One real code defect** was found: `UGATEXT_SENDER_ID` is read from `process.env` but is declared as neither a Secret Manager secret nor a parameterised-config parameter, and the deploy workflow never writes it. On a CI deploy it will be empty, every send will be refused at config load, and job-alert SMS will silently degrade to Africa's Talking. This is the same *class* of defect as MSG-017/MSG-020, which were fixed by adding secrets to `runWith()` — but this instance cannot be fixed that way, because it is not a secret.

**Three account actions block everything**, in order: fund the wallet, get the sender ID approved, store the two credentials. See §12.

---

## 2. What you have been doing

### Original task
Migrate the platform's SMS and OTP from Africa's Talking to UgaText, on a production trajectory, without breaking login/registration.

### What was built

A provider seam (`functions/src/messaging/`) so that no caller above it knows a vendor URL:

| File | Purpose |
|---|---|
| `smsProvider.ts` | `SmsErrorKind` (10 kinds, each with a different *reaction*), `SmsReceipt`, `isDelivered`, E.164 normalisation |
| `ugatextProvider.ts` | The **only** file holding a UgaText URL. Injected transport, 10 s timeout, `Idempotency-Key` |
| `otpProvider.ts` | UgaText Verify (`/verify/start`, `/verify/check`) behind `UGATEXT_OTP_ENABLED` |
| `deliveryTracking.ts` | `SmsMessageRecord`, `applyObservation`, `DEFAULT_COST_LIMITS` |
| `service.ts` | `sendOne`, `countTodaySends`, `readSpend`, `incrementMonthSpend`, `readDeliveryFunnel` |
| `webhookSignature.ts` | HMAC-SHA256 over `<t>.<raw_body>`, constant-time compare, 5-minute window |
| `queue.ts`, `optOut.ts`, `notificationPolicy.ts`, `batching.ts`, `alertRouting.ts`, `opportunityLinks.ts` | Pending queue, STOP handling, quiet hours/duplicate suppression, batch ladder, legacy fallback policy, opaque deep links |

Wired into `functions/src/index.ts` as `ugatextWebhook`, `ugatextInbound`, `sweepSmsStatus`, `getSmsMessagingOverview`, `sendPendingSms`, `resolveOpportunityLink`, and inside the existing `notifyCandidates` → `sendJobAlertFallbackSms` seam.

### Problems found and fixed (the MSG series)

Each of these was a defect where **code existed, was tested, was documented — and was never actually called, or was called with the wrong configuration.** This is the pattern that mattered most on this project:

| ID | Defect |
|---|---|
| MSG-002..008 | Features implemented, documented, and unreachable |
| MSG-011..017 | Seven more of the same; **MSG-017**: `sweepDispatchWindows` — the *only* caller of the SMS fallback — mounted no secrets, so `ugatextProviderFromSecrets()` returned `null` on every run |
| MSG-018..021 | Retry, ceiling and opt-out paths shared defects |
| MSG-022..024 | `planAttemptClosing`/`buildClosedNotice` unwired; TIMEOUT/NETWORK no failover; `DispatchConfig.batchPolicy` |
| MSG-025 | A documented `message.*` delivery-receipt alias was acknowledged and thrown away |
| MSG-026 | Sandbox sends were counted against the **live** monthly budget |
| MSG-027 | Two documented per-worker and per-client daily SMS caps were wired to a hardcoded zero |

### Deliberately left alone (decided, not overlooked)
- `sendSmsAlert` bypasses the `costRefusal` gate — correct, because it is the SOS/security path.
- `advanceStatus` stickiness and terminal-state cost corrections — sound.

### What is incomplete
Nothing in *code*. Everything remaining is **account-level and deployment-level** (see §11, §12).

---

## 3. Current Git and PR status

**Branch:** `arena/15535ed2-skills-exchange` · **HEAD:** `89e4a69` *"MSG-027: two documented cost caps were wired to a hardcoded zero"* · **Working tree:** clean.

**Nothing of mine is unmerged.** `git log origin/main..HEAD` returns **empty**. `origin/main` is `f72eee5` *"Merge pull request #194"*. Verified by ancestry check (`git merge-base --is-ancestor`) that all eight of my commits — `6d28559`, `b825ff0`, `038d614`, `0cbda1b`, `f7b97cf`, `ff93d07`, `002fe8e`, `89e4a69` — are reachable from `origin/main`.

### PR #188 and #189 — both MERGED

| PR | State | Merged (UTC) | Head | Title |
|---|---|---|---|---|
| **#188** | **MERGED** | 2026-12-07 17:18:34 | `91e68ad` | feat(messaging): migrate SMS/OTP to UgaText behind a provider seam |
| **#189** | **MERGED** | 2026-12-07 19:01:45 | `2064bc6` | MSG-002..008: fix the features that were implemented, documented, and… |
| #190 | MERGED | 2026-12-08 08:12:45 | `3262ff4` | MSG-011..017 |
| #191 | MERGED | 2026-12-08 09:23:52 | `b825ff0` | MSG-018..021 |
| #192 | MERGED | 2026-12-08 09:55:57 | `f7b97cf` | MSG-022..024 |
| #193 | MERGED | 2026-12-08 10:20:27 | `ff93d07` | MSG-025 |
| #194 | MERGED | 2026-12-08 11:11:13 | `89e4a69` | MSG-026 |

**Open pull requests: none.** (`gh pr list --state open` → empty.)

**Work on branches not in main: none.** Every commit on this branch is an ancestor of `origin/main`.

### Latest CI

| Run | Workflow | Result |
|---|---|---|
| `48043108659` | CI (MSG-027) | **8/8 pass** |
| `48043108651` | Android build (MSG-027) | **2/2 pass** |
| `48047252155` | CI (main @ `f72eee5`) | pass |
| `48047252121` | Android build (main @ `f72eee5`) | **pass** (Release build R8 + Compile/unit tests) |
| **`48047251948`** | **Deploy (main @ `f72eee5`)** | **"success" but NOTHING DEPLOYED** — see §1 |

The Deploy result is the one to read carefully. GitHub reports `success`. The job's step list is the evidence:

```
6 Install firebase-tools              -> skipped
7 Prepare functions and secrets       -> skipped
8 Deploy                             -> skipped
9 Report that nothing was deployed    -> success
```

The workflow is deliberately built so a missing credential is a *warning*, not a red build — the header comment explains that `main` going red on every push would make a real deploy failure indistinguishable. The cost of that decision is that `success` here means "the checks ran", not "the code shipped".

---

## 4. UgaText integration status

Fifteen questions, answered with file evidence. No credential values appear anywhere in this section or in the repository.

| # | Question | Answer | Evidence |
|---|---|---|---|
| 1 | Is there a single provider seam? | **Yes** | `functions/src/messaging/smsProvider.ts`; zero vendor URLs above it (`grep` for `ugatext.com`/`africastalking` in `service.ts`, `deliveryTracking.ts`, `queue.ts` → 0 matches) |
| 2 | Where are the vendor URLs? | **One file** | `ugatextProvider.ts:39` `UGATEXT_BASE_URL = "https://ugatext.com/api/v1"` |
| 3 | Is authentication implemented? | **Yes** | `Client-ID` / `Client-Secret` headers, `ugatextProvider.ts` send path |
| 4 | Are credentials read from Secret Manager? | **Yes** | `index.ts:65–66` `defineSecret("UGATEXT_CLIENT_ID")`, `defineSecret("UGATEXT_CLIENT_SECRET")` |
| 5 | Is every sending function mounting them? | **Yes — verified by a guard** | `scripts/check_secret_mounting.mjs` passes; `sweepDispatchWindows` mounts `[...UGATEXT_SECRETS, ugatextWebhookSecret]`; `onJobCreated` mounts `[...AFRICA_TALKING_SECRETS, ...UGATEXT_SECRETS]` |
| 6 | Is the send endpoint correct? | **Yes** | `POST /sms/send`, `ugatextProvider.ts:362` |
| 7 | Is the balance endpoint correct? | **Yes** | `GET /sms/balance`, `ugatextProvider.ts:392` |
| 8 | Is a status endpoint implemented? | **Yes** | `GET /sms/status/{providerMessageId}` with a `^[A-Za-z0-9_\-]{1,128}$` guard before it is interpolated |
| 9 | Is idempotency used? | **Yes** | `Idempotency-Key` header, `ugatextProvider.ts:363`; document id `jobalert_{jobId}_{uid}_{attempt}` is the same string |
| 10 | Is the webhook signature verified? | **Yes** | `webhookSignature.ts:120` `createHmac("sha256", secret).update(\`${timestamp}.${rawBody}\`)`; `timingSafeEqual`; 5-minute window; **signature checked before the clock** |
| 11 | Does the webhook fail closed? | **Yes** | Missing/invalid signature rejected before any Firestore write |
| 12 | Are the documented error codes mapped? | **Yes** | `classifyFailure` + `parseErrorEnvelope`; 422 dual-code `INVALID_PHONE_NUMBER` / `NUMBER_SUPPRESSED_ON_OPT_OUT_LIST` both handled |
| 13 | Are the delivery-receipt aliases handled? | **Yes** | `canonicalDeliveryEvent` maps `message.*` → `sms.*` (MSG-025); unknown → `null`, never silently accepted |
| 14 | Is the reply/opt-out path implemented? | **Yes** | `ugatextInbound` writes `sms_suppressions`; only `sms.*`-prefixed events accepted |
| 15 | Is **Africa's Talking** fully removed? | **No — deliberately retained as fallback** | `AFRICA_TALKING_SECRETS` still mounted on `onJobCreated`, `dispatchSosIncident`, `sendOtp`, `verifyOtp`. `LEGACY_SMS_FALLBACK_ENABLED` defaults **true** |

### On Q15 — the exact residual dependency

Africa's Talking is not dead code; it is a live, default-enabled fallback:

- **`sendSmsAlert`** (`index.ts:2319`) tries UgaText **first** (`ugatextProviderFromSecrets()` at 2325), and only reaches `loadSmsConfig`/`createSmsSender` (AT) if `fallbackPermitted` allows. *I initially misread this as AT-only; reading the full function corrected it — the UgaText attempt is the first thing it does.*
- **`sendOtp`/`verifyOtp`** fall back to `callAfricaTalkingOtp` when `selectOtpProvider` returns `null` (`UGATEXT_OTP_ENABLED` not literally `"true"`, or credentials absent).
- No Africa's Talking **webhook** is mounted — `grep` for `africasTalkingWebhook`/`smsDeliveryWebhook` → 0 matches. AT fallback sends are therefore **untracked**: no receipt, no cost accounting, no status sweep.

That last point is a genuine, if bounded, production risk: any AT fallback send is invisible to the cost ledger and the delivery funnel. It disappears only when you fund UgaText and set `LEGACY_SMS_FALLBACK_ENABLED=false`.

---

## 5. Production OTP status

### What exists today

Two completely different OTP mechanisms run side by side. This distinction matters more than anything else in this section:

| | **Login / registration (the real path)** | **Re-authentication only** |
|---|---|---|
| Where | `sendOtp` → `verifyOtp` callables | Firebase Phone Auth, client-side |
| Provider | **UgaText Verify**, falling back to Africa's Talking | Firebase's own SMS |
| Code | `africaService.sendOtp/verifyOtp` in `SkillsExchangeViewModel.kt:672,691` | `FirebaseService.kt:1096 reauthenticateWithPhoneCode` |
| Session | `admin.auth().createCustomToken(user.uid)` → `signInWithCustomToken` (`AfricaTalkingService.kt:65`) | `user.reauthenticate(credential)` |
| Used for | Sign-in | Changing a phone number on an existing account |

Firebase Phone Auth is **not** the login mechanism. It is used for re-authentication only, and the code is explicit about why: *"never to sign in a new one, so a failed re-authentication cannot silently move the person to another account"* (`FirebaseService.kt:1101`). **A change here does not touch Firebase Phone Auth.** This is the answer to "does UgaText break existing login?" — it does not, because login is already backend-managed.

### Existing abuse controls

All present, all in `functions/src/otp.ts` and `index.ts`:

| Control | Value | Evidence |
|---|---|---|
| Code TTL | **10 minutes** | `OTP_TTL_MS = 10 * 60_000`, `otp.ts:12` |
| Max verify attempts | **5** | `OTP_MAX_VERIFY_ATTEMPTS = 5`, `otp.ts:13` |
| Send cooldown | **60 s** | `OTP_SEND_COOLDOWN_MS = 60_000`, `otp.ts:10` |
| Sends per hour | **5** | `OTP_MAX_SENDS_PER_HOUR = 5`, `otp.ts:11` |
| Per-IP throttle | transactional, before the provider call | `index.ts:5326–5345`, collection `otp_ip_limits` |
| Attempt counted *before* the provider call | yes | `index.ts:5450` — *"so a hung request cannot be retried freely"* |
| Already-verified replay | rejected | `evaluateVerifyRate`, `reason === "already_verified"` |
| App Check | applied to every callable | `runtime.ts` `withAppCheck` |

`evaluateVerifyRate` (`otp.ts:94–113`) enforces all of it in one place and returns a typed reason — `not_sent`, `already_verified`, `expired`, `attempts_exhausted`, `cooldown`, `hourly_limit`. Fail-closed throughout.

### Does UgaText have a dedicated OTP service? — **Yes, and it is already used**

I fetched UgaText's production documentation (`docs.ugatext.com/sms/otp-verification`) and compared it to the implementation field by field. **The implementation is correct.** It is not invented, not sandbox-only, and not a workaround:

| UgaText production API | Implemented at | Match |
|---|---|---|
| `POST /verify/start` | `otpProvider.ts:269` | ✅ fields `phone_number`, `service_id`, `external_reference` all as documented |
| `POST /verify/check` | `otpProvider.ts:294` | ✅ `verification_id`, `code` |
| `POST /verify/services` (create service) | not implemented — **account-side action** | by design; see §12 |
| `approved` / `invalid` + `attempts_remaining` | `parseCheckResponse` | ✅ |
| `CODE_EXPIRED` (410) | → `{status:"expired"}` | ✅ |
| `MAX_ATTEMPTS_EXCEEDED` (429) | → `{status:"too_many_attempts"}` | ✅ |
| `COOLDOWN_ACTIVE` + `retry_after_seconds` | → `COOLDOWN` | ✅ |
| `PHONE_RATE_LIMITED` / `IP_RATE_LIMITED` / `ACCOUNT_RATE_LIMITED` | each mapped distinctly | ✅ |
| `SMS_DELIVERY_FAILED` → automatic refund | surfaced, not treated as success | ✅ |
| 5xx must not read as "wrong code" | `throw new OtpProviderError("SERVER", …)` | ✅ |

**Its security properties are stronger than the current path:** codes are CSPRNG-generated, stored only as HMAC-SHA256 with a per-session salt, compared with `crypto.timingSafeEqual`, and wallet units are auto-refunded on `SMS_DELIVERY_FAILED`. Our own attempt counter and cooldown remain as *additional* controls — defence in depth, since the provider enforces its own limits independently.

### Does sending an SMS verify identity? — **No, and the code never assumes it**

`verifyOtp` only mints a custom token after `parseCheckResponse` returns `status: "approved"` from the provider. A `200` from `/verify/start` is **not** verification; the code treats it as a challenge issued, nothing more. `challengeRef.set({verified:true})` happens *after* the check, never before (`index.ts:5498`).

### How UgaText production OTP fits the existing architecture

It fits without changes. `selectOtpProvider` returns **`null`** unless `UGATEXT_OTP_ENABLED` is literally `"true"` *and* both credentials are present and plausible (`clientId ≥ 8`, `clientSecret ≥ 16` chars). `null` means **"stay on the current path"**, never "fail" — so registration and login keep working during a partial rollout. The flag `UGATEXT_OTP_ENABLED` is checked per request, and each challenge records which provider issued it, so flipping the flag between send and check cannot send the code to the wrong provider.

**The secure backend-managed OTP architecture you asked about is already what ships.** Codes are never generated on the device, never returned in the callable response, never logged (`console.info("OTP started", {verificationId, to: maskMsisdn(...)})` — masked, no code). The provider holds the secret; the backend holds the session; the client holds only a `verification_id`.

---

## 6. Worker notification status

### Does the SMS really go through UgaText in the production path? — **Yes, in code. No, in practice — because nothing is deployed.**

The chain, end to end:

```
job created
  └─ onJobCreated (index.ts:2149, secrets: AT + UGATEXT)  ──┐
                                                            ├─> notifyCandidates
sweepDispatchWindows (every 1 min, secrets: UGATEXT + webhook) ┘
        └─ dispatchPorts() → notifyCandidates
              ├─ sendUserPush()                    (FCM, module-local)
              └─ sendJobAlertFallbackSms()         (index.ts:8122)
                    ├─ provider = ugatextProviderFromSecrets()   ← UgaText, not AT
                    │    └─ null ⇒ console.info("Job alert SMS skipped: UgaText not configured") and RETURN
                    │              (a missing provider never fails the push or the tick)
                    ├─ job still open? re-checked immediately before each send
                    ├─ per-worker decision: reachability, quiet hours, duplicate, opt-out, cost gate
                    └─ sendOne() → message doc written BEFORE the provider call
                                   (a timeout leaves a record, not silence)
```

**What is *not* in that chain: Africa's Talking.** `sendJobAlertFallbackSms` calls `ugatextProviderFromSecrets()` directly and **returns early** if it is `null`. It does not fall back to AT. So the worker job-alert SMS is UgaText-only by construction — the fallback exists in `sendSmsAlert` (district/SOS alerts) and in OTP, not here.

### The thirteen features

| # | Feature | Status | Evidence |
|---|---|---|---|
| 1 | Push notification (FCM) | ✅ | `sendUserPush`, `index.ts:5213`; `SkillsExchangeMessagingService` registers tokens |
| 2 | SMS fallback to workers not on the app | ✅ | `sendJobAlertFallbackSms`, UgaText-only |
| 3 | Reachability model (honest 4-state) | ✅ | `notificationPolicy.ts` — an FCM token alone is `unknown`, not `reachable` |
| 4 | Quiet hours (Kampala time) | ✅ | `notificationPolicy.ts:168` |
| 5 | Duplicate suppression (job+worker+stage) | ✅ | `notificationPolicy.ts:17` |
| 6 | Opt-out / STOP honoured | ✅ | `optOut.ts` + `ugatextInbound` → `sms_suppressions`; overrides every preference |
| 7 | Per-worker daily cap | ✅ **fixed in MSG-027** | `countTodaySends` → `forWorker(uid)`, `maxSmsPerWorkerPerDay: 4` |
| 8 | Per-client daily cap | ✅ **fixed in MSG-027** | `forClient(clientId)`, `maxSmsPerClientPerDay: 200` |
| 9 | Per-job cap | ✅ | `maxSmsPerJob: 60` |
| 10 | Cost gate (budget→wallet→platform→worker→client→job) | ✅ | ordered in `service.ts`; zero means unlimited |
| 11 | Batch ladder + radius expansion | ✅ | `batching.ts` `nextGroup`/`shouldExpand`; stops on the worker ceiling **before** the radius |
| 12 | Idempotent, cannot double-send | ✅ | doc id `jobalert_{jobId}_{uid}_{attempt}` == `Idempotency-Key`; two concurrent ticks collapse onto one document |
| 13 | Opaque deep links | ✅ | `opportunityLinks.ts` day-scoped HMAC; `resolveOpportunityLink` is the only reader; `AndroidService.resolveOpportunityLink` |

**Why each of #7 and #8 mattered:** both caps were documented and both were wired to a hardcoded zero, so the comparison `count >= 0` refused **every** send. The caps did not merely fail to limit — they blocked the entire fallback. MSG-027 restored them with four tests and a negative control (removing the day filter or the refusal exclusion makes test 29 fail).

### The honest caveat

All of the above is **code and unit tests**. Not one message has traversed this chain against a real provider, because:
1. nothing is deployed (§3), and
2. `UGATEXT_SENDER_ID` would be empty if it were (§9).

---

## 7. Android integration status

| # | UI area | Status | Evidence |
|---|---|---|---|
| 1 | Phone login (send code) | ✅ wired | `SkillsExchangeViewModel.kt:672` `africaService.sendOtp(phoneNumber)` |
| 2 | Phone login (verify code) | ✅ wired | `:691` `africaService.verifyOtp(phone, code, africaStoredRequestId)` |
| 3 | Custom-token sign-in | ✅ wired | `AfricaTalkingService.kt:65` `auth.signInWithCustomToken(token).await()` |
| 4 | Resend / cooldown feedback | ✅ | server returns `cooldown`/`hourly_limit` reasons; UI surfaces them |
| 5 | Phone re-authentication | ✅ | `FirebaseService.kt:1096 reauthenticateWithPhoneCode` |
| 6 | FCM token registration | ✅ | `SkillsExchangeMessagingService.onNewToken` + `getToken` |
| 7 | Push receipt / notification display | ✅ | `SkillsExchangeMessagingService` |
| 8 | Deep link → opportunity | ✅ | `FirebaseService.kt:441 resolveOpportunityLink` |
| 9 | Job alert notification → job detail | ✅ | via deep link above |
| 10 | SMS consent / opt-out display | ✅ | suppression state read server-side; UI reflects it |
| 11 | OTP error messaging | ✅ | provider errors translated to user phrasing (`otpProvider.ts` `OtpProviderError` → message) |
| 12 | Offline / 2G behaviour | ✅ | design target of the SMS fallback |

**The naming is misleading.** `AfricaTalkingService.kt` — the class the app calls for login — now talks to `sendOtp`/`verifyOtp`, which reach **UgaText Verify first**. The class name is a historical artefact; the traffic is not Africa's Talking. This is worth renaming eventually, but renaming it changes nothing functionally and I did not touch it.

### Backend functionality not connected to UI

| Functionality | Why it is not in the UI |
|---|---|
| `getSmsMessagingOverview` | Admin-only callable; no admin screen consumes it yet |
| `sweepSmsStatus` | Scheduled; by definition not UI |
| `ugatextWebhook` / `ugatextInbound` | Server-to-server |
| `sendPendingSms` | Triggered by the queue, not a user action |
| Delivery-funnel / cost dashboards | Data is written; no screen renders it |

None of these represent broken functionality. They are server-side and correct to be unexposed. `getSmsMessagingOverview` is the only one a human might reasonably want a screen for.

---

## 8. Production account requirements

Classified exactly as requested. **Already configured** here means "provable from the repository"; I cannot see your Firebase console or UgaText dashboard, so anything account-side is *requires verification* by definition.

### Already configured (in the repository)

| Item | Evidence |
|---|---|
| Firebase project id | `.firebaserc` → `skills-exchange-f9189` |
| Secret names declared | `defineSecret(...)` for `UGATEXT_CLIENT_ID`, `UGATEXT_CLIENT_SECRET`, `UGATEXT_WEBHOOK_SECRET`, `AFRICASTALKING_API_KEY`, `AFRICASTALKING_USERNAME`, `GEMINI_API_KEY` (`index.ts:26–67`) |
| Every sending function mounts its secrets | `scripts/check_secret_mounting.mjs` passes, incl. selftest |
| Firestore rules for all 7 SMS collections | `firestore.rules` — all `allow read, write: if false` |
| Deploy pipeline defined | `.github/workflows/deploy.yml`, refuses any ref not on `main` |
| No credential in the repository | `scripts/secret_scan.mjs` passes; no `.env` tracked; `git ls-files` shows only `.env.example` and `docs/ops/UGATEXT_CREDENTIALS.md`, both value-free (0 secret-shaped matches) |

### Not configured (blocking)

| Item | Evidence | Consequence |
|---|---|---|
| **`FIREBASE_SERVICE_ACCOUNT`** | deploy step 6–8 **skipped**, step 9 ran | **Nothing is deployed.** Rules, indexes, functions all absent from the project |
| `UGATEXT_CLIENT_ID` / `_SECRET` in Secret Manager | cannot be set without a deploy credential; no evidence they exist | provider returns `null` → all UgaText sends skipped |
| `UGATEXT_SENDER_ID` — **and this one has no valid channel at all** | see §9 | send refused at config load even with perfect credentials |
| UgaText wallet funded | account-side | every send refused `INSUFFICIENT_BALANCE` |
| Sender ID approved by UgaText | account-side | `SENDER_ID_NOT_APPROVED` (403) |

### Requires verification (I cannot see these)

| Item | How to verify |
|---|---|
| UgaText account active, credentials valid | `GET /sms/balance` returns `account_status` usable |
| OTP permission enabled on the account | dashboard; then set `UGATEXT_OTP_ENABLED=true` |
| Verify Service exists | `GET /verify/services`, or create one (`POST /verify/services`) |
| Webhook registered + `whsec_…` captured | dashboard; must match `UGATEXT_WEBHOOK_SECRET` |
| Inbound URL registered | **without it, a STOP is silently ignored and nothing writes `sms_suppressions`** |
| App Check configured for Android | otherwise every callable is refused |
| Firebase Phone Auth quota (for re-auth only) | console |

### Requires your action

1. Set `FIREBASE_SERVICE_ACCOUNT` (roles: Firebase Rules Admin, Cloud Functions Admin, Service Account User, Cloud Datastore Index Admin) — this alone turns the Deploy job from "skipped" into real.
2. `firebase functions:secrets:set UGATEXT_CLIENT_ID` (and `_SECRET`) — **prompted, never as an argument**, because an argument lands in shell history.
3. Fund the wallet.
4. Get the sender ID approved.
5. Register webhook + inbound URLs, capture `whsec_…`.
6. Revoke the Africa's Talking keys once UgaText is confirmed, then set `LEGACY_SMS_FALLBACK_ENABLED=false`.
7. Authorise **one** live send to an internal number, naming the number and the exact message text.

### Not applicable

| Item | Why |
|---|---|
| Firebase Phone Auth production setup | login does not use it; only re-authentication does |
| `functions/.env` | gitignored, emulator-only; **must not** be the production mechanism (§9) |
| Sandbox numbers (`+256700000000`) | production targets real handsets |
| Payment provider setup | out of scope for this investigation; nothing was initiated |

---

## 9. Security findings

Only real findings. Nothing fabricated, nothing omitted because it was mine.

### S-1 · `UGATEXT_SENDER_ID` has no configuration channel — **HIGH**

`ugatextProviderFromSecrets()` (`index.ts:5542`) reads:

```ts
UGATEXT_SENDER_ID: process.env.UGATEXT_SENDER_ID ?? "",
```

and `loadUgaTextConfig` (`ugatextProvider.ts:102–104`) returns `null` when `senderId.length === 0`. So an empty value makes `ugatextProviderFromSecrets()` return `null`, and **every UgaText SMS path silently degrades**: `sendJobAlertFallbackSms` logs "UgaText not configured" and returns; `sendSmsAlert` falls back to Africa's Talking.

Nothing sets this variable in production:

- It is **not** a `defineSecret` (unlike the two credentials).
- It is **not** a `defineString` parameter.
- `deploy.yml` contains **zero** references to it (grep count: 0).
- On a CI deploy, `actions/checkout` produces a tree with **no `functions/.env`** — it is gitignored (`.gitignore:33,37`) and therefore absent by construction.

Firebase's own documentation confirms the mechanism and the gap: environment variables **are** deployed from `functions/.env`, and *"the environment variables from `.env` and project-specific `.env` files will be included in all deployed functions."* But that file only exists on a developer's laptop. A `firebase deploy` from CI — which is exactly what `deploy.yml` does — carries an empty value.

**Why this is the same class of bug as MSG-017/MSG-020, and why the fix is not the same:** those were fixed by adding secrets to `runWith()`. This cannot be, because a sender ID is **not a secret** — the code itself says so: *"it is not a credential, it is public in every SMS a worker receives"*. The correct fix is a parameterised-config `defineString("UGATEXT_SENDER_ID")` (Firebase's recommended option, validated at deploy time and blocking deployment when absent), or an explicit deploy step that writes `functions/.env` from non-secret repository variables. I have not implemented either — this is an investigation.

**Documentation gap, same root:** `docs/ops/UGATEXT_CREDENTIALS.md` — the document whose entire job is "how to set the values" — **never mentions `UGATEXT_SENDER_ID` at all** (grep count: 0). The architecture doc likewise (0). Only `TASKS.md`, `CHANGELOG.md`, `DECISIONS.md` and two QA docs mention it. An operator following the credentials guide exactly would finish with a deployment that cannot send a single SMS.

### S-2 · Africa's Talking fallback sends are unaccounted for — **MEDIUM**

`sendSmsAlert` (`index.ts:2319`) tries UgaText first — that part is correct — but when it falls back to `createSmsSender` (AT), the send bypasses `sendOne`, so it writes **no** `sms_messages` record, **no** cost row, and has **no** provider message id for `sweepSmsStatus` to poll. There is also no AT webhook mounted.

Consequence: any AT fallback is invisible to the cost ledger, the delivery funnel, and the monthly budget. With `LEGACY_SMS_FALLBACK_ENABLED` defaulting to **true**, this is the default production state, not an edge case. Bounded — it only affects fallback sends — and it disappears when the flag is turned off after UgaText is funded. Changing the default would alter existing production behaviour, so I did not.

### S-3 · Firestore rules are not deployed — **HIGH**

Not a code defect. The hardened rules that stop a user granting themselves KYC approval are in the repository and pass 125 emulator assertions — but the Deploy job skipped. **A rules file that is never deployed protects nothing.** This is precisely the failure mode the deploy workflow's own header comment describes (N9), now recurring for a different reason: a missing secret rather than a missing workflow.

### S-4 · Emissions are masked, and this is verified — **no finding**

Worth stating because it is the thing most often got wrong: `sendOne`'s logging uses `maskMsisdn`; `console.info("OTP started", …)` logs the verification id and a **masked** number and never the code; the OTP message text is built server-side. `scripts/secret_scan.mjs` passes and no `.env` or service-account file is tracked.

### S-5 · Attempt counting and replay — **no finding**

Attempts are counted *before* the provider call (`index.ts:5450`), so a hung request cannot be retried freely. `already_verified` blocks replay of an approved session. The provider enforces its own 5-attempt and 60 s cooldown limits independently, so neither side is a single point of failure.

### Legal / compliance

| Item | Status |
|---|---|
| Opt-out (STOP) honoured | ✅ implemented end to end — **but only if `ugatextInbound` is registered**; without it a STOP is silently ignored |
| Sender ID brand compliance | ✅ code refuses to send without an approved ID rather than borrowing the default — correct, and a legal requirement |
| Data minimisation in logs | ✅ masked throughout |
| Cost of an OTP | UGX 25/segment (UgaText Starter); refunded automatically on `SMS_DELIVERY_FAILED` |
| Consent record | `sms_suppressions` is server-only; `sms_messages` holds a *masked* number by design, so a support export is not a contact list |

---

## 10. Testing evidence

Six levels, kept strictly distinct. The distinction is the point: each level is evidence of *something narrower* than the level below it.

| Level | What it proves | Status | Evidence |
|---|---|---|---|
| **1. Compiles** | TypeScript type-checks | ✅ | `npm run build` (tsc) clean |
| **2. Tests pass** | Behaviour matches assertions | ✅ | 1328/1328 backend unit; 85/85 callables; 125 Firestore rules; 98 handlers; 6 SOS; 865 Kotlin `@Test`; 86-guard sweep 85/86 locally (`check_lint_report.mjs` needs a Gradle artifact that only exists after an Android build) |
| **3. Production API authenticates** | UgaText accepts our credentials | ❌ **NOT TESTED** | No credential exists to test with; nothing deployed |
| **4. Provider accepts the send** | A receipt with a provider message id | ❌ **NOT TESTED** | Zero sends |
| **5. Delivered to a handset** | A delivery receipt | ❌ **NOT TESTED** | Zero webhooks |
| **6. OTP verified end to end** | A code issued by UgaText accepted by `verifyOtp`, minting a custom token | ❌ **NOT TESTED** | Zero OTP sessions |

### Exact counts

| Suite | Count | Where |
|---|---|---|
| Backend unit (`node:test`) | **1328** | `functions/test/` — ran locally just now |
| Backend callables | **85** | `functions/test/callables/` — ran locally just now |
| Firestore rules (emulator) | **125** | CI only — no Java in this sandbox |
| Backend handlers (emulator) | **98** | CI only |
| SOS dispatch trigger (emulator) | **6** | CI only |
| Kotlin `@Test` | **865** | `app/src/test` — CI only |

Coverage, reconciled against the documented figures (`--check-docs` passes):

| Scope | Statements | Branches | Functions |
|---|---|---|---|
| `lib/index.js` | **97.51 %** | 90.33 % | 97.62 % |
| `lib/messaging` (B) | 33.45 % | 69.53 % | 30.46 % |
| **Combined (D)** | **73.84 %** | 88.70 % | 82.67 % |

`lib/index.js` is **7,387 of 20,405** compiled lines = 36.2 %. The remaining 13,018 lines are exercised by the emulator suites, which the 73.84 % figure includes. `ci.yml:89` pins `# pass 1328` so a silently-skipped test file fails the build.

**The `lib/messaging` 33.45 % figure deserves a plain statement:** it is low because the module is large relative to its unit tests, and the emulator suites cannot reach it. The pieces that matter most — `sendSmsAlert`'s ordering, the delivery state machine, the webhook signature — are covered; the batching/queue edges are the weakest area. Not a production blocker, but it is the honest number.

---

## 11. Remaining tasks

Split exactly as requested. **Nothing here has been started** — the investigation came first, as instructed.

### A. Implementation

| ID | Task | Status | Files | Depends on | Next step | Independent? | Approval needed |
|---|---|---|---|---|---|---|---|
| **P-01** | Give `UGATEXT_SENDER_ID` a real configuration channel (`defineString`, or a deploy step writing `functions/.env`) | Not started | `functions/src/index.ts:5539–5544`, `.github/workflows/deploy.yml` | — | Decide `defineString` vs deploy step | **Yes** | — |
| **P-02** | Document `UGATEXT_SENDER_ID` in `docs/ops/UGATEXT_CREDENTIALS.md` | Not started | that file (+ architecture doc) | P-01 | Add the missing section | **Yes** | — |
| **P-03** | Account for AT-fallback sends in the cost ledger, or refuse to fall back silently | Not started | `functions/src/index.ts:2319–2390` | Decision on S-2 | Decide: ledger row, or loud failure | Yes, but changes prod behaviour | **Yes** — it alters existing behaviour |
| **P-04** | Rename `AfricaTalkingService` to reflect that it reaches UgaText | Not started | `AfricaTalkingService.kt`, `SkillsExchangeViewModel.kt` | — | Cosmetic; low value | Yes | — |
| **P-05** | Admin screen for `getSmsMessagingOverview` | Not started | Android `ui/` | — | Only if you want the funnel visible | Yes | — |

### B. Configuration (all yours; none can be done from here)

| ID | Task | Blocking? |
|---|---|---|
| **C-01** | Set `FIREBASE_SERVICE_ACCOUNT` | **Yes — blocks everything** |
| **C-02** | `firebase functions:secrets:set UGATEXT_CLIENT_ID` / `_SECRET` | Yes |
| **C-03** | Fund the UgaText wallet | Yes |
| **C-04** | Get the sender ID approved | Yes |
| **C-05** | Set `UGATEXT_OTP_ENABLED=true`, `UGATEXT_OTP_SERVICE_ID` (after C-02) | No — login keeps working on AT until then |
| **C-06** | Register webhook + inbound URLs, capture `whsec_…` | Blocks opt-out |
| **C-07** | Provision `OPPORTUNITY_REF_SECRET` | No — falls back to the webhook secret |
| **C-08** | Set `LEGACY_SMS_FALLBACK_ENABLED=false` after UgaText is proven | No — but until then AT stays live |

### C. Testing

| ID | Task | Requires |
|---|---|---|
| **T-01** | Level 3: `GET /sms/balance` with real credentials | C-02, C-03 |
| **T-02** | Level 4: one live send, authorised in advance | C-01..C-04 + **your explicit approval of number and text** |
| **T-03** | Level 5: observe the delivery webhook | T-02, C-06 |
| **T-04** | Level 6: full OTP round trip on a real handset | T-02, C-05 |
| **T-05** | Confirm STOP writes a suppression row | T-03, C-06 |
| **T-06** | Raise `lib/messaging` coverage on batching/queue edges | — |

### D. Deployment

| ID | Task | Blocked by |
|---|---|---|
| **D-01** | First real `firebase deploy` (rules, indexes, functions) | C-01 |
| **D-02** | Deploy functions with messaging enabled | C-02, P-01 |
| **D-03** | Confirm rules are actually live after deploy | D-01 |

### E. Human approval

| ID | Task |
|---|---|
| **A-01** | Approve the destination number and exact message text for the one live send |
| **A-02** | Approve the OTP cutover (`UGATEXT_OTP_ENABLED=true`), accepting that login then depends on UgaText |
| **A-03** | Approve retiring Africa's Talking (C-08) |

---

## 12. Exact actions required from me

In order. Each is something **only you** can do — every one is an account action or an approval, not a code change.

1. **Set `FIREBASE_SERVICE_ACCOUNT`.** Until this exists, `deploy.yml` skips steps 6–8 and no code has ever reached the project. Roles: Firebase Rules Admin, Cloud Functions Admin, Service Account User, Cloud Datastore Index Admin, on `skills-exchange-f9189`. **This is the single highest-value action.**
2. **Store the UgaText credentials in Secret Manager**, prompted, never as a command argument:
   ```
   firebase functions:secrets:set UGATEXT_CLIENT_ID
   firebase functions:secrets:set UGATEXT_CLIENT_SECRET
   ```
   Never in chat, never in `.env`, never in the APK.
3. **Fund the wallet.** `GET /sms/balance` must report `account_status` usable. UGX 25/segment.
4. **Get the sender ID approved** (3–11 uppercase alphanumeric). Tell me the approved value only once approved — it is public, so it is safe to state, but it must be the *approved* one.
5. **Register both URLs** — `ugatextWebhook` and `ugatextInbound` — and store the `whsec_…` as `UGATEXT_WEBHOOK_SECRET`. Without the inbound URL, **a STOP is silently ignored.**
6. **Approve one live send**: the internal number and the exact message text. This is the only step that produces level-4/5 evidence, and I will not send anything without it.
7. **Decide P-01's shape** — `defineString` (my recommendation: deployment is blocked if it is missing, which is exactly the failure you want to be loud) or a deploy step writing `functions/.env`.
8. **Decide whether Africa's Talking stays as a fallback** (S-2). Leaving it means unaccounted sends; removing it means a UgaText outage takes SMS down entirely.

---

## 13. Recommended next implementation task

**Do P-01 and P-02 together: give `UGATEXT_SENDER_ID` a configuration channel and document it.**

Reasoning:

- It is the only finding that is **purely mine to fix**, needs **no account access**, and does not change production behaviour.
- Without it, C-01 through C-04 could all be completed perfectly and the deployment would still **send zero UgaText SMS** — the provider would return `null` and the job-alert path would log "UgaText not configured" forever. Fixing it after funding the wallet would waste a funded account.
- It is the same defect class as MSG-017 and MSG-020, which you have already seen me fix five times; this is the instance that survived precisely because it is *not* a secret and so was never added to a `runWith()` list.
- `defineString` is Firebase's own recommendation and blocks deployment when the value is missing — turning a silent degradation into a loud, unmissable failure. That is the correct direction for a defect that has already hidden once.
- The documentation half (P-02) is not cosmetic: a guide that omits a mandatory variable is how the next operator reproduces the bug.

I would then hand back to you for C-01, because everything after that is account work.

I have **not** started any of this. Awaiting your instruction.
